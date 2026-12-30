/**
 * Product Launch OS 3.0 - Detail Pola Pakaian, Daftar Komponen Pola & Pola Bordir/Sablon
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Coins,
  ExternalLink,
  FileText,
  Gauge,
  Image as ImageIcon,
  Layers,
  Link2,
  Loader2,
  Plus,
  Ruler,
  Save,
  Scissors,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { draftProductSpecWithAi } from '@/modules/launch/creative/aiRepository';
import { MIXPRO_DRIVE_FOLDERS } from '@/modules/launch/shared/driveArchive';
import {
  Article,
  CostComponent,
  EmbroideryArtworkSpec,
  EmbroideryTechnique,
  PatternPiece,
} from '../../../types';
import { calculateHPP, formatIDR } from '../../../utils/calculations';
import { uploadArticleMedia } from '../../../services/media';
import { compressImageForUpload, optimizedImageUrl } from '../../../utils/cloudinary';
import { mergeAiSideBriefs } from '../../shared/AllSideBriefSection';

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

const MATERIAL_LAYERS: PatternPiece['materialLayer'][] = [
  'Main Fabric',
  'Lining / Furing',
  'Rib / Knit',
  'Interlining / Kain Keras',
  'Contrast / Kombinasi',
];

const GRAINLINES: PatternPiece['grainline'][] = [
  'Lurus (Straight)',
  'Lipat (On Fold)',
  'Bias (45°)',
  'Melintang (Cross)',
];

const EMBROIDERY_TECHNIQUES: EmbroideryTechnique[] = [
  'Bordir Komputer Flat',
  'Bordir 3D Timbul',
  'Bordir Chainstitch',
  'Bordir Appliqué / Towel',
  'Patch Rubber / PVC',
  'Patch Woven / Leather',
  'Sablon Plastisol',
  'Sablon Rubber / Waterbased',
  'Sablon High-Density / Puff',
  'Sablon DTF / Heat Transfer',
  'Woven / Rubber / Leather Patch',
  'Lainnya',
];

function buildPatternPieceTemplate(preset: 'tee' | 'jacket' | 'pants' | 'cap'): PatternPiece[] {
  const make = (
    code: string,
    partName: string,
    materialLayer: PatternPiece['materialLayer'],
    cutQty: number,
    grainline: PatternPiece['grainline'],
    seamAllowanceCm: number,
    notes: string,
  ): PatternPiece => ({
    id: crypto.randomUUID(),
    partCode: code,
    partName,
    materialLayer,
    cutQty,
    grainline,
    seamAllowanceCm,
    notes,
  });

  if (preset === 'tee') {
    return [
      make('P-01', 'Badan Depan (Front Body)', 'Main Fabric', 1, 'Lipat (On Fold)', 1.0, 'Hem bawah 2.5cm overdeck 2 jarum'),
      make('P-02', 'Badan Belakang (Back Body)', 'Main Fabric', 1, 'Lipat (On Fold)', 1.0, 'Jahit rantai pundak'),
      make('P-03', 'Lengan Kiri & Kanan (Sleeve)', 'Main Fabric', 2, 'Lurus (Straight)', 1.0, 'Tandai notch kerung depan'),
      make('P-04', 'Rib Leher (Collar Rib)', 'Rib / Knit', 1, 'Melintang (Cross)', 0.8, 'Stretch ratio 85% lingkar leher'),
      make('P-05', 'Bisban Leher Belakang (Neck Tape)', 'Contrast / Kombinasi', 1, 'Lurus (Straight)', 0.5, 'Tutup kampuh pundak-leher'),
    ];
  }
  if (preset === 'jacket') {
    return [
      make('P-01', 'Badan Depan Kiri & Kanan (Front Panel)', 'Main Fabric', 2, 'Lurus (Straight)', 1.2, 'Kampuh resleting depan 1.5cm'),
      make('P-02', 'Badan Belakang (Back Body)', 'Main Fabric', 1, 'Lipat (On Fold)', 1.2, 'Yoke punggung ganda'),
      make('P-03', 'Lengan 2-Piece (Sleeve)', 'Main Fabric', 2, 'Lurus (Straight)', 1.2, 'Tambah ease siku 1.5cm'),
      make('P-04', 'Kerah / Hoodie Panel', 'Main Fabric', 2, 'Lurus (Straight)', 1.0, 'Lapisan dalam + tali adjuster'),
      make('P-05', 'Furing Badan & Lengan (Lining)', 'Lining / Furing', 4, 'Lurus (Straight)', 1.2, 'Keliling +1cm ease gerak'),
      make('P-06', 'Saku Luar & Flap Saku (Pocket)', 'Main Fabric', 4, 'Lurus (Straight)', 1.0, 'Bartack sudut saku atas-bawah'),
      make('P-07', 'Rib Manset & Pinggang', 'Rib / Knit', 3, 'Melintang (Cross)', 1.0, 'Rib 2x2 tebal anti melar'),
    ];
  }
  if (preset === 'pants') {
    return [
      make('P-01', 'Paha Depan Kiri & Kanan (Front Leg)', 'Main Fabric', 2, 'Lurus (Straight)', 1.5, 'Tandai garis lutut & saku'),
      make('P-02', 'Paha Belakang Kiri & Kanan (Back Leg)', 'Main Fabric', 2, 'Lurus (Straight)', 1.5, 'Kampuh tengah belakang 2cm'),
      make('P-03', 'Ban Pinggang (Waistband)', 'Main Fabric', 2, 'Lurus (Straight)', 1.0, 'Lapis kain keras / elastis'),
      make('P-04', 'Kain Keras Ban Pinggang', 'Interlining / Kain Keras', 1, 'Lurus (Straight)', 0, 'Press suhu 150°C'),
      make('P-05', 'Kantong Saku Dalam (Pocket Bag)', 'Lining / Furing', 4, 'Lurus (Straight)', 1.0, 'Kain katun/drill saku tahan sobek'),
      make('P-06', 'Saku Cargo / Belakang + Flap', 'Main Fabric', 4, 'Lurus (Straight)', 1.0, 'Topstitch 2 jarum'),
    ];
  }
  return [
    make('P-01', 'Panel Depan Utama (Front Crown)', 'Main Fabric', 2, 'Lurus (Straight)', 0.8, 'Lapis buckram/interlining depan'),
    make('P-02', 'Panel Samping & Belakang', 'Main Fabric', 4, 'Lurus (Straight)', 0.8, 'Lubang eyelet bordir tiap panel'),
    make('P-03', 'Visor / Lidah Topi (Atas & Bawah)', 'Main Fabric', 2, 'Bias (45°)', 0.8, 'Topstitch 5 baris sejajar'),
    make('P-04', 'Sweatband / Pita Dalam', 'Lining / Furing', 1, 'Lurus (Straight)', 0.5, 'Katun serap keringat + woven label'),
  ];
}

function buildEmbroideryPreset(
  preset: 'chest_emb' | 'back_print' | 'sleeve_3d' | 'neck_label',
  nextIndex: number,
): EmbroideryArtworkSpec {
  const num = String(nextIndex).padStart(2, '0');
  if (preset === 'chest_emb') {
    return {
      id: crypto.randomUUID(),
      code: `BRD-${num}`,
      name: 'Logo Brand Dada Kiri',
      technique: 'Bordir Komputer Flat',
      placement: 'Dada Kiri',
      positionAnchor: '7 cm dari titik bahu (HPS), 9 cm dari tengah depan (CF)',
      widthCm: 6.5,
      heightCm: 2.8,
      stitchOrMesh: '6.800 stitches · Satin 0.4mm + Tatami fill',
      threadOrInkSpec: 'Benang Rayon/Poly 40wt — Putih (#FFFFFF) & Aksen Brand',
      backingSpec: 'Stabilizer Tear-Away 2 lapis (80gsm) + trim bersih bagian dalam',
      estimatedCostIdr: 6500,
      productionNotes: 'Pastikan tegangan benang bawah tidak tertarik ke permukaan atas.',
    };
  }
  if (preset === 'back_print') {
    return {
      id: crypto.randomUUID(),
      code: `SBL-${num}`,
      name: 'Artwork Grafis Punggung',
      technique: 'Sablon Plastisol',
      placement: 'Punggung Tengah',
      positionAnchor: '9 cm di bawah garis jahitan kerah belakang (CB)',
      widthCm: 28,
      heightCm: 34,
      stitchOrMesh: 'Screen Mesh T61 · Underbase 2x + Warna 2x + Curing 160°C',
      threadOrInkSpec: 'Plastisol Matte Soft-Hand — 3 warna solid',
      backingSpec: 'Heat press finishing 160°C 10 detik (kertas teflon matte)',
      estimatedCostIdr: 18000,
      productionNotes: 'Uji tarik & uji cuci 1x sebelum produksi massal.',
    };
  }
  if (preset === 'sleeve_3d') {
    return {
      id: crypto.randomUUID(),
      code: `BRD-${num}`,
      name: 'Emblem 3D Timbul Lengan / Topi',
      technique: 'Bordir 3D Timbul',
      placement: 'Lengan Kanan / Panel Depan',
      positionAnchor: '4 cm di atas ujung manset lengan kanan (tengah)',
      widthCm: 5.5,
      heightCm: 3.5,
      stitchOrMesh: '9.500 stitches · Foam EVA 3mm · Kerapatan 0.35mm',
      threadOrInkSpec: 'Benang Polyester 40wt tahan gesek — 2 warna kontras',
      backingSpec: 'Cut-away stabilizer + EVA foam 3mm warna senada benang',
      estimatedCostIdr: 11000,
      productionNotes: 'Bersihkan sisa foam di tepi huruf dengan heat gun ringan.',
    };
  }
  return {
    id: crypto.randomUUID(),
    code: `LBL-${num}`,
    name: 'Woven Main Label + Size Tab',
    technique: 'Woven / Rubber / Leather Patch',
    placement: 'Kerah Dalam Belakang',
    positionAnchor: 'Tengah kerah dalam, 1.2 cm di bawah jahitan rib leher',
    widthCm: 6.0,
    heightCm: 2.2,
    stitchOrMesh: 'Woven Damask High-Density (end-fold lembut)',
    threadOrInkSpec: 'Dasar Hitam (#111827), Teks Putih (#FFFFFF)',
    backingSpec: 'Jahit keliling 4 sisi rapi menembus bisban leher (tidak tembus ke luar)',
    estimatedCostIdr: 3500,
    productionNotes: 'Sertakan size tab (S/M/L/XL) tepat di bawah main label.',
  };
}

export const PatternPanel: React.FC<PatternPanelProps> = ({ article, onUpdateArticle }) => {
  const stored = article.patternSpecification;
  const [activeSubTab, setActiveSubTab] = useState<'pattern' | 'embroidery'>('pattern');

  // Pattern specification state
  const [version, setVersion] = useState(stored?.version || '1.0');
  const [patternMaker, setPatternMaker] = useState(stored?.patternMaker || article.pimproName || '');
  const [markerEfficiency, setMarkerEfficiency] = useState(stored?.markerEfficiency || 0);
  const [estimatedConsumption, setEstimatedConsumption] = useState(stored?.estimatedConsumption || 0);
  const [unit, setUnit] = useState<'meter' | 'yard'>(stored?.unit || 'meter');
  const [seamAllowanceDefaultCm, setSeamAllowanceDefaultCm] = useState(stored?.seamAllowanceDefaultCm ?? 1.0);
  const [shrinkageTolerance, setShrinkageTolerance] = useState(stored?.shrinkageTolerance || '±2% panjang / ±1.5% lebar');
  const [silhouette, setSilhouette] = useState(stored?.silhouette || '');
  const [collarDetail, setCollarDetail] = useState(stored?.collarDetail || '');
  const [sleeveDetail, setSleeveDetail] = useState(stored?.sleeveDetail || '');
  const [stitchingSpec, setStitchingSpec] = useState(stored?.stitchingSpec || '');
  const [embellishmentSpec, setEmbellishmentSpec] = useState(stored?.embellishmentSpec || '');
  const [gradingRule, setGradingRule] = useState(stored?.gradingRule || '');
  const [patternFileUrl, setPatternFileUrl] = useState(stored?.patternFileUrl || '');
  const [patternNotes, setPatternNotes] = useState(stored?.notes || '');
  const [pieces, setPieces] = useState<PatternPiece[]>(stored?.pieces || []);

  // Embroidery / Artwork specs state
  const [embroiderySpecs, setEmbroiderySpecs] = useState<EmbroideryArtworkSpec[]>(article.embroiderySpecs || []);
  const [uploadingArtworkId, setUploadingArtworkId] = useState<string | null>(null);
  const artworkFileRefs = useRef<Record<string, HTMLInputElement | null>>({});

  // Status UI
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
    setSeamAllowanceDefaultCm(next?.seamAllowanceDefaultCm ?? 1.0);
    setShrinkageTolerance(next?.shrinkageTolerance || '±2% panjang / ±1.5% lebar');
    setSilhouette(next?.silhouette || '');
    setCollarDetail(next?.collarDetail || '');
    setSleeveDetail(next?.sleeveDetail || '');
    setStitchingSpec(next?.stitchingSpec || '');
    setEmbellishmentSpec(next?.embellishmentSpec || '');
    setGradingRule(next?.gradingRule || '');
    setPatternFileUrl(next?.patternFileUrl || '');
    setPatternNotes(next?.notes || '');
    setPieces(next?.pieces || []);
    setEmbroiderySpecs(article.embroiderySpecs || []);
  }, [article.id, article.lastUpdated]);

  const missingRecommended = [
    !patternMaker.trim() && 'nama pattern maker',
    markerEfficiency <= 0 && 'efisiensi marker',
    estimatedConsumption <= 0 && 'konsumsi per produk',
  ].filter(Boolean) as string[];

  const totalCutSheets = pieces.reduce((sum, p) => sum + (Number(p.cutQty) || 0), 0);
  const totalEmbroideryCost = embroiderySpecs.reduce((sum, e) => sum + (Number(e.estimatedCostIdr) || 0), 0);

  const persistAll = (
    nextPieces = pieces,
    nextEmbroideries = embroiderySpecs,
    extraPatch?: Partial<Article>,
  ) => {
    const now = new Date().toISOString();
    onUpdateArticle({
      ...article,
      ...extraPatch,
      patternSpecification: {
        version: version.trim() || '1.0',
        patternMaker: patternMaker.trim(),
        markerEfficiency,
        estimatedConsumption,
        unit,
        seamAllowanceDefaultCm,
        shrinkageTolerance: shrinkageTolerance.trim(),
        silhouette: silhouette.trim(),
        collarDetail: collarDetail.trim(),
        sleeveDetail: sleeveDetail.trim(),
        stitchingSpec: stitchingSpec.trim(),
        embellishmentSpec: embellishmentSpec.trim(),
        gradingRule: gradingRule.trim(),
        patternFileUrl: patternFileUrl.trim(),
        notes: patternNotes.trim(),
        pieces: nextPieces,
        updatedAt: now,
      },
      embroiderySpecs: nextEmbroideries,
      lastUpdated: now,
    });
    setSaved(true);
    window.setTimeout(() => setSaved(false), 1800);
  };

  const handleAddPiece = () => {
    const nextNum = String(pieces.length + 1).padStart(2, '0');
    const next: PatternPiece[] = [
      ...pieces,
      {
        id: crypto.randomUUID(),
        partCode: `P-${nextNum}`,
        partName: '',
        materialLayer: 'Main Fabric',
        cutQty: 1,
        grainline: 'Lurus (Straight)',
        seamAllowanceCm: seamAllowanceDefaultCm || 1.0,
        notes: '',
      },
    ];
    setPieces(next);
  };

  const handleApplyPieceTemplate = (preset: 'tee' | 'jacket' | 'pants' | 'cap') => {
    const generated = buildPatternPieceTemplate(preset);
    setPieces(generated);
    persistAll(generated, embroiderySpecs);
    setDraftNotice(`Template ${generated.length} komponen pola berhasil diterapkan & disimpan.`);
  };

  const handleUpdatePiece = (id: string, patch: Partial<PatternPiece>) => {
    setPieces((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  };

  const handleRemovePiece = (id: string) => {
    const next = pieces.filter((p) => p.id !== id);
    setPieces(next);
    persistAll(next, embroiderySpecs);
  };

  const handleAddEmbroidery = (preset?: 'chest_emb' | 'back_print' | 'sleeve_3d' | 'neck_label') => {
    const idx = embroiderySpecs.length + 1;
    const item: EmbroideryArtworkSpec = preset
      ? buildEmbroideryPreset(preset, idx)
      : {
          id: crypto.randomUUID(),
          code: `ART-${String(idx).padStart(2, '0')}`,
          name: '',
          technique: 'Bordir Komputer Flat',
          placement: 'Dada Kiri',
          positionAnchor: '',
          widthCm: 6,
          heightCm: 3,
          stitchOrMesh: '',
          threadOrInkSpec: '',
          backingSpec: '',
          estimatedCostIdr: 0,
          productionNotes: '',
        };
    const next = [...embroiderySpecs, item];
    setEmbroiderySpecs(next);
    persistAll(pieces, next);
  };

  const handleUpdateEmbroidery = (id: string, patch: Partial<EmbroideryArtworkSpec>) => {
    setEmbroiderySpecs((prev) => prev.map((e) => (e.id === id ? { ...e, ...patch } : e)));
  };

  const handleRemoveEmbroidery = (id: string) => {
    const next = embroiderySpecs.filter((e) => e.id !== id);
    setEmbroiderySpecs(next);
    persistAll(pieces, next);
  };

  const handleUploadArtworkImage = async (embId: string, file: File | undefined) => {
    if (!file) return;
    setUploadingArtworkId(embId);
    setDraftError('');
    try {
      const optimized = await compressImageForUpload(file);
      const uploaded = await uploadArticleMedia(article.id, optimized, 'REFERENCE');
      const next = embroiderySpecs.map((e) =>
        e.id === embId ? { ...e, artworkPreviewUrl: uploaded.url } : e,
      );
      setEmbroiderySpecs(next);
      persistAll(pieces, next);
      setDraftNotice('Mockup pola bordir/sablon berhasil diunggah.');
    } catch (err) {
      setDraftError(err instanceof Error ? err.message : 'Gagal mengunggah gambar mockup bordir/sablon.');
    } finally {
      setUploadingArtworkId(null);
      const ref = artworkFileRefs.current[embId];
      if (ref) ref.value = '';
    }
  };

  const handleSyncEmbroideryToHpp = () => {
    if (totalEmbroideryCost <= 0) {
      setDraftError('Isi estimasi ongkos bordir/sablon (> Rp 0) terlebih dahulu sebelum sinkron ke HPP.');
      return;
    }
    const compId = 'cc-embroidery-sync';
    const existing = (article.costComponents || []).filter((c) => c.id !== compId);
    const syncedComp: CostComponent = {
      id: compId,
      name: `Bordir / Sablon / Aplikasi (${embroiderySpecs.length} titik)`,
      category: 'CMT & Service',
      calculationMethod: 'per_unit',
      amount: totalEmbroideryCost,
      isIncluded: true,
      isCustom: false,
    };
    const updatedComponents = [...existing, syncedComp];
    const nextCalculatedHpp = calculateHPP({ ...article, costComponents: updatedComponents });
    persistAll(pieces, embroiderySpecs, {
      costComponents: updatedComponents,
      calculatedHPP: nextCalculatedHpp,
    });
    setDraftNotice(`Biaya bordir/sablon (${formatIDR(totalEmbroideryCost)}/pcs) berhasil disinkronkan ke rincian HPP!`);
  };

  const handleAiDraft = async () => {
    setDrafting(true);
    setDraftError('');
    setDraftNotice('');
    try {
      const res = await draftProductSpecWithAi({
        scope: 'pattern',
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
      const nextSeam = d.seam_allowance_default_cm && d.seam_allowance_default_cm > 0
        ? d.seam_allowance_default_cm
        : seamAllowanceDefaultCm;
      const nextShrink = d.shrinkage_tolerance || shrinkageTolerance;
      const nextEff = d.marker_efficiency > 0 ? Math.min(100, Math.max(0, d.marker_efficiency)) : markerEfficiency;
      const nextCons = d.estimated_consumption > 0 ? d.estimated_consumption : estimatedConsumption;
      const nextUnit = d.consumption_unit === 'yard' || d.consumption_unit === 'meter' ? d.consumption_unit : unit;
      const nextNotes = d.cutting_notes || patternNotes;
      const nextMaker = patternMaker.trim() || article.pimproName || 'Tim Pattern';

      const nextPieces: PatternPiece[] = d.pattern_pieces?.length
        ? d.pattern_pieces.map((p, idx) => ({
            id: crypto.randomUUID(),
            partCode: p.part_code || `P-${String(idx + 1).padStart(2, '0')}`,
            partName: p.part_name,
            materialLayer: p.material_layer || 'Main Fabric',
            cutQty: Math.max(1, Number(p.cut_qty) || 1),
            grainline: p.grainline || 'Lurus (Straight)',
            seamAllowanceCm: Number(p.seam_allowance_cm) >= 0 ? Number(p.seam_allowance_cm) : nextSeam,
            notes: p.notes || '',
          }))
        : pieces;

      const nextEmbroideries: EmbroideryArtworkSpec[] = d.embroidery_specs?.length
        ? d.embroidery_specs.map((e, idx) => ({
            id: crypto.randomUUID(),
            code: e.code || `BRD-${String(idx + 1).padStart(2, '0')}`,
            name: e.name,
            technique: e.technique || 'Bordir Komputer Flat',
            placement: e.placement,
            positionAnchor: e.position_anchor,
            widthCm: Number(e.width_cm) || 6,
            heightCm: Number(e.height_cm) || 3,
            stitchOrMesh: e.stitch_or_mesh,
            threadOrInkSpec: e.thread_or_ink_spec,
            backingSpec: e.backing_spec,
            estimatedCostIdr: Math.max(0, Number(e.estimated_cost_idr) || 0),
            productionNotes: e.production_notes,
          }))
        : embroiderySpecs;

      const mergedSides = mergeAiSideBriefs(article.sideBriefs, d.side_briefs, false);

      setSilhouette(nextSilhouette);
      setCollarDetail(nextCollar);
      setSleeveDetail(nextSleeve);
      setStitchingSpec(nextStitching);
      setEmbellishmentSpec(nextEmbellishment);
      setGradingRule(nextGrading);
      setSeamAllowanceDefaultCm(nextSeam);
      setShrinkageTolerance(nextShrink);
      setMarkerEfficiency(nextEff);
      setEstimatedConsumption(nextCons);
      setUnit(nextUnit);
      setPatternNotes(nextNotes);
      setPatternMaker(nextMaker);
      setPieces(nextPieces);
      setEmbroiderySpecs(nextEmbroideries);

      const now = new Date().toISOString();
      // Auto-sync AI embroidery costs & recommended CMT/packaging + colorways + pricing when empty
      const embTotal = nextEmbroideries.reduce((sum, e) => sum + (Number(e.estimatedCostIdr) || 0), 0);
      let nextCostComponents = [...(article.costComponents || [])];
      if (embTotal > 0) {
        nextCostComponents = [
          ...nextCostComponents.filter((c) => c.id !== 'cc-embroidery-sync'),
          {
            id: 'cc-embroidery-sync',
            name: `Bordir / Sablon / Aplikasi (${nextEmbroideries.length} titik)`,
            category: 'CMT & Service',
            calculationMethod: 'per_unit',
            amount: embTotal,
            isIncluded: true,
            isCustom: false,
          },
        ];
      }
      if (d.recommended_cost_components?.length) {
        const existingNames = new Set(nextCostComponents.map((c) => c.name.toLowerCase()));
        for (const rec of d.recommended_cost_components) {
          if (rec.name && rec.amount > 0 && !existingNames.has(rec.name.toLowerCase())) {
            nextCostComponents.push({
              id: crypto.randomUUID(),
              name: rec.name,
              category: rec.category === 'Overhead' ? 'Overhead & Allowance' : rec.category,
              calculationMethod: 'per_unit',
              amount: Math.round(rec.amount),
              isIncluded: true,
              isCustom: true,
            });
          }
        }
      }
      const nextColorways =
        (article.colorways?.length ?? 0) === 0 && d.recommended_colorways?.length
          ? d.recommended_colorways.map((c, idx) => ({
              id: crypto.randomUUID(),
              code: (c.code || `CW-${idx + 1}`).toUpperCase().slice(0, 10),
              name: c.name,
              hex: /^#[0-9a-f]{6}$/i.test(c.hex || '') ? c.hex : '#1E293B',
              secondaryHex: c.secondary_hex && /^#[0-9a-f]{6}$/i.test(c.secondary_hex) ? c.secondary_hex : undefined,
              comboPartsNote: c.combo_parts_note || undefined,
              isSampleColor: idx === 0,
            }))
          : article.colorways;
      const nextTargetHpp = article.targetHPP > 0 ? article.targetHPP : Math.round(d.recommended_target_hpp || 0);
      const nextTargetMsrp = article.targetPriceMSRP > 0 ? article.targetPriceMSRP : Math.round(d.recommended_target_msrp || 0);
      const nextCalcHpp = calculateHPP({ ...article, costComponents: nextCostComponents });

      onUpdateArticle({
        ...article,
        colorways: nextColorways,
        costComponents: nextCostComponents,
        targetHPP: nextTargetHpp,
        targetPriceMSRP: nextTargetMsrp,
        calculatedHPP: nextCalcHpp,
        patternSpecification: {
          version: version.trim() || '1.0',
          patternMaker: nextMaker,
          markerEfficiency: nextEff,
          estimatedConsumption: nextCons,
          unit: nextUnit,
          seamAllowanceDefaultCm: nextSeam,
          shrinkageTolerance: nextShrink,
          silhouette: nextSilhouette.trim(),
          collarDetail: nextCollar.trim(),
          sleeveDetail: nextSleeve.trim(),
          stitchingSpec: nextStitching.trim(),
          embellishmentSpec: nextEmbellishment.trim(),
          gradingRule: nextGrading.trim(),
          patternFileUrl: patternFileUrl.trim(),
          notes: nextNotes.trim(),
          pieces: nextPieces,
          updatedAt: now,
        },
        embroiderySpecs: nextEmbroideries,
        sideBriefs: mergedSides,
        copywriting: article.copywriting?.trim() ? article.copywriting : (d.copywriting || article.copywriting),
        sellingPoints: (article.sellingPoints?.length ? article.sellingPoints : d.selling_points) || article.sellingPoints,
        contentAngles: (article.contentAngles?.length ? article.contentAngles : d.content_angles) || article.contentAngles,
        lastUpdated: now,
      });
      setSaved(true);
      setDraftNotice(
        `✨ AI Gemini menyusun & menyimpan ${nextPieces.length} potongan pola, ${nextEmbroideries.length} titik bordir/sablon, plus mengisi brief 6 sisi & copywriting kosong!`,
      );
      window.setTimeout(() => setSaved(false), 2400);
    } catch (err) {
      setDraftError(err instanceof Error ? err.message : 'Gagal menyusun spesifikasi pola & bordir AI.');
    } finally {
      setDrafting(false);
    }
  };

  const validPatternUrl = /^https?:\/\//i.test(patternFileUrl.trim()) ? patternFileUrl.trim() : '';

  return (
    <div className="space-y-4 text-xs text-slate-900">
      {/* Top Action Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 p-3 bg-slate-50 rounded-xl border border-slate-200">
        <div className="flex items-center gap-2">
          <Layers className="w-4 h-4 text-[#087E79]" />
          <div>
            <span className="font-bold text-slate-900 block">Detail Pola Pakaian, Potongan Panel &amp; Pola Bordir / Sablon</span>
            <span className="text-[10px] text-slate-500">
              {pieces.length} komponen pola ({totalCutSheets} lembar/pcs) · {embroiderySpecs.length} titik bordir/sablon ({formatIDR(totalEmbroideryCost)}/pcs)
            </span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={drafting}
            onClick={() => void handleAiDraft()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-[11px] font-bold text-white transition-colors hover:bg-indigo-700 disabled:opacity-50"
          >
            {drafting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
            <span>{drafting ? 'Menyusun Techpack AI…' : 'Generate Pola, Bordir & 6 Sisi (AI)'}</span>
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

      {/* Sub-Tabs Switcher */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-slate-100 p-1 border border-slate-200">
        <button
          type="button"
          onClick={() => setActiveSubTab('pattern')}
          className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg text-[11px] font-extrabold transition-all ${
            activeSubTab === 'pattern'
              ? 'bg-[#087E79] text-white shadow-2xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Scissors className="w-3.5 h-3.5" />
          <span>1. Pola Pakaian &amp; Potongan ({pieces.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveSubTab('embroidery')}
          className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg text-[11px] font-extrabold transition-all ${
            activeSubTab === 'embroidery'
              ? 'bg-[#087E79] text-white shadow-2xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>2. Pola Bordir, Sablon &amp; Label ({embroiderySpecs.length})</span>
        </button>
      </div>

      {draftNotice && (
        <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] font-semibold text-emerald-700 flex items-center gap-1.5">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{draftNotice}</span>
        </p>
      )}
      {draftError && (
        <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-semibold text-rose-700">
          {draftError}
        </p>
      )}

      {/* ================================================================= */}
      {/* TAB 1: DETAIL POLA PAKAIAN, KONSTRUKSI & DAFTAR POTONGAN PANEL     */}
      {/* ================================================================= */}
      {activeSubTab === 'pattern' && (
        <div className="space-y-4">
          {/* Baris 1: Pattern Maker, Efisiensi Marker, Konsumsi, Kampuh & Susut */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
            <div className="p-3 bg-white rounded-xl border border-slate-200 space-y-1">
              <span className="text-[10px] font-bold text-slate-500">Pattern Maker / Drafter</span>
              <input
                type="text"
                value={patternMaker}
                onChange={(e) => setPatternMaker(e.target.value)}
                placeholder="Nama drafter pola"
                className="w-full font-bold text-xs bg-transparent border-b border-slate-200 text-slate-900 focus:outline-none focus:border-[#087E79]"
              />
            </div>

            <div className="p-3 bg-white rounded-xl border border-slate-200 space-y-1">
              <span className="flex items-center gap-1 text-[10px] font-bold text-slate-500"><Gauge className="h-3 w-3" /> Efisiensi Marker</span>
              <div className="flex items-center gap-1.5 font-mono font-bold text-sm text-[#087E79]">
                <input
                  type="number"
                  min={0}
                  max={100}
                  step="0.1"
                  value={markerEfficiency}
                  onChange={(e) => setMarkerEfficiency(Math.min(100, Math.max(0, parseFloat(e.target.value) || 0)))}
                  className="w-16 bg-transparent border-b border-slate-200 text-slate-900 focus:outline-none text-right focus:border-[#087E79]"
                />
                <span>%</span>
              </div>
            </div>

            <div className="p-3 bg-white rounded-xl border border-slate-200 space-y-1">
              <span className="flex items-center gap-1 text-[10px] font-bold text-slate-500"><Ruler className="h-3 w-3" /> Konsumsi / Pcs</span>
              <div className="flex items-center gap-1.5 font-mono font-bold text-sm text-[#087E79]">
                <input
                  type="number"
                  step="0.01"
                  value={estimatedConsumption}
                  onChange={(e) => setEstimatedConsumption(parseFloat(e.target.value) || 0)}
                  className="w-16 bg-transparent border-b border-slate-200 text-slate-900 focus:outline-none text-right focus:border-[#087E79]"
                />
                <select
                  value={unit}
                  onChange={(event) => setUnit(event.target.value as 'meter' | 'yard')}
                  className="rounded-lg border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-bold"
                >
                  <option value="meter">Meter</option>
                  <option value="yard">Yard</option>
                </select>
              </div>
            </div>

            <div className="p-3 bg-white rounded-xl border border-slate-200 space-y-1">
              <span className="text-[10px] font-bold text-slate-500">Kampuh Standar</span>
              <div className="flex items-center gap-1.5 font-mono font-bold text-sm text-[#087E79]">
                <input
                  type="number"
                  step="0.1"
                  min={0}
                  value={seamAllowanceDefaultCm}
                  onChange={(e) => setSeamAllowanceDefaultCm(Math.max(0, parseFloat(e.target.value) || 0))}
                  className="w-16 bg-transparent border-b border-slate-200 text-slate-900 focus:outline-none text-right focus:border-[#087E79]"
                />
                <span className="text-xs">cm</span>
              </div>
            </div>

            <div className="p-3 bg-white rounded-xl border border-slate-200 space-y-1">
              <span className="text-[10px] font-bold text-slate-500">Toleransi Susut Kain</span>
              <input
                type="text"
                value={shrinkageTolerance}
                onChange={(e) => setShrinkageTolerance(e.target.value)}
                placeholder="±2% P / ±1.5% L"
                className="w-full font-semibold text-xs bg-transparent border-b border-slate-200 text-slate-900 focus:outline-none focus:border-[#087E79]"
              />
            </div>
          </div>

          {/* Baris 2: Detail Konstruksi Garment */}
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
                <span className="text-[11px] font-semibold text-slate-600">Ringkasan Saku, Trims &amp; Aksesori</span>
                <input
                  type="text"
                  value={embellishmentSpec}
                  onChange={(e) => setEmbellishmentSpec(e.target.value)}
                  placeholder="Contoh: Resleting YKK #5 metal, eyelet hitam doff, woven label + hangtag"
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
          </div>

          {/* Baris 3: Daftar Komponen / Potongan Pola Pakaian (Bill of Pattern Pieces) */}
          <div className="p-3.5 bg-white rounded-xl border border-slate-200 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h4 className="font-bold text-slate-900 flex items-center gap-1.5">
                  <Layers className="w-4 h-4 text-[#087E79]" />
                  <span>Daftar Komponen / Potongan Pola Pakaian ({pieces.length} Panel · {totalCutSheets} Lembar/Pcs)</span>
                </h4>
                <p className="text-[10px] text-slate-500 mt-0.5">
                  Rincian potongan blok pola untuk tim cutting &amp; marker (layer bahan, jumlah potong, arah serat &amp; kampuh).
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleApplyPieceTemplate('tee')}
                  className="px-2 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[10px] font-bold text-slate-700"
                >
                  Template Kaos
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPieceTemplate('jacket')}
                  className="px-2 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[10px] font-bold text-slate-700"
                >
                  Template Jaket/Hoodie
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPieceTemplate('pants')}
                  className="px-2 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[10px] font-bold text-slate-700"
                >
                  Template Celana
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyPieceTemplate('cap')}
                  className="px-2 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[10px] font-bold text-slate-700"
                >
                  Template Topi
                </button>
                <button
                  type="button"
                  onClick={handleAddPiece}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#087E79] hover:bg-[#066864] text-white text-[10px] font-bold"
                >
                  <Plus className="w-3 h-3" />
                  <span>Tambah Panel</span>
                </button>
              </div>
            </div>

            {pieces.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-4 text-center text-[11px] text-slate-500">
                Belum ada rincian panel pola. Klik salah satu tombol <strong>Template</strong> di atas, <strong>+ Tambah Panel</strong>, atau <strong>Generate AI</strong>.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full min-w-[740px] text-left text-[11px] border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold text-slate-500 uppercase">
                      <th className="py-2 px-2 w-16">Kode</th>
                      <th className="py-2 px-2">Nama Panel / Bagian Pola</th>
                      <th className="py-2 px-2 w-36">Layer Bahan</th>
                      <th className="py-2 px-2 w-16 text-center">Cut Qty</th>
                      <th className="py-2 px-2 w-36">Arah Serat (Grain)</th>
                      <th className="py-2 px-2 w-20 text-center">Kampuh</th>
                      <th className="py-2 px-2">Catatan Potong</th>
                      <th className="py-2 px-2 w-10" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {pieces.map((piece) => (
                      <tr key={piece.id} className="bg-white">
                        <td className="p-1.5">
                          <input
                            type="text"
                            value={piece.partCode}
                            onChange={(e) => handleUpdatePiece(piece.id, { partCode: e.target.value.toUpperCase() })}
                            className="w-full rounded-md border border-slate-200 bg-slate-50 px-1.5 py-1 font-mono text-[10px] font-bold"
                          />
                        </td>
                        <td className="p-1.5">
                          <input
                            type="text"
                            value={piece.partName}
                            onChange={(e) => handleUpdatePiece(piece.id, { partName: e.target.value })}
                            placeholder="Misal: Badan Depan (Front)"
                            className="w-full rounded-md border border-slate-200 bg-slate-50 px-2 py-1 font-semibold"
                          />
                        </td>
                        <td className="p-1.5">
                          <select
                            value={piece.materialLayer}
                            onChange={(e) => handleUpdatePiece(piece.id, { materialLayer: e.target.value as PatternPiece['materialLayer'] })}
                            className="w-full rounded-md border border-slate-200 bg-slate-50 px-1.5 py-1 text-[10px] font-semibold"
                          >
                            {MATERIAL_LAYERS.map((layer) => (
                              <option key={layer} value={layer}>{layer}</option>
                            ))}
                          </select>
                        </td>
                        <td className="p-1.5">
                          <input
                            type="number"
                            min={1}
                            value={piece.cutQty}
                            onChange={(e) => handleUpdatePiece(piece.id, { cutQty: Math.max(1, Number(e.target.value) || 1) })}
                            className="w-full rounded-md border border-slate-200 bg-slate-50 px-1.5 py-1 text-center font-mono font-bold"
                          />
                        </td>
                        <td className="p-1.5">
                          <select
                            value={piece.grainline}
                            onChange={(e) => handleUpdatePiece(piece.id, { grainline: e.target.value as PatternPiece['grainline'] })}
                            className="w-full rounded-md border border-slate-200 bg-slate-50 px-1.5 py-1 text-[10px] font-semibold"
                          >
                            {GRAINLINES.map((g) => (
                              <option key={g} value={g}>{g}</option>
                            ))}
                          </select>
                        </td>
                        <td className="p-1.5">
                          <div className="flex items-center gap-1">
                            <input
                              type="number"
                              step="0.1"
                              min={0}
                              value={piece.seamAllowanceCm}
                              onChange={(e) => handleUpdatePiece(piece.id, { seamAllowanceCm: Math.max(0, parseFloat(e.target.value) || 0) })}
                              className="w-full rounded-md border border-slate-200 bg-slate-50 px-1.5 py-1 text-center font-mono"
                            />
                            <span className="text-[9px] text-slate-400">cm</span>
                          </div>
                        </td>
                        <td className="p-1.5">
                          <input
                            type="text"
                            value={piece.notes || ''}
                            onChange={(e) => handleUpdatePiece(piece.id, { notes: e.target.value })}
                            placeholder="Notch, lipatan, bartack..."
                            className="w-full rounded-md border border-slate-200 bg-slate-50 px-2 py-1"
                          />
                        </td>
                        <td className="p-1.5 text-center">
                          <button
                            type="button"
                            onClick={() => handleRemovePiece(piece.id)}
                            className="p-1 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                            title="Hapus panel pola"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Link File Pola Google Drive & Catatan Cutting */}
          <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-1 text-[11px] font-semibold text-slate-600">
                  <Link2 className="h-3.5 w-3.5 text-indigo-600" />
                  Link File Master Pola Pakaian di Google Drive (DXF / AI / CDR / PDF)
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
                  className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-slate-900 focus:border-[#087E79] focus:outline-none"
                />
                {validPatternUrl && (
                  <a
                    href={validPatternUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-[11px] font-bold text-indigo-700 hover:bg-indigo-100 shrink-0"
                  >
                    Buka Drive <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="font-bold flex items-center gap-1.5 text-[#087E79]">
                <FileText className="w-4 h-4" />
                <span>Catatan Konstruksi Pola &amp; Penyesuaian Cutting</span>
              </label>
              <textarea
                rows={3}
                value={patternNotes}
                onChange={(e) => setPatternNotes(e.target.value)}
                placeholder="Catat toleransi susut, seam allowance khusus, arah serat, atau revisi cutting."
                className="w-full p-2.5 rounded-lg border border-slate-200 bg-white text-slate-900 focus:outline-none focus:border-[#087E79]"
              />
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 2: DETAIL POLA BORDIR, SABLON & APLIKASI ARTWORK              */}
      {/* ================================================================= */}
      {activeSubTab === 'embroidery' && (
        <div className="space-y-3.5">
          {/* Toolbar Bordir & Sinkron HPP */}
          <div className="p-3.5 bg-white rounded-xl border border-slate-200 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h4 className="font-bold text-slate-900 flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-[#087E79]" />
                  <span>Spesifikasi Pola Bordir, Sablon &amp; Label ({embroiderySpecs.length} Titik)</span>
                </h4>
                <p className="text-[10px] text-slate-500 mt-0.5">
                  Tentukan posisi penempatan (cm), ukuran L×T, jenis teknik, stitch/mesh, benang/tinta, backing &amp; file .DST/.EMB/.AI untuk vendor.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleSyncEmbroideryToHpp}
                  disabled={totalEmbroideryCost <= 0}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-[10px] font-extrabold disabled:opacity-40"
                  title="Masukkan total estimasi ongkos bordir/sablon ke komponen biaya HPP"
                >
                  <Coins className="w-3.5 h-3.5" />
                  <span>Sinkron ke HPP ({formatIDR(totalEmbroideryCost)})</span>
                </button>
                <a
                  href={MIXPRO_DRIVE_FOLDERS.patenTechPacks}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-700 text-[10px] font-bold hover:bg-indigo-100"
                >
                  Drive .DST/.EMB <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>

            {/* Preset Quick-Add Buttons */}
            <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
              <span className="text-[10px] font-bold text-slate-400 mr-1">Tambah Cepat:</span>
              <button
                type="button"
                onClick={() => handleAddEmbroidery('chest_emb')}
                className="px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[10px] font-bold text-slate-700"
              >
                + Bordir Dada Kiri
              </button>
              <button
                type="button"
                onClick={() => handleAddEmbroidery('back_print')}
                className="px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[10px] font-bold text-slate-700"
              >
                + Sablon Punggung
              </button>
              <button
                type="button"
                onClick={() => handleAddEmbroidery('sleeve_3d')}
                className="px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[10px] font-bold text-slate-700"
              >
                + Bordir 3D Lengan/Topi
              </button>
              <button
                type="button"
                onClick={() => handleAddEmbroidery('neck_label')}
                className="px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[10px] font-bold text-slate-700"
              >
                + Woven Label Kerah
              </button>
              <button
                type="button"
                onClick={() => handleAddEmbroidery()}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#087E79] hover:bg-[#066864] text-white text-[10px] font-bold"
              >
                <Plus className="w-3 h-3" />
                <span>Titik Custom</span>
              </button>
            </div>
          </div>

          {embroiderySpecs.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-6 text-center text-xs text-slate-500 space-y-1">
              <p className="font-bold text-slate-700">Belum ada detail pola bordir, sablon, atau label.</p>
              <p className="text-[11px]">Gunakan tombol <strong>Tambah Cepat</strong> di atas atau klik <strong>Generate Pola, Bordir &amp; 6 Sisi (AI)</strong>.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {embroiderySpecs.map((emb) => {
                const isUploading = uploadingArtworkId === emb.id;
                const validMasterUrl = /^https?:\/\//i.test((emb.masterFileUrl || '').trim())
                  ? emb.masterFileUrl!.trim()
                  : '';
                return (
                  <div
                    key={emb.id}
                    className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-3 shadow-2xs"
                  >
                    {/* Card Header */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        <input
                          type="text"
                          value={emb.code}
                          onChange={(e) => handleUpdateEmbroidery(emb.id, { code: e.target.value.toUpperCase() })}
                          className="w-20 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 font-mono text-[11px] font-extrabold text-[#087E79]"
                        />
                        <input
                          type="text"
                          value={emb.name}
                          onChange={(e) => handleUpdateEmbroidery(emb.id, { name: e.target.value })}
                          placeholder="Nama titik bordir / sablon (misal: Logo Dada Kiri 3D)"
                          className="min-w-[200px] flex-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 font-extrabold text-xs text-slate-900"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveEmbroidery(emb.id)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                        title="Hapus titik bordir/sablon ini"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-[170px_minmax(0,1fr)] gap-3">
                      {/* Left: Artwork Preview + Upload */}
                      <div className="space-y-1.5">
                        <div className="aspect-square rounded-xl border border-slate-200 bg-slate-50 overflow-hidden flex items-center justify-center relative">
                          {emb.artworkPreviewUrl ? (
                            <>
                              <img
                                src={optimizedImageUrl(emb.artworkPreviewUrl, 360)}
                                alt={emb.name || emb.code}
                                className="w-full h-full object-contain"
                              />
                              <button
                                type="button"
                                onClick={() => handleUpdateEmbroidery(emb.id, { artworkPreviewUrl: '' })}
                                className="absolute top-1.5 right-1.5 p-1 rounded-md bg-rose-600 text-white"
                                title="Hapus gambar mockup"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </>
                          ) : (
                            <div className="text-center p-2">
                              <ImageIcon className="w-6 h-6 text-slate-300 mx-auto mb-1" />
                              <span className="text-[10px] text-slate-400 block">Mockup Pola / Artwork</span>
                            </div>
                          )}
                        </div>

                        <input
                          ref={(el) => {
                            artworkFileRefs.current[emb.id] = el;
                          }}
                          type="file"
                          accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
                          className="hidden"
                          onChange={(e) => void handleUploadArtworkImage(emb.id, e.target.files?.[0])}
                        />
                        <button
                          type="button"
                          disabled={isUploading}
                          onClick={() => artworkFileRefs.current[emb.id]?.click()}
                          className="w-full inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 bg-slate-50 py-1.5 text-[10px] font-bold text-slate-700 hover:border-[#087E79] hover:text-[#087E79] disabled:opacity-50"
                        >
                          {isUploading ? <Loader2 className="w-3 h-3 animate-spin" /> : <Upload className="w-3 h-3" />}
                          <span>{isUploading ? 'Mengunggah…' : 'Upload Mockup'}</span>
                        </button>
                      </div>

                      {/* Right: Spec Fields */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-[11px]">
                        <label className="block space-y-0.5">
                          <span className="text-[10px] font-bold text-slate-500">Teknik Bordir / Sablon</span>
                          <select
                            value={emb.technique}
                            onChange={(e) => handleUpdateEmbroidery(emb.id, { technique: e.target.value as EmbroideryTechnique })}
                            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 font-semibold"
                          >
                            {EMBROIDERY_TECHNIQUES.map((tech) => (
                              <option key={tech} value={tech}>{tech}</option>
                            ))}
                          </select>
                        </label>

                        <label className="block space-y-0.5">
                          <span className="text-[10px] font-bold text-slate-500">Area Penempatan</span>
                          <input
                            type="text"
                            value={emb.placement}
                            onChange={(e) => handleUpdateEmbroidery(emb.id, { placement: e.target.value })}
                            placeholder="Dada Kiri / Punggung / Lengan"
                            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5"
                          />
                        </label>

                        <div className="grid grid-cols-2 gap-1.5">
                          <label className="block space-y-0.5">
                            <span className="text-[10px] font-bold text-slate-500">Lebar (cm)</span>
                            <input
                              type="number"
                              step="0.1"
                              min={0}
                              value={emb.widthCm}
                              onChange={(e) => handleUpdateEmbroidery(emb.id, { widthCm: Math.max(0, parseFloat(e.target.value) || 0) })}
                              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 font-mono font-bold"
                            />
                          </label>
                          <label className="block space-y-0.5">
                            <span className="text-[10px] font-bold text-slate-500">Tinggi (cm)</span>
                            <input
                              type="number"
                              step="0.1"
                              min={0}
                              value={emb.heightCm}
                              onChange={(e) => handleUpdateEmbroidery(emb.id, { heightCm: Math.max(0, parseFloat(e.target.value) || 0) })}
                              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 font-mono font-bold"
                            />
                          </label>
                        </div>

                        <label className="block space-y-0.5 sm:col-span-2">
                          <span className="text-[10px] font-bold text-slate-500">Koordinat Posisi Presisi (Anchor cm)</span>
                          <input
                            type="text"
                            value={emb.positionAnchor}
                            onChange={(e) => handleUpdateEmbroidery(emb.id, { positionAnchor: e.target.value })}
                            placeholder="Contoh: 7 cm dari titik bahu (HPS), 9 cm dari tengah depan (CF)"
                            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5"
                          />
                        </label>

                        <label className="block space-y-0.5">
                          <span className="text-[10px] font-bold text-slate-500">Estimasi Ongkos / Pcs (Rp)</span>
                          <input
                            type="number"
                            min={0}
                            step={500}
                            value={emb.estimatedCostIdr || 0}
                            onChange={(e) => handleUpdateEmbroidery(emb.id, { estimatedCostIdr: Math.max(0, Number(e.target.value) || 0) })}
                            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono font-bold text-[#087E79]"
                          />
                        </label>

                        <label className="block space-y-0.5 sm:col-span-2 lg:col-span-1">
                          <span className="text-[10px] font-bold text-slate-500">Stitch Count / Screen Mesh</span>
                          <input
                            type="text"
                            value={emb.stitchOrMesh}
                            onChange={(e) => handleUpdateEmbroidery(emb.id, { stitchOrMesh: e.target.value })}
                            placeholder="8.500 stitches, satin 0.4mm / Mesh T61"
                            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5"
                          />
                        </label>

                        <label className="block space-y-0.5 sm:col-span-2">
                          <span className="text-[10px] font-bold text-slate-500">Spesifikasi Benang / Tinta &amp; Kode Warna</span>
                          <input
                            type="text"
                            value={emb.threadOrInkSpec}
                            onChange={(e) => handleUpdateEmbroidery(emb.id, { threadOrInkSpec: e.target.value })}
                            placeholder="Benang Rayon 40wt — Putih #FFF, Gold #D4AF37 (Pantone 871C)"
                            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5"
                          />
                        </label>

                        <label className="block space-y-0.5 sm:col-span-2 lg:col-span-1">
                          <span className="text-[10px] font-bold text-slate-500">Backing / Stabilizer / Finishing</span>
                          <input
                            type="text"
                            value={emb.backingSpec || ''}
                            onChange={(e) => handleUpdateEmbroidery(emb.id, { backingSpec: e.target.value })}
                            placeholder="Tear-away 2 lapis / EVA foam 3mm / Heat press"
                            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5"
                          />
                        </label>

                        <div className="block space-y-0.5 sm:col-span-2">
                          <span className="text-[10px] font-bold text-slate-500">Link File Pola Bordir / Vektor Drive (.DST / .EMB / .PES / .AI)</span>
                          <div className="flex items-center gap-1.5">
                            <input
                              type="url"
                              value={emb.masterFileUrl || ''}
                              onChange={(e) => handleUpdateEmbroidery(emb.id, { masterFileUrl: e.target.value })}
                              placeholder="https://drive.google.com/file/d/..."
                              className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5"
                            />
                            {validMasterUrl && (
                              <a
                                href={validMasterUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-[10px] font-bold text-indigo-700 hover:bg-indigo-100 shrink-0"
                              >
                                Buka <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                          </div>
                        </div>

                        <label className="block space-y-0.5 sm:col-span-2 lg:col-span-3">
                          <span className="text-[10px] font-bold text-slate-500">Catatan QC &amp; Produksi Bordir/Sablon</span>
                          <input
                            type="text"
                            value={emb.productionNotes || ''}
                            onChange={(e) => handleUpdateEmbroidery(emb.id, { productionNotes: e.target.value })}
                            placeholder="Instruksi khusus operator mesin bordir / tukang sablon..."
                            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5"
                          />
                        </label>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Save Footer */}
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
          onClick={() => persistAll(pieces, embroiderySpecs)}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#087E79] px-4 py-2 text-[11px] font-bold text-white transition hover:bg-[#066864] shrink-0"
        >
          <Save className="h-3.5 w-3.5" />
          {saved ? 'Tersimpan ✓' : 'Simpan Pola Pakaian & Bordir'}
        </button>
      </div>
    </div>
  );
};
