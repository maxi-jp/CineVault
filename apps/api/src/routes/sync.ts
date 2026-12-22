import type { FastifyInstance } from 'fastify';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { SyncMutationSchema } from '@movies-db/shared';
import { getDb, getDataVersion, bumpDataVersion } from '../db/client.js';
import {
  storageMedia,
  movies,
  series,
  episodes,
  movieEntries,
  seriesEntries,
  watchlistEntries,
  wantedItems,
  processedMutations,
} from '../db/schema.js';
import { cacheRemoteCoverToDisk } from './covers.js';

function assertNoNegativeIds(entity: string, action: string, row: Record<string, unknown>): void {
  for (const [k, v] of Object.entries(row)) {
    if ((k === 'id' || k.endsWith('Id')) && typeof v === 'number' && v < 0) {
      throw new Error(`Unresolved negative ID ${k}=${v} in ${entity}:${action}`);
    }
  }
}

export async function syncRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/sync/snapshot', async (req, reply) => {
    const etag = `"snap-${getDataVersion()}"`;
    if (req.headers['if-none-match'] === etag) {
      return reply.status(304).send();
    }

    const db = getDb();
    const [
      allStorage,
      allMovies,
      allSeries,
      allEpisodes,
      allMovieEntries,
      allSeriesEntries,
      allWatchlist,
      allWanted,
    ] = await Promise.all([
      db.select().from(storageMedia),
      db.select().from(movies),
      db.select().from(series),
      db.select().from(episodes),
      db.select().from(movieEntries),
      db.select().from(seriesEntries),
      db.select().from(watchlistEntries),
      db.select().from(wantedItems),
    ]);

    reply.header('ETag', etag);
    reply.header('Cache-Control', 'no-cache');
    return {
      version: getDataVersion(),
      syncedAt: new Date().toISOString(),
      storageMedia: allStorage,
      movies: allMovies,
      series: allSeries,
      episodes: allEpisodes,
      movieEntries: allMovieEntries,
      seriesEntries: allSeriesEntries,
      watchlistEntries: allWatchlist,
      wantedItems: allWanted,
    };
  });

  app.post('/api/sync/push', async (req, reply) => {
    const parsed = z.object({ mutations: z.array(SyncMutationSchema) }).safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Invalid sync payload', details: parsed.error.flatten() });
    }

    const db = getDb();
    const appliedIds: string[] = [];
    const results: Array<{ id: string; ok: boolean; recordId?: number; error?: string }> = [];

    // Request-scoped temporary negative-ID -> real PostgreSQL serial ID maps
    const tempMaps = {
      storage_media: new Map<number, number>(),
      movies: new Map<number, number>(),
      series: new Map<number, number>(),
      episodes: new Map<number, number>(),
      movie_entries: new Map<number, number>(),
      series_entries: new Map<number, number>(),
      watchlist_entries: new Map<number, number>(),
      wanted_items: new Map<number, number>(),
    };

    const tableMap = {
      storage_media: storageMedia,
      movies,
      series,
      episodes,
      movie_entries: movieEntries,
      series_entries: seriesEntries,
      watchlist_entries: watchlistEntries,
      wanted_items: wantedItems,
    } as const;

    const resolveId = (entity: keyof typeof tempMaps, raw: unknown): number | undefined => {
      if (raw === null || raw === undefined || raw === '') return undefined;
      const n = Number(raw);
      if (!Number.isFinite(n)) return undefined;
      return n < 0 ? (tempMaps[entity].get(n) ?? n) : n;
    };

    const resolveForeignKeys = (payload: Record<string, unknown>): Record<string, unknown> => {
      const next = { ...payload };
      if ('storageId' in next && next.storageId != null) {
        next.storageId = resolveId('storage_media', next.storageId) ?? next.storageId;
      }
      if ('movieId' in next && next.movieId != null) {
        next.movieId = resolveId('movies', next.movieId) ?? next.movieId;
      }
      if ('seriesId' in next && next.seriesId != null) {
        next.seriesId = resolveId('series', next.seriesId) ?? next.seriesId;
      }
      if ('episodeId' in next && next.episodeId != null) {
        next.episodeId = resolveId('episodes', next.episodeId) ?? next.episodeId;
      }
      // Never persist client negative temp id column
      delete next.id;
      return next;
    };

    for (const m of parsed.data.mutations) {
      try {
        // Idempotency guard via processed_mutations
        const claimed = await db
          .insert(processedMutations)
          .values({
            clientMutationId: m.id,
            entity: m.entity,
            action: m.action,
          })
          .onConflictDoNothing()
          .returning({ clientMutationId: processedMutations.clientMutationId });

        if (claimed.length === 0) {
          appliedIds.push(m.id);
          results.push({ id: m.id, ok: true });
          continue;
        }

        const table = tableMap[m.entity];

        if (m.action === 'create' && m.payload) {
          const cleanPayload = resolveForeignKeys(m.payload);
          assertNoNegativeIds(m.entity, m.action, cleanPayload);

          const rows = (await db
            .insert(table)
            .values({ ...cleanPayload, updatedAt: new Date() } as never)
            .returning()) as Array<{ id: number; coverUrl?: string | null; imageUrl?: string | null }>;
          const inserted = rows[0];

          if (inserted?.id && m.tempId !== undefined && m.tempId < 0) {
            tempMaps[m.entity].set(m.tempId, inserted.id);
          }
          if (inserted?.id) {
            if (m.entity === 'movies' && inserted.coverUrl) {
              void cacheRemoteCoverToDisk('movie', inserted.id, inserted.coverUrl);
            } else if (m.entity === 'series' && inserted.coverUrl) {
              void cacheRemoteCoverToDisk('series', inserted.id, inserted.coverUrl);
            } else if (m.entity === 'movie_entries' && inserted.imageUrl) {
              void cacheRemoteCoverToDisk('movie-entry', inserted.id, inserted.imageUrl);
            } else if (m.entity === 'series_entries' && inserted.imageUrl) {
              void cacheRemoteCoverToDisk('series-entry', inserted.id, inserted.imageUrl);
            }
          }

          appliedIds.push(m.id);
          results.push({ id: m.id, ok: true, recordId: inserted?.id });
        } else if (m.action === 'update' && m.recordId !== undefined && m.payload) {
          const resolvedRecordId = resolveId(m.entity, m.recordId);
          if (!resolvedRecordId || resolvedRecordId < 0) {
            throw new Error(`Unresolved recordId ${m.recordId} for ${m.entity}:update`);
          }
          const cleanPayload = resolveForeignKeys(m.payload);
          assertNoNegativeIds(m.entity, m.action, { id: resolvedRecordId, ...cleanPayload });

          const rows = (await db
            .update(table)
            .set({ ...cleanPayload, updatedAt: new Date() } as never)
            .where(eq(table.id, resolvedRecordId))
            .returning()) as Array<{ id: number; coverUrl?: string | null; imageUrl?: string | null }>;
          const updated = rows[0];
          if (updated?.id) {
            if (m.entity === 'movies' && updated.coverUrl) {
              void cacheRemoteCoverToDisk('movie', updated.id, updated.coverUrl);
            } else if (m.entity === 'series' && updated.coverUrl) {
              void cacheRemoteCoverToDisk('series', updated.id, updated.coverUrl);
            } else if (m.entity === 'movie_entries' && updated.imageUrl) {
              void cacheRemoteCoverToDisk('movie-entry', updated.id, updated.imageUrl);
            } else if (m.entity === 'series_entries' && updated.imageUrl) {
              void cacheRemoteCoverToDisk('series-entry', updated.id, updated.imageUrl);
            }
          }

          appliedIds.push(m.id);
          results.push({ id: m.id, ok: true, recordId: resolvedRecordId });
        } else if (m.action === 'delete' && m.recordId !== undefined) {
          const resolvedRecordId = resolveId(m.entity, m.recordId);
          if (!resolvedRecordId || resolvedRecordId < 0) {
            throw new Error(`Unresolved recordId ${m.recordId} for ${m.entity}:delete`);
          }
          await db.delete(table).where(eq(table.id, resolvedRecordId));
          appliedIds.push(m.id);
          results.push({ id: m.id, ok: true, recordId: resolvedRecordId });
        } else {
          results.push({ id: m.id, ok: false, error: 'Missing recordId or payload' });
        }
      } catch (err) {
        results.push({
          id: m.id,
          ok: false,
          error: err instanceof Error ? err.message : 'Unknown error',
        });
      }
    }

    const version = bumpDataVersion();
    return {
      version,
      processedCount: appliedIds.length,
      appliedIds,
      results,
    };
  });
}
