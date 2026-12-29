/**
 * Social Account Auto-Sync Engine (YouTube, Instagram, TikTok) — Rp 0 & Anti-Ban.
 *
 * Strategy:
 *  - YouTube: Official YouTube Data API v3 (10,000 units/day free) with 0-unit Atom RSS fallback.
 *  - Instagram: Official Meta Graph API v21 (owned Business/Creator accounts); safe manual guidance otherwise.
 *  - TikTok: Pushed from local residential Windows PC worker via POST /api/accounts-sync (action: push_worker).
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { getJakartaDateString } from './creativeAutomation.js';

export type SyncSource = 'manual' | 'youtube_api' | 'youtube_rss' | 'meta_graph' | 'local_worker';

export interface SyncedPostInput {
  external_post_id: string;
  published_url: string;
  title?: string;
  thumbnail_url?: string;
  published_at?: string | null;
  views?: number | null;
  likes?: number | null;
  comments?: number | null;
  shares?: number | null;
}

export interface AccountSyncPayload {
  syncSource: SyncSource;
  status: 'ok' | 'manual' | 'error';
  error?: string;
  resolvedExternalId?: string;
  followers?: number | null;
  views?: number | null;
  reach?: number | null;
  linkClicks?: number | null;
  posts?: SyncedPostInput[];
  meta?: Record<string, unknown>;
}

export interface SyncableAccountRow {
  id: string;
  business_unit_id: string;
  platform: string;
  handle: string;
  profile_url: string;
  external_account_id?: string | null;
}

const FETCH_TIMEOUT_MS = 7000;

async function fetchJsonWithTimeout<T>(url: string): Promise<{ ok: boolean; status: number; data: T | null }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json', 'User-Agent': 'MIX-PRO-Sync/1.0' },
    });
    const data = (await res.json().catch(() => null)) as T | null;
    return { ok: res.ok, status: res.status, data };
  } catch {
    return { ok: false, status: 0, data: null };
  } finally {
    clearTimeout(timer);
  }
}

async function fetchTextWithTimeout(url: string): Promise<{ ok: boolean; status: number; text: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/xml, text/xml, */*', 'User-Agent': 'MIX-PRO-Sync/1.0' },
    });
    const text = await res.text().catch(() => '');
    return { ok: res.ok, status: res.status, text };
  } catch {
    return { ok: false, status: 0, text: '' };
  } finally {
    clearTimeout(timer);
  }
}

