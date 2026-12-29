/**
 * Shared server-side Supabase helpers for MIX-PRO AI Gemini, Telegram Bot, and Scheduled Automation.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import type { IdeaScoreResult, PerformancePayload } from './geminiCreative.js';

const AUTH_OPTS = { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false };

export function getSupabaseConfig() {
  const url = (process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL ?? '').trim().replace(/\/+$/, '');
  const anonKey = (process.env.SUPABASE_ANON_KEY ?? process.env.VITE_SUPABASE_ANON_KEY ?? '').trim();
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim();
  return { url, anonKey, serviceKey };
}

export function getSupabaseAdmin(): SupabaseClient {
  const { url, serviceKey } = getSupabaseConfig();
  if (!url || !serviceKey) {
    throw new Error('SUPABASE_URL atau SUPABASE_SERVICE_ROLE_KEY belum dikonfigurasi.');
  }
  return createClient(url, serviceKey, { auth: AUTH_OPTS });
}

export async function authorizeCreativeCaller(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store');
  const { url, anonKey, serviceKey } = getSupabaseConfig();
  if (!url || !anonKey || !serviceKey) {
    res.status(503).json({ error: 'Konfigurasi server Supabase belum lengkap.' });
    return null;
  }
  const token = /^Bearer\s+(\S+)$/i.exec(req.headers.authorization ?? '')?.[1];
  if (!token) {
    res.status(401).json({ error: 'Sesi diperlukan. Silakan masuk kembali.' });
    return null;
  }
  const caller = createClient(url, anonKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: AUTH_OPTS,
  });
  const { data, error } = await caller.auth.getUser(token);
  if (error || !data.user) {
    res.status(401).json({ error: 'Sesi tidak valid.' });
    return null;
  }
  const [active, canView, canEdit, isAdmin] = await Promise.all([
    caller.rpc('is_active_user'),
    caller.rpc('has_permission', { permission_code: 'launch.view' }),
    caller.rpc('has_permission', { permission_code: 'launch.edit' }),
    caller.rpc('has_permission', { permission_code: 'launch.admin' }),
  ]);
  if (!active.data || (!canView.data && !canEdit.data && !isAdmin.data)) {
    res.status(403).json({ error: 'Tidak memiliki akses ke ruang kerja Creative.' });
    return null;
  }
  return {
    user: data.user,
    canEdit: Boolean(canEdit.data || isAdmin.data),
    isAdmin: Boolean(isAdmin.data),
    admin: createClient(url, serviceKey, { auth: AUTH_OPTS }),
  };
}

export function getJakartaDateString(now = new Date()): string {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Jakarta' }).format(now);
}

export function getJakartaDateTimeLabel(now = new Date()): string {
  return new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Jakarta',
  }).format(now) + ' WIB';
}

export function detectPlatformFromUrl(url: string): 'instagram' | 'tiktok' | 'youtube' | 'other' {
  const low = url.toLowerCase();
  if (low.includes('instagram.com') || low.includes('instagr.am')) return 'instagram';
  if (low.includes('tiktok.com')) return 'tiktok';
  if (low.includes('youtube.com') || low.includes('youtu.be')) return 'youtube';
  return 'other';
}

export async function collectCreativeSnapshot(
  admin: SupabaseClient,
  unitId?: string | null,
): Promise<{
  payload: PerformancePayload;
  reviewTasks: Array<{ id: string; title: string; platform: string; due_on: string | null; output_url: string | null }>;
  overdueTasks: Array<{ id: string; title: string; status: string; due_on: string | null }>;
}> {
  const todayWib = getJakartaDateString();

  let tasksQuery = admin
    .from('creative_tasks')
    .select('id, title, status, platform, due_on, output_url, business_unit_id')
    .neq('status', 'cancelled')
    .limit(500);
  let accountsQuery = admin
    .from('creative_accounts')
    .select('id, handle, platform, business_unit_id, is_active')
    .eq('is_active', true)
    .limit(200);
  let activationsQuery = admin
    .from('creative_channel_activations')
    .select('id, name, platform, distribution, budget_idr, spent_idr, metric, target_result, actual_result, status')
    .neq('status', 'cancelled')
    .order('review_on', { ascending: true })
    .limit(50);

  if (unitId) {
    tasksQuery = tasksQuery.eq('business_unit_id', unitId);
    accountsQuery = accountsQuery.eq('business_unit_id', unitId);
  }

  const [unitsRes, tasksRes, accountsRes, snapshotsRes, pubsRes, activationsRes] = await Promise.all([
    admin.from('business_units').select('id, name').limit(50),
    tasksQuery,
    accountsQuery,
    admin
      .from('creative_account_snapshots')
      .select('account_id, period_end, followers, views, reach, link_clicks')
      .order('period_end', { ascending: false })
      .limit(300),
    admin.from('creative_publications').select('id, account_id').limit(500),
    activationsQuery,
  ]);

  const unitMap = new Map<string, string>(
    ((unitsRes.data ?? []) as Array<{ id: string; name: string }>).map((u) => [u.id, u.name]),
  );

  const taskRows = (tasksRes.data ?? []) as Array<{
    id: string;
    title: string;
    status: string;
    platform: string;
    due_on: string | null;
    output_url: string | null;
  }>;

  const taskCounts = {
    total: taskRows.length,
    todo: 0,
    doing: 0,
    review: 0,
    ready: 0,
    done: 0,
    blocked: 0,
    overdue: 0,
  };

  const reviewTasks: Array<{ id: string; title: string; platform: string; due_on: string | null; output_url: string | null }> = [];
  const overdueTasks: Array<{ id: string; title: string; status: string; due_on: string | null }> = [];

  for (const t of taskRows) {
    if (t.status in taskCounts) {
      taskCounts[t.status as keyof typeof taskCounts] += 1;
    }
    if (t.status === 'review') {
      reviewTasks.push({ id: t.id, title: t.title, platform: t.platform, due_on: t.due_on, output_url: t.output_url });
    }
    if (t.status !== 'done' && t.due_on && t.due_on < todayWib) {
      taskCounts.overdue += 1;
      overdueTasks.push({ id: t.id, title: t.title, status: t.status, due_on: t.due_on });
    }
  }

  const latestSnapByAccount = new Map<
    string,
    { followers: number | null; views: number | null; reach: number | null; link_clicks: number | null }
  >();
  for (const s of (snapshotsRes.data ?? []) as Array<{
    account_id: string;
    followers: number | null;
    views: number | null;
    reach: number | null;
    link_clicks: number | null;
  }>) {
    if (!latestSnapByAccount.has(s.account_id)) {
      latestSnapByAccount.set(s.account_id, s);
    }
  }

  const pubCountByAccount = new Map<string, number>();
  for (const p of (pubsRes.data ?? []) as Array<{ account_id: string }>) {
    pubCountByAccount.set(p.account_id, (pubCountByAccount.get(p.account_id) ?? 0) + 1);
  }

  const accounts = ((accountsRes.data ?? []) as Array<{
    id: string;
    handle: string;
    platform: string;
    business_unit_id: string;
  }>).map((a) => {
    const snap = latestSnapByAccount.get(a.id);
    return {
      handle: a.handle,
      platform: a.platform,
      unitName: unitMap.get(a.business_unit_id) ?? 'Unit',
      followers: snap?.followers ?? null,
      views: snap?.views ?? null,
      reach: snap?.reach ?? null,
      linkClicks: snap?.link_clicks ?? null,
      publicationsCount: pubCountByAccount.get(a.id) ?? 0,
    };
  });

  const activations = ((activationsRes.data ?? []) as Array<{
    name: string;
    platform: string;
    distribution: string;
    budget_idr: number | null;
    spent_idr: number | null;
    metric: string;
    target_result: number | null;
    actual_result: number | null;
    status: string;
  }>).map((act) => ({
    name: act.name,
    platform: act.platform,
    distribution: act.distribution,
    budgetIdr: Number(act.budget_idr ?? 0),
    spentIdr: Number(act.spent_idr ?? 0),
    metric: act.metric,
    targetResult: Number(act.target_result ?? 0),
    actualResult: Number(act.actual_result ?? 0),
    status: act.status,
  }));

  return {
    payload: {
      generatedAtWib: getJakartaDateTimeLabel(),
      scopeLabel: unitId ? unitMap.get(unitId) ?? 'Unit terpilih' : 'Seluruh Unit Usaha MIX-PRO',
      tasks: taskCounts,
      accounts,
      activations,
    },
    reviewTasks: reviewTasks.slice(0, 8),
    overdueTasks: overdueTasks.slice(0, 8),
  };
}

export async function saveScoredIdeaToBank(
  admin: SupabaseClient,
  input: {
    url?: string;
    title: string;
    scoreResult: IdeaScoreResult;
    businessUnitId?: string | null;
  },
) {
  const platform = input.url ? detectPlatformFromUrl(input.url) : 'instagram';
  const cleanTitle = `[${input.scoreResult.verdict} ${input.scoreResult.score}] ${input.title}`.slice(0, 155);
  const twistLines = input.scoreResult.twist_options
    .map((o, idx) => `${idx + 1}. [${o.angle} | VO: ${o.recommended_voice}] ${o.pivot_line}`)
    .join('\n');
  const brief = [
    `Klaster: ${input.scoreResult.recommended_cluster} | Appetite-Safe Halal: ${input.scoreResult.appetite_safe_halal ? 'YA' : 'TIDAK'}`,
    `Hook 3s: ${input.scoreResult.hook_3s_score}/30 | Plot Tension: ${input.scoreResult.plot_tension_score}/30`,
    `Analisa AI: ${input.scoreResult.reason}`,
    twistLines ? `\nOpsi Twist / Hook:\n${twistLines}` : '',
  ]
    .filter(Boolean)
    .join('\n')
    .slice(0, 1950);

  const row: Record<string, unknown> = {
    title: cleanTitle,
    brief,
    platform,
    reference_urls: input.url ? [input.url] : [],
    prioritized: input.scoreResult.verdict === 'S-TIER',
  };
  if (input.businessUnitId) {
    row.business_unit_id = input.businessUnitId;
  }

  const { data, error } = await admin.from('creative_ideas').insert(row).select('id, title').single();
  if (error) throw new Error(`Gagal menyimpan ide ke MIX-PRO: ${error.message}`);
  return data as { id: string; title: string };
}

export async function logAiReportSafe(
  admin: SupabaseClient,
  record: {
    report_kind: 'idea_score' | 'video_script' | 'performance_analysis' | 'digest';
    source_channel: 'web' | 'telegram' | 'cron';
    summary: string;
    payload: unknown;
    business_unit_id?: string | null;
  },
) {
  try {
    await admin.from('creative_ai_reports').insert({
      report_kind: record.report_kind,
      source_channel: record.source_channel,
      summary: record.summary.slice(0, 500),
      payload: record.payload,
      business_unit_id: record.business_unit_id ?? null,
    });
  } catch {
    // Non-fatal if migration 20261228010000 has not been applied yet.
  }
}

export async function applyTaskDecisionFromTelegram(
  admin: SupabaseClient,
  taskId: string,
  decision: 'approve' | 'revise',
  actorLabel: string,
) {
  const { data: task, error: fetchError } = await admin
    .from('creative_tasks')
    .select('id, title, status')
    .eq('id', taskId)
    .maybeSingle();

  if (fetchError || !task) {
    throw new Error('Tugas tidak ditemukan di MIX-PRO.');
  }

  const nextStatus = decision === 'approve' ? 'ready' : 'doing';
  const reviewNote = decision === 'approve'
    ? `Disetujui lewat Telegram oleh ${actorLabel}.`
    : `Diminta revisi lewat Telegram oleh ${actorLabel}.`;

  const { error: updateError } = await admin
    .from('creative_tasks')
    .update({ status: nextStatus, review_note: reviewNote })
    .eq('id', taskId);

  if (updateError) {
    throw new Error(`Gagal memperbarui tugas: ${updateError.message}`);
  }
  return { id: task.id as string, title: task.title as string, status: nextStatus };
}
