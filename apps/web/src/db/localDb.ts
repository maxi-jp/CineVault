import Dexie, { type Table } from 'dexie';
import type { SyncMutation } from '@movies-db/shared';

export interface StorageMediaRow {
  id: number;
  name: string;
  kind: 'physical_shelf' | 'hard_drive' | 'other';
  capacityLabel?: string | null;
  notes?: string | null;
}

export interface MovieRow {
  id: number;
  legacyId?: number | null;
  title: string;
  sortTitle?: string | null;
  originalTitle?: string | null;
  director?: string | null;
  year?: number | null;
  durationMin?: number | null;
  country?: string | null;
  genres: string[];
  coverUrl?: string | null;
  filmaffinityUrl?: string | null;
  needsEnrichment: boolean;
  notes?: string | null;
}

export interface SeriesRow {
  id: number;
  legacyId?: number | null;
  title: string;
  sortTitle?: string | null;
  originalTitle?: string | null;
  startYear?: number | null;
  totalSeasons?: number | null;
  platform?: string | null;
  country?: string | null;
  genres: string[];
  coverUrl?: string | null;
  filmaffinityUrl?: string | null;
  needsEnrichment: boolean;
  notes?: string | null;
}

export interface EpisodeRow {
  id: number;
  seriesId: number;
  seasonNumber?: number | null;
  episodeNumber?: number | null;
  title: string;
  sortTitle?: string | null;
  originalTitle?: string | null;
  director?: string | null;
  year?: number | null;
  durationMin?: number | null;
  coverUrl?: string | null;
  notes?: string | null;
}

export interface MovieEntryRow {
  id: number;
  legacyId?: number | null;
  movieId: number;
  format: string;
  storageId?: number | null;
  digitalFormat?: string | null;
  digitalQuality?: string | null;
  editionNotes?: string | null;
  legacyNotes?: string | null;
  acquiredAt?: string | null;
  store?: string | null;
  price?: number | null;
  owner?: string | null;
  imageUrl?: string | null;
}

export interface SeriesEntryRow {
  id: number;
  legacyId?: number | null;
  seriesId: number;
  seasonLabel: string;
  seasonYear?: number | null;
  episodeCount?: number | null;
  format: string;
  storageId?: number | null;
  digitalFormat?: string | null;
  digitalQuality?: string | null;
  technicalNotes?: string | null;
  acquiredAt?: string | null;
  store?: string | null;
  imageUrl?: string | null;
}

export interface WatchlistEntryRow {
  id: number;
  mediaType: 'movie' | 'series' | 'episode';
  movieId?: number | null;
  seriesId?: number | null;
  episodeId?: number | null;
  status: 'to_watch' | 'watching' | 'watched' | 'dropped';
  addedAt?: string | null;
  watchedAt?: string | null;
  watchedDateText?: string | null;
  rating?: number | null;
  review?: string | null;
  lastSeason?: number | null;
  lastEpisode?: number | null;
  progressNote?: string | null;
  sourceNote?: string | null;
  priority: number;
}

export interface WantedItemRow {
  id: number;
  mediaType: 'movie' | 'series';
  movieId?: number | null;
  seriesId?: number | null;
  title: string;
  wantedType: 'download' | 'buy';
  fulfilled: boolean;
  notes?: string | null;
  addedAt?: string | null;
}

export interface MetaRow {
  key: string;
  value: string;
}

class CineVaultDB extends Dexie {
  storageMedia!: Table<StorageMediaRow, number>;
  movies!: Table<MovieRow, number>;
  series!: Table<SeriesRow, number>;
  episodes!: Table<EpisodeRow, number>;
  movieEntries!: Table<MovieEntryRow, number>;
  seriesEntries!: Table<SeriesEntryRow, number>;
  watchlistEntries!: Table<WatchlistEntryRow, number>;
  wantedItems!: Table<WantedItemRow, number>;
  syncQueue!: Table<SyncMutation, string>;
  meta!: Table<MetaRow, string>;

  constructor() {
    super('cinevault_offline_db');
    this.version(1).stores({
      storageMedia: 'id, name, kind',
      movies: 'id, title, director, year, watched',
      series: 'id, title, startYear, watchedStatus',
      movieEntries: 'id, movieId, storageId, format, owner',
      seriesEntries: 'id, seriesId, storageId, format',
      watchlistEntries: 'id, mediaType, movieId, seriesId, status, priority',
      wantedItems: 'id, wantedType, fulfilled, movieId',
      syncQueue: 'id, entity, createdAt',
      meta: 'key',
    });
    this.version(2).stores({
      storageMedia: 'id, name, kind',
      movies: 'id, title, director, year',
      series: 'id, title, startYear',
      movieEntries: 'id, movieId, storageId, format, owner',
      seriesEntries: 'id, seriesId, storageId, format',
      watchlistEntries: 'id, mediaType, movieId, seriesId, status, priority',
      wantedItems: 'id, wantedType, fulfilled, movieId',
      syncQueue: 'id, entity, createdAt',
      meta: 'key',
    });
    this.version(3).stores({
      storageMedia: 'id, name, kind',
      movies: 'id, title, director, year',
      series: 'id, title, startYear',
      episodes: 'id, seriesId, seasonNumber, episodeNumber, title',
      movieEntries: 'id, movieId, storageId, format, owner',
      seriesEntries: 'id, seriesId, storageId, format',
      watchlistEntries: 'id, mediaType, movieId, seriesId, episodeId, status, priority',
      wantedItems: 'id, wantedType, fulfilled, movieId',
      syncQueue: 'id, entity, createdAt',
      meta: 'key',
    });
  }
}

export const localDb = new CineVaultDB();
