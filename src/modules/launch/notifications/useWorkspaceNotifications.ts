import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { isDemoText } from '../creative/repository';

export type NotificationCategory = 'discussion' | 'task' | 'update';
export type NotificationSeverity = 'critical' | 'warning' | 'info';
export type AlarmRuleCode =
  | 'overdue_task'
  | 'blocked_task'
  | 'pending_approval'
  | 'due_today'
  | 'stale_sync'
  | 'render_failed'
  | 'overdue_evaluation'
  | 'nudge';

export interface NotificationItem {
  id: string;
  category: NotificationCategory;
  severity: NotificationSeverity;
  alarmCode?: AlarmRuleCode;
  dueDate?: string;
  workspace: 'creative' | 'launch';
  badgeLabel: string;
  title: string;
  body: string;
  createdAt: string;
  targetSection?: string;
  targetId?: string;
  articleId?: string;
  campaignId?: string;
  taskId?: string;
}

export interface AlarmPreferences {
  browserPushEnabled: boolean;
  soundEnabled: boolean;
  minSeverity: 'critical' | 'warning';
  quietHoursEnabled: boolean;
}

export interface CreativeMenuBadges {
  overview: number;
  inbox: number;
  ideas: number;
  campaigns: number;
  work: number;
  studio: number;
  decisions: number;
  calendar: number;
  ads: number;
  campaignDiscussions: Record<string, number>;
  taskDiscussions: Record<string, number>;
}

export interface LaunchMenuBadges {
  dashboard: number;
  pipeline: number;
  implementation: number;
  tasks: number;
  approvals: number;
  calendar: number;
  articleDiscussions: Record<string, number>;
}

const READ_IDS_STORAGE_KEY = 'mix_pro_read_notifications_v1';
const LAST_CLEARED_AT_KEY = 'mix_pro_notifications_cleared_at_v1';
const SNOOZED_STORAGE_KEY = 'mix_pro_notif_snoozed_v1';
const DISMISSED_STORAGE_KEY = 'mix_pro_notif_dismissed_v1';
const ALARM_PREFS_STORAGE_KEY = 'mix_pro_alarm_prefs_v1';
const ANNOUNCED_SESSION_KEY = 'mix_pro_alarm_announced_v1';

const DEFAULT_ALARM_PREFS: AlarmPreferences = {
  browserPushEnabled: false,
  soundEnabled: true,
  minSeverity: 'warning',
  quietHoursEnabled: false,
};

function getReadSet(userId: string): Set<string> {
  if (!userId) return new Set();
  try {
    const raw = localStorage.getItem(`${READ_IDS_STORAGE_KEY}:${userId}`);
    if (!raw) return new Set();
    return new Set(JSON.parse(raw) as string[]);
  } catch {
    return new Set();
  }
}

function saveReadSet(userId: string, set: Set<string>) {
  if (!userId) return;
  try {
    localStorage.setItem(`${READ_IDS_STORAGE_KEY}:${userId}`, JSON.stringify(Array.from(set).slice(-500)));
  } catch { /* ignore */ }
}

function getClearedAt(userId: string): string {
  if (!userId) return '';
  try {
    return localStorage.getItem(`${LAST_CLEARED_AT_KEY}:${userId}`) ?? '';
  } catch {
    return '';
  }
}

