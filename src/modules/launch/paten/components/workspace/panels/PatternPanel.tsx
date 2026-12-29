/**
 * Product Launch OS 3.0 - Pattern, Model Detail & Consumption Efficiency Panel
 */

import React, { useEffect, useState } from 'react';
import { ExternalLink, FileText, Gauge, Layers, Link2, Loader2, Ruler, Save, Scissors, Sparkles } from 'lucide-react';
import { draftProductSpecWithAi } from '@/modules/launch/creative/aiRepository';
import { MIXPRO_DRIVE_FOLDERS } from '@/modules/launch/shared/driveArchive';
import { Article } from '../../../types';

interface PatternPanelProps {
  article: Article;
  onUpdateArticle: (updated: Article) => void;
}

const SILHOUETTE_PRESETS = [
  'Oversize Drop-Shoulder',
  'Boxy Cropped Fit',
  'Regular Fit',
  'Relaxed Tapered',
  'Slim Fit',
  'Cargo Utility',
  'Raglan Cut',
];

export const PatternPanel: React.FC<PatternPanelProps> = ({ article, onUpdateArticle }) => {
  const stored = article.patternSpecification;
  const [version, setVersion] = useState(stored?.version || '1.0');
  const [patternMaker, setPatternMaker] = useState(stored?.patternMaker || article.pimproName || '');
  const [markerEfficiency, setMarkerEfficiency] = useState(stored?.markerEfficiency || 0);
  const [estimatedConsumption, setEstimatedConsumption] = useState(stored?.estimatedConsumption || 0);
  const [unit, setUnit] = useState<'meter' | 'yard'>(stored?.unit || 'meter');
  const [silhouette, setSilhouette] = useState(stored?.silhouette || '');
  const [collarDetail, setCollarDetail] = useState(stored?.collarDetail || '');
  const [sleeveDetail, setSleeveDetail] = useState(stored?.sleeveDetail || '');
  const [stitchingSpec, setStitchingSpec] = useState(stored?.stitchingSpec || '');
  const [embellishmentSpec, setEmbellishmentSpec] = useState(stored?.embellishmentSpec || '');
  const [gradingRule, setGradingRule] = useState(stored?.gradingRule || '');
  const [patternFileUrl, setPatternFileUrl] = useState(stored?.patternFileUrl || '');
  const [patternNotes, setPatternNotes] = useState(stored?.notes || '');
  const [saved, setSaved] = useState(false);
  const [drafting, setDrafting] = useState(false);
  const [draftError, setDraftError] = useState('');
  const [draftNotice, setDraftNotice] = useState('');

  useEffect(() => {
    const next = article.patternSpecification;
    setVersion(next?.version || '1.0');
    setPatternMaker(next?.patternMaker || article.pimproName || '');
    setMarkerEfficiency(next?.markerEfficiency || 0);
    setEstimatedConsumption(next?.estimatedConsumption || 0);
    setUnit(next?.unit || 'meter');
    setSilhouette(next?.silhouette || '');
    setCollarDetail(next?.collarDetail || '');
    setSleeveDetail(next?.sleeveDetail || '');
    setStitchingSpec(next?.stitchingSpec || '');
    setEmbellishmentSpec(next?.embellishmentSpec || '');
    setGradingRule(next?.gradingRule || '');
    setPatternFileUrl(next?.patternFileUrl || '');
    setPatternNotes(next?.notes || '');
  }, [article.id, article.lastUpdated]);

  const missingRecommended = [
    !patternMaker.trim() && 'nama pattern maker',
    markerEfficiency <= 0 && 'efisiensi marker',
    estimatedConsumption <= 0 && 'konsumsi per produk',
  ].filter(Boolean) as string[];

  const hasAnyContent = Boolean(
    patternMaker.trim()
      || markerEfficiency > 0
      || estimatedConsumption > 0
      || silhouette.trim()
      || collarDetail.trim()
      || sleeveDetail.trim()
      || stitchingSpec.trim()
      || embellishmentSpec.trim()
      || gradingRule.trim()
      || patternFileUrl.trim()
      || patternNotes.trim(),
  );

  const handleSave = () => {
    onUpdateArticle({
      ...article,
      patternSpecification: {
        version: version.trim() || '1.0',
        patternMaker: patternMaker.trim(),
        markerEfficiency,
        estimatedConsumption,
        unit,
        silhouette: silhouette.trim(),
        collarDetail: collarDetail.trim(),
        sleeveDetail: sleeveDetail.trim(),
        stitchingSpec: stitchingSpec.trim(),
        embellishmentSpec: embellishmentSpec.trim(),
        gradingRule: gradingRule.trim(),
        patternFileUrl: patternFileUrl.trim(),
        notes: patternNotes.trim(),
        updatedAt: new Date().toISOString(),
      },
      lastUpdated: new Date().toISOString(),
    });
    setSaved(true);
    window.setTimeout(() => setSaved(false), 1800);
  };

  const handleAiDraft = async () => {
    setDrafting(true);
    setDraftError('');
    setDraftNotice('');
    try {
      const res = await draftProductSpecWithAi({
        article_code: article.code,
        article_name: article.name,
        category: article.category,
        sub_category: article.subCategory,
        business_unit: article.businessUnit,
        gender_target: article.genderTarget,
        brief_intent: article.briefIntent,
        target_user: article.targetUserDescription,
        materials: (article.materials ?? []).map((m) => `${m.materialName} (${m.usageArea})`),
        colorways: (article.colorways ?? []).map((c) => c.name),
        size_set: article.sizeSet,
      });
      const d = res.result;
      const nextSilhouette = d.silhouette || silhouette;
      const nextCollar = d.collar_detail || collarDetail;
      const nextSleeve = d.sleeve_detail || sleeveDetail;
      const nextStitching = d.stitching_spec || stitchingSpec;
      const nextEmbellishment = d.embellishment_spec || embellishmentSpec;
      const nextGrading = d.grading_rule || gradingRule;
      const nextEff = d.marker_efficiency > 0 ? Math.min(100, Math.max(0, d.marker_efficiency)) : markerEfficiency;
      const nextCons = d.estimated_consumption > 0 ? d.estimated_consumption : estimatedConsumption;
      const nextUnit = d.consumption_unit === 'yard' || d.consumption_unit === 'meter' ? d.consumption_unit : unit;
      const nextNotes = d.cutting_notes || patternNotes;
      const nextMaker = patternMaker.trim() || article.pimproName || 'Tim Pattern';

      setSilhouette(nextSilhouette);
      setCollarDetail(nextCollar);
      setSleeveDetail(nextSleeve);
      setStitchingSpec(nextStitching);
      setEmbellishmentSpec(nextEmbellishment);
      setGradingRule(nextGrading);
      setMarkerEfficiency(nextEff);
      setEstimatedConsumption(nextCons);
      setUnit(nextUnit);
      setPatternNotes(nextNotes);
      setPatternMaker(nextMaker);

      const now = new Date().toISOString();
      onUpdateArticle({
        ...article,
        patternSpecification: {
          version: version.trim() || '1.0',
          patternMaker: nextMaker,
          markerEfficiency: nextEff,
          estimatedConsumption: nextCons,
          unit: nextUnit,
          silhouette: nextSilhouette.trim(),
          collarDetail: nextCollar.trim(),
          sleeveDetail: nextSleeve.trim(),
          stitchingSpec: nextStitching.trim(),
          embellishmentSpec: nextEmbellishment.trim(),
          gradingRule: nextGrading.trim(),
          patternFileUrl: patternFileUrl.trim(),
          notes: nextNotes.trim(),
          updatedAt: now,
        },
        copywriting: article.copywriting?.trim() ? article.copywriting : (d.copywriting || article.copywriting),
        sellingPoints: (article.sellingPoints?.length ? article.sellingPoints : d.selling_points) || article.sellingPoints,
        contentAngles: (article.contentAngles?.length ? article.contentAngles : d.content_angles) || article.contentAngles,
        lastUpdated: now,
      });
      setSaved(true);
      setDraftNotice('Draft pola & konstruksi AI otomatis tersimpan (copywriting & sudut konten kosong juga ikut diisi).');
      window.setTimeout(() => setSaved(false), 2200);
    } catch (err) {
      setDraftError(err instanceof Error ? err.message : 'Gagal menyusun draft pola AI.');
    } finally {
      setDrafting(false);
    }
  };

  const validPatternUrl = /^https?:\/\//i.test(patternFileUrl.trim()) ? patternFileUrl.trim() : '';

  return (
    <div className="space-y-4 text-xs text-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-2 p-3 bg-slate-50 rounded-xl border border-slate-200">
        <div className="flex items-center gap-2">
          <Layers className="w-4 h-4 text-[#087E79]" />
          <span className="font-bold text-slate-900">Detail Pola, Model &amp; Konstruksi Garment</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={drafting}
            onClick={() => void handleAiDraft()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-[11px] font-bold text-white transition-colors hover:bg-indigo-700 disabled:opacity-50"
          >
            {drafting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
            <span>{drafting ? 'Menyusun Pola AI…' : 'Draft Pola & Model (AI Gemini)'}</span>
          </button>
          <div className="flex items-center gap-1.5">
            <label className="text-[10px] font-bold text-slate-500">Versi</label>
            <input
              value={version}
              onChange={(event) => setVersion(event.target.value)}
              className="w-16 rounded-lg border border-slate-200 bg-white px-2 py-1 text-center font-mono text-[10px] font-bold"
            />
          </div>
        </div>
      </div>

      {draftNotice && (
        <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] font-semibold text-emerald-700">
          {draftNotice}
        </p>
      )}
      {draftError && (
        <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-semibold text-rose-700">
          {draftError}
        </p>
      )}

      {/* Baris 1: Pattern Maker, Efisiensi Marker, Konsumsi Kain */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="p-3 bg-white rounded-xl border border-slate-200 space-y-1">
          <span className="text-[11px] text-slate-500">Pattern Maker / Drafter</span>
          <input
            type="text"
            value={patternMaker}
            onChange={(e) => setPatternMaker(e.target.value)}
            placeholder="Nama drafter / workshop pola"
            className="w-full font-bold text-xs bg-transparent border-b border-slate-200 text-slate-900 focus:outline-none focus:border-[#087E79]"
          />
        </div>

        <div className="p-3 bg-white rounded-xl border border-slate-200 space-y-1">
          <span className="flex items-center gap-1 text-[11px] text-slate-500"><Gauge className="h-3 w-3" /> Efisiensi Marker</span>
          <div className="flex items-center gap-2 font-mono font-bold text-sm text-[#087E79]">
            <input
              type="number"
              min={0}
              max={100}
              step="0.1"
              value={markerEfficiency}
              onChange={(e) => {
                const next = parseFloat(e.target.value) || 0;
                setMarkerEfficiency(Math.min(100, Math.max(0, next)));
              }}
              className="w-20 bg-transparent border-b border-slate-200 text-slate-900 focus:outline-none text-right focus:border-[#087E79]"
            />
            <span>%</span>
          </div>
        </div>

        <div className="p-3 bg-white rounded-xl border border-slate-200 space-y-1">
          <span className="flex items-center gap-1 text-[11px] text-slate-500"><Ruler className="h-3 w-3" /> Konsumsi per Produk</span>
          <div className="flex items-center gap-2 font-mono font-bold text-sm text-[#087E79]">
            <input
              type="number"
              step="0.01"
              value={estimatedConsumption}
              onChange={(e) => setEstimatedConsumption(parseFloat(e.target.value) || 0)}
              className="w-20 bg-transparent border-b border-slate-200 text-slate-900 focus:outline-none text-right focus:border-[#087E79]"
            />
            <select
              value={unit}
              onChange={(event) => setUnit(event.target.value as 'meter' | 'yard')}
              className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10px] font-bold"
            >
              <option value="meter">Meter</option>
              <option value="yard">Yard</option>
            </select>
          </div>
        </div>
      </div>

      {/* Baris 2: Detail Model, Siluet, Kerah, Lengan, Jahitan, Aksesori & Grading */}
      <div className="p-3.5 bg-white rounded-xl border border-slate-200 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="font-bold flex items-center gap-1.5 text-[#087E79]">
            <Scissors className="w-4 h-4" />
            <span>Detail Model, Potongan &amp; Konstruksi Jahitan</span>
          </h4>
          <div className="flex flex-wrap gap-1">
            {SILHOUETTE_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setSilhouette(preset)}
                className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold transition-colors ${
                  silhouette === preset
                    ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                    : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                }`}
              >
                {preset}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <label className="block space-y-1">
            <span className="text-[11px] font-semibold text-slate-600">Siluet / Fit Model</span>
            <input
              type="text"
              value={silhouette}
              onChange={(e) => setSilhouette(e.target.value)}
              placeholder="Contoh: Oversize Drop-Shoulder, Boxy Fit, Cargo Relaxed"
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-slate-900 focus:border-[#087E79] focus:bg-white focus:outline-none"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[11px] font-semibold text-slate-600">Detail Kerah / Neckline &amp; Rib</span>
            <input
              type="text"
              value={collarDetail}
              onChange={(e) => setCollarDetail(e.target.value)}
              placeholder="Contoh: Rib 2x2 lebar 2.5cm + bisban leher belakang"
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-slate-900 focus:border-[#087E79] focus:bg-white focus:outline-none"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[11px] font-semibold text-slate-600">Detail Lengan, Manset &amp; Hem Bawah</span>
            <input
              type="text"
              value={sleeveDetail}
              onChange={(e) => setSleeveDetail(e.target.value)}
              placeholder="Contoh: Lengan drop 3cm, lipatan hem 2.5cm overdeck 2 jarum"
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-slate-900 focus:border-[#087E79] focus:bg-white focus:outline-none"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[11px] font-semibold text-slate-600">Konstruksi Jahitan (Stitching)</span>
            <input
              type="text"
              value={stitchingSpec}
              onChange={(e) => setStitchingSpec(e.target.value)}
              placeholder="Contoh: Obras 4 benang, jahit rantai pundak, bartack sudut saku"
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-slate-900 focus:border-[#087E79] focus:bg-white focus:outline-none"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[11px] font-semibold text-slate-600">Detail Saku, Aksesori, Sablon / Bordir</span>
            <input
              type="text"
              value={embellishmentSpec}
              onChange={(e) => setEmbellishmentSpec(e.target.value)}
              placeholder="Contoh: Bordir high-density dada kiri 6cm + woven label + hangtag"
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-slate-900 focus:border-[#087E79] focus:bg-white focus:outline-none"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[11px] font-semibold text-slate-600">Aturan Grading Ukuran</span>
            <input
              type="text"
              value={gradingRule}
              onChange={(e) => setGradingRule(e.target.value)}
              placeholder="Contoh: S–XXL naik +2cm lebar dada, +2.5cm panjang badan"
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-slate-900 focus:border-[#087E79] focus:bg-white focus:outline-none"
            />
          </label>
        </div>

        {/* Link File Pola Google Drive */}
        <div className="space-y-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="flex items-center gap-1 text-[11px] font-semibold text-slate-600">
              <Link2 className="h-3.5 w-3.5 text-indigo-600" />
              Link File Master Pola / Tech Pack di Google Drive (DXF / AI / CDR / PDF)
            </span>
            <a
              href={MIXPRO_DRIVE_FOLDERS.patenTechPacks}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-600 hover:underline"
            >
              Buka Folder Pola Drive (5 TB) <ExternalLink className="h-3 w-3" />
            </a>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="url"
              value={patternFileUrl}
              onChange={(e) => setPatternFileUrl(e.target.value)}
              placeholder="https://drive.google.com/file/d/..."
              className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-slate-900 focus:border-[#087E79] focus:bg-white focus:outline-none"
            />
            {validPatternUrl && (
              <a
                href={validPatternUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-[11px] font-bold text-indigo-700 hover:bg-indigo-100"
              >
                Buka Drive <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>
        </div>
      </div>

      {/* Catatan Konstruksi & Cutting */}
      <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
        <label className="font-bold flex items-center gap-1.5 text-[#087E79]">
          <FileText className="w-4 h-4" />
          <span>Catatan Konstruksi Pola &amp; Penyesuaian Cutting</span>
        </label>
        <textarea
          rows={3}
          value={patternNotes}
          onChange={(e) => setPatternNotes(e.target.value)}
          placeholder="Catat toleransi susut, seam allowance, arah serat, atau revisi cutting."
          className="w-full p-2.5 rounded-lg border border-slate-200 bg-white text-slate-900 focus:outline-none focus:border-[#087E79]"
        />
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-3">
        <div className="min-w-0">
          <p className="text-[11px] text-slate-500">
            {stored?.updatedAt ? `Terakhir disimpan ${new Date(stored.updatedAt).toLocaleString('id-ID')}` : 'Belum ada spesifikasi pola tersimpan.'}
          </p>
          {missingRecommended.length > 0 && (
            <p className="text-[11px] font-semibold text-amber-700 mt-0.5">
              Rekomendasi dilengkapi untuk techpack penuh: {missingRecommended.join(', ')}.
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={handleSave}
          disabled={!hasAnyContent}
          title={!hasAnyContent ? 'Isi minimal satu spesifikasi pola, model, atau tautan file Drive' : 'Simpan spesifikasi pola'}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#087E79] px-4 py-2 text-[11px] font-bold text-white transition hover:bg-[#066864] disabled:cursor-not-allowed disabled:opacity-40 shrink-0"
        >
          <Save className="h-3.5 w-3.5" />
          {saved ? 'Tersimpan ✓' : 'Simpan Detail Pola & Model'}
        </button>
      </div>
    </div>
  );
};
