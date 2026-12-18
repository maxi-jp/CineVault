import React, { useMemo, useState } from 'react';
import {
  Film,
  Tv,
  HardDrive,
  Search,
  Plus,
  Edit3,
  Trash2,
  ArrowUp,
  ArrowDown,
  X,
  Check,
  Filter,
  Upload,
  Database,
  CheckCircle2,
  Star,
} from 'lucide-react';
import {
  FORMAT_OPTIONS,
  DIGITAL_FORMAT_OPTIONS,
  DIGITAL_QUALITY_OPTIONS,
  OWNER_OPTIONS,
} from '@movies-db/shared';
import type {
  MovieRow,
  SeriesRow,
  MovieEntryRow,
  SeriesEntryRow,
  StorageMediaRow,
  WatchlistEntryRow,
} from '../db/localDb';
import { mutateOfflineFirst, getCoverSrc, uploadCoverFile } from '../services/syncService';
import { CardCoverBackground } from './CardCoverBackground';
import { CoverImage } from './CoverImage';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';
import { MovieEditModal, SeriesEditModal } from './CatalogEditModals';
import { useLockBodyScroll } from '../hooks/useLockBodyScroll';
import { useModalHistory } from '../hooks/useModalHistory';
import { FormatIcon, formatBadgeClass } from '../utils/formatBadges';

interface Props {
  movies: MovieRow[];
  series: SeriesRow[];
  movieEntries: MovieEntryRow[];
  seriesEntries: SeriesEntryRow[];
  storageMedia: StorageMediaRow[];
  watchlist: WatchlistEntryRow[];
  onSelectStorage: (storageId: number) => void;
  allowCatalogDelete?: boolean;
  showDbIds?: boolean;
  enableMetadataLookup?: boolean;
  onZoomCover?: (url: string, title: string) => void;
  subTabParam?: string;
  onChangeSubTab?: (sub: string) => void;
}

type SubTab = 'movies' | 'series';
type SortField = 'title' | 'director' | 'year' | 'acquiredAt' | 'format' | 'storage';

