/**
 * Product Launch OS 3.0 - Article Detail View (Tech Pack / Spec Sheet Read-Only)
 */

import React from 'react';
import {
  Printer,
} from 'lucide-react';
import { Article } from '../../types';
import { formatIDR, calculateBOMTotal, calculateHPP, calculateMarginPercent } from '../../utils/calculations';
import { ProductImage } from '../shared/ProductImage';

interface ArticleDetailViewProps {
  article: Article;
}

export const ArticleDetailView: React.FC<ArticleDetailViewProps> = ({ article }) => {
  const [copiedLink, setCopiedLink] = React.useState(false);

  const handlePrint = () => {
    window.print();
  };

  const handleCopyShareLink = async () => {
    const shareUrl = `${window.location.origin}/launch/app/projects/${encodeURIComponent(article.id)}?view=detail`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      window.prompt('Salin tautan Tech Pack berikut:', shareUrl);
    }
  };

  const bomTotal = calculateBOMTotal(article.materials || []);
  const liveHPP = calculateHPP(article);
  const otherCosts = Math.max(0, liveHPP - bomTotal);
  const liveMargin = calculateMarginPercent(article.targetPriceMSRP, liveHPP);
  const isSpecLocked = article.costConfidence === 'Locked - Production' || article.stage === 'Production' || article.stage === 'Launch';

  return (
    <div className="max-w-[1400px] mx-auto p-1 sm:p-3 space-y-5 print:p-0 print:max-w-none">
      {/* Top Header & Export Controls */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4 print:hidden">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
              isSpecLocked
                ? 'bg-emerald-100 text-emerald-800'
                : 'bg-amber-100 text-amber-800'
            }`}>
              {isSpecLocked ? 'Spesifikasi Terkunci' : `Draft Tech Pack · ${article.stage}`}
            </span>
            <span className="text-[11px] text-slate-500 font-medium">Product Development Pack</span>
          </div>
          <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 mt-0.5">
            Spesifikasi Lengkap Terintegrasi: {article.name}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleCopyShareLink()}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 text-xs font-bold hover:bg-slate-50 transition-colors"
          >
            {copiedLink ? (
              <span className="text-emerald-700 font-bold">✓ Link Tersalin!</span>
            ) : (
              <span>Salin Link Techpack Digital</span>
            )}
          </button>

          <button
            type="button"
            onClick={handlePrint}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#087E79] text-white text-xs font-bold hover:bg-[#066864] transition-colors shadow-2xs"
          >
            <Printer className="w-4 h-4" />
            <span>Cetak / Ekspor Tech Pack PDF</span>
          </button>
        </div>
      </div>

      {/* Tech Pack Document Area */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-8 shadow-2xs">
        {/* Document Header */}
        <div className="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-2 border-b-2 border-slate-300 pb-4">
          <div>
            <h1 className="text-lg sm:text-2xl font-black text-slate-900 uppercase tracking-wider">
              TECH PACK & SPESIFIKASI PRODUK
            </h1>
            <p className="text-xs font-bold text-[#087E79] mt-0.5">
              Kode Artikel: {article.code} · Unit Bisnis: {article.businessUnit}
            </p>
          </div>

          <div className="text-left sm:text-right text-xs shrink-0">
            <span className="font-extrabold text-slate-900 block">PRODUCT LAUNCH OS</span>
            <span className="text-slate-500 font-medium">Status: {article.stage}</span>
          </div>
        </div>

        {/* 1. Overview Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <ProductImage
            src={article.mainImage}
            alt={article.name}
            fit="contain"
            displayWidth={520}
            className="aspect-square rounded-2xl border border-slate-200 bg-slate-50"
          />

          <div className="md:col-span-2 space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-3 p-4 bg-slate-50 rounded-2xl border border-slate-200">
              <div>
                <span className="text-slate-500 font-medium block">Nama Artikel</span>
                <span className="font-bold text-slate-900">{article.name}</span>
              </div>
              <div>
                <span className="text-slate-500 font-medium block">Kategori / Subkategori</span>
                <span className="font-bold text-slate-900">
                  {article.category}{article.subCategory ? ` (${article.subCategory})` : ''}
                </span>
              </div>
              <div>
                <span className="text-slate-500 font-medium block">Target Gender & Season</span>
                <span className="font-bold text-slate-900">
                  {article.genderTarget}{article.seasonCollection ? ` · ${article.seasonCollection}` : ''}
                </span>
              </div>
              <div>
                <span className="text-slate-500 font-medium block">Base Size</span>
                <span className="font-bold text-[#087E79]">{article.baseSize}</span>
              </div>
            </div>

            <div>
              <span className="font-bold text-slate-900 block mb-1">Arah Brief & Konsep</span>
              <p className="text-slate-700 leading-relaxed font-medium">
                {article.briefIntent || <span className="italic text-slate-400">Belum ada arah brief.</span>}
              </p>
            </div>

            {/* Rentang ukuran ringkas — melengkapi tabel size chart di bawah */}
            {(article.sizeSet || []).length > 0 && (
              <div>
                <span className="font-bold text-slate-900 block mb-1">Rentang Ukuran ({article.sizeSet.length})</span>
                <div className="flex flex-wrap gap-1">
                  {article.sizeSet.map((sz) => (
                    <span
                      key={sz}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-black border ${
                        sz === article.baseSize
                          ? 'bg-[#087E79] text-white border-[#087E79]'
                          : 'bg-white text-slate-800 border-slate-300'
                      }`}
                    >
                      {sz}
                      {sz === article.baseSize && <span className="text-[8px] font-mono">BASE</span>}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* 1. Colorways & Variant Warna */}
        <div className="space-y-3">
          <h3 className="font-extrabold text-sm text-slate-900 uppercase border-b border-slate-200 pb-1">
            1. Varian Warna & Colorway ({(article.colorways || []).length})
          </h3>
          {(article.colorways || []).length > 0 ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
              {article.colorways.map((cw) => (
                <div
                  key={cw.id || cw.name}
                  className="flex items-center gap-2.5 p-2.5 rounded-xl border border-slate-200 bg-slate-50"
                >
                  <div className="flex items-center gap-1 shrink-0">
                    <span
                      className="w-7 h-7 rounded-lg border border-slate-300 block"
                      style={{ backgroundColor: cw.hex || '#000000' }}
                    />
                    {cw.secondaryHex && (
                      <span
                        className="w-7 h-7 rounded-lg border border-slate-300 block -ml-3"
                        style={{ backgroundColor: cw.secondaryHex }}
                      />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="font-bold text-slate-900 truncate text-xs">{cw.name}</div>
                    {cw.comboPartsNote && (
                      <div className="text-[10px] text-slate-500 italic truncate">{cw.comboPartsNote}</div>
                    )}
                    <div className="text-[10px] font-mono text-slate-500 truncate">
                      {cw.code}{cw.pantone ? ` · ${cw.pantone}` : ''}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-500 italic">Belum ada varian warna dikunci untuk artikel ini.</p>
          )}
        </div>

        {/* 2. Materials BOM Table */}
        <div className="space-y-3">
          <h3 className="font-extrabold text-sm text-slate-900 uppercase border-b border-slate-200 pb-1">
            2. Bill of Materials (BOM) & Spesifikasi Kain
          </h3>

          <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full min-w-[600px] text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 font-bold text-slate-500">
                <th className="py-2 px-3">Komponen</th>
                <th className="py-2 px-3">Area Penggunaan</th>
                <th className="py-2 px-3">Supplier</th>
                <th className="py-2 px-3 text-right">Konsumsi / Pcs</th>
                <th className="py-2 px-3 text-right">Harga Satuan</th>
                <th className="py-2 px-3 text-right">Biaya / Pcs</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(article.materials || []).map((mat) => (
                <tr key={mat.id}>
                  <td className="py-2 px-3 font-semibold text-slate-900">{mat.materialName}</td>
                  <td className="py-2 px-3 text-slate-600">{mat.usageArea}</td>
                  <td className="py-2 px-3 text-slate-600">{mat.supplierName}</td>
                  <td className="py-2 px-3 text-right font-mono">{mat.grossConsumption} {mat.consumptionUnit}</td>
                  <td className="py-2 px-3 text-right font-mono">{formatIDR(mat.effectiveUnitPrice)}</td>
                  <td className="py-2 px-3 text-right font-bold font-mono text-slate-900">{formatIDR(mat.costPerProduct)}</td>
                </tr>
              ))}
              <tr className="bg-slate-50 font-bold">
                <td colSpan={5} className="py-2.5 px-3 text-right text-slate-900">TOTAL BOM MATERIAL:</td>
                <td className="py-2.5 px-3 text-right font-mono text-[#087E79] text-sm">{formatIDR(bomTotal)}</td>
              </tr>
            </tbody>
          </table>
          </div>
        </div>

        {/* 3. Spesifikasi Pola, Model & Konstruksi Garment */}
        <div className="space-y-3">
          <h3 className="font-extrabold text-sm text-slate-900 uppercase border-b border-slate-200 pb-1">
            3. Spesifikasi Pola, Model &amp; Konstruksi Garment
          </h3>
          {article.patternSpecification ? (
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                <div>
                  <span className="text-slate-500 block">Versi &amp; Drafter</span>
                  <strong className="text-slate-900">
                    v{article.patternSpecification.version} · {article.patternSpecification.patternMaker || '—'}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500 block">Siluet / Fit Model</span>
                  <strong className="text-slate-900">{article.patternSpecification.silhouette || '—'}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block">Efisiensi Marker</span>
                  <strong className="font-mono text-[#087E79]">{article.patternSpecification.markerEfficiency}%</strong>
                </div>
                <div>
                  <span className="text-slate-500 block">Konsumsi / Pcs</span>
                  <strong className="font-mono text-[#087E79]">
                    {article.patternSpecification.estimatedConsumption} {article.patternSpecification.unit}
                  </strong>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {article.patternSpecification.collarDetail && (
                  <div className="p-3 rounded-xl border border-slate-200">
                    <span className="text-[11px] font-bold text-slate-500 block">Detail Kerah &amp; Rib</span>
                    <p className="text-slate-800 mt-0.5">{article.patternSpecification.collarDetail}</p>
                  </div>
                )}
                {article.patternSpecification.sleeveDetail && (
                  <div className="p-3 rounded-xl border border-slate-200">
                    <span className="text-[11px] font-bold text-slate-500 block">Detail Lengan, Manset &amp; Hem</span>
                    <p className="text-slate-800 mt-0.5">{article.patternSpecification.sleeveDetail}</p>
                  </div>
                )}
                {article.patternSpecification.stitchingSpec && (
                  <div className="p-3 rounded-xl border border-slate-200">
                    <span className="text-[11px] font-bold text-slate-500 block">Konstruksi Jahitan</span>
                    <p className="text-slate-800 mt-0.5">{article.patternSpecification.stitchingSpec}</p>
                  </div>
                )}
                {article.patternSpecification.embellishmentSpec && (
                  <div className="p-3 rounded-xl border border-slate-200">
                    <span className="text-[11px] font-bold text-slate-500 block">Saku, Aksesori, Sablon / Bordir</span>
                    <p className="text-slate-800 mt-0.5">{article.patternSpecification.embellishmentSpec}</p>
                  </div>
                )}
                {article.patternSpecification.gradingRule && (
                  <div className="p-3 rounded-xl border border-slate-200 sm:col-span-2">
                    <span className="text-[11px] font-bold text-slate-500 block">Aturan Grading Ukuran</span>
                    <p className="text-slate-800 mt-0.5">{article.patternSpecification.gradingRule}</p>
                  </div>
                )}
              </div>
              {article.patternSpecification.notes && (
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-[11px] font-bold text-slate-500 block">Catatan Cutting &amp; Pola</span>
                  <p className="text-slate-800 mt-0.5 whitespace-pre-wrap">{article.patternSpecification.notes}</p>
                </div>
              )}
              {article.patternSpecification.patternFileUrl && /^https?:\/\//i.test(article.patternSpecification.patternFileUrl) && (
                <p className="text-xs">
                  <span className="font-bold text-slate-600">File Master Pola (Google Drive): </span>
                  <a
                    href={article.patternSpecification.patternFileUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-indigo-700 underline break-all"
                  >
                    {article.patternSpecification.patternFileUrl}
                  </a>
                </p>
              )}
            </div>
          ) : (
            <p className="text-xs text-slate-500 italic">Spesifikasi pola &amp; model belum diisi untuk artikel ini.</p>
          )}
        </div>

        {/* 4. Size Chart Table */}
        <div className="space-y-2">
          <h3 className="font-extrabold text-xs sm:text-sm text-slate-900 uppercase border-b-2 border-slate-300 pb-1">
            4. Size Chart & Spesifikasi Ukuran (cm)
          </h3>

          {(article.sizeChart || []).length > 0 ? (
            <div className="overflow-x-auto rounded-lg border border-slate-300">
              <table className="w-full text-left text-[10px] sm:text-[11px] border-collapse">
                <thead>
                  <tr className="bg-slate-100 border-b border-slate-300 font-extrabold text-slate-800">
                    <th className="py-1 px-2 border-r border-slate-300">Variabel Pengukuran (POM)</th>
                    <th className="py-1 px-1 text-center border-r border-slate-300 w-16">Tol (±)</th>
                    {(article.sizeSet || []).map((sz) => (
                      <th key={sz} className="py-1 px-1.5 text-center border-r border-slate-300 font-extrabold text-[#087E79]">
                        {sz}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white">
                  {(article.sizeChart || []).map((row, idx) => (
                    <tr key={row.fieldId} className={idx % 2 === 1 ? 'bg-slate-50/60' : 'bg-white'}>
                      <td className="py-1 px-2 font-bold text-slate-900 border-r border-slate-200">{row.fieldName}</td>
                      <td className="py-1 px-1 text-center text-slate-500 font-mono text-[9px] border-r border-slate-200 bg-slate-50">±{row.tolerance}</td>
                      {(article.sizeSet || []).map((sz) => (
                        <td key={sz} className="py-0.5 px-1.5 text-center font-mono font-extrabold text-slate-900 border-r border-slate-200">
                          {row.targetValues[sz] || '-'}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-xs text-slate-500 italic">Size chart belum dikunci untuk artikel ini.</p>
          )}
        </div>

        {/* 5. HPP & Price Summary */}
        <div className="space-y-3 pt-4 border-t border-slate-200">
          <h3 className="font-extrabold text-sm text-slate-900 uppercase border-b border-slate-200 pb-1">
            5. Ringkasan HPP & Struktur Harga Jual
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
            <h4 className="font-extrabold text-xs text-slate-900 uppercase">Ringkasan HPP Produksi</h4>
            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">BOM Material & Trimming</span>
                <span className="font-mono font-semibold text-slate-900">{formatIDR(bomTotal)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">CMT & Service Subtotal</span>
                <span className="font-mono font-semibold text-slate-900">{formatIDR(otherCosts)}</span>
              </div>
              <div className="flex justify-between pt-2 border-t border-slate-200 font-extrabold text-sm text-slate-900">
                <span>HPP PRODUKSI TERHITUNG:</span>
                <span className="font-mono text-[#087E79]">{formatIDR(liveHPP)}</span>
              </div>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
            <h4 className="font-extrabold text-xs text-slate-900 uppercase">Struktur Harga Jual & Margin</h4>
            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">MSRP / Harga Retail</span>
                <span className="font-mono font-bold text-slate-900">{formatIDR(article.targetPriceMSRP)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Projected Gross Margin %</span>
                <span className={`font-mono font-bold ${liveMargin >= 30 ? 'text-emerald-700' : liveMargin > 0 ? 'text-amber-700' : 'text-slate-500'}`}>
                  {article.targetPriceMSRP > 0 ? `${liveMargin}%` : '—'}
                </span>
              </div>
            </div>
          </div>
          </div>
        </div>
      </div>
    </div>
  );
};
