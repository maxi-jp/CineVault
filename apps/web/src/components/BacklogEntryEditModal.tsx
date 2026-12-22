import React, { useMemo, useState } from 'react';
import { Check, Search, Trash2, X } from 'lucide-react';
import {
  WATCHLIST_STATUS_LABELS,
  WATCHLIST_STATUS_OPTIONS,
  type WatchlistStatus,
} from '@movies-db/shared';
import type { EpisodeRow, MovieRow, SeriesRow, WatchlistEntryRow } from '../db/localDb';
import { mutateOfflineFirst } from '../services/syncService';
import { useLockBodyScroll } from '../hooks/useLockBodyScroll';
import { useModalHistory } from '../hooks/useModalHistory';
import { compareSortTitle } from '../utils/sortTitle';

interface Props {
  entry: Partial<WatchlistEntryRow>;
  movies: MovieRow[];
  series: SeriesRow[];
  episodes?: EpisodeRow[];
  onChange: (next: Partial<WatchlistEntryRow>) => void;
  onClose: () => void;
  onRequestDelete?: (id: number, label: string) => void;
}

export const BacklogEntryEditModal: React.FC<Props> = ({
  entry,
  movies,
  series,
  episodes = [],
  onChange,
  onClose,
  onRequestDelete,
}) => {
  const [itemQuery, setItemQuery] = useState('');
  useLockBodyScroll(true);
  useModalHistory(true, onClose);

  const movieMap = useMemo(() => new Map(movies.map((m) => [m.id, m])), [movies]);
  const seriesMap = useMemo(() => new Map(series.map((s) => [s.id, s])), [series]);
  const episodeMap = useMemo(() => new Map(episodes.map((ep) => [ep.id, ep])), [episodes]);
  const sortedMovies = useMemo(
    () => [...movies].sort(compareSortTitle),
    [movies],
  );
  const sortedSeries = useMemo(
    () => [...series].sort(compareSortTitle),
    [series],
  );
  const sortedEpisodes = useMemo(
    () =>
      [...episodes].sort((a, b) => {
        const sA = seriesMap.get(a.seriesId);
        const sB = seriesMap.get(b.seriesId);
        const cmp = compareSortTitle(sA, sB);
        if (cmp !== 0) return cmp;
        return (
          (a.seasonNumber ?? 999) - (b.seasonNumber ?? 999) ||
          (a.episodeNumber ?? 999) - (b.episodeNumber ?? 999) ||
          compareSortTitle(a, b)
        );
      }),
    [episodes, seriesMap],
  );
  const filteredMovies = useMemo(() => {
    const q = itemQuery.trim().toLowerCase();
    if (!q) return sortedMovies;
    const matches = sortedMovies.filter((m) =>
      `${m.title} ${m.originalTitle ?? ''} ${m.year ?? ''}`.toLowerCase().includes(q),
    );
    if (entry.movieId && !matches.some((m) => m.id === entry.movieId)) {
      const selected = movieMap.get(entry.movieId);
      if (selected) return [selected, ...matches];
    }
    return matches;
  }, [sortedMovies, itemQuery, entry.movieId, movieMap]);
  const filteredSeries = useMemo(() => {
    const q = itemQuery.trim().toLowerCase();
    if (!q) return sortedSeries;
    const matches = sortedSeries.filter((s) =>
      `${s.title} ${s.originalTitle ?? ''} ${s.startYear ?? ''}`.toLowerCase().includes(q),
    );
    if (entry.seriesId && !matches.some((s) => s.id === entry.seriesId)) {
      const selected = seriesMap.get(entry.seriesId);
      if (selected) return [selected, ...matches];
    }
    return matches;
  }, [sortedSeries, itemQuery, entry.seriesId, seriesMap]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    const payload = {
      mediaType: entry.mediaType ?? 'movie',
      movieId: entry.mediaType === 'movie' ? Number(entry.movieId) : null,
      seriesId: entry.mediaType === 'series' ? Number(entry.seriesId) : null,
      episodeId: entry.mediaType === 'episode' ? Number(entry.episodeId) : null,
      status: entry.status ?? 'to_watch',
      addedAt: entry.id ? (entry.addedAt || null) : (entry.addedAt || new Date().toISOString().slice(0, 10)),
      watchedAt: entry.watchedAt || null,
      watchedDateText: entry.watchedDateText || null,
      rating:
        entry.rating !== undefined && entry.rating !== null && String(entry.rating) !== ''
          ? Number(entry.rating)
          : null,
      review: entry.review || null,
      lastSeason:
        entry.lastSeason !== undefined &&
        entry.lastSeason !== null &&
        String(entry.lastSeason) !== ''
          ? Number(entry.lastSeason)
          : null,
      lastEpisode:
        entry.lastEpisode !== undefined &&
        entry.lastEpisode !== null &&
        String(entry.lastEpisode) !== ''
          ? Number(entry.lastEpisode)
          : null,
      progressNote: entry.progressNote || null,
      sourceNote: entry.sourceNote || null,
      priority: entry.priority ?? 0,
    };
    if (entry.id) {
      await mutateOfflineFirst('watchlist_entries', 'update', { recordId: entry.id, payload });
    } else {
      await mutateOfflineFirst('watchlist_entries', 'create', { payload });
    }
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <form
        onSubmit={handleSave}
        className="bg-[#131720] border border-[#2b3347] rounded-2xl w-full max-w-lg p-5 space-y-4 max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-semibold text-amber-300">
            {entry.id ? 'Editar entrada de backlog' : 'Añadir al backlog'}
          </h3>
          <button type="button" onClick={onClose} className="text-zinc-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-3 text-sm">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-zinc-400 mb-1">Tipo</label>
              <select
                value={entry.mediaType ?? 'movie'}
                onChange={(e) => {
                  const mt = e.target.value as 'movie' | 'series' | 'episode';
                  setItemQuery('');
                  onChange({
                    ...entry,
                    mediaType: mt,
                    movieId: mt === 'movie' ? sortedMovies[0]?.id : null,
                    seriesId: mt === 'series' ? sortedSeries[0]?.id : null,
                    episodeId: mt === 'episode' ? sortedEpisodes[0]?.id : null,
                  });
                }}
                className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
              >
                <option value="movie">Película</option>
                <option value="series">Serie</option>
                {episodes.length > 0 && <option value="episode">Episodio</option>}
              </select>
            </div>
            <div>
              <label className="block text-xs text-zinc-400 mb-1">Estado</label>
              <select
                value={entry.status ?? 'to_watch'}
                onChange={(e) => onChange({ ...entry, status: e.target.value as WatchlistStatus })}
                className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
              >
                {WATCHLIST_STATUS_OPTIONS.map((st) => (
                  <option key={st} value={st}>
                    {WATCHLIST_STATUS_LABELS[st]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs text-zinc-400 mb-1">
              {entry.mediaType === 'series' ? 'Serie' : entry.mediaType === 'episode' ? 'Episodio' : 'Película'}
            </label>
            <div className="relative mb-1.5">
              <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={itemQuery}
                onChange={(e) => setItemQuery(e.target.value)}
                placeholder={
                  entry.mediaType === 'series'
                    ? 'Filtrar series por título o año...'
                    : entry.mediaType === 'episode'
                      ? 'Filtrar episodios o serie...'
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
            {entry.mediaType === 'series' ? (
              <select
                value={entry.seriesId ?? ''}
                onChange={(e) => onChange({ ...entry, seriesId: Number(e.target.value) })}
                className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
                required
              >
                {filteredSeries.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title}
                  </option>
                ))}
              </select>
            ) : entry.mediaType === 'episode' ? (
              <select
                value={entry.episodeId ?? ''}
                onChange={(e) => onChange({ ...entry, episodeId: Number(e.target.value) })}
                className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
                required
              >
                {sortedEpisodes
                  .filter((ep) => {
                    const q = itemQuery.trim().toLowerCase();
                    if (!q || ep.id === entry.episodeId) return true;
                    const sTitle = seriesMap.get(ep.seriesId)?.title ?? '';
                    return `${sTitle} ${ep.title} ${ep.year ?? ''}`.toLowerCase().includes(q);
                  })
                  .map((ep) => {
                    const sTitle = seriesMap.get(ep.seriesId)?.title ?? '';
                    const tag = [
                      ep.seasonNumber != null ? `T${ep.seasonNumber}` : '',
                      ep.episodeNumber != null ? `E${String(ep.episodeNumber).padStart(2, '0')}` : '',
                    ]
                      .filter(Boolean)
                      .join('');
                    return (
                      <option key={ep.id} value={ep.id}>
                        {sTitle ? `${sTitle}${tag ? ` ${tag}` : ''} — ` : ''}
                        {ep.title}
                      </option>
                    );
                  })}
              </select>
            ) : (
              <select
                value={entry.movieId ?? ''}
                onChange={(e) => onChange({ ...entry, movieId: Number(e.target.value) })}
                className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
                required
              >
                {filteredMovies.map((m) => (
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
                value={entry.addedAt ?? ''}
                onChange={(e) => onChange({ ...entry, addedAt: e.target.value || null })}
                className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs text-zinc-400 mb-1">Visto el</label>
              <input
                type="date"
                value={entry.watchedAt ?? ''}
                onChange={(e) => onChange({ ...entry, watchedAt: e.target.value || null })}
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
                value={entry.rating ?? ''}
                onChange={(e) =>
                  onChange({ ...entry, rating: e.target.value ? Number(e.target.value) : null })
                }
                className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
              />
            </div>
          </div>

          {entry.mediaType === 'series' && (
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Última temporada</label>
                  <input
                    type="number"
                    min="0"
                    value={entry.lastSeason ?? ''}
                    onChange={(e) =>
                      onChange({
                        ...entry,
                        lastSeason: e.target.value ? Number(e.target.value) : null,
                      })
                    }
                    className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Último episodio</label>
                  <input
                    type="number"
                    min="0"
                    value={entry.lastEpisode ?? ''}
                    onChange={(e) =>
                      onChange({
                        ...entry,
                        lastEpisode: e.target.value ? Number(e.target.value) : null,
                      })
                    }
                    className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
                  />
                </div>
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      ...entry,
                      lastSeason: entry.lastSeason ?? 1,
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
              value={entry.sourceNote ?? ''}
              onChange={(e) => onChange({ ...entry, sourceNote: e.target.value || null })}
              placeholder="Ej. Cine, Netflix, HD, Blu-ray..."
              className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs text-zinc-400 mb-1">Nota de progreso</label>
            <input
              type="text"
              value={entry.progressNote ?? ''}
              onChange={(e) => onChange({ ...entry, progressNote: e.target.value || null })}
              placeholder="Ej. Netflix y disco duro, vista hasta T3..."
              className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs text-zinc-400 mb-1">Comentario / Reseña</label>
            <textarea
              rows={3}
              value={entry.review ?? ''}
              onChange={(e) => onChange({ ...entry, review: e.target.value || null })}
              placeholder="Impresiones tras verla..."
              className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
            />
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 pt-2">
          <div>
            {entry.id && onRequestDelete && (
              <button
                type="button"
                onClick={() => {
                  const itemTitle =
                    entry.mediaType === 'series'
                      ? seriesMap.get(entry.seriesId ?? 0)?.title
                      : entry.mediaType === 'episode'
                        ? episodeMap.get(entry.episodeId ?? 0)?.title
                        : movieMap.get(entry.movieId ?? 0)?.title;
                  onRequestDelete(entry.id!, itemTitle ?? 'esta entrada');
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
              onClick={onClose}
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
  );
};
