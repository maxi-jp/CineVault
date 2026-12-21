import React, { useMemo, useState } from 'react';
import {
  Bookmark,
  CheckCircle2,
  PlayCircle,
  Search,
  Star,
  Plus,
  Edit3,
  Trash2,
  X,
  Check,
  Film,
  Tv,
  ArrowUp,
  ArrowDown,
} from 'lucide-react';
import {
  WATCHLIST_STATUS_OPTIONS,
  WATCHLIST_STATUS_LABELS,
  type WatchlistStatus,
} from '@movies-db/shared';
import type { MovieRow, SeriesRow, WatchlistEntryRow } from '../db/localDb';
import { mutateOfflineFirst, getCoverSrc } from '../services/syncService';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';
import { CoverImage } from './CoverImage';
import { useLockBodyScroll } from '../hooks/useLockBodyScroll';
import { useModalHistory } from '../hooks/useModalHistory';

interface Props {
  movies: MovieRow[];
  series: SeriesRow[];
  watchlist: WatchlistEntryRow[];
  showDbIds?: boolean;
  onZoomCover?: (url: string, title: string) => void;
  subTabParam?: string;
  onChangeSubTab?: (sub: string) => void;
}

export const BacklogView: React.FC<Props> = ({
  movies,
  series,
  watchlist,
  showDbIds = false,
  onZoomCover,
  subTabParam,
  onChangeSubTab,
}) => {
  const statusTab: 'to_watch' | 'watching' | 'watched' | 'all' =
    subTabParam === 'watching' || subTabParam === 'watched' || subTabParam === 'all'
      ? subTabParam
      : 'to_watch';
  const setStatusTab = (next: 'to_watch' | 'watching' | 'watched' | 'all') => onChangeSubTab?.(next);
  const [typeFilter, setTypeFilter] = useState<'all' | 'movie' | 'series'>('all');
  const [search, setSearch] = useState('');
  const [sortField, setSortField] = useState<'priority' | 'title' | 'addedAt' | 'watchedAt' | 'rating'>('priority');
  const [sortAsc, setSortAsc] = useState(true);
  const [editing, setEditing] = useState<Partial<WatchlistEntryRow> | null>(null);
  const [itemQuery, setItemQuery] = useState('');
  const [confirmDelete, setConfirmDelete] = useState<{ id: number; label: string } | null>(null);

  useLockBodyScroll(Boolean(editing));
  useModalHistory(Boolean(editing), () => {
    setItemQuery('');
    setEditing(null);
  });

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

  const counts = useMemo(() => {
    const c = { to_watch: 0, watching: 0, watched: 0, all: watchlist.length };
    for (const w of watchlist) {
      if (w.status === 'to_watch') c.to_watch++;
      else if (w.status === 'watching') c.watching++;
      else if (w.status === 'watched') c.watched++;
    }
    return c;
  }, [watchlist]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return watchlist
      .filter((w) => {
        if (statusTab !== 'all' && w.status !== statusTab) return false;
        if (typeFilter !== 'all' && w.mediaType !== typeFilter) return false;
        const item = w.mediaType === 'movie' && w.movieId ? movieMap.get(w.movieId) : w.seriesId ? seriesMap.get(w.seriesId) : undefined;
        if (q) {
          const hay = [
            item?.title,
            item?.originalTitle,
            w.sourceNote,
            w.progressNote,
            w.review,
          ]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortField === 'priority') {
          const cmp = a.priority - b.priority || a.id - b.id;
          return sortAsc ? cmp : -cmp;
        }
        if (sortField === 'title') {
          const tA = (a.mediaType === 'movie' && a.movieId ? movieMap.get(a.movieId)?.title : a.seriesId ? seriesMap.get(a.seriesId)?.title : '') ?? '';
          const tB = (b.mediaType === 'movie' && b.movieId ? movieMap.get(b.movieId)?.title : b.seriesId ? seriesMap.get(b.seriesId)?.title : '') ?? '';
          const cmp = tA.localeCompare(tB, 'es');
          return sortAsc ? cmp : -cmp;
        }
        if (sortField === 'addedAt' || sortField === 'watchedAt') {
          const dA = (sortField === 'addedAt' ? a.addedAt : a.watchedAt) ?? '';
          const dB = (sortField === 'addedAt' ? b.addedAt : b.watchedAt) ?? '';
          if (!dA && !dB) return a.id - b.id;
          if (!dA) return 1;
          if (!dB) return -1;
          const cmp = dA.localeCompare(dB);
          return sortAsc ? cmp : -cmp;
        }
        // rating
        const rA = a.rating;
        const rB = b.rating;
        if (rA == null && rB == null) return a.id - b.id;
        if (rA == null) return 1;
        if (rB == null) return -1;
        const cmp = rA - rB;
        return sortAsc ? cmp : -cmp;
      });
  }, [watchlist, statusTab, typeFilter, search, sortField, sortAsc, movieMap, seriesMap]);

  async function markWatched(w: WatchlistEntryRow) {
    const today = new Date().toISOString().slice(0, 10);
    await mutateOfflineFirst('watchlist_entries', 'update', {
      recordId: w.id,
      payload: { status: 'watched', watchedAt: w.watchedAt ?? today },
    });
  }

  async function bumpEpisode(w: WatchlistEntryRow, delta: number) {
    const nextEp = Math.max(0, (w.lastEpisode ?? 0) + delta);
    await mutateOfflineFirst('watchlist_entries', 'update', {
      recordId: w.id,
      payload: { status: 'watching', lastEpisode: nextEp },
    });
  }

  async function markSeasonComplete(w: WatchlistEntryRow) {
    await mutateOfflineFirst('watchlist_entries', 'update', {
      recordId: w.id,
      payload: {
        lastSeason: w.lastSeason ?? 1,
        lastEpisode: null,
      },
    });
  }

  async function saveEntry(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    const payload = {
      mediaType: editing.mediaType ?? 'movie',
      movieId: editing.mediaType === 'movie' ? Number(editing.movieId) : null,
      seriesId: editing.mediaType === 'series' ? Number(editing.seriesId) : null,
      status: editing.status ?? 'to_watch',
      addedAt: editing.id ? (editing.addedAt || null) : (editing.addedAt || new Date().toISOString().slice(0, 10)),
      watchedAt: editing.watchedAt || null,
      watchedDateText: editing.watchedDateText || null,
      rating: editing.rating !== undefined && editing.rating !== null && String(editing.rating) !== ''
        ? Number(editing.rating)
        : null,
      review: editing.review || null,
      lastSeason: editing.lastSeason !== undefined && editing.lastSeason !== null && String(editing.lastSeason) !== ''
        ? Number(editing.lastSeason)
        : null,
      lastEpisode: editing.lastEpisode !== undefined && editing.lastEpisode !== null && String(editing.lastEpisode) !== ''
        ? Number(editing.lastEpisode)
        : null,
      progressNote: editing.progressNote || null,
      sourceNote: editing.sourceNote || null,
      priority: editing.priority ?? 0,
    };
    if (editing.id) {
      await mutateOfflineFirst('watchlist_entries', 'update', { recordId: editing.id, payload });
    } else {
      await mutateOfflineFirst('watchlist_entries', 'create', { payload });
    }
    setEditing(null);
  }

  const statusBadge = (status: WatchlistStatus) => {
    switch (status) {
      case 'to_watch':
        return 'bg-amber-500/15 text-amber-300 border-amber-500/35';
      case 'watching':
        return 'bg-sky-500/15 text-sky-300 border-sky-500/35';
      case 'watched':
        return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35';
      case 'dropped':
        return 'bg-rose-500/15 text-rose-300 border-rose-500/35';
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap rounded-lg bg-[#131720] p-1 border border-[#232938] gap-1">
          {(
            [
              ['to_watch', `Pendientes (${counts.to_watch})`, Bookmark],
              ['watching', `Viendo (${counts.watching})`, PlayCircle],
              ['watched', `Vistas (${counts.watched})`, CheckCircle2],
              ['all', `Todas (${counts.all})`, Film],
            ] as const
          ).map(([key, label, Icon]) => (
            <button
              key={key}
              onClick={() => setStatusTab(key)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium transition ${
                statusTab === key
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Icon className="w-4 h-4" />
              {label}
            </button>
          ))}
        </div>

        <button
          onClick={() =>
            setEditing({
              mediaType: 'movie',
              movieId: movies[0]?.id,
              status: 'to_watch',
              addedAt: new Date().toISOString().slice(0, 10),
              priority: 0,
            })
          }
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-500 text-zinc-950 font-semibold text-sm hover:bg-amber-400 transition"
        >
          <Plus className="w-4 h-4" />
          Añadir al backlog
        </button>
      </div>

      {/* Filters */}
      <div className="bg-[#131720] border border-[#232938] rounded-xl p-3 flex flex-wrap gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar en el backlog (título, plataforma, notas, reseña)..."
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

        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value as 'all' | 'movie' | 'series')}
          className="px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg text-sm text-zinc-200"
        >
          <option value="all">Películas y Series</option>
          <option value="movie">Solo Películas</option>
          <option value="series">Solo Series</option>
        </select>

        <select
          value={sortField}
          onChange={(e) => {
            const next = e.target.value as 'priority' | 'title' | 'addedAt' | 'watchedAt' | 'rating';
            setSortField(next);
            setSortAsc(next === 'priority' || next === 'title');
          }}
          className="px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg text-sm text-zinc-200 focus:outline-none focus:border-amber-500/60"
        >
          <option value="priority">Orden: Lista</option>
          <option value="title">Orden: Nombre</option>
          <option value="addedAt">Orden: Fecha de adición</option>
          <option value="watchedAt">Orden: Fecha de visionado</option>
          <option value="rating">Orden: Nota</option>
        </select>

        <button
          type="button"
          onClick={() => setSortAsc(!sortAsc)}
          title={sortAsc ? 'Orden ascendente (pulsa para descendente)' : 'Orden descendente (pulsa para ascendente)'}
          className="px-2.5 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg text-zinc-300 hover:text-amber-300"
        >
          {sortAsc ? <ArrowUp className="w-4 h-4" /> : <ArrowDown className="w-4 h-4" />}
        </button>
      </div>

      <div className="text-xs text-zinc-400 px-1">Mostrando {filtered.length} entradas</div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {filtered.slice(0, 150).map((w) => {
          const movie = w.mediaType === 'movie' && w.movieId ? movieMap.get(w.movieId) : undefined;
          const serie = w.mediaType === 'series' && w.seriesId ? seriesMap.get(w.seriesId) : undefined;
          const title = movie?.title ?? serie?.title ?? 'Sin título';
          const subtitle = movie
            ? [movie.director, movie.year].filter(Boolean).join(' · ')
            : [serie?.startYear, serie?.platform].filter(Boolean).join(' · ');
          const thumb = movie
            ? getCoverSrc('movie', movie.id, movie.coverUrl)
            : serie
              ? getCoverSrc('series', serie.id, serie.coverUrl)
              : null;

          return (
            <div
              key={w.id}
              className="bg-[#131720] border border-[#232938] hover:border-amber-500/30 rounded-xl p-3.5 flex flex-col justify-between gap-2.5 transition"
            >
              <div className="flex items-start justify-between gap-2.5">
                {thumb && (
                  <button
                    type="button"
                    onClick={() => onZoomCover?.(thumb, title)}
                    className="w-11 h-16 shrink-0 rounded-md overflow-hidden hover:scale-105 transition bg-[#0b0d12]"
                    title="Ver portada a tamaño completo"
                  >
                    <CoverImage
                      kind={w.mediaType === 'movie' ? 'movie' : 'series'}
                      recordId={movie?.id ?? serie?.id ?? 0}
                      url={movie?.coverUrl ?? serie?.coverUrl}
                      alt={title}
                      className="w-full h-full object-cover rounded-md border border-[#232938]"
                    />
                  </button>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    {w.mediaType === 'movie' ? (
                      <Film className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    ) : (
                      <Tv className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                    )}
                    <h3 className="font-semibold text-zinc-100 truncate">{title}</h3>
                    {showDbIds && (
                      <span className="text-[10px] font-mono text-zinc-500 shrink-0">#{w.id}</span>
                    )}
                  </div>
                  {subtitle && <p className="text-xs text-zinc-400 truncate mt-0.5">{subtitle}</p>}
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {w.status !== 'watched' && (
                    <button
                      onClick={() => markWatched(w)}
                      className="p-1.5 text-zinc-400 hover:text-emerald-400 rounded-md hover:bg-zinc-800/60"
                      title="Marcar como vista"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    onClick={() => setEditing(w)}
                    className="p-1.5 text-zinc-400 hover:text-amber-300 rounded-md hover:bg-zinc-800/60"
                    title="Editar"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className={`px-2 py-0.5 rounded border font-medium ${statusBadge(w.status)}`}>
                  {WATCHLIST_STATUS_LABELS[w.status]}
                </span>
                {w.rating != null && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 font-semibold">
                    <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                    {w.rating.toFixed(1)}
                  </span>
                )}
                {w.mediaType === 'series' && (w.lastSeason != null || w.lastEpisode != null) && (
                  <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-sky-500/10 text-sky-300 border border-sky-500/30">
                    {w.lastSeason != null && w.lastEpisode == null
                      ? `T${w.lastSeason} completa`
                      : `${w.lastSeason != null ? `T${w.lastSeason} · ` : ''}Ep. ${w.lastEpisode}`}
                    {w.lastEpisode != null && (
                      <>
                        <button
                          onClick={() => bumpEpisode(w, 1)}
                          className="ml-0.5 px-1 rounded bg-sky-500/20 hover:bg-sky-500/40 text-sky-200 font-bold"
                          title="Siguiente episodio"
                        >
                          +1
                        </button>
                        <button
                          onClick={() => markSeasonComplete(w)}
                          className="px-1 rounded bg-emerald-500/20 hover:bg-emerald-500/40 text-emerald-200 font-semibold"
                          title="Marcar temporada como completa"
                        >
                          T✓
                        </button>
                      </>
                    )}
                  </span>
                )}
                {w.sourceNote && (
                  <span className="px-2 py-0.5 rounded bg-zinc-800/80 text-zinc-300">
                    {w.sourceNote}
                  </span>
                )}
                {w.progressNote && w.progressNote !== w.sourceNote && (
                  <span className="px-2 py-0.5 rounded bg-zinc-800/80 text-zinc-300">
                    {w.progressNote}
                  </span>
                )}
              </div>

              {(w.addedAt || w.watchedAt || w.watchedDateText || w.review) && (
                <div className="text-[11px] text-zinc-400 space-y-1 pt-1 border-t border-[#1e2433]">
                  <div className="flex flex-wrap gap-x-3">
                    {w.addedAt && <span>Añadido: {w.addedAt}</span>}
                    {(w.watchedDateText || w.watchedAt) && (
                      <span>Visto: {w.watchedDateText ?? w.watchedAt}</span>
                    )}
                  </div>
                  {w.review && <p className="text-zinc-300 italic line-clamp-2">“{w.review}”</p>}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Edit/Add Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={saveEntry}
            className="bg-[#131720] border border-[#2b3347] rounded-2xl w-full max-w-lg p-5 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-amber-300">
                {editing.id ? 'Editar entrada de backlog' : 'Añadir al backlog'}
              </h3>
              <button type="button" onClick={() => setEditing(null)} className="text-zinc-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Tipo</label>
                  <select
                    value={editing.mediaType ?? 'movie'}
                    onChange={(e) => {
                      const mt = e.target.value as 'movie' | 'series';
                      setEditing({
                        ...editing,
                        mediaType: mt,
                        movieId: mt === 'movie' ? sortedMovies[0]?.id : null,
                        seriesId: mt === 'series' ? sortedSeries[0]?.id : null,
                      });
                    }}
                    className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
                  >
                    <option value="movie">Película</option>
                    <option value="series">Serie</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Estado</label>
                  <select
                    value={editing.status ?? 'to_watch'}
                    onChange={(e) => setEditing({ ...editing, status: e.target.value as WatchlistStatus })}
                    className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
                  >
                    {WATCHLIST_STATUS_OPTIONS.map((st) => (
                      <option key={st} value={st}>{WATCHLIST_STATUS_LABELS[st]}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">
                  {editing.mediaType === 'series' ? 'Serie' : 'Película'}
                </label>
                <div className="relative mb-1.5">
                  <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={itemQuery}
                    onChange={(e) => setItemQuery(e.target.value)}
                    placeholder={
                      editing.mediaType === 'series'
                        ? 'Filtrar series por título o año...'
                        : 'Filtrar películas por título o año...'
                    }
                    className="w-full pl-8 pr-8 py-1.5 bg-[#0b0d12] border border-[#232938] rounded-lg text-xs focus:outline-none focus:border-amber-500/60"
                  />
                  {itemQuery && (
                    <button
                      type="button"
                      onClick={() => setItemQuery('')}
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 text-zinc-400 hover:text-zinc-100 rounded"
                      title="Limpiar filtro"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                {editing.mediaType === 'series' ? (
                  <select
                    value={editing.seriesId ?? ''}
                    onChange={(e) => setEditing({ ...editing, seriesId: Number(e.target.value) })}
                    className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
                    required
                  >
                    {sortedSeries
                      .filter((s) => {
                        const q = itemQuery.trim().toLowerCase();
                        if (!q || s.id === editing.seriesId) return true;
                        return `${s.title} ${s.originalTitle ?? ''} ${s.startYear ?? ''}`
                          .toLowerCase()
                          .includes(q);
                      })
                      .map((s) => (
                        <option key={s.id} value={s.id}>{s.title}</option>
                      ))}
                  </select>
                ) : (
                  <select
                    value={editing.movieId ?? ''}
                    onChange={(e) => setEditing({ ...editing, movieId: Number(e.target.value) })}
                    className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
                    required
                  >
                    {sortedMovies
                      .filter((m) => {
                        const q = itemQuery.trim().toLowerCase();
                        if (!q || m.id === editing.movieId) return true;
                        return `${m.title} ${m.originalTitle ?? ''} ${m.year ?? ''}`
                          .toLowerCase()
                          .includes(q);
                      })
                      .map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.title} {m.year ? `(${m.year})` : ''}
                        </option>
                      ))}
                  </select>
                )}
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Añadido el</label>
                  <input
                    type="date"
                    value={editing.addedAt ?? ''}
                    onChange={(e) => setEditing({ ...editing, addedAt: e.target.value || null })}
                    className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Visto el</label>
                  <input
                    type="date"
                    value={editing.watchedAt ?? ''}
                    onChange={(e) => setEditing({ ...editing, watchedAt: e.target.value || null })}
                    className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Nota (0 - 10)</label>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    max="10"
                    value={editing.rating ?? ''}
                    onChange={(e) =>
                      setEditing({ ...editing, rating: e.target.value ? Number(e.target.value) : null })
                    }
                    className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
                  />
                </div>
              </div>

              {editing.mediaType === 'series' && (
                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs text-zinc-400 mb-1">Última temporada</label>
                      <input
                        type="number"
                        min="0"
                        value={editing.lastSeason ?? ''}
                        onChange={(e) =>
                          setEditing({ ...editing, lastSeason: e.target.value ? Number(e.target.value) : null })
                        }
                        className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-zinc-400 mb-1">Último episodio</label>
                      <input
                        type="number"
                        min="0"
                        value={editing.lastEpisode ?? ''}
                        onChange={(e) =>
                          setEditing({ ...editing, lastEpisode: e.target.value ? Number(e.target.value) : null })
                        }
                        className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() =>
                        setEditing({
                          ...editing,
                          lastSeason: editing.lastSeason ?? 1,
                          lastEpisode: null,
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-xs hover:bg-emerald-500/25"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Marcar temporada como completa
                    </button>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs text-zinc-400 mb-1">Origen / Nota breve</label>
                <input
                  type="text"
                  value={editing.sourceNote ?? ''}
                  onChange={(e) => setEditing({ ...editing, sourceNote: e.target.value || null })}
                  placeholder="Ej. Cine, Netflix, HD, Blu-ray..."
                  className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">Nota de progreso</label>
                <input
                  type="text"
                  value={editing.progressNote ?? ''}
                  onChange={(e) => setEditing({ ...editing, progressNote: e.target.value || null })}
                  placeholder="Ej. Netflix y disco duro, vista hasta T3..."
                  className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">Comentario / Reseña</label>
                <textarea
                  rows={3}
                  value={editing.review ?? ''}
                  onChange={(e) => setEditing({ ...editing, review: e.target.value || null })}
                  placeholder="Impresiones tras verla..."
                  className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-2">
              <div>
                {editing.id && (
                  <button
                    type="button"
                    onClick={() => {
                      const itemTitle =
                        editing.mediaType === 'series'
                          ? seriesMap.get(editing.seriesId ?? 0)?.title
                          : movieMap.get(editing.movieId ?? 0)?.title;
                      setConfirmDelete({ id: editing.id!, label: itemTitle ?? 'esta entrada' });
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
                  onClick={() => setEditing(null)}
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
            await mutateOfflineFirst('watchlist_entries', 'delete', { recordId: confirmDelete.id });
            setConfirmDelete(null);
            setEditing(null);
          }}
        />
      )}
    </div>
  );
};
