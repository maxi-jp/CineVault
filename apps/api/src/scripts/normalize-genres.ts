import { normalizeGenres } from '@movies-db/shared';

const APPLY = process.argv.includes('--apply');
const apiArg = process.argv.find((a) => a.startsWith('--api='));
const API_BASE = (
  apiArg ? apiArg.slice('--api='.length) : `http://127.0.0.1:${process.env.PORT ?? 3002}`
).replace(/\/+$/, '');

function arraysEqual(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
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
    `🏷️  Normalizador de géneros ${APPLY ? '(APLICANDO CAMBIOS --apply)' : '(MODO DRY-RUN por defecto; usa --apply para escribir)'}`,
  );
  console.log(`   API: ${API_BASE}`);

  const [movies, series] = await Promise.all([
    apiJson<Array<{ id: number; title: string; genres?: string[] | null }>>('/api/movies'),
    apiJson<Array<{ id: number; title: string; genres?: string[] | null }>>('/api/series'),
  ]);

  const beforeDistinct = new Set<string>();
  const afterDistinct = new Set<string>();
  const tagChanges = new Map<string, number>();
  let movieUpdates = 0;
  let seriesUpdates = 0;

  const processItem = async (
    kind: 'movies' | 'series',
    item: { id: number; title: string; genres?: string[] | null },
  ): Promise<boolean> => {
    const prev = item.genres ?? [];
    for (const g of prev) beforeDistinct.add(g);
    const next = normalizeGenres(prev);
    for (const g of next) afterDistinct.add(g);

    if (arraysEqual(prev, next)) return false;

    for (const g of prev) {
      const mapped = normalizeGenres([g]);
      if (mapped.length !== 1 || mapped[0] !== g) {
        const key = `${g} → ${mapped.join(' + ')}`;
        tagChanges.set(key, (tagChanges.get(key) ?? 0) + 1);
      }
    }

    if (APPLY) {
      await apiJson(`/api/${kind}/${item.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ genres: next }),
      });
    }
    return true;
  };

  for (const m of movies) {
    if (await processItem('movies', m)) movieUpdates++;
  }
  for (const s of series) {
    if (await processItem('series', s)) seriesUpdates++;
  }

  console.log(`\n📊 Resumen:`);
  console.log(`   Géneros distintos antes:   ${beforeDistinct.size}`);
  console.log(`   Géneros distintos después: ${afterDistinct.size}`);
  console.log(`   Películas a actualizar:    ${movieUpdates}`);
  console.log(`   Series a actualizar:       ${seriesUpdates}`);

  const topChanges = [...tagChanges.entries()].sort((a, b) => b[1] - a[1]);
  console.log(`\n   Top 35 conversiones de etiquetas (de ${topChanges.length} reglas activadas):`);
  for (const [pair, count] of topChanges.slice(0, 35)) {
    console.log(`     - ${pair} (${count})`);
  }
}

main().catch((err) => {
  console.error('❌ Error:', err);
  process.exit(1);
});