export const CollectionView: React.FC<Props> = ({
  movies,
  series,
  movieEntries,
  seriesEntries,
  storageMedia,
  watchlist,
  onSelectStorage,
  allowCatalogDelete = false,
  showDbIds = false,
  enableMetadataLookup = false,
  onZoomCover,
  subTabParam,
  onChangeSubTab,
}) => {
  const subTab: SubTab = subTabParam === 'series' ? 'series' : 'movies';
  const setSubTab = (next: SubTab) => onChangeSubTab?.(next);
  const [search, setSearch] = useState('');
  const [formatFilter, setFormatFilter] = useState('');
  const [storageFilter, setStorageFilter] = useState('');
  const [genreFilter, setGenreFilter] = useState('');
  const [ownerFilter, setOwnerFilter] = useState('');
  const [sortField, setSortField] = useState<SortField>('title');
  const [sortAsc, setSortAsc] = useState(true);
  const [showFilters, setShowFilters] = useState(false);

  // Modal state for adding/editing movie entry
  const [editingMovieEntry, setEditingMovieEntry] = useState<Partial<MovieEntryRow> | null>(null);
  const [editingSeriesEntry, setEditingSeriesEntry] = useState<Partial<SeriesEntryRow> | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState<{
    entity: 'movie_entries' | 'series_entries';
    id: number;
    label: string;
  } | null>(null);
  const [editingCatalogMovie, setEditingCatalogMovie] = useState<Partial<MovieRow> | null>(null);
  const [editingCatalogSeries, setEditingCatalogSeries] = useState<Partial<SeriesRow> | null>(null);

  useLockBodyScroll(Boolean(editingMovieEntry || editingSeriesEntry));
  useModalHistory(Boolean(editingMovieEntry), () => setEditingMovieEntry(null));
  useModalHistory(Boolean(editingSeriesEntry), () => setEditingSeriesEntry(null));

  const movieMap = useMemo(() => new Map(movies.map((m) => [m.id, m])), [movies]);
  const seriesMap = useMemo(() => new Map(series.map((s) => [s.id, s])), [series]);
  const sortedMovies = useMemo(
    () => [...movies].sort((a, b) => a.title.localeCompare(b.title, 'es')),
    [movies],
  );
  const sortedSeries = useMemo(
    () => [...series].sort((a, b) => a.title.localeCompare(b.title, 'es')),
    [series],
  );
  const storageMap = useMemo(() => new Map(storageMedia.map((s) => [s.id, s])), [storageMedia]);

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

  const formatOptions = useMemo(() => {
    const extra = ((import.meta.env.VITE_EXTRA_FORMATS as string | undefined) ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const set = new Set<string>([...FORMAT_OPTIONS, ...extra]);
    movieEntries.forEach((e) => { if (e.format) set.add(e.format); });
    seriesEntries.forEach((e) => { if (e.format) set.add(e.format); });
    return [...set];
  }, [movieEntries, seriesEntries]);

  const ownerOptions = useMemo(() => {
    const envOwners = ((import.meta.env.VITE_OWNER_OPTIONS as string | undefined) ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const base = envOwners.length > 0 ? envOwners : [...OWNER_OPTIONS];
    const set = new Set<string>(base);
    movieEntries.forEach((e) => { if (e.owner) set.add(e.owner); });
    return [...set];
  }, [movieEntries]);

  const allGenres = useMemo(() => {
    const set = new Set<string>();
    if (subTab === 'movies') {
      movies.forEach((m) => m.genres?.forEach((g) => set.add(g)));
    } else {
      series.forEach((s) => s.genres?.forEach((g) => set.add(g)));
    }
    return [...set].sort((a, b) => a.localeCompare(b, 'es'));
  }, [movies, series, subTab]);

  const filteredMovies = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = movieEntries
      .map((e) => ({
        entry: e,
        movie: movieMap.get(e.movieId),
        storage: e.storageId ? storageMap.get(e.storageId) : undefined,
      }))
      .filter(({ entry, movie, storage }) => {
        if (!movie) return false;
        if (formatFilter && entry.format !== formatFilter) return false;
        if (storageFilter && String(entry.storageId ?? '') !== storageFilter) return false;
        if (ownerFilter && (entry.owner ?? '') !== ownerFilter) return false;
        if (genreFilter && !(movie.genres ?? []).includes(genreFilter)) return false;
        if (q) {
          const hay = [
            movie.title,
            movie.originalTitle,
            movie.director,
            movie.year ? String(movie.year) : '',
            entry.editionNotes,
            storage?.name,
            entry.digitalQuality,
          ]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });

    list.sort((a, b) => {
      let cmp = 0;
      switch (sortField) {
        case 'title':
          cmp = (a.movie?.title ?? '').localeCompare(b.movie?.title ?? '', 'es');
          break;
        case 'director':
          cmp = (a.movie?.director ?? 'zzz').localeCompare(b.movie?.director ?? 'zzz', 'es');
          break;
        case 'year':
          cmp = (a.movie?.year ?? 0) - (b.movie?.year ?? 0);
          break;
        case 'acquiredAt':
          cmp = (a.entry.acquiredAt ?? '').localeCompare(b.entry.acquiredAt ?? '');
          break;
        case 'format':
          cmp = a.entry.format.localeCompare(b.entry.format, 'es');
          break;
        case 'storage':
          cmp = (a.storage?.name ?? 'zzz').localeCompare(b.storage?.name ?? 'zzz', 'es');
          break;
      }
      return sortAsc ? cmp : -cmp;
    });
    return list;
  }, [movieEntries, movieMap, storageMap, search, formatFilter, storageFilter, genreFilter, ownerFilter, sortField, sortAsc]);

  const filteredSeries = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = seriesEntries
      .map((e) => ({
        entry: e,
        serie: seriesMap.get(e.seriesId),
        storage: e.storageId ? storageMap.get(e.storageId) : undefined,
      }))
      .filter(({ entry, serie, storage }) => {
        if (!serie) return false;
        if (formatFilter && entry.format !== formatFilter) return false;
        if (storageFilter && String(entry.storageId ?? '') !== storageFilter) return false;
        if (genreFilter && !(serie.genres ?? []).includes(genreFilter)) return false;
        if (q) {
          const hay = [
            serie.title,
            serie.originalTitle,
            serie.platform,
            entry.seasonLabel,
            storage?.name,
            entry.digitalQuality,
          ]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });

    list.sort((a, b) => {
      let cmp = 0;
      if (sortField === 'year') {
        cmp = (a.serie?.startYear ?? 0) - (b.serie?.startYear ?? 0);
      } else if (sortField === 'acquiredAt') {
        cmp = (a.entry.acquiredAt ?? '').localeCompare(b.entry.acquiredAt ?? '');
      } else if (sortField === 'storage') {
        cmp = (a.storage?.name ?? 'zzz').localeCompare(b.storage?.name ?? 'zzz', 'es');
      } else {
        cmp = (a.serie?.title ?? '').localeCompare(b.serie?.title ?? '', 'es');
        if (cmp === 0) cmp = a.entry.seasonLabel.localeCompare(b.entry.seasonLabel, 'es', { numeric: true });
      }
      return sortAsc ? cmp : -cmp;
    });
    return list;
  }, [seriesEntries, seriesMap, storageMap, search, formatFilter, storageFilter, genreFilter, sortField, sortAsc]);

  const toggleSort = (field: SortField) => {
    if (sortField === field) setSortAsc(!sortAsc);
    else {
      setSortField(field);
      setSortAsc(field === 'title' || field === 'director' || field === 'storage');
    }
  };

  async function saveMovieEntry(e: React.FormEvent) {
    e.preventDefault();
    if (!editingMovieEntry || !editingMovieEntry.movieId || !editingMovieEntry.format) return;
    const isDigital = editingMovieEntry.format.toLowerCase() === 'digital';
    const payload = {
      movieId: Number(editingMovieEntry.movieId),
      format: editingMovieEntry.format,
      storageId: editingMovieEntry.storageId ? Number(editingMovieEntry.storageId) : null,
      digitalFormat: isDigital ? (editingMovieEntry.digitalFormat || null) : null,
      digitalQuality: isDigital ? (editingMovieEntry.digitalQuality || null) : null,
      editionNotes: editingMovieEntry.editionNotes || null,
      acquiredAt: editingMovieEntry.acquiredAt || null,
      store: editingMovieEntry.store || null,
      price: editingMovieEntry.price !== undefined && editingMovieEntry.price !== null && String(editingMovieEntry.price) !== ''
        ? Number(editingMovieEntry.price)
        : null,
      owner: isDigital ? null : (editingMovieEntry.owner || null),
      imageUrl: editingMovieEntry.imageUrl?.trim() || null,
    };
    if (editingMovieEntry.id) {
      await mutateOfflineFirst('movie_entries', 'update', { recordId: editingMovieEntry.id, payload });
    } else {
      await mutateOfflineFirst('movie_entries', 'create', { payload });
    }
    setEditingMovieEntry(null);
  }

  async function saveSeriesEntry(e: React.FormEvent) {
    e.preventDefault();
    if (!editingSeriesEntry || !editingSeriesEntry.seriesId || !editingSeriesEntry.seasonLabel) return;
    const payload = {
      seriesId: Number(editingSeriesEntry.seriesId),
      seasonLabel: editingSeriesEntry.seasonLabel,
      episodeCount: editingSeriesEntry.episodeCount ? Number(editingSeriesEntry.episodeCount) : null,
      format: editingSeriesEntry.format || 'digital',
      storageId: editingSeriesEntry.storageId ? Number(editingSeriesEntry.storageId) : null,
      digitalFormat: editingSeriesEntry.digitalFormat || null,
      digitalQuality: editingSeriesEntry.digitalQuality || null,
      technicalNotes: editingSeriesEntry.technicalNotes || null,
      acquiredAt: editingSeriesEntry.acquiredAt || null,
      store: editingSeriesEntry.store || null,
      imageUrl: editingSeriesEntry.imageUrl?.trim() || null,
    };
    if (editingSeriesEntry.id) {
      await mutateOfflineFirst('series_entries', 'update', { recordId: editingSeriesEntry.id, payload });
    } else {
      await mutateOfflineFirst('series_entries', 'create', { payload });
    }
    setEditingSeriesEntry(null);
  }

  return (
    <div className="space-y-4">
      {/* Sub-tabs + Add button */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg bg-[#131720] p-1 border border-[#232938]">
          <button
            onClick={() => setSubTab('movies')}
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-md text-sm font-medium transition ${
              subTab === 'movies'
                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Film className="w-4 h-4" />
            Películas ({movieEntries.length})
          </button>
          <button
            onClick={() => setSubTab('series')}
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-md text-sm font-medium transition ${
              subTab === 'series'
                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Tv className="w-4 h-4" />
            Series ({seriesEntries.length})
          </button>
        </div>

        <button
          onClick={() =>
            subTab === 'movies'
              ? setEditingMovieEntry({ format: 'Blu-ray', owner: 'Familia', movieId: movies[0]?.id })
              : setEditingSeriesEntry({ format: 'digital', seasonLabel: '1', seriesId: series[0]?.id })
          }
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-500 text-zinc-950 font-semibold text-sm hover:bg-amber-400 transition"
        >
          <Plus className="w-4 h-4" />
          Añadir copia
        </button>
      </div>

      {/* Search & Filter bar */}
      <div className="bg-[#131720] border border-[#232938] rounded-xl p-3 space-y-3">
        <div className="flex flex-wrap gap-2">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                subTab === 'movies'
                  ? 'Buscar por título, director, año, disco duro, edición...'
                  : 'Buscar serie, temporada, plataforma, disco duro...'
              }
              className="w-full pl-9 pr-9 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg text-sm text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-amber-500/60"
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

          <button
            onClick={() => setShowFilters(!showFilters)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-sm transition ${
              showFilters || formatFilter || storageFilter || genreFilter || ownerFilter
                ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                : 'bg-[#0b0d12] border-[#232938] text-zinc-300 hover:border-zinc-600'
            }`}
          >
            <Filter className="w-4 h-4" />
            Filtros
          </button>

          <select
            value={sortField}
            onChange={(e) => toggleSort(e.target.value as SortField)}
            className="px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg text-sm text-zinc-200 focus:outline-none focus:border-amber-500/60"
          >
            <option value="title">Orden: Título</option>
            {subTab === 'movies' && <option value="director">Orden: Director</option>}
            <option value="year">Orden: Año</option>
            <option value="storage">Orden: Soporte / Disco</option>
            <option value="format">Orden: Formato</option>
            <option value="acquiredAt">Orden: Fecha</option>
          </select>

          <button
            onClick={() => setSortAsc(!sortAsc)}
            title={sortAsc ? 'Orden ascendente (pulsa para descendente)' : 'Orden descendente (pulsa para ascendente)'}
            className="px-2.5 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg text-zinc-300 hover:text-amber-300"
          >
            {sortAsc ? <ArrowUp className="w-4 h-4" /> : <ArrowDown className="w-4 h-4" />}
          </button>
        </div>

        {showFilters && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 pt-2 border-t border-[#232938]">
            <select
              value={formatFilter}
              onChange={(e) => setFormatFilter(e.target.value)}
              className="px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg text-sm text-zinc-200"
            >
              <option value="">Todos los formatos</option>
              {formatOptions.map((f) => (
                <option key={f} value={f}>{f}</option>
              ))}
            </select>

            <select
              value={storageFilter}
              onChange={(e) => setStorageFilter(e.target.value)}
              className="px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg text-sm text-zinc-200"
            >
              <option value="">Todos los soportes / discos</option>
              {storageMedia.map((s) => (
                <option key={s.id} value={String(s.id)}>{s.name}</option>
              ))}
            </select>

            <select
              value={genreFilter}
              onChange={(e) => setGenreFilter(e.target.value)}
              className="px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg text-sm text-zinc-200"
            >
              <option value="">Todos los géneros</option>
              {allGenres.map((g) => (
                <option key={g} value={g}>{g}</option>
              ))}
            </select>

            {subTab === 'movies' && (
              <select
                value={ownerFilter}
                onChange={(e) => setOwnerFilter(e.target.value)}
                className="px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg text-sm text-zinc-200"
              >
                <option value="">Cualquier propietario</option>
                {ownerOptions.map((o) => (
                  <option key={o} value={o}>{o}</option>
                ))}
              </select>
            )}
          </div>
        )}
      </div>

      {/* Results count */}
      <div className="text-xs text-zinc-400 px-1">
        Mostrando {subTab === 'movies' ? filteredMovies.length : filteredSeries.length} resultados
      </div>

      {/* List */}
      {subTab === 'movies' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {filteredMovies.slice(0, 150).map(({ entry, movie, storage }) => {
            const coverKind = entry.imageUrl ? 'movie-entry' : 'movie';
            const coverRecordId = entry.imageUrl ? entry.id : (movie?.id ?? entry.id);
            const coverRawUrl = entry.imageUrl ?? movie?.coverUrl ?? null;
            const thumb = getCoverSrc(coverKind, coverRecordId, coverRawUrl);
            const watchEntry = movie ? movieWatchMap.get(movie.id) : undefined;
            const isWatched = Boolean(movie?.watched || watchEntry?.status === 'watched');
            return (
            <div
              key={entry.id}
              className="relative overflow-hidden bg-[#131720] border border-[#232938] hover:border-amber-500/30 rounded-xl p-3.5 transition"
            >
              <CardCoverBackground kind={coverKind} recordId={coverRecordId} url={coverRawUrl} />
              <div className="relative z-10 flex items-stretch gap-3.5 h-full">
                {thumb && (
                  <button
                    type="button"
                    onClick={() => onZoomCover?.(thumb, movie?.title ?? '')}
                    className="w-16 sm:w-20 shrink-0 flex items-center justify-center rounded-md overflow-hidden hover:scale-105 transition"
                    title="Ver portada a tamaño completo"
                  >
                    <CoverImage
                      kind={coverKind}
                      recordId={coverRecordId}
                      url={coverRawUrl}
                      alt={movie?.title ?? ''}
                      className="h-24 sm:h-28 w-full object-contain rounded-md shadow-md"
                    />
                  </button>
                )}
              <div className="flex-1 min-w-0 flex flex-col justify-between gap-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <h3 className="font-semibold text-zinc-100 truncate">{movie?.title}</h3>
                    {isWatched && (
                      <span
                        className="inline-flex items-center text-emerald-400 shrink-0"
                        title="Vista"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      </span>
                    )}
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
                      <span className="text-[10px] font-mono text-zinc-500 shrink-0">#{entry.id}</span>
                    )}
                  </div>
                  <p className="text-xs text-zinc-400 truncate">
                    {[movie?.director, movie?.year, movie?.durationMin ? `${movie.durationMin} min` : null]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {movie && (
                    <button
                      onClick={() => setEditingCatalogMovie(movie)}
                      className="p-1.5 text-zinc-400 hover:text-sky-300 rounded-md hover:bg-zinc-800/60"
                      title="Editar ficha en Base de datos"
                    >
                      <Database className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    onClick={() => setEditingMovieEntry(entry)}
                    className="p-1.5 text-zinc-400 hover:text-amber-300 rounded-md hover:bg-zinc-800/60"
                    title="Editar copia"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border font-medium ${formatBadgeClass(entry.format)}`}>
                  <FormatIcon format={entry.format} />
                  {entry.format}
                </span>
                {storage && (
                  <button
                    onClick={() => onSelectStorage(storage.id)}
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
                {entry.owner && (
                  <span className="px-2 py-0.5 rounded bg-amber-500/10 text-amber-200/90 border border-amber-500/20">
                    {entry.owner}
                  </span>
                )}
              </div>

              {(entry.editionNotes || entry.acquiredAt || entry.price != null) && (
                <div className="text-[11px] text-zinc-400 flex flex-wrap gap-x-3 gap-y-0.5 pt-1 border-t border-[#1e2433]">
                  {entry.editionNotes && <span className="text-zinc-300">{entry.editionNotes}</span>}
                  {entry.acquiredAt && <span>Fecha: {entry.acquiredAt}</span>}
                  {entry.store && <span>Origen: {entry.store}</span>}
                  {entry.price != null && <span>{entry.price.toFixed(2)} €</span>}
                </div>
              )}
              </div>
              </div>
            </div>
            );
          })}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {filteredSeries.slice(0, 150).map(({ entry, serie, storage }) => {
            const coverKind = entry.imageUrl ? 'series-entry' : 'series';
            const coverRecordId = entry.imageUrl ? entry.id : (serie?.id ?? entry.id);
            const coverRawUrl = entry.imageUrl ?? serie?.coverUrl ?? null;
            const thumb = getCoverSrc(coverKind, coverRecordId, coverRawUrl);
            const watchEntry = serie ? seriesWatchMap.get(serie.id) : undefined;
            const isWatched = Boolean(serie?.watchedStatus === 'yes' || watchEntry?.status === 'watched');
            return (
            <div
              key={entry.id}
              className="relative overflow-hidden bg-[#131720] border border-[#232938] hover:border-amber-500/30 rounded-xl p-3.5 transition"
            >
              <CardCoverBackground kind={coverKind} recordId={coverRecordId} url={coverRawUrl} />
              <div className="relative z-10 flex items-stretch gap-3.5 h-full">
                {thumb && (
                  <button
                    type="button"
                    onClick={() => onZoomCover?.(thumb, serie?.title ?? '')}
                    className="w-16 sm:w-20 shrink-0 flex items-center justify-center rounded-md overflow-hidden hover:scale-105 transition"
                    title="Ver portada a tamaño completo"
                  >
                    <CoverImage
                      kind={coverKind}
                      recordId={coverRecordId}
                      url={coverRawUrl}
                      alt={serie?.title ?? ''}
                      className="h-24 sm:h-28 w-full object-contain rounded-md shadow-md"
                    />
                  </button>
                )}
              <div className="flex-1 min-w-0 flex flex-col justify-between gap-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <h3 className="font-semibold text-zinc-100 truncate">
                      {serie?.title}{' '}
                      <span className="text-amber-400 font-medium text-sm">· T{entry.seasonLabel}</span>
                    </h3>
                    {isWatched && (
                      <span
                        className="inline-flex items-center text-emerald-400 shrink-0"
                        title="Vista"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      </span>
                    )}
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
                      <span className="text-[10px] font-mono text-zinc-500 shrink-0">#{entry.id}</span>
                    )}
                  </div>
                  <p className="text-xs text-zinc-400 truncate">
                    {[
                      entry.episodeCount ? `${entry.episodeCount} ep.` : null,
                      serie?.startYear,
                      serie?.platform,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {serie && (
                    <button
                      onClick={() => setEditingCatalogSeries(serie)}
                      className="p-1.5 text-zinc-400 hover:text-sky-300 rounded-md hover:bg-zinc-800/60"
                      title="Editar serie en Base de datos"
                    >
                      <Database className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    onClick={() => setEditingSeriesEntry(entry)}
                    className="p-1.5 text-zinc-400 hover:text-amber-300 rounded-md hover:bg-zinc-800/60"
                    title="Editar temporada"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border font-medium ${formatBadgeClass(entry.format)}`}>
                  <FormatIcon format={entry.format} />
                  {entry.format}
                </span>
                {storage && (
                  <button
                    onClick={() => onSelectStorage(storage.id)}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#0b0d12] border border-[#2a3142] text-zinc-300 hover:border-amber-500/50 hover:text-amber-300 transition"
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
                {entry.technicalNotes && (
                  <span className="px-2 py-0.5 rounded bg-amber-500/10 text-amber-300 border border-amber-500/20">
                    {entry.technicalNotes}
                  </span>
                )}
              </div>
              </div>
              </div>
            </div>
            );
          })}
        </div>
      )}

      {/* Edit/Add Movie Entry Modal */}
      {editingMovieEntry && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={saveMovieEntry}
            className="bg-[#131720] border border-[#2b3347] rounded-2xl w-full max-w-lg p-5 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-amber-300">
                {editingMovieEntry.id ? 'Editar copia de película' : 'Nueva copia de película'}
              </h3>
              <button type="button" onClick={() => setEditingMovieEntry(null)} className="text-zinc-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-sm">
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Película</label>
                <select
                  value={editingMovieEntry.movieId ?? ''}
                  onChange={(e) => setEditingMovieEntry({ ...editingMovieEntry, movieId: Number(e.target.value) })}
                  className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
                  required
                >
                  {sortedMovies.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.title} {m.year ? `(${m.year})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              {(() => {
                const isDigital = (editingMovieEntry.format ?? 'Blu-ray').toLowerCase() === 'digital';
                const availableStorages = isDigital
                  ? storageMedia.filter((s) => s.kind !== 'physical_shelf')
                  : storageMedia.filter((s) => s.kind !== 'hard_drive');
                return (
                  <>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs text-zinc-400 mb-1">Formato</label>
                        <select
                          value={editingMovieEntry.format ?? 'Blu-ray'}
                          onChange={(e) => {
                            const nextFormat = e.target.value;
                            const nextDigital = nextFormat.toLowerCase() === 'digital';
                            const currentStorage = editingMovieEntry.storageId
                              ? storageMap.get(editingMovieEntry.storageId)
                              : undefined;
                            const incompatibleStorage = nextDigital
                              ? currentStorage?.kind === 'physical_shelf'
                              : currentStorage?.kind === 'hard_drive';
                            setEditingMovieEntry({
                              ...editingMovieEntry,
                              format: nextFormat,
                              storageId: incompatibleStorage ? null : editingMovieEntry.storageId,
                            });
                          }}
                          className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
                        >
                          {formatOptions.map((f) => (
                            <option key={f} value={f}>{f}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs text-zinc-400 mb-1">
                          {isDigital ? 'Soporte / Disco duro' : 'Soporte físico'}
                        </label>
                        <select
                          value={editingMovieEntry.storageId ?? ''}
                          onChange={(e) =>
                            setEditingMovieEntry({
                              ...editingMovieEntry,
                              storageId: e.target.value ? Number(e.target.value) : null,
                            })
                          }
                          className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
                        >
                          <option value="">Sin especificar</option>
                          {availableStorages.map((s) => (
                            <option key={s.id} value={s.id}>{s.name}</option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {isDigital && (
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs text-zinc-400 mb-1">Formato digital</label>
                          <select
                            value={editingMovieEntry.digitalFormat ?? ''}
                            onChange={(e) => setEditingMovieEntry({ ...editingMovieEntry, digitalFormat: e.target.value || null })}
                            className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
                          >
                            <option value="">N/A</option>
                            {DIGITAL_FORMAT_OPTIONS.map((f) => (
                              <option key={f} value={f}>{f}</option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs text-zinc-400 mb-1">Calidad digital</label>
                          <select
                            value={editingMovieEntry.digitalQuality ?? ''}
                            onChange={(e) => setEditingMovieEntry({ ...editingMovieEntry, digitalQuality: e.target.value || null })}
                            className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
                          >
                            <option value="">N/A</option>
                            {DIGITAL_QUALITY_OPTIONS.map((q) => (
                              <option key={q} value={q}>{q}</option>
                            ))}
                          </select>
                        </div>
                      </div>
                    )}

                    <div className={`grid gap-3 ${isDigital ? 'grid-cols-2' : 'grid-cols-3'}`}>
                      {!isDigital && (
                        <div>
                          <label className="block text-xs text-zinc-400 mb-1">Propiedad</label>
                          <select
                            value={editingMovieEntry.owner ?? ''}
                            onChange={(e) => setEditingMovieEntry({ ...editingMovieEntry, owner: e.target.value || null })}
                            className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
                          >
                            <option value="">—</option>
                            {ownerOptions.map((o) => (
                              <option key={o} value={o}>{o}</option>
                            ))}
                          </select>
                        </div>
                      )}
                      <div>
                        <label className="block text-xs text-zinc-400 mb-1">Fecha</label>
                        <input
                          type="date"
                          value={editingMovieEntry.acquiredAt ?? ''}
                          onChange={(e) => setEditingMovieEntry({ ...editingMovieEntry, acquiredAt: e.target.value || null })}
                          className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-zinc-400 mb-1">Precio (€)</label>
                        <input
                          type="number"
                          step="0.01"
                          value={editingMovieEntry.price ?? ''}
                          onChange={(e) =>
                            setEditingMovieEntry({
                              ...editingMovieEntry,
                              price: e.target.value ? Number(e.target.value) : null,
                            })
                          }
                          className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
                        />
                      </div>
                    </div>
                  </>
                );
              })()}

              <div>
                <label className="block text-xs text-zinc-400 mb-1">Edición / Notas</label>
                <input
                  type="text"
                  value={editingMovieEntry.editionNotes ?? ''}
                  onChange={(e) => setEditingMovieEntry({ ...editingMovieEntry, editionNotes: e.target.value || null })}
                  placeholder="Ej. Steelbook UK, cofre, HDR10..."
                  className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">Imagen específica de la copia (URL o galería)</label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={editingMovieEntry.imageUrl ?? ''}
                    onChange={(e) => setEditingMovieEntry({ ...editingMovieEntry, imageUrl: e.target.value || null })}
                    placeholder="https://... o sube desde galería"
                    className="flex-1 px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
                  />
                  <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0b0d12] border border-[#2a3142] text-zinc-200 hover:border-amber-500/50 cursor-pointer shrink-0">
                    <Upload className="w-4 h-4 text-amber-400" />
                    <span className="text-xs">{uploadingImage ? 'Subiendo...' : 'Galería'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      disabled={uploadingImage}
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        setUploadError('');
                        setUploadingImage(true);
                        try {
                          const url = await uploadCoverFile(file);
                          setEditingMovieEntry({ ...editingMovieEntry, imageUrl: url });
                        } catch (err) {
                          setUploadError(err instanceof Error ? err.message : 'Error al subir imagen');
                        } finally {
                          setUploadingImage(false);
                        }
                      }}
                    />
                  </label>
                  {editingMovieEntry.imageUrl && (() => {
                    const previewSrc = editingMovieEntry.id
                      ? (getCoverSrc('movie-entry', editingMovieEntry.id, editingMovieEntry.imageUrl) ?? editingMovieEntry.imageUrl)
                      : editingMovieEntry.imageUrl;
                    const movieTitle = movieMap.get(editingMovieEntry.movieId ?? 0)?.title ?? 'Imagen de copia';
                    return (
                      <button
                        type="button"
                        onClick={() => onZoomCover?.(previewSrc, movieTitle)}
                        className="w-10 h-14 rounded border border-[#232938] hover:border-amber-500/60 hover:scale-105 transition shrink-0 overflow-hidden bg-[#0b0d12]"
                        title="Ver imagen a tamaño completo"
                      >
                        <img
                          src={previewSrc}
                          alt="Preview"
                          className="w-full h-full object-cover"
                        />
                      </button>
                    );
                  })()}
                </div>
                {uploadError && <p className="text-xs text-rose-400 mt-1">{uploadError}</p>}
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-2">
              <div>
                {editingMovieEntry.id && (
                  <button
                    type="button"
                    onClick={() => {
                      const movie = movieMap.get(editingMovieEntry.movieId ?? 0);
                      setConfirmDelete({
                        entity: 'movie_entries',
                        id: editingMovieEntry.id!,
                        label: `${movie?.title ?? 'esta copia'} (${editingMovieEntry.format ?? ''})`,
                      });
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-rose-500/15 text-rose-400 border border-rose-500/30 text-sm hover:bg-rose-500/25"
                  >
                    <Trash2 className="w-4 h-4" />
                    Eliminar
                  </button>
                )}
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setEditingMovieEntry(null)}
                  className="px-4 py-2 rounded-lg bg-zinc-800 text-zinc-300 text-sm hover:bg-zinc-700"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-500 text-zinc-950 font-semibold text-sm hover:bg-amber-400"
                >
                  <Check className="w-4 h-4" />
                  Guardar
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Edit/Add Series Entry Modal */}
      {editingSeriesEntry && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={saveSeriesEntry}
            className="bg-[#131720] border border-[#2b3347] rounded-2xl w-full max-w-lg p-5 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-amber-300">
                {editingSeriesEntry.id ? 'Editar temporada de serie' : 'Nueva temporada en colección'}
              </h3>
              <button type="button" onClick={() => setEditingSeriesEntry(null)} className="text-zinc-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-sm">
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Serie</label>
                <select
                  value={editingSeriesEntry.seriesId ?? ''}
                  onChange={(e) => setEditingSeriesEntry({ ...editingSeriesEntry, seriesId: Number(e.target.value) })}
                  className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
                  required
                >
                  {sortedSeries.map((s) => (
                    <option key={s.id} value={s.id}>{s.title}</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Temporada</label>
                  <input
                    type="text"
                    value={editingSeriesEntry.seasonLabel ?? '1'}
                    onChange={(e) => setEditingSeriesEntry({ ...editingSeriesEntry, seasonLabel: e.target.value })}
                    className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Nº Episodios</label>
                  <input
                    type="number"
                    value={editingSeriesEntry.episodeCount ?? ''}
                    onChange={(e) =>
                      setEditingSeriesEntry({
                        ...editingSeriesEntry,
                        episodeCount: e.target.value ? Number(e.target.value) : null,
                      })
                    }
                    className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Soporte / Disco duro</label>
                  <select
                    value={editingSeriesEntry.storageId ?? ''}
                    onChange={(e) =>
                      setEditingSeriesEntry({
                        ...editingSeriesEntry,
                        storageId: e.target.value ? Number(e.target.value) : null,
                      })
                    }
                    className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
                  >
                    <option value="">Sin especificar</option>
                    {storageMedia.map((s) => (
                      <option key={s.id} value={s.id}>{s.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Calidad digital</label>
                  <select
                    value={editingSeriesEntry.digitalQuality ?? ''}
                    onChange={(e) => setEditingSeriesEntry({ ...editingSeriesEntry, digitalQuality: e.target.value || null })}
                    className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
                  >
                    <option value="">N/A</option>
                    {DIGITAL_QUALITY_OPTIONS.map((q) => (
                      <option key={q} value={q}>{q}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">Notas técnicas</label>
                <input
                  type="text"
                  value={editingSeriesEntry.technicalNotes ?? ''}
                  onChange={(e) => setEditingSeriesEntry({ ...editingSeriesEntry, technicalNotes: e.target.value || null })}
                  placeholder="Ej. 10bits HDR10, Dolby Vision..."
                  className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">Imagen específica de la temporada (URL o galería)</label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={editingSeriesEntry.imageUrl ?? ''}
                    onChange={(e) => setEditingSeriesEntry({ ...editingSeriesEntry, imageUrl: e.target.value || null })}
                    placeholder="https://... o sube desde galería"
                    className="flex-1 px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
                  />
                  <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0b0d12] border border-[#2a3142] text-zinc-200 hover:border-amber-500/50 cursor-pointer shrink-0">
                    <Upload className="w-4 h-4 text-amber-400" />
                    <span className="text-xs">{uploadingImage ? 'Subiendo...' : 'Galería'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      disabled={uploadingImage}
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        setUploadError('');
                        setUploadingImage(true);
                        try {
                          const url = await uploadCoverFile(file);
                          setEditingSeriesEntry({ ...editingSeriesEntry, imageUrl: url });
                        } catch (err) {
                          setUploadError(err instanceof Error ? err.message : 'Error al subir imagen');
                        } finally {
                          setUploadingImage(false);
                        }
                      }}
                    />
                  </label>
                  {editingSeriesEntry.imageUrl && (() => {
                    const previewSrc = editingSeriesEntry.id
                      ? (getCoverSrc('series-entry', editingSeriesEntry.id, editingSeriesEntry.imageUrl) ?? editingSeriesEntry.imageUrl)
                      : editingSeriesEntry.imageUrl;
                    const serieTitle = seriesMap.get(editingSeriesEntry.seriesId ?? 0)?.title ?? 'Imagen de temporada';
                    return (
                      <button
                        type="button"
                        onClick={() => onZoomCover?.(previewSrc, serieTitle)}
                        className="w-10 h-14 rounded border border-[#232938] hover:border-amber-500/60 hover:scale-105 transition shrink-0 overflow-hidden bg-[#0b0d12]"
                        title="Ver imagen a tamaño completo"
                      >
                        <img
                          src={previewSrc}
                          alt="Preview"
                          className="w-full h-full object-cover"
                        />
                      </button>
                    );
                  })()}
                </div>
                {uploadError && <p className="text-xs text-rose-400 mt-1">{uploadError}</p>}
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-2">
              <div>
                {editingSeriesEntry.id && (
                  <button
                    type="button"
                    onClick={() => {
                      const serie = seriesMap.get(editingSeriesEntry.seriesId ?? 0);
                      setConfirmDelete({
                        entity: 'series_entries',
                        id: editingSeriesEntry.id!,
                        label: `${serie?.title ?? 'esta serie'} · T${editingSeriesEntry.seasonLabel ?? ''}`,
                      });
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-rose-500/15 text-rose-400 border border-rose-500/30 text-sm hover:bg-rose-500/25"
                  >
                    <Trash2 className="w-4 h-4" />
                    Eliminar
                  </button>
                )}
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setEditingSeriesEntry(null)}
                  className="px-4 py-2 rounded-lg bg-zinc-800 text-zinc-300 text-sm hover:bg-zinc-700"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-500 text-zinc-950 font-semibold text-sm hover:bg-amber-400"
                >
                  <Check className="w-4 h-4" />
                  Guardar
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {confirmDelete && (
        <ConfirmDeleteModal
          title={confirmDelete.label}
          onCancel={() => setConfirmDelete(null)}
          onConfirm={async () => {
            await mutateOfflineFirst(confirmDelete.entity, 'delete', { recordId: confirmDelete.id });
            setConfirmDelete(null);
            setEditingMovieEntry(null);
            setEditingSeriesEntry(null);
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
