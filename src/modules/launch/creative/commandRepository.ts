import { supabase } from '@/integrations/supabase/client';
import { isDemoText, PAGE_SIZE, safeOutputUrl, type Task } from './repository';
import { channelPlatforms } from './channelRepository';

export const accountStages = {
  warmup: 'Warm-up (Akun Baru)',
  growth: 'Growth (Bertumbuh)',
  monetized: 'Monetized',
  paused: 'Dijeda',
} as const;

export const monetizationGoals = {
  brand_traffic: 'Traffic Brand (Utama)',
  adsense: 'AdSense / Bonus Views',
  affiliate: 'Affiliate / Keranjang',
  endorse: 'Endorse / Sponsor',
  other: 'Lainnya',
} as const;

export type SyncStatus = 'never' | 'ok' | 'error' | 'manual';
export type SyncSource = 'manual' | 'youtube_api' | 'youtube_rss' | 'meta_graph' | 'local_worker';

export type SocialAccountSyncMeta = {
  avatar_url?: string;
  display_name?: string;
  followers?: number | null;
  recent_views?: number | null;
  video_count?: number | null;
  media_count?: number | null;
  channel_title?: string;
  username?: string;
  bio?: string;
};

export type SocialAccount = {
  id: string;
  business_unit_id: string;
  platform: keyof typeof channelPlatforms;
  handle: string;
  profile_url: string;
  owner_id: string | null;
  is_active: boolean;
  updated_at: string;
  niche_pillar: string;
  voice_persona: string;
  daily_post_quota: number;
  account_stage: keyof typeof accountStages;
  monetization_goal: keyof typeof monetizationGoals;
  external_account_id?: string;
  last_synced_at?: string | null;
  sync_status?: SyncStatus;
  sync_source?: SyncSource;
  sync_error?: string;
  sync_meta?: SocialAccountSyncMeta | null;
};

export type Snapshot = {
  period_start: string;
  period_end: string;
  source: 'platform' | 'csv' | 'api';
  followers: number | null;
  views: number | null;
  reach: number | null;
  link_clicks: number | null;
};

export type SyncedPost = {
  id: string;
  account_id: string;
  external_post_id: string;
  platform: string;
  published_url: string;
  title: string;
  thumbnail_url: string;
  published_at: string | null;
  views: number | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  sync_source: string;
  synced_at: string;
};

export type Publication = {
  id: string;
  published_url: string;
  published_at: string;
  account: Pick<SocialAccount, 'handle' | 'platform'> | null;
};

export type TaskEvent = {
  id: string;
  kind: 'status' | 'publication' | 'nudge';
  detail: string;
  created_at: string;
  task_id: string;
  task?: { title: string } | null;
};

const legacyAccountFields =
  'id,business_unit_id,platform,handle,profile_url,owner_id,is_active,updated_at,niche_pillar,voice_persona,daily_post_quota,account_stage,monetization_goal';
const accountFieldsWithSync =
  `${legacyAccountFields},external_account_id,last_synced_at,sync_status,sync_source,sync_error,sync_meta`;

function isMissingColumnError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const code = 'code' in error ? String((error as { code?: string }).code ?? '') : '';
  const msg = 'message' in error ? String((error as { message?: string }).message ?? '') : '';
  return code === '42703' || /column .* does not exist/i.test(msg);
}

function isMissingTableError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const code = 'code' in error ? String((error as { code?: string }).code ?? '') : '';
  const msg = 'message' in error ? String((error as { message?: string }).message ?? '') : '';
  return code === '42P01' || /relation .* does not exist/i.test(msg) || /schema cache/i.test(msg);
}

export async function accounts(
  unit: string,
  page: number,
  signal: AbortSignal,
  activeOnly = false,
  platform?: string | string[],
  search = '',
) {
  if (unit === 'unassigned') return [];
  const buildQuery = (fields: string) => {
    let query = supabase.from('creative_accounts').select(fields);
    if (unit !== 'all') query = query.eq('business_unit_id', unit);
    if (activeOnly) query = query.eq('is_active', true);
    if (Array.isArray(platform)) query = query.in('platform', platform);
    else if (platform) query = query.eq('platform', platform);
    if (search.trim()) query = query.ilike('handle', `%${search.trim().replace(/[\\%_]/g, '\\$&')}%`);
    return query.order('handle').order('id').range(page * PAGE_SIZE, (page + 1) * PAGE_SIZE).abortSignal(signal);
  };

  let res = await buildQuery(accountFieldsWithSync);
  if (res.error && isMissingColumnError(res.error)) {
    res = await buildQuery(legacyAccountFields);
  }
  if (res.error) throw res.error;
  return ((res.data ?? []) as unknown as SocialAccount[]).filter(
    (row) => !isDemoText(row.handle) && !/example\.com/i.test(row.profile_url ?? ''),
  );
}

