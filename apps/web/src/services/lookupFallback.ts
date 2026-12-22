import { normalizeCountryName, normalizeGenres } from '@movies-db/shared';
import type { MovieLookupMetadata } from './syncService';

async function resolveWikidataLabels(qids: string[]): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  const unique = [...new Set(qids.filter(Boolean))].slice(0, 20);
  if (unique.length === 0) return map;
  try {
    const url = `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${unique.join('|')}&props=labels&languages=es|en&format=json&origin=*`;
    const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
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

export async function lookupMovieMetadataDirect(
  query: string,
  year?: number | null,
): Promise<MovieLookupMetadata | null> {
  try {
    const searchTerm = year ? `${query} ${year} película` : `${query} película`;
    const wpUrl = `https://es.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(searchTerm)}&format=json&srlimit=3&origin=*`;
    const wpRes = await fetch(wpUrl, { signal: AbortSignal.timeout(5000) });
    if (!wpRes.ok) return null;
    const wpData = (await wpRes.json()) as {
      query?: { search?: Array<{ title?: string }> };
    };
    const pageTitle = wpData.query?.search?.[0]?.title;
    if (!pageTitle) return null;

    const ppUrl = `https://es.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(pageTitle)}&prop=pageprops&format=json&origin=*`;
    const ppRes = await fetch(ppUrl, { signal: AbortSignal.timeout(5000) });
    if (!ppRes.ok) return null;
    const ppData = (await ppRes.json()) as {
      query?: { pages?: Record<string, { pageprops?: { wikibase_item?: string } }> };
    };
    const page = Object.values(ppData.query?.pages ?? {})[0];
    const qid = page?.pageprops?.wikibase_item;
    if (!qid) return null;

    const wdUrl = `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${qid}&props=labels|claims&languages=es|en&format=json&origin=*`;
    const wdRes = await fetch(wdUrl, { signal: AbortSignal.timeout(5000) });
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
      coverUrl: null,
      source: 'Wikidata/Wikipedia (directo)',
    };
  } catch {
    return null;
  }
}
