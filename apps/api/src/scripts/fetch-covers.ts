import { eq, isNull } from 'drizzle-orm';
import { initDatabase, closeDatabase, getDb } from '../db/client.js';
import { movies, series } from '../db/schema.js';
import { cacheRemoteCoverToDisk } from '../routes/covers.js';

function cleanQuery(s: string): string {
  return s
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function norm(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');
}

async function searchImdbPoster(
  title: string,
  originalTitle: string | null,
  year: number | null,
  kind: 'movie' | 'series',
): Promise<string | null> {
  const queries = [
    originalTitle && year ? `${cleanQuery(originalTitle)} ${year}` : null,
    year ? `${cleanQuery(title)} ${year}` : null,
    originalTitle ? cleanQuery(originalTitle) : null,
    cleanQuery(title),
  ].filter((q): q is string => Boolean(q));

  const seen = new Set<string>();
  const targetNorms = [norm(title), originalTitle ? norm(originalTitle) : ''].filter(Boolean);

  for (const q of queries) {
    if (seen.has(q.toLowerCase())) continue;
    seen.add(q.toLowerCase());
    try {
      const encoded = encodeURIComponent(q);
      const res = await fetch(`https://v3.sg.media-imdb.com/suggestion/x/${encoded}.json`, {
        headers: { 'User-Agent': 'Mozilla/5.0' },
      });
      if (!res.ok) continue;
      const data = (await res.json()) as {
        d?: Array<{ l?: string; y?: number; qid?: string; i?: { imageUrl?: string } }>;
      };
      const items = (data.d ?? []).filter((item) => item.i?.imageUrl);

      // Prefer matching qid & year & title
      const match =
        items.find((it) => {
          const qidOk =
            kind === 'series'
              ? it.qid === 'tvSeries' || it.qid === 'tvMiniSeries'
              : it.qid === 'movie' || it.qid === 'tvMovie';
          const yearOk = !year || !it.y || Math.abs(it.y - year) <= 1;
          const titleNorm = norm(it.l ?? '');
          const titleOk = targetNorms.some((t) => titleNorm === t || titleNorm.includes(t) || t.includes(titleNorm));
          return qidOk && yearOk && titleOk;
        }) ??
        items.find((it) => {
          const yearOk = !year || !it.y || Math.abs(it.y - year) <= 1;
          return yearOk && (kind === 'series' ? it.qid?.includes('tv') : it.qid === 'movie');
        }) ??
        items[0];

      if (match?.i?.imageUrl) {
        return match.i.imageUrl;
      }
    } catch {
      // ignore transient error
    }
  }
  return null;
}

async function searchTvmazePoster(title: string, originalTitle: string | null): Promise<string | null> {
  for (const q of [originalTitle, title].filter((x): x is string => Boolean(x))) {
    try {
      const res = await fetch(`https://api.tvmaze.com/search/shows?q=${encodeURIComponent(cleanQuery(q))}`);
      if (!res.ok) continue;
      const data = (await res.json()) as Array<{ show?: { image?: { original?: string; medium?: string } } }>;
      const img = data[0]?.show?.image?.original ?? data[0]?.show?.image?.medium;
      if (img) return img;
    } catch {
      // ignore
    }
  }
  return null;
}

async function runPool<T>(items: T[], concurrency: number, worker: (item: T, idx: number) => Promise<void>) {
  let cursor = 0;
  const runners = Array.from({ length: concurrency }, async () => {
    while (cursor < items.length) {
      const idx = cursor++;
      await worker(items[idx], idx);
    }
  });
  await Promise.all(runners);
}

async function main() {
  const limitArg = Number(process.argv[2] ?? 0);
  await initDatabase();
  const db = getDb();

  const missingMovies = await db.select().from(movies).where(isNull(movies.coverUrl));
  const missingSeries = await db.select().from(series).where(isNull(series.coverUrl));

  const movieBatch = limitArg > 0 ? missingMovies.slice(0, limitArg) : missingMovies;
  const seriesBatch = limitArg > 0 ? missingSeries.slice(0, limitArg) : missingSeries;

  console.log(`🎬 Buscando portadas: ${movieBatch.length} películas y ${seriesBatch.length} series pendientes...`);

  let movieHits = 0;
  await runPool(movieBatch, 8, async (m, idx) => {
    const url = await searchImdbPoster(m.title, m.originalTitle, m.year, 'movie');
    if (url) {
      const cached = await cacheRemoteCoverToDisk('movie', m.id, url);
      if (cached) {
        await db.update(movies).set({ coverUrl: url, updatedAt: new Date() }).where(eq(movies.id, m.id));
        movieHits++;
      }
    }
    if ((idx + 1) % 100 === 0 || idx + 1 === movieBatch.length) {
      console.log(`  Películas: ${idx + 1}/${movieBatch.length} (${movieHits} encontradas)`);
    }
  });

  let seriesHits = 0;
  await runPool(seriesBatch, 6, async (s, idx) => {
    let url = await searchImdbPoster(s.title, s.originalTitle, s.startYear, 'series');
    if (!url) url = await searchTvmazePoster(s.title, s.originalTitle);
    if (url) {
      const cached = await cacheRemoteCoverToDisk('series', s.id, url);
      if (cached) {
        await db.update(series).set({ coverUrl: url, updatedAt: new Date() }).where(eq(series.id, s.id));
        seriesHits++;
      }
    }
    if ((idx + 1) % 25 === 0 || idx + 1 === seriesBatch.length) {
      console.log(`  Series: ${idx + 1}/${seriesBatch.length} (${seriesHits} encontradas)`);
    }
  });

  console.log(`✅ Escaneo finalizado: ${movieHits} películas y ${seriesHits} series actualizadas con WebP local.`);
  await closeDatabase();
}

main().catch((err) => {
  console.error('❌ Error buscando portadas:', err);
  process.exit(1);
});
