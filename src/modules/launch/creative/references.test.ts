import { describe, expect, it } from 'vitest';
import { directThumbnail, extractLinks, groupIdeas, sourceLabel } from './references';

const labels = { platform: (p: string) => p.toUpperCase(), unit: (id: string | null) => id ?? 'Umum' };
const idea = (over: Partial<{ platform: string; queue_state: string; content_theme: string; reference_urls: string[]; task: unknown }>) => ({
  platform: 'internal', queue_state: 'candidate', content_theme: '', reference_urls: [] as string[], business_unit_id: null, task: null, ...over,
});

describe('tautan referensi', () => {
  it('mengambil beberapa tautan unik dari teks tempelan', () => {
    expect(extractLinks('https://a.com/x, www.b.com\nhttps://a.com/x catatan javascript:alert(1)'))
      .toEqual(['https://a.com/x', 'https://www.b.com']);
  });

  it('memberi nama sumber yang dikenal', () => {
    expect(sourceLabel('https://vt.tiktok.com/abc/')).toBe('TikTok');
    expect(sourceLabel('https://www.threads.com/@akun')).toBe('Threads');
    expect(sourceLabel('https://weixin.qq.com/sph/x')).toBe('WeChat');
    expect(sourceLabel('https://contoh.co.id/p')).toBe('contoh.co.id');
    expect(sourceLabel(undefined)).toBe('Tanpa referensi');
  });

  it('menurunkan thumbnail YouTube dan gambar langsung tanpa server', () => {
    expect(directThumbnail('https://youtu.be/dQw4w9WgXcQ')).toBe('https://img.youtube.com/vi/dQw4w9WgXcQ/hqdefault.jpg');
    expect(directThumbnail('https://x.test/foto.JPG')).toBe('https://x.test/foto.JPG');
    expect(directThumbnail('https://www.tiktok.com/@a/video/1')).toBeNull();
    expect(directThumbnail('javascript:alert(1)')).toBeNull();
  });
});

describe('pengelompokan ide', () => {
  const rows = [
    idea({ queue_state: 'parked' }),
    idea({ queue_state: 'ready', reference_urls: ['https://vm.tiktok.com/1'] }),
    idea({ queue_state: 'ready', task: { id: '1' }, platform: 'tiktok' }),
    idea({}),
  ];

  it('memisahkan ide yang sudah jadi tugas dan mengurutkan menurut alur', () => {
    expect(groupIdeas(rows, 'status', labels).map(g => [g.key, g.items.length]))
      .toEqual([['ready', 1], ['candidate', 1], ['task', 1], ['parked', 1]]);
  });

  it('mengelompokkan menurut platform dan sumber, terbanyak dulu', () => {
    expect(groupIdeas(rows, 'platform', labels).map(g => g.label)).toEqual(['INTERNAL', 'TIKTOK']);
    expect(groupIdeas(rows, 'source', labels).map(g => [g.label, g.items.length]))
      .toEqual([['Tanpa referensi', 3], ['TikTok', 1]]);
  });

  it('mengelompokkan menurut tema / gaya video', () => {
    const themed = [
      idea({ content_theme: 'Hook Prank Stealth' }),
      idea({ content_theme: 'Hook Prank Stealth' }),
      idea({ content_theme: 'Review Makanan' }),
      idea({ content_theme: '' }),
    ];
    expect(groupIdeas(themed, 'theme', labels).map(g => [g.label, g.items.length]))
      .toEqual([['Hook Prank Stealth', 2], ['Review Makanan', 1], ['Tanpa tema', 1]]);
  });

  it('daftar kosong tidak menghasilkan kelompok', () => {
    expect(groupIdeas([], 'none', labels)).toEqual([]);
  });
});
