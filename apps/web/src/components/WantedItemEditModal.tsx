import React from 'react';
import { Check, X } from 'lucide-react';
import type { WantedItemRow } from '../db/localDb';
import { mutateOfflineFirst } from '../services/syncService';
import { useLockBodyScroll } from '../hooks/useLockBodyScroll';
import { useModalHistory } from '../hooks/useModalHistory';

interface Props {
  item: Partial<WantedItemRow>;
  onChange: (next: Partial<WantedItemRow>) => void;
  onClose: () => void;
}

export const WantedItemEditModal: React.FC<Props> = ({ item, onChange, onClose }) => {
  useLockBodyScroll(true);
  useModalHistory(true, onClose);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!item.title?.trim()) return;
    const payload = {
      mediaType: item.mediaType ?? 'movie',
      movieId: item.movieId ? Number(item.movieId) : null,
      seriesId: item.seriesId ? Number(item.seriesId) : null,
      title: item.title.trim(),
      wantedType: item.wantedType ?? 'download',
      fulfilled: Boolean(item.fulfilled),
      notes: item.notes?.trim() || null,
      addedAt: item.addedAt ?? new Date().toISOString().slice(0, 10),
    };
    if (item.id) {
      await mutateOfflineFirst('wanted_items', 'update', { recordId: item.id, payload });
    } else {
      await mutateOfflineFirst('wanted_items', 'create', { payload });
    }
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <form
        onSubmit={handleSave}
        className="bg-[#131720] border border-[#2b3347] rounded-2xl w-full max-w-lg p-5 space-y-3 text-sm max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-semibold text-amber-300">
            {item.id ? 'Editar buscado' : 'Nuevo buscado'}
          </h3>
          <button type="button" onClick={onClose}>
            <X className="w-5 h-5 text-zinc-400" />
          </button>
        </div>

        <div>
          <label className="block text-xs text-zinc-400 mb-1">Título</label>
          <input
            type="text"
            value={item.title ?? ''}
            onChange={(e) => onChange({ ...item, title: e.target.value })}
            className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
            required
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs text-zinc-400 mb-1">Tipo</label>
            <select
              value={item.wantedType ?? 'download'}
              onChange={(e) =>
                onChange({ ...item, wantedType: e.target.value as 'download' | 'buy' })
              }
              className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
            >
              <option value="download">Descargar</option>
              <option value="buy">Comprar</option>
            </select>
          </div>
          <div>
            <label className="block text-xs text-zinc-400 mb-1">Fecha</label>
            <input
              type="date"
              value={item.addedAt ?? ''}
              onChange={(e) => onChange({ ...item, addedAt: e.target.value || null })}
              className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs text-zinc-400 mb-1">Notas</label>
          <input
            type="text"
            value={item.notes ?? ''}
            onChange={(e) => onChange({ ...item, notes: e.target.value || null })}
            placeholder="Formato, edición, año..."
            className="w-full px-3 py-2 bg-[#0b0d12] border border-[#232938] rounded-lg"
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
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
      </form>
    </div>
  );
};
