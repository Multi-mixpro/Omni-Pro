/**
 * Shared server-side Supabase helpers for MIX-PRO AI Gemini, Telegram Bot, Render Queue, and Scheduled Automation.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import type { IdeaScoreResult, PerformancePayload, VideoScriptResult } from './geminiCreative.js';
import { detectVideoPlatform, sanitizeHttpUrl } from './urlMetadata.js';

const AUTH_OPTS = { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false };
const DEMO_PATTERN = /^\[demo\]|\bdemo\b|example\.com/i;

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
  const [active, creativeView, creativeEdit, launchView, launchEdit, isAdmin] = await Promise.all([
    caller.rpc('is_active_user'),
    caller.rpc('has_permission', { permission_code: 'creative.view' }),
    caller.rpc('has_permission', { permission_code: 'creative.edit' }),
    caller.rpc('has_permission', { permission_code: 'launch.view' }),
    caller.rpc('has_permission', { permission_code: 'launch.edit' }),
    caller.rpc('has_permission', { permission_code: 'launch.admin' }),
  ]);
  const allowedView = Boolean(creativeView.data || creativeEdit.data || launchView.data || launchEdit.data || isAdmin.data);
  if (!active.data || !allowedView) {
    res.status(403).json({ error: 'Tidak memiliki akses ke ruang kerja Creative.' });
    return null;
  }
  return {
    user: data.user,
    canEdit: Boolean(creativeEdit.data || launchEdit.data || isAdmin.data),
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
  return detectVideoPlatform(url);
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
  const sevenDaysAgoIso = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();

  let tasksQuery = admin
    .from('creative_tasks')
    .select('id, title, status, platform, due_on, output_url, business_unit_id')
    .neq('status', 'cancelled')
    .limit(500);
  let accountsQuery = admin
    .from('creative_accounts')
    .select('id, handle, platform, business_unit_id, is_active, niche_pillar, voice_persona, daily_post_quota, account_stage, monetization_goal')
    .eq('is_active', true)
    .limit(200);
  let ideasQuery = admin
    .from('creative_ideas')
    .select('id, prioritized, business_unit_id')
    .limit(500);
  let renderJobsQuery = admin
    .from('creative_render_jobs')
    .select('id, status, business_unit_id')
    .limit(200);

  if (unitId) {
    tasksQuery = tasksQuery.eq('business_unit_id', unitId);
    accountsQuery = accountsQuery.eq('business_unit_id', unitId);
    ideasQuery = ideasQuery.eq('business_unit_id', unitId);
    renderJobsQuery = renderJobsQuery.eq('business_unit_id', unitId);
  }

  const [unitsRes, tasksRes, accountsRes, ideasRes, renderJobsRes, activationsRes] = await Promise.all([
    admin.from('business_units').select('id, name').limit(50),
    tasksQuery,
    accountsQuery,
    ideasQuery,
    renderJobsQuery,
    admin
      .from('creative_channel_activations')
      .select('id, name, platform, distribution, budget_idr, spent_idr, metric, target_result, actual_result, status, campaign:creative_campaigns(business_unit_id)')
      .neq('status', 'cancelled')
      .order('review_on', { ascending: true })
      .limit(80),
  ]);

  if (tasksRes.error) throw new Error(`Gagal memuat tugas MIX-PRO: ${tasksRes.error.message}`);
  if (accountsRes.error) throw new Error(`Gagal memuat akun MIX-PRO: ${accountsRes.error.message}`);

  const accountRows = ((accountsRes.data ?? []) as Array<{
    id: string;
    handle: string;
    platform: string;
    business_unit_id: string;
    niche_pillar?: string | null;
    voice_persona?: string | null;
    daily_post_quota?: number | null;
    account_stage?: string | null;
    monetization_goal?: string | null;
  }>).filter((a) => !DEMO_PATTERN.test(a.handle));

  const accountIds = accountRows.map((a) => a.id);

  // Scoped snapshots & publications only for the active accounts in scope
  const [snapshotsRes, pubsRes] = accountIds.length
    ? await Promise.all([
        admin
          .from('creative_account_snapshots')
          .select('account_id, period_end, followers, views, reach, link_clicks')
          .in('account_id', accountIds)
          .order('period_end', { ascending: false })
          .limit(600),
        admin
          .from('creative_publications')
          .select('id, account_id, published_at')
          .in('account_id', accountIds)
          .order('published_at', { ascending: false })
          .limit(1000),
      ])
    : [{ data: [], error: null }, { data: [], error: null }];

  const unitMap = new Map<string, string>(
    ((unitsRes.data ?? []) as Array<{ id: string; name: string }>).map((u) => [u.id, u.name]),
  );

  const taskRows = ((tasksRes.data ?? []) as Array<{
    id: string;
    title: string;
    status: string;
    platform: string;
    due_on: string | null;
    output_url: string | null;
  }>).filter((t) => !DEMO_PATTERN.test(t.title));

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

  const snapsByAccount = new Map<
    string,
    Array<{ period_end: string; followers: number | null; views: number | null; reach: number | null; link_clicks: number | null }>
  >();
  for (const s of (snapshotsRes.data ?? []) as Array<{
    account_id: string;
    period_end: string;
    followers: number | null;
    views: number | null;
    reach: number | null;
    link_clicks: number | null;
  }>) {
    const arr = snapsByAccount.get(s.account_id) ?? [];
    if (arr.length === 0) {
      arr.push(s);
      snapsByAccount.set(s.account_id, arr);
    } else if (arr.length === 1 && s.period_end !== arr[0].period_end) {
      // Pastikan pembanding berasal dari tanggal berbeda agar followerDelta akurat
      arr.push(s);
      snapsByAccount.set(s.account_id, arr);
    }
  }

  const pubTotalByAccount = new Map<string, number>();
  const pub7dByAccount = new Map<string, number>();
  for (const p of (pubsRes.data ?? []) as Array<{ account_id: string; published_at: string }>) {
    pubTotalByAccount.set(p.account_id, (pubTotalByAccount.get(p.account_id) ?? 0) + 1);
    if (p.published_at && p.published_at >= sevenDaysAgoIso) {
      pub7dByAccount.set(p.account_id, (pub7dByAccount.get(p.account_id) ?? 0) + 1);
    }
  }

  const accounts = accountRows.map((a) => {
    const pair = snapsByAccount.get(a.id) ?? [];
    const latest = pair[0];
    const prev = pair[1];
    const followerDelta =
      latest?.followers != null && prev?.followers != null ? latest.followers - prev.followers : null;
    return {
      handle: a.handle,
      platform: a.platform,
      unitName: unitMap.get(a.business_unit_id) ?? 'Unit',
      nichePillar: a.niche_pillar ?? '',
      voicePersona: a.voice_persona ?? '',
      dailyPostQuota: Number(a.daily_post_quota ?? 1),
      accountStage: a.account_stage ?? 'warmup',
      monetizationGoal: a.monetization_goal ?? 'brand_traffic',
      followers: latest?.followers ?? null,
      followerDelta,
      views: latest?.views ?? null,
      reach: latest?.reach ?? null,
      linkClicks: latest?.link_clicks ?? null,
      publicationsTotal: pubTotalByAccount.get(a.id) ?? 0,
      publicationsLast7d: pub7dByAccount.get(a.id) ?? 0,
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
    campaign?: { business_unit_id?: string | null } | Array<{ business_unit_id?: string | null }> | null;
  }>)
    .filter((act) => {
      if (!unitId) return true;
      const camp = Array.isArray(act.campaign) ? act.campaign[0] : act.campaign;
      return camp?.business_unit_id === unitId;
    })
    .map((act) => ({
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

  const ideaRows = (ideasRes.data ?? []) as Array<{ prioritized: boolean }>;
  const ideasBacklog = {
    total: ideaRows.length,
    prioritized: ideaRows.filter((i) => i.prioritized).length,
  };

  const renderRows = (renderJobsRes.error ? [] : renderJobsRes.data ?? []) as Array<{ status: string }>;
  const renderJobs = {
    queued: renderRows.filter((r) => r.status === 'queued').length,
    rendering: renderRows.filter((r) => r.status === 'rendering' || r.status === 'uploading').length,
    completed: renderRows.filter((r) => r.status === 'completed').length,
    failed: renderRows.filter((r) => r.status === 'failed').length,
  };

  return {
    payload: {
      generatedAtWib: getJakartaDateTimeLabel(),
      scopeLabel: unitId ? unitMap.get(unitId) ?? 'Unit terpilih' : 'Seluruh Unit Usaha MIX-PRO',
      tasks: taskCounts,
      ideasBacklog,
      renderJobs,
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
    contentTheme?: string | null;
  },
) {
  const safeUrl = sanitizeHttpUrl(input.url);
  const platform = safeUrl ? detectPlatformFromUrl(safeUrl) : 'instagram';

  // Deduplicate if exact reference URL already exists in creative_ideas
  if (safeUrl) {
    const { data: existing } = await admin
      .from('creative_ideas')
      .select('id, title')
      .contains('reference_urls', [safeUrl])
      .limit(1)
      .maybeSingle();
    if (existing) {
      return { id: existing.id as string, title: existing.title as string, duplicated: true };
    }
  }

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
    reference_urls: safeUrl ? [safeUrl] : [],
    prioritized: input.scoreResult.verdict === 'S-TIER',
    queue_state: 'candidate',
  };
  if (input.businessUnitId) {
    row.business_unit_id = input.businessUnitId;
  }
  if (input.contentTheme?.trim()) {
    row.content_theme = input.contentTheme.trim().slice(0, 80);
  }

  const { data, error } = await admin.from('creative_ideas').insert(row).select('id, title').single();
  if (error) throw new Error(`Gagal menyimpan ide ke MIX-PRO: ${error.message}`);
  return { id: data.id as string, title: data.title as string, duplicated: false };
}

export async function saveQuickIdeaToBank(
  admin: SupabaseClient,
  input: {
    url?: string;
    title: string;
    brief?: string;
    businessUnitId?: string | null;
    contentTheme?: string | null;
    prioritized?: boolean;
    queueState?: 'candidate' | 'ready' | 'parked';
  },
) {
  const safeUrl = sanitizeHttpUrl(input.url);
  const platform = safeUrl ? detectPlatformFromUrl(safeUrl) : 'instagram';

  if (safeUrl) {
    const { data: existing } = await admin
      .from('creative_ideas')
      .select('id, title, business_unit_id')
      .contains('reference_urls', [safeUrl])
      .limit(1)
      .maybeSingle();
    if (existing) {
      return {
        id: existing.id as string,
        title: existing.title as string,
        businessUnitId: (existing.business_unit_id as string | null) ?? null,
        platform,
        duplicated: true,
      };
    }
  }

  const cleanTitle = (input.title || safeUrl || 'Referensi Baru dari Telegram').trim().slice(0, 155);
  const row: Record<string, unknown> = {
    title: cleanTitle,
    brief: (input.brief ?? '').trim().slice(0, 1950),
    platform,
    reference_urls: safeUrl ? [safeUrl] : [],
    prioritized: Boolean(input.prioritized),
    queue_state: input.queueState ?? 'candidate',
  };
  if (input.businessUnitId) row.business_unit_id = input.businessUnitId;
  if (input.contentTheme?.trim()) row.content_theme = input.contentTheme.trim().slice(0, 80);

  const { data, error } = await admin.from('creative_ideas').insert(row).select('id, title, business_unit_id').single();
  if (error) throw new Error(`Gagal menyimpan link ke Bank Ide MIX-PRO: ${error.message}`);
  return {
    id: data.id as string,
    title: data.title as string,
    businessUnitId: (data.business_unit_id as string | null) ?? null,
    platform,
    duplicated: false,
  };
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
  const { error } = await admin.from('creative_ai_reports').insert({
    report_kind: record.report_kind,
    source_channel: record.source_channel,
    summary: record.summary.slice(0, 500),
    payload: record.payload,
    business_unit_id: record.business_unit_id ?? null,
  });
  if (error) {
    console.error('[MIX-PRO AI] Failed to log creative_ai_reports:', error.message);
  }
}

export async function listAiReports(
  admin: SupabaseClient,
  options?: { unitId?: string | null; kind?: string | null; limit?: number },
) {
  let query = admin
    .from('creative_ai_reports')
    .select('id, business_unit_id, report_kind, source_channel, summary, created_at')
    .order('created_at', { ascending: false })
    .limit(Math.min(Math.max(options?.limit ?? 20, 1), 50));

  if (options?.unitId) query = query.eq('business_unit_id', options.unitId);
  if (options?.kind) query = query.eq('report_kind', options.kind);

  const { data, error } = await query;
  if (error) throw new Error(`Gagal memuat riwayat AI: ${error.message}`);
  return data ?? [];
}

export async function pruneOldAiReports(admin: SupabaseClient, retentionDays = 60): Promise<number> {
  const cutoffIso = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000).toISOString();
  const { data, error } = await admin
    .from('creative_ai_reports')
    .delete()
    .lt('created_at', cutoffIso)
    .select('id');
  if (error) {
    console.error('[MIX-PRO AI] Failed to prune old creative_ai_reports:', error.message);
    return 0;
  }
  return data?.length ?? 0;
}

export async function createRenderJobRecord(
  admin: SupabaseClient,
  input: {
    taskId?: string | null;
    createTaskTitle?: string;
    businessUnitId?: string | null;
    sourceUrl?: string;
    mode: 'bakso_ujo_stealth' | 'alur_film' | 'edukasi_3d' | 'motivasi_story';
    voiceId?: string;
    twistAngle?: string;
    scriptPayload: VideoScriptResult | Record<string, unknown>;
    requestedBy?: string | null;
  },
) {
  let taskId = input.taskId ?? null;
  const safeUrl = sanitizeHttpUrl(input.sourceUrl) ?? '';

  if (!taskId) {
    const title = (input.createTaskTitle || 'Produksi Video AI').trim().slice(0, 155);
    const { data: createdTask, error: taskErr } = await admin
      .from('creative_tasks')
      .insert({
        title,
        platform: safeUrl ? detectPlatformFromUrl(safeUrl) : 'instagram',
        status: 'todo',
        output_type: 'video',
        business_unit_id: input.businessUnitId ?? null,
        deliverable: title,
      })
      .select('id')
      .single();
    if (taskErr || !createdTask) {
      throw new Error(`Gagal membuat tugas untuk antrean render: ${taskErr?.message ?? 'unknown'}`);
    }
    taskId = createdTask.id as string;
  }

  const { data, error } = await admin
    .from('creative_render_jobs')
    .insert({
      task_id: taskId,
      business_unit_id: input.businessUnitId ?? null,
      source_url: safeUrl,
      mode: input.mode,
      voice_id: (input.voiceId || 'Daniel').slice(0, 80),
      twist_angle: (input.twistAngle || '').slice(0, 160),
      script_payload: input.scriptPayload,
      status: 'queued',
      requested_by: input.requestedBy ?? null,
    })
    .select('id, task_id, status, mode, voice_id, twist_angle, source_url, created_at')
    .single();

  if (error) throw new Error(`Gagal memasukkan ke antrean render: ${error.message}`);
  return data;
}

export async function listRenderJobs(
  admin: SupabaseClient,
  options?: { unitId?: string | null; status?: string | null; limit?: number },
) {
  let query = admin
    .from('creative_render_jobs')
    .select('id, task_id, business_unit_id, source_url, mode, voice_id, twist_angle, status, output_video_url, error_message, created_at, updated_at, task:creative_tasks(title, status)')
    .order('created_at', { ascending: false })
    .limit(Math.min(Math.max(options?.limit ?? 25, 1), 100));

  if (options?.unitId) query = query.eq('business_unit_id', options.unitId);
  if (options?.status) query = query.eq('status', options.status);

  const { data, error } = await query;
  if (error) throw new Error(`Gagal memuat antrean render: ${error.message}`);
  return data ?? [];
}

export async function applyTaskDecisionFromTelegram(
  admin: SupabaseClient,
  taskId: string,
  decision: 'approve' | 'revise',
  actorLabel: string,
) {
  // Prefer dedicated SECURITY DEFINER RPC (handles tasks with assigned reviewer_id cleanly)
  const rpcRes = await admin.rpc('apply_telegram_task_decision', {
    p_task: taskId,
    p_decision: decision,
    p_actor_label: actorLabel,
  });

  if (!rpcRes.error && rpcRes.data) {
    const row = Array.isArray(rpcRes.data) ? rpcRes.data[0] : rpcRes.data;
    if (row && typeof row === 'object') {
      return row as { id: string; title: string; status: string };
    }
  }

  // Fallback for environments before migration 20261229010000 is applied
  const { data: task, error: fetchError } = await admin
    .from('creative_tasks')
    .select('id, title, status')
    .eq('id', taskId)
    .maybeSingle();

  if (fetchError || !task) {
    throw new Error('Tugas tidak ditemukan di MIX-PRO.');
  }
  if (task.status !== 'review') {
    throw new Error(`Tugas "${task.title}" saat ini berstatus "${task.status}", bukan "review".`);
  }

  const nextStatus = decision === 'approve' ? 'ready' : 'doing';
  const reviewNote = decision === 'approve'
    ? `Disetujui lewat Telegram oleh ${actorLabel}.`
    : `Diminta revisi lewat Telegram oleh ${actorLabel}.`;

  const { error: updateError } = await admin
    .from('creative_tasks')
    .update({ status: nextStatus, review_note: reviewNote, blocker: '' })
    .eq('id', taskId);

  if (updateError) {
    throw new Error(`Gagal memperbarui tugas: ${updateError.message}`);
  }
  return { id: task.id as string, title: task.title as string, status: nextStatus };
}
