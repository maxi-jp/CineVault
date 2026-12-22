import { z } from 'zod';
import { normalizeCountryName } from '../countries.js';
import { normalizeGenres } from '../genres.js';

export const FORMAT_OPTIONS = [
  'DVD',
  'Blu-ray',
  'Blu-ray 3D',
  'UHD Blu-ray',
  'UHD + 3D Blu-ray',
  'digital',
] as const;

export const DIGITAL_FORMAT_OPTIONS = ['avi DivX', 'mkv h264', 'mkv h265'] as const;

export const DIGITAL_QUALITY_OPTIONS = [
  'DVDRip 480p',
  'HDRip 480p',
  'VHSRip 480p',
  'BDRip 540p',
  'BDRip 720p',
  'BDRip m720p',
  'BDRip 1080p',
  'BDRip m1080p',
  'BDRip 3D 1080p',
  'BDRip 3D m1080p',
  'BDRip 2160p',
  'BDRip m2160p',
  'WEBDL 720p',
  'WEBDL m720p',
  'WEBDL 1080p',
  'WEBDL m1080p',
  'WEBDL 2160p',
  'WEBDL m2160p',
  'HDTV 720p',
  'HDTV 1080p',
] as const;

export const OWNER_OPTIONS = ['Personal', 'Pareja', 'Familia'] as const;

export const STORAGE_KIND_OPTIONS = ['physical_shelf', 'hard_drive', 'other'] as const;
export type StorageKind = (typeof STORAGE_KIND_OPTIONS)[number];

export const WATCHLIST_STATUS_OPTIONS = ['to_watch', 'watching', 'watched', 'dropped'] as const;
export type WatchlistStatus = (typeof WATCHLIST_STATUS_OPTIONS)[number];

export const WATCHLIST_STATUS_LABELS: Record<WatchlistStatus, string> = {
  to_watch: 'Pendiente',
  watching: 'Viendo',
  watched: 'Vista',
  dropped: 'Abandonada',
};

export const WANTED_TYPE_OPTIONS = ['download', 'buy'] as const;
export type WantedType = (typeof WANTED_TYPE_OPTIONS)[number];

export const WANTED_TYPE_LABELS: Record<WantedType, string> = {
  download: 'Descargar',
  buy: 'Comprar',
};

export const MEDIA_TYPE_OPTIONS = ['movie', 'series', 'episode'] as const;
export type MediaType = (typeof MEDIA_TYPE_OPTIONS)[number];

// Storage Media (Lugares / Discos duros)
export const StorageMediaInputSchema = z.object({
  name: z.string().min(1).max(200),
  kind: z.enum(STORAGE_KIND_OPTIONS).default('hard_drive'),
  capacityLabel: z.string().max(60).nullable().optional(),
  notes: z.string().max(1000).nullable().optional(),
});
export type StorageMediaInput = z.infer<typeof StorageMediaInputSchema>;

// Movie Catalog (BD Pelis)
export const MovieInputSchema = z.object({
  title: z.string().min(1).max(300),
  sortTitle: z.string().max(300).nullable().optional(),
  originalTitle: z.string().max(300).nullable().optional(),
  director: z.string().max(300).nullable().optional(),
  year: z.number().int().min(1880).max(2100).nullable().optional(),
  durationMin: z.number().int().min(1).max(5000).nullable().optional(),
  country: z
    .string()
    .max(120)
    .nullable()
    .optional()
    .transform((v) => (v === undefined ? undefined : normalizeCountryName(v))),
  genres: z.array(z.string()).default([]).transform(normalizeGenres),
  coverUrl: z.string().max(1000).nullable().optional(),
  filmaffinityUrl: z.string().max(1000).nullable().optional(),
  needsEnrichment: z.boolean().default(false),
  notes: z.string().max(2000).nullable().optional(),
});
export type MovieInput = z.infer<typeof MovieInputSchema>;

// Series Catalog (BD Series)
export const SeriesInputSchema = z.object({
  title: z.string().min(1).max(300),
  sortTitle: z.string().max(300).nullable().optional(),
  originalTitle: z.string().max(300).nullable().optional(),
  startYear: z.number().int().min(1920).max(2100).nullable().optional(),
  totalSeasons: z.number().int().min(1).max(200).nullable().optional(),
  platform: z.string().max(200).nullable().optional(),
  country: z
    .string()
    .max(120)
    .nullable()
    .optional()
    .transform((v) => (v === undefined ? undefined : normalizeCountryName(v))),
  genres: z.array(z.string()).default([]).transform(normalizeGenres),
  coverUrl: z.string().max(1000).nullable().optional(),
  filmaffinityUrl: z.string().max(1000).nullable().optional(),
  needsEnrichment: z.boolean().default(false),
  notes: z.string().max(2000).nullable().optional(),
});
export type SeriesInput = z.infer<typeof SeriesInputSchema>;

