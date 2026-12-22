import React, { useMemo, useState } from 'react';
import { Check, Search, Trash2, X } from 'lucide-react';
import type { EpisodeRow, SeriesRow } from '../db/localDb';
import { mutateOfflineFirst } from '../services/syncService';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';
import { useLockBodyScroll } from '../hooks/useLockBodyScroll';
import { useModalHistory } from '../hooks/useModalHistory';
import { compareSortTitle } from '../utils/sortTitle';

interface Props {
  episode: Partial<EpisodeRow>;
  series: SeriesRow[];
  allowDelete?: boolean;
  onChange: (next: Partial<EpisodeRow>) => void;
  onClose: () => void;
}

export const EpisodeEditModal: React.FC<Props> = ({
  episode,
  series,
  allowDelete = false,
  onChange,
  onClose,
}) => {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [seriesQuery, setSeriesQuery] = useState('');
  const [showSortTitle, setShowSortTitle] = useState(() => Boolean(episode.sortTitle?.trim()));

  useLockBodyScroll(true);
  useModalHistory(true, onClose);

  const seriesMap = useMemo(() => new Map(series.map((s) => [s.id, s])), [series]);
  const sortedSeries = useMemo(() => [...series].sort(compareSortTitle), [series]);
  const filteredSeries = useMemo(() => {
    const q = seriesQuery.trim().toLowerCase();
    if (!q) return sortedSeries;
    const matches = sortedSeries.filter((s) =>
      `${s.title} ${s.originalTitle ?? ''} ${s.startYear ?? ''}`.toLowerCase().includes(q),
    );
    if (episode.seriesId && !matches.some((s) => s.id === episode.seriesId)) {
      const selected = seriesMap.get(episode.seriesId);
      if (selected) return [selected, ...matches];
    }
    return matches;
  }, [sortedSeries, seriesQuery, episode.seriesId, seriesMap]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!episode.seriesId || !episode.title?.trim()) return;
    const payload = {
      seriesId: Number(episode.seriesId),
      seasonNumber:
        episode.seasonNumber !== undefined &&
        episode.seasonNumber !== null &&
        String(episode.seasonNumber) !== ''
          ? Number(episode.seasonNumber)
          : null,
      episodeNumber:
        episode.episodeNumber !== undefined &&
        episode.episodeNumber !== null &&
        String(episode.episodeNumber) !== ''
          ? Number(episode.episodeNumber)
          : null,
      title: episode.title.trim(),
      sortTitle: episode.sortTitle?.trim() || null,
      originalTitle: episode.originalTitle?.trim() || null,
      director: episode.director?.trim() || null,
      year: episode.year ? Number(episode.year) : null,
      durationMin: episode.durationMin ? Number(episode.durationMin) : null,
      coverUrl: episode.coverUrl?.trim() || null,
      notes: episode.notes?.trim() || null,
    };
    if (episode.id) {
      await mutateOfflineFirst('episodes', 'update', { recordId: episode.id, payload });
    } else {
      await mutateOfflineFirst('episodes', 'create', { payload });
    }
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <form
        onSubmit={handleSubmit}
        className="bg-[#131720] border border-[#2b3347] rounded-2xl w-full max-w-lg p-5 space-y-3 text-sm max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-semibold text-amber-300">
            {episode.id ? 'Editar episodio (BBDD)' : 'Nuevo episodio'}
          </h3>
          <button type="button" onClick={onClose}>
            <X className="w-5 h-5 text-zinc-400" />
          </button>
        </div>

        <div>
          <label className="block text-xs text-zinc-400 mb-1">Serie</label>
          <div className="relative mb-1.5">
            <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={seriesQuery}
              onChange={(e) => setSeriesQuery(e.target.value)}
              placeholder="Filtrar series por título o año..."
              className="w-full pl-8 pr-8 py-1.5 bg-[#0b0d12] border border-[#232938] rounded-lg text-xs focus:outline-none focus:border-amber-500/60"
            />
            {seriesQuery && (
              <button
                type="button"
                onClick={() => setSeriesQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 text-zinc-400 hover:text-zinc-100 rounded"
                title="Limpiar filtro"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <select
            value={episode.seriesId ?? ''}
            onChange={(e) => onChange({ ...episode, seriesId: Number(e.target.value) })}
            className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
            required
          >
            {filteredSeries.map((s) => (
              <option key={s.id} value={s.id}>
                {s.title}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div>
            <label className="block text-xs text-zinc-400 mb-1">Temporada</label>
            <input
              type="number"
              min={0}
              placeholder="1"
              value={episode.seasonNumber ?? ''}
              onChange={(e) =>
                onChange({
                  ...episode,
                  seasonNumber: e.target.value ? Number(e.target.value) : null,
                })
              }
              className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs text-zinc-400 mb-1">Episodio</label>
            <input
              type="number"
              min={0}
              placeholder="1"
              value={episode.episodeNumber ?? ''}
              onChange={(e) =>
                onChange({
                  ...episode,
                  episodeNumber: e.target.value ? Number(e.target.value) : null,
                })
              }
              className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs text-zinc-400 mb-1">Año</label>
            <input
              type="number"
              min={1920}
              max={2100}
              placeholder="2024"
              value={episode.year ?? ''}
              onChange={(e) =>
                onChange({ ...episode, year: e.target.value ? Number(e.target.value) : null })
              }
              className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
            />
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="text-xs text-zinc-400">Título del episodio</label>
            <button
              type="button"
              onClick={() => setShowSortTitle((v) => !v)}
              className="text-[11px] text-amber-400/90 hover:text-amber-300"
            >
              {showSortTitle ? 'Ocultar orden' : '+ Orden manual'}
            </button>
          </div>
          <input
            type="text"
            placeholder="Ej. Jíbaro"
            value={episode.title ?? ''}
            onChange={(e) => onChange({ ...episode, title: e.target.value })}
            className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
            required
          />
          {showSortTitle && (
            <div className="mt-2">
              <label className="block text-[11px] text-zinc-400 mb-1">
                Título de orden (opcional)
              </label>
              <input
                type="text"
                value={episode.sortTitle ?? ''}
                onChange={(e) => onChange({ ...episode, sortTitle: e.target.value || null })}
                className="w-full px-3 py-1.5 bg-[#0b0d12] border border-[#232938] rounded-lg text-xs"
              />
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block text-xs text-zinc-400 mb-1">Director</label>
            <input
              type="text"
              placeholder="Director"
              value={episode.director ?? ''}
              onChange={(e) => onChange({ ...episode, director: e.target.value || null })}
              className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs text-zinc-400 mb-1">Duración (min)</label>
            <input
              type="number"
              min={1}
              placeholder="15"
              value={episode.durationMin ?? ''}
              onChange={(e) =>
                onChange({
                  ...episode,
                  durationMin: e.target.value ? Number(e.target.value) : null,
                })
              }
              className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs text-zinc-400 mb-1">Título original (V.O.)</label>
          <input
            type="text"
            placeholder="Título original"
            value={episode.originalTitle ?? ''}
            onChange={(e) => onChange({ ...episode, originalTitle: e.target.value || null })}
            className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
          />
        </div>

        <div>
          <label className="block text-xs text-zinc-400 mb-1">Notas</label>
          <input
            type="text"
            placeholder="Notas opcionales..."
            value={episode.notes ?? ''}
            onChange={(e) => onChange({ ...episode, notes: e.target.value || null })}
            className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
          />
        </div>

        <div className="flex items-center justify-between gap-2 pt-2">
          <div>
            {allowDelete && episode.id && (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-rose-500/15 text-rose-400 border border-rose-500/30 hover:bg-rose-500/25"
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
              className="px-4 py-2 rounded-lg bg-zinc-800 text-zinc-300"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1 px-4 py-2 rounded-lg bg-amber-500 text-zinc-950 font-semibold"
            >
              <Check className="w-4 h-4" />
              Guardar
            </button>
          </div>
        </div>
      </form>

      {confirmDelete && episode.id && (
        <ConfirmDeleteModal
          title={episode.title ?? 'este episodio'}
          description="Se eliminará también su entrada vinculada en el backlog."
          onCancel={() => setConfirmDelete(false)}
          onConfirm={async () => {
            await mutateOfflineFirst('episodes', 'delete', { recordId: episode.id! });
            setConfirmDelete(false);
            onClose();
          }}
        />
      )}
    </div>
  );
};
