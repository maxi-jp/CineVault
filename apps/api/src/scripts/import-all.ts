import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { initDatabase, closeDatabase, getDb } from '../db/client.js';
import {
  storageMedia,
  movies,
  series,
  movieEntries,
  seriesEntries,
  watchlistEntries,
  wantedItems,
} from '../db/schema.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const IMPORT_DIR = path.resolve(__dirname, '../../data/import');
try {
  process.loadEnvFile(path.resolve(__dirname, '../../../../.env'));
} catch {
  // .env is optional
}

const EXTRA_PHYSICAL_STORAGE = (process.env.EXTRA_PHYSICAL_STORAGE ?? '')
  .split(',')
  .map((s) => s.trim().toLowerCase())
  .filter(Boolean);

function readJsonAuto(filePath: string): any {
  const buf = fs.readFileSync(filePath);
  if (buf[0] === 0xff && buf[1] === 0xfe) {
    return JSON.parse(buf.slice(2).toString('utf16le'));
  }
  let text = buf.toString('utf8');
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  return JSON.parse(text);
}

function norm(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[¡!¿?.,:;'"()\-–—]/g, ' ')
    .replace(/\bii\b/g, '2')
    .replace(/\biii\b/g, '3')
    .replace(/\biv\b/g, '4')
    .replace(/\bvi\b/g, '6')
    .replace(/\bv\b/g, '5')
    .replace(/\bi\b/g, '1')
    .replace(/\s+/g, ' ')
    .trim();
}

function diceSimilarity(a: string, b: string): number {
  if (a === b) return 1;
  if (a.length < 2 || b.length < 2) return 0;
  const bigrams = new Map<string, number>();
  for (let i = 0; i < a.length - 1; i++) {
    const bg = a.slice(i, i + 2);
    bigrams.set(bg, (bigrams.get(bg) ?? 0) + 1);
  }
  let hits = 0;
  for (let i = 0; i < b.length - 1; i++) {
    const bg = b.slice(i, i + 2);
    const count = bigrams.get(bg) ?? 0;
    if (count > 0) {
      bigrams.set(bg, count - 1);
      hits++;
    }
  }
  return (2 * hits) / (a.length + b.length - 2);
}

function parsePrice(raw: unknown): number | null {
  if (!raw) return null;
  const cleaned = String(raw).replace(/[€\s]/g, '').replace(',', '.');
  const num = Number.parseFloat(cleaned);
  return Number.isFinite(num) ? num : null;
}

function parseDateEs(raw: unknown): string | null {
  if (!raw) return null;
  const s = String(raw).trim();
  if (!s) return null;
  const m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m) {
    return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  }
  return s;
}

function parseCineDate(text: string): { watchedAt: string | null; watchedDateText: string | null } {
  const m = text.match(/\(([^)]+)\)\s*$/);
  if (!m) return { watchedAt: null, watchedDateText: null };
  const raw = m[1].trim();
  const months: Record<string, string> = {
    enero: '01', febrero: '02', marzo: '03', abril: '04', mayo: '05', junio: '06',
    julio: '07', agosto: '08', septiembre: '09', setiembre: '09', octubre: '10',
    noviembre: '11', diciembre: '12',
  };
  const low = raw.toLowerCase();
  const full = low.match(/^(\d{1,2})\s+(?:de\s+)?([a-záéíóú]+)\s+(?:de\s+)?(\d{4})$/);
  if (full && months[full[2]]) {
    return {
      watchedAt: `${full[3]}-${months[full[2]]}-${full[1].padStart(2, '0')}`,
      watchedDateText: raw,
    };
  }
  const monthYear = low.match(/^([a-záéíóú]+)\s+(?:de\s+)?(\d{4})$/);
  if (monthYear && months[monthYear[1]]) {
    return {
      watchedAt: `${monthYear[2]}-${months[monthYear[1]]}-01`,
      watchedDateText: raw,
    };
  }
  return { watchedAt: null, watchedDateText: raw };
}

function splitTitleAndNotes(raw: string): { cleanTitle: string; parens: string[] } {
  const parens: string[] = [];
  const cleanTitle = raw
    .replace(/\s*\(([^)]+)\)/g, (_m, inner) => {
      parens.push(inner.trim());
      return '';
    })
    .replace(/\s+/g, ' ')
    .trim();
  return { cleanTitle: cleanTitle || raw.trim(), parens };
}

