import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Bookmark,
  CheckCircle2,
  Database,
  Download,
  Edit3,
  Film,
  Filter,
  HardDrive,
  Plus,
  Search,
  ShoppingBag,
  Star,
  Tv,
  X,
} from 'lucide-react';
import { FORMAT_OPTIONS } from '@movies-db/shared';
import type {
  EpisodeRow,
  MovieEntryRow,
  MovieRow,
  SeriesEntryRow,
  SeriesRow,
  StorageMediaRow,
  WantedItemRow,
  WatchlistEntryRow,
} from '../db/localDb';
import { getCoverSrc, mutateOfflineFirst } from '../services/syncService';
import { CardCoverBackground } from './CardCoverBackground';
import { CoverImage } from './CoverImage';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';
import { MovieEditModal, SeriesEditModal } from './CatalogEditModals';
import { EpisodeEditModal } from './EpisodeEditModal';
import { MovieEntryEditModal } from './MovieEntryEditModal';
import { SeriesEntryEditModal } from './SeriesEntryEditModal';
import { BacklogEntryEditModal } from './BacklogEntryEditModal';
import { WantedItemEditModal } from './WantedItemEditModal';
import { WatchStatusIcon } from './WatchStatusIcon';
import { FormatIcon, formatBadgeClass } from '../utils/formatBadges';
import { getSeasonDisplayYear } from '../utils/seriesYear';
import { getSortTitle } from '../utils/sortTitle';
import { formatCountryBadge } from '../utils/countryUtils';

interface Props {
  movies: MovieRow[];
  series: SeriesRow[];
  episodes: EpisodeRow[];
  movieEntries: MovieEntryRow[];
  seriesEntries: SeriesEntryRow[];
  storageMedia: StorageMediaRow[];
  watchlist: WatchlistEntryRow[];
  wantedItems: WantedItemRow[];
  onSelectStorage: (storageId: number) => void;
  allowCatalogDelete?: boolean;
  showDbIds?: boolean;
  enableMetadataLookup?: boolean;
  onZoomCover?: (url: string, title: string) => void;
  subTabParam?: string;
  onChangeSubTab?: (sub: string) => void;
}

type KindFilter = 'all' | 'movie' | 'series';
type OwnedFilter = 'all' | 'owned' | 'missing';
type SortField = 'title' | 'year' | 'lastAcquired';

interface QuickItemMovie {
  kind: 'movie';
  key: string;
  movie: MovieRow;
  entries: MovieEntryRow[];
  watch?: WatchlistEntryRow;
  wanted?: WantedItemRow;
  sortTitle: string;
  sortYear: number;
}

interface QuickItemSeries {
  kind: 'series';
  key: string;
  serie: SeriesRow;
  entries: SeriesEntryRow[];
  watch?: WatchlistEntryRow;
  wanted?: WantedItemRow;
  sortTitle: string;
  sortYear: number;
}

type QuickItem = QuickItemMovie | QuickItemSeries;

function sortByAcquiredDesc<T extends { acquiredAt?: string | null; id: number }>(list: T[]): T[] {
  return [...list].sort((a, b) => {
    const dA = a.acquiredAt ?? '';
    const dB = b.acquiredAt ?? '';
    if (!dA && !dB) return b.id - a.id;
    if (!dA) return 1;
    if (!dB) return -1;
    return dB.localeCompare(dA);
  });
}

const PAGE_SIZE = 80;

