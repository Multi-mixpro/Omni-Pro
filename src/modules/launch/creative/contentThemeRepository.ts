import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export type ThemeColor = 'indigo' | 'emerald' | 'amber' | 'rose' | 'sky' | 'violet' | 'teal' | 'slate';
export type ThemeRenderMode = 'bakso_ujo_stealth' | 'alur_film' | 'edukasi_3d' | 'motivasi_story';

export interface ContentTheme {
  id: string;
  business_unit_id: string | null;
  name: string;
  color: ThemeColor;
  ai_prompt_hint: string;
  default_mode: ThemeRenderMode;
  sort_order: number;
  is_active: boolean;
  updated_at?: string;
}

export const THEME_COLOR_LABELS: Record<ThemeColor, string> = {
  indigo: 'Indigo',
  rose: 'Merah / Rose',
  amber: 'Kuning / Amber',
  emerald: 'Hijau / Emerald',
  teal: 'Teal',
  sky: 'Biru Langit',
  violet: 'Ungu / Violet',
  slate: 'Abu Netral',
};

export const THEME_COLOR_BADGE: Record<ThemeColor, string> = {
  indigo: 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-500/15 dark:text-indigo-200 dark:border-indigo-500/30',
  rose: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-200 dark:border-rose-500/30',
  amber: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-200 dark:border-amber-500/30',
  emerald: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-200 dark:border-emerald-500/30',
  teal: 'bg-teal-50 text-teal-800 border-teal-200 dark:bg-teal-500/15 dark:text-teal-200 dark:border-teal-500/30',
  sky: 'bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-500/15 dark:text-sky-200 dark:border-sky-500/30',
  violet: 'bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-500/15 dark:text-violet-200 dark:border-violet-500/30',
  slate: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
};

export const THEME_RENDER_MODES: Record<ThemeRenderMode, string> = {
  bakso_ujo_stealth: 'Hook Prank Stealth / Promo',
  alur_film: 'Alur Film / Storytelling',
  edukasi_3d: 'Edukasi / Detail Produk',
  motivasi_story: 'Motivasi / POV Outlet',
};

export const DEFAULT_CONTENT_THEMES: ContentTheme[] = [
  {
    id: 'default-stealth',
    business_unit_id: null,
    name: 'Hook Prank Stealth (Zero-Telegraph)',
    color: 'rose',
    ai_prompt_hint: 'Bangun cerita serius/penasaran lalu potong langsung ke twist produk tanpa kalimat transisi.',
    default_mode: 'bakso_ujo_stealth',
    sort_order: 10,
    is_active: true,
  },
  {
    id: 'default-food-review',
    business_unit_id: null,
    name: 'Review Makanan / Food Vlogger',
    color: 'amber',
    ai_prompt_hint: 'Fokus close-up tekstur makanan, kuah/sambal, ekspresi jujur, dan lokasi/harga jelas.',
    default_mode: 'bakso_ujo_stealth',
    sort_order: 20,
    is_active: true,
  },
  {
    id: 'default-pov-outlet',
    business_unit_id: null,
    name: 'POV & Suasana Outlet / Keluarga',
    color: 'emerald',
    ai_prompt_hint: 'Tampilkan suasana hangat outlet, pelayanan cepat, dan momen makan bersama.',
    default_mode: 'motivasi_story',
    sort_order: 30,
    is_active: true,
  },
  {
    id: 'default-bts-pola',
    business_unit_id: null,
    name: 'BTS Pola, Bahan & Jahitan Apparel',
    color: 'teal',
    ai_prompt_hint: 'Tunjukkan detail gramasi kain, kerapian jahitan, pola potongan, dan QC produksi.',
    default_mode: 'edukasi_3d',
    sort_order: 40,
    is_active: true,
  },
  {
    id: 'default-lookbook',
    business_unit_id: null,
    name: 'Showcase Fitting Model & Lookbook',
    color: 'indigo',
    ai_prompt_hint: 'Highlight siluet fit di badan, styling mix-and-match, dan detail warna/ukuran.',
    default_mode: 'alur_film',
    sort_order: 50,
    is_active: true,
  },
  {
    id: 'default-launch-cta',
    business_unit_id: null,
    name: 'Launch Produk & Promo CTA',
    color: 'violet',
    ai_prompt_hint: 'Hook masalah audiens, tunjukkan solusi produk, penawaran terbatas, dan CTA jelas.',
    default_mode: 'bakso_ujo_stealth',
    sort_order: 60,
    is_active: true,
  },
  {
    id: 'default-alur-film',
    business_unit_id: null,
    name: 'Alur Film Ringkas (Murni)',
    color: 'sky',
    ai_prompt_hint: 'Ceritakan premis film yang bikin penasaran dalam 35-55 detik dengan tempo cepat.',
    default_mode: 'alur_film',
    sort_order: 70,
    is_active: true,
  },
  {
    id: 'default-edukasi',
    business_unit_id: null,
    name: 'Edukasi 3D / Sains & Fakta',
    color: 'emerald',
    ai_prompt_hint: 'Buka dengan fakta mengejutkan dan jelaskan dalam 3 poin visual yang mudah dicerna.',
    default_mode: 'edukasi_3d',
    sort_order: 80,
    is_active: true,
  },
  {
    id: 'default-motivasi',
    business_unit_id: null,
    name: 'Motivasi & Renungan',
    color: 'slate',
    ai_prompt_hint: 'Narasi hangat dan tenang tentang realita sehari-hari dengan pesan reflektif.',
    default_mode: 'motivasi_story',
    sort_order: 90,
    is_active: true,
  },
];

