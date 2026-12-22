const APPLY = process.argv.includes('--apply');
const apiArg = process.argv.find((a) => a.startsWith('--api='));
const API_BASE = (
  apiArg ? apiArg.slice('--api='.length) : `http://127.0.0.1:${process.env.PORT ?? 3002}`
).replace(/\/+$/, '');

function normKey(raw: string): string {
  return raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '')
    .trim();
}

const CANONICAL_BY_ALIAS: Record<string, string> = {
  eeuu: 'Estados Unidos',
  usa: 'Estados Unidos',
  us: 'Estados Unidos',
  estadosunidos: 'Estados Unidos',
  unitedstates: 'Estados Unidos',
  esp: 'España',
  es: 'España',
  espana: 'España',
  spain: 'España',
  jap: 'Japón',
  jp: 'Japón',
  japon: 'Japón',
  japan: 'Japón',
  uk: 'Reino Unido',
  gb: 'Reino Unido',
  reinounido: 'Reino Unido',
  granbretana: 'Reino Unido',
  unitedkingdom: 'Reino Unido',
  fr: 'Francia',
  fra: 'Francia',
  francia: 'Francia',
  france: 'Francia',
  nz: 'Nueva Zelanda',
  nuevazelanda: 'Nueva Zelanda',
  newzealand: 'Nueva Zelanda',
  can: 'Canadá',
  ca: 'Canadá',
  canada: 'Canadá',
  aus: 'Australia',
  aust: 'Australia', // All 5 DB entries verified as Australian (Baz Luhrmann, LEGO Movie, Better Watch Out)
  au: 'Australia',
  australia: 'Australia',
  at: 'Austria',
  austria: 'Austria',
  it: 'Italia',
  ita: 'Italia',
  italia: 'Italia',
  italy: 'Italia',
  cor: 'Corea del Sur',
  kor: 'Corea del Sur',
  kr: 'Corea del Sur',
  corea: 'Corea del Sur',
  coreadelsur: 'Corea del Sur',
  southkorea: 'Corea del Sur',
  ale: 'Alemania',
  alem: 'Alemania',
  de: 'Alemania',
  alemania: 'Alemania',
  germany: 'Alemania',
  chi: 'China',
  cn: 'China',
  china: 'China',
  din: 'Dinamarca',
  dk: 'Dinamarca',
  dinamarca: 'Dinamarca',
  denmark: 'Dinamarca',
  hk: 'Hong Kong',
  hongkong: 'Hong Kong',
  ir: 'Irlanda',
  irl: 'Irlanda',
  ie: 'Irlanda',
  irlanda: 'Irlanda',
  ireland: 'Irlanda',
  hol: 'Países Bajos',
  nl: 'Países Bajos',
  holanda: 'Países Bajos',
  paisesbajos: 'Países Bajos',
  netherlands: 'Países Bajos',
  rus: 'Rusia',
  ru: 'Rusia',
  rusia: 'Rusia',
  russia: 'Rusia',
  sue: 'Suecia',
  suec: 'Suecia',
  se: 'Suecia',
  suecia: 'Suecia',
  sweden: 'Suecia',
  tai: 'Taiwán',
  taiw: 'Taiwán',
  tw: 'Taiwán',
  taiwan: 'Taiwán',
  nor: 'Noruega',
  no: 'Noruega',
  noruega: 'Noruega',
  norway: 'Noruega',
  bel: 'Bélgica',
  be: 'Bélgica',
  belgica: 'Bélgica',
  belgium: 'Bélgica',
  sui: 'Suiza',
  su: 'Suiza',
  ch: 'Suiza',
  suiza: 'Suiza',
  switzerland: 'Suiza',
  arg: 'Argentina',
  ar: 'Argentina',
  argentina: 'Argentina',
  fin: 'Finlandia',
  fi: 'Finlandia',
  finlandia: 'Finlandia',
  finland: 'Finlandia',
  paq: 'Pakistán',
  pak: 'Pakistán',
  pk: 'Pakistán',
  pakistan: 'Pakistán',
  gre: 'Grecia',
  gr: 'Grecia',
  grecia: 'Grecia',
  greece: 'Grecia',
  rc: 'República Checa',
  rch: 'República Checa',
  rchec: 'República Checa',
  cz: 'República Checa',
  chequia: 'República Checa',
  republicacheca: 'República Checa',
  czechrepublic: 'República Checa',
  bra: 'Brasil',
  bras: 'Brasil',
  br: 'Brasil',
  brasil: 'Brasil',
  brazil: 'Brasil',
  safr: 'Sudáfrica',
  sa: 'Sudáfrica',
  za: 'Sudáfrica',
  sudafrica: 'Sudáfrica',
  southafrica: 'Sudáfrica',
  ucra: 'Ucrania',
  uc: 'Ucrania',
  ua: 'Ucrania',
  ucrania: 'Ucrania',
  ukraine: 'Ucrania',
  rum: 'Rumanía',
  ro: 'Rumanía',
  rumania: 'Rumanía',
  romania: 'Rumanía',
  hung: 'Hungría',
  hu: 'Hungría',
  hungria: 'Hungría',
  hungary: 'Hungría',
  let: 'Letonia',
  lv: 'Letonia',
  letonia: 'Letonia',
  latvia: 'Letonia',
  iran: 'Irán',
  irn: 'Irán',
  serb: 'Serbia',
  rs: 'Serbia',
  serbia: 'Serbia',
  bulg: 'Bulgaria',
  bg: 'Bulgaria',
  bulgaria: 'Bulgaria',
  islandia: 'Islandia',
  is: 'Islandia',
  iceland: 'Islandia',
  mex: 'México',
  mx: 'México',
  mexico: 'México',
  pol: 'Polonia',
  pl: 'Polonia',
  polonia: 'Polonia',
  poland: 'Polonia',
  por: 'Portugal',
  pt: 'Portugal',
  portugal: 'Portugal',
  ind: 'India',
  in: 'India',
  india: 'India',
};

