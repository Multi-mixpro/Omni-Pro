/**
 * Product Launch OS 3.0 - Launch Readiness, Marketing Copy & Creative Hub Content Sync Panel
 */

import React, { useEffect, useState } from 'react';
import { ArrowUpRight, CheckCircle2, FileText, Loader2, Plus, Rocket, Send, Sparkles, Tag, Trash2 } from 'lucide-react';
import {
  draftProductSpecWithAi,
  syncArticleToCreativeWithAi,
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
  const [syncing, setSyncing] = useState(false);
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
      setStatusMessage(`AI Gemini berhasil menyusun copywriting, ${nextPoints.length} keunggulan, dan ${d.content_angles.length} rencana konten.`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Gagal menyusun paket konten launch.');
    } finally {
      setDrafting(false);
    }
  };

  const handleSyncToCreative = async () => {
    setSyncing(true);
    setErrorMessage('');
    setStatusMessage('');
    try {
      const p = article.patternSpecification;
      const embList = (article.embroiderySpecs || [])
        .map((e) => `${e.name || e.code} (${e.technique}, ${e.placement}, ${e.widthCm}×${e.heightCm}cm)`)
        .join('; ');
      const sidesSummary = (article.sideBriefs || [])
        .filter((s) => s.summary?.trim() || s.embellishmentCallouts?.trim())
        .map((s) => `${s.label}: ${s.summary || s.embellishmentCallouts}`)
        .join(' | ');
      const patternSummary = [
        p?.silhouette && `Siluet/Fit: ${p.silhouette}`,
        p?.collarDetail && `Kerah: ${p.collarDetail}`,
        p?.sleeveDetail && `Lengan/Hem: ${p.sleeveDetail}`,
        p?.stitchingSpec && `Jahitan: ${p.stitchingSpec}`,
        p?.pieces?.length ? `Komponen Pola: ${p.pieces.length} panel (${p.pieces.map((x) => x.partName).filter(Boolean).join(', ')})` : '',
        embList ? `Detail Bordir/Sablon: ${embList}` : (p?.embellishmentSpec ? `Aksesori/Sablon: ${p.embellishmentSpec}` : ''),
        sidesSummary ? `Brief Semua Sisi: ${sidesSummary}` : '',
        p?.notes && `Catatan Pola: ${p.notes}`,
      ]
        .filter(Boolean)
        .join('\n');

      const res = await syncArticleToCreativeWithAi({
        article_code: article.code,
        article_name: article.name,
        business_unit: article.businessUnit,
        target_release_date: article.targetReleaseDate,
        copywriting,
        selling_points: sellingPoints,
        pattern_summary: patternSummary,
        content_angles: contentAngles.length ? contentAngles : undefined,
      });

      onUpdateArticle({
        ...article,
        copywriting,
        sellingPoints,
        contentAngles,
        syncedCreativeCampaignId: res.campaign.id,
        syncedCreativeAt: new Date().toISOString(),
        lastUpdated: new Date().toISOString(),
      });

      const skippedInfo = res.tasks_skipped ? ` (${res.tasks_skipped} tugas duplikat dilewati)` : '';
      setStatusMessage(
        `Tersinkron ke Creative Hub! Kampanye "${res.campaign.name}" + ${res.tasks_created} tugas baru siap dieksekusi${skippedInfo}.`,
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Gagal menyinkronkan ke Creative Hub.');
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="space-y-4 text-xs text-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-2 p-3 bg-slate-50 rounded-xl border border-slate-200">
        <div className="flex items-center gap-2">
          <Rocket className="w-4 h-4 text-[#087E79]" />
          <span className="font-bold text-slate-900">Peluncuran Produk, Copywriting &amp; Implementasi Konten</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={drafting}
            onClick={() => void handleAiGenerateLaunchPack()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {drafting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
            <span>{drafting ? 'Menyusun AI…' : 'Draft Copy & Konten (AI)'}</span>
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
          <a
            href="/launch/app/creative?section=campaigns"
            className="inline-flex items-center gap-1 font-bold text-emerald-900 underline"
          >
            Buka Creative Hub <ArrowUpRight className="h-3.5 w-3.5" />
          </a>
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

      {/* Bridge ke Creative Hub: Implementasi Konten */}
      <div className="p-4 bg-indigo-50/60 rounded-xl border border-indigo-200 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="font-bold text-indigo-950 flex items-center gap-1.5">
              <Send className="w-4 h-4 text-indigo-600" />
              <span>Sinkronkan ke Implementasi Konten (Creative Hub)</span>
            </h4>
            <p className="text-[11px] text-indigo-900/75 mt-0.5">
              Otomatis membuat Kampanye Launch &amp; Tugas Produksi Konten (BTS Pola/Bahan, Showcase Fitting Model, Video Launch CTA) di Creative Hub.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {article.syncedCreativeCampaignId && (
              <a
                href="/launch/app/creative?section=campaigns"
                className="inline-flex items-center gap-1 rounded-lg border border-indigo-300 bg-white px-3 py-1.5 text-[11px] font-bold text-indigo-700 hover:bg-indigo-50"
              >
                Lihat di Creative Hub <ArrowUpRight className="w-3.5 h-3.5" />
              </a>
            )}
            <button
              type="button"
              disabled={syncing}
              onClick={() => void handleSyncToCreative()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#087E79] px-3.5 py-2 text-[11px] font-bold text-white hover:bg-[#066864] disabled:opacity-50"
            >
              {syncing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              <span>{syncing ? 'Menyinkronkan…' : 'Kirim ke Creative Hub'}</span>
            </button>
          </div>
        </div>

        {contentAngles.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {contentAngles.map((angle, i) => (
              <div key={i} className="rounded-lg border border-indigo-200/80 bg-white p-2.5 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <strong className="text-slate-900 truncate">{angle.title}</strong>
                  <span className="shrink-0 rounded bg-indigo-100 px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase text-indigo-800">
                    {angle.platform}
                  </span>
                </div>
                <p className="text-[11px] font-semibold text-indigo-700">Hook: “{angle.hook}”</p>
                <p className="text-[11px] text-slate-600 line-clamp-2">{angle.brief}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
