import React, { useMemo, useState } from 'react';
import { Download, ShoppingBag, CheckCircle2, Plus, Trash2, Search, ArrowRightCircle } from 'lucide-react';
import type { MovieRow, WantedItemRow } from '../db/localDb';
import { mutateOfflineFirst } from '../services/syncService';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';

interface Props {
  wantedItems: WantedItemRow[];
  movies: MovieRow[];
  showDbIds?: boolean;
  subTabParam?: string;
  onChangeSubTab?: (sub: string) => void;
}

export const WantedView: React.FC<Props> = ({
  wantedItems,
  movies,
  showDbIds = false,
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
  const [confirmDelete, setConfirmDelete] = useState<{ id: number; label: string } | null>(null);

  const counts = useMemo(() => ({
    download: wantedItems.filter((w) => !w.fulfilled && w.wantedType === 'download').length,
    buy: wantedItems.filter((w) => !w.fulfilled && w.wantedType === 'buy').length,
    fulfilled: wantedItems.filter((w) => w.fulfilled).length,
  }), [wantedItems]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return wantedItems.filter((w) => {
      if (tab === 'fulfilled') {
        if (!w.fulfilled) return false;
      } else {
        if (w.fulfilled || w.wantedType !== tab) return false;
      }
      if (q) {
        return `${w.title} ${w.notes ?? ''}`.toLowerCase().includes(q);
      }
      return true;
    });
  }, [wantedItems, tab, search]);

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

  async function convertToCollection(w: WantedItemRow) {
    if (w.movieId) {
      await mutateOfflineFirst('movie_entries', 'create', {
        payload: {
          movieId: w.movieId,
          format: w.wantedType === 'buy' ? 'Blu-ray' : 'digital',
          acquiredAt: new Date().toISOString().slice(0, 10),
          owner: 'Familia',
        },
      });
    }
    await mutateOfflineFirst('wanted_items', 'update', {
      recordId: w.id,
      payload: { fulfilled: true },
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
          className="w-full pl-9 pr-3 py-2 bg-[#131720] border border-[#232938] rounded-lg text-sm"
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
        {filtered.map((w) => (
          <div
            key={w.id}
            className="bg-[#131720] border border-[#232938] rounded-xl p-3 flex items-center justify-between gap-2"
          >
            <div className="min-w-0">
              <div className={`font-medium text-sm truncate flex items-center gap-1.5 ${w.fulfilled ? 'line-through text-zinc-500' : 'text-zinc-100'}`}>
                <span className="truncate">{w.title}</span>
                {showDbIds && (
                  <span className="text-[10px] font-mono text-zinc-500 shrink-0">#{w.id}</span>
                )}
              </div>
              {w.notes && <div className="text-xs text-zinc-400 truncate">{w.notes}</div>}
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {!w.fulfilled && w.movieId && (
                <button
                  onClick={() => convertToCollection(w)}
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
                onClick={() => setConfirmDelete({ id: w.id, label: w.title })}
                className="p-1.5 text-zinc-500 hover:text-rose-400 rounded-md"
                title="Eliminar"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        ))}
      </div>

      {confirmDelete && (
        <ConfirmDeleteModal
          title={confirmDelete.label}
          onCancel={() => setConfirmDelete(null)}
          onConfirm={async () => {
            await mutateOfflineFirst('wanted_items', 'delete', { recordId: confirmDelete.id });
            setConfirmDelete(null);
          }}
        />
      )}
    </div>
  );
};
