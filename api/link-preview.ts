/**
 * Mengambil gambar pratinjau (og:image) dan judul sebuah halaman referensi.
 * Browser tidak bisa melakukannya sendiri karena CORS.
 *
 * Endpoint ini mengambil URL sembarang dari server, jadi dibatasi:
 *  - hanya pengguna Creative atau Product Launch yang sudah masuk;
 *  - hanya http/https pada port standar;
 *  - alamat privat/loopback/link-local ditolak saat koneksi dibuat (termasuk
 *    hasil redirect dan DNS rebinding);
 *  - waktu tunggu, jumlah redirect, dan ukuran unduhan dibatasi.
 */
import { lookup } from 'node:dns';
import http from 'node:http';
import https from 'node:https';
import { isIP, type LookupFunction } from 'node:net';
import { createClient } from '@supabase/supabase-js';
import type { VercelRequest, VercelResponse } from '@vercel/node';

const supabaseUrl = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL;
const supabaseAnonKey = process.env.SUPABASE_ANON_KEY ?? process.env.VITE_SUPABASE_ANON_KEY;

// Halaman video TikTok ±500 KB dan gambar sampulnya ada di dalam data halaman.
const MAX_BYTES = 1024 * 1024;
const MAX_REDIRECTS = 3;
const TIMEOUT_MS = 6000;

export function isPublicAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 4) {
    const [a, b] = address.split('.').map(Number);
    return !(
      a === 0 || a === 10 || a === 127 || a >= 224
      || (a === 100 && b >= 64 && b <= 127)
      || (a === 169 && b === 254)
      || (a === 172 && b >= 16 && b <= 31)
      || (a === 192 && (b === 0 || b === 168))
      || (a === 198 && (b === 18 || b === 19))
    );
  }
  if (family === 6) {
    // Hanya global unicast (2000::/3), kecuali 6to4 yang bisa membungkus IPv4 privat.
    const first = parseInt(address.split(':')[0] || '0', 16);
    return first >= 0x2000 && first <= 0x3fff && first !== 0x2002;
  }
  return false;
}

const safeLookup: LookupFunction = (hostname, options, callback) => {
  lookup(hostname, { all: true }, (error, addresses) => {
    if (error) return callback(error, '', 4);
    if (!addresses.length || addresses.some((item) => !isPublicAddress(item.address))) {
      return callback(new Error('Alamat tujuan tidak diizinkan'), '', 4);
    }
    if (options.all) return callback(null, addresses);
    return callback(null, addresses[0].address, addresses[0].family);
  });
};

export function assertAllowedUrl(value: string): URL {
  const url = new URL(value);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error('Protokol tidak diizinkan');
  if (url.port && url.port !== '80' && url.port !== '443') throw new Error('Port tidak diizinkan');
  if (url.username || url.password) throw new Error('URL tidak diizinkan');
  // Literal IP tidak melewati lookup, jadi harus diperiksa di sini.
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (isIP(host) && !isPublicAddress(host)) throw new Error('Alamat tujuan tidak diizinkan');
  return url;
}

interface Page { url: URL; html: string; isImage: boolean }

function fetchPage(url: URL, redirectsLeft: number, deadline: number): Promise<Page> {
  return new Promise((resolve, reject) => {
    const remaining = deadline - Date.now();
    if (remaining <= 0) return reject(new Error('Waktu habis'));
    const client = url.protocol === 'https:' ? https : http;
    const request = client.get(
      url,
      {
        lookup: safeLookup,
        signal: AbortSignal.timeout(remaining),
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; LinkPreview/1.0)',
          Accept: 'text/html,application/xhtml+xml,image/*;q=0.8',
          'Accept-Encoding': 'identity',
        },
      },
      (response) => {
        const status = response.statusCode ?? 0;
        const location = response.headers.location;
        if (status >= 300 && status < 400 && location) {
          response.resume();
          if (redirectsLeft <= 0) return reject(new Error('Terlalu banyak redirect'));
          try {
            return resolve(fetchPage(assertAllowedUrl(new URL(location, url).toString()), redirectsLeft - 1, deadline));
          } catch (error) {
            return reject(error);
          }
        }
        const type = String(response.headers['content-type'] ?? '');
        if (status >= 400 || type.startsWith('image/') || !type.includes('html')) {
          response.destroy();
          return resolve({ url, html: '', isImage: status < 400 && type.startsWith('image/') });
        }
        const chunks: Buffer[] = [];
        let size = 0;
        const finish = () => resolve({ url, html: Buffer.concat(chunks).toString('utf8'), isImage: false });
        response.on('data', (chunk: Buffer) => {
          chunks.push(chunk);
          size += chunk.length;
          if (size >= MAX_BYTES) {
            finish();
            response.destroy();
          }
        });
        response.on('end', finish);
        response.on('error', reject);
      },
    );
    request.on('error', reject);
  });
}

function decodeEntities(value: string) {
  return value
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&#x27;/gi, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

/** TikTok tidak memberi og:image; sampul video hanya ada di data JSON halaman. */
function tiktokCover(html: string, base: URL): string | null {
  if (!/(^|\.)tiktok\.com$/.test(base.hostname)) return null;
  const raw = html.match(/"(?:originCover|cover)":"(https:[^"]+)"/)?.[1];
  if (!raw) return null;
  try {
    return JSON.parse(`"${raw}"`) as string;
  } catch {
    return null;
  }
}

export function extractPreview(html: string, base: URL): { image: string | null; title: string | null } {
  const meta = new Map<string, string>();
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    const key = tag.match(/(?:property|name)\s*=\s*["']([^"']+)["']/i)?.[1]?.toLowerCase();
    const content = tag.match(/content\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
    if (key && content && !meta.has(key)) meta.set(key, decodeEntities(content[1] ?? content[2] ?? ''));
  }

  let image: string | null = null;
  const candidate = meta.get('og:image:secure_url') || meta.get('og:image') || meta.get('og:image:url') || meta.get('twitter:image')
    || tiktokCover(html, base);
  if (candidate) {
    try {
      const resolved = new URL(candidate, base);
      if (resolved.protocol === 'https:' || resolved.protocol === 'http:') image = resolved.toString();
    } catch {
      image = null;
    }
  }

  const rawTitle = meta.get('og:title') || decodeEntities(html.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1] ?? '');
  const title = rawTitle.replace(/\s+/g, ' ').trim().slice(0, 160) || null;
  return { image, title };
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  if (!supabaseUrl || !supabaseAnonKey) return res.status(500).json({ error: 'Konfigurasi Supabase belum lengkap' });

  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) return res.status(401).json({ error: 'Sesi diperlukan' });
  const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user) return res.status(401).json({ error: 'Sesi tidak valid' });
  const permissions = await Promise.all(['creative.view', 'launch.view', 'launch.admin'].map(
    code => supabase.rpc('has_permission', { permission_code: code }),
  ));
  if (!permissions.some(result => result.data)) return res.status(403).json({ error: 'Tidak memiliki akses' });

  let target: URL;
  try {
    target = assertAllowedUrl(String(req.body?.url ?? ''));
  } catch {
    return res.status(400).json({ error: 'Tautan tidak valid' });
  }

  res.setHeader('Cache-Control', 'private, max-age=86400');
  try {
    const page = await fetchPage(target, MAX_REDIRECTS, Date.now() + TIMEOUT_MS);
    if (page.isImage) return res.status(200).json({ image: page.url.toString(), title: null });
    return res.status(200).json(extractPreview(page.html, page.url));
  } catch {
    return res.status(200).json({ image: null, title: null });
  }
}
