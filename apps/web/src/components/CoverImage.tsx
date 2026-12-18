import React, { useEffect, useState } from 'react';
import { getCoverSrc } from '../services/syncService';

interface Props {
  kind: 'movie' | 'series' | 'movie-entry' | 'series-entry';
  recordId: number;
  url?: string | null;
  alt: string;
  className?: string;
  onResolvedSrc?: (src: string) => void;
}

/**
 * 3-stage image loader matching GameVault's fallback state machine:
 * 1) Local WebP proxy (/api/covers/:kind/:id?u=...)
 * 2) Direct remote URL fallback on error
 * 3) Render nothing cleanly if both fail (resetting when url changes)
 */
export const CoverImage: React.FC<Props> = ({
  kind,
  recordId,
  url,
  alt,
  className = '',
  onResolvedSrc,
}) => {
  const [useDirectFallback, setUseDirectFallback] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setUseDirectFallback(false);
    setImgFailed(false);
  }, [url, recordId]);

  const trimmed = url?.trim() ?? '';
  if (!trimmed || imgFailed) return null;

  const proxySrc = getCoverSrc(kind, recordId, trimmed);
  const src =
    useDirectFallback || trimmed.startsWith('/api/') || trimmed.startsWith('data:') || recordId <= 0
      ? proxySrc
      : proxySrc;

  const activeSrc = useDirectFallback ? trimmed : src;
  if (!activeSrc) return null;

  return (
    <img
      src={activeSrc}
      alt={alt}
      loading="lazy"
      decoding="async"
      onLoad={() => onResolvedSrc?.(activeSrc)}
      onError={() => {
        if (!useDirectFallback && !trimmed.startsWith('/api/') && !trimmed.startsWith('data:')) {
          setUseDirectFallback(true);
        } else {
          setImgFailed(true);
        }
      }}
      className={className}
    />
  );
};
