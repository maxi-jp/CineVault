import React, { useMemo, useState } from 'react';
import { Check, Search, Trash2, Upload, X } from 'lucide-react';
import { FORMAT_OPTIONS } from '@movies-db/shared';
import type {
  MovieEntryRow,
  SeriesEntryRow,
  SeriesRow,
  StorageMediaRow,
} from '../db/localDb';
import { getCoverSrc, mutateOfflineFirst, uploadCoverFile } from '../services/syncService';
import { useLockBodyScroll } from '../hooks/useLockBodyScroll';
import { useModalHistory } from '../hooks/useModalHistory';
import { buildDigitalQualityOptions, buildStoreOptions } from '../utils/storeOptions';
import { CoverImage } from './CoverImage';
import { compareSortTitle } from '../utils/sortTitle';

interface Props {
  entry: Partial<SeriesEntryRow>;
  series: SeriesRow[];
  movieEntries: MovieEntryRow[];
  seriesEntries: SeriesEntryRow[];
  storageMedia: StorageMediaRow[];
  heading?: string;
  onZoomCover?: (url: string, title: string) => void;
  onChange: (next: Partial<SeriesEntryRow>) => void;
  onClose: () => void;
  onSaved?: () => Promise<void> | void;
  onRequestDelete?: (id: number, label: string) => void;
}

export const SeriesEntryEditModal: React.FC<Props> = ({
  entry,
  series,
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
  const [seriesQuery, setSeriesQuery] = useState('');

  useLockBodyScroll(true);
  useModalHistory(true, onClose);

  const seriesMap = useMemo(() => new Map(series.map((s) => [s.id, s])), [series]);
  const sortedSeries = useMemo(
    () => [...series].sort(compareSortTitle),
    [series],
  );
  const filteredSeries = useMemo(() => {
    const q = seriesQuery.trim().toLowerCase();
    if (!q) return sortedSeries;
    const matches = sortedSeries.filter((s) =>
      `${s.title} ${s.originalTitle ?? ''} ${s.startYear ?? ''}`.toLowerCase().includes(q),
    );
    if (entry.seriesId && !matches.some((s) => s.id === entry.seriesId)) {
      const selected = seriesMap.get(entry.seriesId);
      if (selected) return [selected, ...matches];
    }
    return matches;
  }, [sortedSeries, seriesQuery, entry.seriesId, seriesMap]);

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
  const digitalQualityOptions = useMemo(
    () => buildDigitalQualityOptions(movieEntries, seriesEntries),
    [movieEntries, seriesEntries],
  );
  const storeOptions = useMemo(
    () => buildStoreOptions(movieEntries, seriesEntries),
    [movieEntries, seriesEntries],
  );

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!entry.seriesId || !entry.seasonLabel) return;
    const payload = {
      seriesId: Number(entry.seriesId),
      seasonLabel: entry.seasonLabel,
      seasonYear: entry.seasonYear ? Number(entry.seasonYear) : null,
      episodeCount: entry.episodeCount ? Number(entry.episodeCount) : null,
      format: entry.format || 'digital',
      storageId: entry.storageId ? Number(entry.storageId) : null,
      digitalFormat: entry.digitalFormat || null,
      digitalQuality: entry.digitalQuality || null,
      technicalNotes: entry.technicalNotes || null,
      acquiredAt: entry.acquiredAt || null,
      store: entry.store || null,
      imageUrl: entry.imageUrl?.trim() || null,
    };
    if (entry.id) {
      await mutateOfflineFirst('series_entries', 'update', { recordId: entry.id, payload });
    } else {
      await mutateOfflineFirst('series_entries', 'create', { payload });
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
            {heading ?? (entry.id ? 'Editar temporada de serie' : 'Nueva temporada en colección')}
          </h3>
          <button type="button" onClick={onClose} className="text-zinc-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-3 text-sm">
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
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs text-zinc-400 mb-1">Temporada</label>
              <input
                type="text"
                value={entry.seasonLabel ?? '1'}
                onChange={(e) => onChange({ ...entry, seasonLabel: e.target.value })}
                className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
                required
              />
            </div>
            <div>
              <label className="block text-xs text-zinc-400 mb-1">Año</label>
              <input
                type="number"
                min={1920}
                max={2100}
                placeholder="Ej. 2024"
                value={entry.seasonYear ?? ''}
                onChange={(e) =>
                  onChange({
                    ...entry,
                    seasonYear: e.target.value ? Number(e.target.value) : null,
                  })
                }
                className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs text-zinc-400 mb-1">Nº Episodios</label>
              <input
                type="number"
                value={entry.episodeCount ?? ''}
                onChange={(e) =>
                  onChange({
                    ...entry,
                    episodeCount: e.target.value ? Number(e.target.value) : null,
                  })
                }
                className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-zinc-400 mb-1">Formato</label>
              <select
                value={entry.format || 'digital'}
                onChange={(e) => onChange({ ...entry, format: e.target.value })}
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
              <label className="block text-xs text-zinc-400 mb-1">Soporte / Disco duro</label>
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
                {storageMedia.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {(entry.format || 'digital').toLowerCase() === 'digital' && (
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
          )}

          <div className="grid grid-cols-2 gap-3">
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
              <label className="block text-xs text-zinc-400 mb-1">Origen</label>
              <input
                type="text"
                list="quick-series-store-options"
                value={entry.store ?? ''}
                onChange={(e) => onChange({ ...entry, store: e.target.value || null })}
                placeholder="Ej. Amazon, Fnac..."
                className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
              />
              {storeOptions.length > 0 && (
                <datalist id="quick-series-store-options">
                  {storeOptions.map((s) => (
                    <option key={s} value={s} />
                  ))}
                </datalist>
              )}
            </div>
          </div>

          <div>
            <label className="block text-xs text-zinc-400 mb-1">Notas técnicas</label>
            <input
              type="text"
              value={entry.technicalNotes ?? ''}
              onChange={(e) => onChange({ ...entry, technicalNotes: e.target.value || null })}
              placeholder="Ej. 10bits HDR10, Dolby Vision..."
              className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs text-zinc-400 mb-1">
              Imagen específica de la temporada (URL o galería)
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
                    ? (getCoverSrc('series-entry', entry.id, entry.imageUrl) ?? entry.imageUrl)
                    : entry.imageUrl;
                  const serieTitle =
                    seriesMap.get(entry.seriesId ?? 0)?.title ?? 'Imagen de temporada';
                  return (
                    <button
                      type="button"
                      onClick={() => onZoomCover?.(previewSrc, serieTitle)}
                      className="w-10 h-14 rounded border border-[#232938] hover:border-amber-500/60 hover:scale-105 transition shrink-0 overflow-hidden bg-[#0b0d12]"
                      title="Ver imagen a tamaño completo"
                    >
                      <CoverImage
                        kind="series-entry"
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
                  const serie = seriesMap.get(entry.seriesId ?? 0);
                  onRequestDelete(
                    entry.id!,
                    `${serie?.title ?? 'esta serie'} · T${entry.seasonLabel ?? ''}`,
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
