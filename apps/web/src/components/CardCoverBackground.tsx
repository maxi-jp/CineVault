import React from 'react';
import { CoverImage } from './CoverImage';

interface Props {
  src?: string | null;
  kind?: 'movie' | 'series' | 'movie-entry' | 'series-entry';
  recordId?: number;
  url?: string | null;
}

export const CardCoverBackground: React.FC<Props> = ({ src, kind, recordId, url }) => {
  if (kind && recordId && url) {
    return (
      <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-xl">
        <CoverImage
          kind={kind}
          recordId={recordId}
          url={url}
          alt=""
          className="h-full w-full object-cover object-center opacity-25 blur-[2px] scale-105"
        />
        <div className="absolute inset-0 bg-[#131720]/70" />
      </div>
    );
  }
  if (!src) return null;
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-xl">
      <img
        src={src}
        alt=""
        loading="lazy"
        className="h-full w-full object-cover object-center opacity-25 blur-[2px] scale-105"
      />
      <div className="absolute inset-0 bg-[#131720]/70" />
    </div>
  );
};
