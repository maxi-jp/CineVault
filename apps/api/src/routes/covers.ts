import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import type { FastifyInstance } from 'fastify';
import { eq } from 'drizzle-orm';
import sharp from 'sharp';
import { z } from 'zod';
import { getDb } from '../db/client.js';
import { movies, series, movieEntries, seriesEntries } from '../db/schema.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const COVERS_DIR = path.resolve(__dirname, '../../data/covers');

const MAX_DOWNLOAD_BYTES = 25 * 1024 * 1024;
const COVER_MAX_WIDTH = 640;
const COVER_MAX_HEIGHT = 896;
const COVER_WEBP_QUALITY = 84;

fs.mkdirSync(COVERS_DIR, { recursive: true });

export type CoverKind = 'movie' | 'series' | 'movie-entry' | 'series-entry';

function getUrlHash(url: string): string {
  return crypto.createHash('sha1').update(url.trim()).digest('hex').slice(0, 12);
}

function getCoverFilePath(kind: CoverKind, id: number, remoteUrl: string): string {
  return path.join(COVERS_DIR, `${kind}-${id}-${getUrlHash(remoteUrl)}.webp`);
}

function deleteOldCoversForId(kind: CoverKind, id: number): void {
  if (!fs.existsSync(COVERS_DIR)) return;
  const prefix = `${kind}-${id}-`;
  for (const file of fs.readdirSync(COVERS_DIR)) {
    if (file.startsWith(prefix)) {
      try {
        fs.unlinkSync(path.join(COVERS_DIR, file));
      } catch {
        // ignore
      }
    }
  }
}

export async function resizeAndCompressCoverBuffer(inputBuffer: Buffer): Promise<Buffer> {
  return sharp(inputBuffer)
    .rotate()
    .resize(COVER_MAX_WIDTH, COVER_MAX_HEIGHT, {
      fit: 'inside',
      withoutEnlargement: true,
    })
    .webp({ quality: COVER_WEBP_QUALITY })
    .toBuffer();
}

export async function cacheRemoteCoverToDisk(
  kind: CoverKind,
  id: number,
  remoteUrl: string,
): Promise<string | null> {
  const cleanUrl = remoteUrl.trim();
  if (!cleanUrl || cleanUrl.startsWith('/api/') || cleanUrl.startsWith('data:')) {
    return null;
  }

  const destPath = getCoverFilePath(kind, id, cleanUrl);
  if (fs.existsSync(destPath)) {
    return destPath;
  }

  try {
    // Request a reasonably sized variant for Amazon/IMDb full-res _V1_ originals (which can exceed 12,000px / 15MB)
    const fetchUrl = cleanUrl.includes('m.media-amazon.com/')
      ? cleanUrl.replace(/\._V1_\.jpg$/i, '._V1_UX800_.jpg')
      : cleanUrl;

    let originHeader: Record<string, string> = {};
    try {
      const parsedOrigin = new URL(fetchUrl).origin;
      originHeader = { Referer: `${parsedOrigin}/` };
    } catch {
      // ignore invalid URL
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    const res = await fetch(fetchUrl, {
      signal: controller.signal,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
        ...originHeader,
      },
    });
    clearTimeout(timer);

    if (!res.ok) return null;
    const contentType = res.headers.get('content-type') ?? '';
    if (!contentType.startsWith('image/')) return null;

    const arrBuf = await res.arrayBuffer();
    if (arrBuf.byteLength < 200 || arrBuf.byteLength > MAX_DOWNLOAD_BYTES) return null;

    const optimized = await resizeAndCompressCoverBuffer(Buffer.from(arrBuf));
    deleteOldCoversForId(kind, id);
    fs.writeFileSync(destPath, optimized);
    return destPath;
  } catch {
    return null;
  }
}

