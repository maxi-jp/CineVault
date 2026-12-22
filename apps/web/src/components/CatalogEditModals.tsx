import React, { useState } from 'react';
import { Check, Sparkles, Trash2, X } from 'lucide-react';
import type { MovieRow, SeriesRow } from '../db/localDb';
import {
  getCoverSrc,
  lookupMovieMetadata,
  mutateOfflineFirst,
  type MovieLookupMetadata,
} from '../services/syncService';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';
import { CoverImage } from './CoverImage';
import { COUNTRY_OPTIONS } from '../utils/countryUtils';
import { useLockBodyScroll } from '../hooks/useLockBodyScroll';
import { useModalHistory } from '../hooks/useModalHistory';

interface MovieModalProps {
  movie: Partial<MovieRow>;
  allowDelete?: boolean;
  enableMetadataLookup?: boolean;
  onZoomCover?: (url: string, title: string) => void;
  onChange: (next: Partial<MovieRow>) => void;
  onClose: () => void;
}

export const MovieEditModal: React.FC<MovieModalProps> = ({
  movie,
  allowDelete = false,
  enableMetadataLookup = false,
  onZoomCover,
  onChange,
  onClose,
}) => {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [lookingUp, setLookingUp] = useState(false);
  const [lookupError, setLookupError] = useState('');
  const [lookupSuccess, setLookupSuccess] = useState('');
  const [pendingMeta, setPendingMeta] = useState<MovieLookupMetadata | null>(null);
  const [showSortTitle, setShowSortTitle] = useState(() => Boolean(movie.sortTitle?.trim()));
  useLockBodyScroll(true);
  useModalHistory(true, onClose);

  function applyMetadata(meta: MovieLookupMetadata, mode: 'overwrite' | 'empty_only') {
    const hasGenres = Array.isArray(movie.genres)
      ? movie.genres.length > 0
      : typeof movie.genres === 'string' && String(movie.genres).trim().length > 0;

    if (mode === 'overwrite') {
      onChange({
        ...movie,
        title: meta.title || movie.title,
        originalTitle: meta.originalTitle ?? movie.originalTitle,
        director: meta.director ?? movie.director,
        year: meta.year ?? movie.year,
        durationMin: meta.durationMin ?? movie.durationMin,
        country: meta.country ?? movie.country,
        genres: meta.genres.length > 0 ? meta.genres : movie.genres,
        coverUrl: meta.coverUrl ?? movie.coverUrl,
      });
    } else {
      onChange({
        ...movie,
        title: movie.title?.trim() ? movie.title : (meta.title ?? movie.title),
        originalTitle: movie.originalTitle?.trim() ? movie.originalTitle : (meta.originalTitle ?? null),
        director: movie.director?.trim() ? movie.director : (meta.director ?? null),
        year: movie.year ?? meta.year ?? null,
        durationMin: movie.durationMin ?? meta.durationMin ?? null,
        country: movie.country?.trim() ? movie.country : (meta.country ?? null),
        genres: hasGenres ? movie.genres : meta.genres,
        coverUrl: movie.coverUrl?.trim() ? movie.coverUrl : (meta.coverUrl ?? null),
      });
    }
    setPendingMeta(null);
    setLookupSuccess(`Metadatos aplicados (${meta.source})`);
  }

  async function handleLookup() {
    const q = (movie.title ?? movie.originalTitle ?? '').trim();
    if (!q) {
      setLookupError('Escribe primero un título para buscar.');
      return;
    }
    setLookupError('');
    setLookupSuccess('');
    setPendingMeta(null);
    setLookingUp(true);
    try {
      const meta = await lookupMovieMetadata(q, movie.year);
      const hasGenres = Array.isArray(movie.genres)
        ? movie.genres.length > 0
        : typeof movie.genres === 'string' && String(movie.genres).trim().length > 0;

      const hasConflicts = Boolean(
        (movie.originalTitle && meta.originalTitle && movie.originalTitle !== meta.originalTitle) ||
          (movie.director && meta.director && movie.director !== meta.director) ||
          (movie.year && meta.year && movie.year !== meta.year) ||
          (movie.durationMin && meta.durationMin && movie.durationMin !== meta.durationMin) ||
          (movie.country && meta.country && movie.country !== meta.country) ||
          (hasGenres && meta.genres.length > 0) ||
          (movie.coverUrl && meta.coverUrl && movie.coverUrl !== meta.coverUrl),
      );

      if (hasConflicts) {
        setPendingMeta(meta);
      } else {
        applyMetadata(meta, 'empty_only');
      }
    } catch (err) {
      setLookupError(err instanceof Error ? err.message : 'Error al buscar metadatos');
    } finally {
      setLookingUp(false);
    }
  }
  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!movie.title?.trim()) return;
    const payload = {
      title: movie.title.trim(),
      sortTitle: movie.sortTitle?.trim() || null,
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
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-lg font-semibold text-amber-300">
            {movie.id ? 'Editar película (BBDD)' : 'Nueva película'}
          </h3>
          <div className="flex items-center gap-2">
            {enableMetadataLookup && (
              <button
                type="button"
                onClick={handleLookup}
                disabled={lookingUp}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-sky-500/15 text-sky-300 border border-sky-500/35 text-xs font-medium hover:bg-sky-500/25 disabled:opacity-50"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {lookingUp ? 'Buscando...' : 'Buscar metadatos'}
              </button>
            )}
            <button type="button" onClick={onClose}>
              <X className="w-5 h-5 text-zinc-400" />
            </button>
          </div>
        </div>

        {lookupError && (
          <p className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/30 rounded-lg px-3 py-2">
            {lookupError}
          </p>
        )}
        {lookupSuccess && (
          <p className="text-xs text-emerald-400 bg-emerald-500/10 border border-emerald-500/30 rounded-lg px-3 py-2">
            {lookupSuccess}
          </p>
        )}
        {pendingMeta && (
          <div className="bg-[#0b0d12] border border-amber-500/40 rounded-xl p-3 space-y-2 text-xs">
            <div className="font-semibold text-amber-300">
              Datos encontrados ({pendingMeta.source}) — algunos campos ya tienen contenido:
            </div>
            <div className="text-zinc-300 space-y-0.5">
              {pendingMeta.title && <div>Título: {pendingMeta.title}</div>}
              {pendingMeta.originalTitle && <div>V.O.: {pendingMeta.originalTitle}</div>}
              {pendingMeta.director && <div>Director: {pendingMeta.director}</div>}
              {(pendingMeta.year || pendingMeta.durationMin || pendingMeta.country) && (
                <div>
                  {[pendingMeta.year, pendingMeta.durationMin ? `${pendingMeta.durationMin} min` : null, pendingMeta.country]
                    .filter(Boolean)
                    .join(' · ')}
                </div>
              )}
              {pendingMeta.genres.length > 0 && <div>Géneros: {pendingMeta.genres.join(', ')}</div>}
            </div>
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={() => applyMetadata(pendingMeta, 'empty_only')}
                className="px-3 py-1.5 rounded-lg bg-amber-500 text-zinc-950 font-semibold hover:bg-amber-400"
              >
                Solo campos vacíos
              </button>
              <button
                type="button"
                onClick={() => applyMetadata(pendingMeta, 'overwrite')}
                className="px-3 py-1.5 rounded-lg bg-sky-500/20 text-sky-300 border border-sky-500/40 font-semibold hover:bg-sky-500/30"
              >
                Sobreescribir todos
              </button>
            </div>
          </div>
        )}

        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="text-xs text-zinc-400">Título</label>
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
            placeholder="Título"
            value={movie.title ?? ''}
            onChange={(e) => onChange({ ...movie, title: e.target.value })}
            className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
            required
          />
          {showSortTitle && (
            <div className="mt-2">
              <label className="block text-[11px] text-zinc-400 mb-1">
                Título de orden (opcional, p. ej. para sagas o sin artículo)
              </label>
              <input
                type="text"
                placeholder="Ej. Señor de los Anillos 01, El"
                value={movie.sortTitle ?? ''}
                onChange={(e) => onChange({ ...movie, sortTitle: e.target.value || null })}
                className="w-full px-3 py-1.5 bg-[#0b0d12] border border-[#232938] rounded-lg text-xs"
              />
            </div>
          )}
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
              list="movie-country-options"
              placeholder="Ej. Estados Unidos, España..."
              value={movie.country ?? ''}
              onChange={(e) => onChange({ ...movie, country: e.target.value })}
              className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
            />
            <datalist id="movie-country-options">
              {COUNTRY_OPTIONS.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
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
            {movie.coverUrl && (() => {
              const previewSrc = movie.id
                ? (getCoverSrc('movie', movie.id, movie.coverUrl) ?? movie.coverUrl)
                : movie.coverUrl;
              return (
                <button
                  type="button"
                  onClick={() => onZoomCover?.(previewSrc, movie.title ?? 'Portada')}
                  className="w-10 h-14 rounded border border-[#232938] hover:border-amber-500/60 hover:scale-105 transition shrink-0 overflow-hidden bg-[#0b0d12]"
                  title="Ver portada a tamaño completo"
                >
                  <CoverImage
                    kind="movie"
                    recordId={movie.id ?? 0}
                    url={movie.coverUrl}
                    alt="Preview"
                    className="w-full h-full object-cover"
                  />
                </button>
              );
            })()}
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
  onZoomCover?: (url: string, title: string) => void;
  onChange: (next: Partial<SeriesRow>) => void;
  onClose: () => void;
}

export const SeriesEditModal: React.FC<SeriesModalProps> = ({
  serie,
  allowDelete = false,
  onZoomCover,
  onChange,
  onClose,
}) => {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [showSortTitle, setShowSortTitle] = useState(() => Boolean(serie.sortTitle?.trim()));
  useLockBodyScroll(true);
  useModalHistory(true, onClose);
  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!serie.title?.trim()) return;
    const payload = {
      title: serie.title.trim(),
      sortTitle: serie.sortTitle?.trim() || null,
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
          <div className="flex items-center justify-between mb-1">
            <label className="text-xs text-zinc-400">Título</label>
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
            placeholder="Título"
            value={serie.title ?? ''}
            onChange={(e) => onChange({ ...serie, title: e.target.value })}
            className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
            required
          />
          {showSortTitle && (
            <div className="mt-2">
              <label className="block text-[11px] text-zinc-400 mb-1">
                Título de orden (opcional, p. ej. para sagas o sin artículo)
              </label>
              <input
                type="text"
                placeholder="Ej. Juego de tronos 01"
                value={serie.sortTitle ?? ''}
                onChange={(e) => onChange({ ...serie, sortTitle: e.target.value || null })}
                className="w-full px-3 py-1.5 bg-[#0b0d12] border border-[#232938] rounded-lg text-xs"
              />
            </div>
          )}
        </div>

        <div>
          <label className="block text-xs text-zinc-400 mb-1">Título original (V.O.)</label>
          <input
            type="text"
            placeholder="Título original"
            value={serie.originalTitle ?? ''}
            onChange={(e) => onChange({ ...serie, originalTitle: e.target.value })}
            className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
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
          <label className="block text-xs text-zinc-400 mb-1">País</label>
          <input
            type="text"
            list="series-country-options"
            placeholder="Ej. Estados Unidos, España..."
            value={serie.country ?? ''}
            onChange={(e) => onChange({ ...serie, country: e.target.value })}
            className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
          />
          <datalist id="series-country-options">
            {COUNTRY_OPTIONS.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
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
            {serie.coverUrl && (() => {
              const previewSrc = serie.id
                ? (getCoverSrc('series', serie.id, serie.coverUrl) ?? serie.coverUrl)
                : serie.coverUrl;
              return (
                <button
                  type="button"
                  onClick={() => onZoomCover?.(previewSrc, serie.title ?? 'Portada')}
                  className="w-10 h-14 rounded border border-[#232938] hover:border-amber-500/60 hover:scale-105 transition shrink-0 overflow-hidden bg-[#0b0d12]"
                  title="Ver portada a tamaño completo"
                >
                  <CoverImage
                    kind="series"
                    recordId={serie.id ?? 0}
                    url={serie.coverUrl}
                    alt="Preview"
                    className="w-full h-full object-cover"
                  />
                </button>
              );
            })()}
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
