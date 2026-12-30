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
  payload?: Record<string, unknown>;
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
    if (response.status === 504 || response.status === 502) {
      throw new Error('Server AI sedang padat/timeout (504). Silakan klik ulang — sekarang proses sudah dipecah cepat per bagian.');
    }
    throw new Error(payload.error || `Gagal memanggil AI Gemini (${response.status}).`);
  }
  return payload;
}

export function scoreIdeaWithAi(input: {
  title: string;
  url?: string;
  notes?: string;
  target_brand?: string;
  channel_niche?: string;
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
  target_brand?: string;
  content_theme?: string;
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

export async function listAiReportsWithApi(input?: {
  business_unit_id?: string | null;
  kind?: string | null;
  limit?: number;
}, signal?: AbortSignal): Promise<{ ok: true; reports: AiReportRow[] }> {
  let query = supabase
    .from('creative_ai_reports')
    .select('id, business_unit_id, report_kind, source_channel, summary, created_at')
    .order('created_at', { ascending: false })
    .limit(Math.min(Math.max(input?.limit ?? 20, 1), 50));

  if (input?.business_unit_id) query = query.eq('business_unit_id', input.business_unit_id);
  if (input?.kind) query = query.eq('report_kind', input.kind);
  if (signal) query = query.abortSignal(signal);

  const { data, error } = await query;
  if (error) {
    throw new Error(`Gagal memuat riwayat AI: ${error.message}`);
  }
  return { ok: true, reports: (data ?? []) as AiReportRow[] };
}

export async function listRenderJobsWithApi(input?: {
  business_unit_id?: string | null;
  status?: string | null;
  limit?: number;
}, signal?: AbortSignal): Promise<{ ok: true; jobs: RenderJobRow[] }> {
  let query = supabase
    .from('creative_render_jobs')
    .select('id, task_id, business_unit_id, source_url, mode, voice_id, twist_angle, status, output_video_url, error_message, created_at, updated_at, task:creative_tasks(title, status)')
    .order('created_at', { ascending: false })
    .limit(Math.min(Math.max(input?.limit ?? 25, 1), 100));

  if (input?.business_unit_id) query = query.eq('business_unit_id', input.business_unit_id);
  if (input?.status) query = query.eq('status', input.status);
  if (signal) query = query.abortSignal(signal);

  const { data, error } = await query;
  if (error) {
    throw new Error(`Gagal memuat antrean render: ${error.message}`);
  }
  return { ok: true, jobs: (data ?? []) as RenderJobRow[] };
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
  kind: 'digest' | 'performance' | 'content_performance';
  business_unit_id?: string | null;
  analysis?: AiPerformanceResult;
  window_hours?: number;
  sync_first?: boolean;
}) {
  return callAiEndpoint<{ ok: true; delivery: { total: number; sent: number; failed: number } }>({
    action: 'push_telegram',
    ...input,
  });
}

export interface AiContentResearchIdea {
  title: string;
  theme_type: string;
  platform: 'tiktok' | 'instagram' | 'youtube';
  hook_3s: string;
  story_outline: string;
  visual_direction: string;
  twist_or_cta: string;
  why_it_works: string;
  estimated_score: number;
  suggested_search_keywords: string[];
}

export interface AiContentResearchResult {
  query_focus: string;
  trend_summary: string;
  viral_patterns: string[];
  adaptation_notes: string;
  reference_ideas: AiContentResearchIdea[];
  grounding_sources: Array<{ title: string; url: string }>;
  used_live_web_search: boolean;
}

export function researchContentWithAi(input: {
  query: string;
  business_unit?: string;
  business_unit_id?: string | null;
  theme_blueprint?: string;
  platform?: 'tiktok' | 'instagram' | 'youtube' | 'all';
  goal?: 'viral_reach' | 'conversion' | 'education' | 'authority';
  reference_url?: string;
}) {
  return callAiEndpoint<{ ok: true; result: AiContentResearchResult }>({
    action: 'research_content',
    ...input,
  });
}

export interface AiProductSpecDraft {
  silhouette: string;
  collar_detail: string;
  sleeve_detail: string;
  stitching_spec: string;
  embellishment_spec: string;
  grading_rule: string;
  seam_allowance_default_cm?: number;
  shrinkage_tolerance?: string;
  estimated_consumption: number;
  consumption_unit: 'meter' | 'yard';
  marker_efficiency: number;
  cutting_notes: string;
  pattern_pieces?: Array<{
    part_code: string;
    part_name: string;
    material_layer:
      | 'Main Fabric'
      | 'Lining / Furing'
      | 'Rib / Knit'
      | 'Interlining / Kain Keras'
      | 'Contrast / Kombinasi';
    cut_qty: number;
    grainline: 'Lurus (Straight)' | 'Bias (45°)' | 'Melintang (Cross)' | 'Lipat (On Fold)';
    seam_allowance_cm: number;
    notes: string;
  }>;
  embroidery_specs?: Array<{
    code: string;
    name: string;
    technique:
      | 'Bordir Komputer Flat'
      | 'Bordir 3D Timbul'
      | 'Bordir Chainstitch'
      | 'Bordir Appliqué / Towel'
      | 'Patch Rubber / PVC'
      | 'Patch Woven / Leather'
      | 'Sablon Plastisol'
      | 'Sablon Rubber / Waterbased'
      | 'Sablon High-Density / Puff'
      | 'Sablon DTF / Heat Transfer'
      | 'Woven / Rubber / Leather Patch'
      | 'Lainnya';
    placement: string;
    side_key?: 'front' | 'back' | 'left_side' | 'right_side' | 'inside' | 'detail_packaging';
    position_anchor: string;
    width_cm: number;
    height_cm: number;
    stitch_or_mesh: string;
    thread_or_ink_spec: string;
    backing_spec: string;
    estimated_cost_idr: number;
    production_notes: string;
  }>;
  side_briefs?: Array<{
    side_key: 'front' | 'back' | 'left_side' | 'right_side' | 'inside' | 'detail_packaging';
    summary: string;
    construction_callouts: string;
    embellishment_callouts: string;
  }>;
  copywriting: string;
  selling_points: string[];
  content_angles: Array<{
    title: string;
    platform: 'instagram' | 'tiktok' | 'youtube';
    hook: string;
    brief: string;
    deliverable: string;
  }>;
  recommended_colorways?: Array<{
    code: string;
    name: string;
    hex: string;
    secondary_hex?: string;
    combo_parts_note: string;
    rationale?: string;
  }>;
  recommended_materials?: Array<{
    material_name: string;
    group:
      | 'main_fabric'
      | 'lining'
      | 'interlining'
      | 'rib'
      | 'zipper'
      | 'button'
      | 'thread'
      | 'label'
      | 'packaging'
      | 'accessory';
    usage_area: string;
    composition: string;
    gsm_or_weight: string;
    handfeel_or_finish: string;
    width_spec: string;
    net_consumption: number;
    consumption_unit: string;
    waste_percent: number;
    shrinkage_note: string;
    technical_note: string;
  }>;
  recommended_cost_components?: Array<{
    name: string;
    category: 'CMT & Service' | 'Packaging & Logistics' | 'Overhead';
    amount: number;
  }>;
  recommended_target_hpp?: number;
  recommended_target_msrp?: number;
  size_standard?: string;
  size_chart_rows?: Array<{
    field_name: string;
    tolerance: number;
    values: Array<{ size: string; cm: number }>;
  }>;
  qc_findings?: Array<{
    location: string;
    severity: 'Critical' | 'Major' | 'Minor';
    category: 'Fitting' | 'Pattern' | 'Sewing' | 'Fabric' | 'Trims';
    note: string;
  }>;
}

export type AiProductSpecScope =
  | 'recommendations'
  | 'colors'
  | 'materials'
  | 'size_chart'
  | 'sides'
  | 'pattern'
  | 'pricing'
  | 'sampling_qc'
  | 'full';

export function draftProductSpecWithAi(input: {
  scope?: AiProductSpecScope;
  size_standard?: string;
  article_code?: string;
  article_name: string;
  category: string;
  sub_category?: string;
  business_unit?: string;
  gender_target?: string;
  brief_intent?: string;
  target_user?: string;
  materials?: string[];
  colorways?: string[];
  size_set?: string[];
}) {
  return callAiEndpoint<{ ok: true; scope?: AiProductSpecScope; result: AiProductSpecDraft }>({
    action: 'draft_product_spec',
    ...input,
  });
}

export interface AiArticleBriefDraft {
  name: string;
  category: string;
  sub_category: string;
  gender_target: 'Unisex' | 'Men' | 'Women' | 'Kids';
  season_collection: string;
  brief_intent: string;
  target_user: string;
  acceptance_criteria: string;
  recommended_sizes: string[];
  colorways: Array<{ name: string; code: string; hex: string }>;
  target_hpp: number;
  target_msrp: number;
  copywriting: string;
  selling_points: string[];
}

export function draftArticleBriefWithAi(input: {
  prompt: string;
  business_unit?: string;
}) {
  return callAiEndpoint<{ ok: true; result: AiArticleBriefDraft }>({
    action: 'draft_article_brief',
    ...input,
  });
}

export function syncArticleToCreativeWithAi(input: {
  article_code?: string;
  article_name: string;
  business_unit?: string;
  target_release_date?: string;
  copywriting?: string;
  pattern_summary?: string;
  selling_points?: string[];
  content_angles?: AiProductSpecDraft['content_angles'];
}) {
  return callAiEndpoint<{
    ok: true;
    campaign: { id: string; name: string };
    tasks_created: number;
    tasks_skipped?: number;
    tasks: Array<{ id: string; title: string; platform: string }>;
    creative_url: string;
  }>({
    action: 'sync_article_to_creative',
    ...input,
  });
}
