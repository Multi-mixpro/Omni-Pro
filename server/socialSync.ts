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

async function fetchTextWithTimeout(
  url: string,
  extraHeaders?: Record<string, string>,
  redirectMode: RequestRedirect = 'follow',
): Promise<{ ok: boolean; status: number; text: string; finalUrl: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      redirect: redirectMode,
      headers: {
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        ...(extraHeaders ?? {}),
      },
    });
    const text = await res.text().catch(() => '');
    return { ok: res.ok, status: res.status, text, finalUrl: res.url || url };
  } catch {
    return { ok: false, status: 0, text: '', finalUrl: url };
  } finally {
    clearTimeout(timer);
  }
}

/** Parse compact human follower numbers ("12.5K", "1,2M", "45,2 rb", "1,234") -> integer. */
export function parseCompactCount(raw: string | null | undefined): number | null {
  if (!raw) return null;
  const cleaned = raw.trim().replace(/\u00a0/g, ' ').toLowerCase();
  const m = cleaned.match(/^([\d.,]+)\s*(k|rb|ribu|m|jt|juta|b|miliar)?\b/i);
  if (!m) return null;
  const numStr = m[1];
  const suffix = (m[2] ?? '').toLowerCase();

  let multiplier = 1;
  if (suffix === 'k' || suffix === 'rb' || suffix === 'ribu') multiplier = 1_000;
  else if (suffix === 'm' || suffix === 'jt' || suffix === 'juta') multiplier = 1_000_000;
  else if (suffix === 'b' || suffix === 'miliar') multiplier = 1_000_000_000;

  let normalized = numStr;
  if (multiplier > 1) {
    normalized = numStr.replace(',', '.');
  } else {
    normalized = numStr.replace(/[.,](?=\d{3}\b)/g, '').replace(',', '.');
  }
  const parsed = Number(normalized);
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  return Math.round(parsed * multiplier);
}

