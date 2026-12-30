/**
 * Product Launch OS 3.0 - Brief Teknis Semua Sisi (6-Angle Garment Brief)
 * Digunakan bersama di BriefPanel (Workspace) & ArticleBriefView (Tab Brief).
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Circle,
  Image as ImageIcon,
  Loader2,
  Save,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { draftProductSpecWithAi } from '@/modules/launch/creative/aiRepository';
import { Article, EmbroideryArtworkSpec, SideBriefItem, SideBriefKey } from '../../types';
import { uploadArticleMedia } from '../../services/media';
import { compressImageForUpload, optimizedImageUrl } from '../../utils/cloudinary';

export const STANDARD_SIDE_META: Array<{
  sideKey: SideBriefKey;
  order: number;
  label: string;
  hint: string;
}> = [
  {
    sideKey: 'front',
    order: 1,
    label: 'Tampak Depan (Front)',
    hint: 'Siluet depan, kerah, bukaan/resleting, posisi saku & logo dada.',
  },
  {
    sideKey: 'back',
    order: 2,
    label: 'Tampak Belakang (Back)',
    hint: 'Potongan punggung, yoke, lipatan/pleat, artwork punggung & hem.',
  },
  {
    sideKey: 'left_side',
    order: 3,
    label: 'Samping Kiri (Left Side)',
    hint: 'Profil lengan kiri, saku samping, belahan bawah & patch lengan.',
  },
  {
    sideKey: 'right_side',
    order: 4,
    label: 'Samping Kanan (Right Side)',
    hint: 'Profil lengan kanan, jahitan samping, aksesori/tali & detail kanan.',
  },
  {
    sideKey: 'inside',
    order: 5,
    label: 'Bagian Dalam / Furing & Label',
    hint: 'Konstruksi dalam, furing, bisban leher, main label, size & care label.',
  },
  {
    sideKey: 'detail_packaging',
    order: 6,
    label: 'Detail Jahitan, Trims & Packaging',
    hint: 'Zoom jahitan, resleting/kancing, hangtag, polybag/box & sticker SKU.',
  },
];

export function normalizeSideBriefs(existing?: SideBriefItem[]): SideBriefItem[] {
  const map = new Map((existing || []).map((item) => [item.sideKey, item]));
  return STANDARD_SIDE_META.map((meta) => {
    const found = map.get(meta.sideKey);
    return {
      sideKey: meta.sideKey,
      label: found?.label || meta.label,
      imageUrl: found?.imageUrl || '',
      summary: found?.summary || '',
      constructionCallouts: found?.constructionCallouts || '',
      embellishmentCallouts: found?.embellishmentCallouts || '',
      isVerified: Boolean(found?.isVerified),
    };
  });
}

export function mergeAiSideBriefs(
  existing: SideBriefItem[] | undefined,
  aiSides:
    | Array<{
        side_key: SideBriefKey;
        summary: string;
        construction_callouts: string;
        embellishment_callouts: string;
      }>
    | undefined,
  overwriteFilled = false,
): SideBriefItem[] {
  const base = normalizeSideBriefs(existing);
  if (!aiSides?.length) return base;
  const aiMap = new Map(aiSides.map((s) => [s.side_key, s]));
  return base.map((item) => {
    const ai = aiMap.get(item.sideKey);
    if (!ai) return item;
    return {
      ...item,
      summary: overwriteFilled || !item.summary.trim() ? ai.summary || item.summary : item.summary,
      constructionCallouts:
        overwriteFilled || !item.constructionCallouts.trim()
          ? ai.construction_callouts || item.constructionCallouts
          : item.constructionCallouts,
      embellishmentCallouts:
        overwriteFilled || !item.embellishmentCallouts.trim()
          ? ai.embellishment_callouts || item.embellishmentCallouts
          : item.embellishmentCallouts,
    };
  });
}

interface AllSideBriefSectionProps {
  article: Article;
  onUpdateArticle: (updated: Article) => void;
  compact?: boolean;
}

function matchEmbellishmentsForSide(
  specs: EmbroideryArtworkSpec[] | undefined,
  sideKey: SideBriefKey,
): EmbroideryArtworkSpec[] {
  if (!specs?.length) return [];
  return specs.filter((spec) => {
    const p = `${spec.placement || ''} ${spec.name || ''}`.toLowerCase();
    if (sideKey === 'right_side') {
      return /lengan kanan|samping kanan|side kanan|right sleeve|right side/.test(p);
    }
    if (sideKey === 'left_side') {
      return /lengan kiri|samping kiri|side kiri|left sleeve|left side/.test(p);
    }
    if (sideKey === 'back') {
      return /punggung|belakang|back|yoke belakang/.test(p);
    }
    if (sideKey === 'inside') {
      return /dalam|inside|furing|leher dalam|neck tape|care label|main label/.test(p);
    }
    if (sideKey === 'detail_packaging') {
      return /hangtag|polybag|packaging|zipper|stopper|trim|patch bawah|hem/.test(p);
    }
    // front default for chest / pocket / front placements
    return !/lengan kanan|samping kanan|right sleeve|lengan kiri|samping kiri|left sleeve|punggung|belakang|back|dalam|inside|hangtag|polybag/.test(p);
  });
}

export const AllSideBriefSection: React.FC<AllSideBriefSectionProps> = ({
  article,
  onUpdateArticle,
  compact = false,
}) => {
  const [sides, setSides] = useState<SideBriefItem[]>(() => normalizeSideBriefs(article.sideBriefs));
  const [uploadingSide, setUploadingSide] = useState<SideBriefKey | null>(null);
  const [drafting, setDrafting] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const fileInputRefs = useRef<Partial<Record<SideBriefKey, HTMLInputElement | null>>>({});

  useEffect(() => {
    setSides(normalizeSideBriefs(article.sideBriefs));
  }, [article.id, article.lastUpdated]);

  const galleryOptions = Array.from(
    new Set([article.mainImage, ...(article.galleryImages || [])].filter(Boolean)),
  );

  const filledCount = sides.filter(
    (s) => Boolean(s.summary.trim() || s.constructionCallouts.trim() || s.embellishmentCallouts.trim() || s.imageUrl),
  ).length;
  const verifiedCount = sides.filter((s) => s.isVerified).length;

  const persistSides = (next: SideBriefItem[], message?: string) => {
    setSides(next);
    onUpdateArticle({
      ...article,
      sideBriefs: next,
      lastUpdated: new Date().toISOString(),
    });
    if (message) {
      setStatusMessage(message);
      window.setTimeout(() => setStatusMessage(''), 2600);
    }
  };

  const updateLocalSide = (sideKey: SideBriefKey, patch: Partial<SideBriefItem>) => {
    setSides((prev) => prev.map((item) => (item.sideKey === sideKey ? { ...item, ...patch } : item)));
  };

  const handleUploadSideImage = async (sideKey: SideBriefKey, file: File | undefined) => {
    if (!file) return;
    setUploadingSide(sideKey);
    setErrorMessage('');
    try {
      const optimized = await compressImageForUpload(file);
      const uploaded = await uploadArticleMedia(article.id, optimized, 'REFERENCE');
      const next = sides.map((item) =>
        item.sideKey === sideKey ? { ...item, imageUrl: uploaded.url } : item,
      );
      persistSides(next, 'Foto sisi produk berhasil diunggah & tersimpan.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Gagal mengunggah foto sisi.');
    } finally {
      setUploadingSide(null);
      const input = fileInputRefs.current[sideKey];
      if (input) input.value = '';
    }
  };

  const handleAiGenerateSides = async () => {
    setDrafting(true);
    setErrorMessage('');
    setStatusMessage('');
    try {
      const res = await draftProductSpecWithAi({
        scope: 'sides',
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
      const merged = mergeAiSideBriefs(sides, res.result.side_briefs, true);
      persistSides(merged, '✨ Brief teknis 6 sisi berhasil disusun & disimpan oleh AI Gemini!');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Gagal menyusun brief 6 sisi dengan AI.');
    } finally {
      setDrafting(false);
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-3.5 sm:p-4 space-y-3.5 shadow-2xs">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-2.5 border-b border-slate-100">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Camera className="w-4 h-4 text-[#087E79]" />
            <h3 className="font-extrabold text-xs sm:text-sm text-slate-900">
              Brief Teknis Semua Sisi (6 Angle Produksi)
            </h3>
            <span className="px-2 py-0.5 rounded-full bg-teal-50 text-[#087E79] border border-teal-200 text-[10px] font-mono font-bold">
              {filledCount}/6 Terisi · {verifiedCount}/6 Valid
            </span>
          </div>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Panduan visual &amp; callout jahitan/bordir per sisi (Depan, Belakang, Samping Kiri/Kanan, Dalam/Label, Detail/Packaging) — langsung tampil di Tech Pack PDF.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={drafting}
            onClick={() => void handleAiGenerateSides()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {drafting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
            <span>{drafting ? 'Menyusun 6 Sisi…' : 'Isi Brief 6 Sisi (AI Gemini)'}</span>
          </button>
          <button
            type="button"
            onClick={() => persistSides(sides, 'Semua catatan brief 6 sisi tersimpan.')}
            className="inline-flex items-center gap-1 rounded-lg bg-[#087E79] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#066864]"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Simpan Semua Sisi</span>
          </button>
        </div>
      </div>

      {statusMessage && (
        <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] font-semibold text-emerald-700">
          {statusMessage}
        </p>
      )}
      {errorMessage && (
        <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-semibold text-rose-700">
          {errorMessage}
        </p>
      )}

      {/* 6-Side Grid */}
      <div className={`grid grid-cols-1 md:grid-cols-2 ${compact ? 'xl:grid-cols-2' : 'xl:grid-cols-3'} gap-3`}>
        {STANDARD_SIDE_META.map((meta) => {
          const item = sides.find((s) => s.sideKey === meta.sideKey)!;
          const isUploading = uploadingSide === meta.sideKey;
          const sideEmbs = matchEmbellishmentsForSide(article.embroiderySpecs, meta.sideKey);
          return (
            <div
              key={meta.sideKey}
              className={`rounded-xl border p-3 space-y-2.5 transition-colors ${
                item.isVerified
                  ? 'border-emerald-300 bg-emerald-50/20'
                  : 'border-slate-200 bg-slate-50/50'
              }`}
            >
              {/* Side Title & Verify Toggle */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="w-5 h-5 rounded-md bg-[#087E79] text-white font-mono font-extrabold text-[10px] flex items-center justify-center shrink-0">
                    {meta.order}
                  </span>
                  <span className="font-extrabold text-xs text-slate-900 truncate">{item.label}</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const next = sides.map((s) =>
                      s.sideKey === meta.sideKey ? { ...s, isVerified: !s.isVerified } : s,
                    );
                    persistSides(next);
                  }}
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold border shrink-0 transition-colors ${
                    item.isVerified
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-white text-slate-500 border-slate-200 hover:border-[#087E79]'
                  }`}
                  title="Tandai spesifikasi sisi ini sudah final/terverifikasi"
                >
                  {item.isVerified ? <CheckCircle2 className="w-3 h-3" /> : <Circle className="w-3 h-3" />}
                  <span>{item.isVerified ? 'Valid' : 'Draft'}</span>
                </button>
              </div>

              {/* Photo Area */}
              <div className="relative rounded-lg border border-slate-200 bg-white overflow-hidden">
                {item.imageUrl ? (
                  <div className="relative aspect-[4/3] bg-slate-100">
                    <img
                      src={optimizedImageUrl(item.imageUrl, 480)}
                      alt={item.label}
                      className="w-full h-full object-contain"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const next = sides.map((s) =>
                          s.sideKey === meta.sideKey ? { ...s, imageUrl: '' } : s,
                        );
                        persistSides(next);
                      }}
                      className="absolute top-1.5 right-1.5 p-1 rounded-lg bg-rose-600 text-white hover:bg-rose-700 shadow-sm"
                      title="Hapus foto sisi ini"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <div className="aspect-[16/9] flex flex-col items-center justify-center p-3 text-center bg-slate-50/70">
                    <ImageIcon className="w-5 h-5 text-slate-300 mb-1" />
                    <span className="text-[10px] text-slate-400 leading-tight">{meta.hint}</span>
                  </div>
                )}

                {/* Photo Upload / Gallery Picker Controls */}
                <div className="flex flex-wrap items-center gap-1.5 p-2 border-t border-slate-100 bg-white">
                  <input
                    ref={(el) => {
                      fileInputRefs.current[meta.sideKey] = el;
                    }}
                    type="file"
                    accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => void handleUploadSideImage(meta.sideKey, e.target.files?.[0])}
                  />
                  <button
                    type="button"
                    disabled={isUploading}
                    onClick={() => fileInputRefs.current[meta.sideKey]?.click()}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[10px] font-bold text-slate-700 hover:border-[#087E79] hover:text-[#087E79] disabled:opacity-50"
                  >
                    {isUploading ? <Loader2 className="w-3 h-3 animate-spin" /> : <Upload className="w-3 h-3" />}
                    <span>{isUploading ? 'Mengunggah…' : item.imageUrl ? 'Ganti Foto' : 'Upload Foto'}</span>
                  </button>

                  {galleryOptions.length > 0 && (
                    <select
                      aria-label={`Pilih dari galeri untuk ${item.label}`}
                      value={galleryOptions.includes(item.imageUrl || '') ? item.imageUrl : ''}
                      onChange={(e) => {
                        if (!e.target.value) return;
                        const next = sides.map((s) =>
                          s.sideKey === meta.sideKey ? { ...s, imageUrl: e.target.value } : s,
                        );
                        persistSides(next);
                      }}
                      className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[10px] font-semibold text-slate-700"
                    >
                      <option value="">Pilih dari Galeri ({galleryOptions.length})</option>
                      {galleryOptions.map((url, idx) => (
                        <option key={url} value={url}>
                          Foto Galeri #{idx + 1}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>

              {/* Technical Callouts */}
              <div className="space-y-2 text-[11px]">
                <label className="block space-y-0.5">
                  <span className="font-bold text-slate-600 text-[10px]">Visual &amp; Siluet Sisi</span>
                  <textarea
                    rows={2}
                    value={item.summary}
                    onChange={(e) => updateLocalSide(meta.sideKey, { summary: e.target.value })}
                    onBlur={() => persistSides(sides)}
                    placeholder={meta.hint}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] text-slate-900 focus:border-[#087E79] focus:outline-none"
                  />
                </label>

                <label className="block space-y-0.5">
                  <span className="font-bold text-slate-600 text-[10px]">Callout Konstruksi &amp; Jahitan</span>
                  <input
                    type="text"
                    value={item.constructionCallouts}
                    onChange={(e) => updateLocalSide(meta.sideKey, { constructionCallouts: e.target.value })}
                    onBlur={() => persistSides(sides)}
                    placeholder="Contoh: Saku bobok 14cm + bartack sudut, hem overdeck 2.5cm"
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] text-slate-900 focus:border-[#087E79] focus:outline-none"
                  />
                </label>

                <label className="block space-y-0.5">
                  <span className="font-bold text-slate-600 text-[10px]">Callout Bordir / Patch Rubber / Sablon / Label</span>
                  <input
                    type="text"
                    value={item.embellishmentCallouts}
                    onChange={(e) => updateLocalSide(meta.sideKey, { embellishmentCallouts: e.target.value })}
                    onBlur={() => persistSides(sides)}
                    placeholder="Contoh: Bordir logo 3D dada kiri 6×3cm atau Patch Rubber lengan kanan"
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] text-slate-900 focus:border-[#087E79] focus:outline-none"
                  />
                </label>

                {sideEmbs.length > 0 && (
                  <div className="rounded-lg border border-amber-200/80 bg-amber-50/50 p-2 space-y-1">
                    <div className="text-[9px] font-extrabold uppercase tracking-wider text-amber-800">
                      Aplikasi Aktif di Sisi Ini ({sideEmbs.length})
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {sideEmbs.map((emb) => (
                        <span
                          key={emb.id}
                          className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-amber-950"
                        >
                          <span className="font-bold">{emb.technique}:</span>
                          <span>{emb.name}</span>
                          <span className="font-mono text-[9px] text-amber-700">
                            ({emb.widthCm}×{emb.heightCm}cm)
                          </span>
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
