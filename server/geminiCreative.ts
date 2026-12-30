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
  targetBrand?: string;
  contentTheme?: string;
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

  const isStealthPrank =
    input.mode === 'bakso_ujo_stealth' &&
    (!input.contentTheme || /prank|stealth|twist/i.test(input.contentTheme));

  const systemInstruction = [
    'Kamu adalah penulis naskah video vertikal 9:16 (IG Reels / TikTok / YT Shorts) kelas viral Indonesia.',
    `Target durasi total: ${duration} detik (WAJIB <= 55 detik, sekitar 85-115 kata total).`,
    `Rekomendasi suara ElevenLabs v4: pilih salah satu dari ${voicePool}.`,
    input.targetBrand ? `Unit Bisnis / Brand Target: ${input.targetBrand}.` : '',
    input.contentTheme ? `Tema / Gaya Video Wajib Diikuti: ${input.contentTheme}.` : '',
    isStealthPrank
      ? [
          'Aturan keras mode Hook Prank Stealth Bakso Ujo:',
          '1. ZERO-TELEGRAPH STEALTH TWIST: Act 1 (65-72% durasi) bercerita 100% serius tentang film/fakta. DILARANG pakai frase persiapan ("tapi tunggu", "ternyata", "plot twist", "bukan itu").',
          '2. Belok ke Bakso Ujo di TENGAH KALIMAT pada 1 kata jangkar (twist_anchor_word) dengan potongan 0-frame.',
          '3. Act 2 (maksimal 8-12 detik, 2-3 kalimat pendek!) harus fokus pada 1 keunggulan spesifik Bakso Ujo (Jl. Re. Abdullah No.7-9, Pasirmulya, 5 menit Stasiun Bogor: Bakso Urat Gimbal 25K, Bakso Keju 28K, Kuah Misdasem, Tulang Rangu crunchy, Ayam Goreng Serundeng, Es Teler/Dawet Durian, Ruang VIP/Lesehan/Mini Playground).',
        ].join('\n')
      : [
          'Aturan format sesuai Tema Video:',
          '1. JANGAN memaksakan prank twist jika tema adalah Review Makanan, POV Outlet, BTS Pola/Bahan, Showcase Produk, Edukasi, atau Alur Film Murni.',
          '2. Act 1 berisi Hook 3 detik pertama yang kuat + inti cerita/review/demonstrasi sesuai tema video.',
          '3. Act 2 berisi pembuktian kualitas, klimaks visual, atau CTA natural sesuai Brand Target (isi twist_anchor_word dengan kata transisi visual utama).',
        ].join('\n'),
  ]
    .filter(Boolean)
    .join('\n');

  const prompt = [
    `Mode Konten: ${input.mode}`,
    input.targetBrand ? `Unit Bisnis / Brand: ${input.targetBrand}` : '',
    input.contentTheme ? `Tema Video: ${input.contentTheme}` : '',
    `Topik / Judul: ${input.topicOrTitle}`,
    input.sourceAuthor ? `Channel Sumber: ${input.sourceAuthor}` : '',
    input.sourceUrl ? `URL Sumber: ${input.sourceUrl}` : '',
    input.twistAngle ? `Fokus Ending / CTA / Sudut Twist: ${input.twistAngle}` : '',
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

export interface ProductSpecDraftInput {
  articleCode: string;
  articleName: string;
  category: string;
  subCategory?: string;
  businessUnit?: string;
  genderTarget?: string;
  briefIntent?: string;
  targetUser?: string;
  materials?: string[];
  colorways?: string[];
  sizeSet?: string[];
}

export interface ProductSpecDraftResult {
  silhouette: string;
  collar_detail: string;
  sleeve_detail: string;
  stitching_spec: string;
  embellishment_spec: string;
  grading_rule: string;
  seam_allowance_default_cm: number;
  shrinkage_tolerance: string;
  estimated_consumption: number;
  consumption_unit: 'meter' | 'yard';
  marker_efficiency: number;
  cutting_notes: string;
  pattern_pieces: Array<{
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
  embroidery_specs: Array<{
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
  side_briefs: Array<{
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
  recommended_colorways: Array<{
    code: string;
    name: string;
    hex: string;
    secondary_hex?: string;
    combo_parts_note: string;
    rationale?: string;
  }>;
  recommended_materials: Array<{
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
  recommended_cost_components: Array<{
    name: string;
    category: 'CMT & Service' | 'Packaging & Logistics' | 'Overhead';
    amount: number;
  }>;
  recommended_target_hpp: number;
  recommended_target_msrp: number;
}

export type ProductAiScope =
  | 'recommendations'
  | 'colors'
  | 'materials'
  | 'size_chart'
  | 'sides'
  | 'pattern'
  | 'pricing'
  | 'sampling_qc'
  | 'full';

export interface ProductSectionDraftResult {
  scope: ProductAiScope;
  recommended_colorways?: ProductSpecDraftResult['recommended_colorways'];
  recommended_materials?: ProductSpecDraftResult['recommended_materials'];
  embroidery_specs?: ProductSpecDraftResult['embroidery_specs'];
  side_briefs?: ProductSpecDraftResult['side_briefs'];
  pattern_pieces?: ProductSpecDraftResult['pattern_pieces'];
  silhouette?: string;
  collar_detail?: string;
  sleeve_detail?: string;
  stitching_spec?: string;
  embellishment_spec?: string;
  grading_rule?: string;
  seam_allowance_default_cm?: number;
  shrinkage_tolerance?: string;
  estimated_consumption?: number;
  consumption_unit?: 'meter' | 'yard';
  marker_efficiency?: number;
  cutting_notes?: string;
  copywriting?: string;
  selling_points?: string[];
  recommended_cost_components?: ProductSpecDraftResult['recommended_cost_components'];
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

/**
 * Fast Modular Gemini Product Spec Generator (3-6s per focused scope — eliminates Vercel 504 timeouts!).
 */
export async function draftProductSectionWithGemini(
  input: ProductSpecDraftInput & { sizeStandard?: string },
  scope: ProductAiScope,
): Promise<ProductSectionDraftResult> {
  const basePrompt = [
    `Kode: ${input.articleCode || '-'} | Artikel: ${input.articleName}`,
    `Brand: ${input.businessUnit || 'Brand Lokal Indonesia'} | Kategori: ${input.category}${input.subCategory ? ` / ${input.subCategory}` : ''} (${input.genderTarget || 'Unisex'})`,
    input.briefIntent ? `Brief: ${input.briefIntent.slice(0, 350)}` : '',
    input.targetUser ? `Target: ${input.targetUser.slice(0, 200)}` : '',
    input.materials?.length ? `Material saat ini: ${input.materials.slice(0, 6).join(', ')}` : '',
    input.colorways?.length ? `Warna saat ini: ${input.colorways.slice(0, 6).join(', ')}` : '',
    input.sizeSet?.length ? `Ukuran: ${input.sizeSet.join(', ')}` : 'Ukuran: S, M, L, XL, 2XL',
  ]
    .filter(Boolean)
    .join('\n');

  if (scope === 'colors') {
    const res = await runStructuredGemini<Pick<ProductSectionDraftResult, 'recommended_colorways'>>(
      'Kamu Creative Director Brand Apparel Indonesia. Rekomendasikan 5 varian warna komersial Indonesia (kombinasi solid & 2-tone menarik, hindari warna yang sudah ada). Ringkas & konkret dalam Bahasa Indonesia.',
      basePrompt,
      {
        type: 'object',
        properties: {
          recommended_colorways: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                code: { type: 'string' },
                name: { type: 'string' },
                hex: { type: 'string' },
                secondary_hex: { type: 'string' },
                combo_parts_note: { type: 'string' },
                rationale: { type: 'string' },
              },
              required: ['code', 'name', 'hex', 'combo_parts_note', 'rationale'],
            },
          },
        },
        required: ['recommended_colorways'],
      },
    );
    return { scope, ...res };
  }

  if (scope === 'materials') {
    const res = await runStructuredGemini<Pick<ProductSectionDraftResult, 'recommended_materials'>>(
      'Kamu Material Specialist garmen Indonesia. Berikan 6 item Material & Aksesoris Knowledge TANPA harga (kain utama, furing/lining, rib/kombinasi, zipper/stopper/eyelet, benang/bisban, label/hangtag) lengkap dengan komposisi, GSM/berat, handfeel/finishing, lebar, konsumsi per pcs & catatan teknis. Ringkas dalam Bahasa Indonesia.',
      basePrompt,
      {
        type: 'object',
        properties: {
          recommended_materials: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                material_name: { type: 'string' },
                group: {
                  type: 'string',
                  enum: ['main_fabric', 'lining', 'interlining', 'rib', 'zipper', 'button', 'thread', 'label', 'packaging', 'accessory'],
                },
                usage_area: { type: 'string' },
                composition: { type: 'string' },
                gsm_or_weight: { type: 'string' },
                handfeel_or_finish: { type: 'string' },
                width_spec: { type: 'string' },
                net_consumption: { type: 'number' },
                consumption_unit: { type: 'string' },
                waste_percent: { type: 'number' },
                shrinkage_note: { type: 'string' },
                technical_note: { type: 'string' },
              },
              required: [
                'material_name', 'group', 'usage_area', 'composition', 'gsm_or_weight',
                'handfeel_or_finish', 'width_spec', 'net_consumption', 'consumption_unit',
                'waste_percent', 'shrinkage_note', 'technical_note',
              ],
            },
          },
        },
        required: ['recommended_materials'],
      },
    );
    return { scope, ...res };
  }

  if (scope === 'recommendations') {
    const res = await runStructuredGemini<
      Pick<ProductSectionDraftResult, 'recommended_colorways' | 'embroidery_specs' | 'recommended_materials'>
    >(
      'Kamu Senior Apparel Product Developer Indonesia. Buat paket rekomendasi kurasi RINGKAS & CEPAT (tanpa harga): (1) 4 varian warna komersial baru (solid/2-tone), (2) 4 titik aplikasi grafis di berbagai sisi (Dada Kiri/Kanan, Lengan Kiri/Kanan, Punggung, Hem/Dalam) memadukan Bordir 3D/Flat, Patch Rubber / PVC, Patch Woven / Leather, dan Sablon Plastisol/Puff/DTF dengan side_key akurat, (3) 5 item Material & Aksesoris Knowledge (kain utama, furing, rib, zipper/stopper/bisban, label) lengkap GSM/komposisi/pemakaian per pcs tanpa harga.',
      basePrompt,
      {
        type: 'object',
        properties: {
          recommended_colorways: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                code: { type: 'string' },
                name: { type: 'string' },
                hex: { type: 'string' },
                secondary_hex: { type: 'string' },
                combo_parts_note: { type: 'string' },
                rationale: { type: 'string' },
              },
              required: ['code', 'name', 'hex', 'combo_parts_note', 'rationale'],
            },
          },
          embroidery_specs: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                code: { type: 'string' },
                name: { type: 'string' },
                technique: {
                  type: 'string',
                  enum: [
                    'Bordir Komputer Flat', 'Bordir 3D Timbul', 'Bordir Chainstitch', 'Bordir Appliqué / Towel',
                    'Patch Rubber / PVC', 'Patch Woven / Leather', 'Sablon Plastisol', 'Sablon Rubber / Waterbased',
                    'Sablon High-Density / Puff', 'Sablon DTF / Heat Transfer', 'Woven / Rubber / Leather Patch', 'Lainnya',
                  ],
                },
                placement: { type: 'string' },
                side_key: { type: 'string', enum: ['front', 'back', 'left_side', 'right_side', 'inside', 'detail_packaging'] },
                position_anchor: { type: 'string' },
                width_cm: { type: 'number' },
                height_cm: { type: 'number' },
                stitch_or_mesh: { type: 'string' },
                thread_or_ink_spec: { type: 'string' },
                backing_spec: { type: 'string' },
                estimated_cost_idr: { type: 'number' },
                production_notes: { type: 'string' },
              },
              required: [
                'code', 'name', 'technique', 'placement', 'side_key', 'position_anchor',
                'width_cm', 'height_cm', 'stitch_or_mesh', 'thread_or_ink_spec', 'backing_spec',
                'estimated_cost_idr', 'production_notes',
              ],
            },
          },
          recommended_materials: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                material_name: { type: 'string' },
                group: {
                  type: 'string',
                  enum: ['main_fabric', 'lining', 'interlining', 'rib', 'zipper', 'button', 'thread', 'label', 'packaging', 'accessory'],
                },
                usage_area: { type: 'string' },
                composition: { type: 'string' },
                gsm_or_weight: { type: 'string' },
                handfeel_or_finish: { type: 'string' },
                width_spec: { type: 'string' },
                net_consumption: { type: 'number' },
                consumption_unit: { type: 'string' },
                waste_percent: { type: 'number' },
                shrinkage_note: { type: 'string' },
                technical_note: { type: 'string' },
              },
              required: [
                'material_name', 'group', 'usage_area', 'composition', 'gsm_or_weight',
                'handfeel_or_finish', 'width_spec', 'net_consumption', 'consumption_unit',
                'waste_percent', 'shrinkage_note', 'technical_note',
              ],
            },
          },
        },
        required: ['recommended_colorways', 'embroidery_specs', 'recommended_materials'],
      },
    );
    return { scope, ...res };
  }

  if (scope === 'sides') {
    const res = await runStructuredGemini<Pick<ProductSectionDraftResult, 'side_briefs'>>(
      'Kamu Technical Garment Designer Indonesia. Susun brief teknis 6 sisi yang ringkas, jelas & siap produksi pabrik: front, back, left_side, right_side, inside, detail_packaging.',
      basePrompt,
      {
        type: 'object',
        properties: {
          side_briefs: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                side_key: { type: 'string', enum: ['front', 'back', 'left_side', 'right_side', 'inside', 'detail_packaging'] },
                summary: { type: 'string' },
                construction_callouts: { type: 'string' },
                embellishment_callouts: { type: 'string' },
              },
              required: ['side_key', 'summary', 'construction_callouts', 'embellishment_callouts'],
            },
          },
        },
        required: ['side_briefs'],
      },
    );
    return { scope, ...res };
  }

  if (scope === 'size_chart') {
    const standard = input.sizeStandard || 'Standar Indonesia / ASEAN (Reguler)';
    const sizes = input.sizeSet?.length ? input.sizeSet : ['S', 'M', 'L', 'XL', '2XL'];
    const res = await runStructuredGemini<Pick<ProductSectionDraftResult, 'size_standard' | 'size_chart_rows'>>(
      [
        'Kamu Pattern Master & Sizing Specialist untuk postur tubuh Indonesia / ASEAN.',
        `Gunakan standar ukuran: ${standard}. Pastikan semua angka dalam sentimeter (cm) realistis untuk pasar Indonesia/ASEAN (bukan US oversize kecuali diminta Boxy/Oversize Lokal).`,
        `Wajib buat 6 variabel pengukuran utama (Points of Measure) sesuai kategori produk untuk ukuran persis ini: ${sizes.join(', ')}.`,
      ].join('\n'),
      basePrompt,
      {
        type: 'object',
        properties: {
          size_standard: { type: 'string' },
          size_chart_rows: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                field_name: { type: 'string' },
                tolerance: { type: 'number' },
                values: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      size: { type: 'string' },
                      cm: { type: 'number' },
                    },
                    required: ['size', 'cm'],
                  },
                },
              },
              required: ['field_name', 'tolerance', 'values'],
            },
          },
        },
        required: ['size_standard', 'size_chart_rows'],
      },
    );
    return { scope, ...res };
  }

  if (scope === 'pricing') {
    const res = await runStructuredGemini<
      Pick<ProductSectionDraftResult, 'recommended_cost_components' | 'recommended_target_hpp' | 'recommended_target_msrp'>
    >(
      'Kamu Garment Costing & Pricing Specialist pabrik konveksi Indonesia. Berikan estimasi realistis komponen biaya produksi (CMT Potong/Jahit, Finishing/QC, Hangtag/Polybag) + target HPP & harga jual retail MSRP Indonesia (>= 2.2x HPP, dibulatkan ke Rp X9.000).',
      basePrompt,
      {
        type: 'object',
        properties: {
          recommended_cost_components: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                name: { type: 'string' },
                category: { type: 'string', enum: ['CMT & Service', 'Packaging & Logistics', 'Overhead'] },
                amount: { type: 'number' },
              },
              required: ['name', 'category', 'amount'],
            },
          },
          recommended_target_hpp: { type: 'number' },
          recommended_target_msrp: { type: 'number' },
        },
        required: ['recommended_cost_components', 'recommended_target_hpp', 'recommended_target_msrp'],
      },
    );
    return { scope, ...res };
  }

  if (scope === 'sampling_qc') {
    const res = await runStructuredGemini<Pick<ProductSectionDraftResult, 'qc_findings'>>(
      'Kamu QC & Fitting Inspector garmen Indonesia. Buat 5 poin pengecekan kritis saat fitting Sample V1 (ukuran ASEAN/Indo, kerung lengan/pesak, kerapian jahitan/bisban, kekuatan bordir/patch rubber/sablon, dan aksesoris zipper/stopper) dalam Bahasa Indonesia singkat.',
      basePrompt,
      {
        type: 'object',
        properties: {
          qc_findings: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                location: { type: 'string' },
                severity: { type: 'string', enum: ['Critical', 'Major', 'Minor'] },
                category: { type: 'string', enum: ['Fitting', 'Pattern', 'Sewing', 'Fabric', 'Trims'] },
                note: { type: 'string' },
              },
              required: ['location', 'severity', 'category', 'note'],
            },
          },
        },
        required: ['qc_findings'],
      },
    );
    return { scope, ...res };
  }

  if (scope === 'pattern') {
    const res = await runStructuredGemini<
      Pick<
        ProductSectionDraftResult,
        | 'silhouette'
        | 'collar_detail'
        | 'sleeve_detail'
        | 'stitching_spec'
        | 'embellishment_spec'
        | 'grading_rule'
        | 'seam_allowance_default_cm'
        | 'shrinkage_tolerance'
        | 'estimated_consumption'
        | 'consumption_unit'
        | 'marker_efficiency'
        | 'cutting_notes'
        | 'pattern_pieces'
        | 'embroidery_specs'
      >
    >(
      'Kamu Pattern Master & Embroidery/Patch Technologist Indonesia. Susun spesifikasi pola ringkas, 5-6 panel potong utama (pattern_pieces), dan 3-4 detail bordir/patch rubber/sablon (embroidery_specs dengan side_key akurat, estimated_cost_idr=0). Gunakan standar grading tubuh Indonesia/ASEAN.',
      basePrompt,
      {
        type: 'object',
        properties: {
          silhouette: { type: 'string' },
          collar_detail: { type: 'string' },
          sleeve_detail: { type: 'string' },
          stitching_spec: { type: 'string' },
          embellishment_spec: { type: 'string' },
          grading_rule: { type: 'string' },
          seam_allowance_default_cm: { type: 'number' },
          shrinkage_tolerance: { type: 'string' },
          estimated_consumption: { type: 'number' },
          consumption_unit: { type: 'string', enum: ['meter', 'yard'] },
          marker_efficiency: { type: 'number' },
          cutting_notes: { type: 'string' },
          pattern_pieces: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                part_code: { type: 'string' },
                part_name: { type: 'string' },
                material_layer: {
                  type: 'string',
                  enum: ['Main Fabric', 'Lining / Furing', 'Rib / Knit', 'Interlining / Kain Keras', 'Contrast / Kombinasi'],
                },
                cut_qty: { type: 'number' },
                grainline: { type: 'string', enum: ['Lurus (Straight)', 'Bias (45°)', 'Melintang (Cross)', 'Lipat (On Fold)'] },
                seam_allowance_cm: { type: 'number' },
                notes: { type: 'string' },
              },
              required: ['part_code', 'part_name', 'material_layer', 'cut_qty', 'grainline', 'seam_allowance_cm', 'notes'],
            },
          },
          embroidery_specs: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                code: { type: 'string' },
                name: { type: 'string' },
                technique: {
                  type: 'string',
                  enum: [
                    'Bordir Komputer Flat', 'Bordir 3D Timbul', 'Bordir Chainstitch', 'Bordir Appliqué / Towel',
                    'Patch Rubber / PVC', 'Patch Woven / Leather', 'Sablon Plastisol', 'Sablon Rubber / Waterbased',
                    'Sablon High-Density / Puff', 'Sablon DTF / Heat Transfer', 'Woven / Rubber / Leather Patch', 'Lainnya',
                  ],
                },
                placement: { type: 'string' },
                side_key: { type: 'string', enum: ['front', 'back', 'left_side', 'right_side', 'inside', 'detail_packaging'] },
                position_anchor: { type: 'string' },
                width_cm: { type: 'number' },
                height_cm: { type: 'number' },
                stitch_or_mesh: { type: 'string' },
                thread_or_ink_spec: { type: 'string' },
                backing_spec: { type: 'string' },
                estimated_cost_idr: { type: 'number' },
                production_notes: { type: 'string' },
              },
              required: [
                'code', 'name', 'technique', 'placement', 'side_key', 'position_anchor',
                'width_cm', 'height_cm', 'stitch_or_mesh', 'thread_or_ink_spec', 'backing_spec',
                'estimated_cost_idr', 'production_notes',
              ],
            },
          },
        },
        required: [
          'silhouette', 'collar_detail', 'sleeve_detail', 'stitching_spec', 'embellishment_spec',
          'grading_rule', 'seam_allowance_default_cm', 'shrinkage_tolerance', 'estimated_consumption',
          'consumption_unit', 'marker_efficiency', 'cutting_notes', 'pattern_pieces', 'embroidery_specs',
        ],
      },
    );
    return { scope, ...res };
  }

  const full = await draftProductSpecWithGemini(input);
  return { scope: 'full', ...full };
}