function readMetaTag(html: string, attrName: 'property' | 'name', attrValue: string): string {
  const escaped = attrValue.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const p1 = new RegExp(`<meta[^>]+${attrName}=["']${escaped}["'][^>]+content=["']([^"']+)["']`, 'i');
  const p2 = new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+${attrName}=["']${escaped}["']`, 'i');
  const raw = html.match(p1)?.[1] ?? html.match(p2)?.[1] ?? '';
  return decodeXmlEntities(raw);
}

export interface PublicProfileScrapeResult {
  avatarUrl: string;
  displayName: string;
  followers: number | null;
  channelId: string | null;
  bio: string;
}

function isInstagramLoginOrGenericImage(avatarUrl: string, title: string): boolean {
  const lowerTitle = title.trim().toLowerCase();
  if (lowerTitle === 'instagram' || /^login\b.*instagram/i.test(lowerTitle) || /masuk\b.*instagram/i.test(lowerTitle)) {
    return true;
  }
  if (/static\.cdninstagram\.com\/rsrc\.php\//i.test(avatarUrl) || /instagram_logo|ig_logo/i.test(avatarUrl)) {
    return true;
  }
  return false;
}

/** Parse public HTML meta tags (OG image/title/description + platform public JSON) without login cookies. */
export function extractPublicProfileFromHtml(platform: string, html: string): PublicProfileScrapeResult {
  const ogImage = readMetaTag(html, 'property', 'og:image') || readMetaTag(html, 'name', 'twitter:image');
  const ogTitle = readMetaTag(html, 'property', 'og:title') || readMetaTag(html, 'name', 'twitter:title');
  const ogDesc = readMetaTag(html, 'property', 'og:description') || readMetaTag(html, 'name', 'description');

  let avatarUrl = /^https?:\/\//i.test(ogImage) ? ogImage : '';
  let displayName = ogTitle
    .replace(/\s*\(@[^)]+\)\s*[•·-]\s*Instagram.*$/i, '')
    .replace(/\s*\(@[^)]+\)\s*\|\s*TikTok.*$/i, '')
    .replace(/\s*-\s*YouTube$/i, '')
    .trim();
  let followers: number | null = null;
  let channelId: string | null = null;

  const p = platform.toLowerCase();

  // Guard against Instagram login wall / generic icon
  if (p === 'instagram' && (html.includes('/accounts/login/') && !ogDesc.match(/followers?|pengikut/i))) {
    if (isInstagramLoginOrGenericImage(avatarUrl, ogTitle)) {
      return { avatarUrl: '', displayName: '', followers: null, channelId: null, bio: '' };
    }
  }
  if (p === 'instagram' && isInstagramLoginOrGenericImage(avatarUrl, ogTitle)) {
    avatarUrl = '';
    if (/^(login|masuk|instagram)$/i.test(displayName)) displayName = '';
  }

  // 1. TikTok public rehydration JSON (exact followerCount, avatarMedium, nickname)
  if (p === 'tiktok') {
    const rehyd = html.match(/<script[^>]+id="__UNIVERSAL_DATA_FOR_REHYDRATION__"[^>]*>([\s\S]*?)<\/script>/i)?.[1];
    if (rehyd) {
      try {
        const blob = JSON.parse(rehyd) as {
          __DEFAULT_SCOPE__?: {
            'webapp.user-detail'?: {
              userInfo?: {
                user?: { nickname?: string; avatarMedium?: string; avatarLarger?: string; avatarThumb?: string };
                stats?: { followerCount?: number };
              };
            };
          };
        };
        const info = blob.__DEFAULT_SCOPE__?.['webapp.user-detail']?.userInfo;
        if (info?.stats?.followerCount != null) followers = Number(info.stats.followerCount);
        const tkAvatar = info?.user?.avatarMedium || info?.user?.avatarLarger || info?.user?.avatarThumb || '';
        if (tkAvatar) avatarUrl = tkAvatar;
        if (info?.user?.nickname) displayName = info.user.nickname;
      } catch {
        /* fallback to OG description below */
      }
    }
  }

  // 2. YouTube channel ID + public subscriberCountText
  if (p === 'youtube') {
    const idMatch =
      html.match(/"externalId":"(UC[\w-]{18,30})"/) ??
      html.match(/channel_id=(UC[\w-]{18,30})/) ??
      html.match(/https:\/\/www\.youtube\.com\/channel\/(UC[\w-]{18,30})/);
    if (idMatch?.[1]) channelId = idMatch[1];

    const subMatch =
      html.match(/"subscriberCountText":\{"(?:accessibility":\{[^}]*\},)?"simpleText":"([^"]+)"/i) ??
      html.match(/([\d.,]+\s*(?:K|M|rb|ribu|jt|juta)?)\s+subscribers?/i);
    if (subMatch?.[1]) {
      followers = parseCompactCount(subMatch[1]);
    }
  }

  // 3. Generic OG / meta description follower count ("12.5K Followers, ...", "45,2 rb Pengikut")
  if (followers === null && ogDesc) {
    const followerMatch = ogDesc.match(
      /([\d.,]+\s*(?:k|rb|ribu|m|jt|juta|b)?)\s*(?:followers?|pengikut|subscribers?)/i,
    );
    if (followerMatch?.[1]) {
      followers = parseCompactCount(followerMatch[1]);
    }
  }

  return {
    avatarUrl,
    displayName: displayName.slice(0, 120),
    followers,
    channelId,
    bio: ogDesc.slice(0, 260),
  };
}

function buildPublicProfileUrl(account: SyncableAccountRow): string {
  const raw = (account.profile_url ?? '').trim();
  if (/^https?:\/\//i.test(raw)) return raw;
  const cleanHandle = (account.handle ?? '').trim().replace(/^@/, '');
  if (!cleanHandle) return '';
  switch (account.platform.toLowerCase()) {
    case 'instagram':
      return `https://www.instagram.com/${encodeURIComponent(cleanHandle)}/`;
    case 'tiktok':
      return `https://www.tiktok.com/@${encodeURIComponent(cleanHandle)}`;
    case 'youtube':
      return /^UC[\w-]{18,30}$/.test(cleanHandle)
        ? `https://www.youtube.com/channel/${cleanHandle}`
        : `https://www.youtube.com/@${encodeURIComponent(cleanHandle)}`;
    case 'threads':
      return `https://www.threads.net/@${encodeURIComponent(cleanHandle)}`;
    case 'x':
      return `https://x.com/${encodeURIComponent(cleanHandle)}`;
    case 'facebook':
      return `https://www.facebook.com/${encodeURIComponent(cleanHandle)}`;
    default:
      return '';
  }
}

export async function scrapePublicProfileAccount(account: SyncableAccountRow): Promise<PublicProfileScrapeResult | null> {
  const targetUrl = buildPublicProfileUrl(account);
  if (!targetUrl) return null;
  const res = await fetchTextWithTimeout(targetUrl);
  if (!res.ok || !res.text) return null;
  const parsed = extractPublicProfileFromHtml(account.platform, res.text);
  if (!parsed.avatarUrl && parsed.followers === null && !parsed.displayName && !parsed.channelId) {
    return null;
  }
  return parsed;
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
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : _;
    })
    .replace(/&#(\d+);/g, (_, dec: string) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : _;
    })
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();
}