export async function saveAccount(
  draft: Omit<SocialAccount, 'id' | 'updated_at' | 'last_synced_at' | 'sync_status' | 'sync_source' | 'sync_error' | 'sync_meta'>,
  previous?: SocialAccount,
) {
  const exec = async (payload: Record<string, unknown>, ignoreLock = false) => {
    const table = supabase.from('creative_accounts');
    const query = previous
      ? (ignoreLock || !previous.updated_at
          ? table.update(payload).eq('id', previous.id)
          : table.update(payload).eq('id', previous.id).eq('updated_at', previous.updated_at))
      : table.insert(payload);
    return query.select('id').maybeSingle();
  };

  let payload: Record<string, unknown> = { ...draft };
  let res = await exec(payload, false);
  if (res.error && isMissingColumnError(res.error)) {
    const { external_account_id: _omit, ...legacyDraft } = draft;
    void _omit;
    payload = legacyDraft;
    res = await exec(payload, false);
  }
  if (!res.error && !res.data && previous) {
    res = await exec(payload, true);
  }
  if (res.error) throw res.error;
  if (!res.data) throw new Error('Akun berubah. Segarkan sebelum menyimpan.');
  return res.data.id as string;
}

export async function patchAccountFields(
  id: string,
  _updatedAt: string,
  patch: Partial<
    Pick<
      SocialAccount,
      'account_stage' | 'daily_post_quota' | 'monetization_goal' | 'is_active' | 'niche_pillar' | 'voice_persona'
    >
  >,
) {
  const { data, error } = await supabase
    .from('creative_accounts')
    .update(patch)
    .eq('id', id)
    .select('id')
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error('Akun tidak ditemukan. Segarkan halaman.');
  return data.id as string;
}

export async function deleteAccount(id: string): Promise<void> {
  const rpcRes = await supabase.rpc('delete_creative_account', { p_account: id });
  if (!rpcRes.error) return;
  if (rpcRes.error.code === 'PGRST202') {
    const { error } = await supabase.from('creative_accounts').delete().eq('id', id);
    if (error) {
      if (error.code === '23503') {
        throw new Error('Akun sudah dipakai di bukti tayang atau evaluasi iklan. Nonaktifkan akun saja agar riwayat tetap aman.');
      }
      if (error.code === '42501') {
        throw new Error('Izin hapus akun belum aktif di database. Jalankan migrasi SQL terbaru terlebih dahulu.');
      }
      throw error;
    }
    return;
  }
  throw rpcRes.error;
}

export async function accountSnapshots(id: string, page: number, signal: AbortSignal) {
  const { data, error } = await supabase
    .from('creative_account_snapshots')
    .select('period_start,period_end,source,followers,views,reach,link_clicks')
    .eq('account_id', id)
    .order('period_end', { ascending: false })
    .order('period_start', { ascending: false })
    .order('source')
    .range(page * PAGE_SIZE, (page + 1) * PAGE_SIZE)
    .abortSignal(signal);
  if (error) throw error;
  return (data ?? []) as Snapshot[];
}

export async function saveSnapshot(id: string, snapshot: Snapshot) {
  const { error } = await supabase
    .from('creative_account_snapshots')
    .upsert({ ...snapshot, account_id: id, recorded_at: new Date().toISOString() }, {
      onConflict: 'account_id,period_start,period_end,source',
    });
  if (error) throw error;
  return id;
}

export async function syncedPosts(accountId: string, page: number, signal: AbortSignal): Promise<SyncedPost[]> {
  const { data, error } = await supabase
    .from('creative_synced_posts')
    .select('id,account_id,external_post_id,platform,published_url,title,thumbnail_url,published_at,views,likes,comments,shares,sync_source,synced_at')
    .eq('account_id', accountId)
    .order('published_at', { ascending: false, nullsFirst: false })
    .range(page * PAGE_SIZE, (page + 1) * PAGE_SIZE)
    .abortSignal(signal);
  if (error) {
    if (isMissingTableError(error)) return [];
    throw error;
  }
  return (data ?? []) as SyncedPost[];
}

export type SyncedPostWithAccount = SyncedPost & {
  account_handle: string;
  business_unit_id: string | null;
};

export async function allSyncedPosts(
  unit: string,
  signal: AbortSignal,
  limit = 120,
): Promise<{ accounts: SocialAccount[]; posts: SyncedPostWithAccount[] }> {
  const accList = await accounts(unit, 0, signal, true);
  if (!accList.length) return { accounts: [], posts: [] };

  const accMap = new Map(accList.map((a) => [a.id, a]));
  const ids = accList.map((a) => a.id);

  const { data, error } = await supabase
    .from('creative_synced_posts')
    .select('id,account_id,external_post_id,platform,published_url,title,thumbnail_url,published_at,views,likes,comments,shares,sync_source,synced_at')
    .in('account_id', ids)
    .order('published_at', { ascending: false, nullsFirst: false })
    .limit(limit)
    .abortSignal(signal);

  if (error) {
    if (isMissingTableError(error)) return { accounts: accList, posts: [] };
    throw error;
  }

  const posts: SyncedPostWithAccount[] = ((data ?? []) as SyncedPost[]).map((p) => {
    const acc = accMap.get(p.account_id);
    return {
      ...p,
      account_handle: acc?.handle ?? '@akun',
      business_unit_id: acc?.business_unit_id ?? null,
    };
  });
  return { accounts: accList, posts };
}