export async function draftProductSpecWithGemini(
  input: ProductSpecDraftInput,
): Promise<ProductSpecDraftResult> {
  const isNonGarment = /bag|tas|hat|cap|topi|accessor|aksesor|sepatu|sandal|food|kuliner/i.test(
    `${input.category} ${input.subCategory ?? ''}`,
  );
  const systemInstruction = [
    'Kamu adalah Senior Technical Garment Designer, Material Specialist, Pattern Master, Embroidery/Patch/Screenprint Technologist & Creative Launch Strategist untuk pabrik konveksi / brand apparel Indonesia (GG Supply, GUDSKUY, dll).',
    isNonGarment
      ? 'Produk ini BUKAN baju standar (tas/topi/aksesori/produk khusus). Sesuaikan detail panel pola, konstruksi jahitan, bordir/patch rubber/sablon/emboss, material knowledge, dan brief 6 sisi secara akurat untuk kategori produk tersebut.'
      : 'Susun spesifikasi TECH PACK PABRIK & MATERIAL KNOWLEDGE yang detail: konstruksi jahitan (obras 4 benang, overdeck 2 jarum, rantai pundak, bartack, seam allowance cm, toleransi susut), daftar lengkap panel/potongan pola pakaian (pattern_pieces: 5–8 komponen pola utama dengan jumlah potong per pcs & arah serat), detail aplikasi grafis & trims (embroidery_specs: 4–6 rekomendasi titik di berbagai sisi — misal Dada Kiri, Dada Kanan, Lengan Kiri, Lengan Kanan, Punggung Tengah, Saku/Hem/Dalam — memadukan Bordir Komputer/3D Timbul, Patch Rubber / PVC, Patch Woven / Leather, dan Sablon Plastisol/Puff/HD/DTF dengan posisi anchor cm, ukuran L×T cm, stitch/mesh, benang/tinta/backing, dan side_key yang akurat), serta brief teknis 6 sisi lengkap (front, back, left_side, right_side, inside, detail_packaging).',
    'Berikan estimasi konsumsi material per pcs yang realistis (T-Shirt ~1.15-1.45m, Hoodie ~1.7-2.1m, Jaket ~1.8-2.3m, Celana ~1.3-1.6m, Tas/Topi ~0.4-0.9m) dan efisiensi marker 78-88%.',
    'WAJIB lengkapi juga: (1) recommended_colorways (4-6 varian warna komersial Indonesia yang kaya — kombinasi solid & 2-tone — dengan kode 3-7 huruf, hex valid, optional secondary_hex jika 2-tone, combo_parts_note detail badan/lengan/rib/furing, dan rationale komersial singkat), (2) recommended_materials (5-8 item Material & Aksesoris Knowledge TANPA harga: kain utama, furing/lining, rib/kombinasi, zipper/kancing/stopper/eyelet, bisban dalam, benang jahit, woven/care label & hangtag — lengkap dengan komposisi serat, GSM/berat, handfeel/finishing, lebar kain, net_consumption per pcs, waste_percent, catatan susut, dan technical_note lokasi & fungsi), (3) recommended_cost_components, recommended_target_hpp, dan recommended_target_msrp (estimasi referensi opsional).',
    'Buat 3-4 content_angles yang berbeda (1. BTS Bahan, Pola & Bordir/Patch, 2. Detail Model & Fitting 360°, 3. Hook Launch & CTA Order) dalam Bahasa Indonesia.',
  ].join('\n');

  const prompt = [
    `Kode Artikel: ${input.articleCode || '-'}`,
    `Nama Artikel: ${input.articleName}`,
    `Unit Bisnis / Brand: ${input.businessUnit || 'Brand Internal'}`,
    `Kategori: ${input.category}${input.subCategory ? ` / ${input.subCategory}` : ''} (${input.genderTarget || 'Unisex'})`,
    input.briefIntent ? `Brief / Konsep: ${input.briefIntent}` : '',
    input.targetUser ? `Target Pemakai: ${input.targetUser}` : '',
    input.materials?.length ? `Material BOM: ${input.materials.join(', ')}` : '',
    input.colorways?.length ? `Varian Warna: ${input.colorways.join(', ')}` : '',
    input.sizeSet?.length ? `Ukuran: ${input.sizeSet.join(', ')}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const schema = {
    type: 'object',
    properties: {
      silhouette: { type: 'string' },
      collar_detail: { type: 'string' },
      sleeve_detail: { type: 'string' },
      stitching_spec: { type: 'string' },
      embellishment_spec: { type: 'string' },
      grading_rule: { type: 'string' },
      seam_allowance_default_cm: { type: 'number' },
      shrinkage_tolerance: { type: 'string' },
      estimated_consumption: { type: 'number' },
      consumption_unit: { type: 'string', enum: ['meter', 'yard'] },
      marker_efficiency: { type: 'number' },
      cutting_notes: { type: 'string' },
      pattern_pieces: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            part_code: { type: 'string' },
            part_name: { type: 'string' },
            material_layer: {
              type: 'string',
              enum: [
                'Main Fabric',
                'Lining / Furing',
                'Rib / Knit',
                'Interlining / Kain Keras',
                'Contrast / Kombinasi',
              ],
            },
            cut_qty: { type: 'number' },
            grainline: {
              type: 'string',
              enum: ['Lurus (Straight)', 'Bias (45°)', 'Melintang (Cross)', 'Lipat (On Fold)'],
            },
            seam_allowance_cm: { type: 'number' },
            notes: { type: 'string' },
          },
          required: ['part_code', 'part_name', 'material_layer', 'cut_qty', 'grainline', 'seam_allowance_cm', 'notes'],
        },
      },
      embroidery_specs: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            code: { type: 'string' },
            name: { type: 'string' },
            technique: {
              type: 'string',
              enum: [
                'Bordir Komputer Flat',
                'Bordir 3D Timbul',
                'Bordir Chainstitch',
                'Bordir Appliqué / Towel',
                'Patch Rubber / PVC',
                'Patch Woven / Leather',
                'Sablon Plastisol',
                'Sablon Rubber / Waterbased',
                'Sablon High-Density / Puff',
                'Sablon DTF / Heat Transfer',
                'Woven / Rubber / Leather Patch',
                'Lainnya',
              ],
            },
            placement: { type: 'string' },
            side_key: {
              type: 'string',
              enum: ['front', 'back', 'left_side', 'right_side', 'inside', 'detail_packaging'],
            },
            position_anchor: { type: 'string' },
            width_cm: { type: 'number' },
            height_cm: { type: 'number' },
            stitch_or_mesh: { type: 'string' },
            thread_or_ink_spec: { type: 'string' },
            backing_spec: { type: 'string' },
            estimated_cost_idr: { type: 'number' },
            production_notes: { type: 'string' },
          },
          required: [
            'code',
            'name',
            'technique',
            'placement',
            'position_anchor',
            'width_cm',
            'height_cm',
            'stitch_or_mesh',
            'thread_or_ink_spec',
            'backing_spec',
            'estimated_cost_idr',
            'production_notes',
          ],
        },
      },
      side_briefs: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            side_key: {
              type: 'string',
              enum: ['front', 'back', 'left_side', 'right_side', 'inside', 'detail_packaging'],
            },
            summary: { type: 'string' },
            construction_callouts: { type: 'string' },
            embellishment_callouts: { type: 'string' },
          },
          required: ['side_key', 'summary', 'construction_callouts', 'embellishment_callouts'],
        },
      },
      copywriting: { type: 'string' },
      selling_points: { type: 'array', items: { type: 'string' } },
      content_angles: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            platform: { type: 'string', enum: ['instagram', 'tiktok', 'youtube'] },
            hook: { type: 'string' },
            brief: { type: 'string' },
            deliverable: { type: 'string' },
          },
          required: ['title', 'platform', 'hook', 'brief', 'deliverable'],
        },
      },
      recommended_colorways: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            code: { type: 'string' },
            name: { type: 'string' },
            hex: { type: 'string' },
            secondary_hex: { type: 'string' },
            combo_parts_note: { type: 'string' },
            rationale: { type: 'string' },
          },
          required: ['code', 'name', 'hex', 'combo_parts_note'],
        },
      },
      recommended_materials: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            material_name: { type: 'string' },
            group: {
              type: 'string',
              enum: [
                'main_fabric',
                'lining',
                'interlining',
                'rib',
                'zipper',
                'button',
                'thread',
                'label',
                'packaging',
                'accessory',
              ],
            },
            usage_area: { type: 'string' },
            composition: { type: 'string' },
            gsm_or_weight: { type: 'string' },
            handfeel_or_finish: { type: 'string' },
            width_spec: { type: 'string' },
            net_consumption: { type: 'number' },
            consumption_unit: { type: 'string' },
            waste_percent: { type: 'number' },
            shrinkage_note: { type: 'string' },
            technical_note: { type: 'string' },
          },
          required: [
            'material_name',
            'group',
            'usage_area',
            'composition',
            'gsm_or_weight',
            'handfeel_or_finish',
            'width_spec',
            'net_consumption',
            'consumption_unit',
            'waste_percent',
            'shrinkage_note',
            'technical_note',
          ],
        },
      },
      recommended_cost_components: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            name: { type: 'string' },
            category: { type: 'string', enum: ['CMT & Service', 'Packaging & Logistics', 'Overhead'] },
            amount: { type: 'number' },
          },
          required: ['name', 'category', 'amount'],
        },
      },
      recommended_target_hpp: { type: 'number' },
      recommended_target_msrp: { type: 'number' },
    },
    required: [
      'silhouette',
      'collar_detail',
      'sleeve_detail',
      'stitching_spec',
      'embellishment_spec',
      'grading_rule',
      'seam_allowance_default_cm',
      'shrinkage_tolerance',
      'estimated_consumption',
      'consumption_unit',
      'marker_efficiency',
      'cutting_notes',
      'pattern_pieces',
      'embroidery_specs',
      'side_briefs',
      'copywriting',
      'selling_points',
      'content_angles',
      'recommended_colorways',
      'recommended_materials',
      'recommended_cost_components',
      'recommended_target_hpp',
      'recommended_target_msrp',
    ],
  };

  return runStructuredGemini<ProductSpecDraftResult>(systemInstruction, prompt, schema);
}

export interface ArticleBriefDraftResult {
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

export async function draftArticleBriefWithGemini(input: {
  prompt: string;
  businessUnit?: string;
}): Promise<ArticleBriefDraftResult> {
  const systemInstruction = [
    'Kamu adalah Product Director & Apparel/Merchandise Planner untuk brand Indonesia.',
    'Dari 1 kalimat ide produk user, buat rancangan ARTIKEL PRODUK lengkap yang langsung siap masuk pipeline PATEN Product Launch OS.',
    'Aturan kategori: pilih salah satu dari daftar persis ini: "Jacket / Hoodie", "T-Shirt / Shirt", "Pants / Shorts", "Skirt / Dress", "Hat / Cap", "Bag / Backpack", "Accessory / Custom".',
    'Aturan ukuran: pilih kombinasi realistis dari ["XS","S","M","L","XL","2XL","3XL","4XL","5XL"] (biasanya S,M,L,XL atau S,M,L,XL,2XL untuk apparel).',
    'Aturan colorway: berikan 2–4 warna realistis dengan kode singkat 3 huruf (misal BLK, CHR, OLV, CRM) dan hex color valid (#111827, #374151, dst).',
    'Aturan target_hpp & target_msrp: angka Rupiah integer realistis pasar Indonesia (target_msrp minimal 2x target_hpp).',
    'Semua teks deskripsi dalam Bahasa Indonesia yang tajam, konkret, dan siap produksi.',
  ].join('\n');

  const userPrompt = [
    `Brand / Unit Bisnis: ${input.businessUnit || 'Brand Internal'}`,
    `Ide Produk: ${input.prompt}`,
  ].join('\n');

  const schema = {
    type: 'object',
    properties: {
      name: { type: 'string' },
      category: { type: 'string' },
      sub_category: { type: 'string' },
      gender_target: { type: 'string', enum: ['Unisex', 'Men', 'Women', 'Kids'] },
      season_collection: { type: 'string' },
      brief_intent: { type: 'string' },
      target_user: { type: 'string' },
      acceptance_criteria: { type: 'string' },
      recommended_sizes: { type: 'array', items: { type: 'string' } },
      colorways: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            name: { type: 'string' },
            code: { type: 'string' },
            hex: { type: 'string' },
          },
          required: ['name', 'code', 'hex'],
        },
      },
      target_hpp: { type: 'number' },
      target_msrp: { type: 'number' },
      copywriting: { type: 'string' },
      selling_points: { type: 'array', items: { type: 'string' } },
    },
    required: [
      'name',
      'category',
      'sub_category',
      'gender_target',
      'season_collection',
      'brief_intent',
      'target_user',
      'acceptance_criteria',
      'recommended_sizes',
      'colorways',
      'target_hpp',
      'target_msrp',
      'copywriting',
      'selling_points',
    ],
  };

  return runStructuredGemini<ArticleBriefDraftResult>(systemInstruction, userPrompt, schema);
}

export interface ContentResearchInput {
  query: string;
  businessUnit?: string;
  themeBlueprint?: string;
  platform?: 'tiktok' | 'instagram' | 'youtube' | 'all';
  goal?: 'viral_reach' | 'conversion' | 'education' | 'authority';
  existingReferenceUrl?: string;
}

export interface ContentResearchIdea {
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

export interface ContentResearchResult {
  query_focus: string;
  trend_summary: string;
  viral_patterns: string[];
  adaptation_notes: string;
  reference_ideas: ContentResearchIdea[];
  grounding_sources: Array<{ title: string; url: string }>;
  used_live_web_search: boolean;
}

/**
 * Live Content Research & Theme Adaptation Engine.
 * First attempts Gemini Live Google Search Grounding to fetch current Indonesian/global social trends
 * & clickable web citations; then synthesizes actionable, brand-adapted content ideas in strict JSON.
 */
export async function researchContentTopicsWithGemini(
  input: ContentResearchInput,
): Promise<ContentResearchResult> {
  let liveContext = '';
  let usedLiveWebSearch = false;
  const groundingSources: Array<{ title: string; url: string }> = [];

  try {
    const ai = getGeminiClient();
    const searchPrompt = [
      `Riset tren konten short-form video (TikTok, Instagram Reels, YouTube Shorts) Indonesia & global terbaru untuk topik: "${input.query}".`,
      input.themeBlueprint ? `Fokus jenis tema referensi: ${input.themeBlueprint}.` : '',
      input.businessUnit ? `Untuk adaptasi brand/unit bisnis: ${input.businessUnit}.` : '',
      'Berikan ringkasan pola hook viral terbaru, contoh video/format yang sedang ramai dibahas, dan angle yang paling tinggi retensinya dalam Bahasa Indonesia.',
    ]
      .filter(Boolean)
      .join(' ');

    const searchInteraction = await Promise.race([
      ai.interactions.create({
        model: DEFAULT_GEMINI_MODEL,
        input: searchPrompt,
        tools: [{ type: 'google_search' }],
        store: false,
      }),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 12_000)),
    ]);

    if (searchInteraction?.output_text?.trim()) {
      liveContext = searchInteraction.output_text.trim().slice(0, 2600);
      usedLiveWebSearch = true;
    }

    // Extract clickable web citations from interaction outputs if present
    const rawOutputs = (searchInteraction as unknown as { outputs?: Array<Record<string, unknown>> } | null)?.outputs ?? [];
    const seenUrls = new Set<string>();
    for (const out of rawOutputs) {
      const results = (out.result ?? out.results ?? []) as Array<Record<string, unknown>>;
      if (Array.isArray(results)) {
        for (const r of results) {
          const url = typeof r.url === 'string' ? r.url : typeof r.uri === 'string' ? r.uri : '';
          const title = typeof r.title === 'string' ? r.title : url;
          if (url && /^https?:\/\//i.test(url) && !seenUrls.has(url)) {
            seenUrls.add(url);
            groundingSources.push({ title: title.slice(0, 140), url });
          }
        }
      }
    }
  } catch {
    // Graceful fallback to Gemini knowledge if Google Search tool isn't enabled on this key/tier
  }

  const goalLabel: Record<NonNullable<ContentResearchInput['goal']>, string> = {
    viral_reach: 'Jangkauan Viral & FYP (Retensi & Share Tinggi)',
    conversion: 'Konversi Order / Traffic Katalog / Kunjungan Outlet',
    education: 'Edukasi & Save Tinggi (Value & Trust)',
    authority: 'Otoritas Brand & Behind The Scenes Pabrik/Owner',
  };

  const systemInstruction = [
    'Kamu adalah Head of Viral Content Research & Short-Form Strategist untuk ekosistem brand Indonesia (F&B seperti Bakso Ujo Bogor, Fashion/Apparel seperti GUDSKUY & GG Supply, serta akun tematik).',
    'Tugasmu: lakukan riset tren mendalam dan rekomendasikan 5 ide konten adaptasi yang SANGAT KONKRET, siap langsung dieksekusi tim produksi hari ini (tidak klise, tidak normatif).',
    'Setiap ide wajib memiliki: hook_3s (kalimat/visual 3 detik pertama yang mematikan scroll), story_outline (alur 35–50 detik yang jelas beat per beat), visual_direction (arahan shot/framing/transisi), twist_or_cta (penutup/twist/CTA natural sesuai tema), why_it_works (psikologi viralnya), estimated_score (70-98), dan suggested_search_keywords (2-3 kata kunci untuk cari footage/referensi tambahan di TikTok/YouTube/IG).',
    'Semua jawaban dalam Bahasa Indonesia yang tajam, operasional, dan sesuai karakter unit bisnis target.',
  ].join('\n');

  const userPrompt = [
    `Topik / Kata Kunci Riset: ${input.query}`,
    `Brand / Unit Bisnis Target: ${input.businessUnit || 'Multi-Unit (F&B / Apparel / Umum)'}`,
    input.themeBlueprint ? `Jenis Tema Referensi yang Dipilih: ${input.themeBlueprint}` : '',
    `Platform Fokus: ${input.platform && input.platform !== 'all' ? input.platform.toUpperCase() : 'TikTok, Instagram Reels & YouTube Shorts'}`,
    `Tujuan Utama: ${goalLabel[input.goal ?? 'viral_reach']}`,
    input.existingReferenceUrl ? `Link Referensi Tambahan User: ${input.existingReferenceUrl}` : '',
    liveContext ? `\n--- DATA RISET WEB LIVE ---\n${liveContext}\n--- AKHIR DATA LIVE ---` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const schema = {
    type: 'object',
    properties: {
      query_focus: { type: 'string' },
      trend_summary: { type: 'string' },
      viral_patterns: { type: 'array', items: { type: 'string' } },
      adaptation_notes: { type: 'string' },
      reference_ideas: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            theme_type: { type: 'string' },
            platform: { type: 'string', enum: ['tiktok', 'instagram', 'youtube'] },
            hook_3s: { type: 'string' },
            story_outline: { type: 'string' },
            visual_direction: { type: 'string' },
            twist_or_cta: { type: 'string' },
            why_it_works: { type: 'string' },
            estimated_score: { type: 'integer' },
            suggested_search_keywords: { type: 'array', items: { type: 'string' } },
          },
          required: [
            'title',
            'theme_type',
            'platform',
            'hook_3s',
            'story_outline',
            'visual_direction',
            'twist_or_cta',
            'why_it_works',
            'estimated_score',
            'suggested_search_keywords',
          ],
        },
      },
    },
    required: ['query_focus', 'trend_summary', 'viral_patterns', 'adaptation_notes', 'reference_ideas'],
  };

  const structured = await runStructuredGemini<
    Omit<ContentResearchResult, 'grounding_sources' | 'used_live_web_search'>
  >(systemInstruction, userPrompt, schema);

  return {
    ...structured,
    grounding_sources: groundingSources.slice(0, 8),
    used_live_web_search: usedLiveWebSearch,
  };
}
