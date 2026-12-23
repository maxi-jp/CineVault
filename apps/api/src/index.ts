import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildApp } from './app.js';
import { closeDatabase } from './db/client.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
try {
  process.loadEnvFile(path.resolve(__dirname, '../../../.env'));
} catch {
  // .env is optional
}

const PORT = Number(process.env.PORT ?? 3002);
const HOST = process.env.HOST ?? '0.0.0.0';

const app = await buildApp();

let shuttingDown = false;
const shutdown = async (signal: string) => {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`\nRecibido ${signal}, cerrando CineVault API limpiamente...`);
  try {
    await app.close(); // Drenar peticiones HTTP activas antes de cerrar la BBDD
    await closeDatabase(); // Volcar WAL de PGlite y eliminar postmaster.pid
  } finally {
    process.exit(0);
  }
};
process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));

await app.listen({ port: PORT, host: HOST });
console.log(`🎬 CineVault API escuchando en http://${HOST}:${PORT}`);
