/**
 * Product Launch OS 4.5 - Minimalist 6-Tab Focused Article Studio
 * Tenang, bersih, mobile-friendly (440px+), tanpa tumpukan 10 akordeon warna-warni.
 */

import React, { useState } from 'react';
import {
  DollarSign,
  FlaskConical,
  Layers,
  Palette,
  Pencil,
  Rocket,
  Sparkles,
  Target,
} from 'lucide-react';
import { usePersistentState } from '../../hooks/usePersistentState';
import {
  Article,
  ArticleStage,
  MaterialMaster,
  ProgressUpdate,
  ServiceMaster,
  Supplier,
} from '../../types';

import { BriefPanel } from './panels/BriefPanel';
import { ColorsPanel } from './panels/ColorsPanel';
import { HPPPanel } from './panels/HPPPanel';
import { MaterialsPanel } from './panels/MaterialsPanel';
import { PatternPanel } from './panels/PatternPanel';
import { RecommendationQueuePanel } from './panels/RecommendationQueuePanel';
import { SamplingPanel } from './panels/SamplingPanel';
import { SizeChartPanel } from './panels/SizeChartPanel';
import { StockMatrixPanel } from './panels/StockMatrixPanel';
import { SuppliersPanel } from './panels/SuppliersPanel';

interface ArticleWorkspaceViewProps {
  article: Article;
  masterMaterials: MaterialMaster[];
  masterSuppliers: Supplier[];
  masterServices: ServiceMaster[];
  updates: ProgressUpdate[];
  onUpdateArticle: (updated: Article) => void;
  onAddUpdate: (update: ProgressUpdate) => void;
  onNavigateToDetail: () => void;
  onNavigateToImplementation?: () => void;
  saveStatus?: React.ReactNode;
  onEditArticle?: (articleId: string) => void;
}

type StudioTab = 'ai_queue' | 'brief' | 'colors_size' | 'material_pattern' | 'sampling' | 'costing';

