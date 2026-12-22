import React from 'react';
import { Bookmark, CheckCircle2, PlayCircle } from 'lucide-react';
import type { WatchlistStatus } from '@movies-db/shared';

interface Props {
  status?: WatchlistStatus | null;
  className?: string;
}

export const WatchStatusIcon: React.FC<Props> = ({ status, className = 'w-3.5 h-3.5' }) => {
  if (status === 'watched') {
    return (
      <span className="inline-flex items-center text-emerald-400 shrink-0" title="Vista">
        <CheckCircle2 className={className} />
      </span>
    );
  }
  if (status === 'watching') {
    return (
      <span className="inline-flex items-center text-sky-400 shrink-0" title="Viendo">
        <PlayCircle className={className} />
      </span>
    );
  }
  if (status === 'to_watch') {
    return (
      <span className="inline-flex items-center text-amber-400 shrink-0" title="Pendiente">
        <Bookmark className={className} />
      </span>
    );
  }
  return null;
};
