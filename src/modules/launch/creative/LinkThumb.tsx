import { Link2, StickyNote } from 'lucide-react';
import { useLinkImage } from './linkPreview';
import { sourceLabel } from './references';

const TONES: Record<string, string> = {
  TikTok: 'bg-slate-100 text-slate-700',
  Instagram: 'bg-rose-50 text-rose-700',
  Threads: 'bg-violet-50 text-violet-700',
  YouTube: 'bg-red-50 text-red-700',
  WeChat: 'bg-emerald-50 text-emerald-700',
  Pinterest: 'bg-rose-50 text-rose-700',
  Shopee: 'bg-amber-50 text-amber-700',
  Tokopedia: 'bg-emerald-50 text-emerald-700',
};

/** Thumbnail tautan referensi; ubin berlabel sumber bila gambarnya tidak ada. */
export function LinkThumb({ url, className = '', compact = false, fit = 'cover' }: {
  url?: string;
  className?: string;
  compact?: boolean;
  fit?: 'cover' | 'contain';
}) {
  const { image, onError } = useLinkImage(url);

  if (!image) {
    const label = url ? sourceLabel(url) : 'Tanpa referensi';
    const Icon = url ? Link2 : StickyNote;
    return (
      <span role="img" aria-label={label} className={`flex flex-col items-center justify-center gap-1.5 overflow-hidden ${TONES[label] ?? 'bg-indigo-50 text-indigo-700'} ${className}`}>
        <Icon size={compact ? 16 : 24} aria-hidden="true" className="opacity-60" />
        {!compact && <span className="max-w-full truncate px-2 text-xs font-bold">{label}</span>}
      </span>
    );
  }

  return (
    <img
      src={image}
      alt={`Referensi ${sourceLabel(url)}`}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={onError}
      className={`${fit === 'contain' ? 'object-contain' : 'object-cover'} bg-slate-100 ${className}`}
    />
  );
}