const LOCAL_THEMES_KEY = 'mix_pro_content_themes_v1';
const LOCAL_IDEA_THEMES_KEY = 'mix_pro_idea_themes_v1';

function isMissingTableOrColumn(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const code = 'code' in error ? String((error as { code?: string }).code ?? '') : '';
  const msg = 'message' in error ? String((error as { message?: string }).message ?? '') : '';
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    code === 'PGRST204' ||
    code === '42703' ||
    /does not exist|schema cache/i.test(msg)
  );
}

function readLocalThemes(): ContentTheme[] {
  try {
    const raw = localStorage.getItem(LOCAL_THEMES_KEY);
    if (!raw) return DEFAULT_CONTENT_THEMES;
    const parsed = JSON.parse(raw) as ContentTheme[];
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_CONTENT_THEMES;
  } catch {
    return DEFAULT_CONTENT_THEMES;
  }
}

function writeLocalThemes(rows: ContentTheme[]) {
  try {
    localStorage.setItem(LOCAL_THEMES_KEY, JSON.stringify(rows));
  } catch {
    /* ignore */
  }
}

export function getIdeaLocalTheme(ideaId?: string | null): string {
  if (!ideaId) return '';
  try {
    const raw = localStorage.getItem(LOCAL_IDEA_THEMES_KEY);
    if (!raw) return '';
    const map = JSON.parse(raw) as Record<string, string>;
    return map[ideaId] ?? '';
  } catch {
    return '';
  }
}

export function setIdeaLocalTheme(ideaId: string, theme: string | null | undefined) {
  if (!ideaId) return;
  try {
    const raw = localStorage.getItem(LOCAL_IDEA_THEMES_KEY);
    const map = (raw ? JSON.parse(raw) : {}) as Record<string, string>;
    const cleaned = (theme ?? '').trim();
    if (cleaned) map[ideaId] = cleaned;
    else delete map[ideaId];
    localStorage.setItem(LOCAL_IDEA_THEMES_KEY, JSON.stringify(map));
  } catch {
    /* ignore */
  }
}

function filterThemesByUnit(rows: ContentTheme[], unit?: string | null): ContentTheme[] {
  const active = rows.filter((r) => r.is_active !== false);
  if (!unit || unit === 'all' || unit === 'unassigned') return active;
  return active.filter((r) => !r.business_unit_id || r.business_unit_id === unit);
}

export async function listContentThemes(unit?: string | null, signal?: AbortSignal): Promise<ContentTheme[]> {
  let query = supabase
    .from('creative_content_themes')
    .select('id,business_unit_id,name,color,ai_prompt_hint,default_mode,sort_order,is_active,updated_at')
    .eq('is_active', true)
    .order('sort_order', { ascending: true })
    .order('name', { ascending: true });
  if (signal) query = query.abortSignal(signal);

  const { data, error } = await query;
  if (error) {
    if (isMissingTableOrColumn(error)) {
      return filterThemesByUnit(readLocalThemes(), unit);
    }
    throw error;
  }
  const rows = (data ?? []) as ContentTheme[];
  if (rows.length === 0) {
    return filterThemesByUnit(readLocalThemes(), unit);
  }
  return filterThemesByUnit(rows, unit);
}

export interface SaveContentThemeDraft {
  name: string;
  business_unit_id: string | null;
  color: ThemeColor;
  ai_prompt_hint: string;
  default_mode: ThemeRenderMode;
  sort_order?: number;
}

