import React, { useMemo, useState } from 'react';
import {
  Download,
  ShoppingBag,
  CheckCircle2,
  Plus,
  Trash2,
  Search,
  ArrowRightCircle,
  X,
  Edit3,
  Check,
} from 'lucide-react';
import type {
  MovieEntryRow,
  MovieRow,
  SeriesEntryRow,
  StorageMediaRow,
  WantedItemRow,
} from '../db/localDb';
import { mutateOfflineFirst } from '../services/syncService';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';
import { MovieEntryEditModal } from './MovieEntryEditModal';
import { useLockBodyScroll } from '../hooks/useLockBodyScroll';
import { useModalHistory } from '../hooks/useModalHistory';
import { compareSortTitle } from '../utils/sortTitle';

interface Props {
  wantedItems: WantedItemRow[];
  movies: MovieRow[];
  movieEntries: MovieEntryRow[];
  seriesEntries: SeriesEntryRow[];
  storageMedia: StorageMediaRow[];
  showDbIds?: boolean;
  onZoomCover?: (url: string, title: string) => void;
  subTabParam?: string;
  onChangeSubTab?: (sub: string) => void;
}

export const WantedView: React.FC<Props> = ({
  wantedItems,
  movies,
  movieEntries,
  seriesEntries,
  storageMedia,
  showDbIds = false,
  onZoomCover,
  subTabParam,
  onChangeSubTab,
}) => {
  const tab: 'download' | 'buy' | 'fulfilled' =
    subTabParam === 'buy' || subTabParam === 'fulfilled' ? subTabParam : 'download';
  const setTab = (next: 'download' | 'buy' | 'fulfilled') => onChangeSubTab?.(next);
  const [search, setSearch] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [newNotes, setNewNotes] = useState('');
  const [newType, setNewType] = useState<'download' | 'buy'>('download');
  const [editing, setEditing] = useState<Partial<WantedItemRow> | null>(null);
  const [movieQuery, setMovieQuery] = useState('');
  const [convertingWanted, setConvertingWanted] = useState<{
    wanted: WantedItemRow;
    entry: Partial<MovieEntryRow>;
  } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<{ id: number; label: string } | null>(null);

  useLockBodyScroll(Boolean(editing));
  useModalHistory(Boolean(editing), () => {
    setMovieQuery('');
    setEditing(null);
  });

  const movieMap = useMemo(() => new Map(movies.map((m) => [m.id, m])), [movies]);
  const sortedMovies = useMemo(
    () => [...movies].sort(compareSortTitle),
    [movies],
  );
  const filteredModalMovies = useMemo(() => {
    const q = movieQuery.trim().toLowerCase();
    if (!q) return sortedMovies;
    const matches = sortedMovies.filter((m) =>
      `${m.title} ${m.originalTitle ?? ''} ${m.year ?? ''}`.toLowerCase().includes(q),
    );
    const currentId = editing?.movieId;
    if (currentId && !matches.some((m) => m.id === currentId)) {
      const selected = movieMap.get(currentId);
      if (selected) return [selected, ...matches];
    }
    return matches;
  }, [sortedMovies, movieQuery, editing?.movieId, movieMap]);

  const counts = useMemo(
    () => ({
      download: wantedItems.filter((w) => !w.fulfilled && w.wantedType === 'download').length,
      buy: wantedItems.filter((w) => !w.fulfilled && w.wantedType === 'buy').length,
      fulfilled: wantedItems.filter((w) => w.fulfilled).length,
    }),
    [wantedItems],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return wantedItems.filter((w) => {
      if (tab === 'fulfilled') {
        if (!w.fulfilled) return false;
      } else {
        if (w.fulfilled || w.wantedType !== tab) return false;
      }
      if (q) {
        const linked = w.movieId ? movieMap.get(w.movieId) : undefined;
        return `${w.title} ${w.notes ?? ''} ${linked?.title ?? ''}`.toLowerCase().includes(q);
      }
      return true;
    });
  }, [wantedItems, tab, search, movieMap]);

  async function addWanted(e: React.FormEvent) {
    e.preventDefault();
    if (!newTitle.trim()) return;
    const match = movies.find((m) => m.title.toLowerCase() === newTitle.trim().toLowerCase());
    await mutateOfflineFirst('wanted_items', 'create', {
      payload: {
        mediaType: 'movie',
        movieId: match?.id ?? null,
        title: newTitle.trim(),
        wantedType: newType,
        fulfilled: false,
        notes: newNotes.trim() || null,
        addedAt: new Date().toISOString().slice(0, 10),
      },
    });
    setNewTitle('');
    setNewNotes('');
  }

  async function saveWanted(e: React.FormEvent) {
    e.preventDefault();
    if (!editing?.id || !editing.title?.trim()) return;
    await mutateOfflineFirst('wanted_items', 'update', {
      recordId: editing.id,
      payload: {
        title: editing.title.trim(),
        movieId: editing.movieId ? Number(editing.movieId) : null,
        wantedType: editing.wantedType ?? 'download',
        fulfilled: Boolean(editing.fulfilled),
        notes: editing.notes?.trim() || null,
      },
    });
    setEditing(null);
  }

  function openConvertToCollection(w: WantedItemRow) {
    if (!w.movieId) return;
    setConvertingWanted({
      wanted: w,
      entry: {
        movieId: w.movieId,
        format: w.wantedType === 'buy' ? 'Blu-ray' : 'digital',
        acquiredAt: new Date().toISOString().slice(0, 10),
        editionNotes: w.notes ?? null,
        owner: w.wantedType === 'buy' ? 'Familia' : null,
      },
    });
  }

  return (
    <div className="space-y-4">
      <div className="inline-flex rounded-lg bg-[#131720] p-1 border border-[#232938] gap-1">
        <button
          onClick={() => setTab('download')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium transition ${
            tab === 'download'
              ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
              : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <Download className="w-4 h-4" />
          Para descargar ({counts.download})
        </button>
        <button
          onClick={() => setTab('buy')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium transition ${
            tab === 'buy'
              ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
              : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <ShoppingBag className="w-4 h-4" />
          Para comprar ({counts.buy})
        </button>
        <button
          onClick={() => setTab('fulfilled')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium transition ${
            tab === 'fulfilled'
              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
              : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <CheckCircle2 className="w-4 h-4" />
          Conseguidos ({counts.fulfilled})
        </button>
      </div>

      {/* Quick add */}
      <form onSubmit={addWanted} className="bg-[#131720] border border-[#232938] rounded-xl p-3 flex flex-wrap gap-2">
        <input
          type="text"
          value={newTitle}
          onChange={(e) => setNewTitle(e.target.value)}
          placeholder="Título a buscar / conseguir..."
          className="flex-1 min-w-[180px] px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg text-sm"
        />
        <input
          type="text"
          value={newNotes}
          onChange={(e) => setNewNotes(e.target.value)}
          placeholder="Notas (formato, año...)"
          className="w-48 px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg text-sm"
        />
        <select
          value={newType}
          onChange={(e) => setNewType(e.target.value as 'download' | 'buy')}
          className="px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg text-sm"
        >
          <option value="download">Descargar</option>
          <option value="buy">Comprar</option>
        </select>
        <button
          type="submit"
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-500 text-zinc-950 font-semibold text-sm hover:bg-amber-400"
        >
          <Plus className="w-4 h-4" />
          Añadir
        </button>
      </form>

      <div className="relative">
        <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filtrar lista..."
          className="w-full pl-9 pr-9 py-2 bg-[#131720] border border-[#232938] rounded-lg text-sm focus:outline-none focus:border-amber-500/60"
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

      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
        {filtered.map((w) => {
          const linkedMovie = w.movieId ? movieMap.get(w.movieId) : undefined;
          return (
            <div
              key={w.id}
              className="bg-[#131720] border border-[#232938] rounded-xl p-3 flex items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <div
                  className={`font-medium text-sm truncate flex items-center gap-1.5 ${
                    w.fulfilled ? 'line-through text-zinc-500' : 'text-zinc-100'
                  }`}
                >
                  <span className="truncate">{w.title}</span>
                  {showDbIds && (
                    <span className="text-[10px] font-mono text-zinc-500 shrink-0">#{w.id}</span>
                  )}
                </div>
                {(w.notes || linkedMovie) && (
                  <div className="text-xs text-zinc-400 truncate">
                    {[
                      linkedMovie ? `BBDD: ${linkedMovie.title}${linkedMovie.year ? ` (${linkedMovie.year})` : ''}` : null,
                      w.notes,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {!w.fulfilled && w.movieId && (
                  <button
                    onClick={() => openConvertToCollection(w)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-xs hover:bg-emerald-500/25"
                    title="Añadir a Colección y marcar conseguida"
                  >
                    <ArrowRightCircle className="w-3.5 h-3.5" />
                    A colección
                  </button>
                )}
                <button
                  onClick={() =>
                    mutateOfflineFirst('wanted_items', 'update', {
                      recordId: w.id,
                      payload: { fulfilled: !w.fulfilled },
                    })
                  }
                  className={`p-1.5 rounded-md ${
                    w.fulfilled ? 'text-emerald-400' : 'text-zinc-400 hover:text-emerald-400'
                  }`}
                  title={w.fulfilled ? 'Marcar como pendiente' : 'Marcar como conseguida'}
                >
                  <CheckCircle2 className="w-4 h-4" />
                </button>
                <button
                  onClick={() => {
                    setMovieQuery('');
                    setEditing(w);
                  }}
                  className="p-1.5 text-zinc-400 hover:text-amber-300 rounded-md hover:bg-zinc-800/60"
                  title="Editar"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={saveWanted}
            className="bg-[#131720] border border-[#2b3347] rounded-2xl w-full max-w-lg p-5 space-y-3 text-sm max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-amber-300">Editar buscado</h3>
              <button type="button" onClick={() => setEditing(null)}>
                <X className="w-5 h-5 text-zinc-400" />
              </button>
            </div>

            <div>
              <label className="block text-xs text-zinc-400 mb-1">Título</label>
              <input
                type="text"
                value={editing.title ?? ''}
                onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
                required
              />
            </div>

            <div>
              <label className="block text-xs text-zinc-400 mb-1">
                Película vinculada en BBDD
              </label>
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
                value={editing.movieId ?? ''}
                onChange={(e) =>
                  setEditing({
                    ...editing,
                    movieId: e.target.value ? Number(e.target.value) : null,
                  })
                }
                className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
              >
                <option value="">Sin vincular</option>
                {filteredModalMovies.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.title}
                    {m.year ? ` (${m.year})` : ''}
                    {m.needsEnrichment ? ' [por completar]' : ''}
                    {showDbIds ? ` #${m.id}` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Tipo</label>
                <select
                  value={editing.wantedType ?? 'download'}
                  onChange={(e) =>
                    setEditing({ ...editing, wantedType: e.target.value as 'download' | 'buy' })
                  }
                  className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
                >
                  <option value="download">Descargar</option>
                  <option value="buy">Comprar</option>
                </select>
              </div>
              <div className="flex items-end pb-2">
                <label className="inline-flex items-center gap-2 text-sm text-zinc-200 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={Boolean(editing.fulfilled)}
                    onChange={(e) => setEditing({ ...editing, fulfilled: e.target.checked })}
                    className="rounded border-zinc-600 bg-[#0b0d12] text-amber-500"
                  />
                  Conseguida
                </label>
              </div>
            </div>

            <div>
              <label className="block text-xs text-zinc-400 mb-1">Notas</label>
              <input
                type="text"
                value={editing.notes ?? ''}
                onChange={(e) => setEditing({ ...editing, notes: e.target.value || null })}
                placeholder="Formato, edición, año..."
                className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
              />
            </div>

            <div className="flex items-center justify-between gap-2 pt-2">
              <div>
                {editing.id && (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete({ id: editing.id!, label: editing.title ?? 'este buscado' })}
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

      {convertingWanted && (
        <MovieEntryEditModal
          entry={convertingWanted.entry}
          movies={movies}
          movieEntries={movieEntries}
          seriesEntries={seriesEntries}
          storageMedia={storageMedia}
          heading="Añadir a colección"
          onZoomCover={onZoomCover}
          onChange={(next) =>
            setConvertingWanted((prev) => (prev ? { ...prev, entry: next } : null))
          }
          onClose={() => setConvertingWanted(null)}
          onSaved={async () => {
            await mutateOfflineFirst('wanted_items', 'update', {
              recordId: convertingWanted.wanted.id,
              payload: { fulfilled: true },
            });
            setConvertingWanted(null);
          }}
        />
      )}

      {confirmDelete && (
        <ConfirmDeleteModal
          title={confirmDelete.label}
          onCancel={() => setConfirmDelete(null)}
          onConfirm={async () => {
            await mutateOfflineFirst('wanted_items', 'delete', { recordId: confirmDelete.id });
            setConfirmDelete(null);
            setEditing(null);
          }}
        />
      )}
    </div>
  );
};
