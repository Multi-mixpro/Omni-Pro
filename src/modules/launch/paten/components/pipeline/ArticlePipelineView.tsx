/**
 * Product Launch OS 3.0 - Article Pipeline View
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  Grid,
  List,
  Kanban as KanbanIcon,
  Search,
  Pencil,
  Plus,
  ChevronDown,
  Copy,
} from 'lucide-react';
import { Article, ArticleStage, BusinessUnit } from '../../types';
import { isAllBusinessUnits } from '../../services/businessUnits';
import { calculateMarginPercent, formatIDR } from '../../utils/calculations';
import { stageBadgeClass, stageDotClass } from '../../utils/stageStyles';
import { ConfirmDeleteButton } from '../shared/ConfirmDeleteButton';
import { Thumb } from '../shared/Thumb';
import { usePersistentState } from '../../hooks/usePersistentState';

interface ArticlePipelineViewProps {
  articles: Article[];
  activeBusinessUnit: BusinessUnit;
  onOpenArticle: (articleId: string, initialTab?: 'brief' | 'detail' | 'workspace') => void;
  onDeleteArticle?: (articleId: string) => void;
  onEditArticle?: (articleId: string) => void;
  onDuplicateArticle?: (articleId: string) => void;
  onOpenQuickCreate?: () => void;
  canCreate?: boolean;
  /** Filter awal dari kartu Dashboard (?view=). */
  initialSavedView?: string;
}

