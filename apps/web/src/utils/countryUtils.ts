import {
  COUNTRY_ALIAS_TO_CODE,
  COUNTRY_BY_CODE,
  COUNTRY_OPTIONS,
  normalizeCountryKey,
  normalizeCountryName,
  type CountryInfo,
} from '@movies-db/shared';

export { COUNTRY_OPTIONS, normalizeCountryName, type CountryInfo };

export interface FormattedCountry {
  text: string;
  tooltip: string;
}

/**
 * Formats a raw country string (including abbreviations like "EEUU", "Esp", "Kor"
 * or coproductions like "Chi / Jap") as "flag + code" with full name tooltip.
 */
export function formatCountryBadge(raw?: string | null): FormattedCountry | null {
  const clean = raw?.trim();
  if (!clean) return null;

  const parts = clean
    .split(/\s*[/,]\s*/)
    .map((p) => p.trim())
    .filter(Boolean);

  if (parts.length === 0) return null;

  const formattedParts: string[] = [];
  const tooltipParts: string[] = [];

  for (const part of parts) {
    const code = COUNTRY_ALIAS_TO_CODE[normalizeCountryKey(part)];
    const info = code ? COUNTRY_BY_CODE.get(code) : undefined;
    if (info) {
      formattedParts.push(`${info.flag} ${info.code}`);
      tooltipParts.push(info.name);
    } else {
      formattedParts.push(part);
      tooltipParts.push(part);
    }
  }

  return {
    text: formattedParts.join(' / '),
    tooltip: tooltipParts.join(' / '),
  };
}
