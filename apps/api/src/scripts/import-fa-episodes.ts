import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '../../../..');
const REPORT_PATH = path.join(REPO_ROOT, 'apps/api/data/import/fa-report.json');

const APPLY = process.argv.includes('--apply');
const apiArg = process.argv.find((a) => a.startsWith('--api='));
const API_BASE = (apiArg ? apiArg.slice('--api='.length) : `http://127.0.0.1:${process.env.PORT ?? 3002}`).replace(
  /\/+$/,
  '',
);

interface IgnoredEpisode {
  title: string;
  rating: number;
  date: string | null;
}

interface ParsedEpisode {
  seriesName: 'Love, Death + Robots' | 'Black Mirror' | 'Animatrix';
  title: string;
  seasonNumber: number | null;
  year: number | null;
  rating: number;
  date: string | null;
}

function norm(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function blackMirrorSeasonFromYear(year: number | null): number | null {
  switch (year) {
    case 2011:
      return 1;
    case 2013:
    case 2014:
      return 2;
    case 2016:
      return 3;
    case 2017:
      return 4;
    case 2019:
      return 5;
    case 2023:
      return 6;
    default:
      return null;
  }
}

function parseIgnoredEpisode(raw: IgnoredEpisode): ParsedEpisode | null {
  const ym = raw.title.match(/^(.*)\s+\((\d{4})\)$/);
  const base = ym ? ym[1].trim() : raw.title.trim();
  const year = ym ? Number(ym[2]) : null;

  // Skip volume-level summary entry (not an individual episode)
  if (/^love,\s*death\s*\+\s*robots\.\s*volumen\s*\d+$/i.test(base)) {
    return null;
  }

  let m = base.match(/^love,\s*death\s*(?:\+|&)\s*robots(?:\.\s*vol\.?\s*(\d+))?\s*:\s*(.+)$/i);
  if (m) {
    const seasonNumber = m[1] ? Number(m[1]) : 1;
    return {
      seriesName: 'Love, Death + Robots',
      title: m[2].trim(),
      seasonNumber,
      year,
      rating: raw.rating,
      date: raw.date,
    };
  }

  m = base.match(/^black mirror\s*:\s*(.+)$/i);
  if (m) {
    return {
      seriesName: 'Black Mirror',
      title: m[1].trim(),
      seasonNumber: blackMirrorSeasonFromYear(year),
      year,
      rating: raw.rating,
      date: raw.date,
    };
  }

  m = base.match(/^animatrix\s*:\s*(.+)$/i);
  if (m) {
    return {
      seriesName: 'Animatrix',
      title: m[1].trim(),
      seasonNumber: 1,
      year,
      rating: raw.rating,
      date: raw.date,
    };
  }

  return null;
}

async function apiJson<T>(urlPath: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${urlPath}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`${init?.method ?? 'GET'} ${urlPath} → HTTP ${res.status}: ${body}`);
  }
  return (await res.json()) as T;
}

