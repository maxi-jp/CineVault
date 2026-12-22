import type { FastifyInstance } from 'fastify';
import { normalizeCountryName, normalizeGenres } from '@movies-db/shared';

export interface MovieMetadataResult {
  title: string | null;
  originalTitle: string | null;
  director: string | null;
  year: number | null;
  durationMin: number | null;
  country: string | null;
  genres: string[];
  coverUrl: string | null;
  source: string;
}

async function fetchImdbSuggestion(
  query: string,
  year?: number,
): Promise<{ title?: string; year?: number; coverUrl?: string } | null> {
  const q = year ? `${query} ${year}` : query;
  try {
    const res = await fetch(
      `https://v3.sg.media-imdb.com/suggestion/x/${encodeURIComponent(q)}.json`,
      { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(5000) },
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      d?: Array<{ l?: string; y?: number; qid?: string; i?: { imageUrl?: string } }>;
    };
    const items = data.d ?? [];
    const match =
      items.find(
        (it) =>
          (it.qid === 'movie' || it.qid === 'tvMovie') &&
          (!year || !it.y || Math.abs(it.y - year) <= 1),
      ) ?? items[0];
    if (!match) return null;
    return {
      title: match.l,
      year: match.y,
      coverUrl: match.i?.imageUrl,
    };
  } catch {
    return null;
  }
}

async function resolveWikidataLabels(qids: string[]): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  const unique = [...new Set(qids.filter(Boolean))].slice(0, 20);
  if (unique.length === 0) return map;
  try {
    const url = `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${unique.join('|')}&props=labels&languages=es|en&format=json`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'CineVault/1.0' },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return map;
    const data = (await res.json()) as {
      entities?: Record<string, { labels?: { es?: { value?: string }; en?: { value?: string } } }>;
    };
    for (const [id, ent] of Object.entries(data.entities ?? {})) {
      const label = ent.labels?.es?.value ?? ent.labels?.en?.value;
      if (label) map.set(id, label);
    }
  } catch {
    // ignore
  }
  return map;
}

async function fetchWikidataMovie(
  query: string,
  year?: number,
): Promise<Partial<MovieMetadataResult> | null> {
  try {
    const searchTerm = year ? `${query} ${year} película` : `${query} película`;
    const wpUrl = `https://es.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(searchTerm)}&format=json&srlimit=3`;
    const wpRes = await fetch(wpUrl, {
      headers: { 'User-Agent': 'CineVault/1.0' },
      signal: AbortSignal.timeout(5000),
    });
    if (!wpRes.ok) return null;
    const wpData = (await wpRes.json()) as {
      query?: { search?: Array<{ title?: string }> };
    };
    const pageTitle = wpData.query?.search?.[0]?.title;
    if (!pageTitle) return null;

    const ppUrl = `https://es.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(pageTitle)}&prop=pageprops&format=json`;
    const ppRes = await fetch(ppUrl, {
      headers: { 'User-Agent': 'CineVault/1.0' },
      signal: AbortSignal.timeout(5000),
    });
    if (!ppRes.ok) return null;
    const ppData = (await ppRes.json()) as {
      query?: { pages?: Record<string, { pageprops?: { wikibase_item?: string } }> };
    };
    const page = Object.values(ppData.query?.pages ?? {})[0];
    const qid = page?.pageprops?.wikibase_item;
    if (!qid) return null;

    const wdUrl = `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${qid}&props=labels|claims&languages=es|en&format=json`;
    const wdRes = await fetch(wdUrl, {
      headers: { 'User-Agent': 'CineVault/1.0' },
      signal: AbortSignal.timeout(5000),
    });
    if (!wdRes.ok) return null;
    const wdData = (await wdRes.json()) as { entities?: Record<string, any> };
    const entity = wdData.entities?.[qid];
    if (!entity) return null;

    const claims = entity.claims ?? {};
    const extractIds = (prop: string): string[] =>
      (claims[prop] ?? [])
        .map((c: any) => c?.mainsnak?.datavalue?.value?.id)
        .filter((id: unknown): id is string => typeof id === 'string');

    const directorIds = extractIds('P57');
    const countryIds = extractIds('P495');
    const genreIds = extractIds('P136');

    const labels = await resolveWikidataLabels([...directorIds, ...countryIds, ...genreIds]);

    const director = directorIds.map((id) => labels.get(id)).filter(Boolean).join(', ') || null;
    const rawCountry = countryIds.map((id) => labels.get(id)).filter(Boolean)[0] ?? null;
    const country = normalizeCountryName(rawCountry);
    const genres = normalizeGenres(
      genreIds
        .map((id) => labels.get(id))
        .filter((g): g is string => Boolean(g)),
    ).slice(0, 5);

    const durRaw = claims.P2047?.[0]?.mainsnak?.datavalue?.value?.amount;
    const durationMin = durRaw ? Math.round(Math.abs(Number(durRaw))) || null : null;

    const pubTime = claims.P577?.[0]?.mainsnak?.datavalue?.value?.time as string | undefined;
    const pubYearM = pubTime?.match(/(\d{4})/);
    const parsedYear = pubYearM ? Number(pubYearM[1]) : null;

    const origClaim = claims.P1476?.[0]?.mainsnak?.datavalue?.value?.text as string | undefined;
    const esTitle = entity.labels?.es?.value ?? null;
    const enTitle = entity.labels?.en?.value ?? null;

    return {
      title: esTitle,
      originalTitle: origClaim ?? enTitle,
      director,
      year: parsedYear,
      durationMin,
      country,
      genres,
    };
  } catch {
    return null;
  }
}

export async function metadataRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/movies/lookup', async (req, reply) => {
    const query = req.query as { q?: string; year?: string };
    const q = (query.q ?? '').trim();
    if (!q) {
      return reply.status(400).send({ error: 'Se requiere parámetro q (título)' });
    }
    const yearNum = query.year ? Number(query.year) || undefined : undefined;

    const [imdb, wikidata] = await Promise.all([
      fetchImdbSuggestion(q, yearNum),
      fetchWikidataMovie(q, yearNum),
    ]);

    if (!imdb && !wikidata) {
      return reply.status(404).send({ error: 'No se encontraron metadatos para esa película' });
    }

    const result: MovieMetadataResult = {
      title: wikidata?.title ?? imdb?.title ?? null,
      originalTitle: wikidata?.originalTitle ?? imdb?.title ?? null,
      director: wikidata?.director ?? null,
      year: wikidata?.year ?? imdb?.year ?? null,
      durationMin: wikidata?.durationMin ?? null,
      country: wikidata?.country ?? null,
      genres: wikidata?.genres ?? [],
      coverUrl: imdb?.coverUrl ?? null,
      source: [wikidata ? 'Wikidata/Wikipedia' : null, imdb ? 'IMDb' : null].filter(Boolean).join(' + '),
    };

    return result;
  });
}