export const ArticleWorkspaceView: React.FC<ArticleWorkspaceViewProps> = ({
  article,
  masterMaterials,
  masterSuppliers,
  masterServices,
  updates: _updates,
  onUpdateArticle,
  onAddUpdate: _onAddUpdate,
  onNavigateToDetail: _onNavigateToDetail,
  onNavigateToImplementation,
  saveStatus,
  onEditArticle,
}) => {
  const [activeTab, setActiveTab] = usePersistentState<StudioTab>('paten_studio_tab_v45', 'brief');
  const [colorSizeSub, setColorSizeSub] = useState<'colors' | 'size'>('colors');
  const [matPatternSub, setMatPatternSub] = useState<'materials' | 'pattern' | 'suppliers'>('materials');
  const [costSub, setCostSub] = useState<'hpp' | 'stock'>('hpp');

  const pendingAiCount = (article.aiRecommendations ?? []).filter((r) => r.status === 'pending').length;

  const handleStageChange = (newStage: ArticleStage) => {
    onUpdateArticle({
      ...article,
      stage: newStage,
      lastUpdated: new Date().toISOString(),
    });
  };

  const tabs: Array<{
    id: StudioTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number | string;
  }> = [
    { id: 'brief', label: 'Brief & 6 Sisi', icon: Target },
    {
      id: 'ai_queue',
      label: 'Antrian AI',
      icon: Sparkles,
      badge: pendingAiCount > 0 ? pendingAiCount : undefined,
    },
    {
      id: 'colors_size',
      label: 'Warna & Size',
      icon: Palette,
      badge: article.colorways?.length ? `${article.colorways.length}` : undefined,
    },
    {
      id: 'material_pattern',
      label: 'Material & Pola',
      icon: Layers,
      badge: article.materials?.length ? `${article.materials.length}` : undefined,
    },
    { id: 'sampling', label: 'Sampling', icon: FlaskConical },
    { id: 'costing', label: 'Harga & Stok', icon: DollarSign },
  ];

  const subPillClass = (active: boolean) =>
    `rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
      active
        ? 'bg-slate-900 text-white dark:bg-teal-600'
        : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
    }`;

  return (
    <div className="mx-auto max-w-[1320px] space-y-3 p-2 sm:p-3 text-xs text-slate-900">
      {/* Compact Minimalist Control Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white px-3 py-2.5 dark:border-slate-800 dark:bg-[#111827]">
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Tahap artikel"
            value={article.stage}
            onChange={(e) => handleStageChange(e.target.value as ArticleStage)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-bold text-slate-800 focus:border-[#087E79] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          >
            <option value="Prospect">1. Prospect</option>
            <option value="Specification">2. Specification</option>
            <option value="Source & Pattern">3. Source &amp; Pattern</option>
            <option value="Sampling">4. Sampling</option>
            <option value="Costing">5. Costing</option>
            <option value="Production Plan">6. Production Plan</option>
            <option value="Production">7. Production</option>
            <option value="Launch">8. Launch</option>
          </select>

          <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1.5 font-mono text-[11px] font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
            <span>Progres {article.workflowProgressPercent}%</span>
            <span className="text-slate-400">·</span>
            <span>Data {article.dataCompletenessPercent}%</span>
          </span>

          {saveStatus}
        </div>

        <div className="flex items-center gap-1.5">
          {onEditArticle && (
            <button
              type="button"
              onClick={() => onEditArticle(article.id)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <Pencil className="h-3.5 w-3.5" />
              <span>Edit Info</span>
            </button>
          )}
          {onNavigateToImplementation && (
            <button
              type="button"
              onClick={onNavigateToImplementation}
              className="hidden sm:inline-flex items-center gap-1 rounded-lg bg-[#087E79] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#066864]"
            >
              <Rocket className="h-3.5 w-3.5" />
              <span>Produksi &amp; PO</span>
            </button>
          )}
        </div>
      </div>

      {/* Minimalist Single-Line 6-Tab Studio Bar */}
      <nav
        aria-label="Navigasi Studio Artikel"
        className="scrollbar-none flex flex-nowrap items-center gap-1 overflow-x-auto rounded-2xl border border-slate-200 bg-white p-1.5 dark:border-slate-800 dark:bg-[#111827]"
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition-colors ${
                active
                  ? 'bg-[#087E79] text-white shadow-2xs'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span className="whitespace-nowrap">{tab.label}</span>
              {tab.badge !== undefined && (
                <span
                  className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] font-extrabold leading-none ${
                    active
                      ? 'bg-white/25 text-white'
                      : tab.id === 'ai_queue'
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Active Focused Workspace Surface (1 Clean Card at a Time) */}
      <section className="rounded-2xl border border-slate-200 bg-white p-3 sm:p-4 dark:border-slate-800 dark:bg-[#111827]">
        {activeTab === 'brief' && (
          <BriefPanel article={article} onUpdateArticle={onUpdateArticle} />
        )}

        {activeTab === 'ai_queue' && (
          <RecommendationQueuePanel article={article} onUpdateArticle={onUpdateArticle} />
        )}

        {activeTab === 'colors_size' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-1 border-b border-slate-100 pb-2.5 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setColorSizeSub('colors')}
                className={subPillClass(colorSizeSub === 'colors')}
              >
                Varian Warna ({article.colorways?.length || 0})
              </button>
              <button
                type="button"
                onClick={() => setColorSizeSub('size')}
                className={subPillClass(colorSizeSub === 'size')}
              >
                Size Chart Indo / ASEAN ({article.sizeSet?.length || 0})
              </button>
            </div>

            {colorSizeSub === 'colors' ? (
              <ColorsPanel
                article={article}
                onUpdateArticle={onUpdateArticle}
                masterMaterials={masterMaterials}
              />
            ) : (
              <SizeChartPanel article={article} onUpdateArticle={onUpdateArticle} />
            )}
          </div>
        )}

        {activeTab === 'material_pattern' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-1 border-b border-slate-100 pb-2.5 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setMatPatternSub('materials')}
                className={subPillClass(matPatternSub === 'materials')}
              >
                Material Knowledge ({article.materials?.length || 0})
              </button>
              <button
                type="button"
                onClick={() => setMatPatternSub('pattern')}
                className={subPillClass(matPatternSub === 'pattern')}
              >
                Pola &amp; Bordir / Patch / Sablon
              </button>
              <button
                type="button"
                onClick={() => setMatPatternSub('suppliers')}
                className={subPillClass(matPatternSub === 'suppliers')}
              >
                Kalkulator Kain &amp; Supplier
              </button>
            </div>

            {matPatternSub === 'materials' && (
              <MaterialsPanel
                article={article}
                masterMaterials={masterMaterials}
                masterSuppliers={masterSuppliers}
                onUpdateArticle={onUpdateArticle}
              />
            )}
            {matPatternSub === 'pattern' && (
              <PatternPanel article={article} onUpdateArticle={onUpdateArticle} />
            )}
            {matPatternSub === 'suppliers' && (
              <SuppliersPanel
                article={article}
                masterSuppliers={masterSuppliers}
                masterMaterials={masterMaterials}
                onUpdateArticle={onUpdateArticle}
              />
            )}
          </div>
        )}

        {activeTab === 'sampling' && (
          <SamplingPanel article={article} onUpdateArticle={onUpdateArticle} />
        )}

        {activeTab === 'costing' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-1 border-b border-slate-100 pb-2.5 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setCostSub('hpp')}
                className={subPillClass(costSub === 'hpp')}
              >
                HPP &amp; Harga Jual (Opsional)
              </button>
              <button
                type="button"
                onClick={() => setCostSub('stock')}
                className={subPillClass(costSub === 'stock')}
              >
                Matriks Alokasi Stok
              </button>
            </div>

            {costSub === 'hpp' ? (
              <HPPPanel
                article={article}
                masterServices={masterServices}
                onUpdateArticle={onUpdateArticle}
              />
            ) : (
              <StockMatrixPanel article={article} onUpdateArticle={onUpdateArticle} />
            )}
          </div>
        )}
      </section>
    </div>
  );
};
