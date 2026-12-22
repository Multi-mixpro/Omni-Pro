/**
 * Gambar pratinjau untuk tautan referensi. Tautan yang gambarnya tidak bisa
 * diturunkan dari URL diminta ke /api/link-preview, dengan antrean kecil dan
 * cache sehari (URL gambar TikTok/Instagram kedaluwarsa dalam hitungan hari).
 */
import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { directThumbnail } from './references';

export interface LinkPreview {
  image: string | null;
  title: string | null;
}

const STORAGE_KEY = 'creative_link_preview_v1';
const TTL_MS = 24 * 60 * 60 * 1000;
const MAX_STORED = 300;
const MAX_PARALLEL = 3;
const EMPTY: LinkPreview = { image: null, title: null };

type Entry = LinkPreview & { at: number };

const memory = new Map<string, Entry>();
const inflight = new Map<string, Promise<LinkPreview>>();
const waiting: Array<() => void> = [];
let running = 0;
/** True bila endpoint tidak ada, misalnya `vite` lokal tanpa fungsi Vercel. */
let unavailable = false;

try {
  const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]') as Array<[string, Entry]>;
  for (const [url, entry] of stored) if (Date.now() - entry.at < TTL_MS) memory.set(url, entry);
} catch {
  // Cache rusak atau localStorage tidak tersedia: mulai kosong.
}

function persist() {
  try {
    const entries = [...memory].filter(([, entry]) => entry.image).slice(-MAX_STORED);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
  } catch {
    // Kuota penuh: cache cukup di memori.
  }
}

async function request(url: string): Promise<LinkPreview> {
  if (unavailable) return EMPTY;
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) return EMPTY;

  const response = await fetch('/api/link-preview', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ url }),
  });
  if (response.status === 404 || response.status === 405 || !response.headers.get('content-type')?.includes('json')) {
    unavailable = true;
    return EMPTY;
  }
  if (!response.ok) return EMPTY;
  const preview = (await response.json()) as LinkPreview;
  memory.set(url, { ...preview, at: Date.now() });
  persist();
  return preview;
}

export function getLinkPreview(url: string): Promise<LinkPreview> {
  const cached = memory.get(url);
  if (cached) return Promise.resolve(cached);
  const pending = inflight.get(url);
  if (pending) return pending;

  const promise = new Promise<LinkPreview>(resolve => {
    const run = () => {
      running += 1;
      void request(url)
        .catch(() => EMPTY)
        .then(preview => {
          running -= 1;
          inflight.delete(url);
          resolve(preview);
          waiting.shift()?.();
        });
    };
    if (running < MAX_PARALLEL) run();
    else waiting.push(run);
  });
  inflight.set(url, promise);
  return promise;
}

/** Gambar sebuah tautan: diturunkan dari URL, dari cache, atau dari server. */
export function useLinkImage(url: string | undefined) {
  const direct = directThumbnail(url);
  const [attempt, setAttempt] = useState(0);
  const [fetched, setFetched] = useState<{ url: string; image: string | null }>({ url: '', image: null });
  const [broken, setBroken] = useState('');

  useEffect(() => {
    if (direct || !url) return;
    let active = true;
    void getLinkPreview(url).then(preview => {
      if (active) setFetched({ url, image: preview.image });
    });
    return () => { active = false; };
  }, [url, direct, attempt]);

  const candidate = direct || (url ? (fetched.url === url ? fetched.image : memory.get(url)?.image) : null) || null;

  return {
    image: candidate === broken ? null : candidate,
    onError: () => {
      // URL gambar lama bisa sudah kedaluwarsa: ambil ulang sekali.
      if (!direct && url && attempt === 0) {
        memory.delete(url);
        setFetched({ url: '', image: null });
        setAttempt(1);
      } else {
        setBroken(candidate ?? '');
      }
    },
  };
}
