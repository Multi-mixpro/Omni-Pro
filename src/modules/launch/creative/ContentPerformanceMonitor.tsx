/**
 * Creative Hub — Monitor Upload Terbaru, Analitik Performa Konten, Auto-Refresh 3/6 Jam & Laporan Telegram.
 * Mendeteksi konten upload terbaru di seluruh platform sosmed (TikTok, Instagram, YouTube, dll.),
 * menghitung Engagement Rate (ER%), peringkat performa, serta mendukung auto-refresh setiap 3 atau 6 jam.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  Clock,
  Copy,
  ExternalLink,
  Eye,
  Flame,
  Heart,
  Loader2,
  MessageCircle,
  Radio,
  RefreshCw,
  Search,
  Send,
  Share2,
  TrendingUp,
} from 'lucide-react';
import { useWorkspaceUnits } from '../data/businessWorkspace';
import { pushReportToTelegram } from './aiRepository';
import { channelPlatforms } from './channelRepository';
import {
  allSyncedPosts,
  triggerCloudAccountSync,
  type SyncedPostWithAccount,
} from './commandRepository';
import { button, errorText, field, primary } from './CreativeForms';

type RefreshIntervalHours = 0 | 3 | 6;
type SortMode = 'newest' | 'views' | 'er' | 'likes';

const INTERVAL_STORAGE_KEY = 'creative_content_sync_interval_hours';
const AUTO_SYNC_STAMP_KEY = 'creative_content_last_auto_sync_ms';

function readSavedInterval(): RefreshIntervalHours {
  try {
    const raw = Number(localStorage.getItem(INTERVAL_STORAGE_KEY));
    if (raw === 3 || raw === 6 || raw === 0) return raw;
  } catch {
    /* ignore */
  }
  return 6;
}

function compactNum(n: number | null | undefined): string {
  const val = Number(n ?? 0) || 0;
  if (val >= 1_000_000) return `${(val / 1_000_000).toFixed(1).replace(/\.0$/, '')} jt`;
  if (val >= 1_000) return `${(val / 1_000).toFixed(1).replace(/\.0$/, '')} rb`;
  return new Intl.NumberFormat('id-ID').format(Math.round(val));
}

function calcEr(p: SyncedPostWithAccount): number | null {
  const views = Number(p.views ?? 0);
  if (!Number.isFinite(views) || views <= 0) return null;
  const eng = (Number(p.likes ?? 0) || 0) + (Number(p.comments ?? 0) || 0) + (Number(p.shares ?? 0) || 0);
  return Number(((eng / views) * 100).toFixed(2));
}

function formatWibDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Jakarta',
  }).format(d);
}