export function extractInstagramWebProfileInfo(data: unknown): {
  avatarUrl: string;
  displayName: string;
  followers: number | null;
  resolvedExternalId: string | null;
  mediaCount: number | null;
  bio: string;
  posts: SyncedPostInput[];
} | null {
  if (!data || typeof data !== 'object') return null;
  const user = (data as { data?: { user?: Record<string, unknown> } })?.data?.user;
  if (!user || typeof user !== 'object') return null;
  const followersRaw = (user.edge_followed_by as { count?: number } | undefined)?.count;
  const mediaObj = user.edge_owner_to_timeline_media as
    | {
        count?: number;
        edges?: Array<{
          node?: {
            id?: string;
            shortcode?: string;
            display_url?: string;
            thumbnail_src?: string;
            taken_at_timestamp?: number;
            video_view_count?: number;
            edge_liked_by?: { count?: number };
            edge_media_preview_like?: { count?: number };
            edge_media_to_comment?: { count?: number };
            edge_media_to_caption?: { edges?: Array<{ node?: { text?: string } }> };
          };
        }>;
      }
    | undefined;
  const avatarUrl = String(user.profile_pic_url_hd || user.profile_pic_url || '').trim();
  const displayName = String(user.full_name || user.username || '').trim();
  const followers = typeof followersRaw === 'number' && Number.isFinite(followersRaw) ? followersRaw : null;
  const resolvedExternalId = user.id ? String(user.id) : null;
  const mediaCount = typeof mediaObj?.count === 'number' ? mediaObj.count : null;
  const bio = String(user.biography || '').slice(0, 260);
  const posts: SyncedPostInput[] = [];
  for (const edge of (mediaObj?.edges ?? []).slice(0, 10)) {
    const node = edge?.node;
    if (!node?.shortcode) continue;
    const caption = node.edge_media_to_caption?.edges?.[0]?.node?.text ?? '';
    posts.push({
      external_post_id: String(node.id || node.shortcode),
      published_url: `https://www.instagram.com/p/${node.shortcode}/`,
      title: caption.split('\n')[0]?.slice(0, 180) ?? '',
      thumbnail_url: String(node.thumbnail_src || node.display_url || '').slice(0, 1000),
      published_at: node.taken_at_timestamp ? new Date(node.taken_at_timestamp * 1000).toISOString() : null,
      views: typeof node.video_view_count === 'number' ? node.video_view_count : null,
      likes: node.edge_liked_by?.count ?? node.edge_media_preview_like?.count ?? null,
      comments: node.edge_media_to_comment?.count ?? null,
    });
  }
  if (!avatarUrl && followers === null && !displayName) return null;
  return { avatarUrl, displayName, followers, resolvedExternalId, mediaCount, bio, posts };
}

