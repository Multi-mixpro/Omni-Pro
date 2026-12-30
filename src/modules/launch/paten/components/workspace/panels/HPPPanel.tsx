/**
 * Product Launch OS 4.0 - Workspace Panel: HPP, Net Margin Marketplace, BEP & Gemini Pricing Advisor
 */

import React, { useEffect, useState } from 'react';
import {
  Check,
  Loader2,
  Lock,
  Plus,
  Save,
  Sparkles,
  Unlock,
} from 'lucide-react';
import { draftProductSpecWithAi } from '@/modules/launch/creative/aiRepository';
import { Article, CostComponent, ServiceMaster } from '../../../types';
import { formatIDR, calculateBOMTotal, calculateHPP } from '../../../utils/calculations';
import { ConfirmDeleteButton } from '../../shared/ConfirmDeleteButton';

interface HPPPanelProps {
  article: Article;
  masterServices: ServiceMaster[];
  onUpdateArticle: (updated: Article) => void;
}

const COST_PRESETS: Array<{ name: string; category: CostComponent['category']; amount: number }> = [
  { name: 'CMT Potong, Jahit & Finishing', category: 'CMT & Service', amount: 32000 },
  { name: 'Hangtag 350gsm + Frosted Polybag', category: 'Packaging & Logistics', amount: 6500 },
  { name: 'QC, Steam & Packing', category: 'CMT & Service', amount: 4500 },
  { name: 'Woven Neck Label + Care Label', category: 'CMT & Service', amount: 3500 },
];

