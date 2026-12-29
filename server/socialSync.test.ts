import { describe, expect, it } from 'vitest';
import {
  extractMediaId,
  extractPublicProfileFromHtml,
  extractYouTubeChannelRef,
  parseCompactCount,
  parseYouTubeRssXml,
} from './socialSync';

describe('socialSync pure helpers', () => {
  it('extracts canonical media IDs across YouTube, TikTok, and Instagram', () => {
    expect(extractMediaId('youtube', 'https://youtube.com/shorts/FDvKAPk3q-E?si=abc')).toBe('FDvKAPk3q-E');
    expect(extractMediaId('youtube', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=12s')).toBe('dQw4w9WgXcQ');
    expect(extractMediaId('youtube', 'https://youtu.be/abc123XYZ')).toBe('abc123XYZ');
    expect(extractMediaId('tiktok', 'https://www.tiktok.com/@baksoujo/video/7456123456789012345')).toBe(
      '7456123456789012345',
    );
    expect(extractMediaId('instagram', 'https://www.instagram.com/reel/DgoqZBvBy04/?igsh=123')).toBe('DgoqZBvBy04');
    expect(extractMediaId('instagram', 'https://www.instagram.com/p/C9xyz12345/')).toBe('C9xyz12345');
  });

  it('resolves YouTube channel ID and @handle references', () => {
    expect(
      extractYouTubeChannelRef({
        external_account_id: 'UC1234567890abcdefghij',
        profile_url: '',
        handle: '@baksoujo',
      }),
    ).toEqual({ channelId: 'UC1234567890abcdefghij', handle: null });

    expect(
      extractYouTubeChannelRef({
        external_account_id: '',
        profile_url: 'https://www.youtube.com/@BaksoUjoBogor',
        handle: 'Bakso Ujo',
      }),
    ).toEqual({ channelId: null, handle: '@BaksoUjoBogor' });

    expect(
      extractYouTubeChannelRef({
        external_account_id: '',
        profile_url: 'https://www.youtube.com/channel/UC9999999999abcdefghij',
        handle: 'Bakso Ujo',
      }),
    ).toEqual({ channelId: 'UC9999999999abcdefghij', handle: null });
  });

  it('parses YouTube Atom RSS XML cleanly (0 API units)', () => {
    const sampleXml = `<?xml version="1.0" encoding="UTF-8"?>
    <feed xmlns:yt="http://www.youtube.com/xml/schemas/2015" xmlns:media="http://search.yahoo.com/mrss/">
      <entry>
        <yt:videoId>FDvKAPk3q-E</yt:videoId>
        <title>Kisah Rahasia &amp; Bakso Ujo</title>
        <published>2026-12-28T08:00:00+00:00</published>
        <media:group>
          <media:thumbnail url="https://i.ytimg.com/vi/FDvKAPk3q-E/hqdefault.jpg"/>
          <media:community>
            <media:starRating count="450" average="5.00"/>
            <media:statistics views="125000"/>
          </media:community>
        </media:group>
      </entry>
    </feed>`;

    const posts = parseYouTubeRssXml(sampleXml);
    expect(posts).toHaveLength(1);
    expect(posts[0]).toMatchObject({
      external_post_id: 'FDvKAPk3q-E',
      published_url: 'https://www.youtube.com/watch?v=FDvKAPk3q-E',
      title: 'Kisah Rahasia & Bakso Ujo',
      views: 125000,
      likes: 450,
    });
  });

  it('parses compact follower numbers and public OG profile HTML (avatar + followers)', () => {
    expect(parseCompactCount('12.5K')).toBe(12500);
    expect(parseCompactCount('45,2 rb')).toBe(45200);
    expect(parseCompactCount('1.2M')).toBe(1200000);
    expect(parseCompactCount('1,234')).toBe(1234);

    const igHtml = `<html><head>
      <meta property="og:title" content="Bakso Ujo Bogor (@baksoujobogor) • Instagram photos and videos" />
      <meta property="og:image" content="https://cdn.example.net/avatar.jpg" />
      <meta property="og:description" content="18.4K Followers, 120 Following, 340 Posts - See Instagram photos" />
    </head></html>`;

    expect(extractPublicProfileFromHtml('instagram', igHtml)).toMatchObject({
      avatarUrl: 'https://cdn.example.net/avatar.jpg',
      displayName: 'Bakso Ujo Bogor',
      followers: 18400,
    });
  });
});