async function scrapeInstagramPublicCloud(account: SyncableAccountRow): Promise<{
  avatarUrl: string;
  displayName: string;
  followers: number | null;
  resolvedExternalId?: string;
  mediaCount?: number | null;
  bio: string;
  posts?: SyncedPostInput[];
} | null> {
  const cleanHandle = (account.handle ?? '').trim().replace(/^@/, '') ||
    (account.profile_url ?? '').match(/instagram\.com\/([^/?#]+)/i)?.[1] || '';
  if (!cleanHandle) return null;

  // Tier 2A: Public unauthenticated web_profile_info JSON
  const endpoints = [
    `https://www.instagram.com/api/v1/users/web_profile_info/?username=${encodeURIComponent(cleanHandle)}`,
    `https://i.instagram.com/api/v1/users/web_profile_info/?username=${encodeURIComponent(cleanHandle)}`,
  ];
  for (const endpoint of endpoints) {
    const res = await fetchTextWithTimeout(
      endpoint,
      {
        Accept: '*/*',
        'x-ig-app-id': '936619743392459',
        'X-ASBD-ID': '129477',
        'X-Requested-With': 'XMLHttpRequest',
        Referer: `https://www.instagram.com/${encodeURIComponent(cleanHandle)}/`,
      },
      'manual',
    );
    if (res.ok && res.text.trim().startsWith('{')) {
      try {
        const parsed = extractInstagramWebProfileInfo(JSON.parse(res.text));
        if (parsed) {
          return {
            avatarUrl: parsed.avatarUrl,
            displayName: parsed.displayName,
            followers: parsed.followers,
            resolvedExternalId: parsed.resolvedExternalId ?? undefined,
            mediaCount: parsed.mediaCount,
            bio: parsed.bio,
            posts: parsed.posts,
          };
        }
      } catch {
        /* continue fallback */
      }
    }
  }

  // Tier 2B: Link-unfurler crawler UAs (often served clean OG meta without login wall)
  const profileUrl = `https://www.instagram.com/${encodeURIComponent(cleanHandle)}/`;
  const crawlerUAs = [
    'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
    'WhatsApp/2.24.24.79 A',
  ];
  for (const ua of crawlerUAs) {
    const res = await fetchTextWithTimeout(profileUrl, { 'User-Agent': ua }, 'manual');
    if (res.ok && res.text && !res.finalUrl.includes('/accounts/login')) {
      const parsed = extractPublicProfileFromHtml('instagram', res.text);
      if (parsed.avatarUrl || parsed.followers !== null) {
        return {
          avatarUrl: parsed.avatarUrl,
          displayName: parsed.displayName,
          followers: parsed.followers,
          bio: parsed.bio,
        };
      }
    }
  }

  // Tier 2C: Public /embed/ page HTML
  const embedRes = await fetchTextWithTimeout(
    `https://www.instagram.com/${encodeURIComponent(cleanHandle)}/embed/`,
    undefined,
    'manual',
  );
  if (embedRes.ok && embedRes.text) {
    const picMatch = embedRes.text.match(/"profile_pic_url":"([^"]+)"/i);
    const nameMatch = embedRes.text.match(/"full_name":"([^"]+)"/i);
    const followersMatch =
      embedRes.text.match(/"followers_count":(\d+)/i) ??
      embedRes.text.match(/"edge_followed_by":\{"count":(\d+)\}/i);
    const avatarUrl = picMatch?.[1] ? picMatch[1].replace(/\\u0026/g, '&').replace(/\\\//g, '/') : '';
    const followers = followersMatch?.[1] ? Number(followersMatch[1]) : null;
    if (avatarUrl || followers !== null) {
      return {
        avatarUrl,
        displayName: nameMatch?.[1] ? decodeXmlEntities(nameMatch[1]) : cleanHandle,
        followers,
        bio: '',
      };
    }
  }

  return null;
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
        snippet?: { title?: string; customUrl?: string; thumbnails?: { medium?: { url?: string }; default?: { url?: string } } };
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

    const subsCount = ch.statistics?.subscriberCount != null ? Number(ch.statistics.subscriberCount) : null;
    const avatarUrl = ch.snippet?.thumbnails?.medium?.url ?? ch.snippet?.thumbnails?.default?.url ?? '';
    return {
      syncSource: 'youtube_api',
      status: 'ok',
      resolvedExternalId: ch.id,
      followers: subsCount,
      views: ch.statistics?.viewCount != null ? Number(ch.statistics.viewCount) : null,
      posts,
      meta: {
        channel_title: ch.snippet?.title ?? '',
        display_name: ch.snippet?.title ?? '',
        avatar_url: avatarUrl,
        followers: subsCount,
        video_count: ch.statistics?.videoCount != null ? Number(ch.statistics.videoCount) : null,
      },
    };
  }

  // Path B: 0-unit YouTube Public Scrape + RSS Fallback (avatar + subscribers + UC... + 10 latest videos!)
  const scraped = await scrapePublicProfileAccount(account);
  const resolvedChannelId = ref.channelId || scraped?.channelId || null;

  if (resolvedChannelId) {
    const rssUrl = `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(resolvedChannelId)}`;
    const rssRes = await fetchTextWithTimeout(rssUrl);
    const posts = rssRes.ok && rssRes.text.includes('<feed') ? parseYouTubeRssXml(rssRes.text) : [];
    const totalRecentViews = posts.reduce((acc, p) => acc + (p.views ?? 0), 0);
    return {
      syncSource: 'youtube_rss',
      status: 'ok',
      resolvedExternalId: resolvedChannelId,
      followers: scraped?.followers ?? null,
      views: totalRecentViews > 0 ? totalRecentViews : null,
      posts,
      meta: {
        mode: 'rss_fallback',
        recent_posts: posts.length,
        avatar_url: scraped?.avatarUrl ?? '',
        display_name: scraped?.displayName ?? '',
        followers: scraped?.followers ?? null,
      },
    };
  }

  if (scraped && (scraped.avatarUrl || scraped.followers !== null)) {
    return {
      syncSource: 'youtube_rss',
      status: 'ok',
      followers: scraped.followers,
      meta: {
        avatar_url: scraped.avatarUrl,
        display_name: scraped.displayName,
        followers: scraped.followers,
      },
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

  if (token && igUserId) {
    const profileUrl = `https://graph.facebook.com/v21.0/${encodeURIComponent(igUserId)}?fields=id,username,name,profile_picture_url,followers_count,media_count&access_token=${encodeURIComponent(token)}`;
    const profileRes = await fetchJsonWithTimeout<{
      id?: string;
      username?: string;
      name?: string;
      profile_picture_url?: string;
      followers_count?: number;
      media_count?: number;
      error?: { message?: string };
    }>(profileUrl);

    if (profileRes.ok && profileRes.data?.id) {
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
          display_name: profileRes.data.name ?? profileRes.data.username ?? '',
          avatar_url: profileRes.data.profile_picture_url ?? '',
          followers: profileRes.data.followers_count ?? null,
          media_count: profileRes.data.media_count ?? null,
        },
      };
    }
  }

  // Tier 2: Multi-strategy unauthenticated public IG profile scrape (web_profile_info -> crawler OG -> /embed/)
  const scraped = await scrapeInstagramPublicCloud(account);
  if (scraped && (scraped.avatarUrl || scraped.followers !== null)) {
    return {
      syncSource: 'meta_graph',
      status: 'ok',
      resolvedExternalId: scraped.resolvedExternalId,
      followers: scraped.followers,
      posts: scraped.posts,
      meta: {
        avatar_url: scraped.avatarUrl,
        display_name: scraped.displayName,
        followers: scraped.followers,
        media_count: scraped.mediaCount ?? null,
        bio: scraped.bio,
      },
    };
  }

  return {
    syncSource: 'local_worker',
    status: 'manual',
    error: 'IP cloud dibatasi Instagram. Jalankan Local PC Worker (sync_social_accounts.py) dari PC Anda atau pasang META_IG_ACCESS_TOKEN.',
  };
}

export async function syncTikTokOrSocialAccount(account: SyncableAccountRow): Promise<AccountSyncPayload> {
  const scraped = await scrapePublicProfileAccount(account);
  if (scraped && (scraped.avatarUrl || scraped.followers !== null)) {
    return {
      syncSource: 'local_worker',
      status: 'ok',
      followers: scraped.followers,
      meta: {
        avatar_url: scraped.avatarUrl,
        display_name: scraped.displayName,
        followers: scraped.followers,
        bio: scraped.bio,
      },
    };
  }
  return {
    syncSource: 'local_worker',
    status: 'manual',
    error:
      account.platform.toLowerCase() === 'tiktok'
        ? 'TikTok membatasi IP cloud; jalankan sync_social_accounts.py dari PC lokal untuk tarik foto profil, follower & 10 video terbaru.'
        : 'Profil publik belum bisa dibaca dari server; catat metrik manual.',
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

  // 3. Update account sync metadata (preserve previous avatar/followers if current scrape returned empty)
  const { data: existingRow } = await admin
    .from('creative_accounts')
    .select('sync_meta')
    .eq('id', account.id)
    .maybeSingle();
  const prevMeta = (existingRow?.sync_meta && typeof existingRow.sync_meta === 'object'
    ? existingRow.sync_meta
    : {}) as Record<string, unknown>;
  const nextMeta: Record<string, unknown> = { ...prevMeta, ...(result.meta ?? {}) };
  if (result.followers !== null && result.followers !== undefined) {
    nextMeta.followers = result.followers;
  }
  if (!nextMeta.avatar_url && prevMeta.avatar_url) {
    nextMeta.avatar_url = prevMeta.avatar_url;
  }

  const accountPatch: Record<string, unknown> = {
    last_synced_at: nowIso,
    sync_status: result.status,
    sync_source: result.syncSource,
    sync_error: (result.error ?? '').slice(0, 400),
    sync_meta: nextMeta,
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
    } else if (['tiktok', 'threads', 'x', 'facebook'].includes(platform)) {
      payload = await syncTikTokOrSocialAccount(acc);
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