function formatAgeLabel(iso: string | null | undefined): string {
  if (!iso) return 'Belum pernah';
  const ms = Date.now() - Date.parse(iso);
  if (!Number.isFinite(ms) || ms < 0) return 'Baru saja';
  const mins = Math.floor(ms / 60_000);
  if (mins < 1) return 'Baru saja';
  if (mins < 60) return `${mins} mnt lalu`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} jam ${mins % 60} mnt lalu`;
  return `${Math.floor(hrs / 24)} hari lalu`;
}

export function ContentPerformanceMonitor({
  userId,
  unit,
  canEdit,
}: {
  userId: string;
  unit: string;
  canEdit: boolean;
}) {
  const client = useQueryClient();
  const units = useWorkspaceUnits();

  const [intervalHours, setIntervalHours] = useState<RefreshIntervalHours>(readSavedInterval);
  const [platformFilter, setPlatformFilter] = useState('');
  const [accountFilter, setAccountFilter] = useState('');
  const [sortMode, setSortMode] = useState<SortMode>('newest');
  const [searchQuery, setSearchQuery] = useState('');
  const [notice, setNotice] = useState('');
  const [copiedCmd, setCopiedCmd] = useState(false);

  const unitIdParam = unit !== 'all' && unit !== 'unassigned' ? unit : null;

  const query = useQuery({
    queryKey: ['creative', userId, 'content-monitor', unit],
    queryFn: ({ signal }) => allSyncedPosts(unit, signal, 140),
    staleTime: 60_000,
    refetchInterval: intervalHours > 0 ? Math.min(intervalHours * 3_600_000, 3_600_000) : false,
  });

  const syncMut = useMutation({
    mutationFn: () => triggerCloudAccountSync({ business_unit_id: unitIdParam }),
    onSuccess: (res) => {
      try {
        localStorage.setItem(AUTO_SYNC_STAMP_KEY, String(Date.now()));
      } catch {
        /* ignore */
      }
      setNotice(
        `Sync selesai: ${res.synced_ok}/${res.total} akun diperbarui. Feed & analitik konten terbaru dimuat ulang.`,
      );
      void client.invalidateQueries({ queryKey: ['creative', userId, 'content-monitor'] });
      void client.invalidateQueries({ queryKey: ['creative', userId, 'accounts'] });
    },
  });

  const telegramMut = useMutation({
    mutationFn: (syncFirst: boolean) =>
      pushReportToTelegram({
        kind: 'content_performance',
        business_unit_id: unitIdParam,
        window_hours: intervalHours > 0 ? intervalHours : 6,
        sync_first: syncFirst,
      }),
    onSuccess: (res) => {
      setNotice(
        `Laporan performa & upload terbaru terkirim ke Telegram (${res.delivery.sent}/${res.delivery.total} penerima).`,
      );
      void client.invalidateQueries({ queryKey: ['creative', userId, 'content-monitor'] });
    },
  });

  const handleIntervalChange = (next: RefreshIntervalHours) => {
    setIntervalHours(next);
    try {
      localStorage.setItem(INTERVAL_STORAGE_KEY, String(next));
    } catch {
      /* ignore */
    }
  };

  const accounts = query.data?.accounts ?? [];
  const posts = query.data?.posts ?? [];

  const latestSyncIso = useMemo(() => {
    const timestamps = [
      ...accounts.map((a) => a.last_synced_at).filter(Boolean),
      ...posts.map((p) => p.synced_at).filter(Boolean),
    ] as string[];
    if (!timestamps.length) return null;
    return timestamps.sort((a, b) => Date.parse(b) - Date.parse(a))[0];
  }, [accounts, posts]);

  // Auto-refresh scheduler (3 jam / 6 jam) while tab is active
  const autoSyncTriggeredRef = useRef(false);
  useEffect(() => {
    if (!canEdit || intervalHours === 0 || !query.isSuccess) return;
    const intervalMs = intervalHours * 3_600_000;

    const maybeRunAutoSync = () => {
      if (syncMut.isPending) return;
      let lastStamp = latestSyncIso ? Date.parse(latestSyncIso) : 0;
      try {
        const localStamp = Number(localStorage.getItem(AUTO_SYNC_STAMP_KEY) || 0);
        if (localStamp > lastStamp) lastStamp = localStamp;
      } catch {
        /* ignore */
      }
      if (!lastStamp || Date.now() - lastStamp >= intervalMs) {
        try {
          localStorage.setItem(AUTO_SYNC_STAMP_KEY, String(Date.now()));
        } catch {
          /* ignore */
        }
        syncMut.mutate();
      }
    };

    if (!autoSyncTriggeredRef.current) {
      autoSyncTriggeredRef.current = true;
      maybeRunAutoSync();
    }
    const timer = window.setInterval(maybeRunAutoSync, 15 * 60_000);
    return () => window.clearInterval(timer);
  }, [canEdit, intervalHours, latestSyncIso, query.isSuccess, syncMut]);

  const unitMap = useMemo(() => new Map((units.data ?? []).map((u) => [u.id, u.name])), [units.data]);

  const nowMs = Date.now();
  const windowCutoffMs = nowMs - (intervalHours > 0 ? intervalHours : 6) * 3_600_000;
  const dayCutoffMs = nowMs - 24 * 3_600_000;

  const enrichedPosts = useMemo(() => {
    return posts.map((p) => {
      const er = calcEr(p);
      const pubMs = p.published_at ? Date.parse(p.published_at) : 0;
      const isNew24h = pubMs > 0 && pubMs >= dayCutoffMs;
      const isNewWindow = pubMs > 0 && pubMs >= windowCutoffMs;
      return { ...p, er, isNew24h, isNewWindow };
    });
  }, [posts, dayCutoffMs, windowCutoffMs]);

  const avgViewsAll = useMemo(() => {
    if (!enrichedPosts.length) return 0;
    return Math.round(enrichedPosts.reduce((s, p) => s + (Number(p.views ?? 0) || 0), 0) / enrichedPosts.length);
  }, [enrichedPosts]);

  const kpis = useMemo(() => {
    const totalViews = enrichedPosts.reduce((s, p) => s + (Number(p.views ?? 0) || 0), 0);
    const totalLikes = enrichedPosts.reduce((s, p) => s + (Number(p.likes ?? 0) || 0), 0);
    const totalComments = enrichedPosts.reduce((s, p) => s + (Number(p.comments ?? 0) || 0), 0);
    const totalShares = enrichedPosts.reduce((s, p) => s + (Number(p.shares ?? 0) || 0), 0);
    const ers = enrichedPosts.map((p) => p.er).filter((v): v is number => v !== null);
    const avgEr = ers.length ? Number((ers.reduce((s, v) => s + v, 0) / ers.length).toFixed(2)) : null;
    const new24h = enrichedPosts.filter((p) => p.isNew24h).length;
    return {
      totalPosts: enrichedPosts.length,
      new24h,
      totalViews,
      avgViews: avgViewsAll,
      totalEngagement: totalLikes + totalComments + totalShares,
      totalLikes,
      totalComments,
      totalShares,
      avgEr,
    };
  }, [enrichedPosts, avgViewsAll]);

  const platformRollup = useMemo(() => {
    const plats = [...new Set([...accounts.map((a) => a.platform), ...enrichedPosts.map((p) => p.platform)])].sort();
    return plats.map((plat) => {
      const platAccs = accounts.filter((a) => a.platform === plat);
      const platPosts = enrichedPosts.filter((p) => p.platform === plat);
      const views = platPosts.reduce((s, p) => s + (Number(p.views ?? 0) || 0), 0);
      const ers = platPosts.map((p) => p.er).filter((v): v is number => v !== null);
      const avgEr = ers.length ? Number((ers.reduce((s, v) => s + v, 0) / ers.length).toFixed(2)) : null;
      const topPost = [...platPosts].sort((a, b) => (b.views ?? 0) - (a.views ?? 0))[0];
      return {
        platform: plat,
        accountsCount: platAccs.length,
        postsCount: platPosts.length,
        new24h: platPosts.filter((p) => p.isNew24h).length,
        totalViews: views,
        avgViews: platPosts.length ? Math.round(views / platPosts.length) : 0,
        avgEr,
        topPost,
      };
    });
  }, [accounts, enrichedPosts]);

  const visiblePosts = useMemo(() => {
    return enrichedPosts
      .filter((p) => {
        if (platformFilter && p.platform !== platformFilter) return false;
        if (accountFilter && p.account_id !== accountFilter) return false;
        if (searchQuery.trim()) {
          const q = searchQuery.trim().toLowerCase();
          if (
            !p.title.toLowerCase().includes(q) &&
            !p.account_handle.toLowerCase().includes(q) &&
            !p.platform.toLowerCase().includes(q)
          ) {
            return false;
          }
        }
        return true;
      })
      .sort((a, b) => {
        if (sortMode === 'views') return (b.views ?? 0) - (a.views ?? 0);
        if (sortMode === 'er') return (b.er ?? -1) - (a.er ?? -1);
        if (sortMode === 'likes') return (b.likes ?? 0) - (a.likes ?? 0);
        const aMs = a.published_at ? Date.parse(a.published_at) : 0;
        const bMs = b.published_at ? Date.parse(b.published_at) : 0;
        return bMs - aMs;
      });
  }, [enrichedPosts, platformFilter, accountFilter, searchQuery, sortMode]);

  const workerLoopCmd = `python tools/sync_social_accounts.py --loop-hours ${intervalHours > 0 ? intervalHours : 3} --notify-telegram`;

  return (
    <div className="space-y-4">
      {/* HEADER & 3H/6H AUTO-REFRESH CONTROLS */}
      <section className="sa-surface p-4 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Radio className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Radar Upload Terbaru &amp; Analitik Performa Konten
              </h2>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-200">
                <Clock className="h-3 w-3" />
                Sync terakhir: {formatAgeLabel(latestSyncIso)}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Deteksi otomatis upload terbaru di TikTok, Instagram, dan YouTube, pantau Views &amp; Engagement Rate (ER%), serta kirim laporan berkala ke Telegram.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {/* Auto-Refresh 3h / 6h / Manual Selector */}
            <div
              className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs dark:border-slate-700 dark:bg-slate-800/80"
              role="group"
              aria-label="Interval auto-refresh konten"
            >
              {([3, 6, 0] as RefreshIntervalHours[]).map((hrs) => (
                <button
                  key={hrs}
                  type="button"
                  onClick={() => handleIntervalChange(hrs)}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-bold transition-colors ${
                    intervalHours === hrs
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  {hrs === 0 ? 'Manual' : `Tiap ${hrs} Jam`}
                </button>
              ))}
            </div>

            {canEdit && (
              <>
                <button
                  type="button"
                  disabled={syncMut.isPending}
                  onClick={() => syncMut.mutate()}
                  className={`${button} !h-8 !px-2.5 !text-xs`}
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${syncMut.isPending ? 'animate-spin' : ''}`} />
                  <span>{syncMut.isPending ? 'Menarik Feed…' : 'Refresh Platform'}</span>
                </button>
                <button
                  type="button"
                  disabled={telegramMut.isPending}
                  onClick={() => telegramMut.mutate(false)}
                  className={`${primary} !h-8 !px-3 !text-xs`}
                >
                  {telegramMut.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                  <span>{telegramMut.isPending ? 'Mengirim…' : 'Kirim Laporan Telegram'}</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* KPI Rollup */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/40">
            <span className="text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">
              Konten Terpantau
            </span>
            <div className="mt-1 flex items-baseline gap-2">
              <strong className="font-mono text-xl font-extrabold text-slate-900 dark:text-white">
                {kpis.totalPosts}
              </strong>
              {kpis.new24h > 0 && (
                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200">
                  +{kpis.new24h} baru 24j
                </span>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/40">
            <span className="text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">
              Total Views / Rata-rata
            </span>
            <div className="mt-1 flex items-baseline gap-2">
              <strong className="font-mono text-xl font-extrabold text-indigo-600 dark:text-indigo-400">
                {compactNum(kpis.totalViews)}
              </strong>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                avg {compactNum(kpis.avgViews)}/konten
              </span>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/40">
            <span className="text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">
              Total Interaksi
            </span>
            <div className="mt-1 flex items-baseline gap-2">
              <strong className="font-mono text-xl font-extrabold text-rose-600 dark:text-rose-400">
                {compactNum(kpis.totalEngagement)}
              </strong>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                ❤️ {compactNum(kpis.totalLikes)} · 💬 {compactNum(kpis.totalComments)}
              </span>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/40">
            <span className="text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">
              Rata-rata Engagement Rate
            </span>
            <div className="mt-1 flex items-baseline gap-2">
              <strong className="font-mono text-xl font-extrabold text-teal-600 dark:text-teal-400">
                {kpis.avgEr !== null ? `${kpis.avgEr}%` : '—'}
              </strong>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                {accounts.length} akun aktif
              </span>
            </div>
          </div>
        </div>

        {/* Automation Worker Tip */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-200/70 bg-indigo-50/50 px-3 py-2 text-xs text-indigo-950 dark:border-indigo-500/30 dark:bg-indigo-950/25 dark:text-indigo-200">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" />
            <span>
              <strong>Otomatisasi 3/6 Jam + Telegram:</strong> Browser auto-refresh saat dibuka ({intervalHours === 0 ? 'Manual' : `setiap ${intervalHours} jam`}). Untuk tarik feed TikTok/IG terus-menerus &amp; push Telegram otomatis dari PC:
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              navigator.clipboard
                .writeText(workerLoopCmd)
                .then(() => {
                  setCopiedCmd(true);
                  setTimeout(() => setCopiedCmd(false), 2000);
                })
                .catch(() => {});
            }}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-indigo-300 bg-white px-2.5 py-1 font-mono text-[11px] font-bold text-indigo-900 hover:bg-indigo-100 dark:border-indigo-500/40 dark:bg-slate-900 dark:text-indigo-200"
          >
            <Copy className="h-3 w-3" />
            <span>{copiedCmd ? 'Perintah Tersalin!' : 'Salin Loop Worker 3/6j'}</span>
          </button>
        </div>

        {notice && (
          <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-200">
            {notice}
          </p>
        )}
        {(syncMut.isError || telegramMut.isError || query.isError) && (
          <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-200">
            {errorText(syncMut.error ?? telegramMut.error ?? query.error)}
          </p>
        )}
      </section>

      {/* PLATFORM BREAKDOWN CARDS */}
      {platformRollup.length > 0 && (
        <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {platformRollup.map((pr) => {
            const label =
              channelPlatforms[pr.platform as keyof typeof channelPlatforms] ?? pr.platform.toUpperCase();
            return (
              <div
                key={pr.platform}
                className="sa-surface p-3.5 space-y-2 border border-slate-200 dark:border-slate-800"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <TrendingUp className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                    <strong className="text-sm font-bold text-slate-900 dark:text-white">{label}</strong>
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      {pr.accountsCount} akun
                    </span>
                  </div>
                  {pr.new24h > 0 && (
                    <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200">
                      🆕 {pr.new24h} baru
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div className="rounded-lg bg-slate-50 p-2 dark:bg-slate-900/50">
                    <span className="block text-[10px] text-slate-500">Konten</span>
                    <strong className="font-mono text-sm font-bold text-slate-900 dark:text-white">
                      {pr.postsCount}
                    </strong>
                  </div>
                  <div className="rounded-lg bg-slate-50 p-2 dark:bg-slate-900/50">
                    <span className="block text-[10px] text-slate-500">Avg Views</span>
                    <strong className="font-mono text-sm font-bold text-indigo-600 dark:text-indigo-400">
                      {compactNum(pr.avgViews)}
                    </strong>
                  </div>
                  <div className="rounded-lg bg-slate-50 p-2 dark:bg-slate-900/50">
                    <span className="block text-[10px] text-slate-500">Avg ER%</span>
                    <strong className="font-mono text-sm font-bold text-teal-600 dark:text-teal-400">
                      {pr.avgEr !== null ? `${pr.avgEr}%` : '—'}
                    </strong>
                  </div>
                </div>

                {pr.topPost ? (
                  <a
                    href={pr.topPost.published_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50/70 px-2.5 py-1.5 text-[11px] text-slate-700 hover:border-indigo-300 hover:text-indigo-700 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-300"
                  >
                    <span className="truncate">
                      🏆 <strong>{compactNum(pr.topPost.views)}</strong> · {pr.topPost.title}
                    </span>
                    <ExternalLink className="h-3 w-3 shrink-0" />
                  </a>
                ) : (
                  <p className="text-[11px] text-slate-400 italic">
                    Belum ada postingan tersinkron untuk platform ini.
                  </p>
                )}
              </div>
            );
          })}
        </section>
      )}

      {/* LATEST UPLOAD FEED & PERFORMANCE LEADERBOARD */}
      <section className="sa-surface p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
            <div className="relative min-w-[180px] flex-1 max-w-xs">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari judul konten atau @akun…"
                className={`${field} !h-8 !pl-8 !py-1 !text-xs`}
              />
            </div>

            <select
              aria-label="Filter platform konten"
              value={platformFilter}
              onChange={(e) => setPlatformFilter(e.target.value)}
              className={`${field} !h-8 !w-auto !py-1 !px-2.5 !text-xs`}
            >
              <option value="">Semua platform</option>
              {platformRollup.map((p) => (
                <option key={p.platform} value={p.platform}>
                  {channelPlatforms[p.platform as keyof typeof channelPlatforms] ?? p.platform} ({p.postsCount})
                </option>
              ))}
            </select>

            <select
              aria-label="Filter akun"
              value={accountFilter}
              onChange={(e) => setAccountFilter(e.target.value)}
              className={`${field} !h-8 !w-auto max-w-[180px] !py-1 !px-2.5 !text-xs`}
            >
              <option value="">Semua akun ({accounts.length})</option>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.handle} ({a.platform})
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <select
              aria-label="Urutkan performa konten"
              value={sortMode}
              onChange={(e) => setSortMode(e.target.value as SortMode)}
              className={`${field} !h-8 !w-auto !py-1 !px-2.5 !text-xs font-semibold`}
            >
              <option value="newest">Urutkan: Upload Terbaru</option>
              <option value="views">Urutkan: Views Tertinggi</option>
              <option value="er">Urutkan: ER% Tertinggi</option>
              <option value="likes">Urutkan: Likes Tertinggi</option>
            </select>
          </div>
        </div>

        {query.isPending ? (
          <p className="py-8 text-center text-xs text-slate-500">Memuat feed konten &amp; performa platform…</p>
        ) : visiblePosts.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
            <p className="font-semibold text-slate-700 dark:text-slate-200">
              Belum ada konten tersinkron untuk filter ini.
            </p>
            <p className="mt-1">
              Klik <strong>Refresh Platform</strong> di atas atau jalankan Local PC Worker untuk menarik 10 upload terbaru per akun TikTok, Instagram, dan YouTube.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:bg-slate-900/70 dark:border-slate-800 dark:text-slate-400">
                  <th className="py-2.5 px-3">Konten &amp; Akun</th>
                  <th className="py-2.5 px-2.5 w-24">Platform</th>
                  <th className="py-2.5 px-2.5 w-32">Tayang (WIB)</th>
                  <th className="py-2.5 px-2.5 text-right w-24">Views</th>
                  <th className="py-2.5 px-2.5 text-right w-36">Interaksi</th>
                  <th className="py-2.5 px-2.5 text-right w-28">ER% &amp; Status</th>
                  <th className="py-2.5 px-2.5 text-center w-14">Link</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white dark:divide-slate-800 dark:bg-[#111827]">
                {visiblePosts.map((p) => {
                  const views = Number(p.views ?? 0);
                  const tier =
                    views >= Math.max(avgViewsAll * 2, 1000)
                      ? { label: 'Viral', cls: 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-200' }
                      : views >= Math.max(avgViewsAll, 300)
                        ? { label: 'Bagus', cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200' }
                        : views > 0
                          ? { label: 'Normal', cls: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300' }
                          : { label: 'Baru', cls: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-500/20 dark:text-indigo-200' };
                  const unitLabel = p.business_unit_id ? unitMap.get(p.business_unit_id) : undefined;

                  return (
                    <tr key={p.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                      <td className="py-2.5 px-3">
                        <div className="flex items-start gap-2.5 min-w-[220px]">
                          {p.thumbnail_url ? (
                            <img
                              src={p.thumbnail_url}
                              alt=""
                              loading="lazy"
                              className="h-11 w-11 shrink-0 rounded-lg border border-slate-200 object-cover bg-slate-100 dark:border-slate-700"
                            />
                          ) : (
                            <div className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-slate-100 text-slate-400 dark:bg-slate-800">
                              <Eye className="h-4 w-4" />
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1">
                              {p.isNew24h && (
                                <span className="rounded bg-emerald-600 px-1.5 py-0.5 text-[9px] font-extrabold uppercase text-white">
                                  BARU
                                </span>
                              )}
                              <a
                                href={p.published_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="font-bold text-slate-900 hover:text-indigo-600 dark:text-slate-100 dark:hover:text-indigo-400 line-clamp-2"
                              >
                                {p.title || 'Konten tanpa judul'}
                              </a>
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                              <span className="font-semibold text-slate-700 dark:text-slate-300">
                                {p.account_handle}
                              </span>
                              {unitLabel && <span>· {unitLabel}</span>}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="py-2.5 px-2.5">
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                          {p.platform}
                        </span>
                      </td>

                      <td className="py-2.5 px-2.5 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                        {formatWibDateTime(p.published_at)}
                      </td>

                      <td className="py-2.5 px-2.5 text-right font-mono font-extrabold text-slate-900 dark:text-white">
                        {compactNum(p.views)}
                      </td>

                      <td className="py-2.5 px-2.5 text-right">
                        <div className="inline-flex items-center gap-2 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                          <span className="inline-flex items-center gap-0.5" title="Likes">
                            <Heart className="h-3 w-3 text-rose-500" /> {compactNum(p.likes)}
                          </span>
                          <span className="inline-flex items-center gap-0.5" title="Komentar">
                            <MessageCircle className="h-3 w-3 text-sky-500" /> {compactNum(p.comments)}
                          </span>
                          <span className="inline-flex items-center gap-0.5" title="Shares">
                            <Share2 className="h-3 w-3 text-emerald-500" /> {compactNum(p.shares)}
                          </span>
                        </div>
                      </td>

                      <td className="py-2.5 px-2.5 text-right">
                        <div className="flex flex-col items-end gap-0.5">
                          <span className="font-mono font-bold text-slate-800 dark:text-slate-100">
                            {p.er !== null ? `${p.er}%` : '—'}
                          </span>
                          <span className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[9px] font-bold ${tier.cls}`}>
                            {tier.label === 'Viral' && <Flame className="h-2.5 w-2.5" />}
                            {tier.label}
                          </span>
                        </div>
                      </td>

                      <td className="py-2.5 px-2.5 text-center">
                        <a
                          href={p.published_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          title="Buka konten asli"
                          className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:border-indigo-400 hover:text-indigo-600 dark:border-slate-700 dark:text-slate-300"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
