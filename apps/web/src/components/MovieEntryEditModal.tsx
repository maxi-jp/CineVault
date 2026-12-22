import React, { useMemo, useState } from 'react';
import { Check, Search, Trash2, Upload, X } from 'lucide-react';
import {
  FORMAT_OPTIONS,
  OWNER_OPTIONS,
} from '@movies-db/shared';
import type {
  MovieRow,
  MovieEntryRow,
  SeriesEntryRow,
  StorageMediaRow,
} from '../db/localDb';
import { getCoverSrc, mutateOfflineFirst, uploadCoverFile } from '../services/syncService';
import { useLockBodyScroll } from '../hooks/useLockBodyScroll';
import { useModalHistory } from '../hooks/useModalHistory';
import { CoverImage } from './CoverImage';
import { compareSortTitle } from '../utils/sortTitle';
import {
  buildDigitalFormatOptions,
  buildDigitalQualityOptions,
  buildStoreOptions,
} from '../utils/storeOptions';

interface Props {
  entry: Partial<MovieEntryRow>;
  movies: MovieRow[];
  movieEntries: MovieEntryRow[];
  seriesEntries: SeriesEntryRow[];
  storageMedia: StorageMediaRow[];
  heading?: string;
  onZoomCover?: (url: string, title: string) => void;
  onChange: (next: Partial<MovieEntryRow>) => void;
  onClose: () => void;
  onSaved?: () => Promise<void> | void;
  onRequestDelete?: (id: number, label: string) => void;
}

