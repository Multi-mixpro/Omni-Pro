/**
 * Creative Hub — Pustaka Jenis Tema Referensi & Mesin Riset Konten Live (AI Gemini + Web Grounding).
 * User dapat mempelajari blueprint tema konten viral, melakukan riset topik langsung dari sistem,
 * melihat sumber web aktual, lalu 1-klik simpan hasil adaptasi AI ke Bank Ide atau langsung jadi Tugas.
 */

import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  ArrowRight,
  BookmarkPlus,
  Check,
  Compass,
  ExternalLink,
  Flame,
  Globe,
  Lightbulb,
  Loader2,
  Search,
  Sparkles,
  Target,
} from 'lucide-react';
import { useWorkspaceUnits } from '../data/businessWorkspace';
import {
  researchContentWithAi,
  type AiContentResearchIdea,
  type AiContentResearchResult,
} from './aiRepository';
import { button, errorText, field, primary } from './CreativeForms';
import { platforms, saveIdea, type Idea } from './repository';

export interface ThemeBlueprint {
  id: string;
  name: string;
  category: 'fnb' | 'apparel' | 'story' | 'conversion';
  categoryLabel: string;
  bestFor: string;
  idealPlatform: 'tiktok' | 'instagram' | 'youtube';
  hookFormula: string;
  bodyPattern: string;
  endingFormula: string;
  defaultQuery: string;
  goal: 'viral_reach' | 'conversion' | 'education' | 'authority';
}

