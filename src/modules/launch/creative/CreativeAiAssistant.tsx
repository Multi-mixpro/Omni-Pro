import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { BookmarkPlus, Clapperboard, Copy, ExternalLink, RefreshCw, Send, Sparkles, Tag, X } from 'lucide-react';
import { useWorkspaceUnits } from '../data/businessWorkspace';
import { ContentThemeManager } from './ContentThemeManager';
import { DEFAULT_CONTENT_THEMES, useContentThemes } from './contentThemeRepository';
import { button, errorText, field, Label, primary } from './CreativeForms';
import { saveCopyTemplate } from './repository';
import {
  analyzePerformanceWithAi,
  enqueueRenderJobWithApi,
  generateScriptWithAi,
  listAiReportsWithApi,
  listRenderJobsWithApi,
  pushReportToTelegram,
  scoreIdeaWithAi,
  updateRenderJobStatusWithApi,
  type AiIdeaScoreResult,
  type AiPerformanceResult,
  type AiResolvedMeta,
  type AiVideoScriptResult,
  type RenderJobRow,
} from './aiRepository';

export type AiAssistantTab = 'score' | 'script' | 'performance' | 'history' | 'render';

const FEMALE_VOICES = new Set(['alice', 'bella', 'sarah']);
const timeFmt = new Intl.DateTimeFormat('id-ID', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Jakarta',
});

const renderBadgeClass: Record<RenderJobRow['status'], string> = {
  queued: 'bg-slate-100 text-slate-700 dark:bg-slate-700/60 dark:text-slate-200',
  rendering: 'bg-sky-100 text-sky-800 dark:bg-sky-500/20 dark:text-sky-200',
  uploading: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-500/20 dark:text-indigo-200',
  completed: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200',
  failed: 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-200',
  cancelled: 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400',
};

