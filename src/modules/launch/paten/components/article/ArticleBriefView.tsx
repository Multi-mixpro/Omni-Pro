/**
 * Product Launch OS 3.0 - Article Brief View
 */

import React, { useEffect, useState } from 'react';
import {
  Target,
  Users,
  Image as ImageIcon,
  DollarSign,
  UserCheck,
  CheckCircle2,
  Save,
  Pencil,
  Link as LinkIcon,
  ExternalLink,
  Building2,
  Tag,
  User,
  CalendarClock,
  Rocket,
  Palette,
  Ruler,
} from 'lucide-react';
import { Article } from '../../types';
import { formatIDR } from '../../utils/calculations';
import { ProductImage } from '../shared/ProductImage';
import { LinkThumb } from '../../../creative/LinkThumb';
import { AllSideBriefSection } from '../shared/AllSideBriefSection';

interface ArticleBriefViewProps {
  article: Article;
  onUpdateArticle: (updated: Article) => void;
}

/** Nama domain sumber, supaya asal referensi terbaca tanpa URL panjang. */
function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

export const ArticleBriefView: React.FC<ArticleBriefViewProps> = ({
  article,
  onUpdateArticle,
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [briefIntent, setBriefIntent] = useState(article.briefIntent);
  const [targetUser, setTargetUser] = useState(article.targetUserDescription);
  const [acceptanceCriteria, setAcceptanceCriteria] = useState(article.acceptanceCriteria);
  const [msrp, setMsrp] = useState(article.targetPriceMSRP);
  const [hpp, setHpp] = useState(article.targetHPP);

  useEffect(() => {
    setIsEditing(false);
    setBriefIntent(article.briefIntent);
    setTargetUser(article.targetUserDescription);
    setAcceptanceCriteria(article.acceptanceCriteria);
    setMsrp(article.targetPriceMSRP);
    setHpp(article.targetHPP);
  }, [article.id, article.lastUpdated]);

  const handleSave = () => {
    const updated: Article = {
      ...article,
      briefIntent,
      targetUserDescription: targetUser,
      acceptanceCriteria,
      targetPriceMSRP: msrp,
      targetHPP: hpp,
      lastUpdated: new Date().toISOString(),
    };
    onUpdateArticle(updated);
    setIsEditing(false);
  };

  return (
    <div className="max-w-[1400px] mx-auto p-1 sm:p-3 space-y-5">
      {/* Top Header Card */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="text-[11px] font-bold text-[#087E79] uppercase tracking-wider">
            Document Brief v1.0
          </span>
          <h2 className="text-xl font-extrabold text-slate-900 mt-0.5">
            Brief Arahan Produk: {article.name}
          </h2>
          <p className="text-xs text-slate-500 font-medium">
            Landasan awal tujuan, konsumen, dan kriteria penerimaan produk sebelum diproduksi.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {isEditing ? (
            <button
              onClick={handleSave}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#087E79] text-white text-xs font-bold hover:bg-[#066864] transition-colors shadow-2xs"
            >
              <Save className="w-4 h-4" />
              <span>Simpan Brief</span>
            </button>
          ) : (
            <button
              onClick={() => setIsEditing(true)}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 text-xs font-bold hover:bg-slate-50 transition-colors shadow-2xs"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>Edit Brief</span>
            </button>
          )}
        </div>
      </div>

      {/* Identitas, Varian Warna & Rentang Ukuran — data dari form pembuatan artikel */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 shadow-2xs">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {[
            { icon: Building2, label: 'Unit Bisnis', value: article.businessUnit || '—', tint: 'text-teal-600 bg-teal-50' },
            { icon: Tag, label: 'Kategori', value: article.category || '—', tint: 'text-indigo-600 bg-indigo-50' },
            { icon: User, label: 'Gender', value: article.genderTarget || '—', tint: 'text-violet-600 bg-violet-50' },
            { icon: CalendarClock, label: 'Season', value: article.seasonCollection || '—', tint: 'text-sky-600 bg-sky-50' },
            { icon: CalendarClock, label: 'Target Sample', value: article.targetSampleDate || '—', tint: 'text-amber-600 bg-amber-50' },
            { icon: Rocket, label: 'Target Rilis', value: article.targetReleaseDate || '—', tint: 'text-orange-600 bg-orange-50' },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.label} className="flex items-start gap-2 p-2 rounded-xl border border-slate-100 bg-slate-50/60">
                <span className={`p-1.5 rounded-lg shrink-0 ${item.tint}`}>
                  <Icon className="w-3.5 h-3.5" />
                </span>
                <div className="min-w-0">
                  <div className="text-[9px] font-bold text-slate-400 uppercase tracking-wide truncate">{item.label}</div>
                  <div className="text-[11px] font-extrabold text-slate-900 leading-tight break-words">{item.value}</div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
          {/* Colorways */}
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-[#087E79] font-extrabold text-[11px]">
              <Palette className="w-3.5 h-3.5" />
              <span>Varian Warna ({article.colorways?.length || 0})</span>
            </div>
            {article.colorways && article.colorways.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {article.colorways.map((cw) => (
                  <span
                    key={cw.id || cw.name}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-white border border-slate-200 text-[11px] font-bold text-slate-800 shadow-2xs"
                  >
                    <span
                      className="w-3.5 h-3.5 rounded-full border border-slate-300 shrink-0"
                      style={{ backgroundColor: cw.hex || '#000000' }}
                    />
                    <span>{cw.name}</span>
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-[11px] text-slate-400 italic">Belum ada varian warna dipilih.</p>
            )}
          </div>

          {/* Size Range */}
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-[#087E79] font-extrabold text-[11px]">
              <Ruler className="w-3.5 h-3.5" />
              <span>Rentang Ukuran ({article.sizeSet?.length || 0})</span>
            </div>
            {article.sizeSet && article.sizeSet.length > 0 ? (
              <div className="flex flex-wrap gap-1">
                {article.sizeSet.map((sz) => {
                  const isBase = sz === article.baseSize;
                  return (
                    <span
                      key={sz}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-black shadow-2xs border ${
                        isBase ? 'bg-[#087E79] text-white border-[#087E79]' : 'bg-white text-slate-800 border-slate-300'
                      }`}
                    >
                      <span>{sz}</span>
                      {isBase && <span className="text-[9px] font-mono uppercase bg-white/20 text-white px-1.5 rounded">BASE</span>}
                    </span>
                  );
                })}
              </div>
            ) : (
              <p className="text-[11px] text-slate-400 italic">Belum ada ukuran dipilih.</p>
            )}
          </div>
        </div>
      </div>

      {/* Brief Teknis Semua Sisi (6 Angle Produksi) */}
      <AllSideBriefSection article={article} onUpdateArticle={onUpdateArticle} />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main Content Column */}
        <div className="lg:col-span-2 space-y-6">
          {/* Concept & Intent */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3 shadow-2xs">
            <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
              <Target className="w-4 h-4 text-[#087E79]" />
              <h3 className="font-extrabold text-sm text-slate-900">
                Konsep & Arah Desain Produk
              </h3>
            </div>

            {isEditing ? (
              <textarea
                rows={4}
                value={briefIntent}
                onChange={(e) => setBriefIntent(e.target.value)}
                className="w-full p-3 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-900 focus:border-[#087E79] focus:outline-none focus:bg-white"
              />
            ) : (
              <p className="text-xs text-slate-800 leading-relaxed whitespace-pre-line font-medium">
                {article.briefIntent}
              </p>
            )}
          </div>

          {/* Target Consumer */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3 shadow-2xs">
            <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
              <Users className="w-4 h-4 text-[#087E79]" />
              <h3 className="font-extrabold text-sm text-slate-900">
                Target Konsumen & Pengguna
              </h3>
            </div>

            {isEditing ? (
              <textarea
                rows={3}
                value={targetUser}
                onChange={(e) => setTargetUser(e.target.value)}
                className="w-full p-3 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-900 focus:border-[#087E79] focus:outline-none focus:bg-white"
              />
            ) : (
              <p className="text-xs text-slate-800 leading-relaxed font-medium">
                {article.targetUserDescription}
              </p>
            )}
          </div>

          {/* Acceptance Criteria */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3 shadow-2xs">
            <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <h3 className="font-extrabold text-sm text-slate-900">
                Kriteria Penerimaan Produk (Acceptance Criteria)
              </h3>
            </div>

            {isEditing ? (
              <textarea
                rows={3}
                value={acceptanceCriteria}
                onChange={(e) => setAcceptanceCriteria(e.target.value)}
                className="w-full p-3 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-900 focus:border-[#087E79] focus:outline-none focus:bg-white"
              />
            ) : (
              <p className="text-xs text-slate-800 leading-relaxed font-medium">
                {article.acceptanceCriteria}
              </p>
            )}
          </div>

          {/* Gallery References */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3 shadow-2xs">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <ImageIcon className="w-4 h-4 text-amber-600" />
                <h3 className="font-extrabold text-sm text-slate-900">
                  Galeri Moodboard & Referensi
                </h3>
              </div>
            </div>

            {article.galleryImages.length > 0 ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {article.galleryImages.map((imgUrl, idx) => (
                  <a
                    key={idx}
                    href={imgUrl}
                    target="_blank"
                    rel="noreferrer noopener"
                    title="Buka foto ukuran penuh"
                    className="block"
                  >
                    <ProductImage
                      src={imgUrl}
                      alt={`Referensi ${idx + 1}`}
                      fit="contain"
                      displayWidth={320}
                      className="aspect-square rounded-xl border border-slate-200 bg-slate-50 hover:border-[#087E79] transition-colors"
                    />
                  </a>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-400 italic py-2">
                Belum ada foto. Tambahkan lewat tombol Edit Data Artikel.
              </p>
            )}

            {/* Tautan referensi brief (Pinterest, kompetitor, moodboard) */}
            <div className="pt-3 border-t border-slate-100 space-y-2">
              <div className="flex items-center gap-2">
                <LinkIcon className="w-3.5 h-3.5 text-violet-600" />
                <h4 className="font-extrabold text-xs text-slate-900">
                  Link Referensi Brief
                </h4>
                <span className="px-1.5 py-0.5 rounded-full bg-violet-100 text-violet-700 text-[10px] font-extrabold">
                  {article.references?.length || 0}
                </span>
              </div>

              {(article.references || []).length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {(article.references || []).map((ref) => (
                    <a
                      key={ref.id}
                      href={ref.url}
                      target="_blank"
                      rel="noreferrer noopener"
                      title={`Buka sumber referensi: ${ref.url}`}
                      className="group flex items-center gap-2 p-2.5 rounded-xl bg-white border border-slate-200 hover:border-violet-400 hover:bg-violet-50/40 transition-colors shadow-2xs"
                    >
                      <LinkThumb url={ref.url} className="h-16 w-16 shrink-0 rounded-lg border border-slate-200" />
                      <span className="min-w-0 flex-1">
                        <span className="block font-bold text-xs text-slate-900 truncate">
                          {ref.title}
                        </span>
                        <span className="block text-[10px] text-slate-400 font-mono truncate">
                          {hostOf(ref.url || '')}
                        </span>
                      </span>
                      {/* Penanda aksi yang jelas — kartu ini memang bisa dibuka. */}
                      <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-violet-600 text-white text-[10px] font-bold shrink-0 group-hover:bg-violet-700 transition-colors">
                        <ExternalLink className="w-3 h-3" />
                        <span className="hidden sm:inline">Buka</span>
                      </span>
                    </a>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-400 italic">
                  Belum ada link referensi. Tambahkan di Workspace, lembar 1. Brief & Arah Produk.
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Sidebar Info Column */}
        <div className="space-y-6">
          {/* Price Goals */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 shadow-2xs">
            <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
              <DollarSign className="w-4 h-4 text-[#087E79]" />
              <h3 className="font-extrabold text-sm text-slate-900">
                Target Harga & HPP
              </h3>
            </div>

            <div className="space-y-3">
              <div>
                <span className="text-[11px] text-slate-500 font-medium block">Target Harga Jual (MSRP)</span>
                {isEditing ? (
                  <input
                    type="number"
                    value={msrp}
                    onChange={(e) => setMsrp(Number(e.target.value))}
                    className="w-full p-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-900"
                  />
                ) : (
                  <span className="text-base font-black text-slate-900 font-mono">
                    {formatIDR(article.targetPriceMSRP)}
                  </span>
                )}
              </div>

              <div>
                <span className="text-[11px] text-slate-500 font-medium block">Target HPP Maksimal</span>
                {isEditing ? (
                  <input
                    type="number"
                    value={hpp}
                    onChange={(e) => setHpp(Number(e.target.value))}
                    className="w-full p-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-900"
                  />
                ) : (
                  <span className="text-base font-black text-[#087E79] font-mono">
                    {formatIDR(article.targetHPP)}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Key Team Members */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3 shadow-2xs">
            <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
              <UserCheck className="w-4 h-4 text-[#087E79]" />
              <h3 className="font-extrabold text-sm text-slate-900">
                Tim Penanggung Jawab
              </h3>
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-500 font-medium">Pimpro / Owner</span>
                <span className="font-bold text-slate-900">{article.pimproName}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500 font-medium">Product Developer</span>
                <span className="font-bold text-slate-900">{article.ownerName}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
