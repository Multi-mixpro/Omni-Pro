/**
 * Product Launch OS 4.0 - Auto-Kalkulator Belanja Bahan (Roll/Kg/Meter) & Supplier RFQ
 * Multiplies Stock Matrix planned Qty × BOM grossConsumption ÷ conversionFactor with MOQ check.
 */

import React, { useMemo, useState } from 'react';
import { AlertTriangle, Building2, Calculator, Clock, ShieldCheck } from 'lucide-react';
import { Article, Supplier, MaterialMaster } from '../../../types';
import { formatIDR } from '../../../utils/calculations';
import { WhatsAppButton } from '../../shared/WhatsAppButton';

interface SuppliersPanelProps {
  article: Article;
  masterSuppliers: Supplier[];
  masterMaterials: MaterialMaster[];
  onUpdateArticle: (updated: Article) => void;
}

export const SuppliersPanel: React.FC<SuppliersPanelProps> = ({
  article,
  masterSuppliers = [],
  masterMaterials = [],
}) => {
  const selectedScenario =
    article.scenarios?.find((s) => s.isSelectedPlan) ?? article.scenarios?.[0];
  const scenarioQty = selectedScenario?.totalQty || 0;
  const [overrideQty, setOverrideQty] = useState<number>(scenarioQty || 100);
  const effectiveQty = scenarioQty > 0 ? scenarioQty : Math.max(1, overrideQty);

  const brandName = article.businessUnit || 'Tim Produksi';

  const procurementRows = useMemo(() => {
    return (article.materials || []).map((bom) => {
      const masterMat = masterMaterials.find((m) => m.id === bom.materialId);
      const sup = masterSuppliers.find(
        (s) =>
          s.id === bom.supplierId ||
          (masterMat?.preferredSupplierId && s.id === masterMat.preferredSupplierId) ||
          (bom.supplierName && s.name === bom.supplierName),
      );
      const unitLabel = bom.consumptionUnit || masterMat?.stockUnit || 'meter';
      const grossPerPcs = Number(bom.grossConsumption || bom.netConsumption || 0);
      const totalNeed = Number((grossPerPcs * effectiveQty).toFixed(2));
      const convFactor = Number(masterMat?.conversionFactor || 0);
      const purchaseUnit = masterMat?.purchaseUnit || 'Roll';
      const rollsOrPacks = convFactor > 0 ? Math.ceil(totalNeed / convFactor) : null;
      const totalOrderCost = Math.round(totalNeed * (bom.effectiveUnitPrice || 0));
      const moq = sup?.moqDefault ?? masterMat?.moq ?? null;
      const belowMoq = Boolean(moq && totalNeed < moq);

      return {
        id: bom.id,
        bomItemName: bom.materialName,
        usageArea: bom.usageArea,
        unitLabel,
        grossPerPcs,
        totalNeed,
        rollsOrPacks,
        purchaseUnit,
        totalOrderCost,
        isLinked: !!sup,
        supplierName: sup?.name || bom.supplierName || 'Belum Ditentukan',
        supplierCode: sup?.code || '—',
        picName: sup?.picName || '',
        picContact: sup?.picContact || '',
        leadTimeDays: sup?.leadTimeDays ?? null,
        moq,
        belowMoq,
        costPerUnit: bom.effectiveUnitPrice || 0,
      };
    });
  }, [article.materials, masterMaterials, masterSuppliers, effectiveQty]);

  const grandTotalMaterialSpend = procurementRows.reduce((sum, r) => sum + r.totalOrderCost, 0);

  return (
    <div className="space-y-4 text-xs text-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 bg-teal-50/60 rounded-xl border border-teal-200">
        <div className="flex items-center gap-2">
          <Calculator className="w-4 h-4 text-[#087E79]" />
          <div>
            <span className="font-bold text-slate-900 block">
              Kalkulator Belanja Kain / Trims &amp; RFQ Supplier
            </span>
            <span className="text-[11px] text-slate-600">
              {scenarioQty > 0
                ? `Otomatis menghitung kebutuhan dari Rencana Stock Matrix (${scenarioQty} pcs)`
                : 'Belum ada Stock Matrix — masukkan simulasi Qty batch di kanan untuk hitung belanja kain'}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {scenarioQty === 0 && (
            <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-700">
              <span>Simulasi Qty:</span>
              <input
                type="number"
                min={1}
                value={overrideQty}
                onChange={(e) => setOverrideQty(Math.max(1, Number(e.target.value) || 1))}
                className="w-20 rounded-lg border border-teal-300 bg-white px-2 py-1 text-center font-mono font-bold text-slate-900"
              />
              <span>pcs</span>
            </label>
          )}
          <div className="rounded-xl bg-white border border-teal-200 px-3 py-1.5 text-right">
            <span className="block text-[10px] font-semibold text-slate-500">Total Belanja Bahan ({effectiveQty} pcs)</span>
            <strong className="font-mono text-sm font-extrabold text-[#087E79]">{formatIDR(grandTotalMaterialSpend)}</strong>
          </div>
        </div>
      </div>

      {procurementRows.length > 0 ? (
        <div className="overflow-x-auto border border-slate-200 rounded-xl shadow-2xs">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 text-slate-600 border-b border-slate-200 font-semibold">
                <th className="py-2.5 px-3">Komponen BOM</th>
                <th className="py-2.5 px-3">Supplier</th>
                <th className="py-2.5 px-3 text-right">Gross / Pcs</th>
                <th className="py-2.5 px-3 text-right">Total Kebutuhan</th>
                <th className="py-2.5 px-3 text-right">Est. Belanja</th>
                <th className="py-2.5 px-3 text-center">MOQ &amp; Lead Time</th>
                <th className="py-2.5 px-3 text-center">Order WA</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {procurementRows.map((row) => (
                <tr key={row.id} className="hover:bg-slate-50/80 transition-colors">
                  <td className="py-2.5 px-3">
                    <span className="font-semibold text-slate-900 block">{row.bomItemName}</span>
                    <span className="text-[10px] text-slate-500">{row.usageArea}</span>
                  </td>
                  <td className={`py-2.5 px-3 font-bold ${row.isLinked ? 'text-[#087E79]' : 'text-slate-400 italic'}`}>
                    <span className="inline-flex items-center gap-1">
                      <Building2 className="w-3 h-3 shrink-0" />
                      {row.supplierName} {row.isLinked && `(${row.supplierCode})`}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono text-slate-700">
                    {row.grossPerPcs} {row.unitLabel}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900">
                    <span>{row.totalNeed} {row.unitLabel}</span>
                    {row.rollsOrPacks !== null && (
                      <span className="block text-[10px] text-[#087E79]">
                        ≈ {row.rollsOrPacks} {row.purchaseUnit}
                      </span>
                    )}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono font-bold text-[#087E79]">
                    {formatIDR(row.totalOrderCost)}
                  </td>
                  <td className="py-2.5 px-3 text-center">
                    {row.belowMoq ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                        <AlertTriangle className="w-3 h-3" /> Di bawah MOQ ({row.moq} {row.unitLabel})
                      </span>
                    ) : row.moq ? (
                      <span className="font-mono text-[11px] text-emerald-700 font-bold">
                        MOQ OK ({row.moq} {row.unitLabel})
                      </span>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                    {row.leadTimeDays !== null && (
                      <span className="mt-0.5 flex items-center justify-center gap-1 font-mono text-[10px] text-slate-500">
                        <Clock className="w-3 h-3" /> {row.leadTimeDays} Hari
                      </span>
                    )}
                  </td>
                  <td className="py-2.5 px-3 text-center">
                    {row.isLinked && row.picContact ? (
                      <WhatsAppButton
                        phone={row.picContact}
                        contactName={row.picName || row.supplierName}
                        message={`Halo ${row.picName || row.supplierName}, saya dari ${brandName} ingin cek stok & harga ${row.bomItemName} untuk artikel ${article.code} (${article.name}). Estimasi kebutuhan: ${row.totalNeed} ${row.unitLabel}${row.rollsOrPacks ? ` (~${row.rollsOrPacks} ${row.purchaseUnit})` : ''} untuk ${effectiveQty} pcs.`}
                      />
                    ) : (
                      <span className="text-slate-300">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-center py-6 text-slate-400 italic">
          Belum ada material di tabel BOM. Tambahkan bahan terlebih dahulu untuk menghitung kebutuhan belanja kain.
        </p>
      )}

      <div className="p-3 bg-slate-100 rounded-xl flex items-center gap-3 text-[11px] text-slate-600 border border-slate-200">
        <ShieldCheck className="w-4 h-4 text-[#087E79] shrink-0" />
        <span>
          Kebutuhan sudah memperhitungkan waste % dari tabel BOM. Konversi ke Roll/Pack dihitung otomatis bila faktor konversi diisi di Master Bahan Baku.
        </span>
      </div>
    </div>
  );
};