export const MovieEntryEditModal: React.FC<Props> = ({
  entry,
  movies,
  movieEntries,
  seriesEntries,
  storageMedia,
  heading,
  onZoomCover,
  onChange,
  onClose,
  onSaved,
  onRequestDelete,
}) => {
  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [movieQuery, setMovieQuery] = useState('');

  useLockBodyScroll(true);
  useModalHistory(true, onClose);

  const movieMap = useMemo(() => new Map(movies.map((m) => [m.id, m])), [movies]);
  const sortedMovies = useMemo(
    () => [...movies].sort(compareSortTitle),
    [movies],
  );
  const filteredMovies = useMemo(() => {
    const q = movieQuery.trim().toLowerCase();
    if (!q) return sortedMovies;
    const matches = sortedMovies.filter((m) =>
      `${m.title} ${m.originalTitle ?? ''} ${m.year ?? ''}`.toLowerCase().includes(q),
    );
    if (entry.movieId && !matches.some((m) => m.id === entry.movieId)) {
      const selected = movieMap.get(entry.movieId);
      if (selected) return [selected, ...matches];
    }
    return matches;
  }, [sortedMovies, movieQuery, entry.movieId, movieMap]);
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

  const ownerOptions = useMemo(() => {
    const envOwners = ((import.meta.env.VITE_OWNER_OPTIONS as string | undefined) ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const base = envOwners.length > 0 ? envOwners : [...OWNER_OPTIONS];
    const set = new Set<string>(base);
    movieEntries.forEach((e) => {
      if (e.owner) set.add(e.owner);
    });
    return [...set];
  }, [movieEntries]);

  const storeOptions = useMemo(
    () => buildStoreOptions(movieEntries, seriesEntries),
    [movieEntries, seriesEntries],
  );
  const digitalFormatOptions = useMemo(
    () => buildDigitalFormatOptions(movieEntries, seriesEntries),
    [movieEntries, seriesEntries],
  );
  const digitalQualityOptions = useMemo(
    () => buildDigitalQualityOptions(movieEntries, seriesEntries),
    [movieEntries, seriesEntries],
  );

  const isDigital = (entry.format ?? 'Blu-ray').toLowerCase() === 'digital';
  const availableStorages = isDigital
    ? storageMedia.filter((s) => s.kind !== 'physical_shelf')
    : storageMedia.filter((s) => s.kind !== 'hard_drive');

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!entry.movieId || !entry.format) return;
    const digital = entry.format.toLowerCase() === 'digital';
    const payload = {
      movieId: Number(entry.movieId),
      format: entry.format,
      storageId: entry.storageId ? Number(entry.storageId) : null,
      digitalFormat: digital ? entry.digitalFormat || null : null,
      digitalQuality: digital ? entry.digitalQuality || null : null,
      editionNotes: entry.editionNotes || null,
      acquiredAt: entry.acquiredAt || null,
      store: entry.store || null,
      price:
        entry.price !== undefined && entry.price !== null && String(entry.price) !== ''
          ? Number(entry.price)
          : null,
      owner: digital ? null : entry.owner || null,
      imageUrl: entry.imageUrl?.trim() || null,
    };
    if (entry.id) {
      await mutateOfflineFirst('movie_entries', 'update', { recordId: entry.id, payload });
    } else {
      await mutateOfflineFirst('movie_entries', 'create', { payload });
    }
    if (onSaved) {
      await onSaved();
    } else {
      onClose();
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <form
        onSubmit={handleSave}
        className="bg-[#131720] border border-[#2b3347] rounded-2xl w-full max-w-lg p-5 space-y-4 max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-semibold text-amber-300">
            {heading ?? (entry.id ? 'Editar copia de película' : 'Nueva copia de película')}
          </h3>
          <button type="button" onClick={onClose} className="text-zinc-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-3 text-sm">
          <div>
            <label className="block text-xs text-zinc-400 mb-1">Película</label>
            <div className="relative mb-1.5">
              <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={movieQuery}
                onChange={(e) => setMovieQuery(e.target.value)}
                placeholder="Filtrar películas por título o año..."
                className="w-full pl-8 pr-8 py-1.5 bg-[#0b0d12] border border-[#232938] rounded-lg text-xs focus:outline-none focus:border-amber-500/60"
              />
              {movieQuery && (
                <button
                  type="button"
                  onClick={() => setMovieQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 text-zinc-400 hover:text-zinc-100 rounded"
                  title="Limpiar filtro"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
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
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-zinc-400 mb-1">Formato</label>
              <select
                value={entry.format ?? 'Blu-ray'}
                onChange={(e) => {
                  const nextFormat = e.target.value;
                  const nextDigital = nextFormat.toLowerCase() === 'digital';
                  const currentStorage = entry.storageId
                    ? storageMap.get(entry.storageId)
                    : undefined;
                  const incompatibleStorage = nextDigital
                    ? currentStorage?.kind === 'physical_shelf'
                    : currentStorage?.kind === 'hard_drive';
                  onChange({
                    ...entry,
                    format: nextFormat,
                    storageId: incompatibleStorage ? null : entry.storageId,
                  });
                }}
                className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
              >
                {formatOptions.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-zinc-400 mb-1">
                {isDigital ? 'Soporte / Disco duro' : 'Soporte físico'}
              </label>
              <select
                value={entry.storageId ?? ''}
                onChange={(e) =>
                  onChange({
                    ...entry,
                    storageId: e.target.value ? Number(e.target.value) : null,
                  })
                }
                className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
              >
                <option value="">Sin especificar</option>
                {availableStorages.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {isDigital && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Formato digital</label>
                <select
                  value={entry.digitalFormat ?? ''}
                  onChange={(e) => onChange({ ...entry, digitalFormat: e.target.value || null })}
                  className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
                >
                  <option value="">N/A</option>
                  {digitalFormatOptions.map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Calidad digital</label>
                <select
                  value={entry.digitalQuality ?? ''}
                  onChange={(e) => onChange({ ...entry, digitalQuality: e.target.value || null })}
                  className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
                >
                  <option value="">N/A</option>
                  {digitalQualityOptions.map((q) => (
                    <option key={q} value={q}>
                      {q}
                    </option>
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
                  value={entry.owner ?? ''}
                  onChange={(e) => onChange({ ...entry, owner: e.target.value || null })}
                  className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
                >
                  <option value="">—</option>
                  {ownerOptions.map((o) => (
                    <option key={o} value={o}>
                      {o}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div>
              <label className="block text-xs text-zinc-400 mb-1">Fecha</label>
              <input
                type="date"
                value={entry.acquiredAt ?? ''}
                onChange={(e) => onChange({ ...entry, acquiredAt: e.target.value || null })}
                className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs text-zinc-400 mb-1">Precio (€)</label>
              <input
                type="number"
                step="0.01"
                value={entry.price ?? ''}
                onChange={(e) =>
                  onChange({
                    ...entry,
                    price: e.target.value ? Number(e.target.value) : null,
                  })
                }
                className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs text-zinc-400 mb-1">Origen</label>
            <input
              type="text"
              list="movie-store-options"
              value={entry.store ?? ''}
              onChange={(e) => onChange({ ...entry, store: e.target.value || null })}
              placeholder="Ej. Amazon, Fnac..."
              className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
            />
            {storeOptions.length > 0 && (
              <datalist id="movie-store-options">
                {storeOptions.map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            )}
          </div>

          <div>
            <label className="block text-xs text-zinc-400 mb-1">Edición / Notas</label>
            <input
              type="text"
              value={entry.editionNotes ?? ''}
              onChange={(e) => onChange({ ...entry, editionNotes: e.target.value || null })}
              placeholder="Ej. Steelbook UK, cofre, HDR10..."
              className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs text-zinc-400 mb-1">
              Imagen específica de la copia (URL o galería)
            </label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={entry.imageUrl ?? ''}
                onChange={(e) => onChange({ ...entry, imageUrl: e.target.value || null })}
                placeholder="https://... o sube desde galería"
                className="flex-1 min-w-0 px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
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
                      onChange({ ...entry, imageUrl: url });
                    } catch (err) {
                      setUploadError(
                        err instanceof Error ? err.message : 'Error al subir imagen',
                      );
                    } finally {
                      setUploadingImage(false);
                    }
                  }}
                />
              </label>
              {entry.imageUrl &&
                (() => {
                  const previewSrc = entry.id
                    ? (getCoverSrc('movie-entry', entry.id, entry.imageUrl) ?? entry.imageUrl)
                    : entry.imageUrl;
                  const movieTitle =
                    movieMap.get(entry.movieId ?? 0)?.title ?? 'Imagen de copia';
                  return (
                    <button
                      type="button"
                      onClick={() => onZoomCover?.(previewSrc, movieTitle)}
                      className="w-10 h-14 rounded border border-[#232938] hover:border-amber-500/60 hover:scale-105 transition shrink-0 overflow-hidden bg-[#0b0d12]"
                      title="Ver imagen a tamaño completo"
                    >
                      <CoverImage
                        kind="movie-entry"
                        recordId={entry.id ?? 0}
                        url={entry.imageUrl}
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
            {entry.id && onRequestDelete && (
              <button
                type="button"
                onClick={() => {
                  const movie = movieMap.get(entry.movieId ?? 0);
                  onRequestDelete(
                    entry.id!,
                    `${movie?.title ?? 'esta copia'} (${entry.format ?? ''})`,
                  );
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
