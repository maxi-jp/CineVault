import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import Fastify, { type FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import compress from '@fastify/compress';
import fastifyStatic from '@fastify/static';
import { initDatabase, getDataVersion, bumpDataVersion } from './db/client.js';
import { syncRoutes } from './routes/sync.js';
import { crudRoutes } from './routes/crud.js';
import { coverRoutes } from './routes/covers.js';
import { metadataRoutes } from './routes/metadata.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export async function buildApp(opts?: { inMemoryDb?: boolean }): Promise<FastifyInstance> {
  await initDatabase({ inMemory: opts?.inMemoryDb });

  const app = Fastify({ logger: false });
  await app.register(cors, { origin: true, exposedHeaders: ['ETag'] });
  await app.register(compress);

  app.addHook('onResponse', async (req, reply) => {
    if (
      req.method !== 'GET' &&
      req.method !== 'HEAD' &&
      req.method !== 'OPTIONS' &&
      reply.statusCode < 400
    ) {
      bumpDataVersion();
    }
  });

  app.get('/api/health', async () => ({
    status: 'ok',
    version: getDataVersion(),
    timestamp: new Date().toISOString(),
  }));

  await app.register(syncRoutes);
  await app.register(crudRoutes);
  await app.register(coverRoutes);
  await app.register(metadataRoutes);

  // Serve built web app if present (for single-server Tailscale / LAN deployment)
  const webDist = path.resolve(__dirname, '../../web/dist');
  if (fs.existsSync(webDist)) {
    await app.register(fastifyStatic, {
      root: webDist,
      prefix: '/',
    });
    app.setNotFoundHandler((req, reply) => {
      if (req.url.startsWith('/api/')) {
        return reply.status(404).send({ error: 'Ruta API no encontrada' });
      }
      return reply.sendFile('index.html');
    });
  }

  return app;
}
