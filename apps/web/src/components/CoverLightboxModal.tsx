import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import { useLockBodyScroll } from '../hooks/useLockBodyScroll';
import { useModalHistory } from '../hooks/useModalHistory';

interface Props {
  url: string;
  title: string;
  onClose: () => void;
}

export const CoverLightboxModal: React.FC<Props> = ({ url, title, onClose }) => {
  useLockBodyScroll(true);
  useModalHistory(true, onClose);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[60] bg-black/85 backdrop-blur-sm flex flex-col items-center justify-center p-4 gap-3"
    >
      <button
        type="button"
        onClick={onClose}
        className="absolute top-4 right-4 p-2 rounded-full bg-[#131720]/90 border border-[#2b3347] text-zinc-300 hover:text-white hover:border-amber-500/50 transition"
        title="Cerrar"
      >
        <X className="w-5 h-5" />
      </button>

      <div
        onClick={(e) => e.stopPropagation()}
        className="flex flex-col items-center gap-3 max-w-2xl w-full"
      >
        <img
          src={url}
          alt={title}
          className="max-h-[82vh] max-w-full object-contain rounded-xl shadow-2xl border border-[#2b3347] bg-[#0b0d12]"
        />
        <p className="text-sm font-medium text-zinc-200 text-center px-3 py-1.5 rounded-lg bg-[#131720]/90 border border-[#232938]">
          {title}
        </p>
      </div>
    </div>
  );
};
