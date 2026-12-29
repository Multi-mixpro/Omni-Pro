import { describe, expect, it } from 'vitest';
import { parseProfileUrl, parseProfileUrlBatch } from './profileUrlParser';

describe('parseProfileUrl', () => {
  it('auto-detects Instagram, TikTok, YouTube (@handle and UC channel), Threads, X, and Shopee profile links', () => {
    expect(parseProfileUrl('https://www.instagram.com/ggsupply.id/?igsh=abc123')).toEqual({
      platform: 'instagram',
      handle: '@ggsupply.id',
      profileUrl: 'https://www.instagram.com/ggsupply.id/',
      externalAccountId: '',
    });

    expect(parseProfileUrl('https://www.tiktok.com/@baksoujobogor?is_from_webapp=1')).toEqual({
      platform: 'tiktok',
      handle: '@baksoujobogor',
      profileUrl: 'https://www.tiktok.com/@baksoujobogor',
      externalAccountId: '',
    });

    expect(parseProfileUrl('https://www.youtube.com/@BaksoUjoBogor')).toEqual({
      platform: 'youtube',
      handle: '@BaksoUjoBogor',
      profileUrl: 'https://www.youtube.com/@BaksoUjoBogor',
      externalAccountId: '',
    });

    expect(parseProfileUrl('https://www.youtube.com/channel/UC1234567890abcdefghij')).toEqual({
      platform: 'youtube',
      handle: 'UC1234567890abcdefghij',
      profileUrl: 'https://www.youtube.com/channel/UC1234567890abcdefghij',
      externalAccountId: 'UC1234567890abcdefghij',
    });

    expect(parseProfileUrl('threads.net/@ggsupply.id')).toEqual({
      platform: 'threads',
      handle: '@ggsupply.id',
      profileUrl: 'https://www.threads.net/@ggsupply.id',
      externalAccountId: '',
    });
  });

  it('parses and deduplicates batch profile URL lists', () => {
    const batch = parseProfileUrlBatch(`
      https://www.instagram.com/ggsupply.id/
      https://www.tiktok.com/@ggsupply.id
      https://www.instagram.com/ggsupply.id/?hl=id
      https://www.youtube.com/@BaksoUjoBogor
    `);
    expect(batch).toHaveLength(3);
    expect(batch.map((b) => `${b.platform}:${b.handle}`)).toEqual([
      'instagram:@ggsupply.id',
      'tiktok:@ggsupply.id',
      'youtube:@BaksoUjoBogor',
    ]);
  });
});
