import React, { useMemo, useState } from 'react';
import {
  Film,
  Tv,
  HardDrive,
  Search,
  Plus,
  Edit3,
  AlertCircle,
  X,
  Check,
  ArrowLeft,
  Archive,
  Trash2,
  CheckCircle2,
  Star,
} from 'lucide-react';
import { STORAGE_KIND_OPTIONS, type StorageKind } from '@movies-db/shared';
import type {
  MovieRow,
  SeriesRow,
  EpisodeRow,
  MovieEntryRow,
  SeriesEntryRow,
  StorageMediaRow,
  WatchlistEntryRow,
} from '../db/localDb';
import { mutateOfflineFirst, getCoverSrc } from '../services/syncService';
import { CardCoverBackground } from './CardCoverBackground';
import { CoverImage } from './CoverImage';
import { MovieEditModal, SeriesEditModal } from './CatalogEditModals';
import { EpisodeEditModal } from './EpisodeEditModal';
import { WatchStatusIcon } from './WatchStatusIcon';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';
import { useLockBodyScroll } from '../hooks/useLockBodyScroll';
import { useModalHistory } from '../hooks/useModalHistory';
import { FormatIcon, formatBadgeClass } from '../utils/formatBadges';
import { getSeasonDisplayYear } from '../utils/seriesYear';
import { compareSortTitle } from '../utils/sortTitle';
import { formatCountryBadge } from '../utils/countryUtils';

interface Props {
  movies: MovieRow[];
  series: SeriesRow[];
  episodes: EpisodeRow[];
  movieEntries: MovieEntryRow[];
  seriesEntries: SeriesEntryRow[];
  storageMedia: StorageMediaRow[];
  watchlist: WatchlistEntryRow[];
  selectedStorageId: number | null;
  onSelectStorage: (id: number | null) => void;
  allowCatalogDelete?: boolean;
  showDbIds?: boolean;
  enableMetadataLookup?: boolean;
  onZoomCover?: (url: string, title: string) => void;
  subTabParam?: string;
  onChangeSubTab?: (sub: string) => void;
}

type DbTab = 'movies' | 'series' | 'storage';

