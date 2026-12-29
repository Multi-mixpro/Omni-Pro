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
      | 'Sablon Plastisol'
      | 'Sablon Rubber / Waterbased'
      | 'Sablon High-Density / Puff'
      | 'Sablon DTF / Heat Transfer'
      | 'Woven / Rubber / Leather Patch'
      | 'Lainnya';
    placement: string;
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
  }>;
  recommended_cost_components: Array<{
    name: string;
    category: 'CMT & Service' | 'Packaging & Logistics' | 'Overhead';
    amount: number;
  }>;
  recommended_target_hpp: number;
  recommended_target_msrp: number;
}

export async function draftProductSpecWithGemini(
  input: ProductSpecDraftInput,
): Promise<ProductSpecDraftResult> {
  const isNonGarment = /bag|tas|hat|cap|topi|accessor|aksesor|sepatu|sandal|food|kuliner/i.test(
    `${input.category} ${input.subCategory ?? ''}`,
  );
  const systemInstruction = [
    'Kamu adalah Senior Technical Garment Designer, Pattern Master, Embroidery Technologist & Creative Launch Strategist untuk pabrik konveksi / brand apparel Indonesia (GG Supply, GUDSKUY, dll).',
    isNonGarment
      ? 'Produk ini BUKAN baju standar (tas/topi/aksesori/produk khusus). Sesuaikan detail panel pola, konstruksi jahitan, bordir/patch/emboss, dan brief 6 sisi secara akurat untuk kategori produk tersebut.'
      : 'Susun spesifikasi TECH PACK PABRIK yang siap produksi: konstruksi jahitan (obras 4 benang, overdeck 2 jarum, rantai pundak, bartack, seam allowance cm, toleransi susut), daftar lengkap panel/potongan pola pakaian (pattern_pieces: 5–8 komponen pola utama dengan jumlah potong per pcs & arah serat), detail pola bordir/sablon/label (embroidery_specs: 2–3 titik penempatan akurat dalam cm, ukuran L×T cm, estimasi stitch count / screen mesh, benang/tinta, backing stabilizer, dan estimasi ongkos Rupiah/pcs), serta brief teknis 6 sisi lengkap (front, back, left_side, right_side, inside, detail_packaging).',
    'Berikan estimasi konsumsi material per pcs yang realistis (contoh: T-Shirt ~1.15-1.45m, Hoodie ~1.7-2.1m, Jaket ~1.8-2.3m, Celana ~1.3-1.6m, Tas/Topi ~0.4-0.9m) dan efisiensi marker 78-88%.',
    'WAJIB lengkapi juga: (1) recommended_colorways (3-4 warna komersial Indonesia dengan kode 3-7 huruf, hex valid, optional secondary_hex jika 2-tone, dan combo_parts_note), (2) recommended_cost_components (estimasi realistis ongkos pabrik Indonesia: CMT Potong/Jahit, Hangtag & Frosted Polybag, Finishing/QC dalam Rupiah per pcs), serta (3) recommended_target_hpp dan recommended_target_msrp (harga jual retail >= 2.2x HPP, dibulatkan ke Rp X9.000).',
    'Buat 3-4 content_angles yang berbeda (1. BTS Bahan, Pola & Bordir, 2. Detail Model & Fitting 360°, 3. Hook Launch & CTA Order) dalam Bahasa Indonesia.',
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
                'Sablon Plastisol',
                'Sablon Rubber / Waterbased',
                'Sablon High-Density / Puff',
                'Sablon DTF / Heat Transfer',
                'Woven / Rubber / Leather Patch',
                'Lainnya',
              ],
            },
            placement: { type: 'string' },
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
          },
          required: ['code', 'name', 'hex', 'combo_parts_note'],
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
