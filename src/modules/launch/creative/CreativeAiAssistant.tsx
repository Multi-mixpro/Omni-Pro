import { useState } from 'react';
import { Copy, Sparkles, X } from 'lucide-react';
import { button, errorText, field, Label, primary } from './CreativeForms';
import {
  analyzePerformanceWithAi,
  generateScriptWithAi,
  scoreIdeaWithAi,
  type AiIdeaScoreResult,
  type AiPerformanceResult,
  type AiVideoScriptResult,
} from './aiRepository';

type AiTab = 'score' | 'script' | 'performance';

export function CreativeAiAssistant({
  unit,
  canEdit,
  initialTab = 'score',
  onIdeaSaved,
  onClose,
}: {
  unit: string;
  canEdit: boolean;
  initialTab?: AiTab;
  onIdeaSaved?: () => void;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<AiTab>(initialTab);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [copied, setCopied] = useState(false);

  // Tab 1: Score Idea
  const [ideaUrl, setIdeaUrl] = useState('');
  const [ideaTitle, setIdeaTitle] = useState('');
  const [ideaNotes, setIdeaNotes] = useState('');
  const [saveToBank, setSaveToBank] = useState(true);
  const [scoreRes, setScoreRes] = useState<AiIdeaScoreResult | null>(null);
  const [savedNotice, setSavedNotice] = useState('');

  // Tab 2: Script Generator
  const [topic, setTopic] = useState('');
  const [scriptUrl, setScriptUrl] = useState('');
  const [mode, setMode] = useState<'bakso_ujo_stealth' | 'alur_film' | 'edukasi_3d' | 'motivasi_story'>('bakso_ujo_stealth');
  const [twistAngle, setTwistAngle] = useState('');
  const [voiceGender, setVoiceGender] = useState<'male' | 'female'>('male');
  const [scriptRes, setScriptRes] = useState<AiVideoScriptResult | null>(null);

  // Tab 3: Performance Analyst
  const [perfRes, setPerfRes] = useState<AiPerformanceResult | null>(null);

  const unitParam = unit && unit !== 'all' && unit !== 'unassigned' ? unit : null;

  const handleScore = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true); setErr(''); setSavedNotice('');
    try {
      const res = await scoreIdeaWithAi({
        title: ideaTitle.trim() || ideaUrl.trim(),
        url: ideaUrl.trim() || undefined,
        notes: ideaNotes.trim() || undefined,
        save_to_bank: canEdit && saveToBank,
        business_unit_id: unitParam,
      });
      setScoreRes(res.result);
      if (res.saved_idea) {
        setSavedNotice(`Tersimpan otomatis ke Bank Ide: ${res.saved_idea.title}`);
        onIdeaSaved?.();
      }
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const handleScript = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true); setErr('');
    try {
      const res = await generateScriptWithAi({
        topic: topic.trim(),
        source_url: scriptUrl.trim() || undefined,
        mode,
        twist_angle: twistAngle.trim() || undefined,
        voice_gender: voiceGender,
        business_unit_id: unitParam,
      });
      setScriptRes(res.result);
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const handleAnalyze = async () => {
    setBusy(true); setErr('');
    try {
      const res = await analyzePerformanceWithAi(unitParam);
      setPerfRes(res.analysis);
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const copyScript = () => {
    if (!scriptRes) return;
    const text = [
      `Judul: ${scriptRes.title} (${scriptRes.estimated_duration_sec}s | VO: ${scriptRes.recommended_voice})`,
      `Twist: ${scriptRes.twist_angle} | Anchor Cut: ${scriptRes.twist_anchor_word}`,
      '',
      'ACT 1:',
      ...scriptRes.act1_lines,
      '',
      'ACT 2:',
      ...scriptRes.act2_lines,
      '',
      `Caption: ${scriptRes.caption_hook}`,
      scriptRes.hashtags.join(' '),
    ].join('\n');
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }).catch(() => {});
  };

  return (
    <section
      aria-label="Asisten AI Gemini MIX-PRO"
      className="space-y-4 rounded-2xl border border-indigo-200/80 bg-indigo-50/40 p-4 dark:border-indigo-500/30 dark:bg-indigo-950/20"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
          <div>
            <h3 className="font-bold text-slate-900 dark:text-slate-100">AI Gemini Creative Engine</h3>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Seleksi ketat S-Tier, generator naskah 35–50 detik, dan analisa performa live lintas akun.
            </p>
          </div>
        </div>
        <button type="button" className={button} onClick={onClose} aria-label="Tutup panel AI">
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        <button type="button" className={tab === 'score' ? primary : button} onClick={() => { setTab('score'); setErr(''); }}>
          Skor S-Tier Ide
        </button>
        <button type="button" className={tab === 'script' ? primary : button} onClick={() => { setTab('script'); setErr(''); }}>
          Buat Naskah Video
        </button>
        <button type="button" className={tab === 'performance' ? primary : button} onClick={() => { setTab('performance'); setErr(''); }}>
          Analisa Performa Live
        </button>
      </div>

      {err && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">{err}</p>}

      {tab === 'score' && (
        <form onSubmit={handleScore} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Label title="URL YouTube Shorts / TikTok / IG Reels">
              <input className={field} type="url" value={ideaUrl} onChange={e => setIdeaUrl(e.target.value)} placeholder="https://youtube.com/shorts/..." />
            </Label>
            <Label title="Judul / Premis Singkat">
              <input className={field} value={ideaTitle} onChange={e => setIdeaTitle(e.target.value)} placeholder="Contoh: Ninja pengangguran diremehkan" required={!ideaUrl.trim()} />
            </Label>
          </div>
          <Label title="Catatan tambahan (opsional)">
            <input className={field} value={ideaNotes} onChange={e => setIdeaNotes(e.target.value)} placeholder="Target akun atau sudut twist yang diinginkan" />
          </Label>
          <div className="flex flex-wrap items-center justify-between gap-2">
            {canEdit ? (
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={saveToBank} onChange={e => setSaveToBank(e.target.checked)} />
                Simpan otomatis ke Bank Ide jika lulus seleksi
              </label>
            ) : <span />}
            <button type="submit" className={primary} disabled={busy}>
              {busy ? 'Menilai dengan Gemini…' : 'Nilai S-Tier Sekarang'}
            </button>
          </div>

          {savedNotice && <p className="text-sm font-medium text-emerald-700 dark:text-emerald-300">{savedNotice}</p>}

          {scoreRes && (
            <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-4 text-sm dark:border-white/10 dark:bg-[#111622]">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                  scoreRes.verdict === 'S-TIER' ? 'bg-emerald-100 text-emerald-800' :
                  scoreRes.verdict === 'B-TIER' ? 'bg-amber-100 text-amber-800' : 'bg-rose-100 text-rose-800'
                }`}>
                  {scoreRes.verdict} · {scoreRes.score}/100
                </span>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium dark:bg-white/10">
                  Klaster: {scoreRes.recommended_cluster}
                </span>
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${scoreRes.appetite_safe_halal ? 'bg-teal-100 text-teal-800' : 'bg-rose-100 text-rose-800'}`}>
                  {scoreRes.appetite_safe_halal ? 'Appetite-Safe Halal' : 'Tidak Cocok F&B'}
                </span>
              </div>
              <p className="text-slate-700 dark:text-slate-300">{scoreRes.reason}</p>
              <p className="text-xs text-slate-500">Hook 3 detik: {scoreRes.hook_3s_score}/30 · Plot Tension: {scoreRes.plot_tension_score}/30</p>
              {!!scoreRes.twist_options.length && (
                <div className="space-y-1.5 pt-1">
                  <p className="font-semibold">Opsi Pivot / Hook:</p>
                  {scoreRes.twist_options.map((opt, idx) => (
                    <div key={idx} className="rounded-lg bg-slate-50 p-2.5 dark:bg-white/[0.04]">
                      <p className="text-xs font-semibold text-indigo-700 dark:text-indigo-300">{opt.angle} · VO: {opt.recommended_voice}</p>
                      <p className="mt-0.5 italic">"{opt.pivot_line}"</p>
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
            <Label title="Topik / Premis Film atau Cerita">
              <input className={field} required value={topic} onChange={e => setTopic(e.target.value)} placeholder="Contoh: Menyamar di tengah ribuan pengawal" />
            </Label>
            <Label title="Mode Konten">
              <select className={field} value={mode} onChange={e => setMode(e.target.value as typeof mode)}>
                <option value="bakso_ujo_stealth">Bakso Ujo — Stealth Twist (Zero-Telegraph)</option>
                <option value="alur_film">Akun Alur Film Ringkas (Murni)</option>
                <option value="edukasi_3d">Akun Edukasi 3D / Sains</option>
                <option value="motivasi_story">Akun Motivasi &amp; Story</option>
              </select>
            </Label>
            <Label title="Sudut Twist / Ending (opsional)">
              <input className={field} value={twistAngle} onChange={e => setTwistAngle(e.target.value)} placeholder="Misal: Es Teler Durian / 5 menit Stasiun Bogor / Bakso Keju" />
            </Label>
            <Label title="Karakter Suara ElevenLabs v4">
              <select className={field} value={voiceGender} onChange={e => setVoiceGender(e.target.value as 'male' | 'female')}>
                <option value="male">Pria Jernih (Daniel / Chris / Liam)</option>
                <option value="female">Wanita Jernih (Alice / Bella / Sarah)</option>
              </select>
            </Label>
          </div>
          <Label title="URL Sumber Video (opsional)">
            <input className={field} type="url" value={scriptUrl} onChange={e => setScriptUrl(e.target.value)} placeholder="https://youtube.com/shorts/..." />
          </Label>
          <div className="flex justify-end">
            <button type="submit" className={primary} disabled={busy}>
              {busy ? 'Menulis naskah…' : 'Generate Naskah AI'}
            </button>
          </div>

          {scriptRes && (
            <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-4 text-sm dark:border-white/10 dark:bg-[#111622]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="font-bold">{scriptRes.title}</h4>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    ~{scriptRes.estimated_duration_sec}s · VO: {scriptRes.recommended_voice} · Anchor Cut: <code>{scriptRes.twist_anchor_word}</code>
                  </p>
                </div>
                <button type="button" className={`${button} inline-flex items-center gap-1`} onClick={copyScript}>
                  <Copy className="h-3.5 w-3.5" /> {copied ? 'Tersalin!' : 'Salin Naskah'}
                </button>
              </div>
              <div>
                <p className="text-xs font-bold uppercase text-slate-500">Act 1 (Hook &amp; Cerita)</p>
                <ul className="mt-1 list-disc space-y-1 pl-5">{scriptRes.act1_lines.map((l, i) => <li key={i}>{l}</li>)}</ul>
              </div>
              <div>
                <p className="text-xs font-bold uppercase text-indigo-600 dark:text-indigo-400">Act 2 ({scriptRes.twist_angle})</p>
                <ul className="mt-1 list-disc space-y-1 pl-5">{scriptRes.act2_lines.map((l, i) => <li key={i}>{l}</li>)}</ul>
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
              Analisa langsung status produksi, antrean review, performa seluruh akun aktif, dan aktivasi kanal di Supabase.
            </p>
            <button type="button" className={primary} disabled={busy} onClick={handleAnalyze}>
              {busy ? 'Menganalisa…' : 'Jalankan Analisa Gemini'}
            </button>
          </div>

          {perfRes && (
            <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 text-sm dark:border-white/10 dark:bg-[#111622]">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                  perfRes.health_status === 'SEHAT' ? 'bg-emerald-100 text-emerald-800' :
                  perfRes.health_status === 'PERLU_PERHATIAN' ? 'bg-amber-100 text-amber-800' : 'bg-rose-100 text-rose-800'
                }`}>
                  {perfRes.health_status}
                </span>
                <strong className="text-base">{perfRes.headline}</strong>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <p className="font-semibold text-emerald-700 dark:text-emerald-300">Pemenang / Progres Baik</p>
                  <ul className="mt-1 list-disc space-y-1 pl-5">{perfRes.top_wins.map((x, i) => <li key={i}>{x}</li>)}</ul>
                </div>
                <div>
                  <p className="font-semibold text-amber-700 dark:text-amber-300">Hambatan / Risiko</p>
                  <ul className="mt-1 list-disc space-y-1 pl-5">{perfRes.bottlenecks.map((x, i) => <li key={i}>{x}</li>)}</ul>
                </div>
                <div>
                  <p className="font-semibold text-indigo-700 dark:text-indigo-300">Rekomendasi Scale</p>
                  <ul className="mt-1 list-disc space-y-1 pl-5">{perfRes.scale_actions.map((x, i) => <li key={i}>{x}</li>)}</ul>
                </div>
                <div>
                  <p className="font-semibold text-rose-700 dark:text-rose-300">Perlu Diperbaiki / Dihentikan</p>
                  <ul className="mt-1 list-disc space-y-1 pl-5">{perfRes.kill_or_fix_actions.map((x, i) => <li key={i}>{x}</li>)}</ul>
                </div>
              </div>
              <div className="rounded-lg bg-slate-50 p-3 dark:bg-white/[0.04]">
                <p className="font-semibold">3 Prioritas Utama Hari Ini</p>
                <ol className="mt-1 list-decimal space-y-1 pl-5">{perfRes.next_3_priorities.map((x, i) => <li key={i}>{x}</li>)}</ol>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
