import { describe, expect, it } from 'vitest';
import { extractJsonObject } from './geminiCreative';
import { detectPlatformFromUrl } from './creativeAutomation';
import { detectVideoPlatform, sanitizeHttpUrl } from './urlMetadata';
import {
  escapeHtml,
  extractFirstUrl,
  getAllowedChatIds,
  isChatAllowed,
  safeSecretEqual,
  verifyWebhookSecret,
} from './telegramBot';

describe('MIX-PRO AI Gemini, URL Metadata & Telegram Automation helpers', () => {
  it('parses fenced and raw JSON objects from Gemini output', () => {
    expect(extractJsonObject<{ score: number }>('```json\n{"score": 96}\n```')).toEqual({ score: 96 });
    expect(extractJsonObject<{ verdict: string }>('Ringkasan: {"verdict": "S-TIER"}')).toEqual({ verdict: 'S-TIER' });
  });

  it('enforces Telegram allowed chat IDs and timing-safe webhook secret verification', () => {
    expect(getAllowedChatIds(' 111, 222 , ')).toEqual(new Set(['111', '222']));
    expect(isChatAllowed(111, '111,222')).toBe(true);
    expect(isChatAllowed(999, '111,222')).toBe(false);
    expect(isChatAllowed(111, '')).toBe(false);

    expect(safeSecretEqual('rahasia-123', 'rahasia-123')).toBe(true);
    expect(safeSecretEqual('rahasia-124', 'rahasia-123')).toBe(false);
    expect(safeSecretEqual('', '')).toBe(false);

    expect(verifyWebhookSecret('rahasia-123', 'rahasia-123')).toBe(true);
    expect(verifyWebhookSecret('salah', 'rahasia-123')).toBe(false);
    expect(verifyWebhookSecret('rahasia-123', '')).toBe(false);
  });

  it('extracts URLs, sanitizes protocols, escapes HTML, and detects platforms cleanly', () => {
    expect(extractFirstUrl('Cek video ini https://youtube.com/shorts/OJnxB2gfM_E, keren!')).toBe(
      'https://youtube.com/shorts/OJnxB2gfM_E',
    );
    expect(escapeHtml('<b>Test & Demo</b>')).toBe('&lt;b&gt;Test &amp; Demo&lt;/b&gt;');
    expect(sanitizeHttpUrl('https://youtube.com/shorts/fjBLZgdq3o0')).toBe('https://youtube.com/shorts/fjBLZgdq3o0');
    expect(sanitizeHttpUrl('javascript:alert(1)')).toBeNull();
    expect(detectPlatformFromUrl('https://www.tiktok.com/@baksoujo/video/123')).toBe('tiktok');
    expect(detectPlatformFromUrl('https://www.instagram.com/reel/DQq6y5-Etiq/')).toBe('instagram');
    expect(detectVideoPlatform('https://youtube.com/shorts/fjBLZgdq3o0')).toBe('youtube');
  });
});
