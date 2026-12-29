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

async function callAiEndpoint<T>(body: Record<string, unknown>): Promise<T> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) {
    throw new Error('Sesi login tidak ditemukan. Silakan masuk kembali.');
  }
  const response = await fetch('/api/ai-analyze', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body),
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
    saved_idea: { id: string; title: string } | null;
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
