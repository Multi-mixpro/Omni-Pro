/**
 * Vercel Serverless Function #11 (within 12-function Hobby cap):
 * Unified Social Account Auto-Sync API (YouTube, Instagram, TikTok).
 *
 *  - GET  /api/accounts-sync?scope=local|all
 *      Worker auth (`Bearer RENDER_WORKER_SECRET` or `CRON_SECRET`) -> lists active accounts for local PC worker.
 *  - POST /api/accounts-sync { action: "sync_cloud", account_id?, business_unit_id? }
 *      Web auth (`authorizeCreativeCaller`, requires edit permission) -> runs cloud YouTube/IG sync immediately.
 *  - POST /api/accounts-sync { action: "push_worker", account_id, followers?, views?, reach?, link_clicks?, posts?: [...] }
 *      Worker auth -> persists local residential PC worker metrics/posts (e.g. TikTok yt-dlp) into Supabase.
 */
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { authorizeCreativeCaller, getSupabaseAdmin } from '../server/creativeAutomation.js';
import {
  persistAccountSyncResult,
  syncCloudAccounts,
  type SyncedPostInput,
} from '../server/socialSync.js';
import { safeSecretEqual } from '../server/telegramBot.js';

export const config = { maxDuration: 60 };

function isWorkerAuthorized(req: VercelRequest): boolean {
  const auth = String(req.headers.authorization ?? '').trim();
  const workerSecret = (process.env.RENDER_WORKER_SECRET ?? '').trim();
  const cronSecret = (process.env.CRON_SECRET ?? '').trim();
  if (workerSecret && safeSecretEqual(auth, `Bearer ${workerSecret}`)) return true;
  if (cronSecret && safeSecretEqual(auth, `Bearer ${cronSecret}`)) return true;
  return false;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'GET') {
    if (!isWorkerAuthorized(req)) {
      return res.status(401).json({ error: 'Worker secret tidak valid.' });
    }
    try {
      const admin = getSupabaseAdmin();
      const scope = String(req.query?.scope ?? 'local').trim().toLowerCase();
      let query = admin
        .from('creative_accounts')
        .select('id, business_unit_id, platform, handle, profile_url, external_account_id, last_synced_at, sync_status')
        .eq('is_active', true)
        .limit(100);
      if (scope === 'local') {
        query = query.in('platform', ['tiktok', 'youtube', 'instagram']);
      }
      const { data, error } = await query;
      if (error) return res.status(500).json({ error: error.message });
      return res.status(200).json({ ok: true, accounts: data ?? [] });
    } catch (err) {
      return res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal memuat daftar akun.' });
    }
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const action = String(req.body?.action ?? 'sync_cloud').trim();

  if (action === 'push_worker') {
    if (!isWorkerAuthorized(req)) {
      return res.status(401).json({ error: 'Worker secret tidak valid.' });
    }
    const accountId = String(req.body?.account_id ?? '').trim();
    if (!accountId) {
      return res.status(400).json({ error: 'account_id wajib diisi.' });
    }
    try {
      const admin = getSupabaseAdmin();
      const { data: account, error: accErr } = await admin
        .from('creative_accounts')
        .select('id, platform')
        .eq('id', accountId)
        .maybeSingle();
      if (accErr || !account) {
        return res.status(404).json({ error: 'Akun tidak ditemukan.' });
      }
      const toNum = (v: unknown): number | null => {
        if (v === null || v === undefined || v === '') return null;
        const n = Number(v);
        return Number.isFinite(n) ? Math.max(0, Math.round(n)) : null;
      };
      const rawPosts = Array.isArray(req.body?.posts) ? (req.body.posts as SyncedPostInput[]) : [];
      const persisted = await persistAccountSyncResult(
        admin,
        { id: account.id as string, platform: account.platform as string },
        {
          syncSource: 'local_worker',
          status: req.body?.error ? 'error' : 'ok',
          error: req.body?.error ? String(req.body.error) : undefined,
          resolvedExternalId: req.body?.external_account_id ? String(req.body.external_account_id) : undefined,
          followers: toNum(req.body?.followers),
          views: toNum(req.body?.views),
          reach: toNum(req.body?.reach),
          linkClicks: toNum(req.body?.link_clicks),
          posts: rawPosts,
          meta: (req.body?.meta && typeof req.body.meta === 'object' ? req.body.meta : {}) as Record<string, unknown>,
        },
      );
      return res.status(200).json({ ok: true, account_id: accountId, ...persisted });
    } catch (err) {
      return res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal menyimpan hasil sync worker.' });
    }
  }

  if (action === 'sync_cloud') {
    const caller = await authorizeCreativeCaller(req, res);
    if (!caller) return;
    if (!caller.canEdit) {
      return res.status(403).json({ error: 'Hanya operator/admin yang dapat menjalankan sinkronisasi akun.' });
    }
    try {
      const summary = await syncCloudAccounts(caller.admin, {
        accountId: req.body?.account_id ? String(req.body.account_id) : null,
        unitId: req.body?.business_unit_id ? String(req.body.business_unit_id) : null,
        timeoutBudgetMs: 25_000,
      });
      return res.status(200).json({ ok: true, ...summary });
    } catch (err) {
      return res.status(500).json({ error: err instanceof Error ? err.message : 'Sinkronisasi cloud gagal.' });
    }
  }

  return res.status(400).json({ error: 'Action tidak dikenal.' });
}