function parseSeriesProgress(parens: string[]): {
  lastSeason: number | null;
  lastEpisode: number | null;
  inProgress: boolean;
  watchedExplicit: boolean;
  progressNote: string | null;
} {
  const joined = parens.join(' | ');
  let lastSeason: number | null = null;
  let lastEpisode: number | null = null;
  let inProgress = false;
  let watchedExplicit = false;

  for (const p of parens) {
    const low = p.toLowerCase();
    if (low.includes('en proceso') || low.includes('en progreso')) inProgress = true;
    if (low.startsWith('vista') || /\bvista\b/.test(low)) watchedExplicit = true;

    const tEp = low.match(/t(\d+)\s*[-–]\s*c(\d+)/);
    if (tEp) {
      lastSeason = Number.parseInt(tEp[1], 10);
      lastEpisode = Number.parseInt(tEp[2], 10);
      inProgress = true;
    }
    const tempM = low.match(/temporada\s+(\d+)/);
    if (tempM) lastSeason = Number.parseInt(tempM[1], 10);
    const epM = low.match(/[uú]ltimo\s+visto\s+(?:el\s+)?(\d+)/);
    if (epM) {
      lastEpisode = Number.parseInt(epM[1], 10);
      inProgress = true;
    }
  }

  return {
    lastSeason,
    lastEpisode,
    inProgress,
    watchedExplicit,
    progressNote: joined || null,
  };
}

function classifyStorage(name: string): { kind: 'physical_shelf' | 'hard_drive' | 'other'; capacityLabel: string | null } {
  const low = name.toLowerCase();
  if (low.includes('estanter') || low.includes('estuche') || EXTRA_PHYSICAL_STORAGE.includes(low)) {
    return { kind: 'physical_shelf', capacityLabel: null };
  }
  if (low.startsWith('dd ') || low.startsWith('usb ')) {
    const cap = name.match(/\b(\d+\s*(?:TB|GB))\b/i);
    return { kind: 'hard_drive', capacityLabel: cap ? cap[1].toUpperCase().replace(/\s+/g, '') : null };
  }
  return { kind: 'other', capacityLabel: null };
}

