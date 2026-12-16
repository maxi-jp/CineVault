import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { buildApp } from '../app.js';
import { closeDatabase } from '../db/client.js';
import type { FastifyInstance } from 'fastify';

describe('CineVault API integration', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildApp({ inMemoryDb: true });
  });

  afterAll(async () => {
    await app.close();
    await closeDatabase();
  });

  it('returns health ok', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/health' });
    expect(res.statusCode).toBe(200);
    expect(res.json().status).toBe('ok');
  });

  it('creates storage media, movie, collection entry, watchlist entry, and inspects storage items', async () => {
    const stRes = await app.inject({
      method: 'POST',
      url: '/api/storage',
      payload: { name: 'DD 5TB gris', kind: 'hard_drive', capacityLabel: '5TB' },
    });
    expect(stRes.statusCode).toBe(201);
    const storage = stRes.json();

    const mRes = await app.inject({
      method: 'POST',
      url: '/api/movies',
      payload: {
        title: 'Blade Runner',
        originalTitle: 'Blade Runner',
        director: 'Ridley Scott',
        year: 1982,
        durationMin: 117,
        genres: ['Ciencia ficción', 'Neo-noir'],
        watched: true,
      },
    });
    expect(mRes.statusCode).toBe(201);
    const movie = mRes.json();

    const eRes = await app.inject({
      method: 'POST',
      url: '/api/movie-entries',
      payload: {
        movieId: movie.id,
        format: 'digital',
        storageId: storage.id,
        digitalFormat: 'mkv h265',
        digitalQuality: 'BDRip m2160p',
        owner: 'Familia',
      },
    });
    expect(eRes.statusCode).toBe(201);

    const wRes = await app.inject({
      method: 'POST',
      url: '/api/watchlist',
      payload: {
        mediaType: 'movie',
        movieId: movie.id,
        status: 'watched',
        rating: 9.5,
        review: 'Obra maestra',
      },
    });
    expect(wRes.statusCode).toBe(201);

    const itemsRes = await app.inject({ method: 'GET', url: `/api/storage/${storage.id}/items` });
    expect(itemsRes.statusCode).toBe(200);
    expect(itemsRes.json().movieEntries).toHaveLength(1);

    const snapRes = await app.inject({ method: 'GET', url: '/api/sync/snapshot' });
    expect(snapRes.statusCode).toBe(200);
    expect(snapRes.json().movies).toHaveLength(1);
    expect(snapRes.json().watchlistEntries).toHaveLength(1);
  });

  it('processes offline sync push mutations', async () => {
    const pushRes = await app.inject({
      method: 'POST',
      url: '/api/sync/push',
      payload: {
        mutations: [
          {
            id: 'mut-1',
            entity: 'wanted_items',
            action: 'create',
            payload: { title: 'Heat', wantedType: 'buy', fulfilled: false },
            createdAt: new Date().toISOString(),
          },
        ],
      },
    });
    expect(pushRes.statusCode).toBe(200);
    expect(pushRes.json().results[0].ok).toBe(true);
  });

  it('uploads and serves a WebP cover image', async () => {
    const sharp = (await import('sharp')).default;
    const pngBuf = await sharp({
      create: { width: 120, height: 180, channels: 3, background: { r: 212, g: 160, b: 69 } },
    })
      .png()
      .toBuffer();
    const dataUrl = `data:image/png;base64,${pngBuf.toString('base64')}`;

    const upRes = await app.inject({
      method: 'POST',
      url: '/api/covers/upload',
      payload: { imageData: dataUrl },
    });
    expect(upRes.statusCode).toBe(200);
    const { url } = upRes.json();
    expect(url).toMatch(/^\/api\/covers\/uploaded\/uploaded-[a-f0-9]{16}\.webp$/);

    const getRes = await app.inject({ method: 'GET', url });
    expect(getRes.statusCode).toBe(200);
    expect(getRes.headers['content-type']).toBe('image/webp');
  });
});
