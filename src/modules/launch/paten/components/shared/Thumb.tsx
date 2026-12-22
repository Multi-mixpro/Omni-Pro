/**
 * Thumbnail seragam: gambar bila ada, ubin inisial bila tidak ada atau gagal.
 * Menggantikan ikon "gambar rusak" bawaan browser di seluruh daftar.
 */

import React, { useEffect, useState } from 'react';
import { ImageOff } from 'lucide-react';
import { optimizedImageUrl } from '../../utils/cloudinary';

interface ThumbProps {
  src?: string | null;
  alt: string;
  /** Teks untuk ubin pengganti, mis. nama artikel. */
  label?: string;
  width?: number;
  className?: string;
  fit?: 'cover' | 'contain';
}

const TILE_TONES = [
  'bg-teal-50 text-teal-700',
  'bg-violet-50 text-violet-700',
  'bg-amber-50 text-amber-700',
  'bg-sky-50 text-sky-700',
  'bg-rose-50 text-rose-700',
  'bg-emerald-50 text-emerald-700',
];

function toneFor(text: string) {
  let hash = 0;
  for (let i = 0; i < text.length; i += 1) hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
  return TILE_TONES[hash % TILE_TONES.length];
}

export const Thumb: React.FC<ThumbProps> = ({ src, alt, label, width = 400, className = '', fit = 'cover' }) => {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);

  if (!src || failed) {
    const text = label || alt;
    return (
      <div role="img" aria-label={alt} className={`flex flex-col items-center justify-center gap-1 overflow-hidden ${toneFor(text)} ${className}`}>
        {width > 60 ? (
          <>
            <ImageOff className="h-5 w-5 opacity-60" />
            <span className="max-w-full truncate px-2 text-[10px] font-bold opacity-80">{text}</span>
          </>
        ) : (
          <span className="text-[11px] font-extrabold uppercase">{text.slice(0, 1)}</span>
        )}
      </div>
    );
  }

  return (
    <img
      src={optimizedImageUrl(src, width)}
      alt={alt}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${fit === 'contain' ? 'object-contain' : 'object-cover'} bg-slate-100 ${className}`}
    />
  );
};