async function main() {
  if (!fs.existsSync(REPORT_PATH)) {
    throw new Error(`No se encontró ${REPORT_PATH}`);
  }
  const report = JSON.parse(fs.readFileSync(REPORT_PATH, 'utf8')) as {
    ignoredEpisodes?: IgnoredEpisode[];
  };
  const rawList = report.ignoredEpisodes ?? [];
  const parsed: ParsedEpisode[] = [];
  const skipped: string[] = [];

  for (const r of rawList) {
    const p = parseIgnoredEpisode(r);
    if (p) parsed.push(p);
    else skipped.push(r.title);
  }

  console.log(
    `📺 Importador episodios FilmAffinity → CineVault ${APPLY ? '(APLICANDO CAMBIOS --apply)' : '(MODO DRY-RUN por defecto; usa --apply para escribir)'}`,
  );
  console.log(`   API: ${API_BASE}`);
  console.log(`   Episodios parseados: ${parsed.length} · Saltados: ${skipped.length}`);
  if (skipped.length > 0) console.log(`   Saltados: ${skipped.join(' | ')}`);

  const [seriesList, existingEpisodes, existingWatchlist] = await Promise.all([
    apiJson<Array<{ id: number; title: string }>>('/api/series'),
    apiJson<Array<{ id: number; seriesId: number; title: string }>>('/api/episodes'),
    apiJson<Array<{ id: number; mediaType: string; episodeId?: number | null }>>('/api/watchlist'),
  ]);

  const seriesByNorm = new Map<string, number>();
  for (const s of seriesList) {
    seriesByNorm.set(norm(s.title), s.id);
  }

  const epByKey = new Map<string, number>();
  for (const ep of existingEpisodes) {
    epByKey.set(`${ep.seriesId}|${norm(ep.title)}`, ep.id);
  }

  const wlByEp = new Set<number>();
  for (const w of existingWatchlist) {
    if (w.mediaType === 'episode' && w.episodeId) wlByEp.add(w.episodeId);
  }

  const seriesIdCache = new Map<string, number>();
  let createdSeries = 0;
  let createdEpisodes = 0;
  let createdWatchlist = 0;
  let skippedExisting = 0;

  async function ensureSeriesId(name: ParsedEpisode['seriesName']): Promise<number> {
    if (seriesIdCache.has(name)) return seriesIdCache.get(name)!;
    const found = seriesByNorm.get(norm(name));
    if (found) {
      seriesIdCache.set(name, found);
      return found;
    }
    if (!APPLY) {
      createdSeries++;
      const fakeId = -1;
      seriesIdCache.set(name, fakeId);
      console.log(`   [DRY-RUN] Crearía serie: ${name}`);
      return fakeId;
    }
    const created = await apiJson<{ id: number }>('/api/series', {
      method: 'POST',
      body: JSON.stringify({
        title: name,
        originalTitle: name === 'Animatrix' ? 'The Animatrix' : name,
        startYear: name === 'Animatrix' ? 2003 : null,
        totalSeasons: 1,
        genres: ['Animación', 'Ciencia ficción'],
        needsEnrichment: false,
      }),
    });
    createdSeries++;
    seriesIdCache.set(name, created.id);
    seriesByNorm.set(norm(name), created.id);
    console.log(`   ✅ Serie creada: ${name} (#${created.id})`);
    return created.id;
  }

  for (const ep of parsed) {
    const seriesId = await ensureSeriesId(ep.seriesName);
    const key = `${seriesId}|${norm(ep.title)}`;
    let episodeId = seriesId > 0 ? epByKey.get(key) : undefined;

    if (episodeId) {
      skippedExisting++;
    } else {
      createdEpisodes++;
      if (APPLY) {
        const created = await apiJson<{ id: number }>('/api/episodes', {
          method: 'POST',
          body: JSON.stringify({
            seriesId,
            seasonNumber: ep.seasonNumber,
            title: ep.title,
            year: ep.year,
          }),
        });
        episodeId = created.id;
        epByKey.set(key, episodeId);
      }
    }

    if (episodeId && wlByEp.has(episodeId)) continue;
    createdWatchlist++;
    if (APPLY && episodeId) {
      await apiJson('/api/watchlist', {
        method: 'POST',
        body: JSON.stringify({
          mediaType: 'episode',
          episodeId,
          status: 'watched',
          watchedAt: ep.date,
          rating: ep.rating,
          sourceNote: 'FilmAffinity',
          priority: 0,
        }),
      });
      wlByEp.add(episodeId);
    }
  }

  console.log('\n📊 Resumen:');
  console.log(`   Series creadas: ${createdSeries}`);
  console.log(`   Episodios creados: ${createdEpisodes} (ya existentes: ${skippedExisting})`);
  console.log(`   Entradas Backlog creadas: ${createdWatchlist}`);
}

main().catch((err) => {
  console.error('❌ Error:', err);
  process.exit(1);
});
