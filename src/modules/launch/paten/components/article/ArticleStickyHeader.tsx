/**
 * Product Launch OS 3.0 - Sticky Article Header & Mode Tabs
 */

import React from 'react';
import {
  ArrowLeft,
  FileText,
  Eye,
  Layers,
  AlertTriangle,
  Sparkles,
  MessageSquare,
} from 'lucide-react';
import { Article } from '../../types';
import { Thumb } from '../shared/Thumb';

interface ArticleStickyHeaderProps {
  article: Article;
  activeTab: 'brief' | 'detail' | 'workspace' | 'discussion';
  onSelectTab: (tab: 'brief' | 'detail' | 'workspace' | 'discussion') => void;
  onBack: () => void;
  onRequestApproval: () => void;
  discussionCount?: number;
}

export const ArticleStickyHeader: React.FC<ArticleStickyHeaderProps> = ({
  article,
  activeTab,
  onSelectTab,
  onBack,
  onRequestApproval,
  discussionCount = 0,
}) => {
  return (
    <div className="paten-sticky-header sticky z-20 bg-white border-b border-slate-200 shadow-2xs">
      <div className="px-3.5 py-2 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
        {/* Left: Back button + Title & Status Badges */}
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <button
            onClick={onBack}
            className="p-1.5 rounded-lg bg-slate-100 text-slate-600 hover:bg-slate-200 transition-colors border border-slate-200"
            title="Kembali ke Pipeline"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
          </button>

          <Thumb src={article.mainImage} alt={article.name} width={40} className="w-9 h-9 shrink-0 rounded-lg border border-slate-200" />

          <div className="min-w-0">
            <div className="flex items-center gap-1.5 whitespace-nowrap">
              <span className="font-mono font-bold text-[11px] text-[#087E79]">
                {article.code}
              </span>
              <span className="px-1.5 py-0.5 rounded text-[9px] font-mono font-bold bg-teal-100 text-[#087E79] border border-[#087E79]/20">
                {article.stage}
              </span>
              {article.scheduleHealth === 'At Risk' && (
                <span className="px-1.5 py-0.5 rounded text-[9px] font-mono font-bold bg-amber-50 text-amber-700 flex items-center gap-1 border border-amber-200">
                  <AlertTriangle className="w-2.5 h-2.5" />
                  <span>At Risk</span>
                </span>
              )}
            </div>

            <h1 className="truncate font-extrabold text-xs text-slate-900 leading-tight">
              {article.name}
            </h1>
          </div>
        </div>

        {/* Tab tampilan artikel; bisa digeser bila layar sempit */}
        <div className="flex max-w-full items-center overflow-x-auto whitespace-nowrap bg-slate-100 p-1 rounded-xl text-xs font-bold border border-slate-200 self-center lg:self-auto">
          <button
            onClick={() => onSelectTab('brief')}
            className={`flex items-center gap-1.5 px-3 py-1 rounded-lg transition-all ${
              activeTab === 'brief'
                ? 'bg-white text-[#087E79] shadow-2xs font-extrabold border border-slate-200'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Brief</span>
          </button>

          <button
            onClick={() => onSelectTab('detail')}
            className={`flex items-center gap-1.5 px-3 py-1 rounded-lg transition-all ${
              activeTab === 'detail'
                ? 'bg-white text-[#087E79] shadow-2xs font-extrabold border border-slate-200'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Detail Hasil</span>
          </button>

          <button
            onClick={() => onSelectTab('workspace')}
            className={`flex items-center gap-1.5 px-3 py-1 rounded-lg transition-all ${
              activeTab === 'workspace'
                ? 'bg-[#087E79] text-white shadow-2xs font-extrabold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Workspace</span>
          </button>
          <button
            onClick={() => onSelectTab('discussion')}
            aria-current={activeTab === 'discussion' ? 'page' : undefined}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1 ${
              activeTab === 'discussion' ? 'bg-[#087E79] text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>Diskusi</span>
            {discussionCount > 0 && (
              <span
                className={`inline-flex min-w-[16px] h-4 items-center justify-center rounded-full px-1 text-[9px] font-mono font-bold ${
                  activeTab === 'discussion' ? 'bg-white text-[#087E79]' : 'bg-indigo-600 text-white'
                }`}
              >
                {discussionCount}
              </span>
            )}
          </button>
        </div>

        {/* Right: Actions */}
        <div className="hidden xl:flex shrink-0 items-center gap-2 whitespace-nowrap">
          <button
            onClick={onRequestApproval}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-teal-100 border border-[#087E79]/20 text-[#087E79] text-xs font-bold hover:bg-[#087E79] hover:text-white transition-all"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Minta Approval</span>
          </button>
        </div>
      </div>
    </div>
  );
};
