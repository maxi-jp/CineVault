import type { SyncMutation } from '@movies-db/shared';
import { localDb } from '../db/localDb';

const API_URL_STORAGE_KEY = 'cinevault_api_url';
const SNAPSHOT_ETAG_KEY = 'cinevault_snapshot_etag';

export function getApiBaseUrl(): string {
  const saved = localStorage.getItem(API_URL_STORAGE_KEY);
  return saved ? saved.replace(/\/+$/, '') : '';
}

export function setApiBaseUrl(url: string): void {
  const cleaned = url.trim().replace(/\/+$/, '');
  if (!cleaned) {
    localStorage.removeItem(API_URL_STORAGE_KEY);
  } else {
    localStorage.setItem(API_URL_STORAGE_KEY, cleaned);
  }
  localStorage.removeItem(SNAPSHOT_ETAG_KEY);
}

export function apiUrl(path: string): string {
  return `${getApiBaseUrl()}${path}`;
}

export function getCoverSrc(
  kind: 'movie' | 'series' | 'movie-entry' | 'series-entry',
  id: number,
  url?: string | null,
): string | null {
  const clean = url?.trim();
  if (!clean) return null;
  if (clean.startsWith('/api/covers/uploaded/')) {
    return apiUrl(clean);
  }
  if (clean.startsWith('/api/') || clean.startsWith('data:')) return clean;
  if (id > 0) {
    return apiUrl(`/api/covers/${kind}/${id}?u=${encodeURIComponent(clean)}`);
  }
  return clean;
}

export async function uploadCoverFile(file: File): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer la imagen'));
    reader.onload = () => {
      const rawResult = String(reader.result ?? '');
      const img = new Image();
      img.onload = () => {
        const maxDim = 1200;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const scale = maxDim / Math.max(width, height);
          width = Math.round(width * scale);
          height = Math.round(height * scale);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(rawResult);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/webp', 0.88));
      };
      img.onerror = () => resolve(rawResult);
      img.src = rawResult;
    };
    reader.readAsDataURL(file);
  });

  const res = await fetch(apiUrl('/api/covers/upload'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ imageData: dataUrl }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error ?? `Error al subir imagen (${res.status})`);
  }
  const data = (await res.json()) as { url: string };
  return data.url;
}

export interface MovieLookupMetadata {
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

export async function lookupMovieMetadata(
  query: string,
  year?: number | null,
): Promise<MovieLookupMetadata> {
  const params = new URLSearchParams({ q: query });
  if (year) params.set('year', String(year));
  try {
    const res = await fetch(apiUrl(`/api/movies/lookup?${params.toString()}`), {
      signal: AbortSignal.timeout(4000),
    });
    if (res.ok) {
      return (await res.json()) as MovieLookupMetadata;
    }
    if (res.status === 400 || res.status === 404) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error ?? `No se pudieron obtener metadatos (${res.status})`);
    }
  } catch (err) {
    // Only fall back on network/timeout errors (not explicit 400/404 validation responses)
    if (err instanceof Error && (err.message.includes('No se encontraron') || err.message.includes('Se requiere'))) {
      throw err;
    }
  }

  // Fallback directly to Wikipedia ES + Wikidata (supports CORS via origin=*)
  const { lookupMovieMetadataDirect } = await import('./lookupFallback');
  const direct = await lookupMovieMetadataDirect(query, year);
  if (direct) return direct;
  throw new Error('No se pudo conectar con la API ni con Wikidata/Wikipedia (sin conexión)');
}

export async function checkApiHealth(): Promise<boolean> {
  try {
    const res = await fetch(apiUrl('/api/health'), {
      signal: AbortSignal.timeout(3500),
    });
    return res.ok;
  } catch {
    return false;
  }
}

let flushInFlight: Promise<{ pushed: number; remaining: number }> | null = null;