export async function saveContentTheme(draft: SaveContentThemeDraft, existingId?: string): Promise<ContentTheme> {
  const cleanName = draft.name.trim();
  if (!cleanName || cleanName.length > 80) {
    throw new Error('Nama tema wajib diisi (1–80 karakter).');
  }
  const payload = {
    name: cleanName,
    business_unit_id: draft.business_unit_id || null,
    color: draft.color || 'indigo',
    ai_prompt_hint: (draft.ai_prompt_hint ?? '').trim().slice(0, 500),
    default_mode: draft.default_mode || 'bakso_ujo_stealth',
    sort_order: draft.sort_order ?? 100,
    is_active: true,
  };

  const isLocalId = existingId?.startsWith('default-') || existingId?.startsWith('local-');

  if (existingId && !isLocalId) {
    const { data, error } = await supabase
      .from('creative_content_themes')
      .update(payload)
      .eq('id', existingId)
      .select('id,business_unit_id,name,color,ai_prompt_hint,default_mode,sort_order,is_active,updated_at')
      .maybeSingle();
    if (!error && data) return data as ContentTheme;
    if (error && !isMissingTableOrColumn(error)) {
      if (error.code === '23505') throw new Error('Nama tema ini sudah ada pada unit bisnis tersebut.');
      throw error;
    }
  } else {
    const { data, error } = await supabase
      .from('creative_content_themes')
      .insert(payload)
      .select('id,business_unit_id,name,color,ai_prompt_hint,default_mode,sort_order,is_active,updated_at')
      .maybeSingle();
    if (!error && data) return data as ContentTheme;
    if (error && !isMissingTableOrColumn(error)) {
      if (error.code === '23505') throw new Error('Nama tema ini sudah ada pada unit bisnis tersebut.');
      throw error;
    }
  }

  // Fallback localStorage (zero-downtime sebelum migrasi SQL dijalankan)
  const local = [...readLocalThemes()];
  const duplicate = local.find(
    (item) =>
      item.id !== existingId &&
      (item.business_unit_id ?? null) === payload.business_unit_id &&
      item.name.trim().toLowerCase() === cleanName.toLowerCase(),
  );
  if (duplicate) {
    throw new Error('Nama tema ini sudah ada pada unit bisnis tersebut.');
  }
  const saved: ContentTheme = {
    id: existingId || `local-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    ...payload,
    updated_at: new Date().toISOString(),
  };
  const idx = local.findIndex((item) => item.id === existingId);
  if (idx >= 0) local[idx] = saved;
  else local.push(saved);
  writeLocalThemes(local);
  return saved;
}

export async function deleteContentTheme(id: string): Promise<void> {
  const isLocalId = id.startsWith('default-') || id.startsWith('local-');
  if (!isLocalId) {
    const { error } = await supabase.from('creative_content_themes').delete().eq('id', id);
    if (!error) return;
    if (!isMissingTableOrColumn(error)) throw error;
  }
  const local = readLocalThemes().filter((item) => item.id !== id);
  writeLocalThemes(local);
}

export function getThemeBadgeClass(themeName: string | null | undefined, themes?: ContentTheme[]): string {
  if (!themeName) return THEME_COLOR_BADGE.slate;
  const normalized = themeName.trim().toLowerCase();
  const matched = themes?.find((t) => t.name.trim().toLowerCase() === normalized);
  if (matched) return THEME_COLOR_BADGE[matched.color] ?? THEME_COLOR_BADGE.indigo;
  if (/prank|stealth|hook/i.test(normalized)) return THEME_COLOR_BADGE.rose;
  if (/review|makan|kuliner|food/i.test(normalized)) return THEME_COLOR_BADGE.amber;
  if (/pola|bahan|jahit|bts|apparel/i.test(normalized)) return THEME_COLOR_BADGE.teal;
  if (/edukasi|sains|fakta|pov/i.test(normalized)) return THEME_COLOR_BADGE.emerald;
  if (/film|alur|story/i.test(normalized)) return THEME_COLOR_BADGE.sky;
  if (/launch|promo|sale/i.test(normalized)) return THEME_COLOR_BADGE.violet;
  return THEME_COLOR_BADGE.indigo;
}

export function useContentThemes(unit?: string | null) {
  return useQuery({
    queryKey: ['creative', 'content-themes', unit ?? 'all'],
    queryFn: ({ signal }) => listContentThemes(unit, signal),
    staleTime: 60_000,
  });
}
