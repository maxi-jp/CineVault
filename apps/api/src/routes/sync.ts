import type { FastifyInstance } from 'fastify';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { SyncMutationSchema } from '@movies-db/shared';
import { getDb, getDataVersion, bumpDataVersion } from '../db/client.js';
import {
  storageMedia,
  movies,
  series,
  movieEntries,
  seriesEntries,
  watchlistEntries,
  wantedItems,
} from '../db/schema.js';

export async function syncRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/sync/snapshot', async () => {
    const db = getDb();
    const [
      allStorage,
      allMovies,
      allSeries,
      allMovieEntries,
      allSeriesEntries,
      allWatchlist,
      allWanted,
    ] = await Promise.all([
      db.select().from(storageMedia),
      db.select().from(movies),
      db.select().from(series),
      db.select().from(movieEntries),
      db.select().from(seriesEntries),
      db.select().from(watchlistEntries),
      db.select().from(wantedItems),
    ]);

    return {
      version: getDataVersion(),
      syncedAt: new Date().toISOString(),
      storageMedia: allStorage,
      movies: allMovies,
      series: allSeries,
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
    const results: Array<{ id: string; ok: boolean; recordId?: number; error?: string }> = [];

    const tableMap = {
      storage_media: storageMedia,
      movies,
      series,
      movie_entries: movieEntries,
      series_entries: seriesEntries,
      watchlist_entries: watchlistEntries,
      wanted_items: wantedItems,
    } as const;

    for (const m of parsed.data.mutations) {
      try {
        const table = tableMap[m.entity];
        if (m.action === 'create' && m.payload) {
          const [inserted] = await db
            .insert(table)
            .values({ ...m.payload, updatedAt: new Date() } as never)
            .returning({ id: table.id });
          results.push({ id: m.id, ok: true, recordId: inserted?.id });
        } else if (m.action === 'update' && m.recordId && m.payload) {
          await db
            .update(table)
            .set({ ...m.payload, updatedAt: new Date() } as never)
            .where(eq(table.id, m.recordId));
          results.push({ id: m.id, ok: true, recordId: m.recordId });
        } else if (m.action === 'delete' && m.recordId) {
          await db.delete(table).where(eq(table.id, m.recordId));
          results.push({ id: m.id, ok: true, recordId: m.recordId });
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
    return { version, results };
  });
}
