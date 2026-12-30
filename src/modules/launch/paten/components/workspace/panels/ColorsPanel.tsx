/**
 * Product Launch OS 3.0 - Colors, Colorways & Variant SKU Panel
 */

import React, { useMemo, useState } from 'react';
import { Palette, Plus, Sparkles, Edit2, X, PackagePlus, Check, Star, Loader2 } from 'lucide-react';
import { draftProductSpecWithAi } from '@/modules/launch/creative/aiRepository';
import { Article, ArticleRecommendationItem, Colorway, MaterialMaster } from '../../../types';
import { ConfirmDeleteButton } from '../../shared/ConfirmDeleteButton';
import { getColorHexFromName } from '../../../utils/colorUtils';

interface ColorsPanelProps {
  article: Article;
  onUpdateArticle: (updated: Article) => void;
  masterMaterials?: MaterialMaster[];
}

export const ColorsPanel: React.FC<ColorsPanelProps> = ({ article, onUpdateArticle, masterMaterials = [] }) => {
  const [newColorName, setNewColorName] = useState('');
  const [newColorCode, setNewColorCode] = useState('');
  const [newColorHex, setNewColorHex] = useState('#1E293B');
  const [isCombination, setIsCombination] = useState(false);
  const [newSecondaryHex, setNewSecondaryHex] = useState('#E2E8F0');
  const [comboNotes, setComboNotes] = useState('');
  const [newPantone, setNewPantone] = useState('');
  const [isSampleColor, setIsSampleColor] = useState(false);
  const [selectedMaterialFilter, setSelectedMaterialFilter] = useState('ALL');
  const [aiColorBusy, setAiColorBusy] = useState(false);
  const [aiColorNotice, setAiColorNotice] = useState('');
  const [aiColorError, setAiColorError] = useState('');

  const handleToggleSampleColor = (cwId: string) => {
    onUpdateArticle({
      ...article,
      colorways: (article.colorways || []).map((c) => ({
        ...c,
        isSampleColor: c.id === cwId ? !c.isSampleColor : false,
      })),
      lastUpdated: new Date().toISOString(),
    });
  };

  const handleAiSuggestColorways = async () => {
    setAiColorBusy(true);
    setAiColorNotice('');
    setAiColorError('');
    try {
      const res = await draftProductSpecWithAi({
        scope: 'colors',
        article_code: article.code,
        article_name: article.name,
        category: article.category,
        sub_category: article.subCategory,
        business_unit: article.businessUnit,
        gender_target: article.genderTarget,
        brief_intent: article.briefIntent,
        target_user: article.targetUserDescription,
        materials: (article.materials ?? []).map((m) => m.materialName),
        colorways: (article.colorways ?? []).map((c) => c.name),
        size_set: article.sizeSet,
      });
      const recs = res.result.recommended_colorways || [];
      const existingLower = new Set((article.colorways || []).map((c) => c.name.trim().toLowerCase()));
      const existingQueue = article.aiRecommendations ?? [];
      const existingQueuedLower = new Set(
        existingQueue.filter((q) => q.kind === 'colorway').map((q) => q.title.trim().toLowerCase()),
      );
      const now = new Date().toISOString();
      const queuedAdditions: ArticleRecommendationItem[] = recs
        .filter(
          (r) =>
            r.name &&
            !existingLower.has(r.name.trim().toLowerCase()) &&
            !existingQueuedLower.has(r.name.trim().toLowerCase()),
        )
        .map((r, idx) => ({
          id: crypto.randomUUID(),
          kind: 'colorway',
          status: 'pending',
          createdAt: now,
          source: 'gemini_ai',
          title: r.name.trim(),
          rationale: r.rationale || r.combo_parts_note || 'Rekomendasi varian warna komersial AI Gemini.',
          colorwayPayload: {
            code: (r.code || `CW-${idx + 1}`).toUpperCase().slice(0, 10),
            name: r.name.trim(),
            hex: /^#[0-9a-f]{6}$/i.test(r.hex || '') ? r.hex : '#1E293B',
            secondaryHex: r.secondary_hex && /^#[0-9a-f]{6}$/i.test(r.secondary_hex) ? r.secondary_hex : undefined,
            comboPartsNote: r.combo_parts_note || undefined,
          },
        }));
      if (queuedAdditions.length === 0) {
        setAiColorNotice('Semua rekomendasi warna Gemini sudah ada di daftar artikel atau antrian.');
      } else {
        onUpdateArticle({
          ...article,
          aiRecommendations: [...queuedAdditions, ...existingQueue],
          lastUpdated: now,
        });
        setAiColorNotice(
          `✨ ${queuedAdditions.length} kandidat varian warna masuk ke Antrian Rekomendasi di bawah. Pilih Terima pada warna yang cocok!`,
        );
      }
    } catch (err) {
      setAiColorError(err instanceof Error ? err.message : 'Gagal mengembangkan varian warna dengan AI.');
    } finally {
      setAiColorBusy(false);
    }
  };

  // Edit State
  const [editingCwId, setEditingCwId] = useState<string | null>(null);
  const [editCw, setEditCw] = useState<Partial<Colorway>>({});

  const existingColorNames = useMemo(
    () => new Set((article.colorways || []).map((c) => c.name.trim().toLowerCase())),
    [article.colorways],
  );

  const assignedMaterialIds = useMemo(
    () => new Set((article.materials || []).map((m) => m.materialId)),
    [article.materials],
  );

  const catalogColors = useMemo(() => {
    const result: { name: string; hex: string; materialName: string; materialCode: string }[] = [];
    const seen = new Set<string>();

    const mats = assignedMaterialIds.size > 0
      ? masterMaterials.filter((m) => assignedMaterialIds.has(m.id))
      : masterMaterials.filter((m) => (m.availableColors?.length ?? 0) > 0);

    for (const mat of mats) {
      if (!mat.availableColors?.length) continue;
      for (const colorName of mat.availableColors) {
        const key = colorName.trim().toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        result.push({
          name: colorName.trim(),
          hex: getColorHexFromName(colorName),
          materialName: mat.name,
          materialCode: mat.code || '',
        });
      }
    }
    return result;
  }, [masterMaterials, assignedMaterialIds]);

  const materialNames = useMemo(() => {
    const set = new Set<string>();
    catalogColors.forEach((c) => set.add(c.materialName));
    return Array.from(set);
  }, [catalogColors]);

  const filteredCatalog = useMemo(() => {
    if (selectedMaterialFilter === 'ALL') return catalogColors;
    return catalogColors.filter((c) => c.materialName === selectedMaterialFilter);
  }, [catalogColors, selectedMaterialFilter]);

  const handleAddFromCatalog = (color: { name: string; hex: string; materialCode: string }) => {
    if (existingColorNames.has(color.name.trim().toLowerCase())) return;
    const idx = (article.colorways?.length || 0) + 1;
    const newCw: Colorway = {
      id: crypto.randomUUID(),
      code: `${color.materialCode.slice(-3) || 'CW'}-${idx.toString().padStart(2, '0')}`,
      name: color.name,
      hex: color.hex,
      pantone: '',
      isSampleColor: false,
    };
    onUpdateArticle({
      ...article,
      colorways: [...(article.colorways || []), newCw],
      lastUpdated: new Date().toISOString(),
    });
  };

  const handleBulkAddAll = () => {
    const toAdd = filteredCatalog.filter((c) => !existingColorNames.has(c.name.trim().toLowerCase()));
    if (!toAdd.length) return;
    const base = article.colorways?.length || 0;
    const newCws: Colorway[] = toAdd.map((c, i) => ({
      id: crypto.randomUUID(),
      code: `${c.materialCode.slice(-3) || 'CW'}-${(base + i + 1).toString().padStart(2, '0')}`,
      name: c.name,
      hex: c.hex,
      pantone: '',
      isSampleColor: false,
    }));
    onUpdateArticle({
      ...article,
      colorways: [...(article.colorways || []), ...newCws],
      lastUpdated: new Date().toISOString(),
    });
  };

  const handleAddColorway = () => {
    if (!newColorName.trim()) return;
    const newCw: Colorway = {
      id: crypto.randomUUID(),
      code: newColorCode || `CW-${(article.colorways?.length || 0) + 1}`,
      name: newColorName,
      hex: newColorHex,
      secondaryHex: isCombination ? newSecondaryHex : undefined,
      comboPartsNote: isCombination ? comboNotes : undefined,
      pantone: newPantone,
      isSampleColor,
    };

    onUpdateArticle({
      ...article,
      colorways: [...(article.colorways || []), newCw],
      lastUpdated: new Date().toISOString(),
    });

    setNewColorName('');
    setNewColorCode('');
    setNewPantone('');
    setComboNotes('');
    setIsCombination(false);
  };

  const handleSaveEdit = () => {
    if (!editingCwId) return;

    const updated = (article.colorways || []).map((cw) => {
      if (cw.id === editingCwId) {
        return {
          ...cw,
          ...editCw,
        } as Colorway;
      }
      return cw;
    });

    onUpdateArticle({
      ...article,
      colorways: updated,
      lastUpdated: new Date().toISOString(),
    });

    setEditingCwId(null);
    setEditCw({});
  };

  const handleRemoveColorway = (id: string) => {
    onUpdateArticle({
      ...article,
      colorways: (article.colorways || []).filter((c) => c.id !== id),
      lastUpdated: new Date().toISOString(),
    });
  };

  const totalSKUs = (article.colorways?.length || 0) * (article.sizeSet?.length || 0);
  const availableToAdd = filteredCatalog.filter((c) => !existingColorNames.has(c.name.trim().toLowerCase()));
  const pendingAiColorRecs = (article.aiRecommendations ?? []).filter(
    (r) => r.kind === 'colorway' && r.status === 'pending' && r.colorwayPayload,
  );

  const handleAcceptQueuedColor = (rec: ArticleRecommendationItem) => {
    const cp = rec.colorwayPayload;
    if (!cp) return;
    const exists = existingColorNames.has(cp.name.trim().toLowerCase());
    const nextColorways = exists
      ? article.colorways || []
      : [
          ...(article.colorways || []),
          {
            id: crypto.randomUUID(),
            code: cp.code,
            name: cp.name,
            hex: cp.hex,
            secondaryHex: cp.secondaryHex,
            comboPartsNote: cp.comboPartsNote,
            isSampleColor: (article.colorways?.length || 0) === 0,
          },
        ];
    onUpdateArticle({
      ...article,
      colorways: nextColorways,
      aiRecommendations: (article.aiRecommendations ?? []).map((item) =>
        item.id === rec.id ? { ...item, status: 'accepted' as const } : item,
      ),
      lastUpdated: new Date().toISOString(),
    });
  };

  const handleRejectQueuedColor = (recId: string) => {
    onUpdateArticle({
      ...article,
      aiRecommendations: (article.aiRecommendations ?? []).map((item) =>
        item.id === recId ? { ...item, status: 'rejected' as const } : item,
      ),
      lastUpdated: new Date().toISOString(),
    });
  };

  return (
    <div className="space-y-4 text-xs text-slate-900">
      {/* Header Summary, AI Developer & SKU Counter */}
      <div className="flex flex-wrap items-center justify-between gap-2 p-3 bg-slate-50 rounded-xl border border-slate-200">
        <div className="flex items-center gap-2">
          <Palette className="w-4 h-4 text-[#087E79]" />
          <span className="font-bold text-slate-900">Total Varian Warna ({article.colorways?.length || 0})</span>
          <span className="rounded-full bg-teal-100 px-2 py-0.5 font-mono text-[10px] font-bold text-[#087E79]">
            {totalSKUs} SKU ({article.sizeSet?.length || 0} Size)
          </span>
        </div>
        <button
          type="button"
          disabled={aiColorBusy}
          onClick={() => void handleAiSuggestColorways()}
          className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-indigo-700 disabled:opacity-50"
        >
          {aiColorBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
          <span>{aiColorBusy ? 'Menyusun Warna AI…' : 'Rekomendasi Warna AI → Antrian'}</span>
        </button>
      </div>
      {aiColorNotice && (
        <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] font-semibold text-emerald-800">{aiColorNotice}</p>
      )}
      {aiColorError && (
        <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-semibold text-rose-700">{aiColorError}</p>
      )}

      {pendingAiColorRecs.length > 0 && (
        <div className="rounded-xl border border-violet-200 bg-violet-50/50 p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-extrabold text-[11px] text-violet-900 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-violet-600" />
              Antrian Rekomendasi Warna AI ({pendingAiColorRecs.length} menunggu kurasi)
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {pendingAiColorRecs.map((rec) => {
              const cp = rec.colorwayPayload!;
              return (
                <div key={rec.id} className="rounded-lg border border-violet-200/80 bg-white p-2.5 flex items-start gap-2.5">
                  <div
                    className="w-9 h-9 rounded-lg border border-slate-200 shrink-0"
                    style={{
                      background: cp.secondaryHex
                        ? `linear-gradient(135deg, ${cp.hex} 50%, ${cp.secondaryHex} 50%)`
                        : cp.hex,
                    }}
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-1">
                      <span className="font-bold text-slate-900 truncate">{cp.name}</span>
                      <span className="font-mono text-[9px] bg-slate-100 px-1 rounded text-slate-600">{cp.code}</span>
                    </div>
                    {cp.comboPartsNote && (
                      <p className="text-[10px] text-slate-500 line-clamp-2">{cp.comboPartsNote}</p>
                    )}
                    <div className="flex items-center gap-1 pt-0.5">
                      <button
                        type="button"
                        onClick={() => handleAcceptQueuedColor(rec)}
                        className="inline-flex items-center gap-0.5 rounded bg-[#087E79] px-2 py-0.5 text-[10px] font-bold text-white hover:bg-[#066864]"
                      >
                        <Check className="w-3 h-3" /> Terima
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRejectQueuedColor(rec.id)}
                        className="inline-flex items-center gap-0.5 rounded border border-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-500 hover:bg-rose-50 hover:text-rose-700"
                      >
                        <X className="w-3 h-3" /> Tolak
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Sync from Master Material Colors */}
      {catalogColors.length > 0 && (
        <div className="p-3.5 bg-gradient-to-r from-teal-50/80 to-emerald-50/40 rounded-xl border border-teal-200/60 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="font-bold text-[#087E79] flex items-center gap-1.5">
              <PackagePlus className="w-4 h-4" />
              <span>Palet Warna dari Data Master Bahan Baku ({catalogColors.length})</span>
            </h4>
            {availableToAdd.length > 0 && (
              <button
                onClick={handleBulkAddAll}
                className="px-3 py-1.5 rounded-lg bg-[#087E79] text-white font-bold text-[11px] flex items-center gap-1 hover:bg-[#066864] transition-colors shadow-sm"
              >
                <Plus className="w-3 h-3" />
                Tambah Semua ({availableToAdd.length})
              </button>
            )}
          </div>

          {materialNames.length > 1 && (
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                onClick={() => setSelectedMaterialFilter('ALL')}
                className={`px-2.5 py-1 rounded-full text-[10px] font-bold transition-colors ${
                  selectedMaterialFilter === 'ALL'
                    ? 'bg-[#087E79] text-white'
                    : 'bg-white text-slate-600 border border-slate-200 hover:border-[#087E79]'
                }`}
              >
                Semua Bahan
              </button>
              {materialNames.map((name) => (
                <button
                  key={name}
                  onClick={() => setSelectedMaterialFilter(name)}
                  className={`px-2.5 py-1 rounded-full text-[10px] font-bold transition-colors ${
                    selectedMaterialFilter === name
                      ? 'bg-[#087E79] text-white'
                      : 'bg-white text-slate-600 border border-slate-200 hover:border-[#087E79]'
                  }`}
                >
                  {name}
                </button>
              ))}
            </div>
          )}

          <div className="flex flex-wrap gap-1.5">
            {filteredCatalog.map((color) => {
              const alreadyAdded = existingColorNames.has(color.name.trim().toLowerCase());
              return (
                <button
                  key={`${color.materialName}-${color.name}`}
                  onClick={() => !alreadyAdded && handleAddFromCatalog(color)}
                  disabled={alreadyAdded}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-medium transition-all ${
                    alreadyAdded
                      ? 'bg-emerald-100 text-emerald-700 border border-emerald-300 cursor-default'
                      : 'bg-white text-slate-700 border border-slate-200 hover:border-[#087E79] hover:shadow-sm cursor-pointer active:scale-95'
                  }`}
                  title={alreadyAdded ? 'Sudah ditambahkan' : `Klik untuk tambah ${color.name}`}
                >
                  <span
                    className="w-3.5 h-3.5 rounded-full border border-slate-300 flex-shrink-0"
                    style={{ backgroundColor: color.hex }}
                  />
                  <span>{color.name}</span>
                  {alreadyAdded && <Check className="w-3 h-3 text-emerald-600" />}
                </button>
              );
            })}
          </div>

          {materialNames.length > 0 && (
            <p className="text-[10px] text-teal-600/80 italic">
              Sumber: {materialNames.join(', ')} — klik warna untuk menambahkan ke artikel, atau gunakan "Tambah Semua"
            </p>
          )}
        </div>
      )}

      {/* Existing Colorways Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {(article.colorways || []).map((cw) => {
          const isEditingThis = editingCwId === cw.id;

          if (isEditingThis) {
            return (
              <div
                key={cw.id}
                className="p-3 bg-teal-50/50 rounded-xl border-2 border-[#087E79] space-y-2.5 shadow-md"
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#087E79]">Edit Varian Warna</span>
                  <button onClick={() => setEditingCwId(null)} className="text-slate-400 hover:text-slate-600">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="space-y-2">
                  <input
                    type="text"
                    value={editCw.name || ''}
                    onChange={(e) => setEditCw({ ...editCw, name: e.target.value })}
                    className="w-full p-1.5 rounded border border-slate-200 bg-white font-bold"
                    placeholder="Nama Warna"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={editCw.code || ''}
                      onChange={(e) => setEditCw({ ...editCw, code: e.target.value })}
                      className="p-1.5 rounded border border-slate-200 bg-white font-mono"
                      placeholder="Kode SKU"
                    />
                    <input
                      type="text"
                      value={editCw.pantone || ''}
                      onChange={(e) => setEditCw({ ...editCw, pantone: e.target.value })}
                      className="p-1.5 rounded border border-slate-200 bg-white"
                      placeholder="Pantone TCX"
                    />
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="flex items-center gap-1">
                      <span className="text-[10px] text-slate-500">Warna Utama:</span>
                      <input
                        type="color"
                        value={editCw.hex || '#000000'}
                        onChange={(e) => setEditCw({ ...editCw, hex: e.target.value })}
                        className="w-7 h-7 p-0.5 rounded cursor-pointer border"
                      />
                    </div>
                    <div className="flex items-center gap-1">
                      <span className="text-[10px] text-slate-500">Warna Kombinasi:</span>
                      <input
                        type="color"
                        value={editCw.secondaryHex || '#ffffff'}
                        onChange={(e) => setEditCw({ ...editCw, secondaryHex: e.target.value })}
                        className="w-7 h-7 p-0.5 rounded cursor-pointer border"
                      />
                    </div>
                  </div>

                  <input
                    type="text"
                    value={editCw.comboPartsNote || ''}
                    onChange={(e) => setEditCw({ ...editCw, comboPartsNote: e.target.value })}
                    className="w-full p-1.5 rounded border border-slate-200 bg-white text-[11px]"
                    placeholder="Catatan bagian (misal: Body Navy, Lengan Off-White)"
                  />
                </div>

                <div className="flex justify-end gap-1.5 pt-1">
                  <button
                    onClick={() => setEditingCwId(null)}
                    className="px-2.5 py-1 bg-slate-200 text-slate-700 font-bold rounded"
                  >
                    Batal
                  </button>
                  <button
                    onClick={handleSaveEdit}
                    className="px-2.5 py-1 bg-[#087E79] text-white font-bold rounded"
                  >
                    Simpan
                  </button>
                </div>
              </div>
            );
          }

          return (
            <div
              key={cw.id}
              className="p-3 bg-white rounded-xl border border-slate-200 flex items-center justify-between gap-2 shadow-2xs group hover:border-[#087E79] transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                {/* Swatch Photo or Combination Color Swatch Badge */}
                {cw.swatchImage ? (
                  <img
                    src={cw.swatchImage}
                    alt={cw.name}
                    className="w-10 h-10 rounded-lg border border-slate-200 object-cover shrink-0 bg-slate-50"
                  />
                ) : (
                  <div className="relative shrink-0">
                    <span
                      className="w-8 h-8 rounded-full border-2 border-slate-200 shadow-xs inline-block overflow-hidden"
                      style={{ backgroundColor: cw.hex }}
                    >
                      {cw.secondaryHex && (
                        <span
                          className="w-full h-1/2 block absolute bottom-0 left-0 border-t border-white/40"
                          style={{ backgroundColor: cw.secondaryHex }}
                        />
                      )}
                    </span>
                  </div>
                )}

                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-bold text-slate-900 truncate">{cw.name}</span>
                    {cw.isSampleColor && (
                      <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-teal-100 text-[#087E79]">
                        Sample Utama
                      </span>
                    )}
                  </div>
                  <div className="text-[10px] text-slate-500 font-mono">
                    {article.code}-{cw.code} {cw.pantone && `· Pantone ${cw.pantone}`}
                  </div>
                  {cw.comboPartsNote && (
                    <div className="text-[10px] text-teal-700 font-medium italic mt-0.5 line-clamp-2">
                      {cw.comboPartsNote}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => handleToggleSampleColor(cw.id)}
                  className={`p-1.5 rounded-lg transition-colors ${cw.isSampleColor ? 'text-amber-500 bg-amber-50' : 'text-slate-400 hover:text-amber-500'}`}
                  title={cw.isSampleColor ? 'Warna Sample Utama' : 'Jadikan Warna Sample Utama'}
                >
                  <Star className={`w-3.5 h-3.5 ${cw.isSampleColor ? 'fill-amber-400' : ''}`} />
                </button>
                <button
                  onClick={() => {
                    setEditingCwId(cw.id);
                    setEditCw(cw);
                  }}
                  className="text-slate-400 hover:text-[#087E79] p-1.5 transition-colors"
                  title="Edit Varian Warna"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                </button>
                <ConfirmDeleteButton
                  onConfirm={() => handleRemoveColorway(cw.id)}
                  label="Hapus Varian Warna"
                  className="text-slate-400 hover:text-rose-600 p-1.5 transition-colors"
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* Add New Colorway / Jacket Combination Form */}
      <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="font-bold text-[#087E79] flex items-center gap-1.5">
            <Palette className="w-4 h-4" />
            <span>Tambah Colorway / Varian Warna Baru (Kombinasi Jaket/Baju)</span>
          </h4>
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={isSampleColor}
                onChange={(e) => setIsSampleColor(e.target.checked)}
                className="rounded text-[#087E79] focus:ring-[#087E79]"
              />
              <span>Warna Sample</span>
            </label>
            <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={isCombination}
                onChange={(e) => setIsCombination(e.target.checked)}
                className="rounded text-[#087E79] focus:ring-[#087E79]"
              />
              <span>Model Warna Kombinasi (Multi-Color)</span>
            </label>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-5 gap-2 items-center">
          <input
            type="text"
            placeholder="Nama Warna (misal: Obsidian Navy / Off-White)"
            value={newColorName}
            onChange={(e) => setNewColorName(e.target.value)}
            className="p-2 rounded-lg border border-slate-200 bg-white text-slate-900 focus:outline-none focus:border-[#087E79] col-span-2 font-bold"
          />
          <input
            type="text"
            placeholder="Kode Warna (misal: NVY-WHT)"
            value={newColorCode}
            onChange={(e) => setNewColorCode(e.target.value)}
            className="p-2 rounded-lg border border-slate-200 bg-white text-slate-900 focus:outline-none focus:border-[#087E79] font-mono"
          />

          <div className="flex items-center gap-2 col-span-2 sm:col-span-1">
            <div className="flex items-center gap-1" title="Warna Utama (Body)">
              <span className="text-[10px] text-slate-400">Main:</span>
              <input
                type="color"
                value={newColorHex}
                onChange={(e) => setNewColorHex(e.target.value)}
                className="w-8 h-8 p-0.5 rounded-lg border border-slate-200 cursor-pointer"
              />
            </div>

            {isCombination && (
              <div className="flex items-center gap-1" title="Warna Kombinasi (Lengan/Aksen)">
                <span className="text-[10px] text-slate-400">Combo:</span>
                <input
                  type="color"
                  value={newSecondaryHex}
                  onChange={(e) => setNewSecondaryHex(e.target.value)}
                  className="w-8 h-8 p-0.5 rounded-lg border border-slate-200 cursor-pointer"
                />
              </div>
            )}
          </div>

          <input
            type="text"
            placeholder="Pantone TCX"
            value={newPantone}
            onChange={(e) => setNewPantone(e.target.value)}
            className="p-2 rounded-lg border border-slate-200 bg-white text-slate-900 focus:outline-none focus:border-[#087E79]"
          />
        </div>

        {isCombination && (
          <div className="p-2.5 rounded-lg bg-teal-50/60 border border-teal-200 space-y-1">
            <label className="text-[11px] font-bold text-teal-900 block">
              Detail Kombinasi Bagian Warna (Jaket Kombinasi):
            </label>
            <input
              type="text"
              placeholder="Contoh: Body Utama Navy 600D, Lengan & Kerah Off-White, Lining/Furing Orange"
              value={comboNotes}
              onChange={(e) => setComboNotes(e.target.value)}
              className="w-full p-2 rounded-lg border border-teal-200 bg-white text-xs text-slate-900 focus:outline-none focus:border-[#087E79]"
            />
          </div>
        )}

        <div className="flex justify-end pt-1">
          <button
            onClick={handleAddColorway}
            disabled={!newColorName.trim()}
            className="px-4 py-2 rounded-lg bg-[#087E79] text-white font-bold flex items-center justify-center gap-1.5 hover:bg-[#066864] disabled:opacity-50 transition-colors shadow-2xs"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Simpan Varian Warna</span>
          </button>
        </div>
      </div>
    </div>
  );
};
