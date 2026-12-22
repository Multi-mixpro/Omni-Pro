/**
 * Product Launch OS 3.0 - Global Search Modal (Cmd+K)
 * Bisa dipakai penuh dengan keyboard: ↑ ↓ memilih, Enter membuka, Esc menutup.
 */

import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Building2, CheckSquare, Package, Search, X } from 'lucide-react';
import { Article, MaterialMaster, Supplier, TaskItem } from '../../types';
import { Thumb } from '../shared/Thumb';

interface GlobalSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  articles: Article[];
  materials: MaterialMaster[];
  suppliers: Supplier[];
  tasks: TaskItem[];
  onSelectArticle: (articleId: string) => void;
  onSelectTab: (tab: string) => void;
}

interface SearchResult {
  key: string;
  group: 'Artikel' | 'Tugas' | 'Material' | 'Supplier';
  title: string;
  meta: string;
  icon: React.ReactNode;
  open: () => void;
}

const MAX_PER_GROUP = 8;

export const GlobalSearchModal: React.FC<GlobalSearchModalProps> = ({
  isOpen,
  onClose,
  articles = [],
  materials = [],
  suppliers = [],
  tasks = [],
  onSelectArticle,
  onSelectTab,
}) => {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isOpen) return;
    setQuery('');
    setActiveIndex(0);
  }, [isOpen]);

  useEffect(() => {
    listRef.current
      ?.querySelector('[data-active="true"]')
      ?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex]);

  if (!isOpen) return null;

  const needle = query.trim().toLowerCase();
  const matches = (...values: Array<string | undefined>) =>
    values.some((value) => (value || '').toLowerCase().includes(needle));

  const foundArticles = needle
    ? articles.filter((a) => matches(a.name, a.code, a.category, a.subCategory)).slice(0, MAX_PER_GROUP)
    : articles.slice(0, 5);
  const foundTasks = needle
    ? tasks.filter((t) => matches(t.title, t.articleCode, t.articleTitle, t.picName)).slice(0, MAX_PER_GROUP)
    : [];
  const foundMaterials = needle
    ? materials.filter((m) => matches(m.name, m.code)).slice(0, MAX_PER_GROUP)
    : [];
  const foundSuppliers = needle
    ? suppliers.filter((s) => matches(s.name, s.code)).slice(0, MAX_PER_GROUP)
    : [];

  const results: SearchResult[] = [
    ...foundArticles.map((a): SearchResult => ({
      key: `a-${a.id}`,
      group: 'Artikel',
      title: a.name,
      meta: [a.code, a.category, a.stage].filter(Boolean).join(' · '),
      icon: <Thumb src={a.mainImage} alt={a.name} width={40} className="h-9 w-9 shrink-0 rounded-lg" />,
      open: () => onSelectArticle(a.id),
    })),
    ...foundTasks.map((t): SearchResult => ({
      key: `t-${t.id}`,
      group: 'Tugas',
      title: t.title,
      meta: [t.articleCode, t.picName, t.status].filter(Boolean).join(' · '),
      icon: <CheckSquare className="h-4 w-4 shrink-0 text-rose-600" />,
      open: () => onSelectTab('tasks'),
    })),
    ...foundMaterials.map((m): SearchResult => ({
      key: `m-${m.id}`,
      group: 'Material',
      title: m.name,
      meta: m.code,
      icon: <Package className="h-4 w-4 shrink-0 text-emerald-600" />,
      open: () => onSelectTab('master'),
    })),
    ...foundSuppliers.map((s): SearchResult => ({
      key: `s-${s.id}`,
      group: 'Supplier',
      title: s.name,
      meta: s.code,
      icon: <Building2 className="h-4 w-4 shrink-0 text-amber-600" />,
      open: () => onSelectTab('master'),
    })),
  ];

  const selected = Math.min(activeIndex, Math.max(results.length - 1, 0));

  const openResult = (result: SearchResult) => {
    result.open();
    onClose();
  };

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'Escape') {
      onClose();
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setActiveIndex(results.length ? (selected + step + results.length) % results.length : 0);
    } else if (event.key === 'Enter' && results[selected]) {
      event.preventDefault();
      openResult(results[selected]);
    }
  };

  return (
    <div
      className="paten-fade-in fixed inset-0 z-[60] bg-slate-900/50 backdrop-blur-xs flex items-start justify-center pt-16 sm:pt-24 p-3"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Pencarian"
        onKeyDown={handleKeyDown}
        className="bg-white w-full max-w-xl rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col"
      >
        <div className="p-3.5 border-b border-slate-200 flex items-center gap-2.5">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            type="text"
            autoFocus
            placeholder="Cari artikel, ide, tugas, material, supplier…"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            className="w-full bg-transparent text-sm font-medium text-slate-900 placeholder-slate-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pencarian"
            className="p-1 rounded-md text-slate-400 hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div ref={listRef} className="max-h-[60vh] overflow-y-auto p-2">
          {results.map((result, index) => (
            <React.Fragment key={result.key}>
              {results[index - 1]?.group !== result.group && (
                <p className="px-2 pb-1 pt-2.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  {result.group}
                </p>
              )}
              <button
                type="button"
                data-active={index === selected}
                onMouseMove={() => setActiveIndex(index)}
                onClick={() => openResult(result)}
                className={`w-full rounded-xl p-2 flex items-center gap-3 text-left ${index === selected ? 'bg-teal-50' : ''}`}
              >
                {result.icon}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-bold text-slate-900">{result.title}</span>
                  <span className="block truncate text-[11px] text-slate-500">{result.meta}</span>
                </span>
                {index === selected && <ArrowRight className="w-3.5 h-3.5 shrink-0 text-teal-700" />}
              </button>
            </React.Fragment>
          ))}

          {results.length === 0 && (
            <p className="text-xs text-slate-400 text-center py-8">
              {needle ? `Tidak ada hasil untuk "${query}"` : 'Belum ada artikel.'}
            </p>
          )}
        </div>

        <p className="hidden sm:block border-t border-slate-100 px-3.5 py-2 text-[10px] text-slate-400">
          ↑ ↓ untuk memilih · Enter untuk membuka · Esc untuk menutup
        </p>
      </div>
    </div>
  );
};
