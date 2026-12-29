/**
 * Server-only Gemini AI Creative Engine for MIX-PRO.
 * Uses current @google/genai SDK with Interactions API and default model `gemini-helium`.
 * Never expose GEMINI_API_KEY to browser code (never prefix with VITE_).
 */
import { GoogleGenAI } from '@google/genai';

export const DEFAULT_GEMINI_MODEL = process.env.GEMINI_MODEL?.trim() || 'gemini-helium';

export interface IdeaScoreInput {
  url?: string;
  title: string;
  author?: string;
  notes?: string;
  targetBrand?: string;
  channelNiche?: string;
}

export interface IdeaScoreResult {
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

export interface VideoScriptInput {
  topicOrTitle: string;
  sourceUrl?: string;
  sourceAuthor?: string;
  mode: 'bakso_ujo_stealth' | 'alur_film' | 'edukasi_3d' | 'motivasi_story';
  twistAngle?: string;
  voiceGender?: 'male' | 'female';
  durationTargetSec?: number;
}

export interface VideoScriptResult {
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

export interface PerformancePayload {
  generatedAtWib: string;
  scopeLabel: string;
  tasks: {
    total: number;
    todo: number;
    doing: number;
    review: number;
    ready: number;
    done: number;
    blocked: number;
    overdue: number;
  };
  ideasBacklog: {
    total: number;
    prioritized: number;
  };
  renderJobs: {
    queued: number;
    rendering: number;
    completed: number;
    failed: number;
  };
  accounts: Array<{
    handle: string;
    platform: string;
    unitName: string;
    nichePillar: string;
    voicePersona: string;
    dailyPostQuota: number;
    accountStage: string;
    monetizationGoal: string;
    followers: number | null;
    followerDelta: number | null;
    views: number | null;
    reach: number | null;
    linkClicks: number | null;
    publicationsTotal: number;
    publicationsLast7d: number;
  }>;
  activations: Array<{
    name: string;
    platform: string;
    distribution: string;
    budgetIdr: number;
    spentIdr: number;
    metric: string;
    targetResult: number;
    actualResult: number;
    status: string;
  }>;
}

export interface PerformanceAnalysisResult {
  headline: string;
  health_status: 'SEHAT' | 'PERLU_PERHATIAN' | 'KRITIS';
  top_wins: string[];
  bottlenecks: string[];
  scale_actions: string[];
  kill_or_fix_actions: string[];
  next_3_priorities: string[];
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim() || process.env.GOOGLE_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY belum dikonfigurasi di server.');
  }
  return new GoogleGenAI({ apiKey });
}

export function extractJsonObject<T>(rawText: string): T {
  const trimmed = rawText.trim();
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(trimmed);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  try {
    return JSON.parse(candidate) as T;
  } catch {
    const start = candidate.indexOf('{');
    const end = candidate.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(candidate.slice(start, end + 1)) as T;
    }
    throw new Error('Respons AI tidak berbentuk JSON yang valid.');
  }
}

async function runStructuredGemini<T>(
  systemInstruction: string,
  userPrompt: string,
  schema: Record<string, unknown>,
): Promise<T> {
  const ai = getGeminiClient();
  const interaction = await ai.interactions.create({
    model: DEFAULT_GEMINI_MODEL,
    system_instruction: systemInstruction,
    input: userPrompt,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema,
    },
    store: false,
  });

  const text = interaction.output_text ?? '';
  if (!text.trim()) {
    throw new Error('Gemini mengembalikan respons kosong.');
  }
  return extractJsonObject<T>(text);
}

