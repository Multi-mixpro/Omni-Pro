import { supabase } from '@/integrations/supabase/client';

export interface AiIdeaScoreResult {
  score: number;
  verdict: 'S-TIER' | 'B-TIER' | 'REJECT';
  appetite_safe_halal: boolean;
  recommended_cluster: 'bakso_ujo_stealth' | 'alur_film' | 'edukasi_3d' | 'motivasi_story' | 'reject';
  hook_3s_score: number;
  plot_tension_score: number;
  reason: string;
  twist_options: Array<{
    angle: string;
    pivot_line: string;
    recommended_voice: string;
  }>;
}

export interface AiResolvedMeta {
  url: string;
  platform: 'youtube' | 'tiktok' | 'instagram' | 'other';
  title: string | null;
  author: string | null;
  thumbnail: string | null;
}

export interface AiVideoScriptResult {
  title: string;
  estimated_duration_sec: number;
  recommended_voice: string;
  twist_angle: string;
  twist_anchor_word: string;
  act1_lines: string[];
  act2_lines: string[];
  caption_hook: string;
  hashtags: string[];
}

export interface AiPerformanceResult {
  headline: string;
  health_status: 'SEHAT' | 'PERLU_PERHATIAN' | 'KRITIS';
  top_wins: string[];
  bottlenecks: string[];
  scale_actions: string[];
  kill_or_fix_actions: string[];
  next_3_priorities: string[];
}

export interface AiReportRow {
  id: string;
  business_unit_id: string | null;
  report_kind: 'idea_score' | 'video_script' | 'performance_analysis' | 'digest';
  source_channel: 'web' | 'telegram' | 'cron';
  summary: string;
  payload: Record<string, unknown>;
  created_at: string;
}

export interface RenderJobRow {
  id: string;
  task_id: string;
  business_unit_id: string | null;
  source_url: string;
  mode: 'bakso_ujo_stealth' | 'alur_film' | 'edukasi_3d' | 'motivasi_story';
  voice_id: string;
  twist_angle: string;
  status: 'queued' | 'rendering' | 'uploading' | 'completed' | 'failed' | 'cancelled';
  output_video_url: string;
  error_message: string;
  created_at: string;
  updated_at: string;
  task?: { title: string; status: string } | Array<{ title: string; status: string }> | null;
}

async function getAccessToken(): Promise<string> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) {
    throw new Error('Sesi login tidak ditemukan. Silakan masuk kembali.');
  }
  return token;
}

async function callAiEndpoint<T>(body: Record<string, unknown>, signal?: AbortSignal): Promise<T> {
  const token = await getAccessToken();
  const response = await fetch('/api/ai-analyze', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body),
    signal,
  });
  const payload = (await response.json().catch(() => ({}))) as { error?: string } & T;
  if (!response.ok) {
    throw new Error(payload.error || `Gagal memanggil AI Gemini (${response.status}).`);
  }
  return payload;
}

export function scoreIdeaWithAi(input: {
  title: string;
  url?: string;
  notes?: string;
  save_to_bank?: boolean;
  business_unit_id?: string | null;
}) {
  return callAiEndpoint<{
    ok: true;
    result: AiIdeaScoreResult;
    resolved_meta?: AiResolvedMeta | null;
    saved_idea: { id: string; title: string; duplicated?: boolean } | null;
  }>({ action: 'score_idea', ...input });
}

export function generateScriptWithAi(input: {
  topic: string;
  source_url?: string;
  mode: 'bakso_ujo_stealth' | 'alur_film' | 'edukasi_3d' | 'motivasi_story';
  twist_angle?: string;
  voice_gender?: 'male' | 'female';
  duration_target_sec?: number;
  business_unit_id?: string | null;
}) {
  return callAiEndpoint<{
    ok: true;
    result: AiVideoScriptResult;
  }>({ action: 'generate_script', ...input });
}

export function analyzePerformanceWithAi(business_unit_id?: string | null) {
  return callAiEndpoint<{
    ok: true;
    analysis: AiPerformanceResult;
  }>({ action: 'analyze_performance', business_unit_id: business_unit_id ?? null });
}

export function listAiReportsWithApi(input?: {
  business_unit_id?: string | null;
  kind?: string | null;
  limit?: number;
}, signal?: AbortSignal) {
  return callAiEndpoint<{ ok: true; reports: AiReportRow[] }>(
    { action: 'list_reports', ...(input ?? {}) },
    signal,
  );
}

export function listRenderJobsWithApi(input?: {
  business_unit_id?: string | null;
  status?: string | null;
  limit?: number;
}, signal?: AbortSignal) {
  return callAiEndpoint<{ ok: true; jobs: RenderJobRow[] }>(
    { action: 'list_render_jobs', ...(input ?? {}) },
    signal,
  );
}

export function enqueueRenderJobWithApi(input: {
  task_id?: string | null;
  title: string;
  business_unit_id?: string | null;
  source_url?: string;
  mode: 'bakso_ujo_stealth' | 'alur_film' | 'edukasi_3d' | 'motivasi_story';
  voice_id: string;
  twist_angle?: string;
  script_payload: AiVideoScriptResult | Record<string, unknown>;
}) {
  return callAiEndpoint<{ ok: true; job: RenderJobRow }>({ action: 'enqueue_render', ...input });
}

export async function updateRenderJobStatusWithApi(input: {
  job_id: string;
  status: RenderJobRow['status'];
  output_video_url?: string;
  error_message?: string;
}) {
  const token = await getAccessToken();
  const response = await fetch('/api/render-jobs', {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(input),
  });
  const payload = (await response.json().catch(() => ({}))) as { error?: string; ok?: boolean; job?: RenderJobRow };
  if (!response.ok) {
    throw new Error(payload.error || `Gagal memperbarui status render (${response.status}).`);
  }
  return payload;
}

export function pushReportToTelegram(input: {
  kind: 'digest' | 'performance';
  business_unit_id?: string | null;
  analysis?: AiPerformanceResult;
}) {
  return callAiEndpoint<{ ok: true; delivery: { total: number; sent: number; failed: number } }>({
    action: 'push_telegram',
    ...input,
  });
}
