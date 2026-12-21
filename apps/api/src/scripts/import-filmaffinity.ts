import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { eq } from 'drizzle-orm';
import { initDatabase, closeDatabase } from '../db/client.js';
import { movies, series, watchlistEntries } from '../db/schema.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '../../../..');
const DEFAULT_HTML_PATH = path.join(REPO_ROOT, 'filmaffinity_data/html/movie-ratings.html');
const REPORT_PATH = path.join(REPO_ROOT, 'apps/api/data/import/fa-report.json');

const APPLY = process.argv.includes('--apply');
const DRY_RUN = !APPLY;
const inputArg = process.argv.find((a) => a.startsWith('--file='));
const HTML_PATH = inputArg ? path.resolve(inputArg.slice('--file='.length)) : DEFAULT_HTML_PATH;

const SPANISH_MONTHS: Record<string, string> = {
  enero: '01',
  febrero: '02',
  marzo: '03',
  abril: '04',
  mayo: '05',
  junio: '06',
  julio: '07',
  agosto: '08',
  septiembre: '09',
  octubre: '10',
  noviembre: '11',
  diciembre: '12',
};

const EPISODE_PATTERN =
  /^(love,?\s*death|black mirror\s*:|secret level\s*:|star wars:\s*visions|what if|animatrix|the animatrix)/i;