export async function coverRoutes(app: FastifyInstance): Promise<void> {
  // 1. Upload a local photo / gallery image and convert to WebP on disk
  app.post('/api/covers/upload', { bodyLimit: 10 * 1024 * 1024 }, async (req, reply) => {
    const parsed = z.object({ imageData: z.string().min(1) }).safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Se requiere imageData' });
    }
    const match = /^data:image\/[a-zA-Z0-9.+-]+;base64,(.+)$/.exec(parsed.data.imageData.trim());
    if (!match) {
      return reply.status(400).send({ error: 'Formato base64 de imagen inválido' });
    }
    const rawBuffer = Buffer.from(match[1], 'base64');
    if (rawBuffer.length < 100 || rawBuffer.length > 8 * 1024 * 1024) {
      return reply.status(400).send({ error: 'La imagen debe pesar entre 100 B y 8 MB' });
    }

    const optimized = await resizeAndCompressCoverBuffer(rawBuffer);
    const hash = crypto.createHash('sha256').update(optimized).digest('hex').slice(0, 16);
    const filename = `uploaded-${hash}.webp`;
    const destPath = path.join(COVERS_DIR, filename);
    if (!fs.existsSync(destPath)) {
      fs.writeFileSync(destPath, optimized);
    }
    return { url: `/api/covers/uploaded/${filename}` };
  });

  // 2. Serve uploaded WebP image from disk
  app.get('/api/covers/uploaded/:filename', async (req, reply) => {
    const { filename } = req.params as { filename: string };
    if (!/^uploaded-[a-f0-9]{16}\.webp$/.test(filename)) {
      return reply.status(400).send({ error: 'Nombre de archivo inválido' });
    }
    const etag = `"${filename}"`;
    if (req.headers['if-none-match'] === etag) {
      return reply.status(304).send();
    }
    const filePath = path.join(COVERS_DIR, filename);
    if (!fs.existsSync(filePath)) {
      return reply.status(404).send({ error: 'Imagen no encontrada' });
    }
    return reply
      .header('Content-Type', 'image/webp')
      .header('ETag', etag)
      .header('Cache-Control', 'public, max-age=604800, immutable')
      .send(fs.readFileSync(filePath));
  });

  // 3. Serve cached WebP cover for movie, series, movie-entry, or series-entry
  app.get('/api/covers/:kind/:id', async (req, reply) => {
    const { kind, id: idParam } = req.params as { kind: string; id: string };
    const query = req.query as { u?: string };
    if (!['movie', 'series', 'movie-entry', 'series-entry'].includes(kind)) {
      return reply.status(400).send({ error: 'Tipo de portada inválido' });
    }
    const coverKind = kind as CoverKind;
    const id = Number(idParam);
    if (!Number.isInteger(id) || id <= 0) {
      return reply.status(400).send({ error: 'ID inválido' });
    }

    let remoteUrl = query.u?.trim() ?? null;
    if (!remoteUrl) {
      const db = getDb();
      if (coverKind === 'movie') {
        const [row] = await db.select().from(movies).where(eq(movies.id, id));
        remoteUrl = row?.coverUrl ?? null;
      } else if (coverKind === 'series') {
        const [row] = await db.select().from(series).where(eq(series.id, id));
        remoteUrl = row?.coverUrl ?? null;
      } else if (coverKind === 'movie-entry') {
        const [row] = await db.select().from(movieEntries).where(eq(movieEntries.id, id));
        remoteUrl = row?.imageUrl ?? null;
      } else {
        const [row] = await db.select().from(seriesEntries).where(eq(seriesEntries.id, id));
        remoteUrl = row?.imageUrl ?? null;
      }
    }

    if (!remoteUrl) {
      return reply.status(404).send({ error: 'Sin portada' });
    }

    if (remoteUrl.startsWith('/api/covers/uploaded/')) {
      const filename = path.basename(remoteUrl);
      const uploadedPath = path.join(COVERS_DIR, filename);
      if (fs.existsSync(uploadedPath)) {
        return reply
          .header('Content-Type', 'image/webp')
          .header('Cache-Control', 'public, max-age=604800, immutable')
          .send(fs.readFileSync(uploadedPath));
      }
      return reply.status(404).send({ error: 'Imagen subida no encontrada' });
    }

    const etag = `"${coverKind}-${id}-${getUrlHash(remoteUrl)}"`;
    if (req.headers['if-none-match'] === etag) {
      return reply.status(304).send();
    }

    const cachedPath = getCoverFilePath(coverKind, id, remoteUrl);
    if (fs.existsSync(cachedPath)) {
      return reply
        .header('Content-Type', 'image/webp')
        .header('ETag', etag)
        .header('Cache-Control', 'public, max-age=604800, immutable')
        .send(fs.readFileSync(cachedPath));
    }

    const saved = await cacheRemoteCoverToDisk(coverKind, id, remoteUrl);
    if (saved && fs.existsSync(saved)) {
      return reply
        .header('Content-Type', 'image/webp')
        .header('ETag', etag)
        .header('Cache-Control', 'public, max-age=604800, immutable')
        .send(fs.readFileSync(saved));
    }

    return reply.redirect(remoteUrl);
  });
}
