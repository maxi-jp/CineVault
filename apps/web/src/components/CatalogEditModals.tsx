import React, { useState } from 'react';
import { Check, Trash2, X } from 'lucide-react';
import type { MovieRow, SeriesRow } from '../db/localDb';
import { getCoverSrc, mutateOfflineFirst } from '../services/syncService';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';
import { useLockBodyScroll } from '../hooks/useLockBodyScroll';
import { useModalHistory } from '../hooks/useModalHistory';

interface MovieModalProps {
  movie: Partial<MovieRow>;
  allowDelete?: boolean;
  onChange: (next: Partial<MovieRow>) => void;
  onClose: () => void;
}

export const MovieEditModal: React.FC<MovieModalProps> = ({
  movie,
  allowDelete = false,
  onChange,
  onClose,
}) => {
  const [confirmDelete, setConfirmDelete] = useState(false);
  useLockBodyScroll(true);
  useModalHistory(true, onClose);
  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!movie.title?.trim()) return;
    const payload = {
      title: movie.title.trim(),
      originalTitle: movie.originalTitle || null,
      director: movie.director || null,
      year: movie.year ? Number(movie.year) : null,
      durationMin: movie.durationMin ? Number(movie.durationMin) : null,
      country: movie.country || null,
      genres:
        typeof movie.genres === 'string'
          ? (movie.genres as string)
              .split(',')
              .map((g) => g.trim())
              .filter(Boolean)
          : (movie.genres ?? []),
      watched: Boolean(movie.watched),
      coverUrl: movie.coverUrl?.trim() || null,
      needsEnrichment: false,
      notes: movie.notes || null,
    };
    if (movie.id) {
      await mutateOfflineFirst('movies', 'update', { recordId: movie.id, payload });
    } else {
      await mutateOfflineFirst('movies', 'create', { payload });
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
            {movie.id ? 'Editar película (BBDD)' : 'Nueva película'}
          </h3>
          <button type="button" onClick={onClose}>
            <X className="w-5 h-5 text-zinc-400" />
          </button>
        </div>

        <div>
          <label className="block text-xs text-zinc-400 mb-1">Título</label>
          <input
            type="text"
            placeholder="Título"
            value={movie.title ?? ''}
            onChange={(e) => onChange({ ...movie, title: e.target.value })}
            className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
            required
          />
        </div>

        <div>
          <label className="block text-xs text-zinc-400 mb-1">Título original (VO)</label>
          <input
            type="text"
            placeholder="Título original (VO)"
            value={movie.originalTitle ?? ''}
            onChange={(e) => onChange({ ...movie, originalTitle: e.target.value })}
            className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
          />
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div className="col-span-2">
            <label className="block text-xs text-zinc-400 mb-1">Director</label>
            <input
              type="text"
              placeholder="Director"
              value={movie.director ?? ''}
              onChange={(e) => onChange({ ...movie, director: e.target.value })}
              className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs text-zinc-400 mb-1">Año</label>
            <input
              type="number"
              placeholder="Año"
              value={movie.year ?? ''}
              onChange={(e) => onChange({ ...movie, year: e.target.value ? Number(e.target.value) : null })}
              className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block text-xs text-zinc-400 mb-1">Duración (min)</label>
            <input
              type="number"
              placeholder="Duración (min)"
              value={movie.durationMin ?? ''}
              onChange={(e) =>
                onChange({ ...movie, durationMin: e.target.value ? Number(e.target.value) : null })
              }
              className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs text-zinc-400 mb-1">País</label>
            <input
              type="text"
              placeholder="País"
              value={movie.country ?? ''}
              onChange={(e) => onChange({ ...movie, country: e.target.value })}
              className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs text-zinc-400 mb-1">Géneros (separados por comas)</label>
          <input
            type="text"
            placeholder="Acción, thriller, drama..."
            value={Array.isArray(movie.genres) ? movie.genres.join(', ') : (movie.genres ?? '')}
            onChange={(e) => onChange({ ...movie, genres: e.target.value as unknown as string[] })}
            className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
          />
        </div>

        <div>
          <label className="block text-xs text-zinc-400 mb-1">Portada (URL, se cachea en WebP local)</label>
          <div className="flex items-center gap-3">
            <input
              type="url"
              placeholder="https://..."
              value={movie.coverUrl ?? ''}
              onChange={(e) => onChange({ ...movie, coverUrl: e.target.value || null })}
              className="flex-1 px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
            />
            {movie.coverUrl && (
              <img
                src={movie.id ? (getCoverSrc('movie', movie.id, movie.coverUrl) ?? movie.coverUrl) : movie.coverUrl}
                alt="Preview"
                className="w-10 h-14 object-cover rounded border border-[#232938] shrink-0 bg-[#0b0d12]"
              />
            )}
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 pt-2">
          <div>
            {allowDelete && movie.id && (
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
            <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg bg-zinc-800 text-zinc-300">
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

      {confirmDelete && movie.id && (
        <ConfirmDeleteModal
          title={movie.title ?? 'esta película'}
          description="Se eliminará también de tu colección y backlog vinculados. Esta acción no se puede deshacer."
          onCancel={() => setConfirmDelete(false)}
          onConfirm={async () => {
            await mutateOfflineFirst('movies', 'delete', { recordId: movie.id! });
            setConfirmDelete(false);
            onClose();
          }}
        />
      )}
    </div>
  );
};

interface SeriesModalProps {
  serie: Partial<SeriesRow>;
  allowDelete?: boolean;
  onChange: (next: Partial<SeriesRow>) => void;
  onClose: () => void;
}

export const SeriesEditModal: React.FC<SeriesModalProps> = ({
  serie,
  allowDelete = false,
  onChange,
  onClose,
}) => {
  const [confirmDelete, setConfirmDelete] = useState(false);
  useLockBodyScroll(true);
  useModalHistory(true, onClose);
  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!serie.title?.trim()) return;
    const payload = {
      title: serie.title.trim(),
      originalTitle: serie.originalTitle || null,
      startYear: serie.startYear ? Number(serie.startYear) : null,
      totalSeasons: serie.totalSeasons ? Number(serie.totalSeasons) : null,
      platform: serie.platform || null,
      country: serie.country || null,
      genres:
        typeof serie.genres === 'string'
          ? (serie.genres as string)
              .split(',')
              .map((g) => g.trim())
              .filter(Boolean)
          : (serie.genres ?? []),
      watchedStatus: serie.watchedStatus ?? 'no',
      coverUrl: serie.coverUrl?.trim() || null,
      needsEnrichment: false,
      notes: serie.notes || null,
    };
    if (serie.id) {
      await mutateOfflineFirst('series', 'update', { recordId: serie.id, payload });
    } else {
      await mutateOfflineFirst('series', 'create', { payload });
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
            {serie.id ? 'Editar serie (BBDD)' : 'Nueva serie'}
          </h3>
          <button type="button" onClick={onClose}>
            <X className="w-5 h-5 text-zinc-400" />
          </button>
        </div>

        <div>
          <label className="block text-xs text-zinc-400 mb-1">Título</label>
          <input
            type="text"
            placeholder="Título"
            value={serie.title ?? ''}
            onChange={(e) => onChange({ ...serie, title: e.target.value })}
            className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
            required
          />
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div>
            <label className="block text-xs text-zinc-400 mb-1">Año inicio</label>
            <input
              type="number"
              placeholder="Año inicio"
              value={serie.startYear ?? ''}
              onChange={(e) =>
                onChange({ ...serie, startYear: e.target.value ? Number(e.target.value) : null })
              }
              className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs text-zinc-400 mb-1">Temporadas</label>
            <input
              type="number"
              placeholder="Temporadas"
              value={serie.totalSeasons ?? ''}
              onChange={(e) =>
                onChange({ ...serie, totalSeasons: e.target.value ? Number(e.target.value) : null })
              }
              className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs text-zinc-400 mb-1">Plataforma</label>
            <input
              type="text"
              placeholder="Netflix, HBO..."
              value={serie.platform ?? ''}
              onChange={(e) => onChange({ ...serie, platform: e.target.value })}
              className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs text-zinc-400 mb-1">Géneros (separados por comas)</label>
          <input
            type="text"
            placeholder="Ciencia ficción, drama..."
            value={Array.isArray(serie.genres) ? serie.genres.join(', ') : (serie.genres ?? '')}
            onChange={(e) => onChange({ ...serie, genres: e.target.value as unknown as string[] })}
            className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
          />
        </div>

        <div>
          <label className="block text-xs text-zinc-400 mb-1">Portada (URL, se cachea en WebP local)</label>
          <div className="flex items-center gap-3">
            <input
              type="url"
              placeholder="https://..."
              value={serie.coverUrl ?? ''}
              onChange={(e) => onChange({ ...serie, coverUrl: e.target.value || null })}
              className="flex-1 px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
            />
            {serie.coverUrl && (
              <img
                src={serie.id ? (getCoverSrc('series', serie.id, serie.coverUrl) ?? serie.coverUrl) : serie.coverUrl}
                alt="Preview"
                className="w-10 h-14 object-cover rounded border border-[#232938] shrink-0 bg-[#0b0d12]"
              />
            )}
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 pt-2">
          <div>
            {allowDelete && serie.id && (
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
            <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg bg-zinc-800 text-zinc-300">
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

      {confirmDelete && serie.id && (
        <ConfirmDeleteModal
          title={serie.title ?? 'esta serie'}
          description="Se eliminará también de tu colección y backlog vinculados. Esta acción no se puede deshacer."
          onCancel={() => setConfirmDelete(false)}
          onConfirm={async () => {
            await mutateOfflineFirst('series', 'delete', { recordId: serie.id! });
            setConfirmDelete(false);
            onClose();
          }}
        />
      )}
    </div>
  );
};