export const DatabaseView: React.FC<Props> = ({
  movies,
  series,
  episodes,
  movieEntries,
  seriesEntries,
  storageMedia,
  watchlist,
  selectedStorageId,
  onSelectStorage,
  allowCatalogDelete = false,
  showDbIds = false,
  enableMetadataLookup = false,
  onZoomCover,
  subTabParam,
  onChangeSubTab,
}) => {
  const tab: DbTab =
    selectedStorageId !== null || subTabParam === 'storage'
      ? 'storage'
      : subTabParam === 'series'
        ? 'series'
        : 'movies';
  const setTab = (next: DbTab) => onChangeSubTab?.(next);
  const [search, setSearch] = useState('');
  const [onlyNeedsEnrichment, setOnlyNeedsEnrichment] = useState(false);

  const [editingMovie, setEditingMovie] = useState<Partial<MovieRow> | null>(null);
  const [editingSeries, setEditingSeries] = useState<Partial<SeriesRow> | null>(null);
  const [editingEpisode, setEditingEpisode] = useState<Partial<EpisodeRow> | null>(null);
  const [expandedSeriesIds, setExpandedSeriesIds] = useState<Set<number>>(() => new Set());
  const [editingStorage, setEditingStorage] = useState<Partial<StorageMediaRow> | null>(null);
  const [confirmDeleteStorage, setConfirmDeleteStorage] = useState(false);
  const [inspectingEntry, setInspectingEntry] = useState<
    | { kind: 'movie'; entry: MovieEntryRow; movie: MovieRow }
    | { kind: 'series'; entry: SeriesEntryRow; serie: SeriesRow }
    | null
  >(null);

  useLockBodyScroll(Boolean(editingStorage || inspectingEntry));
  useModalHistory(Boolean(editingStorage), () => setEditingStorage(null));
  useModalHistory(Boolean(inspectingEntry), () => setInspectingEntry(null));

  const movieMap = useMemo(() => new Map(movies.map((m) => [m.id, m])), [movies]);
  const seriesMap = useMemo(() => new Map(series.map((s) => [s.id, s])), [series]);
  const storageMap = useMemo(() => new Map(storageMedia.map((s) => [s.id, s])), [storageMedia]);

  const movieEntriesByMovieId = useMemo(() => {
    const map = new Map<number, MovieEntryRow[]>();
    for (const e of movieEntries) {
      const list = map.get(e.movieId) ?? [];
      list.push(e);
      map.set(e.movieId, list);
    }
    return map;
  }, [movieEntries]);

  const seriesEntriesBySeriesId = useMemo(() => {
    const map = new Map<number, SeriesEntryRow[]>();
    for (const e of seriesEntries) {
      const list = map.get(e.seriesId) ?? [];
      list.push(e);
      map.set(e.seriesId, list);
    }
    return map;
  }, [seriesEntries]);

  const episodesBySeries = useMemo(() => {
    const map = new Map<number, EpisodeRow[]>();
    for (const ep of episodes) {
      const list = map.get(ep.seriesId) ?? [];
      list.push(ep);
      map.set(ep.seriesId, list);
    }
    for (const [id, list] of map.entries()) {
      list.sort(
        (a, b) =>
          (a.seasonNumber ?? 999) - (b.seasonNumber ?? 999) ||
          (a.episodeNumber ?? 999) - (b.episodeNumber ?? 999) ||
          compareSortTitle(a, b),
      );
      map.set(id, list);
    }
    return map;
  }, [episodes]);

  const movieWatchMap = useMemo(() => {
    const map = new Map<number, WatchlistEntryRow>();
    for (const w of watchlist) {
      if (w.mediaType !== 'movie' || !w.movieId) continue;
      const prev = map.get(w.movieId);
      if (!prev || (w.status === 'watched' && prev.status !== 'watched') || (w.rating != null && prev.rating == null)) {
        map.set(w.movieId, w);
      }
    }
    return map;
  }, [watchlist]);

  const seriesWatchMap = useMemo(() => {
    const map = new Map<number, WatchlistEntryRow>();
    for (const w of watchlist) {
      if (w.mediaType !== 'series' || !w.seriesId) continue;
      const prev = map.get(w.seriesId);
      if (!prev || (w.status === 'watched' && prev.status !== 'watched') || (w.rating != null && prev.rating == null)) {
        map.set(w.seriesId, w);
      }
    }
    return map;
  }, [watchlist]);

  const filteredMovies = useMemo(() => {
    const q = search.trim().toLowerCase();
    return movies
      .filter((m) => {
        if (onlyNeedsEnrichment && !m.needsEnrichment) return false;
        if (!q) return true;
        return [m.title, m.originalTitle, m.director, m.year, ...(m.genres ?? [])]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
          .includes(q);
      })
      .sort(compareSortTitle);
  }, [movies, search, onlyNeedsEnrichment]);

  const filteredSeries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return series
      .filter((s) => {
        if (onlyNeedsEnrichment && !s.needsEnrichment) return false;
        if (!q) return true;
        return [s.title, s.originalTitle, s.platform, s.startYear, ...(s.genres ?? [])]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
          .includes(q);
      })
      .sort(compareSortTitle);
  }, [series, search, onlyNeedsEnrichment]);

  const storageCounts = useMemo(() => {
    const map = new Map<number, { movies: number; series: number }>();
    for (const s of storageMedia) map.set(s.id, { movies: 0, series: 0 });
    for (const m of movieEntries) {
      if (m.storageId && map.has(m.storageId)) map.get(m.storageId)!.movies++;
    }
    for (const se of seriesEntries) {
      if (se.storageId && map.has(se.storageId)) map.get(se.storageId)!.series++;
    }
    return map;
  }, [storageMedia, movieEntries, seriesEntries]);

  const selectedStorage = selectedStorageId
    ? storageMedia.find((s) => s.id === selectedStorageId) ?? null
    : null;

  const selectedStorageItems = useMemo(() => {
    if (!selectedStorageId) return { movies: [], series: [] };
    const q = search.trim().toLowerCase();
    const mList = movieEntries
      .filter((e) => e.storageId === selectedStorageId)
      .map((e) => ({ entry: e, movie: movieMap.get(e.movieId) }))
      .filter(({ movie, entry }) => {
        if (!movie) return false;
        if (!q) return true;
        return `${movie.title} ${movie.director ?? ''} ${entry.digitalQuality ?? ''} ${entry.format}`
          .toLowerCase()
          .includes(q);
      })
      .sort((a, b) => compareSortTitle(a.movie, b.movie));

    const sList = seriesEntries
      .filter((e) => e.storageId === selectedStorageId)
      .map((e) => ({ entry: e, serie: seriesMap.get(e.seriesId) }))
      .filter(({ serie, entry }) => {
        if (!serie) return false;
        if (!q) return true;
        return `${serie.title} T${entry.seasonLabel} ${entry.digitalQuality ?? ''}`
          .toLowerCase()
          .includes(q);
      })
      .sort((a, b) => compareSortTitle(a.serie, b.serie));

    return { movies: mList, series: sList };
  }, [selectedStorageId, movieEntries, seriesEntries, movieMap, seriesMap, search]);

  async function saveStorage(e: React.FormEvent) {
    e.preventDefault();
    if (!editingStorage?.name?.trim()) return;
    const payload = {
      name: editingStorage.name.trim(),
      kind: (editingStorage.kind ?? 'hard_drive') as StorageKind,
      capacityLabel: editingStorage.capacityLabel || null,
      notes: editingStorage.notes || null,
    };
    if (editingStorage.id) {
      await mutateOfflineFirst('storage_media', 'update', { recordId: editingStorage.id, payload });
    } else {
      await mutateOfflineFirst('storage_media', 'create', { payload });
    }
    setEditingStorage(null);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg bg-[#131720] p-1 border border-[#232938] gap-1">
          <button
            onClick={() => setTab('movies')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium transition ${
              tab === 'movies'
                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Film className="w-4 h-4" />
            Películas ({movies.length})
          </button>
          <button
            onClick={() => setTab('series')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium transition ${
              tab === 'series'
                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Tv className="w-4 h-4" />
            Series ({series.length})
          </button>
          <button
            onClick={() => setTab('storage')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium transition ${
              tab === 'storage'
                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <HardDrive className="w-4 h-4" />
            Soportes y Discos ({storageMedia.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {tab === 'series' && (
            <button
              type="button"
              onClick={() =>
                setEditingEpisode({
                  seriesId: filteredSeries[0]?.id ?? series[0]?.id,
                  seasonNumber: 1,
                  episodeNumber: 1,
                })
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-sky-500/15 text-sky-300 border border-sky-500/30 font-medium text-sm hover:bg-sky-500/25"
            >
              <Plus className="w-4 h-4" />
              Nuevo episodio
            </button>
          )}
          <button
            onClick={() => {
              if (tab === 'movies') setEditingMovie({ genres: [] });
              else if (tab === 'series') setEditingSeries({ genres: [] });
              else setEditingStorage({ kind: 'hard_drive' });
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-500 text-zinc-950 font-semibold text-sm hover:bg-amber-400"
          >
            <Plus className="w-4 h-4" />
            {tab === 'movies' ? 'Nueva película' : tab === 'series' ? 'Nueva serie' : 'Nuevo soporte'}
          </button>
        </div>
      </div>

      {/* Search bar */}
      <div className="bg-[#131720] border border-[#232938] rounded-xl p-3 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              tab === 'storage' && selectedStorage
                ? `Buscar dentro de ${selectedStorage.name}...`
                : 'Buscar en la base de datos...'
            }
            className="w-full pl-9 pr-9 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg text-sm focus:outline-none focus:border-amber-500/60"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-zinc-400 hover:text-zinc-100 rounded"
              title="Limpiar búsqueda"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
        {tab !== 'storage' && (
          <label className="inline-flex items-center gap-2 text-xs text-zinc-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={onlyNeedsEnrichment}
              onChange={(e) => setOnlyNeedsEnrichment(e.target.checked)}
              className="rounded border-zinc-600 bg-[#0b0d12] text-amber-500"
            />
            Solo fichas por completar
          </label>
        )}
      </div>

      {/* Movies Catalog */}
      {tab === 'movies' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {filteredMovies.slice(0, 150).map((m) => {
            const thumb = getCoverSrc('movie', m.id, m.coverUrl);
            const watchEntry = movieWatchMap.get(m.id);
            const watchStatus = watchEntry?.status;
            const ownedCopies = movieEntriesByMovieId.get(m.id) ?? [];
            return (
            <div
              key={m.id}
              className="relative overflow-hidden bg-[#131720] border border-[#232938] hover:border-amber-500/30 rounded-xl p-3.5 transition"
            >
              <CardCoverBackground kind="movie" recordId={m.id} url={m.coverUrl} />
              <div className="relative z-10 flex items-stretch justify-between gap-3.5">
                {thumb && (
                  <button
                    type="button"
                    onClick={() => onZoomCover?.(thumb, m.title)}
                    className="w-16 sm:w-20 shrink-0 flex items-center justify-center rounded-md overflow-hidden hover:scale-105 transition"
                    title="Ver portada a tamaño completo"
                  >
                    <CoverImage
                      kind="movie"
                      recordId={m.id}
                      url={m.coverUrl}
                      alt={m.title}
                      className="h-24 sm:h-28 w-full object-contain rounded-md shadow-md"
                    />
                  </button>
                )}
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <h3 className="font-semibold text-sm text-zinc-100 truncate">{m.title}</h3>
                    <WatchStatusIcon status={watchStatus} />
                    {watchEntry?.rating != null && (
                      <span
                        className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 text-[10px] font-semibold shrink-0"
                        title="Nota en backlog"
                      >
                        <Star className="w-2.5 h-2.5 fill-amber-400 text-amber-400" />
                        {watchEntry.rating.toFixed(1)}
                      </span>
                    )}
                    {showDbIds && (
                      <span className="text-[10px] font-mono text-zinc-500 shrink-0">#{m.id}</span>
                    )}
                    {m.needsEnrichment && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 text-[10px] border border-amber-500/30 shrink-0">
                        <AlertCircle className="w-3 h-3" />
                        Completar
                      </span>
                    )}
                  </div>
                  <button
                    onClick={() => setEditingMovie(m)}
                    className="p-1.5 text-zinc-400 hover:text-amber-300 rounded-md hover:bg-zinc-800/60 shrink-0"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                </div>
                {m.originalTitle && m.originalTitle.trim() !== m.title.trim() && (
                  <div className="text-xs italic text-zinc-300/90 truncate">
                    V.O.: {m.originalTitle}
                  </div>
                )}
                <p className="text-xs text-zinc-400 truncate">
                  {[m.director, m.year, m.durationMin ? `${m.durationMin} min` : null]
                    .filter(Boolean)
                    .join(' · ')}
                  {(() => {
                    const c = formatCountryBadge(m.country);
                    if (!c) return null;
                    const hasPrev = Boolean(m.director || m.year || m.durationMin);
                    return (
                      <>
                        {hasPrev ? ' · ' : ''}
                        <span title={c.tooltip}>{c.text}</span>
                      </>
                    );
                  })()}
                </p>
                {m.genres?.length > 0 && (
                  <div className="flex flex-wrap gap-1 pt-0.5">
                    {m.genres.slice(0, 4).map((g) => (
                      <span key={g} className="px-1.5 py-0.5 rounded bg-[#0b0d12] text-[10px] text-zinc-400 border border-[#232938]">
                        {g}
                      </span>
                    ))}
                  </div>
                )}
                {ownedCopies.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1 pt-1">
                    {ownedCopies.map((copy) => {
                      const st = copy.storageId ? storageMap.get(copy.storageId) : undefined;
                      const tip = [copy.format, st?.name, copy.digitalQuality].filter(Boolean).join(' · ');
                      return (
                        <button
                          key={copy.id}
                          type="button"
                          onClick={() => setInspectingEntry({ kind: 'movie', entry: copy, movie: m })}
                          title={`${tip} (ver ficha de colección)`}
                          className={`inline-flex items-center justify-center p-1 rounded border hover:scale-110 transition ${formatBadgeClass(copy.format)}`}
                        >
                          <FormatIcon format={copy.format} className="w-3.5 h-3.5" />
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
              </div>
            </div>
            );
          })}
        </div>
      )}

      {/* Series Catalog */}
      {tab === 'series' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {filteredSeries.slice(0, 150).map((s) => {
            const thumb = getCoverSrc('series', s.id, s.coverUrl);
            const watchEntry = seriesWatchMap.get(s.id);
            const watchStatus = watchEntry?.status;
            const ownedSeasons = seriesEntriesBySeriesId.get(s.id) ?? [];
            return (
            <div
              key={s.id}
              className="relative overflow-hidden bg-[#131720] border border-[#232938] hover:border-amber-500/30 rounded-xl p-3.5 transition"
            >
              <CardCoverBackground kind="series" recordId={s.id} url={s.coverUrl} />
              <div className="relative z-10 flex items-stretch justify-between gap-3.5">
                {thumb && (
                  <button
                    type="button"
                    onClick={() => onZoomCover?.(thumb, s.title)}
                    className="w-16 sm:w-20 shrink-0 flex items-center justify-center rounded-md overflow-hidden hover:scale-105 transition"
                    title="Ver portada a tamaño completo"
                  >
                    <CoverImage
                      kind="series"
                      recordId={s.id}
                      url={s.coverUrl}
                      alt={s.title}
                      className="h-24 sm:h-28 w-full object-contain rounded-md shadow-md"
                    />
                  </button>
                )}
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <h3 className="font-semibold text-sm text-zinc-100 truncate">{s.title}</h3>
                    <WatchStatusIcon status={watchStatus} />
                    {watchEntry?.rating != null && (
                      <span
                        className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 text-[10px] font-semibold shrink-0"
                        title="Nota en backlog"
                      >
                        <Star className="w-2.5 h-2.5 fill-amber-400 text-amber-400" />
                        {watchEntry.rating.toFixed(1)}
                      </span>
                    )}
                    {showDbIds && (
                      <span className="text-[10px] font-mono text-zinc-500 shrink-0">#{s.id}</span>
                    )}
                    {s.needsEnrichment && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 text-[10px] border border-amber-500/30 shrink-0">
                        <AlertCircle className="w-3 h-3" />
                        Completar
                      </span>
                    )}
                  </div>
                  <button
                    onClick={() => setEditingSeries(s)}
                    className="p-1.5 text-zinc-400 hover:text-amber-300 rounded-md hover:bg-zinc-800/60 shrink-0"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                </div>
                {s.originalTitle && s.originalTitle.trim() !== s.title.trim() && (
                  <div className="text-xs italic text-zinc-300/90 truncate">
                    V.O.: {s.originalTitle}
                  </div>
                )}
                <p className="text-xs text-zinc-400 truncate">
                  {[s.startYear, s.totalSeasons ? `${s.totalSeasons} temp.` : null, s.platform]
                    .filter(Boolean)
                    .join(' · ')}
                  {(() => {
                    const c = formatCountryBadge(s.country);
                    if (!c) return null;
                    const hasPrev = Boolean(s.startYear || s.totalSeasons || s.platform);
                    return (
                      <>
                        {hasPrev ? ' · ' : ''}
                        <span title={c.tooltip}>{c.text}</span>
                      </>
                    );
                  })()}
                </p>
                {s.genres?.length > 0 && (
                  <div className="flex flex-wrap gap-1 pt-0.5">
                    {s.genres.slice(0, 4).map((g) => (
                      <span key={g} className="px-1.5 py-0.5 rounded bg-[#0b0d12] text-[10px] text-zinc-400 border border-[#232938]">
                        {g}
                      </span>
                    ))}
                  </div>
                )}
                {ownedSeasons.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1 pt-1">
                    {ownedSeasons.map((copy) => {
                      const st = copy.storageId ? storageMap.get(copy.storageId) : undefined;
                      const tip = [`T${copy.seasonLabel}`, copy.format, st?.name, copy.digitalQuality]
                        .filter(Boolean)
                        .join(' · ');
                      return (
                        <button
                          key={copy.id}
                          type="button"
                          onClick={() => setInspectingEntry({ kind: 'series', entry: copy, serie: s })}
                          title={`${tip} (ver ficha de colección)`}
                          className={`inline-flex items-center justify-center p-1 rounded border hover:scale-110 transition ${formatBadgeClass(copy.format)}`}
                        >
                          <FormatIcon format={copy.format} className="w-3.5 h-3.5" />
                        </button>
                      );
                    })}
                  </div>
                )}
                {(() => {
                  const sEps = episodesBySeries.get(s.id) ?? [];
                  if (sEps.length === 0) return null;
                  const isOpen = expandedSeriesIds.has(s.id);
                  return (
                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setExpandedSeriesIds((prev) => {
                            const next = new Set(prev);
                            if (next.has(s.id)) next.delete(s.id);
                            else next.add(s.id);
                            return next;
                          });
                        }}
                        className="text-[11px] font-medium text-sky-300 hover:text-sky-200 px-2 py-0.5 rounded bg-sky-500/10 border border-sky-500/25"
                      >
                        {isOpen ? 'Ocultar episodios' : `Episodios (${sEps.length})`}
                      </button>
                      {isOpen && (
                        <div className="mt-1.5 space-y-1">
                          {sEps.map((ep) => (
                            <div
                              key={ep.id}
                              className="flex items-center justify-between gap-2 px-2 py-1 rounded bg-[#0b0d12]/80 border border-[#232938] text-[11px]"
                            >
                              <div className="min-w-0 truncate">
                                {(ep.seasonNumber != null || ep.episodeNumber != null) && (
                                  <span className="text-amber-400 font-mono mr-1.5">
                                    {ep.seasonNumber != null ? `T${ep.seasonNumber}` : ''}
                                    {ep.episodeNumber != null ? `E${String(ep.episodeNumber).padStart(2, '0')}` : ''}
                                  </span>
                                )}
                                <span className="text-zinc-200">{ep.title}</span>
                              </div>
                              <button
                                type="button"
                                onClick={() => setEditingEpisode(ep)}
                                className="p-0.5 text-zinc-400 hover:text-amber-300 shrink-0"
                                title="Editar episodio"
                              >
                                <Edit3 className="w-3 h-3" />
                              </button>
                            </div>
                          ))}
                          <button
                            type="button"
                            onClick={() =>
                              setEditingEpisode({
                                seriesId: s.id,
                                seasonNumber: sEps[sEps.length - 1]?.seasonNumber ?? 1,
                                episodeNumber: (sEps[sEps.length - 1]?.episodeNumber ?? 0) + 1,
                              })
                            }
                            className="inline-flex items-center gap-1 text-[11px] text-amber-400 hover:text-amber-300 px-1"
                          >
                            <Plus className="w-3 h-3" />
                            Añadir episodio
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
              </div>
            </div>
            );
          })}
        </div>
      )}

      {/* Storage Media & Drive Inspector */}
      {tab === 'storage' && !selectedStorage && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {storageMedia.map((s) => {
            const c = storageCounts.get(s.id) ?? { movies: 0, series: 0 };
            return (
              <div
                key={s.id}
                onClick={() => onSelectStorage(s.id)}
                className="bg-[#131720] border border-[#232938] hover:border-amber-500/50 rounded-xl p-4 cursor-pointer transition space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    {s.kind === 'hard_drive' ? (
                      <HardDrive className="w-5 h-5 text-amber-400 shrink-0" />
                    ) : (
                      <Archive className="w-5 h-5 text-sky-400 shrink-0" />
                    )}
                    <h3 className="font-semibold text-zinc-100 truncate">{s.name}</h3>
                    {showDbIds && (
                      <span className="text-[10px] font-mono text-zinc-500 shrink-0">#{s.id}</span>
                    )}
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setEditingStorage(s);
                    }}
                    className="p-1 text-zinc-400 hover:text-amber-300"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="flex items-center gap-2 text-xs text-zinc-400">
                  {s.capacityLabel && (
                    <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30">
                      {s.capacityLabel}
                    </span>
                  )}
                  <span>{c.movies} películas</span>
                  <span>·</span>
                  <span>{c.series} temp. series</span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {tab === 'storage' && selectedStorage && (
        <div className="space-y-4">
          <div className="flex items-center justify-between bg-[#131720] border border-amber-500/30 rounded-xl p-3.5">
            <div className="flex items-center gap-3">
              <button
                onClick={() => onSelectStorage(null)}
                className="p-1.5 rounded-lg bg-[#0b0d12] border border-[#232938] text-zinc-300 hover:text-amber-300"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <div>
                <h3 className="font-semibold text-amber-300 flex items-center gap-2">
                  <HardDrive className="w-4 h-4" />
                  {selectedStorage.name}
                </h3>
                <p className="text-xs text-zinc-400">
                  {selectedStorageItems.movies.length} películas · {selectedStorageItems.series.length} temporadas de series
                </p>
              </div>
            </div>
          </div>

          {selectedStorageItems.movies.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-400 px-1">Películas en este soporte</h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {selectedStorageItems.movies.map(({ entry, movie }) => (
                  <div key={entry.id} className="bg-[#131720] border border-[#232938] rounded-lg p-3 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-medium text-sm text-zinc-100 truncate">{movie?.title}</div>
                      <div className="text-xs text-zinc-400 truncate">
                        {[movie?.director, movie?.year, entry.digitalQuality, entry.digitalFormat].filter(Boolean).join(' · ')}
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-zinc-800 text-xs text-zinc-300 shrink-0">{entry.format}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {selectedStorageItems.series.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-400 px-1">Series en este soporte</h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {selectedStorageItems.series.map(({ entry, serie }) => (
                  <div key={entry.id} className="bg-[#131720] border border-[#232938] rounded-lg p-3 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-medium text-sm text-zinc-100 truncate">
                        {serie?.title} <span className="text-amber-400">· T{entry.seasonLabel}</span>
                      </div>
                      <div className="text-xs text-zinc-400 truncate">
                        {[entry.episodeCount ? `${entry.episodeCount} ep.` : null, entry.digitalQuality, entry.technicalNotes].filter(Boolean).join(' · ')}
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-zinc-800 text-xs text-zinc-300 shrink-0">{entry.format}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Movie Modal */}
      {editingMovie && (
        <MovieEditModal
          movie={editingMovie}
          allowDelete={allowCatalogDelete}
          enableMetadataLookup={enableMetadataLookup}
          onZoomCover={onZoomCover}
          onChange={setEditingMovie}
          onClose={() => setEditingMovie(null)}
        />
      )}

      {/* Series Modal */}
      {editingSeries && (
        <SeriesEditModal
          serie={editingSeries}
          allowDelete={allowCatalogDelete}
          onZoomCover={onZoomCover}
          onChange={setEditingSeries}
          onClose={() => setEditingSeries(null)}
        />
      )}

      {editingEpisode && (
        <EpisodeEditModal
          episode={editingEpisode}
          series={series}
          allowDelete={allowCatalogDelete}
          onChange={setEditingEpisode}
          onClose={() => setEditingEpisode(null)}
        />
      )}

      {/* Storage Modal */}
      {editingStorage && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={saveStorage} className="bg-[#131720] border border-[#2b3347] rounded-2xl w-full max-w-md p-5 space-y-3 text-sm">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-amber-300">{editingStorage.id ? 'Editar soporte' : 'Nuevo soporte / disco'}</h3>
              <button type="button" onClick={() => setEditingStorage(null)}><X className="w-5 h-5 text-zinc-400" /></button>
            </div>
            <div>
              <label className="block text-xs text-zinc-400 mb-1">Nombre del soporte</label>
              <input
                type="text"
                placeholder="Nombre (ej. DD 5TB gris)"
                value={editingStorage.name ?? ''}
                onChange={(e) => setEditingStorage({ ...editingStorage, name: e.target.value })}
                className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
                required
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Tipo</label>
                <select
                  value={editingStorage.kind ?? 'hard_drive'}
                  onChange={(e) => setEditingStorage({ ...editingStorage, kind: e.target.value as StorageKind })}
                  className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
                >
                  {STORAGE_KIND_OPTIONS.map((k) => (
                    <option key={k} value={k}>
                      {k === 'hard_drive' ? 'Disco duro' : k === 'physical_shelf' ? 'Estantería / Físico' : 'Otro'}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Capacidad</label>
                <input
                  type="text"
                  placeholder="Capacidad (ej. 5TB)"
                  value={editingStorage.capacityLabel ?? ''}
                  onChange={(e) => setEditingStorage({ ...editingStorage, capacityLabel: e.target.value })}
                  className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
                />
              </div>
            </div>
            <div className="flex items-center justify-between gap-2 pt-2">
              <div>
                {allowCatalogDelete && editingStorage.id && (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteStorage(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-rose-500/15 text-rose-400 border border-rose-500/30 hover:bg-rose-500/25"
                  >
                    <Trash2 className="w-4 h-4" />
                    Eliminar
                  </button>
                )}
              </div>
              <div className="flex gap-2">
                <button type="button" onClick={() => setEditingStorage(null)} className="px-4 py-2 rounded-lg bg-zinc-800 text-zinc-300">Cancelar</button>
                <button type="submit" className="inline-flex items-center gap-1 px-4 py-2 rounded-lg bg-amber-500 text-zinc-950 font-semibold"><Check className="w-4 h-4" />Guardar</button>
              </div>
            </div>
          </form>
        </div>
      )}

      {confirmDeleteStorage && editingStorage?.id && (
        <ConfirmDeleteModal
          title={editingStorage.name ?? 'este soporte'}
          onCancel={() => setConfirmDeleteStorage(false)}
          onConfirm={async () => {
            await mutateOfflineFirst('storage_media', 'delete', { recordId: editingStorage.id! });
            setConfirmDeleteStorage(false);
            setEditingStorage(null);
            onSelectStorage(null);
          }}
        />
      )}

      {inspectingEntry && (() => {
        const isMovie = inspectingEntry.kind === 'movie';
        const entry = inspectingEntry.entry;
        const storage = entry.storageId ? storageMap.get(entry.storageId) : undefined;
        const title = isMovie
          ? inspectingEntry.movie.title
          : `${inspectingEntry.serie.title} · T${inspectingEntry.entry.seasonLabel}`;
        const subtitle = isMovie
          ? [
              inspectingEntry.movie.director,
              inspectingEntry.movie.year,
              inspectingEntry.movie.durationMin ? `${inspectingEntry.movie.durationMin} min` : null,
            ]
              .filter(Boolean)
              .join(' · ')
          : [
              inspectingEntry.entry.episodeCount ? `${inspectingEntry.entry.episodeCount} ep.` : null,
              getSeasonDisplayYear(inspectingEntry.entry, inspectingEntry.serie),
              inspectingEntry.serie.platform,
            ]
              .filter(Boolean)
              .join(' · ');

        const coverKind = entry.imageUrl
          ? (isMovie ? 'movie-entry' : 'series-entry')
          : (isMovie ? 'movie' : 'series');
        const coverRecordId = entry.imageUrl
          ? entry.id
          : (isMovie ? inspectingEntry.movie.id : inspectingEntry.serie.id);
        const coverRawUrl =
          entry.imageUrl ?? (isMovie ? inspectingEntry.movie.coverUrl : inspectingEntry.serie.coverUrl) ?? null;
        const coverSrc = getCoverSrc(coverKind, coverRecordId, coverRawUrl);

        return (
          <div
            onClick={() => setInspectingEntry(null)}
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative overflow-hidden bg-[#131720] border border-[#2b3347] rounded-2xl w-full max-w-md p-5 shadow-2xl"
            >
              <CardCoverBackground kind={coverKind} recordId={coverRecordId} url={coverRawUrl} />
              <div className="relative z-10 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    {coverSrc && (
                      <button
                        type="button"
                        onClick={() => onZoomCover?.(coverSrc, title)}
                        className="w-16 shrink-0 rounded-md overflow-hidden hover:scale-105 transition"
                        title="Ver portada a tamaño completo"
                      >
                        <CoverImage
                          kind={coverKind}
                          recordId={coverRecordId}
                          url={coverRawUrl}
                          alt={title}
                          className="h-24 w-full object-contain rounded-md shadow-md"
                        />
                      </button>
                    )}
                    <div className="min-w-0">
                      <span className="text-[10px] uppercase tracking-wider text-amber-400 font-semibold">
                        Ficha en Colección {showDbIds ? `#${entry.id}` : ''}
                      </span>
                      <h3 className="text-base font-semibold text-zinc-100">{title}</h3>
                      {subtitle && <p className="text-xs text-zinc-400 mt-0.5">{subtitle}</p>}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setInspectingEntry(null)}
                    className="text-zinc-400 hover:text-white shrink-0"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border font-medium ${formatBadgeClass(entry.format)}`}>
                    <FormatIcon format={entry.format} />
                    {entry.format}
                  </span>
                  {storage && (
                    <button
                      type="button"
                      onClick={() => {
                        setInspectingEntry(null);
                        onSelectStorage(storage.id);
                      }}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#0b0d12] border border-[#2a3142] text-zinc-300 hover:border-amber-500/50 hover:text-amber-300 transition"
                      title="Ver todo el contenido de este soporte"
                    >
                      <HardDrive className="w-3 h-3" />
                      {storage.name}
                    </button>
                  )}
                  {entry.digitalQuality && (
                    <span className="px-2 py-0.5 rounded bg-zinc-800/80 text-zinc-300 border border-zinc-700/60">
                      {entry.digitalQuality}
                    </span>
                  )}
                  {entry.digitalFormat && (
                    <span className="px-2 py-0.5 rounded bg-zinc-800/60 text-zinc-400">
                      {entry.digitalFormat}
                    </span>
                  )}
                  {isMovie && inspectingEntry.entry.owner && (
                    <span className="px-2 py-0.5 rounded bg-amber-500/10 text-amber-200/90 border border-amber-500/20">
                      {inspectingEntry.entry.owner}
                    </span>
                  )}
                  {!isMovie && inspectingEntry.entry.technicalNotes && (
                    <span className="px-2 py-0.5 rounded bg-amber-500/10 text-amber-300 border border-amber-500/20">
                      {inspectingEntry.entry.technicalNotes}
                    </span>
                  )}
                </div>

                {( (isMovie && inspectingEntry.entry.editionNotes) || entry.acquiredAt || entry.store || (isMovie && inspectingEntry.entry.price != null) ) && (
                  <div className="text-xs text-zinc-300 space-y-1 pt-2 border-t border-[#232938]">
                    {isMovie && inspectingEntry.entry.editionNotes && (
                      <div>Edición: {inspectingEntry.entry.editionNotes}</div>
                    )}
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-zinc-400">
                      {entry.acquiredAt && <span>Fecha: {entry.acquiredAt}</span>}
                      {entry.store && <span>Origen: {entry.store}</span>}
                      {isMovie && inspectingEntry.entry.price != null && (
                        <span>Precio: {inspectingEntry.entry.price.toFixed(2)} €</span>
                      )}
                    </div>
                  </div>
                )}

                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    onClick={() => setInspectingEntry(null)}
                    className="px-4 py-1.5 rounded-lg bg-zinc-800 text-zinc-200 text-xs font-medium hover:bg-zinc-700"
                  >
                    Cerrar
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
