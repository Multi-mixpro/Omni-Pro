/**
 * Product Launch OS 4.0 - Launch Readiness, Marketing Copy & Product Reference Pack
 * Decoupled from Creative Hub: PATEN owns product copy/USP; Creative Hub pulls article references optionally.
 */

import React, { useEffect, useState } from 'react';
import { ArrowUpRight, Check, CheckCircle2, Copy, FileText, Loader2, Plus, Rocket, Sparkles, Tag, Trash2 } from 'lucide-react';
import {
  draftProductSpecWithAi,
  type AiProductSpecDraft,
} from '@/modules/launch/creative/aiRepository';
import { Article } from '../../../types';

interface LaunchPanelProps {
  article: Article;
  onUpdateArticle: (updated: Article) => void;
}

export const LaunchPanel: React.FC<LaunchPanelProps> = ({ article, onUpdateArticle }) => {
  const [copywriting, setCopywriting] = useState(article.copywriting || '');
  const [sellingPoints, setSellingPoints] = useState<string[]>(article.sellingPoints || []);
  const [newPoint, setNewPoint] = useState('');
  const [contentAngles, setContentAngles] = useState<AiProductSpecDraft['content_angles']>(
    article.contentAngles || [],
  );
  const [drafting, setDrafting] = useState(false);
  const [copiedPack, setCopiedPack] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    setCopywriting(article.copywriting || '');
    setSellingPoints(article.sellingPoints || []);
    setContentAngles(article.contentAngles || []);
  }, [article.id, article.lastUpdated]);

  const handleSaveCopy = () => {
    onUpdateArticle({
      ...article,
      copywriting,
      sellingPoints,
      lastUpdated: new Date().toISOString(),
    });
  };

  const handleAddPoint = () => {
    const point = newPoint.trim();
    if (!point) return;
    if (sellingPoints.some((p) => p.trim().toLowerCase() === point.toLowerCase())) {
      setNewPoint('');
      return;
    }
    const updated = [...sellingPoints, point];
    setSellingPoints(updated);
    onUpdateArticle({
      ...article,
      sellingPoints: updated,
      lastUpdated: new Date().toISOString(),
    });
    setNewPoint('');
  };

  const handleRemovePoint = (index: number) => {
    const updated = sellingPoints.filter((_, i) => i !== index);
    setSellingPoints(updated);
    onUpdateArticle({
      ...article,
      sellingPoints: updated,
      lastUpdated: new Date().toISOString(),
    });
  };

  const handleAiGenerateLaunchPack = async () => {
    setDrafting(true);
    setErrorMessage('');
    setStatusMessage('');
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
      const nextCopy = d.copywriting || copywriting;
      const nextPoints = d.selling_points?.length ? d.selling_points : sellingPoints;
      const nextAngles = d.content_angles?.length ? d.content_angles : contentAngles;
      setCopywriting(nextCopy);
      setSellingPoints(nextPoints);
      setContentAngles(nextAngles);
      onUpdateArticle({
        ...article,
        copywriting: nextCopy,
        sellingPoints: nextPoints,
        contentAngles: nextAngles,
        lastUpdated: new Date().toISOString(),
      });
      setStatusMessage(`AI Gemini berhasil menyusun copywriting, ${nextPoints.length} keunggulan produk, dan ${d.content_angles.length} ide sudut konten.`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Gagal menyusun materi peluncuran.');
    } finally {
      setDrafting(false);
    }
  };

  const handleCopyProductSummary = () => {
    const text = [
      `[${article.code}] ${article.name}`,
      article.businessUnit ? `Brand: ${article.businessUnit} · Stage: ${article.stage}` : '',
      article.targetReleaseDate ? `Target Rilis: ${article.targetReleaseDate}` : '',
      article.targetPriceMSRP ? `Harga Retail (MSRP): Rp ${article.targetPriceMSRP.toLocaleString('id-ID')}` : '',
      article.colorways?.length ? `Varian Warna: ${article.colorways.map((c) => c.name).join(', ')}` : '',
      copywriting ? `\nCopywriting Katalog:\n${copywriting}` : '',
      sellingPoints.length ? `\nKey Selling Points:\n${sellingPoints.map((p, i) => `${i + 1}. ${p}`).join('\n')}` : '',
    ]
      .filter(Boolean)
      .join('\n');
    void navigator.clipboard?.writeText(text).then(() => {
      setCopiedPack(true);
      setStatusMessage('Ringkasan produk (USP, Copywriting, Colorway & MSRP) tersalin ke clipboard.');
      window.setTimeout(() => setCopiedPack(false), 2500);
    });
  };

  return (
    <div className="space-y-4 text-xs text-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-2 p-3 bg-slate-50 rounded-xl border border-slate-200">
        <div className="flex items-center gap-2">
          <Rocket className="w-4 h-4 text-[#087E79]" />
          <span className="font-bold text-slate-900">Peluncuran Produk, Copywriting &amp; Referensi Tim Konten</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={drafting}
            onClick={() => void handleAiGenerateLaunchPack()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {drafting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
            <span>{drafting ? 'Menyusun AI…' : 'Draft Copy & USP (AI)'}</span>
          </button>
          <span className="text-[11px] font-mono font-bold text-[#087E79]">
            Rilis: {article.targetReleaseDate || '—'}
          </span>
        </div>
      </div>

      {statusMessage && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] font-semibold text-emerald-800">
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4 shrink-0" /> {statusMessage}
          </span>
        </div>
      )}

      {errorMessage && (
        <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-semibold text-rose-700">
          {errorMessage}
        </p>
      )}

      {/* Copywriting */}
      <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
        <label className="font-bold flex items-center gap-1.5 text-[#087E79]">
          <FileText className="w-4 h-4" />
          <span>Deskripsi Produk &amp; Copywriting Katalog</span>
        </label>
        <textarea
          rows={3}
          value={copywriting}
          onChange={(e) => setCopywriting(e.target.value)}
          onBlur={handleSaveCopy}
          placeholder="Tuliskan deskripsi produk untuk marketplace, website, dan caption launch..."
          className="w-full p-2.5 rounded-lg border border-slate-200 bg-white text-slate-900 focus:outline-none focus:border-[#087E79]"
        />
      </div>

      {/* Key Selling Points */}
      <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-3">
        <h4 className="font-bold flex items-center gap-1.5 text-[#087E79]">
          <Tag className="w-4 h-4" />
          <span>Keunggulan Utama / Key Selling Points</span>
        </h4>

        <div className="space-y-2">
          {sellingPoints.map((pt, idx) => (
            <div
              key={idx}
              className="p-2.5 bg-white rounded-lg border border-slate-200 flex items-center justify-between gap-2"
            >
              <div className="flex items-center gap-2">
                <span className="w-5 h-5 rounded-full bg-teal-100 text-[#087E79] font-bold text-[10px] flex items-center justify-center shrink-0">
                  {idx + 1}
                </span>
                <span className="font-medium text-slate-800">{pt}</span>
              </div>
              <button
                type="button"
                onClick={() => handleRemovePoint(idx)}
                className="text-slate-400 hover:text-rose-600 p-1 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <input
            type="text"
            placeholder="Tambah keunggulan produk baru..."
            value={newPoint}
            onChange={(e) => setNewPoint(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAddPoint();
              }
            }}
            className="flex-1 p-2 rounded-lg border border-slate-200 bg-white text-slate-900 focus:outline-none focus:border-[#087E79]"
          />
          <button
            type="button"
            onClick={handleAddPoint}
            className="px-3 py-2 rounded-lg bg-[#087E79] text-white font-bold flex items-center gap-1 hover:bg-[#066864] transition-colors shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Tambah</span>
          </button>
        </div>
      </div>

      {/* Decoupled Reference Pack for Creative Hub */}
      <div className="p-4 bg-teal-50/50 rounded-xl border border-teal-200 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="font-bold text-teal-950 flex items-center gap-1.5">
              <Rocket className="w-4 h-4 text-[#087E79]" />
              <span>Siap Dirujuk oleh Tim Konten (Creative Hub)</span>
            </h4>
            <p className="text-[11px] text-teal-900/75 mt-0.5">
              Artikel produksi tetap terpisah di PATEN. Saat tim konten siap membuat materi promosi, mereka dapat memilih artikel ini melalui menu <strong>Referensi Artikel PATEN</strong> di form tugas konten (tanpa mengekspos data HPP/BOM).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopyProductSummary}
              className="inline-flex items-center gap-1.5 rounded-lg border border-teal-300 bg-white px-3 py-1.5 text-[11px] font-bold text-teal-800 hover:bg-teal-50"
            >
              {copiedPack ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedPack ? 'Ringkasan Tersalin' : 'Salin USP & Copy'}</span>
            </button>
            <a
              href={`/launch/app/creative?section=work&newTaskArticle=${encodeURIComponent(article.id)}`}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#087E79] px-3.5 py-1.5 text-[11px] font-bold text-white hover:bg-[#066864]"
            >
              <span>Buat Tugas Konten dari Artikel Ini</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>

        {contentAngles.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {contentAngles.map((angle, i) => (
              <div key={i} className="rounded-lg border border-teal-200/80 bg-white p-2.5 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <strong className="text-slate-900 truncate">{angle.title}</strong>
                  <span className="shrink-0 rounded bg-teal-100 px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase text-teal-800">
                    {angle.platform}
                  </span>
                </div>
                <p className="text-[11px] font-semibold text-[#087E79]">Hook: “{angle.hook}”</p>
                <p className="text-[11px] text-slate-600 line-clamp-2">{angle.brief}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