export async function pushPendingMutations(): Promise<{ pushed: number; remaining: number }> {
  if (flushInFlight) return flushInFlight;

  flushInFlight = (async () => {
    const queued = await localDb.syncQueue.orderBy('createdAt').toArray();
    if (queued.length === 0) return { pushed: 0, remaining: 0 };

    const res = await fetch(apiUrl('/api/sync/push'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mutations: queued }),
      signal: AbortSignal.timeout(20000),
    });

    if (!res.ok) {
      throw new Error(`Error al sincronizar (${res.status})`);
    }

    const data = (await res.json()) as {
      appliedIds?: string[];
      results?: Array<{ id: string; ok: boolean }>;
    };
    const succeededIds =
      data.appliedIds ?? (data.results ?? []).filter((r) => r.ok).map((r) => r.id);

    if (succeededIds.length > 0) {
      await localDb.syncQueue.bulkDelete(succeededIds);
    }
    const remaining = await localDb.syncQueue.count();
    return { pushed: succeededIds.length, remaining };
  })();

  try {
    return await flushInFlight;
  } finally {
    flushInFlight = null;
  }
}

export async function syncFromServer(opts?: { force?: boolean }): Promise<{
  syncedAt: string;
  online: boolean;
  unchanged?: boolean;
}> {
  try {
    // Push-before-Pull: always flush queued offline mutations before pulling snapshot
    const pushRes = await pushPendingMutations();
    if (pushRes.pushed > 0 || opts?.force) {
      localStorage.removeItem(SNAPSHOT_ETAG_KEY);
    }

    const prevEtag = opts?.force ? null : localStorage.getItem(SNAPSHOT_ETAG_KEY);
    const res = await fetch(apiUrl('/api/sync/snapshot'), {
      cache: 'no-store',
      headers: prevEtag ? { 'If-None-Match': prevEtag } : undefined,
      signal: AbortSignal.timeout(20000),
    });

    if (res.status === 304) {
      const last = await localDb.meta.get('lastSyncedAt');
      return {
        syncedAt: last?.value ?? new Date().toISOString(),
        online: true,
        unchanged: true,
      };
    }

    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    const newEtag = res.headers.get('etag');
    const snap = await res.json();
    await localDb.transaction(
      'rw',
      [
        localDb.storageMedia,
        localDb.movies,
        localDb.series,
        localDb.episodes,
        localDb.movieEntries,
        localDb.seriesEntries,
        localDb.watchlistEntries,
        localDb.wantedItems,
        localDb.meta,
      ],
      async () => {
        await Promise.all([
          localDb.storageMedia.clear(),
          localDb.movies.clear(),
          localDb.series.clear(),
          localDb.episodes.clear(),
          localDb.movieEntries.clear(),
          localDb.seriesEntries.clear(),
          localDb.watchlistEntries.clear(),
          localDb.wantedItems.clear(),
        ]);
        await Promise.all([
          localDb.storageMedia.bulkPut(snap.storageMedia ?? []),
          localDb.movies.bulkPut(snap.movies ?? []),
          localDb.series.bulkPut(snap.series ?? []),
          localDb.episodes.bulkPut(snap.episodes ?? []),
          localDb.movieEntries.bulkPut(snap.movieEntries ?? []),
          localDb.seriesEntries.bulkPut(snap.seriesEntries ?? []),
          localDb.watchlistEntries.bulkPut(snap.watchlistEntries ?? []),
          localDb.wantedItems.bulkPut(snap.wantedItems ?? []),
          localDb.meta.put({ key: 'lastSyncedAt', value: snap.syncedAt ?? new Date().toISOString() }),
        ]);
      },
    );
    if (newEtag) {
      localStorage.setItem(SNAPSHOT_ETAG_KEY, newEtag);
    }
    return { syncedAt: snap.syncedAt, online: true };
  } catch {
    const last = await localDb.meta.get('lastSyncedAt');
    return { syncedAt: last?.value ?? '', online: false };
  }
}

type EntityName = SyncMutation['entity'];