function decodeEntities(s: string): string {
  return s
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Normalizes a title for matching across FilmAffinity ("La sustancia")
 * and CineVault ("sustancia, La").
 */
function normalizeTitle(raw: string): string {
  let s = raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();

  // Move trailing article ("sustancia, la" -> "sustancia")
  s = s.replace(/,\s*(el|la|los|las|un|una|unos|unas|the|a|an)\s*$/i, '');
  // Strip leading article ("la sustancia" -> "sustancia")
  s = s.replace(/^(el|la|los|las|un|una|unos|unas|the|a|an)\s+/i, '');

  return s
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function bigrams(str: string): Set<string> {
  const res = new Set<string>();
  for (let i = 0; i < str.length - 1; i++) {
    res.add(str.slice(i, i + 2));
  }
  return res;
}

function diceSimilarity(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const sa = bigrams(a);
  const sb = bigrams(b);
  if (sa.size === 0 || sb.size === 0) return 0;
  let inter = 0;
  for (const x of sa) {
    if (sb.has(x)) inter++;
  }
  return (2 * inter) / (sa.size + sb.size);
}

interface FaRatingItem {
  rating: number;
  rawTitle: string;
  title: string;
  normTitle: string;
  year: number | null;
  date: string | null;
}

function parseFilmAffinityRatings(html: string): FaRatingItem[] {
  const rowRe =
    /<tr>\s*<td><div class="user-rating">(\d+)<\/div><\/td>\s*<td>([\s\S]*?)<\/td>\s*<td><em>([\s\S]*?)<\/em><\/td>\s*<\/tr>/g;
  const items: FaRatingItem[] = [];
  let m: RegExpExecArray | null;
  while ((m = rowRe.exec(html)) !== null) {
    const rating = Number(m[1]);
    const rawTitle = decodeEntities(m[2]);
    const rawDate = decodeEntities(m[3]);
    const tm = rawTitle.match(/^(.*)\s+\((\d{4})\)$/);
    const title = tm ? tm[1].trim() : rawTitle;
    const year = tm ? Number(tm[2]) : null;
    const dm = rawDate.match(/(\d+)\s+de\s+(\w+)\s+de\s+(\d{4})/);
    const date = dm
      ? `${dm[3]}-${SPANISH_MONTHS[dm[2].toLowerCase()] ?? '01'}-${dm[1].padStart(2, '0')}`
      : null;
    items.push({
      rating,
      rawTitle,
      title,
      normTitle: normalizeTitle(title),
      year,
      date,
    });
  }
  return items;
}

function extractSequelToken(raw: string): string {
  const s = raw.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const part = s.match(/(?:parte|part|vol\.?|volumen|temporada|season)\s*(\d+|i{1,3}|iv|v)\b/);
  if (part) return `part:${part[1]}`;
  if (/√a|root\s*a/.test(s)) return 'var:roota';
  if (/:\s*re\b/.test(s)) return 'var:re';
  return '';
}

function yearCompatible(faYear: number | null, dbYear: number | null | undefined, maxDiff: number): boolean {
  if (!faYear || !dbYear) return true;
  return Math.abs(faYear - dbYear) <= maxDiff;
}

async function main() {
  if (!fs.existsSync(HTML_PATH)) {
    throw new Error(`No se encontró el archivo HTML de FilmAffinity en: ${HTML_PATH}`);
  }

  console.log(`🎬 Importador FilmAffinity → CineVault ${DRY_RUN ? '(MODO DRY-RUN por defecto; usa --apply para escribir)' : '(APLICANDO CAMBIOS --apply)'}`);
  console.log(`   Archivo: ${HTML_PATH}`);

  const html = fs.readFileSync(HTML_PATH, 'utf8');
  const faItems = parseFilmAffinityRatings(html);
  console.log(`   Votaciones leídas: ${faItems.length}`);

  const db = await initDatabase();
  const [allMovies, allSeries, allWatchlist] = await Promise.all([
    db.select().from(movies),
    db.select().from(series),
    db.select().from(watchlistEntries),
  ]);

  // Index movies and series
  const movieNorms = allMovies.map((mv) => ({
    mv,
    n1: normalizeTitle(mv.title),
    n2: mv.originalTitle ? normalizeTitle(mv.originalTitle) : '',
  }));

  const seriesNorms = allSeries.map((sr) => ({
    sr,
    n1: normalizeTitle(sr.title),
    n2: sr.originalTitle ? normalizeTitle(sr.originalTitle) : '',
  }));

  const wlByMovie = new Map<number, (typeof allWatchlist)[number]>();
  const wlBySeries = new Map<number, (typeof allWatchlist)[number]>();
  for (const w of allWatchlist) {
    if (w.mediaType === 'movie' && w.movieId && !wlByMovie.has(w.movieId)) {
      wlByMovie.set(w.movieId, w);
    }
    if (w.mediaType === 'series' && w.seriesId && !wlBySeries.has(w.seriesId)) {
      wlBySeries.set(w.seriesId, w);
    }
  }

  const createdWatchlist: Array<{ kind: string; id: number; title: string; rating: number; date: string | null }> = [];
  const updatedEntries: Array<{
    kind: string;
    title: string;
    addedRating?: number;
    addedWatchedAt?: string;
  }> = [];
  const fuzzyMatches: Array<{ fa: string; cv: string; kind: string; score: number }> = [];
  const ratingConflicts: Array<{ kind: string; title: string; faRating: number; cvRating: number; date: string | null }> = [];
  const statusSkipped: Array<{ kind: string; title: string; currentStatus: string; faRating: number; date: string | null }> = [];
  const ignoredEpisodes: Array<{ title: string; rating: number; date: string | null }> = [];
  const unmatched: Array<{
    title: string;
    year: number | null;
    rating: number;
    date: string | null;
    nearMatch: string | null;
  }> = [];

  function findMatch(it: FaRatingItem): {
    kind: 'movie' | 'series';
    id: number;
    title: string;
    year: number | null | undefined;
    fuzzyScore?: number;
  } | null {
    // 1. Exact normalized movie match with compatible year (<= 1 year diff)
    for (const { mv, n1, n2 } of movieNorms) {
      if ((n1 === it.normTitle || (n2 && n2 === it.normTitle)) && yearCompatible(it.year, mv.year, 1)) {
        return { kind: 'movie', id: mv.id, title: mv.title, year: mv.year };
      }
    }

    // 2. Exact normalized series match (allow slightly wider year diff for multi-season shows)
    for (const { sr, n1, n2 } of seriesNorms) {
      if (n1 === it.normTitle || (n2 && n2 === it.normTitle)) {
        return { kind: 'series', id: sr.id, title: sr.title, year: sr.startYear };
      }
    }

    // 3. Exact normalized movie match with missing year or small diff (<= 2 years)
    for (const { mv, n1, n2 } of movieNorms) {
      if ((n1 === it.normTitle || (n2 && n2 === it.normTitle)) && yearCompatible(it.year, mv.year, 2)) {
        return { kind: 'movie', id: mv.id, title: mv.title, year: mv.year };
      }
    }

    // 4. High-threshold fuzzy match (Dice >= 0.85) with strict year compatibility (<= 1 year) and sequel-token guard
    const faToken = extractSequelToken(it.title);
    let best: { kind: 'movie' | 'series'; id: number; title: string; year: number | null | undefined; score: number } | null = null;
    for (const { mv, n1, n2 } of movieNorms) {
      if (!yearCompatible(it.year, mv.year, 1)) continue;
      if (faToken && extractSequelToken(mv.title) !== faToken) continue;
      const score = Math.max(diceSimilarity(it.normTitle, n1), n2 ? diceSimilarity(it.normTitle, n2) : 0);
      if (score >= 0.85 && (!best || score > best.score)) {
        best = { kind: 'movie', id: mv.id, title: mv.title, year: mv.year, score };
      }
    }
    for (const { sr, n1, n2 } of seriesNorms) {
      if (faToken && extractSequelToken(sr.title) !== faToken) continue;
      const score = Math.max(diceSimilarity(it.normTitle, n1), n2 ? diceSimilarity(it.normTitle, n2) : 0);
      if (score >= 0.88 && (!best || score > best.score)) {
        best = { kind: 'series', id: sr.id, title: sr.title, year: sr.startYear, score };
      }
    }
    if (best) {
      return { ...best, fuzzyScore: Number(best.score.toFixed(3)) };
    }
    return null;
  }

  function findNearSuggestion(it: FaRatingItem): string | null {
    let best: { label: string; score: number } | null = null;
    for (const { mv, n1, n2 } of movieNorms) {
      const score = Math.max(diceSimilarity(it.normTitle, n1), n2 ? diceSimilarity(it.normTitle, n2) : 0);
      if (score >= 0.7 && (!best || score > best.score)) {
        best = { label: `${mv.title} (${mv.year ?? '?'}) [${score.toFixed(2)}]`, score };
      }
    }
    for (const { sr, n1, n2 } of seriesNorms) {
      const score = Math.max(diceSimilarity(it.normTitle, n1), n2 ? diceSimilarity(it.normTitle, n2) : 0);
      if (score >= 0.7 && (!best || score > best.score)) {
        best = { label: `${sr.title} (${sr.startYear ?? '?'}) [serie, ${score.toFixed(2)}]`, score };
      }
    }
    return best?.label ?? null;
  }

  let matchedCount = 0;

  for (const it of faItems) {
    const match = findMatch(it);
    if (!match) {
      if (EPISODE_PATTERN.test(it.title)) {
        ignoredEpisodes.push({ title: it.rawTitle, rating: it.rating, date: it.date });
      } else {
        unmatched.push({
          title: it.rawTitle,
          year: it.year,
          rating: it.rating,
          date: it.date,
          nearMatch: findNearSuggestion(it),
        });
      }
      continue;
    }

    matchedCount++;
    if (match.fuzzyScore !== undefined) {
      fuzzyMatches.push({
        fa: it.rawTitle,
        cv: `${match.title} (${match.year ?? '?'})`,
        kind: match.kind,
        score: match.fuzzyScore,
      });
    }

    const existing = match.kind === 'movie' ? wlByMovie.get(match.id) : wlBySeries.get(match.id);

    if (!existing) {
      createdWatchlist.push({
        kind: match.kind,
        id: match.id,
        title: match.title,
        rating: it.rating,
        date: it.date,
      });
      if (!DRY_RUN) {
        const [inserted] = await db
          .insert(watchlistEntries)
          .values({
            mediaType: match.kind,
            movieId: match.kind === 'movie' ? match.id : null,
            seriesId: match.kind === 'series' ? match.id : null,
            status: 'watched',
            watchedAt: it.date,
            rating: it.rating,
            sourceNote: 'FilmAffinity',
            priority: 0,
          })
          .returning();
        if (match.kind === 'movie') wlByMovie.set(match.id, inserted);
        else wlBySeries.set(match.id, inserted);
      }
      continue;
    }

    if (existing.status !== 'watched') {
      statusSkipped.push({
        kind: match.kind,
        title: match.title,
        currentStatus: existing.status,
        faRating: it.rating,
        date: it.date,
      });
    }

    const patch: Partial<typeof watchlistEntries.$inferInsert> = {};
    const logItem: { kind: string; title: string; addedRating?: number; addedWatchedAt?: string } = {
      kind: match.kind,
      title: match.title,
    };

    if (existing.rating == null) {
      patch.rating = it.rating;
      logItem.addedRating = it.rating;
    } else if (existing.rating !== it.rating) {
      ratingConflicts.push({
        kind: match.kind,
        title: match.title,
        faRating: it.rating,
        cvRating: existing.rating,
        date: it.date,
      });
    }

    if (!existing.watchedAt && it.date) {
      patch.watchedAt = it.date;
      logItem.addedWatchedAt = it.date;
    }

    if (Object.keys(patch).length > 0) {
      updatedEntries.push(logItem);
      if (!DRY_RUN) {
        patch.updatedAt = new Date();
        await db.update(watchlistEntries).set(patch).where(eq(watchlistEntries.id, existing.id));
        if (patch.rating !== undefined) existing.rating = patch.rating;
        if (patch.watchedAt !== undefined) existing.watchedAt = patch.watchedAt;
      }
    }
  }

  const report = {
    generatedAt: new Date().toISOString(),
    dryRun: DRY_RUN,
    sourceFile: HTML_PATH,
    summary: {
      totalRatingsRead: faItems.length,
      matched: matchedCount,
      fuzzyMatched: fuzzyMatches.length,
      createdWatchlistEntries: createdWatchlist.length,
      updatedWatchlistEntries: updatedEntries.length,
      ratingConflicts: ratingConflicts.length,
      statusNotWatchedPreserved: statusSkipped.length,
      ignoredEpisodes: ignoredEpisodes.length,
      unmatched: unmatched.length,
    },
    ratingConflicts,
    statusSkipped,
    fuzzyMatches,
    unmatched,
    ignoredEpisodes,
  };

  fs.mkdirSync(path.dirname(REPORT_PATH), { recursive: true });
  fs.writeFileSync(REPORT_PATH, JSON.stringify(report, null, 2), 'utf8');

  console.log('\n📊 Resumen:');
  console.log(`   Coincidencias totales: ${matchedCount} (${fuzzyMatches.length} fuzzy)`);
  console.log(`   Nuevas entradas Backlog: ${createdWatchlist.length}`);
  console.log(`   Entradas Backlog actualizadas (solo vacíos): ${updatedEntries.length}`);
  console.log(`   Conflictos de nota (no sobrescritos): ${ratingConflicts.length}`);
  console.log(`   Estado != watched conservado: ${statusSkipped.length}`);
  console.log(`   Episodios/antologías ignorados: ${ignoredEpisodes.length}`);
  console.log(`   No encontrados (para revisar a mano): ${unmatched.length}`);
  console.log(`\n📝 Reporte guardado en: ${REPORT_PATH}`);

  await closeDatabase();
}

main().catch((err) => {
  console.error('❌ Error:', err);
  process.exit(1);
});
