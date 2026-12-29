/**
 * Util murni untuk tautan referensi ide: parsing, nama sumber, thumbnail yang
 * bisa diturunkan langsung dari URL, dan pengelompokan daftar ide.
 */

import { optimizedImageUrl } from '@/modules/launch/paten/utils/cloudinary';

const IMAGE_EXTENSION = /\.(avif|bmp|gif|jpe?g|png|webp)$/i;

export function parseUrl(value: string | null | undefined): URL | null {
  if (!value) return null;
  try {
    const url = new URL(value.trim());
    return url.protocol === 'http:' || url.protocol === 'https:' ? url : null;
  } catch {
    return null;
  }
}

/** Ambil semua tautan dari teks tempelan (dipisah spasi atau baris). */
export function extractLinks(text: string): string[] {
  const found = text
    .split(/\s+/)
    .map(part => part.replace(/[,;]+$/, ''))
    .map(part => (/^www\./i.test(part) ? `https://${part}` : part))
    .filter(part => parseUrl(part) !== null);
  return [...new Set(found)];
}

const SOURCES: Array<[RegExp, string]> = [
  [/(^|\.)tiktok\.com$/, 'TikTok'],
  [/(^|\.)instagram\.com$/, 'Instagram'],
  [/(^|\.)threads\.(com|net)$/, 'Threads'],
  [/(^|\.)(youtube\.com|youtu\.be)$/, 'YouTube'],
  [/(^|\.)(x|twitter)\.com$/, 'X'],
  [/(^|\.)(facebook\.com|fb\.watch)$/, 'Facebook'],
  [/(^|\.)weixin\.qq\.com$/, 'WeChat'],
  [/(^|\.)(pinterest\.[a-z.]+|pin\.it)$/, 'Pinterest'],
  [/(^|\.)shopee\.[a-z.]+$/, 'Shopee'],
  [/(^|\.)tokopedia\.com$/, 'Tokopedia'],
  [/^drive\.google\.com$/, 'Google Drive'],
];

export function sourceLabel(value: string | null | undefined): string {
  const host = parseUrl(value)?.hostname.replace(/^www\./, '') ?? '';
  if (!host) return 'Tanpa referensi';
  return SOURCES.find(([pattern]) => pattern.test(host))?.[1] ?? host;
}

function youtubeId(url: URL): string | null {
  const host = url.hostname.replace(/^(www|m)\./, '');
  if (host === 'youtu.be') return url.pathname.slice(1).split('/')[0] || null;
  if (host !== 'youtube.com') return null;
  if (url.pathname === '/watch') return url.searchParams.get('v');
  return url.pathname.match(/^\/(shorts|embed)\/([^/]+)/)?.[2] ?? null;
}

/** Thumbnail yang bisa diturunkan dari URL saja; null bila perlu pratinjau server. */
export function directThumbnail(value: string | null | undefined): string | null {
  const url = parseUrl(value);
  if (!url) return null;
  if (IMAGE_EXTENSION.test(url.pathname)) return url.href;
  if (url.hostname === 'res.cloudinary.com' && url.pathname.includes('/image/upload/')) {
    return optimizedImageUrl(url.href, 600);
  }

  const video = youtubeId(url);
  if (video && /^[\w-]{6,20}$/.test(video)) return `https://img.youtube.com/vi/${video}/hqdefault.jpg`;

  if (url.hostname === 'drive.google.com') {
    const id = url.pathname.match(/\/file\/d\/([\w-]+)/)?.[1];
    if (id) return `https://drive.google.com/thumbnail?id=${id}&sz=w600`;
  }
  return null;
}

export type IdeaGrouping = 'status' | 'theme' | 'platform' | 'unit' | 'source' | 'none';

export const ideaGroupings: Record<IdeaGrouping, string> = {
  status: 'Status antrean',
  theme: 'Tema / Gaya Video',
  platform: 'Platform',
  unit: 'Unit bisnis',
  source: 'Sumber referensi',
  none: 'Tanpa kelompok',
};

export type GroupableIdea = {
  platform: string;
  queue_state: string;
  business_unit_id?: string | null;
  content_theme?: string | null;
  reference_urls?: string[] | null;
  task?: unknown;
};

export type IdeaGroup<T> = { key: string; label: string; items: T[] };

const STATUS_ORDER = ['ready', 'candidate', 'task', 'parked'];
const STATUS_LABELS: Record<string, string> = {
  ready: 'Siap dikerjakan',
  candidate: 'Perlu ditinjau',
  task: 'Sudah jadi tugas',
  parked: 'Ditunda',
};

/** Status yang ditampilkan: ide yang sudah punya tugas dipisah dari antreannya. */
export function ideaStatusKey(idea: GroupableIdea): string {
  return idea.task ? 'task' : idea.queue_state;
}

export function groupIdeas<T extends GroupableIdea>(
  ideas: T[],
  grouping: IdeaGrouping,
  labels: { platform: (platform: string) => string; unit: (id: string | null) => string },
): IdeaGroup<T>[] {
  if (grouping === 'none') return ideas.length ? [{ key: 'all', label: 'Semua ide', items: ideas }] : [];

  const groups = new Map<string, IdeaGroup<T>>();
  for (const idea of ideas) {
    let key: string;
    let label: string;
    if (grouping === 'status') {
      key = ideaStatusKey(idea);
      label = STATUS_LABELS[key] ?? key;
    } else if (grouping === 'theme') {
      label = idea.content_theme?.trim() || 'Tanpa tema';
      key = label.toLowerCase();
    } else if (grouping === 'platform') {
      key = idea.platform;
      label = labels.platform(idea.platform);
    } else if (grouping === 'unit') {
      key = idea.business_unit_id ?? '';
      label = labels.unit(idea.business_unit_id ?? null);
    } else {
      label = sourceLabel(idea.reference_urls?.[0]);
      key = label;
    }
    const group = groups.get(key);
    if (group) group.items.push(idea);
    else groups.set(key, { key, label, items: [idea] });
  }

  const result = [...groups.values()];
  if (grouping === 'status') {
    return result.sort((a, b) => STATUS_ORDER.indexOf(a.key) - STATUS_ORDER.indexOf(b.key));
  }
  return result.sort((a, b) => b.items.length - a.items.length || a.label.localeCompare(b.label, 'id'));
}
