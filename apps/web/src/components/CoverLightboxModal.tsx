import React, { useEffect, useState } from 'react';
import { ImageOff, X } from 'lucide-react';
import { useLockBodyScroll } from '../hooks/useLockBodyScroll';
import { useModalHistory } from '../hooks/useModalHistory';

interface Props {
  url: string;
  title: string;
  onClose: () => void;
}

function extractDirectFallback(src: string): string | null {
  try {
    const parsed = new URL(src, window.location.origin);
    if (!parsed.pathname.startsWith('/api/covers/')) return null;
    const direct = parsed.searchParams.get('u')?.trim();
    if (!direct || direct.startsWith('/api/') || direct.startsWith('data:')) return null;
    return direct;
  } catch {
    return null;
  }
}

export const CoverLightboxModal: React.FC<Props> = ({ url, title, onClose }) => {
  const [useDirectFallback, setUseDirectFallback] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  useLockBodyScroll(true);
  useModalHistory(true, onClose);

  useEffect(() => {
    setUseDirectFallback(false);
    setImgFailed(false);
  }, [url]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const directFallback = extractDirectFallback(url);
  const activeSrc = useDirectFallback && directFallback ? directFallback : url;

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
        {imgFailed ? (
          <div className="flex flex-col items-center justify-center gap-2 px-8 py-14 rounded-xl border border-[#2b3347] bg-[#131720] text-zinc-400">
            <ImageOff className="w-8 h-8 text-zinc-500" />
            <p className="text-sm text-center">No se pudo cargar la imagen</p>
          </div>
        ) : (
          <img
            src={activeSrc}
            alt={title}
            onError={() => {
              if (!useDirectFallback && directFallback) {
                setUseDirectFallback(true);
              } else {
                setImgFailed(true);
              }
            }}
            className="max-h-[82vh] max-w-full object-contain rounded-xl shadow-2xl border border-[#2b3347] bg-[#0b0d12]"
          />
        )}
        <p className="text-sm font-medium text-zinc-200 text-center px-3 py-1.5 rounded-lg bg-[#131720]/90 border border-[#232938]">
          {title}
        </p>
      </div>
    </div>
  );
};
