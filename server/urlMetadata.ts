/**
 * Fast, safe metadata resolver for YouTube Shorts, TikTok, and generic video URLs.
 * Uses official oEmbed endpoints (YouTube / TikTok) with strict 3.5s timeouts so
 * bare URLs pasted in Telegram or MIX-PRO Web get real titles & creators before Gemini scores them.
 */

export interface VideoReferenceMetadata {
  url: string;
  platform: 'youtube' | 'tiktok' | 'instagram' | 'other';
  title: string | null;
  author: string | null;
  thumbnail: string | null;
}

export function detectVideoPlatform(url: string): VideoReferenceMetadata['platform'] {
  const low = url.toLowerCase();
  if (low.includes('youtube.com') || low.includes('youtu.be')) return 'youtube';
  if (low.includes('tiktok.com')) return 'tiktok';
  if (low.includes('instagram.com') || low.includes('instagr.am')) return 'instagram';
  return 'other';
}

export function sanitizeHttpUrl(raw: string | undefined | null): string | null {
  const value = String(raw ?? '').trim();
  if (!value) return null;
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

async function fetchJsonWithTimeout(endpoint: string, timeoutMs = 3500): Promise<Record<string, unknown> | null> {
  try {
    const res = await fetch(endpoint, {
      headers: {
        'User-Agent': 'MIX-PRO-Creative-Bot/1.0',
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data && typeof data === 'object' ? (data as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export async function resolveVideoReferenceMetadata(rawUrl: string): Promise<VideoReferenceMetadata> {
  const cleanUrl = sanitizeHttpUrl(rawUrl) ?? rawUrl.trim();
  const platform = detectVideoPlatform(cleanUrl);
  const fallback: VideoReferenceMetadata = {
    url: cleanUrl,
    platform,
    title: null,
    author: null,
    thumbnail: null,
  };

  if (platform === 'youtube') {
    const data = await fetchJsonWithTimeout(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(cleanUrl)}&format=json`,
    );
    if (data) {
      return {
        url: cleanUrl,
        platform,
        title: typeof data.title === 'string' ? data.title.trim() : null,
        author: typeof data.author_name === 'string' ? data.author_name.trim() : null,
        thumbnail: typeof data.thumbnail_url === 'string' ? data.thumbnail_url.trim() : null,
      };
    }
  }

  if (platform === 'tiktok') {
    const data = await fetchJsonWithTimeout(
      `https://www.tiktok.com/oembed?url=${encodeURIComponent(cleanUrl)}`,
    );
    if (data) {
      return {
        url: cleanUrl,
        platform,
        title: typeof data.title === 'string' ? data.title.trim() : null,
        author: typeof data.author_name === 'string' ? data.author_name.trim() : null,
        thumbnail: typeof data.thumbnail_url === 'string' ? data.thumbnail_url.trim() : null,
      };
    }
  }

  return fallback;
}
