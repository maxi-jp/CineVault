import type { FastifyInstance } from 'fastify';
import { eq } from 'drizzle-orm';
import type { ZodTypeAny } from 'zod';
import {
  StorageMediaInputSchema,
  MovieInputSchema,
  SeriesInputSchema,
  EpisodeInputSchema,
  MovieEntryInputSchema,
  SeriesEntryInputSchema,
  WatchlistEntryInputSchema,
  WantedItemInputSchema,
} from '@movies-db/shared';
import { getDb, bumpDataVersion } from '../db/client.js';
import {
  storageMedia,
  movies,
  series,
  episodes,
  movieEntries,
  seriesEntries,
  watchlistEntries,
  wantedItems,
} from '../db/schema.js';
import { cacheRemoteCoverToDisk, type CoverKind } from './covers.js';

function registerEntityRoutes(
  app: FastifyInstance,
  basePath: string,
  table: any,
  schema: ZodTypeAny,
  coverKind?: CoverKind,
) {
  const triggerCoverCache = (record: any) => {
    if (!coverKind || !record?.id) return;
    const url = coverKind === 'movie' || coverKind === 'series' ? record.coverUrl : record.imageUrl;
    if (typeof url === 'string' && url.trim() && !url.startsWith('/api/')) {
      void cacheRemoteCoverToDisk(coverKind, record.id, url);
    }
  };
  app.get(basePath, async () => {
    const db = getDb();
    return db.select().from(table);
  });

  app.post(basePath, async (req, reply) => {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Datos inválidos', details: parsed.error.flatten() });
    }
    const db = getDb();
    const rows = (await db
      .insert(table)
      .values({ ...(parsed.data as Record<string, unknown>), updatedAt: new Date() })
      .returning()) as unknown[];
    const created = rows[0];
    bumpDataVersion();
    triggerCoverCache(created);
    return reply.status(201).send(created);
  });

  app.patch(`${basePath}/:id`, async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    if (!Number.isInteger(id) || id <= 0) {
      return reply.status(400).send({ error: 'ID inválido' });
    }
    const partialSchema = (schema as any).partial();
    const parsed = partialSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: 'Datos inválidos', details: parsed.error.flatten() });
    }
    const db = getDb();
    const rows = (await db
      .update(table)
      .set({ ...(parsed.data as Record<string, unknown>), updatedAt: new Date() })
      .where(eq(table.id, id))
      .returning()) as unknown[];
    const updated = rows[0];
    if (!updated) {
      return reply.status(404).send({ error: 'No encontrado' });
    }
    bumpDataVersion();
    triggerCoverCache(updated);
    return updated;
  });

  app.delete(`${basePath}/:id`, async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    if (!Number.isInteger(id) || id <= 0) {
      return reply.status(400).send({ error: 'ID inválido' });
    }
    const db = getDb();
    const rows = (await db.delete(table).where(eq(table.id, id)).returning({ id: table.id })) as unknown[];
    const deleted = rows[0];
    if (!deleted) {
      return reply.status(404).send({ error: 'No encontrado' });
    }
    bumpDataVersion();
    return { deleted: true, id };
  });
}

export async function crudRoutes(app: FastifyInstance): Promise<void> {
  registerEntityRoutes(app, '/api/storage', storageMedia, StorageMediaInputSchema);
  registerEntityRoutes(app, '/api/movies', movies, MovieInputSchema, 'movie');
  registerEntityRoutes(app, '/api/series', series, SeriesInputSchema, 'series');
  registerEntityRoutes(app, '/api/episodes', episodes, EpisodeInputSchema);
  registerEntityRoutes(app, '/api/movie-entries', movieEntries, MovieEntryInputSchema, 'movie-entry');
  registerEntityRoutes(app, '/api/series-entries', seriesEntries, SeriesEntryInputSchema, 'series-entry');
  registerEntityRoutes(app, '/api/watchlist', watchlistEntries, WatchlistEntryInputSchema);
  registerEntityRoutes(app, '/api/wanted', wantedItems, WantedItemInputSchema);

  // List all movies & series stored on a specific storage medium (e.g. hard drive)
  app.get('/api/storage/:id/items', async (req, reply) => {
    const id = Number((req.params as { id: string }).id);
    if (!Number.isInteger(id) || id <= 0) {
      return reply.status(400).send({ error: 'ID inválido' });
    }
    const db = getDb();
    const [storage] = await db.select().from(storageMedia).where(eq(storageMedia.id, id));
    if (!storage) {
      return reply.status(404).send({ error: 'Soporte no encontrado' });
    }
    const [mEntries, sEntries] = await Promise.all([
      db.select().from(movieEntries).where(eq(movieEntries.storageId, id)),
      db.select().from(seriesEntries).where(eq(seriesEntries.storageId, id)),
    ]);
    return { storage, movieEntries: mEntries, seriesEntries: sEntries };
  });
}
