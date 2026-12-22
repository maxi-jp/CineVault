import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import { drizzle as drizzlePglite, type PgliteDatabase } from 'drizzle-orm/pglite';
import { drizzle as drizzlePostgres } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_PGLITE_DIR = path.resolve(__dirname, '../../data/pglite');

export type AppDatabase = PgliteDatabase<typeof schema>;

let dbInstance: AppDatabase | null = null;
let pgliteClient: PGlite | null = null;
let dataVersion = Date.now();

export function getDataVersion(): number {
  return dataVersion;
}

export function bumpDataVersion(): number {
  dataVersion += 1;
  return dataVersion;
}

export const INIT_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS storage_media (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL DEFAULT 'hard_drive',
  capacity_label TEXT,
  notes TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS movies (
  id SERIAL PRIMARY KEY,
  legacy_id INTEGER,
  title TEXT NOT NULL,
  sort_title TEXT,
  original_title TEXT,
  director TEXT,
  year INTEGER,
  duration_min INTEGER,
  country TEXT,
  genres JSONB NOT NULL DEFAULT '[]'::jsonb,
  cover_url TEXT,
  filmaffinity_url TEXT,
  needs_enrichment BOOLEAN NOT NULL DEFAULT FALSE,
  notes TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS series (
  id SERIAL PRIMARY KEY,
  legacy_id INTEGER,
  title TEXT NOT NULL,
  sort_title TEXT,
  original_title TEXT,
  start_year INTEGER,
  total_seasons INTEGER,
  platform TEXT,
  country TEXT,
  genres JSONB NOT NULL DEFAULT '[]'::jsonb,
  cover_url TEXT,
  filmaffinity_url TEXT,
  needs_enrichment BOOLEAN NOT NULL DEFAULT FALSE,
  notes TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS episodes (
  id SERIAL PRIMARY KEY,
  series_id INTEGER NOT NULL REFERENCES series(id) ON DELETE CASCADE,
  season_number INTEGER,
  episode_number INTEGER,
  title TEXT NOT NULL,
  sort_title TEXT,
  original_title TEXT,
  director TEXT,
  year INTEGER,
  duration_min INTEGER,
  cover_url TEXT,
  notes TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS movie_entries (
  id SERIAL PRIMARY KEY,
  legacy_id INTEGER,
  movie_id INTEGER NOT NULL REFERENCES movies(id) ON DELETE CASCADE,
  format TEXT NOT NULL,
  storage_id INTEGER REFERENCES storage_media(id) ON DELETE SET NULL,
  digital_format TEXT,
  digital_quality TEXT,
  edition_notes TEXT,
  legacy_notes TEXT,
  acquired_at TEXT,
  store TEXT,
  price DOUBLE PRECISION,
  owner TEXT,
  image_url TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS series_entries (
  id SERIAL PRIMARY KEY,
  legacy_id INTEGER,
  series_id INTEGER NOT NULL REFERENCES series(id) ON DELETE CASCADE,
  season_label TEXT NOT NULL,
  season_year INTEGER,
  episode_count INTEGER,
  format TEXT NOT NULL DEFAULT 'digital',
  storage_id INTEGER REFERENCES storage_media(id) ON DELETE SET NULL,
  digital_format TEXT,
  digital_quality TEXT,
  technical_notes TEXT,
  acquired_at TEXT,
  store TEXT,
  image_url TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS watchlist_entries (
  id SERIAL PRIMARY KEY,
  media_type TEXT NOT NULL,
  movie_id INTEGER REFERENCES movies(id) ON DELETE CASCADE,
  series_id INTEGER REFERENCES series(id) ON DELETE CASCADE,
  episode_id INTEGER REFERENCES episodes(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'to_watch',
  added_at TEXT,
  watched_at TEXT,
  watched_date_text TEXT,
  rating DOUBLE PRECISION,
  review TEXT,
  last_season INTEGER,
  last_episode INTEGER,
  progress_note TEXT,
  source_note TEXT,
  priority INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS wanted_items (
  id SERIAL PRIMARY KEY,
  media_type TEXT NOT NULL DEFAULT 'movie',
  movie_id INTEGER REFERENCES movies(id) ON DELETE CASCADE,
  series_id INTEGER REFERENCES series(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  wanted_type TEXT NOT NULL DEFAULT 'download',
  fulfilled BOOLEAN NOT NULL DEFAULT FALSE,
  notes TEXT,
  added_at TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_movies_title ON movies(title);
CREATE INDEX IF NOT EXISTS idx_series_title ON series(title);
CREATE INDEX IF NOT EXISTS idx_episodes_series ON episodes(series_id);
CREATE INDEX IF NOT EXISTS idx_movie_entries_movie ON movie_entries(movie_id);
CREATE INDEX IF NOT EXISTS idx_movie_entries_storage ON movie_entries(storage_id);
CREATE INDEX IF NOT EXISTS idx_series_entries_series ON series_entries(series_id);
CREATE INDEX IF NOT EXISTS idx_series_entries_storage ON series_entries(storage_id);
CREATE INDEX IF NOT EXISTS idx_watchlist_status ON watchlist_entries(status);

ALTER TABLE movie_entries ADD COLUMN IF NOT EXISTS image_url TEXT;
ALTER TABLE series_entries ADD COLUMN IF NOT EXISTS image_url TEXT;
ALTER TABLE series_entries ADD COLUMN IF NOT EXISTS season_year INTEGER;
ALTER TABLE movies ADD COLUMN IF NOT EXISTS sort_title TEXT;
ALTER TABLE series ADD COLUMN IF NOT EXISTS sort_title TEXT;
ALTER TABLE watchlist_entries ADD COLUMN IF NOT EXISTS episode_id INTEGER REFERENCES episodes(id) ON DELETE CASCADE;

CREATE TABLE IF NOT EXISTS processed_mutations (
  client_mutation_id TEXT PRIMARY KEY,
  entity TEXT NOT NULL,
  action TEXT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);
`;

export async function initDatabase(opts?: { inMemory?: boolean; pgliteDir?: string }): Promise<AppDatabase> {
  if (dbInstance) return dbInstance;

  const databaseUrl = process.env.DATABASE_URL;
  if (databaseUrl && !opts?.inMemory) {
    const client = postgres(databaseUrl);
    await client.unsafe(INIT_SCHEMA_SQL);
    dbInstance = drizzlePostgres(client, { schema }) as unknown as AppDatabase;
    return dbInstance;
  }

  if (opts?.inMemory) {
    pgliteClient = new PGlite();
  } else {
    const dir = opts?.pgliteDir ?? process.env.PGLITE_DIR ?? DEFAULT_PGLITE_DIR;
    fs.mkdirSync(dir, { recursive: true });
    pgliteClient = new PGlite(dir);
  }

  await pgliteClient.waitReady;
  await pgliteClient.exec(INIT_SCHEMA_SQL);
  dbInstance = drizzlePglite(pgliteClient, { schema });
  return dbInstance;
}

export function getDb(): AppDatabase {
  if (!dbInstance) {
    throw new Error('Database not initialized. Call initDatabase() first.');
  }
  return dbInstance;
}

export async function closeDatabase(): Promise<void> {
  if (pgliteClient) {
    await pgliteClient.close();
    pgliteClient = null;
  }
  dbInstance = null;
}
