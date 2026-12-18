import React from 'react';
import { Disc, Disc2, Disc3, FileVideo, Glasses } from 'lucide-react';

export function formatBadgeClass(format: string): string {
  const f = format.toLowerCase();
  if (f.includes('uhd') || f.includes('4k')) return 'bg-amber-500/20 text-amber-300 border-amber-500/40';
  if (f.includes('blu-ray 3d')) return 'bg-cyan-500/15 text-cyan-300 border-cyan-500/35';
  if (f.includes('blu-ray')) return 'bg-sky-500/15 text-sky-300 border-sky-500/35';
  if (f.includes('dvd')) return 'bg-violet-500/15 text-violet-300 border-violet-500/35';
  return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35';
}

export const FormatIcon: React.FC<{ format: string; className?: string }> = ({
  format,
  className = 'w-3 h-3 shrink-0',
}) => {
  const f = format.toLowerCase();
  if (f.includes('3d')) return <Glasses className={className} />;
  if (f.includes('uhd') || f.includes('4k')) return <Disc3 className={className} />;
  if (f.includes('blu-ray')) return <Disc2 className={className} />;
  if (f.includes('dvd')) return <Disc className={className} />;
  return <FileVideo className={className} />;
};