const endpointMap: Record<EntityName, string> = {
  storage_media: '/api/storage',
  movies: '/api/movies',
  series: '/api/series',
  episodes: '/api/episodes',
  movie_entries: '/api/movie-entries',
  series_entries: '/api/series-entries',
  watchlist_entries: '/api/watchlist',
  wanted_items: '/api/wanted',
};

function getDexieTable(entity: EntityName) {
  switch (entity) {
    case 'storage_media':
      return localDb.storageMedia;
    case 'movies':
      return localDb.movies;
    case 'series':
      return localDb.series;
    case 'episodes':
      return localDb.episodes;
    case 'movie_entries':
      return localDb.movieEntries;
    case 'series_entries':
      return localDb.seriesEntries;
    case 'watchlist_entries':
      return localDb.watchlistEntries;
    case 'wanted_items':
      return localDb.wantedItems;
  }
}

export async function mutateOfflineFirst<T extends { id: number }>(
  entity: EntityName,
  action: 'create' | 'update' | 'delete',
  opts: { recordId?: number; payload?: Record<string, unknown> },
): Promise<{ synced: boolean; record?: T }> {
  const table = getDexieTable(entity) as any;
  const endpoint = endpointMap[entity];
  const hasNegativeRefs =
    (opts.recordId !== undefined && opts.recordId < 0) ||
    Object.values(opts.payload ?? {}).some((v) => typeof v === 'number' && v < 0);

  if (navigator.onLine && !hasNegativeRefs) {
    try {
      if (action === 'create' && opts.payload) {
        const res = await fetch(apiUrl(endpoint), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(opts.payload),
          signal: AbortSignal.timeout(10000),
        });
        if (!res.ok) throw new Error('API create failed');
        const created = (await res.json()) as T;
        await table.put(created);
        return { synced: true, record: created };
      }
      if (action === 'update' && opts.recordId && opts.payload) {
        const res = await fetch(apiUrl(`${endpoint}/${opts.recordId}`), {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(opts.payload),
          signal: AbortSignal.timeout(10000),
        });
        if (!res.ok) throw new Error('API update failed');
        const updated = (await res.json()) as T;
        await table.put(updated);
        return { synced: true, record: updated };
      }
      if (action === 'delete' && opts.recordId) {
        const res = await fetch(apiUrl(`${endpoint}/${opts.recordId}`), {
          method: 'DELETE',
          signal: AbortSignal.timeout(10000),
        });
        if (!res.ok) throw new Error('API delete failed');
        await table.delete(opts.recordId);
        return { synced: true };
      }
    } catch {
      // Fall through to offline optimistic write + syncQueue
    }
  }

  // Offline fallback: apply optimistically in IndexedDB + queue mutation with tempId
  const mutId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  if (action === 'create' && opts.payload) {
    const tempId = -Math.floor(Math.random() * 1_000_000) - 1;
    const localRecord = { id: tempId, ...opts.payload } as T;
    await table.put(localRecord);
    await localDb.syncQueue.put({
      id: mutId,
      entity,
      action: 'create',
      tempId,
      payload: opts.payload,
      createdAt: new Date().toISOString(),
    });
    return { synced: false, record: localRecord };
  }
  if (action === 'update' && opts.recordId !== undefined && opts.payload) {
    const existing = await table.get(opts.recordId);
    const updated = { ...(existing ?? { id: opts.recordId }), ...opts.payload } as T;
    await table.put(updated);
    await localDb.syncQueue.put({
      id: mutId,
      entity,
      action: 'update',
      recordId: opts.recordId,
      payload: opts.payload,
      createdAt: new Date().toISOString(),
    });
    return { synced: false, record: updated };
  }
  if (action === 'delete' && opts.recordId !== undefined) {
    await table.delete(opts.recordId);
    await localDb.syncQueue.put({
      id: mutId,
      entity,
      action: 'delete',
      recordId: opts.recordId,
      createdAt: new Date().toISOString(),
    });
    return { synced: false };
  }
  return { synced: false };
}