function normalizeCountryValue(raw: string | null | undefined): {
  next: string | null;
  unknown: string[];
} {
  const clean = raw?.trim();
  if (!clean) return { next: null, unknown: [] };

  const parts = clean
    .split(/\s*[/,]\s*/)
    .map((p) => p.trim())
    .filter(Boolean);

  const mapped: string[] = [];
  const unknown: string[] = [];
  for (const part of parts) {
    const canonical = CANONICAL_BY_ALIAS[normKey(part)];
    if (canonical) {
      mapped.push(canonical);
    } else {
      mapped.push(part);
      unknown.push(part);
    }
  }
  return { next: mapped.join(' / '), unknown };
}

async function apiJson<T>(urlPath: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${urlPath}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`${init?.method ?? 'GET'} ${urlPath} → HTTP ${res.status}: ${body}`);
  }
  return (await res.json()) as T;
}

async function main() {
  console.log(
    `🌍 Normalizador de países ${APPLY ? '(APLICANDO CAMBIOS --apply)' : '(MODO DRY-RUN por defecto; usa --apply para escribir)'}`,
  );
  console.log(`   API: ${API_BASE}`);

  const [movies, series] = await Promise.all([
    apiJson<Array<{ id: number; title: string; country?: string | null }>>('/api/movies'),
    apiJson<Array<{ id: number; title: string; country?: string | null }>>('/api/series'),
  ]);

  let movieUpdates = 0;
  let seriesUpdates = 0;
  const changesByPair = new Map<string, number>();
  const unknownSet = new Set<string>();

  for (const m of movies) {
    if (!m.country?.trim()) continue;
    const { next, unknown } = normalizeCountryValue(m.country);
    unknown.forEach((u) => unknownSet.add(u));
    if (next && next !== m.country) {
      movieUpdates++;
      const k = `${m.country} → ${next}`;
      changesByPair.set(k, (changesByPair.get(k) ?? 0) + 1);
      if (APPLY) {
        await apiJson(`/api/movies/${m.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ country: next }),
        });
      }
    }
  }

  for (const s of series) {
    if (!s.country?.trim()) continue;
    const { next, unknown } = normalizeCountryValue(s.country);
    unknown.forEach((u) => unknownSet.add(u));
    if (next && next !== s.country) {
      seriesUpdates++;
      const k = `${s.country} → ${next}`;
      changesByPair.set(k, (changesByPair.get(k) ?? 0) + 1);
      if (APPLY) {
        await apiJson(`/api/series/${s.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ country: next }),
        });
      }
    }
  }

  console.log(`\n📊 Resumen:`);
  console.log(`   Películas a actualizar: ${movieUpdates}`);
  console.log(`   Series a actualizar: ${seriesUpdates}`);
  if (changesByPair.size > 0) {
    console.log('\n   Conversiones:');
    for (const [pair, count] of [...changesByPair.entries()].sort((a, b) => b[1] - a[1])) {
      console.log(`     - ${pair} (${count})`);
    }
  }
  if (unknownSet.size > 0) {
    console.log(`\n   Valores sin mapeo (se conservan intactos): ${[...unknownSet].join(', ')}`);
  }
}

main().catch((err) => {
  console.error('❌ Error:', err);
  process.exit(1);
});
