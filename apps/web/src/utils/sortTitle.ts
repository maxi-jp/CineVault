const LEADING_ARTICLE_RE = /^(el|la|los|las|un|una|unos|unas|the|a|an)\s+/i;

export interface SortableMediaItem {
  title?: string | null;
  sortTitle?: string | null;
}

/**
 * Returns the effective alphabetical sort key for a movie or series:
 * 1) Explicit `sortTitle` if provided (for sagas, custom ordering, etc.)
 * 2) `title` with common leading Spanish/English articles stripped
 */
export function getSortTitle(item?: SortableMediaItem | null): string {
  const custom = item?.sortTitle?.trim();
  if (custom) return custom;
  const raw = (item?.title ?? '').trim();
  return raw.replace(LEADING_ARTICLE_RE, '');
}

export function compareSortTitle(
  a?: SortableMediaItem | null,
  b?: SortableMediaItem | null,
): number {
  return getSortTitle(a).localeCompare(getSortTitle(b), 'es', { numeric: true });
}
