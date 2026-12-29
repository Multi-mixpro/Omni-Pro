/**
 * Social Media Latest-Upload Detector & Content Performance Analytics Engine (Server-Only).
 * Aggregates `creative_synced_posts`, `creative_accounts`, and `creative_account_snapshots`
 * for 3h/6h pulse reports, Telegram alerts, and Creative Hub analytics.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { escapeHtml } from './telegramBot.js';

export interface ContentPerformancePostItem {
  id: string;
  account_id: string;
  handle: string;
  unit_name: string;
  platform: string;
  title: string;
  published_url: string;
  published_at: string | null;
  synced_at: string;
  views: number;
  likes: number;
  comments: number;
  shares: number;
  engagement_rate: number | null;
  is_new_in_window: boolean;
}

export interface PlatformPerformanceSummary {
  platform: string;
  accounts_count: number;
  posts_7d: number;
  new_uploads_window: number;
  total_views: number;
  avg_views: number;
  total_likes: number;
  total_comments: number;
  total_shares: number;
  avg_er: number | null;
  top_post_title: string;
  top_post_views: number;
}

export interface ContentPerformanceDigest {
  generatedAtWib: string;
  windowHours: number;
  totalAccounts: number;
  syncedAccounts: number;
  totalPostsTracked: number;
  newUploadsInWindow: ContentPerformancePostItem[];
  recentPosts24h: ContentPerformancePostItem[];
  topPosts7d: ContentPerformancePostItem[];
  platformSummaries: PlatformPerformanceSummary[];
  inactiveAccounts: Array<{ handle: string; platform: string; unit_name: string; daily_post_quota: number }>;
  totals: {
    views: number;
    likes: number;
    comments: number;
    shares: number;
    avgEr: number | null;
  };
}

function formatWibNow(): string {
  return new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Jakarta',
  }).format(new Date());
}

function calcEr(views: number, likes: number, comments: number, shares: number): number | null {
  if (!Number.isFinite(views) || views <= 0) return null;
  return Number((((likes + comments + shares) / views) * 100).toFixed(2));
}

function compactNum(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')} jt`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, '')} rb`;
  return new Intl.NumberFormat('id-ID').format(Math.round(n));
}

export async function collectContentPerformanceDigest(
  admin: SupabaseClient,
  options?: { unitId?: string | null; windowHours?: number },
): Promise<ContentPerformanceDigest> {
  const windowHours = Math.min(Math.max(Number(options?.windowHours) || 6, 1), 168);
  const nowMs = Date.now();
  const windowCutoffMs = nowMs - windowHours * 3_600_000;
  const dayCutoffMs = nowMs - 24 * 3_600_000;
  const weekCutoffMs = nowMs - 7 * 24 * 3_600_000;
  const inactiveCutoffMs = nowMs - 72 * 3_600_000;

  let accQuery = admin
    .from('creative_accounts')
    .select('id, business_unit_id, platform, handle, daily_post_quota, sync_status, last_synced_at')
    .eq('is_active', true)
    .limit(100);
  if (options?.unitId) {
    accQuery = accQuery.eq('business_unit_id', options.unitId);
  }

  const [{ data: accountsRaw }, { data: unitsRaw }] = await Promise.all([
    accQuery,
    admin.from('business_units').select('id, name').limit(50),
  ]);

  const unitMap = new Map<string, string>(
    (unitsRaw ?? []).map((u) => [String(u.id), String(u.name ?? 'Umum')]),
  );

  const accounts = (accountsRaw ?? []) as Array<{
    id: string;
    business_unit_id: string | null;
    platform: string;
    handle: string;
    daily_post_quota: number | null;
    sync_status: string | null;
    last_synced_at: string | null;
  }>;

  const accountIds = accounts.map((a) => a.id);
  const accountMap = new Map(accounts.map((a) => [a.id, a]));

  let rawPosts: Array<{
    id: string;
    account_id: string;
    platform: string;
    published_url: string;
    title: string | null;
    published_at: string | null;
    synced_at: string;
    views: number | null;
    likes: number | null;
    comments: number | null;
    shares: number | null;
  }> = [];

  if (accountIds.length > 0) {
    const { data: postsData } = await admin
      .from('creative_synced_posts')
      .select('id, account_id, platform, published_url, title, published_at, synced_at, views, likes, comments, shares')
      .in('account_id', accountIds)
      .order('published_at', { ascending: false, nullsFirst: false })
      .limit(200);
    rawPosts = (postsData ?? []) as typeof rawPosts;
  }

  const items: ContentPerformancePostItem[] = rawPosts.map((p) => {
    const acc = accountMap.get(p.account_id);
    const views = Number(p.views ?? 0) || 0;
    const likes = Number(p.likes ?? 0) || 0;
    const comments = Number(p.comments ?? 0) || 0;
    const shares = Number(p.shares ?? 0) || 0;
    const pubMs = p.published_at ? Date.parse(p.published_at) : 0;
    return {
      id: p.id,
      account_id: p.account_id,
      handle: acc?.handle ?? '@akun',
      unit_name: acc?.business_unit_id ? unitMap.get(acc.business_unit_id) ?? 'Umum' : 'Umum',
      platform: p.platform,
      title: (p.title ?? '').trim() || 'Konten tanpa judul',
      published_url: p.published_url,
      published_at: p.published_at,
      synced_at: p.synced_at,
      views,
      likes,
      comments,
      shares,
      engagement_rate: calcEr(views, likes, comments, shares),
      is_new_in_window: pubMs > 0 && pubMs >= windowCutoffMs,
    };
  });

  const newUploadsInWindow = items.filter((i) => i.is_new_in_window);
  const recentPosts24h = items.filter((i) => i.published_at && Date.parse(i.published_at) >= dayCutoffMs);
  const posts7d = items.filter((i) => !i.published_at || Date.parse(i.published_at) >= weekCutoffMs);
  const topPosts7d = [...(posts7d.length ? posts7d : items)]
    .sort((a, b) => b.views - a.views)
    .slice(0, 5);

  // Per-platform summary
  const platforms = [...new Set([...accounts.map((a) => a.platform), ...items.map((i) => i.platform)])].sort();
  const platformSummaries: PlatformPerformanceSummary[] = platforms.map((plat) => {
    const platAccounts = accounts.filter((a) => a.platform === plat);
    const platPosts = items.filter((i) => i.platform === plat);
    const plat7d = platPosts.filter((i) => !i.published_at || Date.parse(i.published_at) >= weekCutoffMs);
    const base = plat7d.length ? plat7d : platPosts;
    const totalViews = base.reduce((s, p) => s + p.views, 0);
    const totalLikes = base.reduce((s, p) => s + p.likes, 0);
    const totalComments = base.reduce((s, p) => s + p.comments, 0);
    const totalShares = base.reduce((s, p) => s + p.shares, 0);
    const ers = base.map((p) => p.engagement_rate).filter((v): v is number => v !== null);
    const avgEr = ers.length ? Number((ers.reduce((s, v) => s + v, 0) / ers.length).toFixed(2)) : null;
    const top = [...base].sort((a, b) => b.views - a.views)[0];
    return {
      platform: plat,
      accounts_count: platAccounts.length,
      posts_7d: plat7d.length,
      new_uploads_window: platPosts.filter((p) => p.is_new_in_window).length,
      total_views: totalViews,
      avg_views: base.length ? Math.round(totalViews / base.length) : 0,
      total_likes: totalLikes,
      total_comments: totalComments,
      total_shares: totalShares,
      avg_er: avgEr,
      top_post_title: top?.title ?? '-',
      top_post_views: top?.views ?? 0,
    };
  });

  // Accounts with 0 posts in last 72 hours (excluding accounts with 0 quota)
  const latestPostByAccount = new Map<string, number>();
  for (const p of items) {
    const ms = p.published_at ? Date.parse(p.published_at) : 0;
    const prev = latestPostByAccount.get(p.account_id) ?? 0;
    if (ms > prev) latestPostByAccount.set(p.account_id, ms);
  }
  const inactiveAccounts = accounts
    .filter((a) => (a.daily_post_quota ?? 1) > 0 && (latestPostByAccount.get(a.id) ?? 0) < inactiveCutoffMs)
    .map((a) => ({
      handle: a.handle,
      platform: a.platform,
      unit_name: a.business_unit_id ? unitMap.get(a.business_unit_id) ?? 'Umum' : 'Umum',
      daily_post_quota: a.daily_post_quota ?? 1,
    }));

  const totalViews = items.reduce((s, p) => s + p.views, 0);
  const totalLikes = items.reduce((s, p) => s + p.likes, 0);
  const totalComments = items.reduce((s, p) => s + p.comments, 0);
  const totalShares = items.reduce((s, p) => s + p.shares, 0);
  const allErs = items.map((p) => p.engagement_rate).filter((v): v is number => v !== null);
  const avgEr = allErs.length ? Number((allErs.reduce((s, v) => s + v, 0) / allErs.length).toFixed(2)) : null;

  return {
    generatedAtWib: formatWibNow(),
    windowHours,
    totalAccounts: accounts.length,
    syncedAccounts: accounts.filter((a) => a.sync_status === 'ok').length,
    totalPostsTracked: items.length,
    newUploadsInWindow,
    recentPosts24h,
    topPosts7d,
    platformSummaries,
    inactiveAccounts,
    totals: {
      views: totalViews,
      likes: totalLikes,
      comments: totalComments,
      shares: totalShares,
      avgEr,
    },
  };
}

export function formatContentPerformanceTelegramHtml(digest: ContentPerformanceDigest): string {
  const lines: string[] = [
    `<b>📡 Radar Konten &amp; Performa Sosmed — MIX-PRO</b>`,
    `<i>${escapeHtml(digest.generatedAtWib)} · Jendela cek ${digest.windowHours} jam</i>`,
    `• Akun Aktif: <b>${digest.syncedAccounts}/${digest.totalAccounts}</b> tersinkron · Konten terpantau: <b>${digest.totalPostsTracked}</b>`,
    `• Total Views: <b>${compactNum(digest.totals.views)}</b> · ❤️ ${compactNum(digest.totals.likes)} · 💬 ${compactNum(digest.totals.comments)} · 🔁 ${compactNum(digest.totals.shares)}${digest.totals.avgEr !== null ? ` · ER <b>${digest.totals.avgEr}%</b>` : ''}`,
  ];

  if (digest.platformSummaries.length > 0) {
    lines.push('', '<b>📊 Ringkasan per Platform:</b>');
    for (const ps of digest.platformSummaries) {
      const erLabel = ps.avg_er !== null ? ` · ER ${ps.avg_er}%` : '';
      const newBadge = ps.new_uploads_window > 0 ? ` · 🆕 ${ps.new_uploads_window} baru` : '';
      lines.push(
        `• <b>${escapeHtml(ps.platform.toUpperCase())}</b> (${ps.accounts_count} akun): ${compactNum(ps.total_views)} views (avg ${compactNum(ps.avg_views)}/konten)${erLabel}${newBadge}`,
      );
    }
  }

  const latestList = digest.newUploadsInWindow.length > 0 ? digest.newUploadsInWindow : digest.recentPosts24h;
  if (latestList.length > 0) {
    lines.push(
      '',
      digest.newUploadsInWindow.length > 0
        ? `<b>🆕 Upload Terbaru (${digest.windowHours} Jam Terakhir — ${latestList.length} konten):</b>`
        : `<b>🕒 Upload 24 Jam Terakhir (${latestList.length} konten):</b>`,
    );
    for (const p of latestList.slice(0, 6)) {
      const er = p.engagement_rate !== null ? ` · ER ${p.engagement_rate}%` : '';
      lines.push(
        `• [${escapeHtml(p.platform.toUpperCase())}] <b>${escapeHtml(p.handle)}</b> — <a href="${escapeHtml(p.published_url)}">${escapeHtml(p.title.slice(0, 65))}</a>\n   👁 ${compactNum(p.views)} · ❤️ ${compactNum(p.likes)} · 💬 ${compactNum(p.comments)}${er}`,
      );
    }
  } else {
    lines.push('', `<i>Belum terdeteksi upload baru dalam ${digest.windowHours}–24 jam terakhir.</i>`);
  }

  if (digest.topPosts7d.length > 0) {
    lines.push('', '<b>🏆 Top Konten Terbaik (7 Hari):</b>');
    for (const [idx, p] of digest.topPosts7d.slice(0, 3).entries()) {
      const er = p.engagement_rate !== null ? ` · ER ${p.engagement_rate}%` : '';
      lines.push(
        `${idx + 1}. <b>${escapeHtml(p.handle)}</b> (${escapeHtml(p.platform)}) — 👁 <b>${compactNum(p.views)}</b>${er}\n   <a href="${escapeHtml(p.published_url)}">${escapeHtml(p.title.slice(0, 65))}</a>`,
      );
    }
  }

  if (digest.inactiveAccounts.length > 0) {
    lines.push('', '<b>⚠️ Akun Belum Upload &gt;72 Jam:</b>');
    for (const acc of digest.inactiveAccounts.slice(0, 5)) {
      lines.push(
        `• ${escapeHtml(acc.handle)} (${escapeHtml(acc.platform)} · ${escapeHtml(acc.unit_name)}) — target ${acc.daily_post_quota}/hari`,
      );
    }
  }

  lines.push('', '<i>Buka Creative Hub → Kanal &amp; Akun → Monitor Konten untuk grafik &amp; refresh 3/6 jam.</i>');
  return lines.join('\n');
}
