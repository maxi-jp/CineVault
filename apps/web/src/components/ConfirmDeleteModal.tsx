import React from 'react';
import { Trash2, X } from 'lucide-react';
import { useLockBodyScroll } from '../hooks/useLockBodyScroll';
import { useModalHistory } from '../hooks/useModalHistory';

interface Props {
  title: string;
  description?: string;
  onCancel: () => void;
  onConfirm: () => void | Promise<void>;
}

export const ConfirmDeleteModal: React.FC<Props> = ({
  title,
  description = 'Esta acción no se puede deshacer.',
  onCancel,
  onConfirm,
}) => {
  useLockBodyScroll(true);
  useModalHistory(true, onCancel);

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-[#131720] border border-[#2b3347] rounded-2xl w-full max-w-sm p-5 space-y-4 text-sm shadow-xl">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5 text-rose-400">
            <div className="p-2 rounded-lg bg-rose-500/15 border border-rose-500/30">
              <Trash2 className="w-4 h-4" />
            </div>
            <h3 className="text-base font-semibold text-zinc-100">Confirmar borrado</h3>
          </div>
          <button type="button" onClick={onCancel} className="text-zinc-400 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-1">
          <p className="text-zinc-200">
            ¿Seguro que quieres eliminar <strong className="text-amber-300">{title}</strong>?
          </p>
          <p className="text-xs text-zinc-400">{description}</p>
        </div>

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 rounded-lg bg-zinc-800 text-zinc-300 hover:bg-zinc-700"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="px-4 py-2 rounded-lg bg-rose-600 text-white font-semibold hover:bg-rose-500"
          >
            Eliminar
          </button>
        </div>
      </div>
    </div>
  );
};