function getSnoozedMap(userId: string): Record<string, number> {
  if (!userId) return {};
  try {
    const raw = localStorage.getItem(`${SNOOZED_STORAGE_KEY}:${userId}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, number>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveSnoozedMap(userId: string, map: Record<string, number>) {
  if (!userId) return;
  try {
    const now = Date.now();
    const cleaned = Object.fromEntries(Object.entries(map).filter(([, until]) => until > now));
    localStorage.setItem(`${SNOOZED_STORAGE_KEY}:${userId}`, JSON.stringify(cleaned));
  } catch { /* ignore */ }
}

function getDismissedSet(userId: string): Set<string> {
  if (!userId) return new Set();
  try {
    const raw = localStorage.getItem(`${DISMISSED_STORAGE_KEY}:${userId}`);
    if (!raw) return new Set();
    return new Set(JSON.parse(raw) as string[]);
  } catch {
    return new Set();
  }
}

function saveDismissedSet(userId: string, set: Set<string>) {
  if (!userId) return;
  try {
    localStorage.setItem(`${DISMISSED_STORAGE_KEY}:${userId}`, JSON.stringify(Array.from(set).slice(-400)));
  } catch { /* ignore */ }
}

function getAlarmPrefs(userId: string): AlarmPreferences {
  if (!userId) return DEFAULT_ALARM_PREFS;
  try {
    const raw = localStorage.getItem(`${ALARM_PREFS_STORAGE_KEY}:${userId}`);
    if (!raw) return DEFAULT_ALARM_PREFS;
    return { ...DEFAULT_ALARM_PREFS, ...(JSON.parse(raw) as Partial<AlarmPreferences>) };
  } catch {
    return DEFAULT_ALARM_PREFS;
  }
}

function saveAlarmPrefs(userId: string, prefs: AlarmPreferences) {
  if (!userId) return;
  try {
    localStorage.setItem(`${ALARM_PREFS_STORAGE_KEY}:${userId}`, JSON.stringify(prefs));
  } catch { /* ignore */ }
}

function isQuietHoursWib(): boolean {
  const wibHour = (new Date().getUTCHours() + 7) % 24;
  return wibHour >= 22 || wibHour < 7;
}

export function playAlarmChime(severity: 'critical' | 'warning' = 'warning') {
  if (typeof window === 'undefined') return;
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return;
  try {
    const ctx = new AudioCtx();
    const playTone = (freq: number, startOffset: number, duration: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, ctx.currentTime + startOffset);
      gain.gain.setValueAtTime(0.001, ctx.currentTime + startOffset);
      gain.gain.exponentialRampToValueAtTime(0.11, ctx.currentTime + startOffset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + startOffset + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + startOffset);
      osc.stop(ctx.currentTime + startOffset + duration + 0.02);
    };
    if (severity === 'critical') {
      playTone(880, 0, 0.14);
      playTone(1174.66, 0.16, 0.18);
    } else {
      playTone(659.25, 0, 0.16);
    }
    setTimeout(() => void ctx.close().catch(() => {}), 600);
  } catch { /* ignore autoplay restrictions */ }
}

export function nextTomorrowMorningWibMs(): number {
  const now = new Date();
  const wibMs = now.getTime() + 7 * 3600_000;
  const wibDate = new Date(wibMs);
  wibDate.setUTCHours(8, 0, 0, 0);
  if (wibDate.getTime() <= wibMs) {
    wibDate.setUTCDate(wibDate.getUTCDate() + 1);
  }
  return wibDate.getTime() - 7 * 3600_000;
}

type AuthorJoin = { full_name?: string } | { full_name?: string }[] | null;
function authorNameOf(author: AuthorJoin): string {
  if (!author) return 'Tim';
  const obj = Array.isArray(author) ? author[0] : author;
  return obj?.full_name || 'Tim';
}

async function safeSelect<T>(promise: PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  try {
    const { data, error } = await promise;
    if (error || !data) return [];
    return data;
  } catch {
    return [];
  }
}

export async function fetchWorkspaceNotifications(userId: string, signal?: AbortSignal) {
  const nowMs = Date.now();
  const today = new Date(nowMs + 7 * 3600_000).toISOString().slice(0, 10);
  const staleSyncCutoffMs = nowMs - 36 * 3600_000;

  const [
    taskComments,
    campaignComments,
    articleComments,
    creativeTasks,
    creativeEvents,
    creativeIdeas,
    creativeActivations,
    launchTasks,
    launchBlockers,
    launchApprovals,
    launchUpdates,
    socialAccounts,
    failedRenders,
  ] = await Promise.all([
    safeSelect<{
      id: string;
      task_id: string;
      body: string;
      created_at: string;
      author_id: string;
      author: AuthorJoin;
      task: { title?: string } | { title?: string }[] | null;
    }>(
      supabase
        .from('creative_task_comments')
        .select('id,task_id,body,created_at,author_id,author:profiles!creative_task_comments_author_id_fkey(full_name),task:creative_tasks(title)')
        .order('created_at', { ascending: false })
        .limit(20)
        .abortSignal(signal as AbortSignal),
    ),
    safeSelect<{
      id: string;
      campaign_id: string;
      body: string;
      created_at: string;
      author_id: string;
      author: AuthorJoin;
      campaign: { name?: string } | { name?: string }[] | null;
    }>(
      supabase
        .from('creative_campaign_comments')
        .select('id,campaign_id,body,created_at,author_id,author:profiles!creative_campaign_comments_author_id_fkey(full_name),campaign:creative_campaigns(name)')
        .order('created_at', { ascending: false })
        .limit(20)
        .abortSignal(signal as AbortSignal),
    ),
    safeSelect<{
      id: string;
      project_id: string;
      body: string;
      is_decision_request: boolean;
      decision_status: string | null;
      created_at: string;
      author_id: string;
      author: AuthorJoin;
      project: { code?: string; article_name?: string } | { code?: string; article_name?: string }[] | null;
    }>(
      supabase
        .from('launch_comments')
        .select('id,project_id,body,is_decision_request,decision_status,created_at,author_id,author:profiles!launch_comments_author_id_fkey(full_name),project:launch_projects(code,article_name)')
        .order('created_at', { ascending: false })
        .limit(25)
        .abortSignal(signal as AbortSignal),
    ),
    safeSelect<{
      id: string;
      title: string;
      status: string;
      priority: string;
      assignee_id: string | null;
      reviewer_id: string | null;
      approver_id: string | null;
      approved_at: string | null;
      due_on: string | null;
      publish_on: string | null;
      blocker: string | null;
      updated_at: string;
    }>(
      supabase
        .from('creative_tasks')
        .select('id,title,status,priority,assignee_id,reviewer_id,approver_id,approved_at,due_on,publish_on,blocker,updated_at')
        .not('status', 'in', '(cancelled)')
        .order('updated_at', { ascending: false })
        .limit(45)
        .abortSignal(signal as AbortSignal),
    ),
    safeSelect<{
      id: string;
      task_id: string;
      kind: string;
      detail: string;
      recipient_id: string | null;
      created_at: string;
      task: { title?: string } | { title?: string }[] | null;
    }>(
      supabase
        .from('creative_task_events')
        .select('id,task_id,kind,detail,recipient_id,created_at,task:creative_tasks(title)')
        .order('created_at', { ascending: false })
        .limit(20)
        .abortSignal(signal as AbortSignal),
    ),
    safeSelect<{
      id: string;
      title: string;
      queue_state: string;
      updated_at: string;
    }>(
      supabase
        .from('creative_ideas')
        .select('id,title,queue_state,updated_at')
        .eq('queue_state', 'ready')
        .order('updated_at', { ascending: false })
        .limit(20)
        .abortSignal(signal as AbortSignal),
    ),
    safeSelect<{
      id: string;
      name: string;
      status: string;
      review_on: string;
      updated_at: string;
    }>(
      supabase
        .from('creative_channel_activations')
        .select('id,name,status,review_on,updated_at')
        .not('status', 'in', '(evaluated,cancelled)')
        .order('review_on', { ascending: true })
        .limit(20)
        .abortSignal(signal as AbortSignal),
    ),
    safeSelect<{
      id: string;
      project_id: string;
      title: string;
      status: string;
      priority: string;
      assignee_id: string | null;
      due_date: string | null;
      updated_at: string;
      created_at: string;
    }>(
      supabase
        .from('launch_tasks')
        .select('id,project_id,title,status,priority,assignee_id,due_date,updated_at,created_at')
        .neq('status', 'DONE')
        .order('created_at', { ascending: false })
        .limit(30)
        .abortSignal(signal as AbortSignal),
    ),
    safeSelect<{
      id: string;
      project_id: string;
      blocker_type: string;
      description: string;
      status: string;
      created_at: string;
    }>(
      supabase
        .from('launch_blockers')
        .select('id,project_id,blocker_type,description,status,created_at')
        .neq('status', 'RESOLVED')
        .order('created_at', { ascending: false })
        .limit(20)
        .abortSignal(signal as AbortSignal),
    ),
    safeSelect<{
      id: string;
      project_id: string;
      approval_type: string;
      status: string;
      requested_at: string;
    }>(
      supabase
        .from('launch_approvals')
        .select('id,project_id,approval_type,status,requested_at')
        .eq('status', 'PENDING')
        .order('requested_at', { ascending: false })
        .limit(20)
        .abortSignal(signal as AbortSignal),
    ),
    safeSelect<{
      id: string;
      project_id: string;
      update_type: string;
      current_text: string | null;
      completed_text: string | null;
      created_at: string;
      author: AuthorJoin;
    }>(
      supabase
        .from('launch_progress_updates')
        .select('id,project_id,update_type,current_text,completed_text,created_at,author:profiles!launch_progress_updates_author_id_fkey(full_name)')
        .order('created_at', { ascending: false })
        .limit(15)
        .abortSignal(signal as AbortSignal),
    ),
    safeSelect<{
      id: string;
      handle: string;
      platform: string;
      sync_status: string | null;
      last_synced_at: string | null;
      sync_error: string | null;
    }>(
      supabase
        .from('creative_accounts')
        .select('id,handle,platform,sync_status,last_synced_at,sync_error')
        .eq('is_active', true)
        .limit(40)
        .abortSignal(signal as AbortSignal),
    ),
    safeSelect<{
      id: string;
      task_id: string | null;
      status: string;
      error_message: string | null;
      updated_at: string;
      task: { title?: string } | { title?: string }[] | null;
    }>(
      supabase
        .from('creative_render_jobs')
        .select('id,task_id,status,error_message,updated_at,task:creative_tasks(title)')
        .eq('status', 'failed')
        .order('updated_at', { ascending: false })
        .limit(8)
        .abortSignal(signal as AbortSignal),
    ),
  ]);

  const items: NotificationItem[] = [];
  const campaignDiscussions: Record<string, number> = {};
  const taskDiscussions: Record<string, number> = {};
  const articleDiscussions: Record<string, number> = {};

  // 1. Creative Task Discussions
  for (const c of taskComments) {
    const taskObj = Array.isArray(c.task) ? c.task[0] : c.task;
    const taskTitle = taskObj?.title ?? 'Tugas Creative';
    if (isDemoText(taskTitle) || isDemoText(c.body)) continue;
    taskDiscussions[c.task_id] = (taskDiscussions[c.task_id] ?? 0) + 1;
    items.push({
      id: `disc-task-${c.id}`,
      category: 'discussion',
      severity: 'info',
      workspace: 'creative',
      badgeLabel: 'Diskusi Tugas',
      title: `${authorNameOf(c.author)} mengomentari "${taskTitle}"`,
      body: c.body,
      createdAt: c.created_at,
      targetSection: 'work',
      taskId: c.task_id,
    });
  }

  // 2. Creative Campaign Discussions
  for (const c of campaignComments) {
    const campObj = Array.isArray(c.campaign) ? c.campaign[0] : c.campaign;
    const campName = campObj?.name ?? 'Kampanye Creative';
    if (isDemoText(campName) || isDemoText(c.body)) continue;
    campaignDiscussions[c.campaign_id] = (campaignDiscussions[c.campaign_id] ?? 0) + 1;
    items.push({
      id: `disc-camp-${c.id}`,
      category: 'discussion',
      severity: 'info',
      workspace: 'creative',
      badgeLabel: 'Diskusi Kampanye',
      title: `${authorNameOf(c.author)} di kampanye "${campName}"`,
      body: c.body,
      createdAt: c.created_at,
      targetSection: 'campaigns',
      campaignId: c.campaign_id,
    });
  }

  // 3. Launch Article Discussions & Decisions
  for (const c of articleComments) {
    const projObj = Array.isArray(c.project) ? c.project[0] : c.project;
    const label = projObj?.code ? `${projObj.code} · ${projObj.article_name ?? ''}` : 'Artikel';
    if (isDemoText(label) || isDemoText(c.body)) continue;
    if (c.is_decision_request) {
      if (String(c.decision_status ?? '').toUpperCase() !== 'DECIDED') {
        items.push({
          id: `dec-art-${c.id}`,
          category: 'update',
          severity: 'warning',
          alarmCode: 'pending_approval',
          workspace: 'launch',
          badgeLabel: 'Butuh Keputusan',
          title: `Permintaan keputusan pada ${label}`,
          body: c.body,
          createdAt: c.created_at,
          targetSection: 'tasks',
          articleId: c.project_id,
        });
      }
    } else {
      articleDiscussions[c.project_id] = (articleDiscussions[c.project_id] ?? 0) + 1;
      items.push({
        id: `disc-art-${c.id}`,
        category: 'discussion',
        severity: 'info',
        workspace: 'launch',
        badgeLabel: 'Diskusi Artikel',
        title: `${authorNameOf(c.author)} berdiskusi di ${label}`,
        body: c.body,
        createdAt: c.created_at,
        targetSection: 'discussion',
        articleId: c.project_id,
      });
    }
  }

  // 4. Creative Tasks Alarms (only truly actionable: blocked, overdue, due today, review/approval)
  const validCreativeTasks = creativeTasks.filter((t) => !isDemoText(t.title));
  for (const t of validCreativeTasks) {
    if (t.status === 'done') continue;
    const isOverdue = Boolean(t.due_on && t.due_on < today);
    const isDueToday = Boolean(t.due_on === today || t.publish_on === today);
    const isWaitingReview = t.status === 'review' || (t.status === 'ready' && t.approver_id && !t.approved_at);

    if (t.status === 'blocked') {
      items.push({
        id: `task-blocked-${t.id}-${today}`,
        category: 'task',
        severity: 'critical',
        alarmCode: 'blocked_task',
        dueDate: t.due_on ?? undefined,
        workspace: 'creative',
        badgeLabel: 'Tugas Terhambat',
        title: t.title,
        body: t.blocker ? `Hambatan: ${t.blocker}` : 'Tugas dalam status terhambat.',
        createdAt: t.updated_at,
        targetSection: 'work',
        taskId: t.id,
      });
    } else if (isOverdue) {
      items.push({
        id: `task-overdue-${t.id}-${today}`,
        category: 'task',
        severity: 'critical',
        alarmCode: 'overdue_task',
        dueDate: t.due_on ?? undefined,
        workspace: 'creative',
        badgeLabel: 'Lewat Deadline',
        title: t.title,
        body: `Deadline ${t.due_on} telah terlewat · Status: ${t.status.toUpperCase()}`,
        createdAt: t.updated_at,
        targetSection: 'work',
        taskId: t.id,
      });
    } else if (isWaitingReview) {
      items.push({
        id: `task-rev-${t.id}-${t.updated_at}`,
        category: 'update',
        severity: 'warning',
        alarmCode: 'pending_approval',
        dueDate: t.due_on ?? undefined,
        workspace: 'creative',
        badgeLabel: t.status === 'review' ? 'Menunggu Review' : 'Menunggu Approval',
        title: t.title,
        body: t.status === 'review' ? 'Tugas diajukan untuk direview.' : 'Tugas siap tayang menunggu persetujuan akhir.',
        createdAt: t.updated_at,
        targetSection: 'decisions',
        taskId: t.id,
      });
    } else if (isDueToday) {
      items.push({
        id: `task-today-${t.id}-${today}`,
        category: 'task',
        severity: 'warning',
        alarmCode: 'due_today',
        dueDate: today,
        workspace: 'creative',
        badgeLabel: t.publish_on === today ? 'Tayang Hari Ini' : 'Deadline Hari Ini',
        title: t.title,
        body: `Target hari ini (${today}) · Status: ${t.status.toUpperCase()}`,
        createdAt: t.updated_at,
        targetSection: 'work',
        taskId: t.id,
      });
    }
  }

  // 5. Creative Task Events (Nudges = warning alarm; Publications = info)
  for (const ev of creativeEvents) {
    const taskObj = Array.isArray(ev.task) ? ev.task[0] : ev.task;
    const taskTitle = taskObj?.title ?? 'Tugas Creative';
    if (isDemoText(taskTitle) || isDemoText(ev.detail)) continue;
    if (ev.kind === 'nudge') {
      items.push({
        id: `ev-nudge-${ev.id}`,
        category: 'task',
        severity: 'warning',
        alarmCode: 'nudge',
        workspace: 'creative',
        badgeLabel: 'Tindak Lanjut',
        title: `Permintaan tindak lanjut: "${taskTitle}"`,
        body: ev.detail,
        createdAt: ev.created_at,
        targetSection: 'inbox',
        taskId: ev.task_id,
      });
    } else {
      items.push({
        id: `ev-upd-${ev.id}`,
        category: 'update',
        severity: 'info',
        workspace: 'creative',
        badgeLabel: ev.kind === 'publication' ? 'Bukti Tayang' : 'Update Tugas',
        title: taskTitle,
        body: ev.detail,
        createdAt: ev.created_at,
        targetSection: 'work',
        taskId: ev.task_id,
      });
    }
  }

  // 6. Creative Channel Activations (overdue = critical, today = warning)
  const validActivations = creativeActivations.filter((a) => !isDemoText(a.name));
  for (const act of validActivations) {
    if (act.review_on <= today || act.status === 'review') {
      const isLate = act.review_on < today;
      items.push({
        id: `act-eval-${act.id}-${today}`,
        category: 'update',
        severity: isLate ? 'critical' : 'warning',
        alarmCode: isLate ? 'overdue_evaluation' : 'due_today',
        dueDate: act.review_on,
        workspace: 'creative',
        badgeLabel: isLate ? 'Evaluasi Terlambat' : 'Evaluasi Kanal',
        title: act.name,
        body: `Jadwal evaluasi kanal: ${act.review_on}`,
        createdAt: act.updated_at,
        targetSection: 'ads',
        targetId: act.id,
      });
    }
  }

  // 7. Social Account Sync Errors / Stale Sync
  for (const acc of socialAccounts) {
    if (isDemoText(acc.handle)) continue;
    const isErr = acc.sync_status === 'error';
    const isStale =
      acc.sync_status !== 'manual' &&
      (!acc.last_synced_at || new Date(acc.last_synced_at).getTime() < staleSyncCutoffMs);
    if (isErr || isStale) {
      items.push({
        id: `acc-sync-${acc.id}-${today}`,
        category: 'update',
        severity: 'warning',
        alarmCode: 'stale_sync',
        workspace: 'creative',
        badgeLabel: isErr ? 'Sync Akun Gagal' : 'Sync Akun Usang',
        title: `${acc.handle} (${acc.platform.toUpperCase()})`,
        body: acc.sync_error || 'Belum tersinkron dalam 36 jam terakhir. Klik Sync Akun.',
        createdAt: acc.last_synced_at || new Date(nowMs).toISOString(),
        targetSection: 'accounts',
      });
    }
  }

  // 8. Failed Video Render Jobs
  for (const job of failedRenders) {
    const taskObj = Array.isArray(job.task) ? job.task[0] : job.task;
    const title = taskObj?.title ?? 'Antrean Render Video';
    items.push({
      id: `render-fail-${job.id}`,
      category: 'update',
      severity: 'critical',
      alarmCode: 'render_failed',
      workspace: 'creative',
      badgeLabel: 'Render Gagal',
      title,
      body: job.error_message || 'Proses render gagal. Periksa antrean render di AI Hub.',
      createdAt: job.updated_at,
      targetSection: 'ai',
    });
  }

  // 9. Launch Blockers & Overdue/Due-Today Launch Tasks
  for (const b of launchBlockers) {
    items.push({
      id: `launch-blk-${b.id}`,
      category: 'task',
      severity: 'critical',
      alarmCode: 'blocked_task',
      workspace: 'launch',
      badgeLabel: 'Blocker Artikel',
      title: `Hambatan: ${b.blocker_type}`,
      body: b.description,
      createdAt: b.created_at,
      targetSection: 'tasks',
      articleId: b.project_id,
    });
  }

  for (const lt of launchTasks) {
    const due = lt.due_date ? lt.due_date.slice(0, 10) : '';
    const isOverdue = Boolean(due && due < today);
    const isDueToday = Boolean(due && due === today);
    if (isOverdue) {
      items.push({
        id: `launch-overdue-${lt.id}-${today}`,
        category: 'task',
        severity: 'critical',
        alarmCode: 'overdue_task',
        dueDate: due,
        workspace: 'launch',
        badgeLabel: 'Tugas PATEN Telat',
        title: lt.title,
        body: `Target ${due} terlewat · Status: ${lt.status}`,
        createdAt: lt.updated_at || lt.created_at,
        targetSection: 'tasks',
        articleId: lt.project_id,
      });
    } else if (isDueToday) {
      items.push({
        id: `launch-today-${lt.id}-${today}`,
        category: 'task',
        severity: 'warning',
        alarmCode: 'due_today',
        dueDate: due,
        workspace: 'launch',
        badgeLabel: 'Target Hari Ini',
        title: lt.title,
        body: `Target hari ini (${due}) · Status: ${lt.status}`,
        createdAt: lt.updated_at || lt.created_at,
        targetSection: 'tasks',
        articleId: lt.project_id,
      });
    }
  }

  // 10. Launch Approvals & Progress Updates
  for (const app of launchApprovals) {
    items.push({
      id: `launch-app-${app.id}`,
      category: 'update',
      severity: 'warning',
      alarmCode: 'pending_approval',
      workspace: 'launch',
      badgeLabel: 'Approval Gate',
      title: `Menunggu Approval: ${app.approval_type}`,
      body: 'Membutuhkan tinjauan dan keputusan pada Approvals Gate.',
      createdAt: app.requested_at,
      targetSection: 'approvals',
      articleId: app.project_id,
    });
  }

  for (const upd of launchUpdates) {
    const text = upd.completed_text || upd.current_text || 'Update progres artikel';
    items.push({
      id: `launch-upd-${upd.id}`,
      category: 'update',
      severity: 'info',
      workspace: 'launch',
      badgeLabel: 'Update Artikel',
      title: `${authorNameOf(upd.author)} memperbarui progres`,
      body: text,
      createdAt: upd.created_at,
      targetSection: 'implementation',
      articleId: upd.project_id,
    });
  }

  const severityRank: Record<NotificationSeverity, number> = { critical: 0, warning: 1, info: 2 };
  items.sort((a, b) => {
    const sevDiff = severityRank[a.severity] - severityRank[b.severity];
    if (sevDiff !== 0) return sevDiff;
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });

  const validIdeas = creativeIdeas.filter((i) => !isDemoText(i.title));
  const activeCreativeTasks = validCreativeTasks.filter((t) => t.status !== 'done');
  const blockedOrOverdueCreative = activeCreativeTasks.filter(
    (t) => t.status === 'blocked' || (t.due_on && t.due_on < today),
  );
  const reviewOrApprovalCreative = activeCreativeTasks.filter(
    (t) => t.status === 'review' || (t.status === 'ready' && t.approver_id && !t.approved_at),
  );
  const scheduledCreative = activeCreativeTasks.filter((t) => Boolean(t.due_on || t.publish_on));
  const totalTaskComments = Object.values(taskDiscussions).reduce((a, b) => a + b, 0);
  const totalCampaignComments = Object.values(campaignDiscussions).reduce((a, b) => a + b, 0);
  const totalArticleComments = Object.values(articleDiscussions).reduce((a, b) => a + b, 0);
  const nudgeCount = creativeEvents.filter((e) => e.kind === 'nudge' && (!e.recipient_id || e.recipient_id === userId)).length;

  const creativeBadges: CreativeMenuBadges = {
    overview: blockedOrOverdueCreative.length + reviewOrApprovalCreative.length,
    inbox: nudgeCount + blockedOrOverdueCreative.length + totalTaskComments,
    ideas: validIdeas.length,
    campaigns: totalCampaignComments,
    work: activeCreativeTasks.length,
    studio: activeCreativeTasks.filter((t) => t.status === 'todo' || t.status === 'doing' || t.status === 'review').length,
    decisions: reviewOrApprovalCreative.length,
    calendar: scheduledCreative.length,
    ads: validActivations.length,
    campaignDiscussions,
    taskDiscussions,
  };

  const launchBadges: LaunchMenuBadges = {
    dashboard: launchBlockers.length + launchApprovals.length + totalArticleComments,
    pipeline: totalArticleComments,
    implementation: launchUpdates.length,
    tasks: launchTasks.length + launchBlockers.length,
    approvals: launchApprovals.length,
    calendar: launchTasks.filter((t) => Boolean(t.due_date)).length,
    articleDiscussions,
  };

  return {
    items,
    creativeBadges,
    launchBadges,
  };
}

export interface WorkspaceNotificationOptions {
  scope?: 'launch' | 'creative' | 'all';
}

export function useWorkspaceNotifications(userId?: string, options?: WorkspaceNotificationOptions) {
  const uid = userId ?? 'anon';
  const defaultScope = options?.scope ?? 'all';
  const [activeScope, setActiveScope] = useState<'launch' | 'creative' | 'all'>(defaultScope);
  useEffect(() => {
    setActiveScope(defaultScope);
  }, [defaultScope]);
  const scopeKey = `${uid}:${activeScope}`;
  const [readIds, setReadIds] = useState<Set<string>>(() => getReadSet(uid));
  const [clearedAt, setClearedAt] = useState<string>(() => getClearedAt(scopeKey));
  const [snoozedMap, setSnoozedMap] = useState<Record<string, number>>(() => getSnoozedMap(uid));
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(() => getDismissedSet(uid));
  const [alarmPrefs, setAlarmPrefs] = useState<AlarmPreferences>(() => getAlarmPrefs(uid));
  const [clockTick, setClockTick] = useState(() => Date.now());
  const [browserPermission, setBrowserPermission] = useState<NotificationPermission>(() =>
    typeof Notification !== 'undefined' ? Notification.permission : 'denied',
  );
  const hasSeededSessionRef = useRef(false);

  useEffect(() => {
    setReadIds(getReadSet(uid));
    setClearedAt(getClearedAt(scopeKey));
    setSnoozedMap(getSnoozedMap(uid));
    setDismissedIds(getDismissedSet(uid));
    setAlarmPrefs(getAlarmPrefs(uid));
  }, [uid, scopeKey]);

  // Periodic 60s tick so expired snoozes automatically resurface
  useEffect(() => {
    const timer = setInterval(() => setClockTick(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);

  const query = useQuery({
    queryKey: ['workspace-notifications', uid],
    enabled: Boolean(userId),
    queryFn: ({ signal }) => fetchWorkspaceNotifications(uid, signal),
    staleTime: 2 * 60_000,
    refetchInterval: 5 * 60_000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: false,
  });

  const isSnoozed = useCallback(
    (id: string) => {
      const until = snoozedMap[id];
      return Boolean(until && until > clockTick);
    },
    [snoozedMap, clockTick],
  );

  const isUnread = useCallback(
    (item: NotificationItem) => {
      if (dismissedIds.has(item.id) || isSnoozed(item.id)) return false;
      if (readIds.has(item.id)) return false;
      if (item.severity === 'critical') return true;
      if (clearedAt && item.createdAt && new Date(item.createdAt).getTime() <= new Date(clearedAt).getTime()) {
        return false;
      }
      return true;
    },
    [readIds, clearedAt, dismissedIds, isSnoozed],
  );

  const markAsRead = useCallback(
    (id: string) => {
      setReadIds((prev) => {
        const next = new Set(prev);
        next.add(id);
        saveReadSet(uid, next);
        return next;
      });
    },
    [uid],
  );

  const markAllAsReadPlaceholder = undefined;
  void markAllAsReadPlaceholder;

  const snoozeItem = useCallback(
    (id: string, durationMsOrUntilEpoch: number, isAbsoluteTimestamp = false) => {
      const until = isAbsoluteTimestamp ? durationMsOrUntilEpoch : Date.now() + durationMsOrUntilEpoch;
      setSnoozedMap((prev) => {
        const next = { ...prev, [id]: until };
        saveSnoozedMap(uid, next);
        return next;
      });
    },
    [uid],
  );

  const unsnoozeAll = useCallback(() => {
    setSnoozedMap({});
    saveSnoozedMap(uid, {});
  }, [uid]);

  const dismissItem = useCallback(
    (id: string) => {
      setDismissedIds((prev) => {
        const next = new Set(prev);
        next.add(id);
        saveDismissedSet(uid, next);
        return next;
      });
    },
    [uid],
  );

  const updateAlarmPrefs = useCallback(
    (patch: Partial<AlarmPreferences>) => {
      setAlarmPrefs((prev) => {
        const next = { ...prev, ...patch };
        saveAlarmPrefs(uid, next);
        return next;
      });
    },
    [uid],
  );

  const requestBrowserPermission = useCallback(async () => {
    if (typeof Notification === 'undefined') return 'denied' as NotificationPermission;
    const perm = await Notification.requestPermission();
    setBrowserPermission(perm);
    if (perm === 'granted') {
      updateAlarmPrefs({ browserPushEnabled: true });
    }
    return perm;
  }, [updateAlarmPrefs]);

  const testAlarmSound = useCallback(() => {
    playAlarmChime('critical');
  }, []);

  const rawItems = useMemo(() => query.data?.items ?? [], [query.data]);
  const allVisibleItems = useMemo(
    () => rawItems.filter((i) => !dismissedIds.has(i.id) && !isSnoozed(i.id)),
    [rawItems, dismissedIds, isSnoozed],
  );
  const visibleItems = useMemo(
    () => (activeScope === 'all' ? allVisibleItems : allVisibleItems.filter((i) => i.workspace === activeScope)),
    [allVisibleItems, activeScope],
  );
  const activeAlarms = useMemo(
    () => visibleItems.filter((i) => i.severity === 'critical' || i.severity === 'warning'),
    [visibleItems],
  );
  const snoozedAlarms = useMemo(
    () =>
      rawItems.filter(
        (i) =>
          (activeScope === 'all' || i.workspace === activeScope) &&
          (i.severity === 'critical' || i.severity === 'warning') &&
          !dismissedIds.has(i.id) &&
          isSnoozed(i.id),
      ),
    [rawItems, activeScope, dismissedIds, isSnoozed],
  );
  const unreadItems = useMemo(() => visibleItems.filter(isUnread), [visibleItems, isUnread]);

  const markAllAsRead = useCallback(() => {
    const now = new Date().toISOString();
    setClearedAt(now);
    try {
      localStorage.setItem(`${LAST_CLEARED_AT_KEY}:${scopeKey}`, now);
    } catch { /* ignore */ }
    if (visibleItems.length) {
      setReadIds((prev) => {
        const next = new Set(prev);
        for (const item of visibleItems) next.add(item.id);
        saveReadSet(uid, next);
        return next;
      });
    }
  }, [uid, scopeKey, visibleItems]);

  const countsByCategory = useMemo(() => {
    const discussion = unreadItems.filter((i) => i.category === 'discussion').length;
    const task = unreadItems.filter((i) => i.category === 'task').length;
    const update = unreadItems.filter((i) => i.category === 'update').length;
    return {
      all: unreadItems.length,
      discussion,
      task,
      update,
    };
  }, [unreadItems]);

  const countsBySeverity = useMemo(() => {
    const critical = activeAlarms.filter((i) => i.severity === 'critical').length;
    const warning = activeAlarms.filter((i) => i.severity === 'warning').length;
    return {
      critical,
      warning,
      totalAlarms: critical + warning,
    };
  }, [activeAlarms]);

  // Announce newly detected urgent alarms (never spam on initial page load)
  useEffect(() => {
    if (!userId || !query.isSuccess) return;
    const sessionKey = `${ANNOUNCED_SESSION_KEY}:${scopeKey}`;
    let announced = new Set<string>();
    try {
      const saved = sessionStorage.getItem(sessionKey);
      if (saved) announced = new Set(JSON.parse(saved) as string[]);
    } catch { /* ignore */ }

    const qualifying = activeAlarms.filter((item) =>
      alarmPrefs.minSeverity === 'critical' ? item.severity === 'critical' : true,
    );

    if (!hasSeededSessionRef.current) {
      hasSeededSessionRef.current = true;
      for (const item of qualifying) announced.add(item.id);
      try {
        sessionStorage.setItem(sessionKey, JSON.stringify(Array.from(announced).slice(-200)));
      } catch { /* ignore */ }
      return;
    }

    const fresh = qualifying.filter((item) => !announced.has(item.id));
    if (fresh.length === 0) return;

    for (const item of fresh) announced.add(item.id);
    try {
      sessionStorage.setItem(sessionKey, JSON.stringify(Array.from(announced).slice(-200)));
    } catch { /* ignore */ }

    if (alarmPrefs.quietHoursEnabled && isQuietHoursWib()) return;

    const topSeverity = fresh.some((i) => i.severity === 'critical') ? 'critical' : 'warning';
    if (alarmPrefs.soundEnabled) {
      playAlarmChime(topSeverity);
    }
    if (alarmPrefs.browserPushEnabled && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      const lead = fresh[0];
      try {
        new Notification(`MIX-PRO · ${lead.badgeLabel}`, {
          body: fresh.length > 1 ? `${lead.title} (+${fresh.length - 1} alarm lain)` : `${lead.title} — ${lead.body}`,
          tag: lead.id,
        });
      } catch { /* ignore */ }
    }
  }, [activeAlarms, alarmPrefs, query.isSuccess, uid, userId]);

  return {
    items: visibleItems,
    unreadItems,
    activeAlarms,
    snoozedAlarms,
    countsByCategory,
    countsBySeverity,
    activeScope,
    setActiveScope,
    creativeBadges: query.data?.creativeBadges,
    launchBadges: query.data?.launchBadges,
    isUnread,
    markAsRead,
    markAllAsRead,
    snoozeItem,
    unsnoozeAll,
    dismissItem,
    alarmPrefs,
    updateAlarmPrefs,
    browserPermission,
    requestBrowserPermission,
    testAlarmSound,
    isLoading: query.isPending,
    refetch: query.refetch,
  };
}