async function main() {
  console.log('🎬 Iniciando importación desde', IMPORT_DIR);
  await initDatabase();
  const rootDb = getDb();

  let movieEntryCount = 0;
  let seriesEntryCount = 0;
  let watchlistCount = 0;
  let wantedCount = 0;
  const fuzzyMatches: Array<{ source: string; docTitle: string; matchedTitle: string; score: number }> = [];
  const createdStubMovies: string[] = [];
  const createdStubSeries: string[] = [];
  const movieRecords: Array<{ id: number; title: string; normTitle: string; normOrig: string }> = [];
  const seriesRecords: Array<{ id: number; title: string; normTitle: string; normOrig: string }> = [];
  const storageMap = new Map<string, number>();

  const tabTipos = readJsonAuto(path.join(IMPORT_DIR, 'tab_tipos.json')).slice(1);
  const tabBdPelis = readJsonAuto(path.join(IMPORT_DIR, 'tab_bd_pelis.json')).slice(1);
  const tabPelis = readJsonAuto(path.join(IMPORT_DIR, 'tab_peliculas.json')).slice(1);
  const tabBdSeries = readJsonAuto(path.join(IMPORT_DIR, 'tab_bd_series.json')).slice(1);
  const tabSeries = readJsonAuto(path.join(IMPORT_DIR, 'tab_series.json')).slice(1);
  const docBody = readJsonAuto(path.join(IMPORT_DIR, 'watchlist_body.json'));

  await rootDb.transaction(async (db) => {
    // Clear existing data in dependency order
    await db.delete(wantedItems);
    await db.delete(watchlistEntries);
    await db.delete(seriesEntries);
    await db.delete(movieEntries);
    await db.delete(series);
    await db.delete(movies);
    await db.delete(storageMedia);

  // 1. Storage media
  const storageNames = new Set<string>();
  for (const row of tabTipos) {
    if (row[1]?.trim()) storageNames.add(row[1].trim());
  }
  for (const row of tabPelis) {
    if (row[3]?.trim()) storageNames.add(row[3].trim());
  }
  for (const row of tabSeries) {
    if (row[5]?.trim()) storageNames.add(row[5].trim());
  }

  for (const name of storageNames) {
    const { kind, capacityLabel } = classifyStorage(name);
    const [inserted] = await db
      .insert(storageMedia)
      .values({ name, kind, capacityLabel })
      .returning({ id: storageMedia.id });
    storageMap.set(name.toLowerCase(), inserted.id);
  }

  // 2. BD Pelis -> movies
  const movieExactMap = new Map<string, number>();

  for (const r of tabBdPelis) {
    const title = r[1]?.trim();
    if (!title) continue;
    const legacyId = Number.parseInt(r[0], 10);
    const originalTitle = r[2]?.trim() || null;
    const director = r[3]?.trim() || null;
    const year = r[4] ? Number.parseInt(r[4], 10) || null : null;
    const genres = r[5]
      ? String(r[5])
          .split(',')
          .map((g) => g.trim())
          .filter(Boolean)
      : [];
    const durM = r[6] ? String(r[6]).match(/\d+/) : null;
    const durationMin = durM ? Number.parseInt(durM[0], 10) : null;
    const country = r[7]?.trim() || null;

    const [inserted] = await db
      .insert(movies)
      .values({
        legacyId: Number.isFinite(legacyId) ? legacyId : null,
        title,
        originalTitle,
        director,
        year,
        durationMin,
        country,
        genres,
        needsEnrichment: false,
      })
      .returning({ id: movies.id });

    if (String(r[8] ?? '').trim().toLowerCase() === 'si') {
      await db.insert(watchlistEntries).values({
        mediaType: 'movie',
        movieId: inserted.id,
        status: 'watched',
        sourceNote: 'BD Pelis',
        priority: 0,
      });
    }

    const nt = norm(title);
    const no = originalTitle ? norm(originalTitle) : '';
    movieRecords.push({ id: inserted.id, title, normTitle: nt, normOrig: no });
    if (!movieExactMap.has(nt)) movieExactMap.set(nt, inserted.id);
    if (no && !movieExactMap.has(no)) movieExactMap.set(no, inserted.id);
  }

  // 3. BD Series -> series
  const seriesExactMap = new Map<string, number>();

  for (const r of tabBdSeries) {
    const title = r[1]?.trim();
    if (!title) continue;
    const legacyId = Number.parseInt(r[0], 10);
    const originalTitle = r[2]?.trim() || null;
    const startYear = r[3] ? Number.parseInt(r[3], 10) || null : null;
    const totalSeasons = r[4] ? Number.parseInt(r[4], 10) || null : null;
    const platform = r[5]?.trim() || null;
    const genres = r[6]
      ? String(r[6])
          .split(',')
          .map((g) => g.trim())
          .filter(Boolean)
      : [];
    const country = r[7]?.trim() || null;
    const vistaRaw = String(r[8] ?? '').trim().toLowerCase();

    const [inserted] = await db
      .insert(series)
      .values({
        legacyId: Number.isFinite(legacyId) ? legacyId : null,
        title,
        originalTitle,
        startYear,
        totalSeasons,
        platform,
        country,
        genres,
        needsEnrichment: false,
      })
      .returning({ id: series.id });

    if (vistaRaw === 'si' || vistaRaw === 'en proceso') {
      await db.insert(watchlistEntries).values({
        mediaType: 'series',
        seriesId: inserted.id,
        status: vistaRaw === 'si' ? 'watched' : 'watching',
        sourceNote: 'BD Series',
        priority: 0,
      });
    }

    const nt = norm(title);
    const no = originalTitle ? norm(originalTitle) : '';
    seriesRecords.push({ id: inserted.id, title, normTitle: nt, normOrig: no });
    if (!seriesExactMap.has(nt)) seriesExactMap.set(nt, inserted.id);
    if (no && !seriesExactMap.has(no)) seriesExactMap.set(no, inserted.id);
  }

  async function resolveMovieId(rawTitle: string, source: string): Promise<number> {
    const n = norm(rawTitle);
    const exact = movieExactMap.get(n);
    if (exact) return exact;

    let best: { id: number; title: string; score: number } | null = null;
    for (const rec of movieRecords) {
      const s1 = diceSimilarity(n, rec.normTitle);
      const s2 = rec.normOrig ? diceSimilarity(n, rec.normOrig) : 0;
      const score = Math.max(s1, s2);
      if (score >= 0.86 && (!best || score > best.score)) {
        best = { id: rec.id, title: rec.title, score };
      }
    }
    if (best) {
      fuzzyMatches.push({ source, docTitle: rawTitle, matchedTitle: best.title, score: Number(best.score.toFixed(3)) });
      return best.id;
    }

    const [stub] = await db
      .insert(movies)
      .values({ title: rawTitle, needsEnrichment: true })
      .returning({ id: movies.id });
    movieExactMap.set(n, stub.id);
    movieRecords.push({ id: stub.id, title: rawTitle, normTitle: n, normOrig: '' });
    createdStubMovies.push(rawTitle);
    return stub.id;
  }

  async function resolveSeriesId(rawTitle: string, source: string): Promise<number> {
    const n = norm(rawTitle);
    const exact = seriesExactMap.get(n);
    if (exact) return exact;

    let best: { id: number; title: string; score: number } | null = null;
    for (const rec of seriesRecords) {
      const s1 = diceSimilarity(n, rec.normTitle);
      const s2 = rec.normOrig ? diceSimilarity(n, rec.normOrig) : 0;
      const score = Math.max(s1, s2);
      if (score >= 0.84 && (!best || score > best.score)) {
        best = { id: rec.id, title: rec.title, score };
      }
    }
    if (best) {
      fuzzyMatches.push({ source, docTitle: rawTitle, matchedTitle: best.title, score: Number(best.score.toFixed(3)) });
      return best.id;
    }

    const [stub] = await db
      .insert(series)
      .values({ title: rawTitle, needsEnrichment: true })
      .returning({ id: series.id });
    seriesExactMap.set(n, stub.id);
    seriesRecords.push({ id: stub.id, title: rawTitle, normTitle: n, normOrig: '' });
    createdStubSeries.push(rawTitle);
    return stub.id;
  }

  // 4. Películas (Collection)
  for (const r of tabPelis) {
    const title = r[1]?.trim();
    if (!title) continue;
    const movieId = await resolveMovieId(title, 'Sheet:Películas');
    const legacyId = Number.parseInt(r[0], 10);
    const storageName = r[3]?.trim().toLowerCase() ?? '';
    await db.insert(movieEntries).values({
      legacyId: Number.isFinite(legacyId) ? legacyId : null,
      movieId,
      format: r[2]?.trim() || 'digital',
      storageId: storageMap.get(storageName) ?? null,
      digitalFormat: r[4]?.trim() || null,
      digitalQuality: r[5]?.trim() || null,
      editionNotes: r[6]?.trim() || null,
      acquiredAt: parseDateEs(r[7]),
      store: r[8]?.trim() || null,
      price: parsePrice(r[9]),
      owner: r[10]?.trim() || null,
      legacyNotes: r[11]?.trim() || null,
    });
    movieEntryCount++;
  }

  // 5. Series (Collection)
  for (const r of tabSeries) {
    const title = r[1]?.trim();
    if (!title) continue;
    const seriesId = await resolveSeriesId(title, 'Sheet:Series');
    const legacyId = Number.parseInt(r[0], 10);
    const storageName = r[5]?.trim().toLowerCase() ?? '';
    await db.insert(seriesEntries).values({
      legacyId: Number.isFinite(legacyId) ? legacyId : null,
      seriesId,
      seasonLabel: r[2]?.trim() || '1',
      episodeCount: r[3] ? Number.parseInt(r[3], 10) || null : null,
      format: r[4]?.trim() || 'digital',
      storageId: storageMap.get(storageName) ?? null,
      digitalFormat: r[6]?.trim() || null,
      digitalQuality: r[7]?.trim() || null,
      technicalNotes: r[8]?.trim() || null,
      acquiredAt: parseDateEs(r[9]),
      store: r[10]?.trim() || null,
    });
    seriesEntryCount++;
  }

  // 6. Google Doc -> Watchlist + Wanted
  const content = docBody.content || [];
  let section = 'TOP';
  let priorityCounter = 1;

  for (const el of content) {
    if (!el.paragraph) continue;
    const style = el.paragraph.paragraphStyle?.namedStyleType || 'NORMAL';
    let text = '';
    let struck = false;
    for (const pe of el.paragraph.elements || []) {
      if (pe.textRun) {
        text += pe.textRun.content;
        if (pe.textRun.content.trim() && pe.textRun.textStyle?.strikethrough) {
          struck = true;
        }
      }
    }
    text = text.replace(/\n$/, '').trim();
    if (!text) continue;
    if (style.startsWith('HEADING_')) {
      section = text;
      continue;
    }

    if (section === 'Pelis') {
      const { cleanTitle, parens } = splitTitleAndNotes(text);
      const movieId = await resolveMovieId(cleanTitle, 'Doc:Pelis');
      await db.insert(watchlistEntries).values({
        mediaType: 'movie',
        movieId,
        status: struck ? 'watched' : 'to_watch',
        sourceNote: parens.join(' | ') || null,
        priority: priorityCounter++,
      });
      watchlistCount++;
    } else if (section === 'Cine') {
      const { watchedAt, watchedDateText } = parseCineDate(text);
      const { cleanTitle } = splitTitleAndNotes(text);
      const movieId = await resolveMovieId(cleanTitle, 'Doc:Cine');
      await db.insert(watchlistEntries).values({
        mediaType: 'movie',
        movieId,
        status: 'watched',
        watchedAt,
        watchedDateText,
        sourceNote: 'Cine',
        priority: priorityCounter++,
      });
      watchlistCount++;
    } else if (section === 'Series') {
      const { cleanTitle, parens } = splitTitleAndNotes(text);
      const seriesId = await resolveSeriesId(cleanTitle, 'Doc:Series');
      const prog = parseSeriesProgress(parens);
      const status = struck
        ? prog.inProgress
          ? 'watching'
          : 'watched'
        : prog.inProgress || prog.lastSeason !== null || prog.lastEpisode !== null
          ? 'watching'
          : 'to_watch';
      await db.insert(watchlistEntries).values({
        mediaType: 'series',
        seriesId,
        status,
        lastSeason: prog.lastSeason,
        lastEpisode: prog.lastEpisode,
        progressNote: prog.progressNote,
        priority: priorityCounter++,
      });
      watchlistCount++;
    } else if (section === 'Pelis para descargarse' || section === 'Pelis que hay que comprar') {
      const { cleanTitle, parens } = splitTitleAndNotes(text);
      const movieId = await resolveMovieId(cleanTitle, `Doc:${section}`);
      await db.insert(wantedItems).values({
        mediaType: 'movie',
        movieId,
        title: cleanTitle,
        wantedType: section === 'Pelis para descargarse' ? 'download' : 'buy',
        fulfilled: struck,
        notes: parens.join(' | ') || null,
      });
      wantedCount++;
    }
  }
  });

  const report = {
    importedAt: new Date().toISOString(),
    counts: {
      storageMedia: storageMap.size,
      moviesTotal: movieRecords.length,
      moviesFromSheet: tabBdPelis.filter((r: any) => r[1]?.trim()).length,
      moviesAutoStubs: createdStubMovies.length,
      seriesTotal: seriesRecords.length,
      seriesFromSheet: tabBdSeries.filter((r: any) => r[1]?.trim()).length,
      seriesAutoStubs: createdStubSeries.length,
      movieEntries: movieEntryCount,
      seriesEntries: seriesEntryCount,
      watchlistEntries: watchlistCount,
      wantedItems: wantedCount,
      fuzzyMatchesCount: fuzzyMatches.length,
    },
    fuzzyMatches,
    createdStubMovies,
    createdStubSeries,
  };

  const reportPath = path.join(IMPORT_DIR, 'import-report.json');
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2), 'utf8');
  console.log('✅ Importación completada:', JSON.stringify(report.counts, null, 2));
  console.log('📄 Reporte guardado en:', reportPath);
  await closeDatabase();
}

main().catch((err) => {
  console.error('❌ Error en importación:', err);
  process.exit(1);
});