export function CreativeAiAssistant({
  unit,
  canEdit,
  initialTab = 'score',
  onIdeaSaved,
  onClose,
}: {
  unit: string;
  canEdit: boolean;
  initialTab?: AiAssistantTab;
  onIdeaSaved?: () => void;
  onClose: () => void;
}) {
  const client = useQueryClient();
  const units = useWorkspaceUnits();
  const [tab, setTab] = useState<AiAssistantTab>(initialTab);
  const [busy, setBusy] = useState(false);
  const [actionBusy, setActionBusy] = useState('');
  const [err, setErr] = useState('');
  const [okNotice, setOkNotice] = useState('');
  const [copied, setCopied] = useState(false);

  // Target Unit Bisnis & Tema Konten dinamis per video (bisa diedit/tambah/hapus user)
  const activeUnitRow = units.data?.find((u) => u.id === unit);
  const [selectedUnitId, setSelectedUnitId] = useState<string>(
    unit && unit !== 'all' && unit !== 'unassigned' ? unit : '',
  );
  const resolvedUnitId =
    selectedUnitId || (unit && unit !== 'all' && unit !== 'unassigned' ? unit : null);
  const themesQuery = useContentThemes(resolvedUnitId ?? 'all');
  const availableThemes = themesQuery.data?.length ? themesQuery.data : DEFAULT_CONTENT_THEMES;
  const [contentTheme, setContentTheme] = useState<string>(DEFAULT_CONTENT_THEMES[0].name);
  const [customTheme, setCustomTheme] = useState<string>('');
  const [themeManagerOpen, setThemeManagerOpen] = useState(false);

  const resolvedUnitName =
    units.data?.find((u) => u.id === resolvedUnitId)?.name || activeUnitRow?.name || '';
  const matchedThemeObj = availableThemes.find((t) => t.name === contentTheme);
  const finalTheme = customTheme.trim() || contentTheme;

  // Tab 1: Score Idea
  const [ideaUrl, setIdeaUrl] = useState('');
  const [ideaTitle, setIdeaTitle] = useState('');
  const [ideaNotes, setIdeaNotes] = useState('');
  const [saveToBank, setSaveToBank] = useState(true);
  const [scoreRes, setScoreRes] = useState<AiIdeaScoreResult | null>(null);
  const [resolvedMeta, setResolvedMeta] = useState<AiResolvedMeta | null>(null);

  // Tab 2: Script Generator
  const [topic, setTopic] = useState('');
  const [scriptUrl, setScriptUrl] = useState('');
  const [mode, setMode] = useState<'bakso_ujo_stealth' | 'alur_film' | 'edukasi_3d' | 'motivasi_story'>('bakso_ujo_stealth');
  const [twistAngle, setTwistAngle] = useState('');
  const [voiceGender, setVoiceGender] = useState<'male' | 'female'>('male');
  const [scriptRes, setScriptRes] = useState<AiVideoScriptResult | null>(null);

  // Tab 3: Performance Analyst
  const [perfRes, setPerfRes] = useState<AiPerformanceResult | null>(null);

  // Tab 4: History filter
  const [reportFilter, setReportFilter] = useState('');

  const unitParam = resolvedUnitId;

  const reportsQuery = useQuery({
    queryKey: ['creative', 'ai-reports', unitParam, reportFilter],
    queryFn: ({ signal }) =>
      listAiReportsWithApi({ business_unit_id: unitParam, kind: reportFilter || null, limit: 25 }, signal),
    enabled: tab === 'history',
    staleTime: 15_000,
  });

  const renderJobsQuery = useQuery({
    queryKey: ['creative', 'render-jobs', unitParam],
    queryFn: ({ signal }) => listRenderJobsWithApi({ business_unit_id: unitParam, limit: 30 }, signal),
    enabled: tab === 'render',
    staleTime: 10_000,
  });

  const switchTab = (next: AiAssistantTab) => {
    setTab(next);
    setErr('');
    setOkNotice('');
  };

  const handleScore = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true); setErr(''); setOkNotice('');
    try {
      const res = await scoreIdeaWithAi({
        title: ideaTitle.trim(),
        url: ideaUrl.trim() || undefined,
        notes: ideaNotes.trim() || undefined,
        target_brand: resolvedUnitName || undefined,
        channel_niche: finalTheme || undefined,
        save_to_bank: canEdit && saveToBank,
        business_unit_id: unitParam,
      });
      setScoreRes(res.result);
      setResolvedMeta(res.resolved_meta ?? null);
      if (res.saved_idea) {
        setOkNotice(
          res.saved_idea.duplicated
            ? `URL sudah ada di Bank Ide: ${res.saved_idea.title}`
            : `Tersimpan otomatis ke Bank Ide: ${res.saved_idea.title}`,
        );
        onIdeaSaved?.();
      }
      void client.invalidateQueries({ queryKey: ['creative', 'ai-reports'] });
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const jumpToScriptFromTwist = (opt: { angle: string; pivot_line: string; recommended_voice: string }) => {
    const baseTitle = resolvedMeta?.title || ideaTitle.trim() || ideaUrl.trim();
    const cluster = scoreRes?.recommended_cluster;
    const nextMode =
      cluster && cluster !== 'reject' ? cluster : 'bakso_ujo_stealth';
    setTopic(`${baseTitle}${opt.pivot_line ? ` — Pivot: ${opt.pivot_line}` : ''}`);
    setScriptUrl(ideaUrl.trim());
    setMode(nextMode);
    setTwistAngle(opt.angle);
    setVoiceGender(FEMALE_VOICES.has(opt.recommended_voice.toLowerCase()) ? 'female' : 'male');
    switchTab('script');
  };

  const handleScript = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true); setErr(''); setOkNotice('');
    try {
      const res = await generateScriptWithAi({
        topic: topic.trim(),
        source_url: scriptUrl.trim() || undefined,
        mode,
        target_brand: resolvedUnitName || undefined,
        content_theme: finalTheme || undefined,
        twist_angle: twistAngle.trim() || undefined,
        voice_gender: voiceGender,
        business_unit_id: unitParam,
      });
      setScriptRes(res.result);
      void client.invalidateQueries({ queryKey: ['creative', 'ai-reports'] });
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const formatScriptBody = (s: AiVideoScriptResult) => [
    `Judul: ${s.title} (~${s.estimated_duration_sec}s | VO: ${s.recommended_voice})`,
    `Sudut Twist: ${s.twist_angle} | Anchor Cut: ${s.twist_anchor_word}`,
    scriptUrl.trim() ? `Sumber: ${scriptUrl.trim()}` : '',
    '',
    'ACT 1 (HOOK & CERITA):',
    ...s.act1_lines.map((l, i) => `${i + 1}. ${l}`),
    '',
    'ACT 2 (ENDING / STEALTH TWIST):',
    ...s.act2_lines.map((l, i) => `${i + 1}. ${l}`),
    '',
    `Caption: ${s.caption_hook}`,
    s.hashtags.join(' '),
  ].filter(Boolean).join('\n');

  const copyScript = () => {
    if (!scriptRes) return;
    navigator.clipboard.writeText(formatScriptBody(scriptRes)).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }).catch(() => {});
  };

  const handleSaveScriptToCopyBank = async () => {
    if (!scriptRes || !canEdit) return;
    setActionBusy('copy'); setErr(''); setOkNotice('');
    try {
      const lowerUrl = scriptUrl.trim().toLowerCase();
      const detectedPlatform: 'tiktok' | 'youtube' | 'instagram' = lowerUrl.includes('tiktok.com')
        ? 'tiktok'
        : lowerUrl.includes('youtube.com') || lowerUrl.includes('youtu.be')
          ? 'youtube'
          : 'instagram';
      await saveCopyTemplate({
        title: scriptRes.title.slice(0, 140),
        description: `${mode} · VO: ${scriptRes.recommended_voice} · Anchor: ${scriptRes.twist_anchor_word}`,
        format: 'script',
        output_type: 'video',
        platform: detectedPlatform,
        body: formatScriptBody(scriptRes),
        business_unit_id: unitParam,
      });
      void client.invalidateQueries({ queryKey: ['creative-copy-library'] });
      setOkNotice(`Naskah "${scriptRes.title}" tersimpan ke Bank Copywriting & Skrip!`);
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setActionBusy('');
    }
  };

  const handleEnqueueRender = async () => {
    if (!scriptRes || !canEdit) return;
    setActionBusy('render'); setErr(''); setOkNotice('');
    try {
      await enqueueRenderJobWithApi({
        title: scriptRes.title,
        business_unit_id: unitParam,
        source_url: scriptUrl.trim() || undefined,
        mode,
        voice_id: scriptRes.recommended_voice,
        twist_angle: scriptRes.twist_angle,
        script_payload: scriptRes,
      });
      void client.invalidateQueries({ queryKey: ['creative', 'render-jobs'] });
      void client.invalidateQueries({ queryKey: ['creative'] });
      setOkNotice(`Berhasil masuk Antrean Render (VO: ${scriptRes.recommended_voice}) & otomatis dibuatkan tugas produksi!`);
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setActionBusy('');
    }
  };

  const handleAnalyze = async () => {
    setBusy(true); setErr(''); setOkNotice('');
    try {
      const res = await analyzePerformanceWithAi(unitParam);
      setPerfRes(res.analysis);
      void client.invalidateQueries({ queryKey: ['creative', 'ai-reports'] });
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const handlePushTelegram = async (kind: 'digest' | 'performance') => {
    if (!canEdit) return;
    setActionBusy('telegram'); setErr(''); setOkNotice('');
    try {
      const res = await pushReportToTelegram({
        kind,
        business_unit_id: unitParam,
        analysis: kind === 'performance' ? perfRes ?? undefined : undefined,
      });
      setOkNotice(`Terkirim ke Telegram (@gg_creative_bot): ${res.delivery.sent}/${res.delivery.total} chat.`);
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setActionBusy('');
    }
  };

  const handleJobStatus = async (jobId: string, status: RenderJobRow['status']) => {
    setActionBusy(jobId); setErr(''); setOkNotice('');
    try {
      await updateRenderJobStatusWithApi({ job_id: jobId, status });
      void client.invalidateQueries({ queryKey: ['creative', 'render-jobs'] });
      setOkNotice(`Status antrean render diperbarui ke "${status}".`);
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setActionBusy('');
    }
  };

  return (
    <section
      aria-label="Pusat AI Gemini, Telegram & Render MIX-PRO"
      className="space-y-4 rounded-2xl border border-indigo-200/80 bg-indigo-50/40 p-4 dark:border-indigo-500/30 dark:bg-indigo-950/25"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
          <div>
            <h3 className="font-bold text-slate-900 dark:text-slate-100">AI Gemini · Telegram · Render Hub</h3>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Kurasi S-Tier (auto-judul YouTube/TikTok), script 1-klik ke Bank Copy &amp; Render Queue, analisa multi-akun, dan log Telegram live.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {canEdit && (
            <button
              type="button"
              className={`${button} inline-flex items-center gap-1.5 text-xs`}
              disabled={actionBusy === 'telegram'}
              onClick={() => void handlePushTelegram('digest')}
            >
              <Send className="h-3.5 w-3.5" />
              <span>{actionBusy === 'telegram' ? 'Mengirim…' : 'Kirim Status ke Telegram'}</span>
            </button>
          )}
          <button type="button" className={button} onClick={onClose} aria-label="Tutup panel AI">
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5">
        <button type="button" className={tab === 'score' ? primary : button} onClick={() => switchTab('score')}>
          Skor S-Tier Ide
        </button>
        <button type="button" className={tab === 'script' ? primary : button} onClick={() => switchTab('script')}>
          Buat Naskah Video
        </button>
        <button type="button" className={tab === 'performance' ? primary : button} onClick={() => switchTab('performance')}>
          Analisa Performa Live
        </button>
        <button type="button" className={tab === 'history' ? primary : button} onClick={() => switchTab('history')}>
          Riwayat AI &amp; Telegram
        </button>
        <button type="button" className={tab === 'render' ? primary : button} onClick={() => switchTab('render')}>
          Antrean Render Video
        </button>
      </div>

      {err && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">{err}</p>}
      {okNotice && <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm font-medium text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">{okNotice}</p>}

      {tab === 'score' && (
        <form onSubmit={handleScore} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Label title="Unit Bisnis Target">
              <select
                className={field}
                value={selectedUnitId || (unit && unit !== 'all' && unit !== 'unassigned' ? unit : '')}
                onChange={e => setSelectedUnitId(e.target.value)}
              >
                <option value="">Semua / Umum</option>
                {units.data?.filter(u => u.is_active).map(u => (
                  <option key={u.id} value={u.id}>{u.name}</option>
                ))}
              </select>
            </Label>
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium">Tema / Gaya Video (bisa beda per konten)</span>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => setThemeManagerOpen(true)}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-600 hover:underline dark:text-indigo-400"
                  >
                    <Tag size={11} /> + Tambah / Edit Tema
                  </button>
                )}
              </div>
              <select
                className={field}
                aria-label="Tema atau gaya video"
                value={contentTheme}
                onChange={e => {
                  const next = e.target.value;
                  setContentTheme(next);
                  const found = availableThemes.find((t) => t.name === next);
                  if (found?.default_mode) setMode(found.default_mode);
                }}
              >
                {availableThemes.map(theme => (
                  <option key={theme.id} value={theme.name}>{theme.name}</option>
                ))}
              </select>
              {matchedThemeObj?.ai_prompt_hint && (
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Arahan AI: {matchedThemeObj.ai_prompt_hint}</p>
              )}
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Label title="URL YouTube Shorts / TikTok / IG Reels (auto-deteksi judul)">
              <input className={field} type="url" value={ideaUrl} onChange={e => setIdeaUrl(e.target.value)} placeholder="https://youtube.com/shorts/..." />
            </Label>
            <Label title="Judul / Premis (opsional jika URL YouTube/TikTok diisi)">
              <input className={field} value={ideaTitle} onChange={e => setIdeaTitle(e.target.value)} placeholder="Kosongkan untuk ambil judul otomatis" required={!ideaUrl.trim()} />
            </Label>
          </div>
          <Label title="Catatan tambahan / tema custom (opsional)">
            <input className={field} value={ideaNotes} onChange={e => setIdeaNotes(e.target.value)} placeholder="Misal: Review menu Bakso Keju / BTS jahitan kaos oversize / target akun tertentu" />
          </Label>
          <div className="flex flex-wrap items-center justify-between gap-2">
            {canEdit ? (
              <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-200">
                <input type="checkbox" checked={saveToBank} onChange={e => setSaveToBank(e.target.checked)} />
                Simpan otomatis ke Bank Ide jika lulus seleksi (anti-duplikat URL)
              </label>
            ) : <span />}
            <button type="submit" className={primary} disabled={busy}>
              {busy ? 'Menilai dengan Gemini…' : 'Nilai S-Tier Sekarang'}
            </button>
          </div>

          {scoreRes && (
            <div className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-4 text-sm dark:border-white/10 dark:bg-[#111622]">
              {resolvedMeta?.title && (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Judul terdeteksi otomatis: <strong className="text-slate-800 dark:text-slate-100">{resolvedMeta.title}</strong>
                  {resolvedMeta.author ? ` · ${resolvedMeta.author}` : ''}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                  scoreRes.verdict === 'S-TIER' ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200' :
                  scoreRes.verdict === 'B-TIER' ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-200' :
                  'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-200'
                }`}>
                  {scoreRes.verdict} · {scoreRes.score}/100
                </span>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700 dark:bg-white/10 dark:text-slate-200">
                  Klaster: {scoreRes.recommended_cluster}
                </span>
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                  scoreRes.appetite_safe_halal
                    ? 'bg-teal-100 text-teal-800 dark:bg-teal-500/20 dark:text-teal-200'
                    : 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-200'
                }`}>
                  {scoreRes.appetite_safe_halal ? 'Appetite-Safe Halal' : 'Tidak Cocok F&B'}
                </span>
              </div>
              <p className="text-slate-700 dark:text-slate-300">{scoreRes.reason}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">Hook 3 detik: {scoreRes.hook_3s_score}/30 · Plot Tension: {scoreRes.plot_tension_score}/30</p>
              {!!scoreRes.twist_options.length && (
                <div className="space-y-2 pt-1">
                  <p className="font-semibold text-slate-900 dark:text-slate-100">Opsi Pivot / Hook (klik untuk langsung buat naskah):</p>
                  {scoreRes.twist_options.map((opt, idx) => (
                    <div key={idx} className="flex flex-wrap items-start justify-between gap-2 rounded-lg bg-slate-50 p-2.5 dark:bg-white/[0.04]">
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-indigo-700 dark:text-indigo-300">{opt.angle} · VO: {opt.recommended_voice}</p>
                        <p className="mt-0.5 italic text-slate-700 dark:text-slate-200">"{opt.pivot_line}"</p>
                      </div>
                      <button type="button" className={`${button} shrink-0 text-xs`} onClick={() => jumpToScriptFromTwist(opt)}>
                        Buat Naskah →
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </form>
      )}

      {tab === 'script' && (
        <form onSubmit={handleScript} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Label title="Unit Bisnis / Brand Target">
              <select
                className={field}
                value={selectedUnitId || (unit && unit !== 'all' && unit !== 'unassigned' ? unit : '')}
                onChange={e => setSelectedUnitId(e.target.value)}
              >
                <option value="">Umum / Multi-Unit</option>
                {units.data?.filter(u => u.is_active).map(u => (
                  <option key={u.id} value={u.id}>{u.name}</option>
                ))}
              </select>
            </Label>
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium">Tema Video (beda-beda per konten)</span>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => setThemeManagerOpen(true)}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-600 hover:underline dark:text-indigo-400"
                  >
                    <Tag size={11} /> + Tambah / Edit Tema
                  </button>
                )}
              </div>
              <select
                className={field}
                aria-label="Tema video"
                value={contentTheme}
                onChange={e => {
                  const next = e.target.value;
                  setContentTheme(next);
                  const found = availableThemes.find((t) => t.name === next);
                  if (found?.default_mode) setMode(found.default_mode);
                }}
              >
                {availableThemes.map(theme => (
                  <option key={theme.id} value={theme.name}>{theme.name}</option>
                ))}
              </select>
            </div>
            <Label title="Tema Custom (opsional — menimpa pilihan di atas)">
              <input className={field} value={customTheme} onChange={e => setCustomTheme(e.target.value)} placeholder="Misal: Review jujur Bakso Urat / Unboxing koleksi baru" />
            </Label>
            <Label title="Format Dasar Render">
              <select className={field} value={mode} onChange={e => setMode(e.target.value as typeof mode)}>
                <option value="bakso_ujo_stealth">F&amp;B / Brand Story (Stealth Twist / Review / Promo)</option>
                <option value="alur_film">Alur Film Ringkas / Storytelling</option>
                <option value="edukasi_3d">Edukasi / Penjelasan Produk &amp; Bahan</option>
                <option value="motivasi_story">Motivasi / POV / Testimoni</option>
              </select>
            </Label>
            <Label title="Topik / Premis Video">
              <input className={field} required={!scriptUrl.trim()} value={topic} onChange={e => setTopic(e.target.value)} placeholder="Contoh: Review Bakso Urat Gimbal 25K / BTS Jahitan Oversize" />
            </Label>
            <Label title="Fokus Ending / CTA / Twist (opsional)">
              <input className={field} value={twistAngle} onChange={e => setTwistAngle(e.target.value)} placeholder="Misal: Ajak mampir 5 menit Stasiun Bogor / Klik keranjang kuning" />
            </Label>
            <Label title="Karakter Suara ElevenLabs v4">
              <select className={field} value={voiceGender} onChange={e => setVoiceGender(e.target.value as 'male' | 'female')}>
                <option value="male">Pria Jernih (Daniel / Chris / Liam)</option>
                <option value="female">Wanita Jernih (Alice / Bella / Sarah)</option>
              </select>
            </Label>
            <Label title="URL Sumber Video (opsional)">
              <input className={field} type="url" value={scriptUrl} onChange={e => setScriptUrl(e.target.value)} placeholder="https://youtube.com/shorts/..." />
            </Label>
          </div>
          <div className="flex justify-end">
            <button type="submit" className={primary} disabled={busy}>
              {busy ? 'Menulis naskah…' : 'Generate Naskah AI'}
            </button>
          </div>

          {scriptRes && (
            <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 text-sm dark:border-white/10 dark:bg-[#111622]">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h4 className="font-bold text-slate-900 dark:text-slate-100">{scriptRes.title}</h4>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    ~{scriptRes.estimated_duration_sec}s · VO: {scriptRes.recommended_voice} · Anchor Cut: <code>{scriptRes.twist_anchor_word}</code>
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button type="button" className={`${button} inline-flex items-center gap-1 text-xs`} onClick={copyScript}>
                    <Copy className="h-3.5 w-3.5" /> {copied ? 'Tersalin!' : 'Salin'}
                  </button>
                  {canEdit && (
                    <button
                      type="button"
                      className={`${button} inline-flex items-center gap-1 text-xs`}
                      disabled={actionBusy === 'copy'}
                      onClick={() => void handleSaveScriptToCopyBank()}
                    >
                      <BookmarkPlus className="h-3.5 w-3.5" />
                      {actionBusy === 'copy' ? 'Menyimpan…' : 'Simpan ke Bank Copy'}
                    </button>
                  )}
                  {canEdit && (
                    <button
                      type="button"
                      className={`${primary} inline-flex items-center gap-1 text-xs`}
                      disabled={actionBusy === 'render'}
                      onClick={() => void handleEnqueueRender()}
                    >
                      <Clapperboard className="h-3.5 w-3.5" />
                      {actionBusy === 'render' ? 'Mengantrekan…' : 'Antrekan Render'}
                    </button>
                  )}
                </div>
              </div>
              <div>
                <p className="text-xs font-bold uppercase text-slate-500 dark:text-slate-400">Act 1 (Hook &amp; Cerita)</p>
                <ul className="mt-1 list-disc space-y-1 pl-5 text-slate-800 dark:text-slate-200">{scriptRes.act1_lines.map((l, i) => <li key={i}>{l}</li>)}</ul>
              </div>
              <div>
                <p className="text-xs font-bold uppercase text-indigo-600 dark:text-indigo-400">Act 2 ({scriptRes.twist_angle})</p>
                <ul className="mt-1 list-disc space-y-1 pl-5 text-slate-800 dark:text-slate-200">{scriptRes.act2_lines.map((l, i) => <li key={i}>{l}</li>)}</ul>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400"><strong>Caption:</strong> {scriptRes.caption_hook} {scriptRes.hashtags.join(' ')}</p>
            </div>
          )}
        </form>
      )}

      {tab === 'performance' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-slate-700 dark:text-slate-300">
              Analisa langsung status produksi, antrean render, kapasitas kuota multi-akun, delta follower, dan aktivasi kanal di Supabase.
            </p>
            <div className="flex flex-wrap gap-2">
              {perfRes && canEdit && (
                <button
                  type="button"
                  className={`${button} inline-flex items-center gap-1.5`}
                  disabled={actionBusy === 'telegram'}
                  onClick={() => void handlePushTelegram('performance')}
                >
                  <Send className="h-3.5 w-3.5" /> Kirim ke Telegram
                </button>
              )}
              <button type="button" className={primary} disabled={busy} onClick={handleAnalyze}>
                {busy ? 'Menganalisa…' : 'Jalankan Analisa Gemini'}
              </button>
            </div>
          </div>

          {perfRes && (
            <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 text-sm dark:border-white/10 dark:bg-[#111622]">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                  perfRes.health_status === 'SEHAT' ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200' :
                  perfRes.health_status === 'PERLU_PERHATIAN' ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-200' :
                  'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-200'
                }`}>
                  {perfRes.health_status}
                </span>
                <strong className="text-base text-slate-900 dark:text-slate-100">{perfRes.headline}</strong>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <p className="font-semibold text-emerald-700 dark:text-emerald-300">Pemenang / Progres Baik</p>
                  <ul className="mt-1 list-disc space-y-1 pl-5 text-slate-700 dark:text-slate-200">{perfRes.top_wins.map((x, i) => <li key={i}>{x}</li>)}</ul>
                </div>
                <div>
                  <p className="font-semibold text-amber-700 dark:text-amber-300">Hambatan / Risiko</p>
                  <ul className="mt-1 list-disc space-y-1 pl-5 text-slate-700 dark:text-slate-200">{perfRes.bottlenecks.map((x, i) => <li key={i}>{x}</li>)}</ul>
                </div>
                <div>
                  <p className="font-semibold text-indigo-700 dark:text-indigo-300">Rekomendasi Scale</p>
                  <ul className="mt-1 list-disc space-y-1 pl-5 text-slate-700 dark:text-slate-200">{perfRes.scale_actions.map((x, i) => <li key={i}>{x}</li>)}</ul>
                </div>
                <div>
                  <p className="font-semibold text-rose-700 dark:text-rose-300">Perlu Diperbaiki / Dihentikan</p>
                  <ul className="mt-1 list-disc space-y-1 pl-5 text-slate-700 dark:text-slate-200">{perfRes.kill_or_fix_actions.map((x, i) => <li key={i}>{x}</li>)}</ul>
                </div>
              </div>
              <div className="rounded-lg bg-slate-50 p-3 dark:bg-white/[0.04]">
                <p className="font-semibold text-slate-900 dark:text-slate-100">3 Prioritas Utama Hari Ini</p>
                <ol className="mt-1 list-decimal space-y-1 pl-5 text-slate-700 dark:text-slate-200">{perfRes.next_3_priorities.map((x, i) => <li key={i}>{x}</li>)}</ol>
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'history' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <select className={`${field} max-w-xs`} value={reportFilter} onChange={e => setReportFilter(e.target.value)} aria-label="Filter jenis laporan AI">
              <option value="">Semua jenis laporan</option>
              <option value="idea_score">Kurasi Ide S-Tier</option>
              <option value="video_script">Naskah Video AI</option>
              <option value="performance_analysis">Analisa Performa</option>
              <option value="digest">Briefing Cron / Telegram</option>
            </select>
            <button type="button" className={`${button} inline-flex items-center gap-1.5 text-xs`} onClick={() => void reportsQuery.refetch()}>
              <RefreshCw className="h-3.5 w-3.5" /> Segarkan
            </button>
          </div>
          {reportsQuery.isPending && <p role="status" className="text-sm text-slate-600 dark:text-slate-400">Memuat log AI &amp; Telegram…</p>}
          {reportsQuery.isError && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{errorText(reportsQuery.error)}</p>}
          {reportsQuery.isSuccess && !reportsQuery.data.reports.length && (
            <p className="rounded-xl bg-white p-4 text-sm text-slate-600 dark:bg-[#111622] dark:text-slate-400">Belum ada riwayat AI atau Telegram tersimpan.</p>
          )}
          {!!reportsQuery.data?.reports.length && (
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-white/10 dark:bg-[#111622]">
              <table className="w-full min-w-[600px] text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-700 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300">
                    <th className="p-2.5">Waktu (WIB)</th>
                    <th className="p-2.5">Sumber</th>
                    <th className="p-2.5">Jenis</th>
                    <th className="p-2.5">Ringkasan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                  {reportsQuery.data.reports.map((row) => (
                    <tr key={row.id}>
                      <td className="whitespace-nowrap p-2.5 text-slate-600 dark:text-slate-400">{timeFmt.format(new Date(row.created_at))}</td>
                      <td className="p-2.5">
                        <span className="rounded-full bg-indigo-50 px-2 py-0.5 font-semibold uppercase text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-200">
                          {row.source_channel}
                        </span>
                      </td>
                      <td className="p-2.5 font-mono text-slate-700 dark:text-slate-300">{row.report_kind}</td>
                      <td className="p-2.5 text-slate-900 dark:text-slate-100">{row.summary}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'render' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Antrean produksi otomatis ke PC Worker Remotion + ElevenLabs v4. Hasil selesai otomatis masuk status Review &amp; kirim tombol ACC ke Telegram.
            </p>
            <button type="button" className={`${button} inline-flex items-center gap-1.5 text-xs`} onClick={() => void renderJobsQuery.refetch()}>
              <RefreshCw className="h-3.5 w-3.5" /> Segarkan
            </button>
          </div>
          {renderJobsQuery.isPending && <p role="status" className="text-sm text-slate-600 dark:text-slate-400">Memuat antrean render…</p>}
          {renderJobsQuery.isError && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{errorText(renderJobsQuery.error)}</p>}
          {renderJobsQuery.isSuccess && !renderJobsQuery.data.jobs.length && (
            <p className="rounded-xl bg-white p-4 text-sm text-slate-600 dark:bg-[#111622] dark:text-slate-400">
              Belum ada antrean render video. Buat naskah di tab <strong>Buat Naskah Video</strong> lalu klik <strong>Antrekan Render</strong>.
            </p>
          )}
          {!!renderJobsQuery.data?.jobs.length && (
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-white/10 dark:bg-[#111622]">
              <table className="w-full min-w-[680px] text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-700 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300">
                    <th className="p-2.5">Status</th>
                    <th className="p-2.5">Tugas</th>
                    <th className="p-2.5">Mode &amp; VO</th>
                    <th className="p-2.5">Sudut Twist</th>
                    <th className="p-2.5">Hasil / Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                  {renderJobsQuery.data.jobs.map((job) => {
                    const taskObj = Array.isArray(job.task) ? job.task[0] : job.task;
                    return (
                      <tr key={job.id}>
                        <td className="p-2.5">
                          <span className={`rounded-full px-2 py-0.5 font-bold uppercase ${renderBadgeClass[job.status]}`}>
                            {job.status}
                          </span>
                        </td>
                        <td className="p-2.5 font-medium text-slate-900 dark:text-slate-100">
                          {taskObj?.title ?? 'Tugas Render'}
                          {job.error_message && <p className="mt-0.5 text-[11px] text-rose-600 dark:text-rose-300">{job.error_message}</p>}
                        </td>
                        <td className="p-2.5 text-slate-700 dark:text-slate-300">{job.mode} · VO {job.voice_id}</td>
                        <td className="p-2.5 text-slate-600 dark:text-slate-400">{job.twist_angle || '—'}</td>
                        <td className="p-2.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {job.output_video_url && (
                              <a
                                href={job.output_video_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className={`${button} inline-flex items-center gap-1 text-xs`}
                              >
                                <ExternalLink className="h-3 w-3" /> Video
                              </a>
                            )}
                            {canEdit && (job.status === 'failed' || job.status === 'cancelled') && (
                              <button
                                type="button"
                                className={`${button} text-xs`}
                                disabled={actionBusy === job.id}
                                onClick={() => void handleJobStatus(job.id, 'queued')}
                              >
                                Ulangi
                              </button>
                            )}
                            {canEdit && job.status === 'queued' && (
                              <button
                                type="button"
                                className={`${button} text-xs`}
                                disabled={actionBusy === job.id}
                                onClick={() => void handleJobStatus(job.id, 'cancelled')}
                              >
                                Batalkan
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      <ContentThemeManager
        open={themeManagerOpen}
        onClose={() => setThemeManagerOpen(false)}
        unit={resolvedUnitId ?? unit}
        canEdit={canEdit}
        onChanged={(saved) => {
          if (saved) {
            setContentTheme(saved.name);
            setMode(saved.default_mode);
          }
        }}
      />
    </section>
  );
}
