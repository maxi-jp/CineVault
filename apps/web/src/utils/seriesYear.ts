import type { SeriesEntryRow, SeriesRow } from '../db/localDb';

export function isSeasonGreaterThanOne(seasonLabel: string): boolean {
  const match = seasonLabel.trim().match(/\d+/);
  return match ? Number(match[0]) > 1 : false;
}

export function getSeasonDisplayYear(
  entry: Pick<SeriesEntryRow, 'seasonLabel' | 'seasonYear'>,
  serie?: Pick<SeriesRow, 'startYear'>,
): number | null | undefined {
  if (isSeasonGreaterThanOne(entry.seasonLabel) && entry.seasonYear != null) {
    return entry.seasonYear;
  }
  return serie?.startYear;
}