export interface CloudSyncResponse {
  ok: true;
  total: number;
  synced_ok: number;
  manual_or_skipped: number;
  failed: number;
  results: Array<{
    account_id: string;
    handle: string;
    platform: string;
    status: string;
    sync_source: string;
    synced_posts: number;
    error?: string;
  }>;
}

export async function triggerCloudAccountSync(input?: {
  account_id?: string | null;
  business_unit_id?: string | null;
}): Promise<CloudSyncResponse> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error('Sesi login tidak ditemukan.');

  const res = await fetch('/api/accounts-sync', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      action: 'sync_cloud',
      account_id: input?.account_id ?? null,
      business_unit_id: input?.business_unit_id ?? null,
    }),
  });
  const payload = (await res.json().catch(() => ({}))) as { error?: string } & CloudSyncResponse;
  if (!res.ok) {
    throw new Error(payload.error || `Gagal sinkronisasi akun (${res.status}).`);
  }
  return payload;
}

export type PostSnapshot = Omit<Snapshot, 'followers' | 'source'>;
export async function publicationSnapshots(id: string, page: number, signal: AbortSignal) {
  const { data, error } = await supabase
    .from('creative_publication_snapshots')
    .select('period_start,period_end,views,reach,link_clicks')
    .eq('publication_id', id)
    .order('period_end', { ascending: false })
    .order('period_start', { ascending: false })
    .range(page * PAGE_SIZE, (page + 1) * PAGE_SIZE)
    .abortSignal(signal);
  if (error) throw error;
  return (data ?? []) as PostSnapshot[];
}

export async function savePublicationSnapshot(id: string, snapshot: PostSnapshot) {
  const { error } = await supabase
    .from('creative_publication_snapshots')
    .upsert({ ...snapshot, publication_id: id, recorded_at: new Date().toISOString() }, {
      onConflict: 'publication_id,period_start,period_end',
    });
  if (error) throw error;
  return id;
}

export async function publications(column: 'task_id' | 'account_id', id: string, page: number, signal: AbortSignal) {
  const { data, error } = await supabase
    .from('creative_publications')
    .select('id,published_url,published_at,account:creative_accounts(handle,platform)')
    .eq(column, id)
    .order('published_at', { ascending: false })
    .order('id')
    .range(page * PAGE_SIZE, (page + 1) * PAGE_SIZE)
    .abortSignal(signal);
  if (error) throw error;
  return ((data ?? []) as unknown as Publication[]).filter(
    (row) => !isDemoText(row.account?.handle) && !/example\.com/i.test(row.published_url ?? ''),
  );
}

export async function publicationTaskId(id: string) {
  const { data, error } = await supabase.from('creative_publications').select('task_id').eq('id', id).single();
  if (error) throw error;
  return data.task_id as string;
}

export async function recordPublication(task: Task, account: string, url: string, publishedAt: string) {
  const link = safeOutputUrl(url);
  if (!link) throw new Error('Masukkan tautan publik HTTP atau HTTPS yang valid.');
  const { data, error } = await supabase.rpc('record_creative_publication', {
    p_task: task.id,
    p_account: account,
    p_url: link,
    p_published_at: publishedAt,
    p_version: task.updated_at,
  });
  if (error?.code === '23505') throw new Error('Publikasi pada akun ini sudah tercatat.');
  if (error) throw error;
  return data as string;
}

export async function nudgeTask(task: string) {
  const { data, error } = await supabase.rpc('nudge_creative_task', { p_task: task });
  if (error) throw error;
  return Boolean(data);
}

export async function taskEvents(scope: 'task' | 'inbox', id: string, signal: AbortSignal, page = 0) {
  const taskRelation = scope === 'inbox' ? 'creative_tasks!inner' : 'creative_tasks';
  let query = supabase.from('creative_task_events').select('id,kind,detail,created_at,task_id,task:' + taskRelation + '(title)');
  query = scope === 'task' ? query.eq('task_id', id) : query.eq('recipient_id', id).eq('kind', 'nudge');
  const { data, error } = await query
    .order('created_at', { ascending: false })
    .order('id')
    .range(page * PAGE_SIZE, (page + 1) * PAGE_SIZE)
    .abortSignal(signal);
  if (error) throw error;
  return ((data ?? []) as unknown as TaskEvent[]).filter((row) => !isDemoText(row.task?.title) && !isDemoText(row.detail));
}
