import {
  pgTable,
  serial,
  text,
  integer,
  boolean,
  doublePrecision,
  timestamp,
  jsonb,
} from 'drizzle-orm/pg-core';

export const storageMedia = pgTable('storage_media', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(),
  kind: text('kind').notNull().default('hard_drive'), // physical_shelf | hard_drive | other
  capacityLabel: text('capacity_label'),
  notes: text('notes'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

export const movies = pgTable('movies', {
  id: serial('id').primaryKey(),
  legacyId: integer('legacy_id'),
  title: text('title').notNull(),
  sortTitle: text('sort_title'),
  originalTitle: text('original_title'),
  director: text('director'),
  year: integer('year'),
  durationMin: integer('duration_min'),
  country: text('country'),
  genres: jsonb('genres').$type<string[]>().notNull().default([]),
  coverUrl: text('cover_url'),
  filmaffinityUrl: text('filmaffinity_url'),
  needsEnrichment: boolean('needs_enrichment').notNull().default(false),
  notes: text('notes'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

export const series = pgTable('series', {
  id: serial('id').primaryKey(),
  legacyId: integer('legacy_id'),
  title: text('title').notNull(),
  sortTitle: text('sort_title'),
  originalTitle: text('original_title'),
  startYear: integer('start_year'),
  totalSeasons: integer('total_seasons'),
  platform: text('platform'),
  country: text('country'),
  genres: jsonb('genres').$type<string[]>().notNull().default([]),
  coverUrl: text('cover_url'),
  filmaffinityUrl: text('filmaffinity_url'),
  needsEnrichment: boolean('needs_enrichment').notNull().default(false),
  notes: text('notes'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

export const episodes = pgTable('episodes', {
  id: serial('id').primaryKey(),
  seriesId: integer('series_id')
    .notNull()
    .references(() => series.id, { onDelete: 'cascade' }),
  seasonNumber: integer('season_number'),
  episodeNumber: integer('episode_number'),
  title: text('title').notNull(),
  sortTitle: text('sort_title'),
  originalTitle: text('original_title'),
  director: text('director'),
  year: integer('year'),
  durationMin: integer('duration_min'),
  coverUrl: text('cover_url'),
  notes: text('notes'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

export const movieEntries = pgTable('movie_entries', {
  id: serial('id').primaryKey(),
  legacyId: integer('legacy_id'),
  movieId: integer('movie_id')
    .notNull()
    .references(() => movies.id, { onDelete: 'cascade' }),
  format: text('format').notNull(),
  storageId: integer('storage_id').references(() => storageMedia.id, { onDelete: 'set null' }),
  digitalFormat: text('digital_format'),
  digitalQuality: text('digital_quality'),
  editionNotes: text('edition_notes'),
  legacyNotes: text('legacy_notes'),
  acquiredAt: text('acquired_at'),
  store: text('store'),
  price: doublePrecision('price'),
  owner: text('owner'),
  imageUrl: text('image_url'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

export const seriesEntries = pgTable('series_entries', {
  id: serial('id').primaryKey(),
  legacyId: integer('legacy_id'),
  seriesId: integer('series_id')
    .notNull()
    .references(() => series.id, { onDelete: 'cascade' }),
  seasonLabel: text('season_label').notNull(),
  seasonYear: integer('season_year'),
  episodeCount: integer('episode_count'),
  format: text('format').notNull().default('digital'),
  storageId: integer('storage_id').references(() => storageMedia.id, { onDelete: 'set null' }),
  digitalFormat: text('digital_format'),
  digitalQuality: text('digital_quality'),
  technicalNotes: text('technical_notes'),
  acquiredAt: text('acquired_at'),
  store: text('store'),
  imageUrl: text('image_url'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

export const watchlistEntries = pgTable('watchlist_entries', {
  id: serial('id').primaryKey(),
  mediaType: text('media_type').notNull(), // movie | series | episode
  movieId: integer('movie_id').references(() => movies.id, { onDelete: 'cascade' }),
  seriesId: integer('series_id').references(() => series.id, { onDelete: 'cascade' }),
  episodeId: integer('episode_id').references(() => episodes.id, { onDelete: 'cascade' }),
  status: text('status').notNull().default('to_watch'), // to_watch | watching | watched | dropped
  addedAt: text('added_at'),
  watchedAt: text('watched_at'),
  watchedDateText: text('watched_date_text'),
  rating: doublePrecision('rating'),
  review: text('review'),
  lastSeason: integer('last_season'),
  lastEpisode: integer('last_episode'),
  progressNote: text('progress_note'),
  sourceNote: text('source_note'),
  priority: integer('priority').notNull().default(0),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

export const wantedItems = pgTable('wanted_items', {
  id: serial('id').primaryKey(),
  mediaType: text('media_type').notNull().default('movie'), // movie | series
  movieId: integer('movie_id').references(() => movies.id, { onDelete: 'cascade' }),
  seriesId: integer('series_id').references(() => series.id, { onDelete: 'cascade' }),
  title: text('title').notNull(),
  wantedType: text('wanted_type').notNull().default('download'), // download | buy
  fulfilled: boolean('fulfilled').notNull().default(false),
  notes: text('notes'),
  addedAt: text('added_at'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

export const processedMutations = pgTable('processed_mutations', {
  clientMutationId: text('client_mutation_id').primaryKey(),
  entity: text('entity').notNull(),
  action: text('action').notNull(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
});
