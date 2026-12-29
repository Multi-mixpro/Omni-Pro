/**
 * Auto-detect social media platform, canonical handle, clean profile URL, and external Channel ID
 * from any pasted profile link (Instagram, TikTok, YouTube, Threads, X, Facebook, Marketplace).
 */
import type { channelPlatforms } from './channelRepository';

export type DetectedPlatform = keyof typeof channelPlatforms;

export interface ParsedProfileLink {
  platform: DetectedPlatform;
  handle: string;
  profileUrl: string;
  externalAccountId: string;
}

const RESERVED_IG = new Set(['p', 'reel', 'reels', 'stories', 'explore', 'accounts', 'tv', 'direct']);
const RESERVED_X = new Set(['home', 'explore', 'search', 'i', 'intent', 'hashtag', 'settings']);
const RESERVED_FB = new Set(['watch', 'reel', 'reels', 'groups', 'events', 'marketplace', 'pages', 'profile.php']);

function normalizeUrlInput(raw: string): URL | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(withProto);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    if (!parsed.hostname.includes('.')) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function parseProfileUrl(raw: string): ParsedProfileLink | null {
  const url = normalizeUrlInput(raw);
  if (!url) return null;

  const host = url.hostname.replace(/^(www|m|mobile)\./i, '').toLowerCase();
  const segments = url.pathname
    .split('/')
    .map((s) => decodeURIComponent(s).trim())
    .filter(Boolean);

  // Instagram
  if (host === 'instagram.com' || host.endsWith('.instagram.com')) {
    const first = segments[0]?.replace(/^@/, '') ?? '';
    if (!first || RESERVED_IG.has(first.toLowerCase())) return null;
    return {
      platform: 'instagram',
      handle: `@${first}`,
      profileUrl: `https://www.instagram.com/${first}/`,
      externalAccountId: '',
    };
  }

  // TikTok
  if (host === 'tiktok.com' || host.endsWith('.tiktok.com')) {
    const seg = segments.find((s) => s.startsWith('@')) ?? segments[0] ?? '';
    const clean = seg.replace(/^@/, '');
    if (!clean || ['explore', 'discover', 'foryou', 'tag', 'music'].includes(clean.toLowerCase())) return null;
    return {
      platform: 'tiktok',
      handle: `@${clean}`,
      profileUrl: `https://www.tiktok.com/@${clean}`,
      externalAccountId: '',
    };
  }

  // YouTube
  if (host === 'youtube.com' || host.endsWith('.youtube.com')) {
    if (segments[0] === 'channel' && segments[1] && /^UC[\w-]{18,30}$/.test(segments[1])) {
      return {
        platform: 'youtube',
        handle: segments[1],
        profileUrl: `https://www.youtube.com/channel/${segments[1]}`,
        externalAccountId: segments[1],
      };
    }
    const handleSeg = segments.find((s) => s.startsWith('@'));
    if (handleSeg) {
      return {
        platform: 'youtube',
        handle: handleSeg,
        profileUrl: `https://www.youtube.com/${handleSeg}`,
        externalAccountId: '',
      };
    }
    if ((segments[0] === 'c' || segments[0] === 'user') && segments[1]) {
      return {
        platform: 'youtube',
        handle: `@${segments[1]}`,
        profileUrl: `https://www.youtube.com/${segments[0]}/${segments[1]}`,
        externalAccountId: '',
      };
    }
    return null;
  }

  // Threads
  if (host === 'threads.net' || host === 'threads.com') {
    const seg = segments[0]?.replace(/^@/, '') ?? '';
    if (!seg) return null;
    return {
      platform: 'threads',
      handle: `@${seg}`,
      profileUrl: `https://www.threads.net/@${seg}`,
      externalAccountId: '',
    };
  }

  // X / Twitter
  if (host === 'x.com' || host === 'twitter.com') {
    const seg = segments[0]?.replace(/^@/, '') ?? '';
    if (!seg || RESERVED_X.has(seg.toLowerCase())) return null;
    return {
      platform: 'x',
      handle: `@${seg}`,
      profileUrl: `https://x.com/${seg}`,
      externalAccountId: '',
    };
  }

  // Facebook
  if (host === 'facebook.com' || host === 'fb.com') {
    const seg = segments[0] ?? '';
    if (!seg) return null;
    if (seg.toLowerCase() === 'profile.php') {
      const id = url.searchParams.get('id')?.trim();
      if (!id) return null;
      return {
        platform: 'facebook',
        handle: `fb_${id}`,
        profileUrl: `https://www.facebook.com/profile.php?id=${id}`,
        externalAccountId: id,
      };
    }
    if (RESERVED_FB.has(seg.toLowerCase())) return null;
    return {
      platform: 'facebook',
      handle: seg,
      profileUrl: `https://www.facebook.com/${seg}`,
      externalAccountId: '',
    };
  }

  // Marketplace (Shopee / Tokopedia)
  if (host.startsWith('shopee.') || host === 'tokopedia.com') {
    const seg = segments[0] ?? '';
    if (!seg) return null;
    return {
      platform: 'marketplace',
      handle: seg,
      profileUrl: `https://${host}/${seg}`,
      externalAccountId: '',
    };
  }

  return null;
}

export function parseProfileUrlBatch(multilineText: string): ParsedProfileLink[] {
  const seen = new Set<string>();
  const results: ParsedProfileLink[] = [];
  for (const token of multilineText.split(/[\r\n\s,;]+/)) {
    const parsed = parseProfileUrl(token);
    if (!parsed) continue;
    const dedupKey = `${parsed.platform}:${parsed.handle.toLowerCase()}`;
    if (seen.has(dedupKey)) continue;
    seen.add(dedupKey);
    results.push(parsed);
  }
  return results;
}