export async function scoreReferenceIdea(input: IdeaScoreInput): Promise<IdeaScoreResult> {
  const systemInstruction = [
    'Kamu adalah Creative Director & Kurator Video Short-Form (IG Reels, TikTok, YouTube Shorts) super ketat untuk jaringan media & brand F&B Indonesia (Bakso Ujo Bogor + jaringan akun tematik).',
    'Aturan seleksi ketat:',
    '- Skor 90-100 (S-TIER): Hook 3 detik ekstrem, plot seru/tidak tanggung, konflik jelas.',
    '- Skor 75-89 (B-TIER): Bagus tapi butuh penguatan hook.',
    '- Skor <75 (REJECT): Tanggung, klise, datar, atau melanggar brand safety.',
    '- Untuk Bakso Ujo (brand F&B halal Bogor): WAJIB appetite_safe_halal=true (TOLAK keras konten gore, serangga/belatung, luka medis, toilet, atau non-halal untuk Bakso Ujo — arahkan ke edukasi_3d atau reject).',
    '- Variasi twist Bakso Ujo HARUS variatif (jangan melulu kuah panas!): gunakan sudut seperti Lokasi 5 menit dari Stasiun Bogor, Bakso Urat Gimbal (25K), Bakso Keju (28K), Kuah Misdasem pedas-asem-manis, Tulang Rangu crunchy, Ayam Goreng Serundeng, Es Teler/Dawet Durian, Ruang VIP/Lesehan/Mini Playground, atau GoFood saat hujan.',
    '- Kalimat pivot Stealth Twist TIDAK BOLEH pakai kata aba-aba ("tapi tunggu", "plot twist", "ternyata bukan itu"). Potong mulus di tengah kalimat.',
    'Jawab dalam Bahasa Indonesia yang tajam, ringkas, dan praktis.',
  ].join('\n');

  const prompt = [
    `Judul / Topik: ${input.title}`,
    input.author ? `Creator / Channel Asal: ${input.author}` : '',
    input.url ? `URL Referensi: ${input.url}` : '',
    input.targetBrand ? `Brand Target: ${input.targetBrand}` : 'Brand Target: Bakso Ujo Bogor / Multi-Channel Network',
    input.channelNiche ? `Niche Akun: ${input.channelNiche}` : '',
    input.notes ? `Catatan Tambahan: ${input.notes}` : '',
  ].filter(Boolean).join('\n');

  const schema = {
    type: 'object',
    properties: {
      score: { type: 'integer' },
      verdict: { type: 'string', enum: ['S-TIER', 'B-TIER', 'REJECT'] },
      appetite_safe_halal: { type: 'boolean' },
      recommended_cluster: {
        type: 'string',
        enum: ['bakso_ujo_stealth', 'alur_film', 'edukasi_3d', 'motivasi_story', 'reject'],
      },
      hook_3s_score: { type: 'integer' },
      plot_tension_score: { type: 'integer' },
      reason: { type: 'string' },
      twist_options: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            angle: { type: 'string' },
            pivot_line: { type: 'string' },
            recommended_voice: { type: 'string' },
          },
          required: ['angle', 'pivot_line', 'recommended_voice'],
        },
      },
    },
    required: [
      'score',
      'verdict',
      'appetite_safe_halal',
      'recommended_cluster',
      'hook_3s_score',
      'plot_tension_score',
      'reason',
      'twist_options',
    ],
  };

  return runStructuredGemini<IdeaScoreResult>(systemInstruction, prompt, schema);
}

