import {
  COUNTRY_ALIAS_TO_CODE,
  COUNTRY_BY_CODE,
  normalizeCountryKey,
} from '@movies-db/shared';

const APPLY = process.argv.includes('--apply');
const apiArg = process.argv.find((a) => a.startsWith('--api='));
const API_BASE = (
  apiArg ? apiArg.slice('--api='.length) : `http://127.0.0.1:${process.env.PORT ?? 3002}`
).replace(/\/+$/, '');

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
    const code = COUNTRY_ALIAS_TO_CODE[normalizeCountryKey(part)];
    const canonical = code ? COUNTRY_BY_CODE.get(code)?.name : undefined;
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
