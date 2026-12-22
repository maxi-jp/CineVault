export interface CountryInfo {
  flag: string;
  code: string;
  name: string;
}

const COUNTRIES: CountryInfo[] = [
  { flag: '🇺🇸', code: 'US', name: 'Estados Unidos' },
  { flag: '🇪🇸', code: 'ES', name: 'España' },
  { flag: '🇯🇵', code: 'JP', name: 'Japón' },
  { flag: '🇬🇧', code: 'UK', name: 'Reino Unido' },
  { flag: '🇫🇷', code: 'FR', name: 'Francia' },
  { flag: '🇳🇿', code: 'NZ', name: 'Nueva Zelanda' },
  { flag: '🇨🇦', code: 'CA', name: 'Canadá' },
  { flag: '🇦🇺', code: 'AU', name: 'Australia' },
  { flag: '🇦🇹', code: 'AT', name: 'Austria' },
  { flag: '🇮🇹', code: 'IT', name: 'Italia' },
  { flag: '🇰🇷', code: 'KR', name: 'Corea del Sur' },
  { flag: '🇩🇪', code: 'DE', name: 'Alemania' },
  { flag: '🇨🇳', code: 'CN', name: 'China' },
  { flag: '🇩🇰', code: 'DK', name: 'Dinamarca' },
  { flag: '🇭🇰', code: 'HK', name: 'Hong Kong' },
  { flag: '🇮🇪', code: 'IE', name: 'Irlanda' },
  { flag: '🇳🇱', code: 'NL', name: 'Países Bajos' },
  { flag: '🇷🇺', code: 'RU', name: 'Rusia' },
  { flag: '🇸🇪', code: 'SE', name: 'Suecia' },
  { flag: '🇹🇼', code: 'TW', name: 'Taiwán' },
  { flag: '🇳🇴', code: 'NO', name: 'Noruega' },
  { flag: '🇧🇪', code: 'BE', name: 'Bélgica' },
  { flag: '🇨🇭', code: 'CH', name: 'Suiza' },
  { flag: '🇦🇷', code: 'AR', name: 'Argentina' },
  { flag: '🇫🇮', code: 'FI', name: 'Finlandia' },
  { flag: '🇵🇰', code: 'PK', name: 'Pakistán' },
  { flag: '🇬🇷', code: 'GR', name: 'Grecia' },
  { flag: '🇨🇿', code: 'CZ', name: 'República Checa' },
  { flag: '🇧🇷', code: 'BR', name: 'Brasil' },
  { flag: '🇿🇦', code: 'ZA', name: 'Sudáfrica' },
  { flag: '🇺🇦', code: 'UA', name: 'Ucrania' },
  { flag: '🇲🇽', code: 'MX', name: 'México' },
  { flag: '🇵🇱', code: 'PL', name: 'Polonia' },
  { flag: '🇵🇹', code: 'PT', name: 'Portugal' },
  { flag: '🇮🇳', code: 'IN', name: 'India' },
  { flag: '🇷🇴', code: 'RO', name: 'Rumanía' },
  { flag: '🇭🇺', code: 'HU', name: 'Hungría' },
  { flag: '🇱🇻', code: 'LV', name: 'Letonia' },
  { flag: '🇮🇷', code: 'IR', name: 'Irán' },
  { flag: '🇷🇸', code: 'RS', name: 'Serbia' },
  { flag: '🇧🇬', code: 'BG', name: 'Bulgaria' },
  { flag: '🇮🇸', code: 'IS', name: 'Islandia' },
];

const BY_CODE = new Map(COUNTRIES.map((c) => [c.code, c]));

function normKey(raw: string): string {
  return raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '')
    .trim();
}