export const HPPPanel: React.FC<HPPPanelProps> = ({
  article,
  masterServices,
  onUpdateArticle,
}) => {
  const [msrp, setMsrp] = useState(article.targetPriceMSRP ?? 0);
  const [targetHppInput, setTargetHppInput] = useState(article.targetHPP ?? 0);
  const [channelFeePercent, setChannelFeePercent] = useState(article.priceSimulation?.channelFeePercent ?? 12);
  const [discountBufferPercent, setDiscountBufferPercent] = useState(article.priceSimulation?.discountBufferPercent ?? 10);
  const [showAddCmtModal, setShowAddCmtModal] = useState(false);
  const [selectedServiceId, setSelectedServiceId] = useState(masterServices[0]?.id || '__custom__');
  const [customName, setCustomName] = useState('');
  const [customCategory, setCustomCategory] = useState<CostComponent['category']>('CMT & Service');
  const [customAmount, setCustomAmount] = useState(masterServices[0]?.defaultRate ?? 25000);
  const [savedFlag, setSavedFlag] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiMessage, setAiMessage] = useState('');
  const [aiError, setAiError] = useState('');

  useEffect(() => {
    setMsrp(article.targetPriceMSRP ?? 0);
    setTargetHppInput(article.targetHPP ?? 0);
    setChannelFeePercent(article.priceSimulation?.channelFeePercent ?? 12);
    setDiscountBufferPercent(article.priceSimulation?.discountBufferPercent ?? 10);
  }, [article.id, article.targetPriceMSRP, article.targetHPP, article.priceSimulation?.channelFeePercent, article.priceSimulation?.discountBufferPercent]);

  const bomTotal = calculateBOMTotal(article.materials || []);
  const currentHPP = calculateHPP(article);
  const grossProfit = msrp - currentHPP;
  const marginPercent = msrp > 0 ? Number(((grossProfit / msrp) * 100).toFixed(1)) : 0;

  // Net margin after Indonesian marketplace fees (Shopee/TikTok admin + voucher/discount buffer)
  const marketplaceFeeRp = Math.round((msrp * channelFeePercent) / 100);
  const discountBufferRp = Math.round((msrp * discountBufferPercent) / 100);
  const netRevenuePerUnit = Math.max(0, msrp - marketplaceFeeRp - discountBufferRp);
  const netProfitPerUnit = netRevenuePerUnit - currentHPP;
  const netMarginPercent = msrp > 0 ? Number(((netProfitPerUnit / msrp) * 100).toFixed(1)) : 0;
  const wholesalePrice = Math.round(msrp * 0.55);
  const resellerPrice = Math.round(msrp * 0.70);
  const activeScenario = article.scenarios?.find((s) => s.isSelectedPlan) ?? article.scenarios?.[0];
  const plannedQty = activeScenario?.totalQty || 100;
  const totalCapital = plannedQty * currentHPP;
  const bepUnits = netProfitPerUnit > 0 ? Math.ceil(totalCapital / Math.max(1, netRevenuePerUnit)) : 0;

  const handleAddCMT = () => {
    const srv = selectedServiceId !== '__custom__'
      ? masterServices.find((s) => s.id === selectedServiceId)
      : undefined;
    const finalName = srv ? srv.name : customName.trim();
    if (!finalName) return;

    const newComp: CostComponent = {
      id: crypto.randomUUID(),
      name: finalName,
      category: srv ? 'CMT & Service' : customCategory,
      calculationMethod: srv?.calculationMethod || 'per_unit',
      amount: Math.max(0, Number(customAmount) || 0),
      isIncluded: true,
      isCustom: !srv,
    };

    const updatedComps = [...(article.costComponents || []), newComp];
    onUpdateArticle({
      ...article,
      costComponents: updatedComps,
      calculatedHPP: calculateHPP({ ...article, costComponents: updatedComps }),
      lastUpdated: new Date().toISOString(),
    });

    setCustomName('');
    setShowAddCmtModal(false);
  };

  const handleQuickPreset = (preset: { name: string; category: CostComponent['category']; amount: number }) => {
    const exists = (article.costComponents || []).some((c) => c.name.toLowerCase() === preset.name.toLowerCase());
    if (exists) return;
    const updatedComps: CostComponent[] = [
      ...(article.costComponents || []),
      {
        id: crypto.randomUUID(),
        name: preset.name,
        category: preset.category,
        calculationMethod: 'per_unit',
        amount: preset.amount,
        isIncluded: true,
        isCustom: true,
      },
    ];
    onUpdateArticle({
      ...article,
      costComponents: updatedComps,
      calculatedHPP: calculateHPP({ ...article, costComponents: updatedComps }),
      lastUpdated: new Date().toISOString(),
    });
  };

  const handleToggleComponent = (compId: string) => {
    const updated = (article.costComponents || []).map((c) =>
      c.id === compId ? { ...c, isIncluded: !c.isIncluded } : c
    );
    onUpdateArticle({
      ...article,
      costComponents: updated,
      calculatedHPP: calculateHPP({ ...article, costComponents: updated }),
      lastUpdated: new Date().toISOString(),
    });
  };

  const handleRemoveComponent = (compId: string) => {
    const updated = (article.costComponents || []).filter((c) => c.id !== compId);
    onUpdateArticle({
      ...article,
      costComponents: updated,
      calculatedHPP: calculateHPP({ ...article, costComponents: updated }),
      lastUpdated: new Date().toISOString(),
    });
  };

  const handleLockHPP = () => {
    onUpdateArticle({
      ...article,
      costConfidence: 'Locked - Production',
      calculatedHPP: currentHPP,
      lastUpdated: new Date().toISOString(),
    });
  };

  const handleUnlockHPP = () => {
    onUpdateArticle({
      ...article,
      costConfidence: 'Medium - Quoted',
      lastUpdated: new Date().toISOString(),
    });
  };

  const handleSavePricing = () => {
    const nextMsrp = Math.max(0, Number(msrp) || 0);
    const nextTargetHpp = Math.max(0, Number(targetHppInput) || 0);
    const projectedMargin = nextMsrp > 0
      ? Number((((nextMsrp - currentHPP) / nextMsrp) * 100).toFixed(1))
      : 0;
    onUpdateArticle({
      ...article,
      targetHPP: nextTargetHpp,
      targetPriceMSRP: nextMsrp,
      priceSimulation: {
        ...article.priceSimulation,
        sellingChannel: article.priceSimulation?.sellingChannel || 'E-Commerce, TikTok Shop & Retail',
        channelFeePercent,
        discountBufferPercent,
        targetMarginPercent: projectedMargin,
        suggestedMSRP: nextMsrp,
        wholesalePrice: Math.round(nextMsrp * 0.55),
        resellerPrice: Math.round(nextMsrp * 0.70),
        projectedGrossMarginPercent: projectedMargin,
        breakEvenQuantity: bepUnits,
      },
      calculatedHPP: currentHPP,
      lastUpdated: new Date().toISOString(),
    });
    setSavedFlag(true);
    window.setTimeout(() => setSavedFlag(false), 2000);
  };

  const handleAiEstimatePricing = async () => {
    setAiBusy(true);
    setAiMessage('');
    setAiError('');
    try {
      const res = await draftProductSpecWithAi({
        scope: 'pricing',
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
      const existingNames = new Set((article.costComponents || []).map((c) => c.name.toLowerCase()));
      const aiComps: CostComponent[] = (d.recommended_cost_components || [])
        .filter((c) => c.name && c.amount > 0 && !existingNames.has(c.name.toLowerCase()))
        .map((c) => ({
          id: crypto.randomUUID(),
          name: c.name,
          category: c.category === 'Overhead' ? 'Overhead & Allowance' : c.category,
          calculationMethod: 'per_unit',
          amount: Math.round(c.amount),
          isIncluded: true,
          isCustom: true,
        }));
      const mergedComps = [...(article.costComponents || []), ...aiComps];
      const nextHPP = calculateHPP({ ...article, costComponents: mergedComps });
      const nextTargetHpp = d.recommended_target_hpp && d.recommended_target_hpp > 0
        ? Math.round(d.recommended_target_hpp)
        : (targetHppInput || nextHPP);
      const nextMsrp = d.recommended_target_msrp && d.recommended_target_msrp > 0
        ? Math.round(d.recommended_target_msrp)
        : Math.max(msrp, Math.ceil((nextHPP * 2.4) / 10000) * 10000 - 1000);
      const nextMargin = nextMsrp > 0 ? Number((((nextMsrp - nextHPP) / nextMsrp) * 100).toFixed(1)) : 0;

      setTargetHppInput(nextTargetHpp);
      setMsrp(nextMsrp);
      onUpdateArticle({
        ...article,
        costComponents: mergedComps,
        targetHPP: nextTargetHpp,
        targetPriceMSRP: nextMsrp,
        calculatedHPP: nextHPP,
        priceSimulation: {
          ...article.priceSimulation,
          sellingChannel: article.priceSimulation?.sellingChannel || 'E-Commerce, TikTok Shop & Retail',
          channelFeePercent,
          discountBufferPercent,
          targetMarginPercent: nextMargin,
          suggestedMSRP: nextMsrp,
          wholesalePrice: Math.round(nextMsrp * 0.55),
          resellerPrice: Math.round(nextMsrp * 0.70),
          projectedGrossMarginPercent: nextMargin,
          breakEvenQuantity: bepUnits,
        },
        lastUpdated: new Date().toISOString(),
      });
      setAiMessage(`Gemini AI mengisi ${aiComps.length} komponen CMT/packaging, Target HPP ${formatIDR(nextTargetHpp)}, & Rekomendasi MSRP ${formatIDR(nextMsrp)}.`);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Gagal menghitung estimasi harga dengan Gemini AI.');
    } finally {
      setAiBusy(false);
    }
  };

  return (
    <div className="space-y-3 text-xs text-slate-900">
      {/* HPP Top Summary Banner */}
      <div className="bg-gradient-to-br from-emerald-50 to-emerald-100/60 border border-emerald-200 p-4 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded-full bg-white text-emerald-700 font-bold text-[10px]">
              {article.costConfidence || 'Medium - Quoted'}
            </span>
            <span className="text-[11px] text-emerald-900/70 font-medium">HPP Versi Terkini</span>
          </div>
          <div className="mt-1 flex flex-wrap items-baseline gap-3">
            <span className="text-xl font-mono font-extrabold text-emerald-800">{formatIDR(currentHPP)}</span>
            <span className="text-[11px] text-emerald-700/80 font-mono">
              Target HPP: {targetHppInput > 0 ? formatIDR(targetHppInput) : 'Belum diset'}
            </span>
            {msrp > 0 && (
              <span className="text-[11px] font-mono font-bold text-[#087E79]">
                MSRP: {formatIDR(msrp)} ({marginPercent}% Gross · {netMarginPercent}% Net)
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={aiBusy}
            onClick={() => void handleAiEstimatePricing()}
            className="flex items-center gap-1.5 px-3 py-2 rounded-full bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 transition-colors disabled:opacity-50 shadow-2xs"
          >
            {aiBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
            <span>{aiBusy ? 'Menghitung AI…' : 'Estimasi HPP & Harga (Gemini AI)'}</span>
          </button>

          {article.costConfidence === 'Locked - Production' ? (
            <button
              type="button"
              onClick={handleUnlockHPP}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white text-emerald-700 text-xs font-bold border border-emerald-200 hover:bg-emerald-50 transition-colors"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>HPP Terkunci</span>
              <Unlock className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleLockHPP}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#087E79] text-white text-xs font-bold hover:bg-[#066864] transition-colors shadow-2xs"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Kunci HPP</span>
            </button>
          )}
        </div>
      </div>

      {aiMessage && (
        <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] font-semibold text-emerald-800">
          {aiMessage}
        </p>
      )}
      {aiError && (
        <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-semibold text-rose-700">
          {aiError}
        </p>
      )}

      {/* Cost Breakdown Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        {/* Left: Component Breakdown Table */}
        <div className="bg-white border border-slate-200 rounded-xl p-3 space-y-2.5 shadow-2xs">
          <div className="flex items-center justify-between pb-2 border-b border-slate-100">
            <h3 className="font-bold text-xs text-slate-900">
              Rincian Komponen Biaya Produksi
            </h3>
            <button
              type="button"
              onClick={() => {
                setSelectedServiceId(masterServices[0]?.id || '__custom__');
                setCustomAmount(masterServices[0]?.defaultRate ?? 25000);
                setShowAddCmtModal(true);
              }}
              className="flex items-center gap-1 text-xs font-bold text-[#087E79] hover:underline"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Tambah CMT / Jasa</span>
            </button>
          </div>

          {/* Quick Indonesian Factory Presets */}
          <div className="flex flex-wrap gap-1.5">
            {COST_PRESETS.map((p) => (
              <button
                key={p.name}
                type="button"
                onClick={() => handleQuickPreset(p)}
                className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[10px] font-semibold text-slate-600 hover:border-[#087E79] hover:text-[#087E79]"
              >
                + {p.name} ({formatIDR(p.amount)})
              </button>
            ))}
          </div>

          <div className="space-y-2 text-xs">
            <div className="p-2.5 rounded-xl bg-slate-50 flex items-center justify-between border border-slate-200">
              <div>
                <span className="font-bold text-slate-900 block">
                  BOM Material &amp; Trimmings
                </span>
                <span className="text-[10px] text-slate-500">Otomatis dari tabel BOM</span>
              </div>
              <span className="font-mono font-bold text-[#087E79]">
                {formatIDR(bomTotal)}
              </span>
            </div>

            {(article.costComponents || [])
              .filter((c) => c.category !== 'Material')
              .map((comp) => (
                <div
                  key={comp.id}
                  className={`p-2.5 rounded-xl border flex items-center justify-between transition-colors ${
                    comp.isIncluded
                      ? 'bg-white border-slate-200 shadow-2xs'
                      : 'bg-slate-50 opacity-60 border-dashed border-slate-200'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={comp.isIncluded}
                      onChange={() => handleToggleComponent(comp.id)}
                      className="rounded text-[#087E79]"
                    />
                    <div>
                      <span className="font-bold text-slate-900 block">
                        {comp.name}
                      </span>
                      <span className="text-[10px] text-slate-500">{comp.category}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="font-mono font-bold text-slate-900">
                      {formatIDR(comp.amount)}
                    </span>
                    <ConfirmDeleteButton
                      onConfirm={() => handleRemoveComponent(comp.id)}
                      label={`Hapus ${comp.name}`}
                      className="text-slate-400 hover:text-rose-600 transition-colors"
                    />
                  </div>
                </div>
              ))}
          </div>
        </div>

        {/* Right: Pricing Simulator, Marketplace Net Margin & BEP */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3.5 shadow-2xs">
          <div className="flex items-center justify-between pb-2 border-b border-slate-100">
            <h3 className="font-bold text-xs text-slate-900">
              Simulasi Harga Jual, Net Margin Marketplace &amp; BEP
            </h3>
            <button
              type="button"
              onClick={handleSavePricing}
              className="inline-flex items-center gap-1 rounded-lg bg-[#087E79] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#066864]"
            >
              {savedFlag ? <Check className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
              <span>{savedFlag ? 'Tersimpan' : 'Simpan Harga'}</span>
            </button>
          </div>

          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-slate-500 text-[11px] font-semibold mb-1">
                  Harga Retail Jual (MSRP / Tag Price)
                </label>
                <input
                  type="number"
                  value={msrp}
                  onChange={(e) => setMsrp(Number(e.target.value))}
                  onBlur={handleSavePricing}
                  onKeyDown={(e) => { if (e.key === 'Enter') handleSavePricing(); }}
                  className="w-full p-2 rounded-xl border border-slate-200 bg-white font-mono font-bold text-sm text-slate-900 focus:border-[#087E79] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-slate-500 text-[11px] font-semibold mb-1">
                  Target HPP Maksimal (IDR)
                </label>
                <input
                  type="number"
                  value={targetHppInput}
                  onChange={(e) => setTargetHppInput(Number(e.target.value))}
                  onBlur={handleSavePricing}
                  onKeyDown={(e) => { if (e.key === 'Enter') handleSavePricing(); }}
                  className="w-full p-2 rounded-xl border border-slate-200 bg-white font-mono font-bold text-sm text-slate-900 focus:border-[#087E79] focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-slate-500 text-[10px] font-semibold mb-1">
                  Biaya Admin Shopee / TikTok (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={50}
                  value={channelFeePercent}
                  onChange={(e) => setChannelFeePercent(Number(e.target.value) || 0)}
                  onBlur={handleSavePricing}
                  className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white font-mono font-bold text-xs text-slate-900"
                />
              </div>
              <div>
                <label className="block text-slate-500 text-[10px] font-semibold mb-1">
                  Buffer Diskon / Voucher (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={50}
                  value={discountBufferPercent}
                  onChange={(e) => setDiscountBufferPercent(Number(e.target.value) || 0)}
                  onBlur={handleSavePricing}
                  className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white font-mono font-bold text-xs text-slate-900"
                />
              </div>
            </div>

            <div className="p-3 rounded-xl bg-teal-50/70 border border-[#087E79]/20 space-y-1.5">
              <div className="flex justify-between items-center text-xs">
                <span className="text-slate-600 font-medium">HPP Produksi Fix</span>
                <span className="font-mono font-bold text-slate-900">{formatIDR(currentHPP)}</span>
              </div>
              <div className="flex justify-between items-center text-xs">
                <span className="text-slate-600 font-medium">Potongan Admin ({channelFeePercent}%) + Voucher ({discountBufferPercent}%)</span>
                <span className="font-mono font-semibold text-rose-700">- {formatIDR(marketplaceFeeRp + discountBufferRp)}</span>
              </div>
              <div className="flex justify-between items-center text-xs">
                <span className="text-slate-600 font-medium">Laba Kotor / Unit (Gross {marginPercent}%)</span>
                <span className="font-mono font-bold text-emerald-700">{formatIDR(grossProfit)}</span>
              </div>
              <div className="flex justify-between items-center text-xs pt-1.5 border-t border-[#087E79]/20">
                <span className="font-bold text-slate-900">Laba Bersih / Unit (Net Margin)</span>
                <span className={`font-mono font-extrabold text-sm ${netProfitPerUnit > 0 ? 'text-[#087E79]' : 'text-rose-600'}`}>
                  {formatIDR(netProfitPerUnit)} ({netMarginPercent}%)
                </span>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 text-[11px]">
              <div className="p-2 rounded-xl bg-slate-50 border border-slate-200">
                <span className="text-slate-500 block text-[10px]">Grosir (55%)</span>
                <span className="font-mono font-bold text-slate-900">{formatIDR(wholesalePrice)}</span>
              </div>
              <div className="p-2 rounded-xl bg-slate-50 border border-slate-200">
                <span className="text-slate-500 block text-[10px]">Reseller (70%)</span>
                <span className="font-mono font-bold text-slate-900">{formatIDR(resellerPrice)}</span>
              </div>
              <div className="p-2 rounded-xl bg-slate-50 border border-slate-200">
                <span className="text-slate-500 block text-[10px]">BEP ({plannedQty} pcs)</span>
                <span className="font-mono font-bold text-[#087E79]">
                  {bepUnits > 0 ? `${bepUnits} pcs` : '—'}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Add CMT / Custom Cost Modal */}
      {showAddCmtModal && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-2xs flex items-center justify-center p-4"
          onClick={() => setShowAddCmtModal(false)}
        >
          <div
            className="bg-white rounded-2xl p-5 w-full max-w-md border border-slate-200 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-bold text-sm text-slate-900">
              Tambah Komponen Biaya CMT / Jasa / Packaging
            </h3>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-900 mb-1">
                  Sumber Biaya
                </label>
                <select
                  value={selectedServiceId}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSelectedServiceId(val);
                    const srv = masterServices.find((s) => s.id === val);
                    if (srv) setCustomAmount(srv.defaultRate);
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs text-slate-900"
                >
                  <option value="__custom__">+ Tulis Nama Biaya Custom (CMT / Packaging / Overhead)</option>
                  {masterServices.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({formatIDR(s.defaultRate)})
                    </option>
                  ))}
                </select>
              </div>

              {selectedServiceId === '__custom__' && (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-slate-900 mb-1">
                      Nama Komponen Biaya
                    </label>
                    <input
                      type="text"
                      placeholder="Contoh: CMT Jahit Jaket / Hangtag & Frosted Polybag"
                      value={customName}
                      onChange={(e) => setCustomName(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-900 mb-1">
                      Kategori Biaya
                    </label>
                    <select
                      value={customCategory}
                      onChange={(e) => setCustomCategory(e.target.value as CostComponent['category'])}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs text-slate-900"
                    >
                      <option value="CMT & Service">CMT &amp; Service</option>
                      <option value="Packaging & Logistics">Packaging &amp; Logistics</option>
                      <option value="Overhead">Overhead</option>
                    </select>
                  </div>
                </>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-900 mb-1">
                  Biaya per Unit (IDR)
                </label>
                <input
                  type="number"
                  value={customAmount}
                  onChange={(e) => setCustomAmount(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-mono font-bold text-slate-900"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setShowAddCmtModal(false)}
                className="px-3.5 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleAddCMT}
                className="px-4 py-1.5 rounded-xl bg-[#087E79] text-white text-xs font-bold hover:bg-[#066864]"
              >
                Tambahkan
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