export const CONTENT_THEME_BLUEPRINTS: ThemeBlueprint[] = [
  {
    id: 'stealth-prank-hook',
    name: 'Stealth Prank Hook (Zero-Telegraph Twist)',
    category: 'fnb',
    categoryLabel: 'F&B / Viral Hook',
    bestFor: 'Bakso Ujo · Akun Ternak F&B / Movie Hook',
    idealPlatform: 'tiktok',
    hookFormula: 'Buka dengan fakta ekstrem / alur film tegang 100% serius tanpa aba-aba jualan (0–3s).',
    bodyPattern: 'Bangun rasa penasaran 25–30s; potong 0-frame tepat di tengah kalimat pada 1 kata jangkar.',
    endingFormula: 'Masuk produk/outlet singkat 8–12s (1 keunggulan spesifik + lokasi), tutup cepat sebelum penonton skip.',
    defaultQuery: 'alur cerita film thriller pendek twist viral kuliner bakso bogor',
    goal: 'viral_reach',
  },
  {
    id: 'pov-bts-factory',
    name: 'POV Behind The Scenes Pabrik, Pola & Bordir',
    category: 'apparel',
    categoryLabel: 'Apparel & Konveksi',
    bestFor: 'GUDSKUY · GG Supply',
    idealPlatform: 'tiktok',
    hookFormula: '"Lihat kenapa jaket lokal ini jahitannya lebih rapi dari brand mall…" + shot mesin bordir/potong 0–2s.',
    bodyPattern: 'Tunjukkan 3 detail teknis: kerapatan kain, bordir 3D/patch rubber kanan-kiri, bisban dalam & QC benang.',
    endingFormula: 'Reveal hasil jadi dipakai model + CTA simpan/komen warna favorit.',
    defaultQuery: 'behind the scenes produksi jaket streetwear bordir 3d patch rubber konveksi lokal',
    goal: 'authority',
  },
  {
    id: 'macro-material-asmr',
    name: 'Macro Material, Tekstur & ASMR Detail',
    category: 'apparel',
    categoryLabel: 'Apparel & F&B',
    bestFor: 'GUDSKUY · Bakso Ujo · GG Supply',
    idealPlatform: 'instagram',
    hookFormula: 'Close-up ekstrem 1 detik: tetesan air meluncur di kain water-repellent / bunyi zipper / kuah mendidih.',
    bodyPattern: 'Cutting cepat 1.5s per shot tanpa banyak bicara: zoom jahitan, tekstur crinkle, tulang rangu kriuk.',
    endingFormula: 'Teks layar minimalis nama artikel/menu + harga/lokasi.',
    defaultQuery: 'video macro asmr bahan kain water repellent jaket crinkle atau kuliner viral',
    goal: 'viral_reach',
  },
  {
    id: 'stress-test-comparison',
    name: 'Wear-Test, Stress-Test & Perbandingan',
    category: 'conversion',
    categoryLabel: 'Konversi & Trust',
    bestFor: 'GUDSKUY · GG Supply',
    idealPlatform: 'tiktok',
    hookFormula: '"Tes disiram air / tes squat ekstrem — kuat atau sobek?" langsung visual aksi di detik ke-1.',
    bodyPattern: 'Bandingkan bahan standar vs material pilihan artikel (anti-kusut, stretch, tahan gerimis, rib anti-melar).',
    endingFormula: 'Tunjukkan bukti hasil setelah tes + link/CTA drop terbatas.',
    defaultQuery: 'tes siram air jaket coach water repellent dan tes stretch celana outdoor viral',
    goal: 'conversion',
  },
  {
    id: 'movie-story-recap',
    name: 'Movie / Story Recap Hook (35–55s)',
    category: 'story',
    categoryLabel: 'Story & Retensi',
    bestFor: 'Akun Ternak Story · Bakso Ujo',
    idealPlatform: 'youtube',
    hookFormula: '"Pria ini terjebak di ruangan tanpa pintu selama 48 jam, tapi dia menemukan 1 celah aneh…"',
    bodyPattern: 'Pacing ketat 1 kalimat = 1 shot ganti setiap 2–3 detik; jaga tensi meningkat hingga klimaks.',
    endingFormula: 'Ending reflektif / cliffhanger part 2 atau belok mulus ke CTA brand.',
    defaultQuery: 'ringkasan alur film pendek suspense sci-fi retensi tinggi youtube shorts tiktok',
    goal: 'viral_reach',
  },
  {
    id: 'founder-ceo-comedy',
    name: 'Sketsa Founder / CEO Comedy & Social Proof',
    category: 'fnb',
    categoryLabel: 'F&B & Brand',
    bestFor: 'Bakso Ujo · GG Supply',
    idealPlatform: 'instagram',
    hookFormula: 'Dialog spontan bos vs tim / pelanggan kaget dengan porsi atau kualitas di luar ekspektasi.',
    bodyPattern: 'Situasi relatable sehari-hari + punchline cepat sambil memperlihatkan produk asli di tangan.',
    endingFormula: 'Komentar jujur penutup + ajakan mampir/order.',
    defaultQuery: 'konten sketsa komedi owner resto dan brand lokal viral tiktok reels indonesia',
    goal: 'viral_reach',
  },
  {
    id: 'pas-problem-solution',
    name: 'Problem → Agitate → Solution (PAS)',
    category: 'conversion',
    categoryLabel: 'Konversi & Sales',
    bestFor: 'GUDSKUY · GG Supply · Bakso Ujo',
    idealPlatform: 'tiktok',
    hookFormula: '"Kesel banget beli celana cargo tapi gerah & kaku pas jongkok?"',
    bodyPattern: 'Visualkan masalah nyata 5s → perkenalkan solusi fitur produk (stopper 2-in-1, nylon crinkle adem, porsi puas).',
    endingFormula: 'Bukti pemakaian nyata + CTA jelas.',
    defaultQuery: 'hook problem solution fashion pria streetwear lokal dan kuliner bogor',
    goal: 'conversion',
  },
  {
    id: 'styling-1-item-3-look',
    name: 'Styling Hack / 1 Produk 3 Gaya',
    category: 'apparel',
    categoryLabel: 'Apparel & Fashion',
    bestFor: 'GUDSKUY',
    idealPlatform: 'instagram',
    hookFormula: '"1 jaket bomber ini bisa dipakai ngantor, nongkrong, sampai riding malam!"',
    bodyPattern: 'Transisi cepat 3 outfit berbeda dengan teks padu-padan warna (Ice Grey / Charcoal / Olive).',
    endingFormula: 'Tanya audiens di komentar: "Tim Look 1, 2, atau 3?" (dongkrak komen!).',
    defaultQuery: 'styling outfit pria jaket bomber varsity coach jacket cargo pants reels tiktok',
    goal: 'viral_reach',
  },
  {
    id: 'social-proof-reaction',
    name: 'Social Proof, Antrean & Honest Reaction',
    category: 'fnb',
    categoryLabel: 'F&B & Retail',
    bestFor: 'Bakso Ujo · GUDSKUY',
    idealPlatform: 'tiktok',
    hookFormula: '"5 menit dari Stasiun Bogor, kok tempat ini ramai terus padahal masuk gang?"',
    bodyPattern: 'Shot suasana outlet ramai, ekspresi gigitan pertama bakso urat/keju, atau unboxing paket pelanggan.',
    endingFormula: 'Alamat lengkap + jam buka + promo/menu wajib pesan.',
    defaultQuery: 'review kuliner hidden gem bogor dekat stasiun dan unboxing streetwear lokal',
    goal: 'conversion',
  },
  {
    id: 'edu-myth-busting',
    name: 'Edukasi Material / Kuliner & Myth-Busting',
    category: 'story',
    categoryLabel: 'Edukasi (Save Tinggi)',
    bestFor: 'GG Supply · GUDSKUY · Bakso Ujo',
    idealPlatform: 'instagram',
    hookFormula: '"Jangan salah pilih! Ini bedanya bordir 3D, patch rubber, dan sablon plastisol setelah 20x cuci."',
    bodyPattern: 'Bandingkan 3 sampel fisik di depan kamera dengan poin singkat padat yang bikin penonton klik Save.',
    endingFormula: 'CTA "Save video ini biar gak ketipu pas bikin/beli jaket!"',
    defaultQuery: 'edukasi jenis bahan kain jaket gsm bordir patch rubber sablon konveksi',
    goal: 'education',
  },
];