const ALIAS_TO_CODE: Record<string, string> = {
  eeuu: 'US',
  usa: 'US',
  us: 'US',
  estadosunidos: 'US',
  unitedstates: 'US',
  esp: 'ES',
  es: 'ES',
  espana: 'ES',
  spain: 'ES',
  jap: 'JP',
  jp: 'JP',
  japon: 'JP',
  japan: 'JP',
  uk: 'UK',
  gb: 'UK',
  reinounido: 'UK',
  granbretana: 'UK',
  unitedkingdom: 'UK',
  fr: 'FR',
  fra: 'FR',
  francia: 'FR',
  france: 'FR',
  nz: 'NZ',
  nuevazelanda: 'NZ',
  newzealand: 'NZ',
  can: 'CA',
  ca: 'CA',
  canada: 'CA',
  aus: 'AU',
  aust: 'AU',
  au: 'AU',
  australia: 'AU',
  at: 'AT',
  austria: 'AT',
  it: 'IT',
  ita: 'IT',
  italia: 'IT',
  italy: 'IT',
  cor: 'KR',
  kor: 'KR',
  kr: 'KR',
  corea: 'KR',
  coreadelsur: 'KR',
  southkorea: 'KR',
  ale: 'DE',
  alem: 'DE',
  de: 'DE',
  alemania: 'DE',
  germany: 'DE',
  chi: 'CN',
  cn: 'CN',
  china: 'CN',
  din: 'DK',
  dk: 'DK',
  dinamarca: 'DK',
  denmark: 'DK',
  hk: 'HK',
  hongkong: 'HK',
  ir: 'IE',
  irl: 'IE',
  ie: 'IE',
  irlanda: 'IE',
  ireland: 'IE',
  hol: 'NL',
  nl: 'NL',
  holanda: 'NL',
  paisesbajos: 'NL',
  netherlands: 'NL',
  rus: 'RU',
  ru: 'RU',
  rusia: 'RU',
  russia: 'RU',
  sue: 'SE',
  suec: 'SE',
  se: 'SE',
  suecia: 'SE',
  sweden: 'SE',
  tai: 'TW',
  taiw: 'TW',
  tw: 'TW',
  taiwan: 'TW',
  nor: 'NO',
  no: 'NO',
  noruega: 'NO',
  norway: 'NO',
  bel: 'BE',
  be: 'BE',
  belgica: 'BE',
  belgium: 'BE',
  sui: 'CH',
  su: 'CH',
  ch: 'CH',
  suiza: 'CH',
  switzerland: 'CH',
  arg: 'AR',
  ar: 'AR',
  argentina: 'AR',
  fin: 'FI',
  fi: 'FI',
  finlandia: 'FI',
  finland: 'FI',
  paq: 'PK',
  pak: 'PK',
  pk: 'PK',
  pakistan: 'PK',
  gre: 'GR',
  gr: 'GR',
  grecia: 'GR',
  greece: 'GR',
  rc: 'CZ',
  rch: 'CZ',
  rchec: 'CZ',
  cz: 'CZ',
  chequia: 'CZ',
  republicacheca: 'CZ',
  czechrepublic: 'CZ',
  bra: 'BR',
  bras: 'BR',
  br: 'BR',
  brasil: 'BR',
  brazil: 'BR',
  safr: 'ZA',
  sa: 'ZA',
  za: 'ZA',
  sudafrica: 'ZA',
  southafrica: 'ZA',
  ucra: 'UA',
  uc: 'UA',
  ua: 'UA',
  ucrania: 'UA',
  ukraine: 'UA',
  rum: 'RO',
  ro: 'RO',
  rumania: 'RO',
  romania: 'RO',
  hung: 'HU',
  hu: 'HU',
  hungria: 'HU',
  hungary: 'HU',
  let: 'LV',
  lv: 'LV',
  letonia: 'LV',
  latvia: 'LV',
  iran: 'IR',
  irn: 'IR',
  serb: 'RS',
  rs: 'RS',
  serbia: 'RS',
  bulg: 'BG',
  bg: 'BG',
  bulgaria: 'BG',
  islandia: 'IS',
  is: 'IS',
  iceland: 'IS',
  mex: 'MX',
  mx: 'MX',
  mexico: 'MX',
  pol: 'PL',
  pl: 'PL',
  polonia: 'PL',
  poland: 'PL',
  por: 'PT',
  pt: 'PT',
  portugal: 'PT',
  ind: 'IN',
  in: 'IN',
  india: 'IN',
};

const TOP_COUNTRY_CODES = ['US', 'ES', 'JP'];

export const COUNTRY_OPTIONS: string[] = [
  ...TOP_COUNTRY_CODES.map((code) => BY_CODE.get(code)!.name),
  ...COUNTRIES.filter((c) => !TOP_COUNTRY_CODES.includes(c.code))
    .map((c) => c.name)
    .sort((a, b) => a.localeCompare(b, 'es')),
];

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
    const code = ALIAS_TO_CODE[normKey(part)];
    const info = code ? BY_CODE.get(code) : undefined;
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
