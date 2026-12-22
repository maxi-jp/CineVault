import React, { useMemo, useState } from 'react';
import {
  Bookmark,
  CheckCircle2,
  PlayCircle,
  Search,
  Star,
  Plus,
  Edit3,
  X,
  Film,
  Tv,
  ArrowUp,
  ArrowDown,
} from 'lucide-react';
import {
  WATCHLIST_STATUS_LABELS,
  type WatchlistStatus,
} from '@movies-db/shared';
import type { EpisodeRow, MovieRow, SeriesRow, WatchlistEntryRow } from '../db/localDb';
import { mutateOfflineFirst, getCoverSrc } from '../services/syncService';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';
import { BacklogEntryEditModal } from './BacklogEntryEditModal';
import { CoverImage } from './CoverImage';
import { compareSortTitle } from '../utils/sortTitle';

interface Props {
  movies: MovieRow[];
  series: SeriesRow[];
  episodes?: EpisodeRow[];
  watchlist: WatchlistEntryRow[];
  showDbIds?: boolean;
  onZoomCover?: (url: string, title: string) => void;
  subTabParam?: string;
  onChangeSubTab?: (sub: string) => void;
}

export const BacklogView: React.FC<Props> = ({
  movies,
  series,
  episodes = [],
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
  const [typeFilter, setTypeFilter] = useState<'all' | 'movie' | 'series' | 'episode'>('all');
  const [search, setSearch] = useState('');
  const [sortField, setSortField] = useState<'priority' | 'title' | 'addedAt' | 'watchedAt' | 'rating'>('priority');
  const [sortAsc, setSortAsc] = useState(true);
  const [editing, setEditing] = useState<Partial<WatchlistEntryRow> | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<{ id: number; label: string } | null>(null);

  const movieMap = useMemo(() => new Map(movies.map((m) => [m.id, m])), [movies]);
  const seriesMap = useMemo(() => new Map(series.map((s) => [s.id, s])), [series]);
  const episodeMap = useMemo(() => new Map(episodes.map((ep) => [ep.id, ep])), [episodes]);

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
        const ep = w.mediaType === 'episode' && w.episodeId ? episodeMap.get(w.episodeId) : undefined;
        const item =
          w.mediaType === 'movie' && w.movieId
            ? movieMap.get(w.movieId)
            : w.mediaType === 'series' && w.seriesId
              ? seriesMap.get(w.seriesId)
              : ep;
        const parentSeries = ep ? seriesMap.get(ep.seriesId) : undefined;
        if (q) {
          const hay = [
            item?.title,
            item?.originalTitle,
            parentSeries?.title,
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
          const itemA =
            a.mediaType === 'movie' && a.movieId
              ? movieMap.get(a.movieId)
              : a.mediaType === 'series' && a.seriesId
                ? seriesMap.get(a.seriesId)
                : a.episodeId
                  ? episodeMap.get(a.episodeId)
                  : undefined;
          const itemB =
            b.mediaType === 'movie' && b.movieId
              ? movieMap.get(b.movieId)
              : b.mediaType === 'series' && b.seriesId
                ? seriesMap.get(b.seriesId)
                : b.episodeId
                  ? episodeMap.get(b.episodeId)
                  : undefined;
          const cmp = compareSortTitle(itemA, itemB);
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
  }, [watchlist, statusTab, typeFilter, search, sortField, sortAsc, movieMap, seriesMap, episodeMap]);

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
          onChange={(e) => setTypeFilter(e.target.value as 'all' | 'movie' | 'series' | 'episode')}
          className="px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg text-sm text-zinc-200"
        >
          <option value="all">Películas, Series y Episodios</option>
          <option value="movie">Solo Películas</option>
          <option value="series">Solo Series</option>
          {episodes.length > 0 && <option value="episode">Solo Episodios</option>}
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
          const ep = w.mediaType === 'episode' && w.episodeId ? episodeMap.get(w.episodeId) : undefined;
          const serie =
            w.mediaType === 'series' && w.seriesId
              ? seriesMap.get(w.seriesId)
              : ep
                ? seriesMap.get(ep.seriesId)
                : undefined;
          const title = movie?.title ?? ep?.title ?? serie?.title ?? 'Sin título';
          const epTag = ep
            ? [
                ep.seasonNumber != null ? `T${ep.seasonNumber}` : '',
                ep.episodeNumber != null ? `E${String(ep.episodeNumber).padStart(2, '0')}` : '',
              ]
                .filter(Boolean)
                .join('')
            : '';
          const subtitle = movie
            ? [movie.director, movie.year].filter(Boolean).join(' · ')
            : ep
              ? [serie?.title, epTag, ep.year, ep.director].filter(Boolean).join(' · ')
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
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0 flex-1">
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
                  {subtitle && <p className="text-xs text-zinc-400 truncate">{subtitle}</p>}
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
        <BacklogEntryEditModal
          entry={editing}
          movies={movies}
          series={series}
          episodes={episodes}
          onChange={setEditing}
          onClose={() => setEditing(null)}
          onRequestDelete={(id, label) => setConfirmDelete({ id, label })}
        />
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
