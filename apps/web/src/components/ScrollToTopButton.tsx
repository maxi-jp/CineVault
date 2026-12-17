import React, { useEffect, useState } from 'react';
import { ArrowUp } from 'lucide-react';

export const ScrollToTopButton: React.FC = () => {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const onScroll = () => setVisible(window.scrollY > 300);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  if (!visible) return null;

  return (
    <button
      type="button"
      onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
      title="Volver arriba"
      aria-label="Volver arriba"
      className="fixed bottom-5 right-5 z-40 p-3 rounded-full bg-[#131720]/90 border border-amber-500/45 text-amber-400 shadow-xl backdrop-blur-sm hover:bg-amber-500 hover:text-zinc-950 transition"
    >
      <ArrowUp className="w-5 h-5" />
    </button>
  );
};