export const ArticlePipelineView: React.FC<ArticlePipelineViewProps> = ({
  articles,
  activeBusinessUnit,
  onOpenArticle,
  onDeleteArticle,
  onEditArticle,
  onDuplicateArticle,
  onOpenQuickCreate,
  canCreate = false,
  initialSavedView,
}) => {
  const [viewMode, setViewMode] = usePersistentState<'grid' | 'list' | 'kanban'>('paten_pipeline_view', 'grid');
  const [groupBy, setGroupBy] = usePersistentState<'none' | 'category' | 'stage'>('paten_pipeline_group', 'none');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStageFilter, setSelectedStageFilter] = usePersistentState('paten_pipeline_stage', 'All');
  const [selectedHealthFilter, setSelectedHealthFilter] = usePersistentState('paten_pipeline_health', 'All');
  const initialStage = initialSavedView?.startsWith('stage:') ? initialSavedView.slice(6) : null;
  const [savedView, setSavedView] = useState<string>(initialSavedView && !initialStage ? initialSavedView : 'all');
  const [closedGroups, setClosedGroups] = useState<string[]>([]);

  // Datang dari Dashboard: filter lama dibersihkan supaya angkanya sama.
  const arrivalApplied = useRef(false);
  useEffect(() => {
    if (!initialSavedView || arrivalApplied.current) return;
    arrivalApplied.current = true;
    setSelectedStageFilter(initialStage || 'All');
    setSelectedHealthFilter('All');
  }, [initialSavedView, initialStage, setSelectedStageFilter, setSelectedHealthFilter]);

  const STAGES: ArticleStage[] = [
    'Prospect',
    'Specification',
    'Source & Pattern',
    'Sampling',
    'Costing',
    'Production Plan',
    'Production',
    'Launch',
  ];

  // Filter logic. Saat unit aktif = "Semua Unit Bisnis" jangan menyaring per
  // unit — sebelumnya baris ini menyembunyikan seluruh artikel secara default.
  const filteredArticles = articles.filter((a) => {
    if (!isAllBusinessUnits(activeBusinessUnit) && a.businessUnit !== activeBusinessUnit) return false;
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      const matchName = a.name.toLowerCase().includes(q);
      const matchCode = a.code.toLowerCase().includes(q);
      const matchCategory = a.category.toLowerCase().includes(q);
      if (!matchName && !matchCode && !matchCategory) return false;
    }
    if (selectedStageFilter !== 'All' && a.stage !== selectedStageFilter) return false;
    if (selectedHealthFilter !== 'All' && a.scheduleHealth !== selectedHealthFilter) return false;

    if (savedView === 'active') {
      return a.status === 'Active' || a.status === 'In Production';
    }
    if (savedView === 'at_risk') {
      return a.scheduleHealth === 'At Risk' || a.scheduleHealth === 'Overdue' || a.blockerCount > 0;
    }
    if (savedView === 'ready_prod') {
      return a.productionReadiness === 'Approved' || a.productionReadiness === 'Ready';
    }
    if (savedView === 'incomplete') {
      return a.dataCompletenessPercent < 70;
    }

    return true;
  });

  const groups = (() => {
    if (groupBy === 'none') return [{ name: '', items: filteredArticles }];
    const map = new Map<string, Article[]>();
    filteredArticles.forEach((a) => {
      const name = (groupBy === 'stage' ? a.stage : a.category) || 'Tanpa kategori';
      map.set(name, [...(map.get(name) || []), a]);
    });
    const order = (name: string) => (groupBy === 'stage' ? STAGES.indexOf(name as ArticleStage) : 0);
    return Array.from(map, ([name, items]) => ({ name, items }))
      .sort((a, b) => order(a.name) - order(b.name) || a.name.localeCompare(b.name));
  })();

  const hasFilter = Boolean(searchQuery) || savedView !== 'all'
    || selectedStageFilter !== 'All' || selectedHealthFilter !== 'All';
  const resetFilters = () => {
    setSearchQuery('');
    setSavedView('all');
    setSelectedStageFilter('All');
    setSelectedHealthFilter('All');
  };

  const toggleGroup = (name: string) =>
    setClosedGroups((list) => (list.includes(name) ? list.filter((g) => g !== name) : [...list, name]));

  return (
    <div className="space-y-4 pb-12">
      {/* Top Controls Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs">
        <div>
          <h1 className="text-lg font-extrabold text-slate-900">
            Article Pipeline ({filteredArticles.length})
          </h1>
          <p className="text-xs text-slate-500">
            Pusat pemantauan seluruh prospek dan produksi artikel fashion
          </p>
        </div>

        {/* View Switcher & Action — di mobile switcher jadi ikon-saja & tombol
            memenuhi lebar agar tidak berdesakan. */}
        <div className="flex items-center gap-2 w-full md:w-auto">
          <div className="flex items-center p-1 bg-slate-100 rounded-xl text-xs font-bold border border-slate-200 shrink-0">
            {([
              { mode: 'grid' as const, icon: Grid, label: 'Grid' },
              { mode: 'list' as const, icon: List, label: 'List' },
              { mode: 'kanban' as const, icon: KanbanIcon, label: 'Kanban' },
            ]).map(({ mode, icon: Icon, label }) => (
              <button
                key={mode}
                onClick={() => setViewMode(mode)}
                title={label}
                aria-label={label}
                className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg transition-all ${
                  viewMode === mode
                    ? 'bg-white text-[#087E79] shadow-2xs font-extrabold'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{label}</span>
              </button>
            ))}
          </div>

          {canCreate && onOpenQuickCreate && (
            <button
              onClick={onOpenQuickCreate}
              className="paten-primary-action flex flex-1 md:flex-none items-center justify-center gap-1.5 px-4 py-2 text-white text-xs font-bold transition-all shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Tambah Artikel</span>
            </button>
          )}
        </div>
      </div>

      {/* Saved Views & Search Bar */}
      <div className="space-y-2.5">
        <div className="flex items-center gap-2 overflow-x-auto pb-1 text-xs">
          <span className="text-slate-500 font-bold shrink-0 text-[11px]">Tampilan:</span>
          <button
            onClick={() => setSavedView('all')}
            className={`px-3 py-1 rounded-full font-bold transition-colors shrink-0 ${
              savedView === 'all'
                ? 'bg-[#087E79] text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            Semua Artikel
          </button>
          <button
            onClick={() => setSavedView('active')}
            className={`px-3 py-1 rounded-full font-bold transition-colors shrink-0 ${
              savedView === 'active'
                ? 'bg-sky-600 text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            Aktif
          </button>
          <button
            onClick={() => setSavedView('at_risk')}
            className={`px-3 py-1 rounded-full font-bold transition-colors shrink-0 ${
              savedView === 'at_risk'
                ? 'bg-amber-600 text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            At Risk / Blocker
          </button>
          <button
            onClick={() => setSavedView('ready_prod')}
            className={`px-3 py-1 rounded-full font-bold transition-colors shrink-0 ${
              savedView === 'ready_prod'
                ? 'bg-emerald-600 text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            Siap Produksi
          </button>
          <button
            onClick={() => setSavedView('incomplete')}
            className={`px-3 py-1 rounded-full font-bold transition-colors shrink-0 ${
              savedView === 'incomplete'
                ? 'bg-rose-600 text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            Data Belum Lengkap (&lt;70%)
          </button>
          {hasFilter && (
            <button type="button" onClick={resetFilters} className="px-2 py-1 font-bold text-[#087E79] underline shrink-0">
              Reset filter
            </button>
          )}
        </div>

        {/* Search & Filter Bar */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Cari artikel berdasarkan nama, kode GG, atau kategori..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 focus:border-[#087E79] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 sm:flex sm:items-center gap-2">
            <select
              value={selectedStageFilter}
              onChange={(e) => setSelectedStageFilter(e.target.value)}
              className="min-w-0 px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:border-[#087E79]"
            >
              <option value="All">Semua Tahap Stage</option>
              {STAGES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>

            <select
              value={selectedHealthFilter}
              onChange={(e) => setSelectedHealthFilter(e.target.value)}
              className="min-w-0 px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:border-[#087E79]"
            >
              <option value="All">Semua Schedule Health</option>
              <option value="On Track">On Track</option>
              <option value="At Risk">At Risk</option>
              <option value="Overdue">Overdue</option>
            </select>

            {viewMode !== 'kanban' && (
              <select
                aria-label="Kelompokkan artikel"
                value={groupBy}
                onChange={(e) => setGroupBy(e.target.value as 'none' | 'category' | 'stage')}
                className="col-span-2 sm:col-span-1 min-w-0 px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:border-[#087E79]"
              >
                <option value="none">Tanpa grup</option>
                <option value="category">Per kategori</option>
                <option value="stage">Per stage</option>
              </select>
            )}
          </div>
        </div>
      </div>

      {filteredArticles.length === 0 && (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white/70 px-4 py-12 text-center">
          <p className="text-sm font-bold text-slate-800">
            {hasFilter ? 'Tidak ada artikel yang cocok dengan filter' : 'Belum ada artikel'}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {hasFilter ? 'Longgarkan pencarian atau filter.' : 'Mulai dari tombol Tambah Artikel.'}
          </p>
          {hasFilter && (
            <button type="button" onClick={resetFilters} className="mt-3 rounded-lg bg-[#087E79] hover:bg-[#066864] px-3.5 py-2 text-xs font-bold text-white">
              Hapus semua filter
            </button>
          )}
        </div>
      )}

      {/* Grid Mode */}
      {viewMode === 'grid' && filteredArticles.length > 0 && groups.map((group) => (
        <section key={group.name || 'all'} className="space-y-2">
          {group.name && (
            <button
              type="button"
              aria-expanded={!closedGroups.includes(group.name)}
              onClick={() => toggleGroup(group.name)}
              className="flex w-full items-center gap-2 py-1 text-left"
            >
              <ChevronDown className={`h-4 w-4 text-slate-400 transition-transform ${closedGroups.includes(group.name) ? '-rotate-90' : ''}`} />
              <span className="text-sm font-extrabold text-slate-900">{group.name}</span>
              <span className="rounded-full bg-slate-200 px-2 text-[11px] font-bold text-slate-600">{group.items.length}</span>
              <span className="h-px flex-1 bg-slate-200" />
            </button>
          )}
          {!closedGroups.includes(group.name) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-3">
          {group.items.map((art) => (
            <div
              key={art.id}
              className="paten-card rounded-xl border border-slate-200 bg-white overflow-hidden flex flex-col justify-between"
            >
              <div className="p-3.5 space-y-2.5">
                {/* Header Row & Image */}
                <div className="flex items-start gap-3">
                  <div className="relative w-20 h-20 shrink-0 rounded-lg overflow-hidden bg-slate-100 border border-slate-200">
                    <Thumb src={art.mainImage} alt={art.name} width={240} className="w-full h-full" />
                    {art.blockerCount > 0 && (
                      <div className="absolute top-0.5 right-0.5 bg-rose-600 text-white text-[8px] font-bold px-1 rounded flex items-center">
                        !
                      </div>
                    )}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-mono font-bold text-[#087E79] truncate">
                        {art.code}
                      </span>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${stageBadgeClass(art.stage)}`}>
                        {art.stage}
                      </span>
                    </div>
                    <h3 className="font-extrabold text-xs text-slate-900 line-clamp-1 mt-0.5">
                      {art.name}
                    </h3>
                    <p className="text-[10px] text-slate-400 truncate">
                      {art.category} · {art.seasonCollection}
                    </p>

                    {/* Swatches Row (supports 2-tone diagonal split) */}
                    <div className="flex items-center gap-1 mt-1.5">
                      {(art.colorways || []).map((c) => (
                        <span
                          key={c.id}
                          className="w-3.5 h-3.5 rounded-full border border-slate-300 shadow-2xs"
                          style={
                            c.secondaryHex
                              ? { background: `linear-gradient(135deg, ${c.hex} 50%, ${c.secondaryHex} 50%)` }
                              : { backgroundColor: c.hex }
                          }
                          title={c.comboPartsNote ? `${c.name} — ${c.comboPartsNote}` : c.name}
                        />
                      ))}
                    </div>
                  </div>
                </div>

                {/* Metrics Progress Bars */}
                <div className="space-y-1 text-[10px] pt-1 border-t border-slate-100">
                  <div className="flex justify-between text-slate-500 font-medium">
                    <span>Workflow Progress</span>
                    <span className="font-extrabold text-slate-900">
                      {art.workflowProgressPercent}%
                    </span>
                  </div>
                  <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
                    <div
                      className="bg-[#087E79] h-full rounded-full"
                      style={{ width: `${art.workflowProgressPercent}%` }}
                    />
                  </div>

                  <div className="flex justify-between text-slate-500 font-medium pt-0.5">
                    <span>Data Completeness</span>
                    <span className="font-extrabold text-slate-900">
                      {art.dataCompletenessPercent}%
                    </span>
                  </div>
                  <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
                    <div
                      className="bg-indigo-600 h-full rounded-full"
                      style={{ width: `${art.dataCompletenessPercent}%` }}
                    />
                  </div>
                </div>

                {/* Details Footer Info: HPP + MSRP + Margin */}
                <div className="pt-1.5 border-t border-slate-100 space-y-1 text-[10px]">
                  <div className="flex items-center justify-between text-slate-500 font-medium">
                    <span>Rilis: {art.targetReleaseDate || '—'}</span>
                    <span className="font-mono font-bold text-slate-700">
                      HPP {formatIDR(art.calculatedHPP)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400 font-semibold">Harga Jual (MSRP)</span>
                    <div className="flex items-center gap-1.5">
                      <span className={`font-mono font-extrabold ${art.targetPriceMSRP > 0 ? 'text-[#087E79]' : 'text-amber-600'}`}>
                        {art.targetPriceMSRP > 0 ? formatIDR(art.targetPriceMSRP) : 'Belum diset'}
                      </span>
                      {art.targetPriceMSRP > 0 && art.calculatedHPP > 0 && (
                        <span className="rounded bg-emerald-50 px-1 py-0.5 font-mono text-[9px] font-bold text-emerald-700 border border-emerald-200">
                          {calculateMarginPercent(art.targetPriceMSRP, art.calculatedHPP)}%
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Action Buttons: Brief, Detail, Workspace, Hapus */}
              <div className="px-2.5 py-1.5 bg-slate-50 border-t border-slate-200 flex items-center gap-1 text-center text-[11px] font-bold">
                <button
                  onClick={() => onOpenArticle(art.id, 'brief')}
                  className="flex-1 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 hover:text-[#087E79] hover:border-[#087E79] transition-colors"
                >
                  Brief
                </button>
                <button
                  onClick={() => onOpenArticle(art.id, 'detail')}
                  className="flex-1 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 hover:text-[#087E79] hover:border-[#087E79] transition-colors"
                >
                  Detail
                </button>
                <button
                  onClick={() => onOpenArticle(art.id, 'workspace')}
                  className="flex-1 py-1 rounded-lg bg-[#087E79] text-white hover:bg-[#066864] transition-colors font-bold shadow-2xs"
                >
                  Workspace
                </button>
                {onDuplicateArticle && (
                  <button
                    type="button"
                    onClick={() => onDuplicateArticle(art.id)}
                    title="Duplikat artikel (Drop 2 / varian baru)"
                    aria-label={`Duplikat artikel ${art.code}`}
                    className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-500 hover:text-indigo-600 hover:border-indigo-300 transition-colors shrink-0"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                )}
                {onEditArticle && (
                  <button
                    onClick={() => onEditArticle(art.id)}
                    title="Edit data dasar artikel"
                    aria-label={`Edit artikel ${art.code}`}
                    className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-500 hover:text-amber-600 hover:border-amber-300 transition-colors shrink-0"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                )}
                {onDeleteArticle && (
                  <ConfirmDeleteButton
                    onConfirm={() => onDeleteArticle(art.id)}
                    label={`Hapus artikel ${art.code}`}
                    className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-400 hover:text-rose-600 hover:border-rose-300 transition-colors shrink-0"
                  />
                )}
              </div>
            </div>
          ))}
        </div>
          )}
        </section>
      ))}

      {/* List Mode */}
      {viewMode === 'list' && filteredArticles.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-2xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-100 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider text-[10px]">
                  <th className="py-3 px-4">Artikel & Kode</th>
                  <th className="py-3 px-3">Stage / Status</th>
                  <th className="py-3 px-3">Progress</th>
                  <th className="py-3 px-3">Completeness</th>
                  <th className="py-3 px-3">Target Rilis</th>
                  <th className="py-3 px-3">HPP Est.</th>
                  <th className="py-3 px-4 text-center">Aksi Langsung</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {groups.flatMap((group) => [
                  ...(group.name ? [(
                    <tr key={`group-${group.name}`} className="bg-slate-50">
                      <td colSpan={7} className="px-4 py-2">
                        <button type="button" onClick={() => toggleGroup(group.name)} aria-expanded={!closedGroups.includes(group.name)} className="flex items-center gap-2 text-xs font-extrabold text-slate-900">
                          <ChevronDown className={`h-3.5 w-3.5 text-slate-400 ${closedGroups.includes(group.name) ? '-rotate-90' : ''}`} />
                          {group.name} <span className="font-bold text-slate-500">({group.items.length})</span>
                        </button>
                      </td>
                    </tr>
                  )] : []),
                  ...(closedGroups.includes(group.name) ? [] : group.items).map((art) => (
                  <tr key={art.id} className="hover:bg-slate-50 transition-colors">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <Thumb src={art.mainImage} alt={art.name} width={60} className="w-11 h-11 rounded-lg border border-slate-200 shrink-0" />
                        <div>
                          <span className="font-mono font-bold text-[#087E79]">
                            {art.code}
                          </span>
                          <h4 className="font-bold text-slate-900">{art.name}</h4>
                          <span className="text-[10px] text-slate-400">{art.category}</span>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${stageBadgeClass(art.stage)}`}>
                        {art.stage}
                      </span>
                    </td>
                    <td className="py-3 px-3 font-bold text-slate-900">
                      {art.workflowProgressPercent}%
                    </td>
                    <td className="py-3 px-3 font-bold text-slate-900">
                      {art.dataCompletenessPercent}%
                    </td>
                    <td className="py-3 px-3 text-slate-500 font-medium">{art.targetReleaseDate}</td>
                    <td className="py-3 px-3 font-bold text-slate-900">
                      {formatIDR(art.calculatedHPP)}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-center gap-1 font-bold text-[11px]">
                        <button
                          onClick={() => onOpenArticle(art.id, 'brief')}
                          className="px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 text-slate-700 hover:text-[#087E79]"
                        >
                          Brief
                        </button>
                        <button
                          onClick={() => onOpenArticle(art.id, 'detail')}
                          className="px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 text-slate-700 hover:text-[#087E79]"
                        >
                          Detail
                        </button>
                        <button
                          onClick={() => onOpenArticle(art.id, 'workspace')}
                          className="px-2.5 py-1 rounded-lg bg-[#087E79] text-white hover:bg-[#066864]"
                        >
                          Workspace
                        </button>
                        {onDuplicateArticle && (
                  <button
                    type="button"
                    onClick={() => onDuplicateArticle(art.id)}
                    title="Duplikat artikel (Drop 2 / varian baru)"
                    aria-label={`Duplikat artikel ${art.code}`}
                    className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-500 hover:text-indigo-600 hover:border-indigo-300 transition-colors shrink-0"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                )}
                {onEditArticle && (
                          <button
                            onClick={() => onEditArticle(art.id)}
                            title="Edit data dasar artikel"
                            aria-label={`Edit artikel ${art.code}`}
                            className="p-1.5 rounded-lg bg-slate-100 border border-slate-200 text-slate-500 hover:text-amber-600 hover:border-amber-300 transition-colors"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {onDeleteArticle && (
                          <ConfirmDeleteButton
                            onConfirm={() => onDeleteArticle(art.id)}
                            label={`Hapus artikel ${art.code}`}
                            className="p-1.5 rounded-lg bg-slate-100 border border-slate-200 text-slate-400 hover:text-rose-600 hover:border-rose-300 transition-colors"
                          />
                        )}
                      </div>
                    </td>
                  </tr>
                  )),
                ])}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Kanban Mode */}
      {viewMode === 'kanban' && filteredArticles.length > 0 && (
        <div className="flex gap-4 overflow-x-auto pb-6">
          {STAGES.map((stage) => {
            const stageArticles = filteredArticles.filter((a) => a.stage === stage);

            return (
              <div
                key={stage}
                className="w-72 shrink-0 bg-slate-100 rounded-2xl p-3 border border-slate-200 flex flex-col max-h-[75vh]"
              >
                <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-200">
                  <div className="flex items-center gap-1.5">
                    <span className={`w-2 h-2 rounded-full ${stageDotClass(stage)}`} />
                    <h3 className="font-extrabold text-xs text-slate-900">{stage}</h3>
                  </div>
                  <span className={`w-5 h-5 rounded-full text-[10px] font-extrabold flex items-center justify-center shadow-2xs ${stageBadgeClass(stage)}`}>
                    {stageArticles.length}
                  </span>
                </div>

                <div className="space-y-2.5 overflow-y-auto flex-1 pr-1">
                  {stageArticles.map((art) => (
                    <div
                      key={art.id}
                      className="p-3 bg-white rounded-xl border border-slate-200 shadow-2xs space-y-2 hover:border-[#087E79] transition-all"
                    >
                      <div className="flex items-center gap-2">
                        <Thumb src={art.mainImage} alt={art.name} width={60} className="w-10 h-10 shrink-0 rounded-lg border border-slate-200" />
                        <div className="min-w-0 flex-1">
                          <span className="text-[10px] font-mono font-bold text-[#087E79]">{art.code}</span>
                          <h4 className="font-bold text-xs text-slate-900 truncate">
                            {art.name}
                          </h4>
                        </div>
                      </div>

                      <div className="flex items-center justify-between text-[10px] text-slate-500 font-medium">
                        <span>Prog: {art.workflowProgressPercent}%</span>
                        <span className="font-bold text-slate-900">{formatIDR(art.calculatedHPP)}</span>
                      </div>

                      <div className="pt-2 border-t border-slate-100 flex items-center gap-1 text-[10px] font-bold text-center">
                        <button
                          onClick={() => onOpenArticle(art.id, 'brief')}
                          className="flex-1 py-1 rounded-lg bg-slate-100 text-slate-700 hover:text-[#087E79]"
                        >
                          Brief
                        </button>
                        <button
                          onClick={() => onOpenArticle(art.id, 'detail')}
                          className="flex-1 py-1 rounded-lg bg-slate-100 text-slate-700 hover:text-[#087E79]"
                        >
                          Detail
                        </button>
                        <button
                          onClick={() => onOpenArticle(art.id, 'workspace')}
                          className="flex-1 py-1 rounded-lg bg-[#087E79] text-white font-extrabold"
                        >
                          Work
                        </button>
                        {onDuplicateArticle && (
                  <button
                    type="button"
                    onClick={() => onDuplicateArticle(art.id)}
                    title="Duplikat artikel (Drop 2 / varian baru)"
                    aria-label={`Duplikat artikel ${art.code}`}
                    className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-500 hover:text-indigo-600 hover:border-indigo-300 transition-colors shrink-0"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                )}
                {onEditArticle && (
                          <button
                            type="button"
                            onClick={() => onEditArticle(art.id)}
                            title="Edit artikel"
                            className="p-1.5 rounded-lg bg-slate-100 text-slate-600 hover:bg-amber-500 hover:text-white"
                          >
                            <Pencil className="w-3 h-3" />
                          </button>
                        )}
                        {onDeleteArticle && (
                          <ConfirmDeleteButton
                            label={`Hapus artikel ${art.name}`}
                            onConfirm={() => onDeleteArticle(art.id)}
                          />
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