export const QuickView: React.FC<Props> = ({
  movies,
  series,
  episodes,
  movieEntries,
  seriesEntries,
  storageMedia,
  watchlist,
  wantedItems,
  onSelectStorage,
  allowCatalogDelete = false,
  showDbIds = false,
  enableMetadataLookup = false,
  onZoomCover,
  subTabParam,
  onChangeSubTab,
}) => {
  const kindFilter: KindFilter =
    subTabParam === 'movie' || subTabParam === 'series' ? subTabParam : 'all';
  const setKindFilter = (next: KindFilter) => {
    setVisibleCount(PAGE_SIZE);
    onChangeSubTab?.(next);
  };

  const [search, setSearch] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [ownedFilter, setOwnedFilter] = useState<OwnedFilter>('all');
  const [formatFilter, setFormatFilter] = useState('');
  const [storageFilter, setStorageFilter] = useState('');
  const [genreFilter, setGenreFilter] = useState('');
  const [sortField, setSortField] = useState<SortField>('lastAcquired');
  const [sortAsc, setSortAsc] = useState(false);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const [editingCatalogMovie, setEditingCatalogMovie] = useState<Partial<MovieRow> | null>(null);
  const [editingCatalogSeries, setEditingCatalogSeries] = useState<Partial<SeriesRow> | null>(null);
  const [editingEpisode, setEditingEpisode] = useState<Partial<EpisodeRow> | null>(null);
  const [expandedEpisodeSeriesIds, setExpandedEpisodeSeriesIds] = useState<Set<number>>(() => new Set());
  const [editingMovieEntry, setEditingMovieEntry] = useState<Partial<MovieEntryRow> | null>(null);
  const [editingSeriesEntry, setEditingSeriesEntry] = useState<Partial<SeriesEntryRow> | null>(null);
  const [editingWatchlistEntry, setEditingWatchlistEntry] = useState<Partial<WatchlistEntryRow> | null>(null);
  const [editingWantedItem, setEditingWantedItem] = useState<Partial<WantedItemRow> | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<{
    entity: 'movie_entries' | 'series_entries' | 'watchlist_entries';
    id: number;
    label: string;
  } | null>(null);

  const storageMap = useMemo(() => new Map(storageMedia.map((s) => [s.id, s])), [storageMedia]);

  const formatOptions = useMemo(() => {
    const extra = ((import.meta.env.VITE_EXTRA_FORMATS as string | undefined) ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const set = new Set<string>([...FORMAT_OPTIONS, ...extra]);
    movieEntries.forEach((e) => {
      if (e.format) set.add(e.format);
    });
    seriesEntries.forEach((e) => {
      if (e.format) set.add(e.format);
    });
    return [...set];
  }, [movieEntries, seriesEntries]);

  const allGenres = useMemo(() => {
    const set = new Set<string>();
    if (kindFilter !== 'series') {
      movies.forEach((m) => m.genres?.forEach((g) => set.add(g)));
    }
    if (kindFilter !== 'movie') {
      series.forEach((s) => s.genres?.forEach((g) => set.add(g)));
    }
    return [...set].sort((a, b) => a.localeCompare(b, 'es'));
  }, [movies, series, kindFilter]);

  const movieEntriesByMovie = useMemo(() => {
    const map = new Map<number, MovieEntryRow[]>();
    for (const e of movieEntries) {
      const arr = map.get(e.movieId) ?? [];
      arr.push(e);
      map.set(e.movieId, arr);
    }
    for (const [id, arr] of map.entries()) {
      map.set(id, sortByAcquiredDesc(arr));
    }
    return map;
  }, [movieEntries]);

  const seriesEntriesBySeries = useMemo(() => {
    const map = new Map<number, SeriesEntryRow[]>();
    for (const e of seriesEntries) {
      const arr = map.get(e.seriesId) ?? [];
      arr.push(e);
      map.set(e.seriesId, arr);
    }
    for (const [id, arr] of map.entries()) {
      map.set(id, sortByAcquiredDesc(arr));
    }
    return map;
  }, [seriesEntries]);

  const movieWatchMap = useMemo(() => {
    const map = new Map<number, WatchlistEntryRow>();
    for (const w of watchlist) {
      if (w.mediaType !== 'movie' || !w.movieId) continue;
      const prev = map.get(w.movieId);
      if (
        !prev ||
        (w.status === 'watched' && prev.status !== 'watched') ||
        (w.rating != null && prev.rating == null)
      ) {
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
      if (
        !prev ||
        (w.status === 'watched' && prev.status !== 'watched') ||
        (w.rating != null && prev.rating == null)
      ) {
        map.set(w.seriesId, w);
      }
    }
    return map;
  }, [watchlist]);

  const episodeWatchMap = useMemo(() => {
    const map = new Map<number, WatchlistEntryRow>();
    for (const w of watchlist) {
      if (w.mediaType !== 'episode' || !w.episodeId) continue;
      map.set(w.episodeId, w);
    }
    return map;
  }, [watchlist]);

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
          (a.title ?? '').localeCompare(b.title ?? '', 'es', { numeric: true }),
      );
      map.set(id, list);
    }
    return map;
  }, [episodes]);

  const movieWantedMap = useMemo(() => {
    const map = new Map<number, WantedItemRow>();
    for (const w of wantedItems) {
      if (!w.fulfilled && w.movieId && !map.has(w.movieId)) {
        map.set(w.movieId, w);
      }
    }
    return map;
  }, [wantedItems]);

  const seriesWantedMap = useMemo(() => {
    const map = new Map<number, WantedItemRow>();
    for (const w of wantedItems) {
      if (!w.fulfilled && w.seriesId && !map.has(w.seriesId)) {
        map.set(w.seriesId, w);
      }
    }
    return map;
  }, [wantedItems]);

  const allItems = useMemo<QuickItem[]>(() => {
    const list: QuickItem[] = [];
    for (const m of movies) {
      list.push({
        kind: 'movie',
        key: `m-${m.id}`,
        movie: m,
        entries: movieEntriesByMovie.get(m.id) ?? [],
        watch: movieWatchMap.get(m.id),
        wanted: movieWantedMap.get(m.id),
        sortTitle: getSortTitle(m),
        sortYear: m.year ?? 0,
      });
    }
    for (const s of series) {
      list.push({
        kind: 'series',
        key: `s-${s.id}`,
        serie: s,
        entries: seriesEntriesBySeries.get(s.id) ?? [],
        watch: seriesWatchMap.get(s.id),
        wanted: seriesWantedMap.get(s.id),
        sortTitle: getSortTitle(s),
        sortYear: s.startYear ?? 0,
      });
    }
    return list;
  }, [
    movies,
    series,
    movieEntriesByMovie,
    seriesEntriesBySeries,
    movieWatchMap,
    seriesWatchMap,
    movieWantedMap,
    seriesWantedMap,
  ]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = allItems.filter((item) => {
      if (kindFilter !== 'all' && item.kind !== kindFilter) return false;
      if (ownedFilter === 'owned' && item.entries.length === 0) return false;
      if (ownedFilter === 'missing' && item.entries.length > 0) return false;
      if (formatFilter && !item.entries.some((e) => e.format === formatFilter)) return false;
      if (storageFilter && !item.entries.some((e) => String(e.storageId ?? '') === storageFilter)) return false;
      if (genreFilter) {
        const genres = item.kind === 'movie' ? item.movie.genres : item.serie.genres;
        if (!(genres ?? []).includes(genreFilter)) return false;
      }
      if (q) {
        if (item.kind === 'movie') {
          const hay = [
            item.movie.title,
            item.movie.originalTitle,
            item.movie.director,
            item.movie.year ? String(item.movie.year) : '',
            ...item.entries.flatMap((e) => [
              e.format,
              e.digitalQuality,
              e.digitalFormat,
              e.editionNotes,
              e.owner,
              e.store,
              e.storageId ? storageMap.get(e.storageId)?.name : '',
            ]),
          ]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        } else {
          const hay = [
            item.serie.title,
            item.serie.originalTitle,
            item.serie.platform,
            item.serie.startYear ? String(item.serie.startYear) : '',
            ...item.entries.flatMap((e) => [
              e.seasonLabel,
              e.format,
              e.digitalQuality,
              e.technicalNotes,
              e.store,
              e.storageId ? storageMap.get(e.storageId)?.name : '',
            ]),
          ]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
      }
      return true;
    });

    list.sort((a, b) => {
      let cmp = 0;
      if (sortField === 'title') {
        cmp = a.sortTitle.localeCompare(b.sortTitle, 'es', { numeric: true });
      } else if (sortField === 'year') {
        cmp = a.sortYear - b.sortYear;
      } else {
        const dA = a.entries[0]?.acquiredAt ?? '';
        const dB = b.entries[0]?.acquiredAt ?? '';
        if (!dA && !dB) return a.sortTitle.localeCompare(b.sortTitle, 'es', { numeric: true });
        if (!dA) return 1;
        if (!dB) return -1;
        cmp = dA.localeCompare(dB);
        if (cmp === 0) cmp = a.sortTitle.localeCompare(b.sortTitle, 'es', { numeric: true });
      }
      return sortAsc ? cmp : -cmp;
    });
    return list;
  }, [
    allItems,
    kindFilter,
    ownedFilter,
    formatFilter,
    storageFilter,
    genreFilter,
    search,
    sortField,
    sortAsc,
    storageMap,
  ]);

  const displayed = filtered.slice(0, visibleCount);

  return (
    <div className="space-y-4">
      {/* Sub-tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg bg-[#131720] p-1 border border-[#232938]">
          <button
            onClick={() => setKindFilter('all')}
            className={`px-3 py-1.5 rounded-md text-sm font-medium transition ${
              kindFilter === 'all'
                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Todas ({movies.length + series.length})
          </button>
          <button
            onClick={() => setKindFilter('movie')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium transition ${
              kindFilter === 'movie'
                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Film className="w-4 h-4" />
            Películas ({movies.length})
          </button>
          <button
            onClick={() => setKindFilter('series')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium transition ${
              kindFilter === 'series'
                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Tv className="w-4 h-4" />
            Series ({series.length})
          </button>
        </div>
      </div>

      {/* Filters & search */}
      <div className="bg-[#131720] border border-[#232938] rounded-xl p-3 space-y-2.5">
        <div className="flex flex-wrap gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setVisibleCount(PAGE_SIZE);
              }}
              placeholder="Buscar título, director, formato, disco..."
              className="w-full pl-9 pr-9 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg text-sm text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-amber-500/60"
            />
            {search && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setVisibleCount(PAGE_SIZE);
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-zinc-400 hover:text-zinc-100 rounded"
                title="Limpiar búsqueda"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowFilters(!showFilters)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-sm transition ${
              showFilters || ownedFilter !== 'all' || formatFilter || storageFilter || genreFilter
                ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                : 'bg-[#0b0d12] border-[#232938] text-zinc-300 hover:border-zinc-600'
            }`}
          >
            <Filter className="w-4 h-4" />
            Filtros
          </button>

          <select
            value={sortField}
            onChange={(e) => {
              const next = e.target.value as SortField;
              setSortField(next);
              setSortAsc(next === 'title');
            }}
            className="px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg text-sm text-zinc-200 focus:outline-none focus:border-amber-500/60"
          >
            <option value="title">Orden: Título</option>
            <option value="year">Orden: Año</option>
            <option value="lastAcquired">Orden: Última copia</option>
          </select>

          <button
            type="button"
            onClick={() => setSortAsc(!sortAsc)}
            title={
              sortAsc
                ? 'Orden ascendente (pulsa para descendente)'
                : 'Orden descendente (pulsa para ascendente)'
            }
            className="px-2.5 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg text-zinc-300 hover:text-amber-300"
          >
            {sortAsc ? <ArrowUp className="w-4 h-4" /> : <ArrowDown className="w-4 h-4" />}
          </button>
        </div>

        {showFilters && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 pt-2 border-t border-[#232938]">
            <select
              value={ownedFilter}
              onChange={(e) => {
                setOwnedFilter(e.target.value as OwnedFilter);
                setVisibleCount(PAGE_SIZE);
              }}
              className="px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg text-sm text-zinc-200"
            >
              <option value="all">Todas las de BBDD</option>
              <option value="owned">Solo con copias</option>
              <option value="missing">Sin copias</option>
            </select>

            <select
              value={formatFilter}
              onChange={(e) => {
                setFormatFilter(e.target.value);
                setVisibleCount(PAGE_SIZE);
              }}
              className="px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg text-sm text-zinc-200"
            >
              <option value="">Todos los formatos</option>
              {formatOptions.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>

            <select
              value={storageFilter}
              onChange={(e) => {
                setStorageFilter(e.target.value);
                setVisibleCount(PAGE_SIZE);
              }}
              className="px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg text-sm text-zinc-200"
            >
              <option value="">Todos los soportes</option>
              {storageMedia.map((s) => (
                <option key={s.id} value={String(s.id)}>
                  {s.name}
                </option>
              ))}
            </select>

            <select
              value={genreFilter}
              onChange={(e) => {
                setGenreFilter(e.target.value);
                setVisibleCount(PAGE_SIZE);
              }}
              className="px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg text-sm text-zinc-200"
            >
              <option value="">Todos los géneros</option>
              {allGenres.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      <div className="text-xs text-zinc-400 px-1">
        Mostrando {displayed.length} de {filtered.length} entradas
      </div>

      {/* Aggregated Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {displayed.map((item) => {
          const isMovie = item.kind === 'movie';
          const title = isMovie ? item.movie.title : item.serie.title;
          const originalTitle = isMovie ? item.movie.originalTitle : item.serie.originalTitle;
          const showOrig =
            Boolean(originalTitle) &&
            originalTitle!.trim().toLowerCase() !== title.trim().toLowerCase();
          const subtitle = isMovie
            ? [
                item.movie.director,
                item.movie.year,
                item.movie.durationMin ? `${item.movie.durationMin} min` : null,
              ]
                .filter(Boolean)
                .join(' · ')
            : [
                item.serie.startYear,
                item.serie.platform,
                item.serie.totalSeasons ? `${item.serie.totalSeasons} temp.` : null,
              ]
                .filter(Boolean)
                .join(' · ');

          const watchStatus = item.watch?.status;

          const coverKind = isMovie ? 'movie' : 'series';
          const coverRecordId = isMovie ? item.movie.id : item.serie.id;
          const coverRawUrl = isMovie ? item.movie.coverUrl : item.serie.coverUrl;
          const thumb = getCoverSrc(coverKind, coverRecordId, coverRawUrl);

          return (
            <div
              key={item.key}
              className="relative overflow-hidden bg-[#131720] border border-[#232938] hover:border-amber-500/30 rounded-xl p-3.5 transition"
            >
              <CardCoverBackground kind={coverKind} recordId={coverRecordId} url={coverRawUrl} />
              <div className="relative z-10 flex flex-col gap-3 h-full">
                {/* 1. Top section: poster aligned top-left + movie/series metadata */}
                <div className="flex items-start gap-3.5">
                  {thumb && (
                    <button
                      type="button"
                      onClick={() => onZoomCover?.(thumb, title)}
                      className="w-16 sm:w-20 shrink-0 rounded-md overflow-hidden hover:scale-105 transition"
                      title="Ver portada a tamaño completo"
                    >
                      <CoverImage
                        kind={coverKind}
                        recordId={coverRecordId}
                        url={coverRawUrl}
                        alt={title}
                        className="h-24 sm:h-28 w-full object-contain rounded-md shadow-md"
                      />
                    </button>
                  )}

                  <div className="flex-1 min-w-0 flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {isMovie ? (
                          <Film className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                        ) : (
                          <Tv className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                        )}
                        <h3 className="font-semibold text-zinc-100 truncate">{title}</h3>
                        <WatchStatusIcon status={watchStatus} />
                        {item.watch?.rating != null && (
                          <span
                            className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 text-[10px] font-semibold shrink-0"
                            title="Nota en backlog"
                          >
                            <Star className="w-2.5 h-2.5 fill-amber-400 text-amber-400" />
                            {item.watch.rating.toFixed(1)}
                          </span>
                        )}
                        {item.wanted && (
                          <span
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-300 border border-rose-500/30 text-[10px] font-medium shrink-0"
                            title={`En buscados (${item.wanted.wantedType === 'buy' ? 'Comprar' : 'Descargar'})`}
                          >
                            {item.wanted.wantedType === 'buy' ? (
                              <ShoppingBag className="w-2.5 h-2.5" />
                            ) : (
                              <Download className="w-2.5 h-2.5" />
                            )}
                            {item.wanted.wantedType === 'buy' ? 'Comprar' : 'Descargar'}
                          </span>
                        )}
                        {showDbIds && (
                          <span className="text-[10px] font-mono text-zinc-500 shrink-0">
                            #{coverRecordId}
                          </span>
                        )}
                      </div>
                      {showOrig && (
                        <div className="text-[11px] italic text-zinc-400 truncate mt-0.5">
                          V.O.: {originalTitle}
                        </div>
                      )}
                      {(() => {
                        const country = formatCountryBadge(
                          isMovie ? item.movie.country : item.serie.country,
                        );
                        if (!subtitle && !country) return null;
                        return (
                          <p className="text-xs text-zinc-400 truncate mt-0.5">
                            {subtitle}
                            {country && (
                              <>
                                {subtitle ? ' · ' : ''}
                                <span title={country.tooltip}>{country.text}</span>
                              </>
                            )}
                          </p>
                        );
                      })()}
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        isMovie
                          ? setEditingCatalogMovie(item.movie)
                          : setEditingCatalogSeries(item.serie)
                      }
                      className="p-1.5 text-zinc-400 hover:text-sky-300 rounded-md hover:bg-zinc-800/60 shrink-0"
                      title={
                        isMovie
                          ? 'Editar película en Base de datos'
                          : 'Editar serie en Base de datos'
                      }
                    >
                      <Database className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* 2. Middle section: full-width collection entry rows (sorted by acquiredAt desc) */}
                <div className="flex-1 space-y-1.5 pt-2 border-t border-[#232938]/80">
                  {item.entries.length === 0 ? (
                    <div className="px-2.5 py-2 rounded-lg border border-dashed border-[#2a3142] text-xs text-zinc-500">
                      Sin copias en la colección
                    </div>
                  ) : item.kind === 'movie' ? (
                    item.entries.map((entry) => {
                      const storage = entry.storageId
                        ? storageMap.get(entry.storageId)
                        : undefined;
                      return (
                        <div
                          key={entry.id}
                          className="flex items-start justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#0b0d12]/70 border border-[#232938] text-xs"
                        >
                          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                            <span
                              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border font-medium ${formatBadgeClass(entry.format)}`}
                            >
                              <FormatIcon format={entry.format} />
                              {entry.format}
                            </span>
                            {storage && (
                              <button
                                type="button"
                                onClick={() => onSelectStorage(storage.id)}
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#0b0d12] border border-[#2a3142] text-zinc-300 hover:border-amber-500/50 hover:text-amber-300 transition"
                              >
                                <HardDrive className="w-3 h-3" />
                                {storage.name}
                              </button>
                            )}
                            {entry.digitalQuality && (
                              <span className="px-1.5 py-0.5 rounded bg-zinc-800/80 text-zinc-300 border border-zinc-700/60">
                                {entry.digitalQuality}
                              </span>
                            )}
                            {entry.digitalFormat && (
                              <span className="px-1.5 py-0.5 rounded bg-zinc-800/60 text-zinc-400">
                                {entry.digitalFormat}
                              </span>
                            )}
                            {entry.owner && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-200/90 border border-amber-500/20">
                                {entry.owner}
                              </span>
                            )}
                            {entry.price != null && (
                              <span className="text-zinc-300 font-medium">
                                {entry.price.toFixed(2)} €
                              </span>
                            )}
                            {entry.acquiredAt && (
                              <span className="text-zinc-500">{entry.acquiredAt}</span>
                            )}
                            {entry.editionNotes && (
                              <span className="text-zinc-400 truncate max-w-[220px]">
                                {entry.editionNotes}
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => setEditingMovieEntry(entry)}
                            className="p-1 text-zinc-400 hover:text-amber-300 rounded hover:bg-zinc-800/60 shrink-0"
                            title="Editar copia"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    })
                  ) : (
                    item.entries.map((entry) => {
                      const storage = entry.storageId
                        ? storageMap.get(entry.storageId)
                        : undefined;
                      const seasonYear = getSeasonDisplayYear(entry, item.serie);
                      return (
                        <div
                          key={entry.id}
                          className="flex items-start justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#0b0d12]/70 border border-[#232938] text-xs"
                        >
                          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                            <span className="font-semibold text-amber-400 shrink-0">
                              T{entry.seasonLabel}
                            </span>
                            <span
                              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border font-medium ${formatBadgeClass(entry.format)}`}
                            >
                              <FormatIcon format={entry.format} />
                              {entry.format}
                            </span>
                            {storage && (
                              <button
                                type="button"
                                onClick={() => onSelectStorage(storage.id)}
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#0b0d12] border border-[#2a3142] text-zinc-300 hover:border-amber-500/50 hover:text-amber-300 transition"
                              >
                                <HardDrive className="w-3 h-3" />
                                {storage.name}
                              </button>
                            )}
                            {seasonYear && <span className="text-zinc-400">{seasonYear}</span>}
                            {entry.digitalQuality && (
                              <span className="px-1.5 py-0.5 rounded bg-zinc-800/80 text-zinc-300 border border-zinc-700/60">
                                {entry.digitalQuality}
                              </span>
                            )}
                            {entry.acquiredAt && (
                              <span className="text-zinc-500">{entry.acquiredAt}</span>
                            )}
                            {entry.technicalNotes && (
                              <span className="text-amber-300/90 truncate max-w-[220px]">
                                {entry.technicalNotes}
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => setEditingSeriesEntry(entry)}
                            className="p-1 text-zinc-400 hover:text-amber-300 rounded hover:bg-zinc-800/60 shrink-0"
                            title="Editar temporada"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* 2b. Collapsible episodes section for series */}
                {!isMovie && (() => {
                  const sEps = episodesBySeries.get(item.serie.id) ?? [];
                  if (sEps.length === 0) return null;
                  const isOpen = expandedEpisodeSeriesIds.has(item.serie.id);
                  return (
                    <div className="space-y-1.5 pt-1.5 border-t border-[#232938]/60">
                      <button
                        type="button"
                        onClick={() => {
                          setExpandedEpisodeSeriesIds((prev) => {
                            const next = new Set(prev);
                            if (next.has(item.serie.id)) next.delete(item.serie.id);
                            else next.add(item.serie.id);
                            return next;
                          });
                        }}
                        className="text-xs font-medium text-sky-300 hover:text-sky-200 px-2 py-0.5 rounded bg-sky-500/10 border border-sky-500/25"
                      >
                        {isOpen ? 'Ocultar episodios' : `Episodios (${sEps.length})`}
                      </button>
                      {isOpen && (
                        <div className="space-y-1">
                          {sEps.map((ep) => {
                            const epWatch = episodeWatchMap.get(ep.id);
                            return (
                              <div
                                key={ep.id}
                                className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#0b0d12]/70 border border-[#232938] text-xs"
                              >
                                <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                                  {(ep.seasonNumber != null || ep.episodeNumber != null) && (
                                    <span className="font-mono text-amber-400 shrink-0">
                                      {ep.seasonNumber != null ? `T${ep.seasonNumber}` : ''}
                                      {ep.episodeNumber != null ? `E${String(ep.episodeNumber).padStart(2, '0')}` : ''}
                                    </span>
                                  )}
                                  <span className="text-zinc-200 truncate">{ep.title}</span>
                                  {epWatch?.status === 'watched' && (
                                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                                  )}
                                  {epWatch?.rating != null && (
                                    <span className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 text-[10px] font-semibold shrink-0">
                                      <Star className="w-2.5 h-2.5 fill-amber-400 text-amber-400" />
                                      {epWatch.rating.toFixed(1)}
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setEditingWatchlistEntry(
                                        epWatch ?? {
                                          mediaType: 'episode',
                                          episodeId: ep.id,
                                          status: 'watched',
                                          addedAt: new Date().toISOString().slice(0, 10),
                                          priority: 0,
                                        },
                                      )
                                    }
                                    className="p-1 text-zinc-400 hover:text-sky-300 rounded hover:bg-zinc-800/60"
                                    title={epWatch ? 'Editar en backlog' : 'Puntuar / añadir al backlog'}
                                  >
                                    <Bookmark className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setEditingEpisode(ep)}
                                    className="p-1 text-zinc-400 hover:text-amber-300 rounded hover:bg-zinc-800/60"
                                    title="Editar episodio"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                          <button
                            type="button"
                            onClick={() =>
                              setEditingEpisode({
                                seriesId: item.serie.id,
                                seasonNumber: sEps[sEps.length - 1]?.seasonNumber ?? 1,
                                episodeNumber: (sEps[sEps.length - 1]?.episodeNumber ?? 0) + 1,
                              })
                            }
                            className="inline-flex items-center gap-1 text-xs text-amber-400 hover:text-amber-300 px-1 pt-0.5"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            Añadir episodio
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* 3. Bottom section: full-width actions footer */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#232938]/80 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        if (item.kind === 'movie') {
                          setEditingMovieEntry({
                            movieId: item.movie.id,
                            format: 'Blu-ray',
                            acquiredAt: new Date().toISOString().slice(0, 10),
                            owner: 'Familia',
                          });
                        } else {
                          setEditingSeriesEntry({
                            seriesId: item.serie.id,
                            seasonLabel: String(item.entries.length + 1),
                            format: 'digital',
                            acquiredAt: new Date().toISOString().slice(0, 10),
                          });
                        }
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-300 border border-amber-500/30 hover:bg-amber-500/25 font-medium transition"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      {isMovie ? 'Añadir copia' : 'Añadir temporada'}
                    </button>

                    {item.entries.length === 0 && !item.wanted && (
                      <button
                        type="button"
                        onClick={() =>
                          setEditingWantedItem({
                            mediaType: item.kind,
                            movieId: item.kind === 'movie' ? item.movie.id : null,
                            seriesId: item.kind === 'series' ? item.serie.id : null,
                            title,
                            wantedType: 'download',
                            fulfilled: false,
                            notes: null,
                            addedAt: new Date().toISOString().slice(0, 10),
                          })
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-500/15 text-rose-300 border border-rose-500/30 hover:bg-rose-500/25 font-medium transition"
                        title="Añadir a la lista de buscados"
                      >
                        <ShoppingBag className="w-3.5 h-3.5" />
                        Buscados
                      </button>
                    )}
                  </div>

                  {item.watch ? (
                    <button
                      type="button"
                      onClick={() => setEditingWatchlistEntry(item.watch!)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-500/15 text-sky-300 border border-sky-500/30 hover:bg-sky-500/25 font-medium transition"
                      title="Editar entrada en el backlog"
                    >
                      <Bookmark className="w-3.5 h-3.5" />
                      Backlog
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        setEditingWatchlistEntry({
                          mediaType: item.kind,
                          movieId: item.kind === 'movie' ? item.movie.id : null,
                          seriesId: item.kind === 'series' ? item.serie.id : null,
                          status: 'to_watch',
                          addedAt: new Date().toISOString().slice(0, 10),
                          priority: 0,
                        })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-zinc-800/80 text-zinc-300 border border-[#2a3142] hover:border-sky-500/40 hover:text-sky-300 font-medium transition"
                      title="Añadir esta producción al backlog"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Backlog
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {filtered.length > displayed.length && (
        <div className="flex justify-center pt-2">
          <button
            type="button"
            onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
            className="px-4 py-2 rounded-lg bg-[#131720] border border-[#232938] text-sm text-zinc-200 hover:border-amber-500/40 hover:text-amber-300 transition"
          >
            Mostrar más ({filtered.length - displayed.length} restantes)
          </button>
        </div>
      )}

      {editingMovieEntry && (
        <MovieEntryEditModal
          entry={editingMovieEntry}
          movies={movies}
          movieEntries={movieEntries}
          seriesEntries={seriesEntries}
          storageMedia={storageMedia}
          onZoomCover={onZoomCover}
          onChange={setEditingMovieEntry}
          onClose={() => setEditingMovieEntry(null)}
          onRequestDelete={(id, label) =>
            setConfirmDelete({ entity: 'movie_entries', id, label })
          }
        />
      )}

      {editingSeriesEntry && (
        <SeriesEntryEditModal
          entry={editingSeriesEntry}
          series={series}
          movieEntries={movieEntries}
          seriesEntries={seriesEntries}
          storageMedia={storageMedia}
          onZoomCover={onZoomCover}
          onChange={setEditingSeriesEntry}
          onClose={() => setEditingSeriesEntry(null)}
          onRequestDelete={(id, label) =>
            setConfirmDelete({ entity: 'series_entries', id, label })
          }
        />
      )}

      {editingWatchlistEntry && (
        <BacklogEntryEditModal
          entry={editingWatchlistEntry}
          movies={movies}
          series={series}
          episodes={episodes}
          onChange={setEditingWatchlistEntry}
          onClose={() => setEditingWatchlistEntry(null)}
          onRequestDelete={(id, label) =>
            setConfirmDelete({ entity: 'watchlist_entries', id, label })
          }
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

      {confirmDelete && (
        <ConfirmDeleteModal
          title={confirmDelete.label}
          onCancel={() => setConfirmDelete(null)}
          onConfirm={async () => {
            await mutateOfflineFirst(confirmDelete.entity, 'delete', {
              recordId: confirmDelete.id,
            });
            setConfirmDelete(null);
            setEditingMovieEntry(null);
            setEditingSeriesEntry(null);
            setEditingWatchlistEntry(null);
          }}
        />
      )}

      {editingCatalogMovie && (
        <MovieEditModal
          movie={editingCatalogMovie}
          allowDelete={allowCatalogDelete}
          enableMetadataLookup={enableMetadataLookup}
          onZoomCover={onZoomCover}
          onChange={setEditingCatalogMovie}
          onClose={() => setEditingCatalogMovie(null)}
        />
      )}

      {editingWantedItem && (
        <WantedItemEditModal
          item={editingWantedItem}
          onChange={setEditingWantedItem}
          onClose={() => setEditingWantedItem(null)}
        />
      )}

      {editingCatalogSeries && (
        <SeriesEditModal
          serie={editingCatalogSeries}
          allowDelete={allowCatalogDelete}
          onZoomCover={onZoomCover}
          onChange={setEditingCatalogSeries}
          onClose={() => setEditingCatalogSeries(null)}
        />
      )}
    </div>
  );
};