export function ContentResearchHub({
  unit,
  userId,
  canEdit,
  onConvertToTask,
}: {
  unit: string;
  userId: string;
  canEdit: boolean;
  onConvertToTask?: (idea: Idea) => void;
}) {
  const client = useQueryClient();
  const units = useWorkspaceUnits();

  const [blueprintFilter, setBlueprintFilter] = useState<'all' | ThemeBlueprint['category']>('all');
  const [selectedBlueprint, setSelectedBlueprint] = useState<ThemeBlueprint | null>(null);

  const [queryText, setQueryText] = useState('');
  const [targetUnitId, setTargetUnitId] = useState(() => (unit !== 'all' && unit !== 'unassigned' ? unit : ''));
  const [platform, setPlatform] = useState<'all' | 'tiktok' | 'instagram' | 'youtube'>('all');
  const [goal, setGoal] = useState<'viral_reach' | 'conversion' | 'education' | 'authority'>('viral_reach');
  const [referenceUrl, setReferenceUrl] = useState('');

  const [result, setResult] = useState<AiContentResearchResult | null>(null);
  const [savedKeys, setSavedKeys] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState('');

  const activeUnitId = targetUnitId || (unit !== 'all' && unit !== 'unassigned' ? unit : '');
  const activeUnitName =
    units.data?.find((u) => u.id === activeUnitId)?.name ??
    (unit !== 'all' && unit !== 'unassigned' ? units.data?.find((u) => u.id === unit)?.name : undefined) ??
    'Multi-Unit (Bakso Ujo / GUDSKUY / GG Supply)';

  const researchMut = useMutation({
    mutationFn: (override?: {
      query: string;
      themeBlueprint?: string;
      platform?: 'all' | 'tiktok' | 'instagram' | 'youtube';
      goal?: 'viral_reach' | 'conversion' | 'education' | 'authority';
    }) =>
      researchContentWithAi({
        query: (override?.query ?? queryText).trim(),
        business_unit: activeUnitName,
        business_unit_id: activeUnitId || null,
        theme_blueprint: override?.themeBlueprint ?? selectedBlueprint?.name,
        platform: override?.platform ?? platform,
        goal: override?.goal ?? goal,
        reference_url: referenceUrl.trim() || undefined,
      }),
    onSuccess: (res) => {
      setResult(res.result);
      setNotice('');
    },
  });

  const saveIdeaMut = useMutation({
    mutationFn: async (item: AiContentResearchIdea) => {
      const briefParts = [
        `[Hook 0–3s]\n${item.hook_3s}`,
        `[Alur Cerita]\n${item.story_outline}`,
        `[Arahan Visual]\n${item.visual_direction}`,
        `[Ending / Twist / CTA]\n${item.twist_or_cta}`,
        `[Kenapa Potensial Viral (Skor ${item.estimated_score})]\n${item.why_it_works}`,
        item.suggested_search_keywords?.length
          ? `[Kata Kunci Footage]\n${item.suggested_search_keywords.join(', ')}`
          : '',
      ]
        .filter(Boolean)
        .join('\n\n')
        .slice(0, 1980);

      const refs = result?.grounding_sources
        ?.map((s) => s.url)
        .filter((u) => /^https?:\/\//i.test(u))
        .slice(0, 3) ?? [];

      const id = await saveIdea({
        title: item.title.slice(0, 160),
        brief: briefParts,
        platform: item.platform,
        additional_platforms: [],
        content_theme: item.theme_type || selectedBlueprint?.name || '',
        reference_urls: refs,
        prioritized: item.estimated_score >= 88,
        queue_state: 'ready',
        business_unit_id: activeUnitId || null,
      });
      return { id, item, briefParts, refs };
    },
    onSuccess: ({ id, item }) => {
      setSavedKeys((prev) => ({ ...prev, [item.title]: id }));
      setNotice(`"${item.title}" berhasil disimpan ke Bank Ide (Antrean Siap Dikerjakan).`);
      void client.invalidateQueries({ queryKey: ['creative', userId, 'ideas'] });
    },
  });

  const handleAdaptBlueprint = (bp: ThemeBlueprint) => {
    setSelectedBlueprint(bp);
    const customQuery = queryText.trim() || `${bp.defaultQuery} untuk ${activeUnitName}`;
    setQueryText(customQuery);
    setPlatform(bp.idealPlatform);
    setGoal(bp.goal);
    researchMut.mutate({
      query: customQuery,
      themeBlueprint: `${bp.name} — Hook: ${bp.hookFormula} | Alur: ${bp.bodyPattern} | Ending: ${bp.endingFormula}`,
      platform: bp.idealPlatform,
      goal: bp.goal,
    });
  };

  const visibleBlueprints =
    blueprintFilter === 'all'
      ? CONTENT_THEME_BLUEPRINTS
      : CONTENT_THEME_BLUEPRINTS.filter((b) => b.category === blueprintFilter);

  return (
    <div className="space-y-4">
      {/* LIVE CONTENT RESEARCH STUDIO */}
      <section className="rounded-2xl border border-indigo-200/80 bg-gradient-to-br from-indigo-50/70 via-white to-white p-4 space-y-3 dark:border-indigo-500/30 dark:from-indigo-950/30 dark:via-[#111827] dark:to-[#111827]">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <Compass className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                Riset Konten Live &amp; Adaptasi Tema (AI Gemini + Web)
              </h2>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
              Riset tren viral langsung dari dalam sistem, bedah pola hook, dapatkan rekomendasi adaptasi siap produksi untuk unit bisnis Anda, lalu simpan 1-klik ke Bank Ide.
            </p>
          </div>
          {selectedBlueprint && (
            <button
              type="button"
              onClick={() => setSelectedBlueprint(null)}
              className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[11px] font-bold text-indigo-800 hover:bg-indigo-100 dark:border-indigo-500/30 dark:bg-indigo-500/20 dark:text-indigo-200"
            >
              <span>Tema: {selectedBlueprint.name}</span>
              <span>×</span>
            </button>
          )}
        </div>

        <form
          className="space-y-2.5"
          onSubmit={(e) => {
            e.preventDefault();
            if (!queryText.trim()) return;
            researchMut.mutate(undefined);
          }}
        >
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                required
                value={queryText}
                onChange={(e) => setQueryText(e.target.value)}
                placeholder="Ketik topik / produk / niche riset (mis. jaket coach water repellent, bakso viral bogor, alur film plot twist)…"
                className={`${field} !pl-9 !text-xs sm:!text-sm`}
              />
            </div>
            <button
              type="submit"
              disabled={researchMut.isPending || !queryText.trim()}
              className={`${primary} shrink-0 !px-4 !text-xs sm:!text-sm`}
            >
              {researchMut.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              <span>{researchMut.isPending ? 'Meriset Tren Live…' : 'Riset Konten Sekarang'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            <select
              aria-label="Unit bisnis target riset"
              value={activeUnitId}
              onChange={(e) => setTargetUnitId(e.target.value)}
              className={`${field} !h-8 !py-1 !text-xs`}
            >
              <option value="">Unit Bisnis: Semua / Umum</option>
              {units.data?.filter((u) => u.is_active).map((u) => (
                <option key={u.id} value={u.id}>
                  Unit: {u.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Platform target riset"
              value={platform}
              onChange={(e) => setPlatform(e.target.value as typeof platform)}
              className={`${field} !h-8 !py-1 !text-xs`}
            >
              <option value="all">Platform: TikTok + IG + YouTube</option>
              <option value="tiktok">Fokus: TikTok</option>
              <option value="instagram">Fokus: Instagram Reels</option>
              <option value="youtube">Fokus: YouTube Shorts</option>
            </select>

            <select
              aria-label="Tujuan konten"
              value={goal}
              onChange={(e) => setGoal(e.target.value as typeof goal)}
              className={`${field} !h-8 !py-1 !text-xs`}
            >
              <option value="viral_reach">Tujuan: Viral Reach &amp; FYP</option>
              <option value="conversion">Tujuan: Konversi / Order / Kunjungan</option>
              <option value="education">Tujuan: Edukasi &amp; Save Tinggi</option>
              <option value="authority">Tujuan: Otoritas Brand / BTS Pabrik</option>
            </select>

            <input
              type="url"
              value={referenceUrl}
              onChange={(e) => setReferenceUrl(e.target.value)}
              placeholder="Opsional: tempel link video referensi…"
              className={`${field} !h-8 !py-1 !text-xs`}
            />
          </div>
        </form>

        {researchMut.isError && (
          <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-200">
            {errorText(researchMut.error)}
          </p>
        )}
        {notice && (
          <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-200">
            {notice}
          </p>
        )}

        {/* RESEARCH RESULTS */}
        {result && (
          <div className="space-y-3 border-t border-indigo-200/60 pt-3 dark:border-slate-800">
            <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2 dark:border-slate-800 dark:bg-slate-900/70">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Hasil Riset: {result.query_focus}
                </h3>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                    result.used_live_web_search
                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200'
                      : 'bg-indigo-100 text-indigo-800 dark:bg-indigo-500/20 dark:text-indigo-200'
                  }`}
                >
                  <Globe className="h-3 w-3" />
                  {result.used_live_web_search ? 'Live Web Search + Gemini AI' : 'Gemini AI Strategist'}
                </span>
              </div>
              <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">{result.trend_summary}</p>
              {result.viral_patterns.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {result.viral_patterns.map((p, i) => (
                    <span
                      key={i}
                      className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-200"
                    >
                      <Flame className="h-3 w-3 shrink-0" />
                      {p}
                    </span>
                  ))}
                </div>
              )}
              {result.adaptation_notes && (
                <p className="rounded-lg bg-indigo-50/70 px-2.5 py-1.5 text-[11px] font-medium text-indigo-900 dark:bg-indigo-500/10 dark:text-indigo-200">
                  <strong>Catatan Adaptasi ({activeUnitName}):</strong> {result.adaptation_notes}
                </p>
              )}
              {result.grounding_sources.length > 0 && (
                <div className="pt-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Sumber Referensi Web Live:
                  </span>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {result.grounding_sources.map((src) => (
                      <a
                        key={src.url}
                        href={src.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-medium text-indigo-700 hover:bg-indigo-50 dark:border-slate-700 dark:bg-slate-800 dark:text-indigo-300"
                      >
                        <span className="max-w-[200px] truncate">{src.title}</span>
                        <ExternalLink className="h-3 w-3 shrink-0" />
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* 5 ADAPTED CONTENT IDEAS */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              {result.reference_ideas.map((idea, idx) => {
                const isSaved = Boolean(savedKeys[idea.title]);
                return (
                  <article
                    key={`${idea.title}-${idx}`}
                    className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2.5 shadow-2xs dark:border-slate-800 dark:bg-[#111827]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded bg-indigo-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-indigo-800 dark:bg-indigo-500/20 dark:text-indigo-200">
                            Skor {idea.estimated_score}
                          </span>
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                            {platforms[idea.platform] ?? idea.platform}
                          </span>
                          <span className="rounded bg-teal-50 px-1.5 py-0.5 text-[10px] font-semibold text-teal-800 dark:bg-teal-500/15 dark:text-teal-200">
                            {idea.theme_type}
                          </span>
                        </div>
                        <h4 className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
                          {idea.title}
                        </h4>
                      </div>
                    </div>

                    <div className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
                      <div className="rounded-lg bg-amber-50/70 p-2 border border-amber-200/70 dark:border-amber-500/20 dark:bg-amber-500/10">
                        <strong className="block text-[10px] uppercase tracking-wider text-amber-800 dark:text-amber-300">
                          Hook 0–3 Detik
                        </strong>
                        <p className="mt-0.5 font-medium text-slate-900 dark:text-slate-100">{idea.hook_3s}</p>
                      </div>
                      <p>
                        <strong className="text-slate-900 dark:text-slate-100">Alur:</strong> {idea.story_outline}
                      </p>
                      <p>
                        <strong className="text-slate-900 dark:text-slate-100">Visual:</strong> {idea.visual_direction}
                      </p>
                      <p>
                        <strong className="text-slate-900 dark:text-slate-100">Ending / Twist / CTA:</strong>{' '}
                        {idea.twist_or_cta}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        <strong>Psikologi Viral:</strong> {idea.why_it_works}
                      </p>
                    </div>

                    {idea.suggested_search_keywords?.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1 pt-0.5">
                        <span className="text-[10px] font-semibold text-slate-400">Cari footage:</span>
                        {idea.suggested_search_keywords.slice(0, 3).map((kw) => (
                          <a
                            key={kw}
                            href={`https://www.tiktok.com/search?q=${encodeURIComponent(kw)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-0.5 rounded-full border border-slate-200 px-2 py-0.5 text-[10px] font-medium text-slate-600 hover:border-indigo-300 hover:text-indigo-700 dark:border-slate-700 dark:text-slate-300"
                          >
                            <span>{kw}</span>
                            <ExternalLink className="h-2.5 w-2.5" />
                          </a>
                        ))}
                      </div>
                    )}

                    {canEdit && (
                      <div className="flex flex-wrap items-center justify-end gap-1.5 border-t border-slate-100 pt-2 dark:border-slate-800">
                        <button
                          type="button"
                          disabled={saveIdeaMut.isPending || isSaved}
                          onClick={() => saveIdeaMut.mutate(idea)}
                          className={`${isSaved ? button : primary} !h-7 !px-2.5 !text-[11px]`}
                        >
                          {isSaved ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <BookmarkPlus className="h-3.5 w-3.5" />}
                          <span>{isSaved ? 'Tersimpan di Bank Ide' : 'Simpan ke Bank Ide'}</span>
                        </button>
                        {onConvertToTask && (
                          <button
                            type="button"
                            onClick={async () => {
                              let savedId = savedKeys[idea.title];
                              if (!savedId) {
                                const res = await saveIdeaMut.mutateAsync(idea);
                                savedId = res.id;
                              }
                              onConvertToTask({
                                id: savedId,
                                updated_at: new Date().toISOString(),
                                title: idea.title,
                                brief: `Hook 3s: ${idea.hook_3s}\n\nAlur: ${idea.story_outline}\n\nVisual: ${idea.visual_direction}\n\nEnding/CTA: ${idea.twist_or_cta}`,
                                platform: idea.platform,
                                content_theme: idea.theme_type,
                                reference_urls: result.grounding_sources.map((s) => s.url).slice(0, 3),
                                prioritized: idea.estimated_score >= 88,
                                queue_state: 'ready',
                                business_unit_id: activeUnitId || null,
                              });
                            }}
                            className={`${button} !h-7 !px-2.5 !text-[11px]`}
                          >
                            <span>Buat Tugas</span>
                            <ArrowRight className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* PUSTAKA JENIS TEMA REFERENSI (BLUEPRINT LIBRARY) */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 dark:border-slate-800 dark:bg-[#111827]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <Lightbulb className="h-4 w-4 text-amber-500" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Pustaka Jenis Tema Referensi ({CONTENT_THEME_BLUEPRINTS.length} Blueprint Siap Adaptasi)
              </h3>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Pilih jenis tema konten yang cocok, lalu klik <strong>Adaptasi dengan AI</strong> untuk meriset &amp; menghasilkan 5 konsep siap eksekusi untuk brand Anda.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1">
            {(
              [
                ['all', 'Semua'],
                ['fnb', 'F&B / Viral'],
                ['apparel', 'Apparel'],
                ['story', 'Story & Edukasi'],
                ['conversion', 'Konversi'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setBlueprintFilter(k)}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                  blueprintFilter === k
                    ? 'bg-slate-900 text-white dark:bg-indigo-600'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {visibleBlueprints.map((bp) => {
            const isSelected = selectedBlueprint?.id === bp.id;
            return (
              <div
                key={bp.id}
                className={`flex flex-col justify-between rounded-xl border p-3.5 space-y-2.5 transition-all ${
                  isSelected
                    ? 'border-indigo-500 bg-indigo-50/40 ring-1 ring-indigo-500/30 dark:bg-indigo-950/30'
                    : 'border-slate-200 bg-slate-50/40 hover:border-indigo-300 dark:border-slate-800 dark:bg-slate-900/40'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-200">
                      {bp.categoryLabel}
                    </span>
                    <span className="font-mono text-[10px] font-semibold text-slate-500 uppercase">
                      {bp.idealPlatform}
                    </span>
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-slate-900 dark:text-white">{bp.name}</h4>
                    <p className="text-[11px] font-medium text-teal-700 dark:text-teal-300 mt-0.5 flex items-center gap-1">
                      <Target className="h-3 w-3 shrink-0" /> {bp.bestFor}
                    </p>
                  </div>
                  <div className="space-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                    <p>
                      <strong className="text-slate-800 dark:text-slate-100">Hook 0–3s:</strong> {bp.hookFormula}
                    </p>
                    <p>
                      <strong className="text-slate-800 dark:text-slate-100">Alur:</strong> {bp.bodyPattern}
                    </p>
                    <p>
                      <strong className="text-slate-800 dark:text-slate-100">Ending:</strong> {bp.endingFormula}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={researchMut.isPending}
                  onClick={() => handleAdaptBlueprint(bp)}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Adaptasi Tema Ini dengan AI →</span>
                </button>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
