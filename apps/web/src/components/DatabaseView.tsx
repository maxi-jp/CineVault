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
} from 'lucide-react';
import { STORAGE_KIND_OPTIONS, type StorageKind } from '@movies-db/shared';
import type {
  MovieRow,
  SeriesRow,
  MovieEntryRow,
  SeriesEntryRow,
  StorageMediaRow,
} from '../db/localDb';
import { mutateOfflineFirst, getCoverSrc } from '../services/syncService';
import { CardCoverBackground } from './CardCoverBackground';

interface Props {
  movies: MovieRow[];
  series: SeriesRow[];
  movieEntries: MovieEntryRow[];
  seriesEntries: SeriesEntryRow[];
  storageMedia: StorageMediaRow[];
  selectedStorageId: number | null;
  onSelectStorage: (id: number | null) => void;
}

type DbTab = 'movies' | 'series' | 'storage';

export const DatabaseView: React.FC<Props> = ({
  movies,
  series,
  movieEntries,
  seriesEntries,
  storageMedia,
  selectedStorageId,
  onSelectStorage,
}) => {
  const [tab, setTab] = useState<DbTab>(selectedStorageId ? 'storage' : 'movies');
  const [search, setSearch] = useState('');
  const [onlyNeedsEnrichment, setOnlyNeedsEnrichment] = useState(false);

  const [editingMovie, setEditingMovie] = useState<Partial<MovieRow> | null>(null);
  const [editingSeries, setEditingSeries] = useState<Partial<SeriesRow> | null>(null);
  const [editingStorage, setEditingStorage] = useState<Partial<StorageMediaRow> | null>(null);

  React.useEffect(() => {
    if (selectedStorageId !== null) setTab('storage');
  }, [selectedStorageId]);

  const movieMap = useMemo(() => new Map(movies.map((m) => [m.id, m])), [movies]);
  const seriesMap = useMemo(() => new Map(series.map((s) => [s.id, s])), [series]);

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
      .sort((a, b) => a.title.localeCompare(b.title, 'es'));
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
      .sort((a, b) => a.title.localeCompare(b.title, 'es'));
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
      .sort((a, b) => (a.movie?.title ?? '').localeCompare(b.movie?.title ?? '', 'es'));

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
      .sort((a, b) => (a.serie?.title ?? '').localeCompare(b.serie?.title ?? '', 'es'));

    return { movies: mList, series: sList };
  }, [selectedStorageId, movieEntries, seriesEntries, movieMap, seriesMap, search]);

  async function saveMovie(e: React.FormEvent) {
    e.preventDefault();
    if (!editingMovie?.title?.trim()) return;
    const payload = {
      title: editingMovie.title.trim(),
      originalTitle: editingMovie.originalTitle || null,
      director: editingMovie.director || null,
      year: editingMovie.year ? Number(editingMovie.year) : null,
      durationMin: editingMovie.durationMin ? Number(editingMovie.durationMin) : null,
      country: editingMovie.country || null,
      genres: typeof editingMovie.genres === 'string'
        ? (editingMovie.genres as string).split(',').map((g) => g.trim()).filter(Boolean)
        : editingMovie.genres ?? [],
      watched: Boolean(editingMovie.watched),
      coverUrl: editingMovie.coverUrl?.trim() || null,
      needsEnrichment: false,
      notes: editingMovie.notes || null,
    };
    if (editingMovie.id) {
      await mutateOfflineFirst('movies', 'update', { recordId: editingMovie.id, payload });
    } else {
      await mutateOfflineFirst('movies', 'create', { payload });
    }
    setEditingMovie(null);
  }

  async function saveSeries(e: React.FormEvent) {
    e.preventDefault();
    if (!editingSeries?.title?.trim()) return;
    const payload = {
      title: editingSeries.title.trim(),
      originalTitle: editingSeries.originalTitle || null,
      startYear: editingSeries.startYear ? Number(editingSeries.startYear) : null,
      totalSeasons: editingSeries.totalSeasons ? Number(editingSeries.totalSeasons) : null,
      platform: editingSeries.platform || null,
      country: editingSeries.country || null,
      genres: typeof editingSeries.genres === 'string'
        ? (editingSeries.genres as string).split(',').map((g) => g.trim()).filter(Boolean)
        : editingSeries.genres ?? [],
      watchedStatus: editingSeries.watchedStatus ?? 'no',
      coverUrl: editingSeries.coverUrl?.trim() || null,
      needsEnrichment: false,
      notes: editingSeries.notes || null,
    };
    if (editingSeries.id) {
      await mutateOfflineFirst('series', 'update', { recordId: editingSeries.id, payload });
    } else {
      await mutateOfflineFirst('series', 'create', { payload });
    }
    setEditingSeries(null);
  }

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
            onClick={() => { setTab('movies'); onSelectStorage(null); }}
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
            onClick={() => { setTab('series'); onSelectStorage(null); }}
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

        <button
          onClick={() => {
            if (tab === 'movies') setEditingMovie({ watched: false, genres: [] });
            else if (tab === 'series') setEditingSeries({ watchedStatus: 'no', genres: [] });
            else setEditingStorage({ kind: 'hard_drive' });
          }}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-500 text-zinc-950 font-semibold text-sm hover:bg-amber-400"
        >
          <Plus className="w-4 h-4" />
          {tab === 'movies' ? 'Nueva película' : tab === 'series' ? 'Nueva serie' : 'Nuevo soporte'}
        </button>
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
            className="w-full pl-9 pr-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg text-sm"
          />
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
            return (
            <div
              key={m.id}
              className="relative overflow-hidden bg-[#131720] border border-[#232938] hover:border-amber-500/30 rounded-xl p-3.5 transition"
            >
              <CardCoverBackground src={thumb} />
              <div className="relative z-10 flex items-stretch justify-between gap-3.5">
                {thumb && (
                  <div className="w-16 sm:w-20 shrink-0 flex items-center justify-center">
                    <img
                      src={thumb}
                      alt={m.title}
                      loading="lazy"
                      className="h-24 sm:h-28 w-full object-contain rounded-md shadow-md"
                    />
                  </div>
                )}
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center gap-2">
                  <h3 className="font-semibold text-sm text-zinc-100 truncate">{m.title}</h3>
                  {m.needsEnrichment && (
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 text-[10px] border border-amber-500/30 shrink-0">
                      <AlertCircle className="w-3 h-3" />
                      Completar
                    </span>
                  )}
                </div>
                <p className="text-xs text-zinc-400 truncate">
                  {[m.originalTitle && m.originalTitle !== m.title ? m.originalTitle : null, m.director, m.year, m.durationMin ? `${m.durationMin} min` : null, m.country]
                    .filter(Boolean)
                    .join(' · ')}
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
              </div>
              <button
                onClick={() => setEditingMovie(m)}
                className="p-1.5 text-zinc-400 hover:text-amber-300 rounded-md hover:bg-zinc-800/60 shrink-0"
              >
                <Edit3 className="w-3.5 h-3.5" />
              </button>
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
            return (
            <div
              key={s.id}
              className="relative overflow-hidden bg-[#131720] border border-[#232938] hover:border-amber-500/30 rounded-xl p-3.5 transition"
            >
              <CardCoverBackground src={thumb} />
              <div className="relative z-10 flex items-stretch justify-between gap-3.5">
                {thumb && (
                  <div className="w-16 sm:w-20 shrink-0 flex items-center justify-center">
                    <img
                      src={thumb}
                      alt={s.title}
                      loading="lazy"
                      className="h-24 sm:h-28 w-full object-contain rounded-md shadow-md"
                    />
                  </div>
                )}
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center gap-2">
                  <h3 className="font-semibold text-sm text-zinc-100 truncate">{s.title}</h3>
                  {s.needsEnrichment && (
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 text-[10px] border border-amber-500/30 shrink-0">
                      <AlertCircle className="w-3 h-3" />
                      Completar
                    </span>
                  )}
                </div>
                <p className="text-xs text-zinc-400 truncate">
                  {[s.startYear, s.totalSeasons ? `${s.totalSeasons} temp.` : null, s.platform, s.country]
                    .filter(Boolean)
                    .join(' · ')}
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
              </div>
              <button
                onClick={() => setEditingSeries(s)}
                className="p-1.5 text-zinc-400 hover:text-amber-300 rounded-md hover:bg-zinc-800/60 shrink-0"
              >
                <Edit3 className="w-3.5 h-3.5" />
              </button>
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
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={saveMovie} className="bg-[#131720] border border-[#2b3347] rounded-2xl w-full max-w-lg p-5 space-y-3 text-sm">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-amber-300">{editingMovie.id ? 'Editar película' : 'Nueva película'}</h3>
              <button type="button" onClick={() => setEditingMovie(null)}><X className="w-5 h-5 text-zinc-400" /></button>
            </div>
            <input
              type="text"
              placeholder="Título"
              value={editingMovie.title ?? ''}
              onChange={(e) => setEditingMovie({ ...editingMovie, title: e.target.value })}
              className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
              required
            />
            <input
              type="text"
              placeholder="Título original (VO)"
              value={editingMovie.originalTitle ?? ''}
              onChange={(e) => setEditingMovie({ ...editingMovie, originalTitle: e.target.value })}
              className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
            />
            <div className="grid grid-cols-3 gap-2">
              <input
                type="text"
                placeholder="Director"
                value={editingMovie.director ?? ''}
                onChange={(e) => setEditingMovie({ ...editingMovie, director: e.target.value })}
                className="col-span-2 px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
              />
              <input
                type="number"
                placeholder="Año"
                value={editingMovie.year ?? ''}
                onChange={(e) => setEditingMovie({ ...editingMovie, year: e.target.value ? Number(e.target.value) : null })}
                className="px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                placeholder="Duración (min)"
                value={editingMovie.durationMin ?? ''}
                onChange={(e) => setEditingMovie({ ...editingMovie, durationMin: e.target.value ? Number(e.target.value) : null })}
                className="px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
              />
              <input
                type="text"
                placeholder="País"
                value={editingMovie.country ?? ''}
                onChange={(e) => setEditingMovie({ ...editingMovie, country: e.target.value })}
                className="px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
              />
            </div>
            <input
              type="text"
              placeholder="Géneros (separados por comas)"
              value={Array.isArray(editingMovie.genres) ? editingMovie.genres.join(', ') : (editingMovie.genres ?? '')}
              onChange={(e) => setEditingMovie({ ...editingMovie, genres: e.target.value as unknown as string[] })}
              className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
            />
            <div className="flex items-center gap-3">
              <input
                type="url"
                placeholder="URL de portada (se cachea en WebP local)"
                value={editingMovie.coverUrl ?? ''}
                onChange={(e) => setEditingMovie({ ...editingMovie, coverUrl: e.target.value || null })}
                className="flex-1 px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
              />
              {editingMovie.coverUrl && (
                <img
                  src={editingMovie.id ? (getCoverSrc('movie', editingMovie.id, editingMovie.coverUrl) ?? editingMovie.coverUrl) : editingMovie.coverUrl}
                  alt="Preview"
                  className="w-10 h-14 object-cover rounded border border-[#232938] shrink-0 bg-[#0b0d12]"
                />
              )}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditingMovie(null)} className="px-4 py-2 rounded-lg bg-zinc-800 text-zinc-300">Cancelar</button>
              <button type="submit" className="inline-flex items-center gap-1 px-4 py-2 rounded-lg bg-amber-500 text-zinc-950 font-semibold"><Check className="w-4 h-4" />Guardar</button>
            </div>
          </form>
        </div>
      )}

      {/* Series Modal */}
      {editingSeries && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={saveSeries} className="bg-[#131720] border border-[#2b3347] rounded-2xl w-full max-w-lg p-5 space-y-3 text-sm">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-amber-300">{editingSeries.id ? 'Editar serie' : 'Nueva serie'}</h3>
              <button type="button" onClick={() => setEditingSeries(null)}><X className="w-5 h-5 text-zinc-400" /></button>
            </div>
            <input
              type="text"
              placeholder="Título"
              value={editingSeries.title ?? ''}
              onChange={(e) => setEditingSeries({ ...editingSeries, title: e.target.value })}
              className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
              required
            />
            <div className="grid grid-cols-3 gap-2">
              <input
                type="number"
                placeholder="Año inicio"
                value={editingSeries.startYear ?? ''}
                onChange={(e) => setEditingSeries({ ...editingSeries, startYear: e.target.value ? Number(e.target.value) : null })}
                className="px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
              />
              <input
                type="number"
                placeholder="Temporadas"
                value={editingSeries.totalSeasons ?? ''}
                onChange={(e) => setEditingSeries({ ...editingSeries, totalSeasons: e.target.value ? Number(e.target.value) : null })}
                className="px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
              />
              <input
                type="text"
                placeholder="Plataforma"
                value={editingSeries.platform ?? ''}
                onChange={(e) => setEditingSeries({ ...editingSeries, platform: e.target.value })}
                className="px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
              />
            </div>
            <input
              type="text"
              placeholder="Géneros (separados por comas)"
              value={Array.isArray(editingSeries.genres) ? editingSeries.genres.join(', ') : (editingSeries.genres ?? '')}
              onChange={(e) => setEditingSeries({ ...editingSeries, genres: e.target.value as unknown as string[] })}
              className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
            />
            <div className="flex items-center gap-3">
              <input
                type="url"
                placeholder="URL de portada (se cachea en WebP local)"
                value={editingSeries.coverUrl ?? ''}
                onChange={(e) => setEditingSeries({ ...editingSeries, coverUrl: e.target.value || null })}
                className="flex-1 px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
              />
              {editingSeries.coverUrl && (
                <img
                  src={editingSeries.id ? (getCoverSrc('series', editingSeries.id, editingSeries.coverUrl) ?? editingSeries.coverUrl) : editingSeries.coverUrl}
                  alt="Preview"
                  className="w-10 h-14 object-cover rounded border border-[#232938] shrink-0 bg-[#0b0d12]"
                />
              )}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditingSeries(null)} className="px-4 py-2 rounded-lg bg-zinc-800 text-zinc-300">Cancelar</button>
              <button type="submit" className="inline-flex items-center gap-1 px-4 py-2 rounded-lg bg-amber-500 text-zinc-950 font-semibold"><Check className="w-4 h-4" />Guardar</button>
            </div>
          </form>
        </div>
      )}

      {/* Storage Modal */}
      {editingStorage && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={saveStorage} className="bg-[#131720] border border-[#2b3347] rounded-2xl w-full max-w-md p-5 space-y-3 text-sm">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-amber-300">{editingStorage.id ? 'Editar soporte' : 'Nuevo soporte / disco'}</h3>
              <button type="button" onClick={() => setEditingStorage(null)}><X className="w-5 h-5 text-zinc-400" /></button>
            </div>
            <input
              type="text"
              placeholder="Nombre (ej. DD 5TB gris)"
              value={editingStorage.name ?? ''}
              onChange={(e) => setEditingStorage({ ...editingStorage, name: e.target.value })}
              className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
              required
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={editingStorage.kind ?? 'hard_drive'}
                onChange={(e) => setEditingStorage({ ...editingStorage, kind: e.target.value as StorageKind })}
                className="px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
              >
                {STORAGE_KIND_OPTIONS.map((k) => (
                  <option key={k} value={k}>
                    {k === 'hard_drive' ? 'Disco duro' : k === 'physical_shelf' ? 'Estantería / Físico' : 'Otro'}
                  </option>
                ))}
              </select>
              <input
                type="text"
                placeholder="Capacidad (ej. 5TB)"
                value={editingStorage.capacityLabel ?? ''}
                onChange={(e) => setEditingStorage({ ...editingStorage, capacityLabel: e.target.value })}
                className="px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditingStorage(null)} className="px-4 py-2 rounded-lg bg-zinc-800 text-zinc-300">Cancelar</button>
              <button type="submit" className="inline-flex items-center gap-1 px-4 py-2 rounded-lg bg-amber-500 text-zinc-950 font-semibold"><Check className="w-4 h-4" />Guardar</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