export async function generateVideoScript(input: VideoScriptInput): Promise<VideoScriptResult> {
  const duration = Math.min(Math.max(input.durationTargetSec ?? 42, 30), 55);
  const voicePool = input.voiceGender === 'female'
    ? 'Alice, Bella, atau Sarah (jernih, natural, tidak serak)'
    : 'Daniel, Chris, Liam, atau Brian (jernih, berwibawa, tidak serak)';

  const systemInstruction = [
    'Kamu adalah penulis naskah video vertikal 9:16 (IG Reels / TikTok / YT Shorts) kelas viral Indonesia.',
    `Target durasi total: ${duration} detik (WAJIB <= 55 detik, sekitar 85-115 kata total).`,
    `Rekomendasi suara ElevenLabs v4: pilih salah satu dari ${voicePool}.`,
    'Aturan keras mode bakso_ujo_stealth:',
    '1. ZERO-TELEGRAPH STEALTH TWIST: Act 1 (65-72% durasi) bercerita 100% serius tentang film/fakta. DILARANG pakai frase persiapan ("tapi tunggu", "ternyata", "plot twist", "bukan itu").',
    '2. Belok ke Bakso Ujo di TENGAH KALIMAT pada 1 kata jangkar (twist_anchor_word) dengan potongan 0-frame.',
    '3. Act 2 (maksimal 8-12 detik, 2-3 kalimat pendek!) harus fokus pada 1 keunggulan spesifik Bakso Ujo (Jl. Re. Abdullah No.7-9, Pasirmulya, 5 menit Stasiun Bogor: Bakso Urat Gimbal 25K, Bakso Keju 28K, Kuah Misdasem, Tulang Rangu crunchy, Ayam Goreng Serundeng, Es Teler/Dawet Durian, Ruang VIP/Lesehan/Mini Playground).',
    '4. Untuk mode non-Bakso Ujo (alur_film / edukasi_3d / motivasi_story), buat Act 2 sebagai klimaks/pelajaran mengejutkan tanpa jualan bakso.',
  ].join('\n');

  const prompt = [
    `Mode Konten: ${input.mode}`,
    `Topik / Judul: ${input.topicOrTitle}`,
    input.sourceAuthor ? `Channel Sumber: ${input.sourceAuthor}` : '',
    input.sourceUrl ? `URL Sumber: ${input.sourceUrl}` : '',
    input.twistAngle ? `Sudut Twist / Ending yang Diminta: ${input.twistAngle}` : '',
  ].filter(Boolean).join('\n');

  const schema = {
    type: 'object',
    properties: {
      title: { type: 'string' },
      estimated_duration_sec: { type: 'integer' },
      recommended_voice: { type: 'string' },
      twist_angle: { type: 'string' },
      twist_anchor_word: { type: 'string' },
      act1_lines: { type: 'array', items: { type: 'string' } },
      act2_lines: { type: 'array', items: { type: 'string' } },
      caption_hook: { type: 'string' },
      hashtags: { type: 'array', items: { type: 'string' } },
    },
    required: [
      'title',
      'estimated_duration_sec',
      'recommended_voice',
      'twist_angle',
      'twist_anchor_word',
      'act1_lines',
      'act2_lines',
      'caption_hook',
      'hashtags',
    ],
  };

  return runStructuredGemini<VideoScriptResult>(systemInstruction, prompt, schema);
}

export async function analyzeChannelPerformance(
  payload: PerformancePayload,
): Promise<PerformanceAnalysisResult> {
  const systemInstruction = [
    'Kamu adalah Chief Growth & Operations Analyst untuk ERP Creative Hub (MIX-PRO).',
    'Analisa data produksi konten, antrean render video, backlog ide prioritas, performa multi-akun IG/TikTok/YouTube (bandingkan publicationsLast7d terhadap dailyPostQuota × 7, accountStage, nichePillar, monetizationGoal, dan followerDelta), serta aktivasi iklan secara objektif dan berbasis angka nyata dari data input.',
    'Jangan pernah mengarang angka yang tidak ada di input; jika metrik kosong/null, tandai bahwa pencatatan snapshot belum lengkap.',
    'Berikan rekomendasi eksekutif yang singkat, tegas, dan langsung bisa dieksekusi tim hari ini dalam Bahasa Indonesia.',
  ].join('\n');

  const schema = {
    type: 'object',
    properties: {
      headline: { type: 'string' },
      health_status: { type: 'string', enum: ['SEHAT', 'PERLU_PERHATIAN', 'KRITIS'] },
      top_wins: { type: 'array', items: { type: 'string' } },
      bottlenecks: { type: 'array', items: { type: 'string' } },
      scale_actions: { type: 'array', items: { type: 'string' } },
      kill_or_fix_actions: { type: 'array', items: { type: 'string' } },
      next_3_priorities: { type: 'array', items: { type: 'string' } },
    },
    required: [
      'headline',
      'health_status',
      'top_wins',
      'bottlenecks',
      'scale_actions',
      'kill_or_fix_actions',
      'next_3_priorities',
    ],
  };

  return runStructuredGemini<PerformanceAnalysisResult>(
    systemInstruction,
    `Data ERP MIX-PRO (${payload.generatedAtWib}):\n${JSON.stringify(payload, null, 2)}`,
    schema,
  );
}
