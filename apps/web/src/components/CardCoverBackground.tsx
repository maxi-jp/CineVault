import React from 'react';

interface Props {
  src: string | null;
}

export const CardCoverBackground: React.FC<Props> = ({ src }) => {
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
