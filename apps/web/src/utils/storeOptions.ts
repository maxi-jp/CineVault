import { DIGITAL_FORMAT_OPTIONS, DIGITAL_QUALITY_OPTIONS } from '@movies-db/shared';
import type { MovieEntryRow, SeriesEntryRow } from '../db/localDb';

function parseEnvList(raw: string | undefined): string[] {
  return (raw ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

export function buildDigitalFormatOptions(
  movieEntries: Pick<MovieEntryRow, 'digitalFormat'>[],
  seriesEntries: Pick<SeriesEntryRow, 'digitalFormat'>[],
): string[] {
  const envList = parseEnvList(import.meta.env.VITE_DIGITAL_FORMAT_OPTIONS as string | undefined);
  const base = envList.length > 0 ? envList : [...DIGITAL_FORMAT_OPTIONS];
  const set = new Set<string>(base);
  movieEntries.forEach((e) => {
    const val = e.digitalFormat?.trim();
    if (val) set.add(val);
  });
  seriesEntries.forEach((e) => {
    const val = e.digitalFormat?.trim();
    if (val) set.add(val);
  });
  return [...set];
}

export function buildDigitalQualityOptions(
  movieEntries: Pick<MovieEntryRow, 'digitalQuality'>[],
  seriesEntries: Pick<SeriesEntryRow, 'digitalQuality'>[],
): string[] {
  const envList = parseEnvList(import.meta.env.VITE_DIGITAL_QUALITY_OPTIONS as string | undefined);
  const base = envList.length > 0 ? envList : [...DIGITAL_QUALITY_OPTIONS];
  const set = new Set<string>(base);
  movieEntries.forEach((e) => {
    const val = e.digitalQuality?.trim();
    if (val) set.add(val);
  });
  seriesEntries.forEach((e) => {
    const val = e.digitalQuality?.trim();
    if (val) set.add(val);
  });
  return [...set];
}

export function buildStoreOptions(
  movieEntries: Pick<MovieEntryRow, 'store'>[],
  seriesEntries: Pick<SeriesEntryRow, 'store'>[],
): string[] {
  const envStores = parseEnvList(import.meta.env.VITE_STORE_OPTIONS as string | undefined);
  const set = new Set<string>(envStores);
  movieEntries.forEach((e) => {
    const val = e.store?.trim();
    if (val) set.add(val);
  });
  seriesEntries.forEach((e) => {
    const val = e.store?.trim();
    if (val) set.add(val);
  });
  return [...set].sort((a, b) => a.localeCompare(b, 'es'));
}