// Series Episode (Capítulo autoconclusivo / antología vinculado a una serie)
export const EpisodeInputSchema = z.object({
  seriesId: z.number().int().positive(),
  seasonNumber: z.number().int().min(0).max(200).nullable().optional(),
  episodeNumber: z.number().int().min(0).max(2000).nullable().optional(),
  title: z.string().min(1).max(300),
  sortTitle: z.string().max(300).nullable().optional(),
  originalTitle: z.string().max(300).nullable().optional(),
  director: z.string().max(300).nullable().optional(),
  year: z.number().int().min(1920).max(2100).nullable().optional(),
  durationMin: z.number().int().min(1).max(1000).nullable().optional(),
  coverUrl: z.string().max(1000).nullable().optional(),
  notes: z.string().max(2000).nullable().optional(),
});
export type EpisodeInput = z.infer<typeof EpisodeInputSchema>;

// Movie Collection Entry (Películas)
export const MovieEntryInputSchema = z.object({
  movieId: z.number().int().positive(),
  format: z.string().min(1).max(100),
  storageId: z.number().int().positive().nullable().optional(),
  digitalFormat: z.string().max(100).nullable().optional(),
  digitalQuality: z.string().max(100).nullable().optional(),
  editionNotes: z.string().max(500).nullable().optional(),
  legacyNotes: z.string().max(500).nullable().optional(),
  acquiredAt: z.string().max(40).nullable().optional(),
  store: z.string().max(150).nullable().optional(),
  price: z.number().nonnegative().nullable().optional(),
  owner: z.string().max(80).nullable().optional(),
  imageUrl: z.string().max(1000).nullable().optional(),
});
export type MovieEntryInput = z.infer<typeof MovieEntryInputSchema>;

// Series Collection Entry (Series por temporada)
export const SeriesEntryInputSchema = z.object({
  seriesId: z.number().int().positive(),
  seasonLabel: z.string().min(1).max(40),
  seasonYear: z.number().int().min(1920).max(2100).nullable().optional(),
  episodeCount: z.number().int().min(0).max(1000).nullable().optional(),
  format: z.string().min(1).max(100).default('digital'),
  storageId: z.number().int().positive().nullable().optional(),
  digitalFormat: z.string().max(100).nullable().optional(),
  digitalQuality: z.string().max(100).nullable().optional(),
  technicalNotes: z.string().max(500).nullable().optional(),
  acquiredAt: z.string().max(40).nullable().optional(),
  store: z.string().max(150).nullable().optional(),
  imageUrl: z.string().max(1000).nullable().optional(),
});
export type SeriesEntryInput = z.infer<typeof SeriesEntryInputSchema>;

// Watchlist / Backlog Entry
export const WatchlistEntryInputSchema = z.object({
  mediaType: z.enum(MEDIA_TYPE_OPTIONS),
  movieId: z.number().int().positive().nullable().optional(),
  seriesId: z.number().int().positive().nullable().optional(),
  episodeId: z.number().int().positive().nullable().optional(),
  status: z.enum(WATCHLIST_STATUS_OPTIONS).default('to_watch'),
  addedAt: z.string().max(40).nullable().optional(),
  watchedAt: z.string().max(40).nullable().optional(),
  watchedDateText: z.string().max(120).nullable().optional(),
  rating: z.number().min(0).max(10).nullable().optional(),
  review: z.string().max(4000).nullable().optional(),
  lastSeason: z.number().int().min(0).max(200).nullable().optional(),
  lastEpisode: z.number().int().min(0).max(2000).nullable().optional(),
  progressNote: z.string().max(500).nullable().optional(),
  sourceNote: z.string().max(300).nullable().optional(),
  priority: z.number().int().min(0).max(10000).default(0),
});
export type WatchlistEntryInput = z.infer<typeof WatchlistEntryInputSchema>;

// Wanted Item (Buscados: descargar / comprar)
export const WantedItemInputSchema = z.object({
  mediaType: z.enum(MEDIA_TYPE_OPTIONS).default('movie'),
  movieId: z.number().int().positive().nullable().optional(),
  seriesId: z.number().int().positive().nullable().optional(),
  title: z.string().min(1).max(300),
  wantedType: z.enum(WANTED_TYPE_OPTIONS).default('download'),
  fulfilled: z.boolean().default(false),
  notes: z.string().max(500).nullable().optional(),
  addedAt: z.string().max(40).nullable().optional(),
});
export type WantedItemInput = z.infer<typeof WantedItemInputSchema>;

// Offline Sync Mutation
export const SyncMutationSchema = z.object({
  id: z.string(),
  entity: z.enum(['movies', 'series', 'episodes', 'storage_media', 'movie_entries', 'series_entries', 'watchlist_entries', 'wanted_items']),
  action: z.enum(['create', 'update', 'delete']),
  recordId: z.number().int().optional(),
  tempId: z.number().int().negative().optional(),
  payload: z.record(z.unknown()).optional(),
  createdAt: z.string(),
});
export type SyncMutation = z.infer<typeof SyncMutationSchema>;