/** Extract canonical platform video/post ID so auto-synced posts match creative_publications rows. */
export function extractMediaId(platform: string, rawUrl: string): string | null {
  try {
    const url = new URL(rawUrl.trim());
    const host = url.hostname.replace(/^(www|m)\./i, '').toLowerCase();
    const p = platform.toLowerCase();
    if (p === 'youtube' || host.includes('youtube.com') || host === 'youtu.be') {
      if (host === 'youtu.be') return url.pathname.slice(1).split('/')[0] || null;
      if (url.pathname === '/watch') return url.searchParams.get('v');
      return url.pathname.match(/^\/(shorts|embed|live)\/([^/?#]+)/)?.[2] ?? null;
    }
    if (p === 'tiktok' || host.includes('tiktok.com')) {
      return url.pathname.match(/\/(video|photo)\/(\d+)/)?.[2] ?? null;
    }
    if (p === 'instagram' || host.includes('instagram.com')) {
      return url.pathname.match(/^\/(reel|reels|p|tv)\/([^/?#]+)/)?.[2] ?? null;
    }
    return null;
  } catch {
    return null;
  }
}

export function extractYouTubeChannelRef(account: {
  external_account_id?: string | null;
  profile_url?: string | null;
  handle?: string | null;
}): { channelId: string | null; handle: string | null } {
  const ext = (account.external_account_id ?? '').trim();
  if (/^UC[\w-]{18,30}$/.test(ext)) {
    return { channelId: ext, handle: null };
  }

  const urlStr = (account.profile_url ?? '').trim();
  if (urlStr) {
    try {
      const parsed = new URL(urlStr);
      const idMatch = parsed.pathname.match(/\/channel\/(UC[\w-]{18,30})/);
      if (idMatch?.[1]) return { channelId: idMatch[1], handle: null };
      const handleMatch = parsed.pathname.match(/\/(@[^/?#]+)/);
      if (handleMatch?.[1]) return { channelId: null, handle: handleMatch[1] };
    } catch {
      /* ignore invalid URL */
    }
  }

  const cleanHandle = (account.handle ?? '').trim();
  if (/^UC[\w-]{18,30}$/.test(cleanHandle)) {
    return { channelId: cleanHandle, handle: null };
  }
  if (cleanHandle) {
    return { channelId: null, handle: cleanHandle.startsWith('@') ? cleanHandle : `@${cleanHandle.replace(/\s+/g, '')}` };
  }
  return { channelId: null, handle: null };
}

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();
}

/** 0-unit YouTube Atom RSS parser (feeds/videos.xml?channel_id=UC...). */
export function parseYouTubeRssXml(xml: string): SyncedPostInput[] {
  const entries = xml.match(/<entry>[\s\S]*?<\/entry>/g) ?? [];
  const posts: SyncedPostInput[] = [];
  for (const entry of entries.slice(0, 12)) {
    const videoId = entry.match(/<yt:videoId>([^<]+)<\/yt:videoId>/)?.[1]?.trim();
    if (!videoId) continue;
    const title = decodeXmlEntities(entry.match(/<title>([\s\S]*?)<\/title>/)?.[1] ?? '');
    const publishedAt = entry.match(/<published>([^<]+)<\/published>/)?.[1]?.trim() ?? null;
    const viewsRaw = entry.match(/<media:statistics[^>]*views="(\d+)"/)?.[1];
    const likesRaw = entry.match(/<media:starRating[^>]*count="(\d+)"/)?.[1];
    const thumb = entry.match(/<media:thumbnail[^>]*url="([^"]+)"/)?.[1] ?? `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`;
    posts.push({
      external_post_id: videoId,
      published_url: `https://www.youtube.com/watch?v=${videoId}`,
      title: title.slice(0, 200),
      thumbnail_url: thumb,
      published_at: publishedAt,
      views: viewsRaw ? Number(viewsRaw) : null,
      likes: likesRaw ? Number(likesRaw) : null,
    });
  }
  return posts;
}

export async function syncYouTubeAccount(account: SyncableAccountRow): Promise<AccountSyncPayload> {
  const apiKey = (process.env.YOUTUBE_API_KEY ?? '').trim();
  const ref = extractYouTubeChannelRef(account);

  // Path A: Official YouTube Data API v3 (10,000 units/day free)
  if (apiKey) {
    const queryParam = ref.channelId
      ? `id=${encodeURIComponent(ref.channelId)}`
      : ref.handle
        ? `forHandle=${encodeURIComponent(ref.handle)}`
        : null;

    if (!queryParam) {
      return {
        syncSource: 'manual',
        status: 'manual',
        error: 'Isi Channel ID (UC...) atau URL @handle YouTube pada akun ini.',
      };
    }

    const chUrl = `https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics,contentDetails&${queryParam}&key=${encodeURIComponent(apiKey)}`;
    const chRes = await fetchJsonWithTimeout<{
      items?: Array<{
        id: string;
        snippet?: { title?: string; customUrl?: string };
        statistics?: { subscriberCount?: string; viewCount?: string; videoCount?: string };
        contentDetails?: { relatedPlaylists?: { uploads?: string } };
      }>;
      error?: { message?: string };
    }>(chUrl);

    if (!chRes.ok || !chRes.data?.items?.length) {
      return {
        syncSource: 'youtube_api',
        status: 'error',
        error: chRes.data?.error?.message || `Channel YouTube tidak ditemukan (HTTP ${chRes.status}).`,
      };
    }

    const ch = chRes.data.items[0];
    const uploadsPlaylistId = ch.contentDetails?.relatedPlaylists?.uploads;
    const posts: SyncedPostInput[] = [];

    if (uploadsPlaylistId) {
      const plUrl = `https://www.googleapis.com/youtube/v3/playlistItems?part=snippet,contentDetails&maxResults=10&playlistId=${encodeURIComponent(uploadsPlaylistId)}&key=${encodeURIComponent(apiKey)}`;
      const plRes = await fetchJsonWithTimeout<{
        items?: Array<{
          contentDetails?: { videoId?: string; videoPublishedAt?: string };
          snippet?: { title?: string; thumbnails?: { high?: { url?: string }; default?: { url?: string } } };
        }>;
      }>(plUrl);

      const videoIds = (plRes.data?.items ?? [])
        .map((it) => it.contentDetails?.videoId)
        .filter((id): id is string => Boolean(id));

      const statsMap = new Map<string, { views: number | null; likes: number | null; comments: number | null }>();
      if (videoIds.length) {
        const vUrl = `https://www.googleapis.com/youtube/v3/videos?part=statistics&id=${encodeURIComponent(videoIds.join(','))}&key=${encodeURIComponent(apiKey)}`;
        const vRes = await fetchJsonWithTimeout<{
          items?: Array<{
            id: string;
            statistics?: { viewCount?: string; likeCount?: string; commentCount?: string };
          }>;
        }>(vUrl);
        for (const v of vRes.data?.items ?? []) {
          statsMap.set(v.id, {
            views: v.statistics?.viewCount != null ? Number(v.statistics.viewCount) : null,
            likes: v.statistics?.likeCount != null ? Number(v.statistics.likeCount) : null,
            comments: v.statistics?.commentCount != null ? Number(v.statistics.commentCount) : null,
          });
        }
      }

      for (const it of plRes.data?.items ?? []) {
        const vid = it.contentDetails?.videoId;
        if (!vid) continue;
        const st = statsMap.get(vid);
        posts.push({
          external_post_id: vid,
          published_url: `https://www.youtube.com/watch?v=${vid}`,
          title: (it.snippet?.title ?? '').slice(0, 200),
          thumbnail_url: it.snippet?.thumbnails?.high?.url ?? it.snippet?.thumbnails?.default?.url ?? `https://img.youtube.com/vi/${vid}/hqdefault.jpg`,
          published_at: it.contentDetails?.videoPublishedAt ?? null,
          views: st?.views ?? null,
          likes: st?.likes ?? null,
          comments: st?.comments ?? null,
        });
      }
    }

    return {
      syncSource: 'youtube_api',
      status: 'ok',
      resolvedExternalId: ch.id,
      followers: ch.statistics?.subscriberCount != null ? Number(ch.statistics.subscriberCount) : null,
      views: ch.statistics?.viewCount != null ? Number(ch.statistics.viewCount) : null,
      posts,
      meta: {
        channel_title: ch.snippet?.title ?? '',
        video_count: ch.statistics?.videoCount != null ? Number(ch.statistics.videoCount) : null,
      },
    };
  }

  // Path B: 0-unit YouTube RSS Fallback (auto-resolves UC... Channel ID even from @handle with zero API key!)
  let resolvedChannelId = ref.channelId;
  if (!resolvedChannelId && ref.handle) {
    const pageUrl = `https://www.youtube.com/${encodeURIComponent(ref.handle)}`;
    const pageRes = await fetchTextWithTimeout(pageUrl);
    if (pageRes.ok && pageRes.text) {
      const m =
        pageRes.text.match(/"externalId":"(UC[\w-]{18,30})"/) ??
        pageRes.text.match(/channel_id=(UC[\w-]{18,30})/) ??
        pageRes.text.match(/https:\/\/www\.youtube\.com\/channel\/(UC[\w-]{18,30})/);
      if (m?.[1]) {
        resolvedChannelId = m[1];
      }
    }
  }

  if (resolvedChannelId) {
    const rssUrl = `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(resolvedChannelId)}`;
    const rssRes = await fetchTextWithTimeout(rssUrl);
    if (!rssRes.ok || !rssRes.text.includes('<feed')) {
      return {
        syncSource: 'youtube_rss',
        status: 'error',
        resolvedExternalId: resolvedChannelId,
        error: `Gagal membaca RSS YouTube (${rssRes.status}). Tambahkan YOUTUBE_API_KEY di Vercel untuk metrik subscriber lengkap.`,
      };
    }
    const posts = parseYouTubeRssXml(rssRes.text);
    const totalRecentViews = posts.reduce((acc, p) => acc + (p.views ?? 0), 0);
    return {
      syncSource: 'youtube_rss',
      status: 'ok',
      resolvedExternalId: resolvedChannelId,
      views: totalRecentViews > 0 ? totalRecentViews : null,
      posts,
      meta: { mode: 'rss_fallback', recent_posts: posts.length },
    };
  }

  return {
    syncSource: 'manual',
    status: 'manual',
    error: 'Pastikan URL profil YouTube (@handle atau /channel/UC...) valid agar bisa auto-sync.',
  };
}

export async function syncInstagramAccount(account: SyncableAccountRow): Promise<AccountSyncPayload> {
  const token = (process.env.META_IG_ACCESS_TOKEN ?? '').trim();
  const igUserId = (account.external_account_id ?? '').trim();

  if (!token || !igUserId) {
    return {
      syncSource: 'manual',
      status: 'manual',
      error: !token
        ? 'META_IG_ACCESS_TOKEN belum dipasang di Vercel (gunakan Graph API resmi untuk akun Bisnis/Kreator, atau catat manual/CSV agar 100% anti-ban).'
        : 'Isi IG Business Account ID pada kolom ID Kanal akun ini untuk mengaktifkan Meta Graph API.',
    };
  }

  const profileUrl = `https://graph.facebook.com/v21.0/${encodeURIComponent(igUserId)}?fields=id,username,followers_count,media_count&access_token=${encodeURIComponent(token)}`;
  const profileRes = await fetchJsonWithTimeout<{
    id?: string;
    username?: string;
    followers_count?: number;
    media_count?: number;
    error?: { message?: string };
  }>(profileUrl);

  if (!profileRes.ok || !profileRes.data?.id) {
    return {
      syncSource: 'meta_graph',
      status: 'error',
      error: profileRes.data?.error?.message || `Meta Graph API gagal (HTTP ${profileRes.status}).`,
    };
  }

  const mediaUrl = `https://graph.facebook.com/v21.0/${encodeURIComponent(igUserId)}/media?fields=id,caption,permalink,timestamp,like_count,comments_count,thumbnail_url,media_url&limit=10&access_token=${encodeURIComponent(token)}`;
  const mediaRes = await fetchJsonWithTimeout<{
    data?: Array<{
      id: string;
      caption?: string;
      permalink?: string;
      timestamp?: string;
      like_count?: number;
      comments_count?: number;
      thumbnail_url?: string;
      media_url?: string;
    }>;
  }>(mediaUrl);

  const posts: SyncedPostInput[] = (mediaRes.data?.data ?? [])
    .filter((m) => Boolean(m.permalink))
    .map((m) => ({
      external_post_id: m.id,
      published_url: m.permalink!,
      title: (m.caption ?? '').split('\n')[0]?.slice(0, 180) ?? '',
      thumbnail_url: m.thumbnail_url ?? m.media_url ?? '',
      published_at: m.timestamp ?? null,
      likes: m.like_count ?? null,
      comments: m.comments_count ?? null,
    }));

  return {
    syncSource: 'meta_graph',
    status: 'ok',
    resolvedExternalId: profileRes.data.id,
    followers: profileRes.data.followers_count ?? null,
    posts,
    meta: {
      username: profileRes.data.username ?? '',
      media_count: profileRes.data.media_count ?? null,
    },
  };
}

export async function persistAccountSyncResult(
  admin: SupabaseClient,
  account: Pick<SyncableAccountRow, 'id' | 'platform'>,
  result: AccountSyncPayload,
) {
  const todayWib = getJakartaDateString();
  const nowIso = new Date().toISOString();

  // 1. Upsert daily snapshot into creative_account_snapshots when any metric is present
  const hasAnyMetric = [result.followers, result.views, result.reach, result.linkClicks].some(
    (v) => v !== null && v !== undefined && Number.isFinite(v),
  );
  if (result.status === 'ok' && hasAnyMetric) {
    const snapRes = await admin.from('creative_account_snapshots').upsert(
      {
        account_id: account.id,
        period_start: todayWib,
        period_end: todayWib,
        source: 'api',
        followers: result.followers ?? null,
        views: result.views ?? null,
        reach: result.reach ?? null,
        link_clicks: result.linkClicks ?? null,
        recorded_at: nowIso,
      },
      { onConflict: 'account_id,period_start,period_end,source' },
    );
    if (snapRes.error) {
      console.error('[MIX-PRO Sync] Snapshot upsert error:', snapRes.error.message);
    }
  }

  // 2. Upsert discovered posts into creative_synced_posts & match creative_publications
  let syncedPostsCount = 0;
  let matchedPublicationsCount = 0;
  if (result.posts?.length) {
    const rows = result.posts
      .filter((p) => p.external_post_id && p.published_url)
      .slice(0, 25)
      .map((p) => ({
        account_id: account.id,
        external_post_id: String(p.external_post_id).slice(0, 120),
        platform: account.platform,
        published_url: String(p.published_url).slice(0, 1024),
        title: String(p.title ?? '').slice(0, 240),
        thumbnail_url: String(p.thumbnail_url ?? '').slice(0, 1024),
        published_at: p.published_at || null,
        views: p.views ?? null,
        likes: p.likes ?? null,
        comments: p.comments ?? null,
        shares: p.shares ?? null,
        sync_source: result.syncSource,
        synced_at: nowIso,
      }));

    if (rows.length) {
      const postsUpsert = await admin
        .from('creative_synced_posts')
        .upsert(rows, { onConflict: 'account_id,external_post_id' });
      if (!postsUpsert.error) {
        syncedPostsCount = rows.length;
      } else {
        console.error('[MIX-PRO Sync] creative_synced_posts upsert error:', postsUpsert.error.message);
      }

      // Match existing creative_publications by extracted media ID
      const { data: existingPubs } = await admin
        .from('creative_publications')
        .select('id, published_url')
        .eq('account_id', account.id)
        .order('published_at', { ascending: false })
        .limit(100);

      if (existingPubs?.length) {
        const postByMediaId = new Map<string, SyncedPostInput>();
        for (const p of result.posts) {
          const id = extractMediaId(account.platform, p.published_url) ?? p.external_post_id;
          if (id) postByMediaId.set(id, p);
        }

        const pubSnapshots: Array<Record<string, unknown>> = [];
        for (const pub of existingPubs as Array<{ id: string; published_url: string }>) {
          const mediaId = extractMediaId(account.platform, pub.published_url);
          const matched = mediaId ? postByMediaId.get(mediaId) : undefined;
          if (matched && matched.views != null) {
            pubSnapshots.push({
              publication_id: pub.id,
              period_start: todayWib,
              period_end: todayWib,
              views: matched.views,
              reach: null,
              link_clicks: null,
              recorded_at: nowIso,
            });
          }
        }
        if (pubSnapshots.length) {
          const pubUpsert = await admin
            .from('creative_publication_snapshots')
            .upsert(pubSnapshots, { onConflict: 'publication_id,period_start,period_end' });
          if (!pubUpsert.error) matchedPublicationsCount = pubSnapshots.length;
        }
      }
    }
  }

  // 3. Update account sync metadata
  const accountPatch: Record<string, unknown> = {
    last_synced_at: nowIso,
    sync_status: result.status,
    sync_source: result.syncSource,
    sync_error: (result.error ?? '').slice(0, 400),
    sync_meta: result.meta ?? {},
  };
  if (result.resolvedExternalId) {
    accountPatch.external_account_id = result.resolvedExternalId;
  }

  const updateRes = await admin.from('creative_accounts').update(accountPatch).eq('id', account.id);
  if (updateRes.error) {
    console.error('[MIX-PRO Sync] Account metadata update error:', updateRes.error.message);
  }

  return { syncedPostsCount, matchedPublicationsCount };
}

export async function syncCloudAccounts(
  admin: SupabaseClient,
  options?: { accountId?: string | null; unitId?: string | null; timeoutBudgetMs?: number },
) {
  const startedAt = Date.now();
  const budgetMs = options?.timeoutBudgetMs ?? 25_000;

  let query = admin
    .from('creative_accounts')
    .select('id, business_unit_id, platform, handle, profile_url, external_account_id')
    .eq('is_active', true)
    .limit(60);

  if (options?.accountId) query = query.eq('id', options.accountId);
  if (options?.unitId) query = query.eq('business_unit_id', options.unitId);

  const { data, error } = await query;
  if (error) {
    throw new Error(`Gagal memuat akun untuk sinkronisasi (pastikan migrasi SQL auto-sync sudah dijalankan): ${error.message}`);
  }

  const rows = (data ?? []) as SyncableAccountRow[];
  const results: Array<{
    account_id: string;
    handle: string;
    platform: string;
    status: string;
    sync_source: string;
    synced_posts: number;
    error?: string;
  }> = [];

  for (const acc of rows) {
    if (Date.now() - startedAt > budgetMs) {
      break;
    }
    const platform = acc.platform.toLowerCase();
    let payload: AccountSyncPayload;

    if (platform === 'youtube') {
      payload = await syncYouTubeAccount(acc);
    } else if (platform === 'instagram') {
      payload = await syncInstagramAccount(acc);
    } else if (platform === 'tiktok') {
      payload = {
        syncSource: 'local_worker',
        status: 'manual',
        error: 'Akun TikTok disinkronkan via Local PC Worker (sync_social_accounts.py) agar 100% anti-ban.',
      };
    } else {
      continue;
    }

    const persisted = await persistAccountSyncResult(admin, acc, payload);
    results.push({
      account_id: acc.id,
      handle: acc.handle,
      platform: acc.platform,
      status: payload.status,
      sync_source: payload.syncSource,
      synced_posts: persisted.syncedPostsCount,
      error: payload.error,
    });
  }

  return {
    total: results.length,
    synced_ok: results.filter((r) => r.status === 'ok').length,
    manual_or_skipped: results.filter((r) => r.status === 'manual').length,
    failed: results.filter((r) => r.status === 'error').length,
    results,
  };
}
