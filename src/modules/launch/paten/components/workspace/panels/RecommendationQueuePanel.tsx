/**
 * Product Launch OS 4.5 - Antrian Rekomendasi AI (Varian Warna, Bordir/Patch Rubber/Sablon, Material Knowledge Tanpa Harga)
 * Semua rekomendasi masuk ke antrian kurasi (Pending -> Terima ke Spek Artikel / Tolak) tanpa memaksa input harga terlebih dahulu.
 */

import React, { useMemo, useState } from 'react';
import {
  Check,
  CheckCheck,
  Layers,
  Loader2,
  Palette,
  RotateCcw,
  Scissors,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { draftProductSpecWithAi } from '@/modules/launch/creative/aiRepository';
import {
  Article,
  ArticleBOMItem,
  ArticleRecommendationItem,
  Colorway,
  EmbroideryArtworkSpec,
  RecommendationKind,
  RecommendationStatus,
  SideBriefKey,
} from '../../../types';
import { mergeAiSideBriefs, normalizeSideBriefs } from '../../shared/AllSideBriefSection';

interface RecommendationQueuePanelProps {
  article: Article;
  onUpdateArticle: (updated: Article) => void;
}

const KIND_META: Record<
  RecommendationKind,
  { label: string; badgeClass: string; icon: React.ComponentType<{ className?: string }> }
> = {
  colorway: {
    label: 'Varian Warna',
    badgeClass: 'bg-violet-50 text-violet-800 border-violet-200',
    icon: Palette,
  },
  embellishment: {
    label: 'Bordir / Patch / Sablon',
    badgeClass: 'bg-amber-50 text-amber-900 border-amber-200',
    icon: Scissors,
  },
  material: {
    label: 'Material & Aksesoris',
    badgeClass: 'bg-teal-50 text-[#087E79] border-teal-200',
    icon: Layers,
  },
};

const SIDE_LABELS: Record<SideBriefKey, string> = {
  front: 'Depan (Front)',
  back: 'Belakang (Back)',
  left_side: 'Samping / Lengan Kiri',
  right_side: 'Samping / Lengan Kanan',
  inside: 'Bagian Dalam / Label',
  detail_packaging: 'Detail Trims & Packaging',
};

const MATERIAL_GROUP_LABELS: Record<string, string> = {
  main_fabric: 'Kain Utama',
  lining: 'Furing / Lining',
  interlining: 'Interlining / Kain Keras',
  rib: 'Rib / Knit',
  zipper: 'Zipper / Resleting',
  button: 'Kancing / Snap',
  thread: 'Benang Jahit',
  label: 'Label (Main/Size/Care)',
  packaging: 'Packaging / Hangtag',
  accessory: 'Aksesoris / Stopper / Bisban',
};

export function inferSideKeyFromPlacement(placement: string, explicit?: SideBriefKey): SideBriefKey {
  if (explicit) return explicit;
  const text = (placement || '').toLowerCase();
  if (/lengan kanan|samping kanan|side kanan|right sleeve|right side|kanan/.test(text) && !/dada kanan/.test(text)) {
    return 'right_side';
  }
  if (/lengan kiri|samping kiri|side kiri|left sleeve|left side/.test(text)) {
    return 'left_side';
  }
  if (/punggung|belakang|back|yoke belakang/.test(text)) {
    return 'back';
  }
  if (/dalam|inside|furing|leher dalam|neck tape|care label|main label/.test(text)) {
    return 'inside';
  }
  if (/hangtag|polybag|packaging|zipper pull|stopper|detail/.test(text)) {
    return 'detail_packaging';
  }
  return 'front';
}

export const RecommendationQueuePanel: React.FC<RecommendationQueuePanelProps> = ({
  article,
  onUpdateArticle,
}) => {
  const [kindFilter, setKindFilter] = useState<'all' | RecommendationKind>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | RecommendationStatus>('pending');
  const [generating, setGenerating] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const queue = article.aiRecommendations ?? [];

  const counts = useMemo(() => {
    const pending = queue.filter((i) => i.status === 'pending');
    return {
      total: queue.length,
      pending: pending.length,
      accepted: queue.filter((i) => i.status === 'accepted').length,
      rejected: queue.filter((i) => i.status === 'rejected').length,
      pendingColor: pending.filter((i) => i.kind === 'colorway').length,
      pendingEmb: pending.filter((i) => i.kind === 'embellishment').length,
      pendingMat: pending.filter((i) => i.kind === 'material').length,
    };
  }, [queue]);

  const visibleItems = useMemo(() => {
    return queue.filter((item) => {
      if (kindFilter !== 'all' && item.kind !== kindFilter) return false;
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      return true;
    });
  }, [queue, kindFilter, statusFilter]);

  const handleGenerateRecommendations = async () => {
    setGenerating(true);
    setNotice('');
    setError('');
    try {
      const res = await draftProductSpecWithAi({
        scope: 'recommendations',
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
      const now = new Date().toISOString();
      const existingTitles = new Set(queue.map((q) => `${q.kind}:${q.title.trim().toLowerCase()}`));
      const existingColors = new Set((article.colorways ?? []).map((c) => c.name.trim().toLowerCase()));
      const existingEmbs = new Set((article.embroiderySpecs ?? []).map((e) => `${e.name}:${e.placement}`.toLowerCase()));
      const existingMats = new Set((article.materials ?? []).map((m) => `${m.materialName}:${m.usageArea}`.toLowerCase()));

      const additions: ArticleRecommendationItem[] = [];

      // 1. Rekomendasi Varian Warna (solid & 2-tone)
      for (const [idx, c] of (d.recommended_colorways ?? []).entries()) {
        const title = (c.name || '').trim();
        if (!title) continue;
        if (existingColors.has(title.toLowerCase()) || existingTitles.has(`colorway:${title.toLowerCase()}`)) continue;
        existingTitles.add(`colorway:${title.toLowerCase()}`);
        additions.push({
          id: crypto.randomUUID(),
          kind: 'colorway',
          status: 'pending',
          createdAt: now,
          source: 'gemini_ai',
          title,
          rationale: c.rationale || c.combo_parts_note || 'Rekomendasi varian warna komersial berdasarkan kategori & target user.',
          colorwayPayload: {
            code: (c.code || `CW-${idx + 1}`).toUpperCase().slice(0, 10),
            name: title,
            hex: /^#[0-9a-f]{6}$/i.test(c.hex || '') ? c.hex : '#1E293B',
            secondaryHex: c.secondary_hex && /^#[0-9a-f]{6}$/i.test(c.secondary_hex) ? c.secondary_hex : undefined,
            comboPartsNote: c.combo_parts_note || undefined,
          },
        });
      }

      // 2. Rekomendasi Bordir Kanan/Kiri, Patch Rubber/PVC, Woven Patch & Sablon (TANPA paksa harga!)
      for (const [idx, e] of (d.embroidery_specs ?? []).entries()) {
        const title = `${e.name || `Aplikasi #${idx + 1}`} — ${e.placement || 'Depan'}`.trim();
        const dedupKey = `${e.name}:${e.placement}`.toLowerCase();
        if (existingEmbs.has(dedupKey) || existingTitles.has(`embellishment:${title.toLowerCase()}`)) continue;
        existingTitles.add(`embellishment:${title.toLowerCase()}`);
        const sideKey = inferSideKeyFromPlacement(e.placement, e.side_key);
        additions.push({
          id: crypto.randomUUID(),
          kind: 'embellishment',
          status: 'pending',
          createdAt: now,
          source: 'gemini_ai',
          title,
          rationale: e.production_notes || `${e.technique} · ${e.width_cm}×${e.height_cm} cm di ${e.placement}`,
          sideKey,
          embellishmentPayload: {
            code: e.code || `EMB-${String(idx + 1).padStart(2, '0')}`,
            name: e.name || `Aplikasi #${idx + 1}`,
            technique: e.technique,
            placement: e.placement || SIDE_LABELS[sideKey],
            positionAnchor: e.position_anchor || '',
            widthCm: Number(e.width_cm) || 8,
            heightCm: Number(e.height_cm) || 4,
            stitchOrMesh: e.stitch_or_mesh || '',
            threadOrInkSpec: e.thread_or_ink_spec || '',
            backingSpec: e.backing_spec || '',
            estimatedCostIdr: 0, // Sengaja 0 agar harga diinput saat fase costing saja
            productionNotes: e.production_notes || '',
          },
        });
      }

      // 3. Rekomendasi Material & Aksesoris Knowledge (TANPA HARGA DULU)
      for (const m of d.recommended_materials ?? []) {
        const title = `${m.material_name} (${m.usage_area})`.trim();
        const dedupKey = `${m.material_name}:${m.usage_area}`.toLowerCase();
        if (!m.material_name || existingMats.has(dedupKey) || existingTitles.has(`material:${title.toLowerCase()}`)) {
          continue;
        }
        existingTitles.add(`material:${title.toLowerCase()}`);
        additions.push({
          id: crypto.randomUUID(),
          kind: 'material',
          status: 'pending',
          createdAt: now,
          source: 'gemini_ai',
          title,
          rationale: m.technical_note || `${m.composition} · ${m.gsm_or_weight} · ${m.handfeel_or_finish}`,
          materialPayload: {
            materialName: m.material_name,
            group: m.group,
            usageArea: m.usage_area,
            composition: m.composition,
            gsmOrWeight: m.gsm_or_weight,
            handfeelOrFinish: m.handfeel_or_finish,
            widthSpec: m.width_spec,
            netConsumption: Number(m.net_consumption) || 1,
            consumptionUnit: m.consumption_unit || 'meter',
            wastePercent: Number(m.waste_percent) || 3,
            shrinkageNote: m.shrinkage_note || '',
            technicalNote: m.technical_note || '',
          },
        });
      }

      // Sekaligus isi brief 6 sisi yang masih kosong (tidak menimpa sisi yang sudah diisi manual)
      const nextSideBriefs = d.side_briefs?.length
        ? mergeAiSideBriefs(article.sideBriefs, d.side_briefs, false)
        : article.sideBriefs;

      if (additions.length === 0) {
        setNotice('Semua rekomendasi AI untuk artikel ini sudah masuk antrian atau sudah diterapkan.');
      } else {
        onUpdateArticle({
          ...article,
          aiRecommendations: [...additions, ...queue],
          sideBriefs: nextSideBriefs,
          lastUpdated: now,
        });
        setStatusFilter('pending');
        setNotice(
          `✨ ${additions.length} rekomendasi baru masuk ke Antrian (${additions.filter((a) => a.kind === 'colorway').length} Warna, ${additions.filter((a) => a.kind === 'embellishment').length} Bordir/Patch/Sablon, ${additions.filter((a) => a.kind === 'material').length} Material Knowledge tanpa harga). Silakan review & terima yang sesuai!`,
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuat antrian rekomendasi dengan AI Gemini.');
    } finally {
      setGenerating(false);
    }
  };

  const applyRecommendationItems = (targetIds: Set<string>) => {
    const now = new Date().toISOString();
    let nextColors = [...(article.colorways ?? [])];
    let nextEmbs = [...(article.embroiderySpecs ?? [])];
    let nextMats = [...(article.materials ?? [])];
    let nextSides = normalizeSideBriefs(article.sideBriefs);

    const existingColorNames = new Set(nextColors.map((c) => c.name.trim().toLowerCase()));
    const existingEmbKeys = new Set(nextEmbs.map((e) => `${e.name}:${e.placement}`.toLowerCase()));
    const existingMatKeys = new Set(nextMats.map((m) => `${m.materialName}:${m.usageArea}`.toLowerCase()));

    let appliedCount = 0;

    const nextQueue = queue.map((item) => {
      if (!targetIds.has(item.id) || item.status === 'accepted') return item;

      if (item.kind === 'colorway' && item.colorwayPayload) {
        const cp = item.colorwayPayload;
        if (!existingColorNames.has(cp.name.trim().toLowerCase())) {
          existingColorNames.add(cp.name.trim().toLowerCase());
          const newCw: Colorway = {
            id: crypto.randomUUID(),
            code: cp.code,
            name: cp.name,
            hex: cp.hex,
            secondaryHex: cp.secondaryHex,
            comboPartsNote: cp.comboPartsNote,
            pantone: cp.pantone,
            isSampleColor: nextColors.length === 0,
          };
          nextColors = [...nextColors, newCw];
        }
        appliedCount += 1;
        return { ...item, status: 'accepted' as const };
      }

      if (item.kind === 'embellishment' && item.embellishmentPayload) {
        const ep = item.embellishmentPayload;
        const key = `${ep.name}:${ep.placement}`.toLowerCase();
        if (!existingEmbKeys.has(key)) {
          existingEmbKeys.add(key);
          const newEmb: EmbroideryArtworkSpec = {
            ...ep,
            id: crypto.randomUUID(),
            estimatedCostIdr: 0, // Harga menyusul saat fase Costing
          };
          nextEmbs = [...nextEmbs, newEmb];

          // Sinkronkan callout langsung ke sisi yang sesuai di Tampak 6 Sisi!
          const sideKey = inferSideKeyFromPlacement(ep.placement, item.sideKey);
          const calloutText = `[${ep.technique}] ${ep.name} (${ep.widthCm}×${ep.heightCm} cm · ${ep.placement})`;
          nextSides = nextSides.map((s) => {
            if (s.sideKey !== sideKey) return s;
            if (s.embellishmentCallouts.toLowerCase().includes(ep.name.toLowerCase())) return s;
            return {
              ...s,
              embellishmentCallouts: s.embellishmentCallouts.trim()
                ? `${s.embellishmentCallouts.trim()}; ${calloutText}`
                : calloutText,
            };
          });
        }
        appliedCount += 1;
        return { ...item, status: 'accepted' as const };
      }

      if (item.kind === 'material' && item.materialPayload) {
        const mp = item.materialPayload;
        const key = `${mp.materialName}:${mp.usageArea}`.toLowerCase();
        if (!existingMatKeys.has(key)) {
          existingMatKeys.add(key);
          const gross = Number((mp.netConsumption * (1 + (mp.wastePercent || 0) / 100)).toFixed(2));
          const newBom: ArticleBOMItem = {
            id: crypto.randomUUID(),
            materialId: `ai-mat-${crypto.randomUUID().slice(0, 8)}`,
            materialName: mp.materialName,
            group: mp.group,
            usageArea: mp.usageArea,
            supplierId: '',
            supplierName: 'Riset Supplier (Harga Belum Diinput)',
            netConsumption: mp.netConsumption,
            consumptionUnit: mp.consumptionUnit || 'meter',
            wastePercent: mp.wastePercent || 3,
            grossConsumption: gross,
            effectiveUnitPrice: 0,
            priceSourceStatus: 'Manual',
            costPerProduct: 0,
            isCustomPrice: false,
            composition: mp.composition,
            gsmOrWeight: mp.gsmOrWeight,
            handfeelOrFinish: mp.handfeelOrFinish,
            widthSpec: mp.widthSpec,
            shrinkageNote: mp.shrinkageNote,
            technicalNote: mp.technicalNote,
          };
          nextMats = [...nextMats, newBom];
        }
        appliedCount += 1;
        return { ...item, status: 'accepted' as const };
      }

      return item;
    });

    onUpdateArticle({
      ...article,
      colorways: nextColors,
      embroiderySpecs: nextEmbs,
      materials: nextMats,
      sideBriefs: nextSides,
      aiRecommendations: nextQueue,
      lastUpdated: now,
    });
    if (appliedCount > 0) {
      setNotice(`✓ ${appliedCount} rekomendasi diterima dan masuk ke spesifikasi artikel (tanpa mengisi harga).`);
    }
  };

  const handleSetStatus = (id: string, status: RecommendationStatus) => {
    onUpdateArticle({
      ...article,
      aiRecommendations: queue.map((item) => (item.id === id ? { ...item, status } : item)),
      lastUpdated: new Date().toISOString(),
    });
  };

  const handleClearRejected = () => {
    onUpdateArticle({
      ...article,
      aiRecommendations: queue.filter((item) => item.status !== 'rejected'),
      lastUpdated: new Date().toISOString(),
    });
  };

  const visiblePendingIds = useMemo(
    () => new Set(visibleItems.filter((i) => i.status === 'pending').map((i) => i.id)),
    [visibleItems],
  );

  return (
    <div className="space-y-3 text-xs text-slate-900">
      {/* Header Banner */}
      <div className="rounded-2xl border border-indigo-200 bg-gradient-to-br from-indigo-50/80 via-white to-teal-50/60 p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Sparkles className="w-4 h-4 text-indigo-600" />
              <h3 className="font-extrabold text-xs sm:text-sm text-slate-900">
                Antrian Rekomendasi AI — Warna, Bordir/Patch/Sablon &amp; Material Knowledge
              </h3>
              {counts.pending > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-indigo-600 text-white text-[10px] font-mono font-bold">
                  {counts.pending} Pending
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-600 mt-0.5">
              AI menyusun kandidat varian warna, aplikasi grafis (bordir kanan/kiri, patch rubber/PVC, woven patch, sablon), serta detail kain &amp; aksesoris <strong>tanpa mengisi harga dulu</strong>. Kurasi dan klik <strong>Terima</strong> untuk memasukkan ke spek artikel &amp; Tampak 6 Sisi.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={generating}
              onClick={() => void handleGenerateRecommendations()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-[11px] font-bold text-white shadow-xs hover:bg-indigo-700 disabled:opacity-50"
            >
              {generating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              <span>{generating ? 'Meriset Rekomendasi…' : 'Generate Rekomendasi AI ke Antrian'}</span>
            </button>
          </div>
        </div>

        {/* Summary Counters */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <div className="rounded-xl border border-violet-200/80 bg-white/90 px-3 py-2">
            <div className="text-[10px] font-bold uppercase text-violet-600">Varian Warna</div>
            <div className="font-mono text-sm font-black text-slate-900 mt-0.5">
              {counts.pendingColor} <span className="text-[10px] font-medium text-slate-500">antrian</span>
            </div>
          </div>
          <div className="rounded-xl border border-amber-200/80 bg-white/90 px-3 py-2">
            <div className="text-[10px] font-bold uppercase text-amber-700">Bordir / Patch / Sablon</div>
            <div className="font-mono text-sm font-black text-slate-900 mt-0.5">
              {counts.pendingEmb} <span className="text-[10px] font-medium text-slate-500">antrian</span>
            </div>
          </div>
          <div className="rounded-xl border border-teal-200/80 bg-white/90 px-3 py-2">
            <div className="text-[10px] font-bold uppercase text-[#087E79]">Material Knowledge</div>
            <div className="font-mono text-sm font-black text-slate-900 mt-0.5">
              {counts.pendingMat} <span className="text-[10px] font-medium text-slate-500">antrian (Rp 0)</span>
            </div>
          </div>
          <div className="rounded-xl border border-emerald-200/80 bg-white/90 px-3 py-2">
            <div className="text-[10px] font-bold uppercase text-emerald-700">Sudah Diterima</div>
            <div className="font-mono text-sm font-black text-emerald-700 mt-0.5">
              {counts.accepted} <span className="text-[10px] font-medium text-slate-500">masuk spek</span>
            </div>
          </div>
        </div>
      </div>

      {notice && (
        <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] font-semibold text-emerald-800">
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-semibold text-rose-700">
          {error}
        </p>
      )}

      {/* Filter Bar + Bulk Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ['all', `Semua (${queue.length})`],
              ['colorway', 'Varian Warna'],
              ['embellishment', 'Bordir / Patch / Sablon'],
              ['material', 'Material & Aksesoris'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setKindFilter(key)}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors ${
                kindFilter === key
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ['pending', `Pending (${counts.pending})`],
              ['accepted', `Diterima (${counts.accepted})`],
              ['rejected', `Ditolak (${counts.rejected})`],
              ['all', 'Semua Status'],
            ] as const
          ).map(([st, label]) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`rounded-lg border px-2 py-1 text-[10px] font-bold transition-colors ${
                statusFilter === st
                  ? 'border-indigo-600 bg-indigo-50 text-indigo-800'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {label}
            </button>
          ))}

          {visiblePendingIds.size > 0 && (
            <button
              type="button"
              onClick={() => applyRecommendationItems(visiblePendingIds)}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[10px] font-bold text-white hover:bg-emerald-700"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              <span>Terima Semua ({visiblePendingIds.size})</span>
            </button>
          )}
          {counts.rejected > 0 && statusFilter === 'rejected' && (
            <button
              type="button"
              onClick={handleClearRejected}
              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-[10px] font-bold text-rose-700 hover:bg-rose-100"
            >
              <Trash2 className="w-3 h-3" /> Bersihkan Ditolak
            </button>
          )}
        </div>
      </div>

      {/* Queue Cards */}
      {visibleItems.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 p-7 text-center space-y-2">
          <Sparkles className="w-6 h-6 text-indigo-400 mx-auto" />
          <p className="font-bold text-slate-800 text-xs">
            {queue.length === 0
              ? 'Antrian rekomendasi artikel masih kosong.'
              : 'Tidak ada rekomendasi pada filter kategori/status ini.'}
          </p>
          <p className="text-[11px] text-slate-500 max-w-md mx-auto">
            Klik <strong>Generate Rekomendasi AI ke Antrian</strong> di atas untuk mendapatkan paket rekomendasi varian warna, posisi bordir/patch rubber/sablon kiri-kanan, serta detail material &amp; aksesoris tanpa input harga.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {visibleItems.map((item) => {
            const meta = KIND_META[item.kind];
            const Icon = meta.icon;
            const cp = item.colorwayPayload;
            const ep = item.embellishmentPayload;
            const mp = item.materialPayload;
            const sideKey = item.sideKey || (ep ? inferSideKeyFromPlacement(ep.placement) : undefined);

            return (
              <div
                key={item.id}
                className={`rounded-xl border p-3 space-y-2 transition-colors ${
                  item.status === 'accepted'
                    ? 'border-emerald-200 bg-emerald-50/30'
                    : item.status === 'rejected'
                      ? 'border-slate-200 bg-slate-50/70 opacity-70'
                      : 'border-slate-200 bg-white hover:border-indigo-300'
                }`}
              >
                {/* Top Badges */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-bold ${meta.badgeClass}`}>
                      <Icon className="w-3 h-3" />
                      {meta.label}
                    </span>
                    {sideKey && (
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                        Sisi: {SIDE_LABELS[sideKey]}
                      </span>
                    )}
                    {item.kind === 'material' && (
                      <span className="rounded-md bg-amber-50 border border-amber-200 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                        Tanpa Harga (Riset Material)
                      </span>
                    )}
                  </div>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[9px] font-extrabold uppercase ${
                      item.status === 'accepted'
                        ? 'bg-emerald-600 text-white'
                        : item.status === 'rejected'
                          ? 'bg-slate-300 text-slate-700'
                          : 'bg-indigo-100 text-indigo-800'
                    }`}
                  >
                    {item.status === 'accepted' ? 'Diterima' : item.status === 'rejected' ? 'Ditolak' : 'Pending'}
                  </span>
                </div>

                {/* Payload Preview */}
                {item.kind === 'colorway' && cp && (
                  <div className="flex items-start gap-3">
                    <div
                      className="w-11 h-11 rounded-xl border border-slate-200 shrink-0 shadow-inner"
                      style={{
                        background: cp.secondaryHex
                          ? `linear-gradient(135deg, ${cp.hex} 50%, ${cp.secondaryHex} 50%)`
                          : cp.hex,
                      }}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-extrabold text-xs text-slate-900">{cp.name}</span>
                        <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                          {cp.code}
                        </span>
                        <span className="font-mono text-[10px] text-slate-500">
                          {cp.hex}{cp.secondaryHex ? ` + ${cp.secondaryHex}` : ''}
                        </span>
                      </div>
                      {cp.comboPartsNote && (
                        <p className="text-[11px] font-semibold text-slate-700 mt-0.5">{cp.comboPartsNote}</p>
                      )}
                      {item.rationale && item.rationale !== cp.comboPartsNote && (
                        <p className="text-[10px] text-slate-500 mt-0.5">{item.rationale}</p>
                      )}
                    </div>
                  </div>
                )}

                {item.kind === 'embellishment' && ep && (
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-extrabold text-xs text-slate-900">{ep.name}</span>
                      <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">
                        {ep.technique}
                      </span>
                      <span className="font-mono text-[10px] font-bold text-slate-600">
                        {ep.widthCm} × {ep.heightCm} cm
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-[10px] text-slate-600 bg-slate-50 rounded-lg p-2">
                      <div><strong>Posisi:</strong> {ep.placement}</div>
                      {ep.positionAnchor && <div><strong>Anchor:</strong> {ep.positionAnchor}</div>}
                      {ep.stitchOrMesh && <div><strong>Stitch / Mesh:</strong> {ep.stitchOrMesh}</div>}
                      {ep.threadOrInkSpec && <div><strong>Benang / Bahan:</strong> {ep.threadOrInkSpec}</div>}
                      {ep.backingSpec && <div className="sm:col-span-2"><strong>Backing / Stabilizer:</strong> {ep.backingSpec}</div>}
                    </div>
                    {ep.productionNotes && (
                      <p className="text-[10px] text-slate-500">{ep.productionNotes}</p>
                    )}
                  </div>
                )}

                {item.kind === 'material' && mp && (
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-extrabold text-xs text-slate-900">{mp.materialName}</span>
                      <span className="rounded bg-teal-50 border border-teal-200 px-1.5 py-0.5 text-[10px] font-bold text-[#087E79]">
                        {MATERIAL_GROUP_LABELS[mp.group] || mp.group}
                      </span>
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                        Area: {mp.usageArea}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-1 text-[10px] text-slate-600 bg-slate-50 rounded-lg p-2">
                      <div><strong>Komposisi:</strong> {mp.composition || '—'}</div>
                      <div><strong>GSM / Berat:</strong> {mp.gsmOrWeight || '—'}</div>
                      <div><strong>Handfeel / Finish:</strong> {mp.handfeelOrFinish || '—'}</div>
                      <div><strong>Lebar / Dimensi:</strong> {mp.widthSpec || '—'}</div>
                      <div>
                        <strong>Pemakaian / pcs:</strong> {mp.netConsumption} {mp.consumptionUnit} (waste {mp.wastePercent}%)
                      </div>
                      {mp.shrinkageNote && <div><strong>Susut:</strong> {mp.shrinkageNote}</div>}
                    </div>
                    {mp.technicalNote && <p className="text-[10px] text-slate-500">{mp.technicalNote}</p>}
                  </div>
                )}

                {/* Action Footer */}
                <div className="flex items-center justify-end gap-1.5 pt-1 border-t border-slate-100">
                  {item.status === 'pending' && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleSetStatus(item.id, 'rejected')}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[10px] font-bold text-slate-600 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700"
                      >
                        <X className="w-3 h-3" /> Tolak
                      </button>
                      <button
                        type="button"
                        onClick={() => applyRecommendationItems(new Set([item.id]))}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#087E79] px-3 py-1 text-[10px] font-bold text-white hover:bg-[#066864]"
                      >
                        <Check className="w-3 h-3" /> Terima → Masuk Spek
                      </button>
                    </>
                  )}
                  {item.status === 'rejected' && (
                    <button
                      type="button"
                      onClick={() => handleSetStatus(item.id, 'pending')}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[10px] font-bold text-slate-700 hover:bg-slate-100"
                    >
                      <RotateCcw className="w-3 h-3" /> Kembalikan ke Antrian
                    </button>
                  )}
                  {item.status === 'accepted' && (
                    <span className="text-[10px] font-semibold text-emerald-700">
                      ✓ Sudah diterapkan ke spesifikasi artikel
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
