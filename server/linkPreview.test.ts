import { describe, expect, it } from 'vitest';
import { assertAllowedUrl, extractPreview, isPublicAddress } from '../api/link-preview';

describe('link-preview', () => {
  it('menolak alamat internal', () => {
    for (const address of ['127.0.0.1', '10.1.2.3', '192.168.1.1', '172.20.0.1', '169.254.169.254', '100.64.0.1', '::1', 'fd00::1', 'fe80::1', '::ffff:127.0.0.1', '2002:7f00:1::']) {
      expect(isPublicAddress(address), address).toBe(false);
    }
    expect(isPublicAddress('8.8.8.8')).toBe(true);
    expect(isPublicAddress('2606:4700:4700::1111')).toBe(true);
  });

  it('menolak protokol, port, dan literal IP yang tidak diizinkan', () => {
    for (const url of ['file:///etc/passwd', 'http://127.0.0.1/', 'http://[::1]/', 'http://0x7f000001/', 'https://contoh.com:8080/', 'https://a:b@contoh.com/']) {
      expect(() => assertAllowedUrl(url), url).toThrow();
    }
    expect(assertAllowedUrl('https://pinterest.com/pin/1').hostname).toBe('pinterest.com');
  });

  it('mengambil sampul video TikTok dari data halaman, hanya untuk host TikTok', () => {
    const html = '<script>{"video":{"cover":"https:\\u002F\\u002Fp16.tiktokcdn.com\\u002Fa.jpg?x=1\\u0026y=2"}}</script>';
    expect(extractPreview(html, new URL('https://www.tiktok.com/@a/video/1')).image)
      .toBe('https://p16.tiktokcdn.com/a.jpg?x=1&y=2');
    expect(extractPreview(html, new URL('https://tiktok.com.evil.test/v')).image).toBeNull();
    expect(extractPreview(html, new URL('https://toko.com/p')).image).toBeNull();
  });

  it('membaca og:image relatif dan judul', () => {
    const html = '<head><meta content="/img/a.jpg?x=1&amp;y=2" property="og:image"><title> Jaket  A </title></head>';
    expect(extractPreview(html, new URL('https://toko.com/p/1'))).toEqual({
      image: 'https://toko.com/img/a.jpg?x=1&y=2',
      title: 'Jaket A',
    });
  });
});
