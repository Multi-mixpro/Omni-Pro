import { useEffect, useState } from 'react';
import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bookmark, Copy, Eye, ExternalLink, LayoutGrid, Lightbulb, Link2, List, Pencil, Plus, RefreshCw, Search, Sparkles, Star, Tag, Trash2 } from 'lucide-react';
import { useWorkspaceUnits } from '../data/businessWorkspace';
import { ContentThemeManager } from './ContentThemeManager';
import { useContentThemes } from './contentThemeRepository';
import { CopyRichTextContent, CopyScriptViewerModal, stripCopyRichText } from './CopyRichText';
import { button, CopyTemplateForm, errorText, field, IdeaForm, Options, primary } from './CreativeForms';
import { IdeaDetail } from './IdeaDetail';
import { IdeaGallery, IdeaStatusChip } from './IdeaGallery';
import { IdeaQuickAdd } from './IdeaQuickAdd';
import { LinkThumb } from './LinkThumb';
import { SlideOverDrawer } from './ui/SlideOverDrawer';
import { groupIdeas, ideaGroupings, sourceLabel, type IdeaGrouping } from './references';
import {
  copyFormats,
  copyTemplates,
  deleteCopyTemplate,
  deleteIdea,
  getIdeaAttachedScript,
  ideas,
  ideaQueues,
  outputTypes,
  PAGE_SIZE,
  platforms,
  safeOutputUrl,
  type CopyTemplate,
  type Idea,
  type ListedIdea,
} from './repository';

export function ReferenceLinks({ urls }: { urls: string[] }) {
  const links = [...new Set(urls.map(safeOutputUrl).filter(Boolean))];
  if (!links.length) return null;
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
      {links.map((url, index) => (
        <li key={url}>
          <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-indigo-600 underline dark:text-indigo-400">
            <span>Referensi {index + 1} · {new URL(url).hostname}</span>
            <ExternalLink size={12} aria-hidden="true" />
          </a>
        </li>
      ))}
    </ul>
  );
}

type IdeaBankTab = 'ideas' | 'scripts' | 'references';
type IdeaSortOrder = 'newest' | 'unit_asc' | 'unit_desc' | 'title_asc';

const GROUPINGS = Object.keys(ideaGroupings) as IdeaGrouping[];
const VIEWS = ['grid', 'list'] as const;

/** Pilihan tampilan yang diingat per browser. */
function usePreference<T extends string>(key: string, allowed: readonly T[], fallback: T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const saved = localStorage.getItem(key) as T;
      return allowed.includes(saved) ? saved : fallback;
    } catch {
      return fallback;
    }
  });
  useEffect(() => {
    try { localStorage.setItem(key, value); } catch { /* pilihan hanya tidak diingat */ }
  }, [key, value]);
  return [value, setValue] as const;
}

export function IdeaBank({
  userId,
  canEdit,
  onConvert,
  unit,
  onOpenAi,
}: {
  userId: string;
  canEdit: boolean;
  onConvert: (idea: Idea) => void;
  unit: string;
  onOpenAi?: (tab?: 'score' | 'script' | 'performance' | 'render' | 'history') => void;
}) {
  const client = useQueryClient();
  const units = useWorkspaceUnits();
  const themesQuery = useContentThemes(unit);
  const contentThemes = themesQuery.data ?? [];
  const [activeTab, setActiveTab] = useState<IdeaBankTab>('ideas');
  const [sortBy, setSortBy] = useState<IdeaSortOrder>('newest');
  const [groupBy, setGroupBy] = usePreference<IdeaGrouping>('creative_idea_group', GROUPINGS, 'status');
  const [view, setView] = usePreference<'grid' | 'list'>('creative_idea_view', VIEWS, 'grid');
  const [activeGroup, setActiveGroup] = useState<string | null>(null);
  const [detail, setDetail] = useState<ListedIdea | null>(null);
  const [priority, setPriority] = useState(false);
  const [queue, setQueue] = useState('');
  const [platformFilter, setPlatformFilter] = useState('');
  const [themeFilter, setThemeFilter] = useState('');
  const [themeManagerOpen, setThemeManagerOpen] = useState(false);
  const [searchIdea, setSearchIdea] = useState('');
  const [editor, setEditor] = useState<Idea | 'new' | null>(null);
  const [initialScriptForIdea, setInitialScriptForIdea] = useState<CopyTemplate | undefined>(undefined);
  const [editingTemplate, setEditingTemplate] = useState<CopyTemplate | 'new' | null>(null);
  const [viewingTemplate, setViewingTemplate] = useState<CopyTemplate | null>(null);
  const [scriptSearch, setScriptSearch] = useState('');
  const [scriptFormatFilter, setScriptFormatFilter] = useState('');
  const [scriptOutputFilter, setScriptOutputFilter] = useState('');
  const [referencePlatformFilter, setReferencePlatformFilter] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [notice, setNotice] = useState('');

  const query = useInfiniteQuery({
    queryKey: ['creative', userId, 'ideas', unit, priority, queue],
    queryFn: ({ pageParam, signal }) => ideas(pageParam, priority, queue, signal, unit),
    initialPageParam: 0,
    placeholderData: keepPreviousData,
    // Server mengembalikan satu baris lebih bila masih ada halaman berikutnya.
    getNextPageParam: (lastPage, pages) => (lastPage.length > PAGE_SIZE ? pages.length : undefined),
  });
  const allIdeas = [...new Map((query.data?.pages ?? []).flatMap(rows => rows.slice(0, PAGE_SIZE)).map(row => [row.id, row])).values()];

  const templatesQuery = useQuery({
    queryKey: ['creative-copy-library', unit],
    queryFn: ({ signal }) => copyTemplates(signal, unit),
    staleTime: 30_000,
  });

  const removeIdeaMutation = useMutation({
    mutationFn: (id: string) => deleteIdea(id),
    onSuccess: () => {
      setNotice('Ide dihapus dari daftar.');
      void client.invalidateQueries({ queryKey: ['creative', userId, 'ideas'] });
    },
  });

  const removeTemplateMutation = useMutation({
    mutationFn: (id: string) => deleteCopyTemplate(id),
    onSuccess: () => {
      setNotice('Naskah dihapus dari Bank Copywriting.');
      void client.invalidateQueries({ queryKey: ['creative-copy-library'] });
    },
  });

  const saved = () => {
    setEditor(null);
    setInitialScriptForIdea(undefined);
    setNotice('Ide beserta lampiran naskah tersimpan.');
    void client.invalidateQueries({ queryKey: ['creative', userId, 'ideas'] });
    void client.invalidateQueries({ queryKey: ['creative', userId, 'tasks'] });
  };

  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text).then(() => {
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    }).catch(() => {});
  };

  const unitLabel = (id?: string | null) =>
    id ? units.data?.find(row => row.id === id)?.name ?? 'Unit bisnis' : 'Semua unit / Umum';

  const unitSortKey = (id?: string | null) =>
    id ? (units.data?.find(row => row.id === id)?.name ?? 'zzz').toLowerCase() : 'zzz_umum';

  const compareBySortOrder = (
    unitA: string | null | undefined,
    unitB: string | null | undefined,
    titleA: string,
    titleB: string,
  ) => {
    if (sortBy === 'unit_asc') {
      const cmp = unitSortKey(unitA).localeCompare(unitSortKey(unitB), 'id');
      return cmp !== 0 ? cmp : titleA.localeCompare(titleB, 'id');
    }
    if (sortBy === 'unit_desc') {
      const cmp = unitSortKey(unitB).localeCompare(unitSortKey(unitA), 'id');
      return cmp !== 0 ? cmp : titleA.localeCompare(titleB, 'id');
    }
    if (sortBy === 'title_asc') {
      return titleA.localeCompare(titleB, 'id');
    }
    return 0;
  };

  const ideaRows = allIdeas
    .filter(item => {
      if (platformFilter) {
        const matchesMain = item.platform === platformFilter;
        const matchesExtra = item.additional_platforms?.includes(platformFilter as Idea['platform']);
        if (!matchesMain && !matchesExtra) return false;
      }
      if (themeFilter) {
        const rowTheme = (item.content_theme ?? '').trim().toLowerCase();
        if (themeFilter === '__none__' && rowTheme) return false;
        if (themeFilter !== '__none__' && rowTheme !== themeFilter.toLowerCase()) return false;
      }
      if (!searchIdea.trim()) return true;
      const q = searchIdea.trim().toLowerCase();
      return [item.title, item.brief, item.content_theme ?? '', ...(item.reference_urls ?? [])].some(text => text.toLowerCase().includes(q));
    })
    .sort((a, b) => compareBySortOrder(a.business_unit_id, b.business_unit_id, a.title, b.title));

  const hasActiveIdeaFilters = Boolean(searchIdea.trim() || queue || priority || platformFilter || themeFilter || activeGroup);
  const resetIdeaFilters = () => {
    setSearchIdea('');
    setQueue('');
    setPriority(false);
    setPlatformFilter('');
    setThemeFilter('');
    setActiveGroup(null);
  };

  const unitName = (id?: string | null) =>
    id ? units.data?.find(row => row.id === id)?.name ?? 'Unit bisnis' : 'Unit belum ditetapkan';

  const groups = groupIdeas(ideaRows, groupBy, {
    platform: platform => platforms[platform as Idea['platform']] ?? platform,
    unit: unitName,
  });
  const selectedGroup = groups.some(group => group.key === activeGroup) ? activeGroup : null;
  const shownGroups = selectedGroup === null ? groups : groups.filter(group => group.key === selectedGroup);
  const visibleIdeas = shownGroups.flatMap(group => group.items);
  const detailIdea = detail ? allIdeas.find(row => row.id === detail.id) ?? detail : null;
  const detailPosition = detailIdea ? visibleIdeas.findIndex(row => row.id === detailIdea.id) : -1;

  const templateMap = new Map((templatesQuery.data ?? []).map(tpl => [tpl.id, tpl]));

  const filteredTemplates = (templatesQuery.data ?? [])
    .filter(tpl => {
      if (scriptFormatFilter && tpl.format !== scriptFormatFilter) return false;
      if (scriptOutputFilter && tpl.output_type !== scriptOutputFilter) return false;
      if (scriptSearch.trim()) {
        const q = scriptSearch.trim().toLowerCase();
        const plainBody = stripCopyRichText(tpl.body).toLowerCase();
        const desc = (tpl.description ?? '').toLowerCase();
        if (!tpl.title.toLowerCase().includes(q) && !plainBody.includes(q) && !desc.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => compareBySortOrder(a.business_unit_id, b.business_unit_id, a.title, b.title));

  const referenceEntries = allIdeas
    .flatMap(idea => {
      const validUrls = [...new Set((idea.reference_urls ?? []).map(safeOutputUrl).filter(Boolean))];
      return validUrls.map((url, idx) => ({ key: `${idea.id}-${idx}`, url, source: sourceLabel(url), idea }));
    })
    .filter(entry => !referencePlatformFilter || entry.idea.platform === referencePlatformFilter || entry.idea.additional_platforms?.includes(referencePlatformFilter as Idea['platform']))
    .sort((a, b) => compareBySortOrder(a.idea.business_unit_id, b.idea.business_unit_id, a.idea.title, b.idea.title));
  const referenceGroups = [...new Set(referenceEntries.map(entry => entry.source))]
    .map(source => ({ source, entries: referenceEntries.filter(entry => entry.source === source) }))
    .sort((a, b) => b.entries.length - a.entries.length);

  const openScriptFor = (idea: ListedIdea) => templateMap.get(getIdeaAttachedScript(idea.id));

  const editFromDetail = (idea: ListedIdea) => {
    setDetail(null);
    setEditor(idea);
    setNotice('');
  };

  const removeIdea = (idea: ListedIdea) => {
    if (confirm(`Hapus ide "${idea.title}" dari Bank Ide?`)) {
      setDetail(null);
      removeIdeaMutation.mutate(idea.id);
    }
  };

  return (
    <div className="space-y-4">
      {/* Flat Compact Sub-Nav + Primary CTA */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-2.5 dark:border-slate-800 dark:bg-[#111827]">
        <div className="flex flex-nowrap items-center gap-1.5 overflow-x-auto scrollbar-none" role="tablist" aria-label="Menu Bank Ide">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'ideas'}
            className={`${activeTab === 'ideas' ? primary : button} !h-8 shrink-0 !px-2.5 !text-xs`}
            onClick={() => { setActiveTab('ideas'); setNotice(''); }}
          >
            <Lightbulb className="h-3.5 w-3.5" />
            <span>Ide</span>
            {allIdeas.length > 0 && (
              <span className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                activeTab === 'ideas' ? 'bg-white/25 text-white' : 'bg-indigo-100 text-indigo-800 dark:bg-indigo-500/20 dark:text-indigo-200'
              }`}>
                {allIdeas.length}{query.hasNextPage ? '+' : ''}
              </span>
            )}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'scripts'}
            className={`${activeTab === 'scripts' ? primary : button} !h-8 shrink-0 !px-2.5 !text-xs`}
            onClick={() => { setActiveTab('scripts'); setNotice(''); }}
          >
            <Bookmark className="h-3.5 w-3.5" />
            <span>Copy &amp; Skrip</span>
            {templatesQuery.data && templatesQuery.data.length > 0 && (
              <span className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                activeTab === 'scripts' ? 'bg-white/25 text-white' : 'bg-indigo-100 text-indigo-800 dark:bg-indigo-500/20 dark:text-indigo-200'
              }`}>
                {templatesQuery.data.length}
              </span>
            )}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'references'}
            className={`${activeTab === 'references' ? primary : button} !h-8 shrink-0 !px-2.5 !text-xs`}
            onClick={() => { setActiveTab('references'); setNotice(''); }}
          >
            <Link2 className="h-3.5 w-3.5" />
            <span>Referensi</span>
            {referenceEntries.length > 0 && (
              <span className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                activeTab === 'references' ? 'bg-white/25 text-white' : 'bg-indigo-100 text-indigo-800 dark:bg-indigo-500/20 dark:text-indigo-200'
              }`}>
                {referenceEntries.length}
              </span>
            )}
          </button>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {onOpenAi && (
            <button
              type="button"
              className={`${button} !h-8 !px-2.5 !text-xs`}
              onClick={() => onOpenAi(activeTab === 'scripts' ? 'script' : 'score')}
              title={activeTab === 'scripts' ? 'Buat Skrip Hook via Gemini AI' : 'Skor & Evaluasi Ide via Gemini AI'}
            >
              <Sparkles className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
              <span className="hidden sm:inline">{activeTab === 'scripts' ? 'Skrip AI' : 'Skor AI'}</span>
            </button>
          )}
          {canEdit && (
            <button
              type="button"
              className={`${button} !h-8 !px-2.5 !text-xs`}
              onClick={() => setThemeManagerOpen(true)}
              title="Tambah / Edit Tema & Gaya Video"
            >
              <Tag className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Kelola Tema</span>
            </button>
          )}
          {canEdit && activeTab !== 'scripts' && (
            <button
              type="button"
              className={`${primary} !h-8 !px-3 !text-xs`}
              onClick={() => {
                setInitialScriptForIdea(undefined);
                setEditor('new');
                setNotice('');
              }}
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Tambah Ide</span>
            </button>
          )}
          {canEdit && activeTab === 'scripts' && (
            <button
              type="button"
              className={`${primary} !h-8 !px-3 !text-xs`}
              onClick={() => {
                setEditingTemplate('new');
                setNotice('');
              }}
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Tambah Skrip</span>
            </button>
          )}
        </div>
      </div>

      {notice && <p role="status" className="rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-semibold text-indigo-800 dark:border-indigo-500/30 dark:bg-indigo-500/15 dark:text-indigo-200">{notice}</p>}

      {/* TAB 1: DAFTAR IDE KONTEN */}
      {activeTab === 'ideas' && (
        <section id="idea-list" className="space-y-3 rounded-xl border border-slate-200 bg-white p-3 sm:p-4 dark:border-slate-800 dark:bg-[#111827]" aria-label="Bank ide konten">
          {canEdit && (
            <IdeaQuickAdd unit={unit} onSaved={title => {
              setNotice(`"${title}" tersimpan di antrean Perlu ditinjau.`);
              void client.invalidateQueries({ queryKey: ['creative', userId, 'ideas'] });
            }} />
          )}

          <div className="flex flex-wrap items-center gap-1.5">
            <div className="relative min-w-[160px] flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                className={`${field} !h-8 !pl-8 !py-1 !text-xs`}
                aria-label="Cari ide"
                placeholder="Cari judul, tema, atau tautan…"
                value={searchIdea}
                onChange={e => { setSearchIdea(e.target.value); setActiveGroup(null); }}
              />
            </div>
            <select className={`${field} !h-8 !w-auto max-w-[170px] !py-1 !px-2.5 !text-xs`} aria-label="Filter tema ide" value={themeFilter} onChange={event => { setThemeFilter(event.target.value); setActiveGroup(null); }}>
              <option value="">Semua tema</option>
              <option value="__none__">Tanpa tema</option>
              {contentThemes.map(t => <option key={t.id} value={t.name}>{t.name}</option>)}
            </select>
            <select className={`${field} !h-8 !w-auto !py-1 !px-2.5 !text-xs`} aria-label="Filter platform ide" value={platformFilter} onChange={event => { setPlatformFilter(event.target.value); setActiveGroup(null); }}>
              <option value="">Platform</option>
              <Options values={platforms} />
            </select>
            <select className={`${field} !h-8 !w-auto !py-1 !px-2.5 !text-xs`} aria-label="Kelompokkan ide" value={groupBy} onChange={event => { setGroupBy(event.target.value as IdeaGrouping); setActiveGroup(null); }}>
              {GROUPINGS.map(key => <option key={key} value={key}>{key === 'none' ? ideaGroupings[key] : `Grup: ${ideaGroupings[key]}`}</option>)}
            </select>
            <select className={`${field} !h-8 !w-auto !py-1 !px-2.5 !text-xs`} aria-label="Antrean ide" value={queue} onChange={event => { setQueue(event.target.value); setActiveGroup(null); }}>
              <option value="">Antrean</option>
              <Options values={ideaQueues} />
              <option value="task">Sudah jadi tugas</option>
            </select>
            <select className={`${field} !h-8 !w-auto !py-1 !px-2.5 !text-xs`} aria-label="Urutkan ide" value={sortBy} onChange={event => setSortBy(event.target.value as IdeaSortOrder)}>
              <option value="newest">Terbaru</option>
              <option value="unit_asc">Unit A→Z</option>
              <option value="unit_desc">Unit Z→A</option>
              <option value="title_asc">Judul A→Z</option>
            </select>
            <button type="button" className={`${priority ? primary : button} !h-8 !px-2.5 !text-xs`} aria-pressed={priority} onClick={() => { setPriority(current => !current); setActiveGroup(null); }}>
              <Star size={12} aria-hidden="true" className={priority ? 'fill-current' : ''} />
              <span className="hidden sm:inline">Prioritas</span>
            </button>
            {hasActiveIdeaFilters && (
              <button type="button" className={`${button} !h-8 !px-2.5 !text-xs`} onClick={resetIdeaFilters}>
                Reset
              </button>
            )}
            <div className="inline-flex gap-1" role="group" aria-label="Tampilan daftar">
              <button type="button" className={`${view === 'grid' ? primary : button} !h-8 !w-8 !p-0`} aria-pressed={view === 'grid'} aria-label="Tampilan galeri" onClick={() => setView('grid')}><LayoutGrid size={14} /></button>
              <button type="button" className={`${view === 'list' ? primary : button} !h-8 !w-8 !p-0`} aria-pressed={view === 'list'} aria-label="Tampilan daftar ringkas" onClick={() => setView('list')}><List size={14} /></button>
            </div>
          </div>

          {groupBy !== 'none' && groups.length > 1 && (
            <div className="flex flex-nowrap gap-1.5 overflow-x-auto pb-1 scrollbar-none" role="group" aria-label="Saring kelompok">
              {[{ key: null, label: 'Semua', count: ideaRows.length }, ...groups.map(group => ({ key: group.key, label: group.label, count: group.items.length }))].map(chip => (
                <button key={chip.key ?? '__all'} type="button" aria-pressed={selectedGroup === chip.key} onClick={() => setActiveGroup(chip.key)} className={`${selectedGroup === chip.key ? primary : button} shrink-0 !py-1 !text-xs`}>
                  {chip.label} <span className="opacity-70">{chip.count}</span>
                </button>
              ))}
            </div>
          )}

          {query.isPending && <p role="status" className="text-sm text-slate-600">Memuat ide…</p>}
          {query.error && <p role="alert" className="text-sm text-red-700">Ide belum dapat dimuat: {errorText(query.error)}</p>}
          {removeIdeaMutation.isError && <p role="alert" className="text-sm text-red-700">Ide belum terhapus: {errorText(removeIdeaMutation.error)}</p>}
          {query.isSuccess && !ideaRows.length && (
            <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-600 dark:border-slate-700 dark:text-slate-400">
              {hasActiveIdeaFilters ? 'Tidak ada ide yang cocok dengan pencarian atau filter.' : 'Bank Ide masih kosong. Tempel tautan di atas untuk menyimpan ide pertama.'}
            </p>
          )}

          <IdeaGallery
            groups={shownGroups}
            view={view}
            showHeadings={groupBy !== 'none'}
            canEdit={canEdit}
            themes={contentThemes}
            unitName={idea => (unit === 'all' ? unitName(idea.business_unit_id) : undefined)}
            hasScript={idea => Boolean(openScriptFor(idea))}
            onOpen={setDetail}
            onConvert={onConvert}
            onEdit={canEdit ? (idea) => { setEditor(idea); setNotice(''); } : undefined}
            onDelete={canEdit ? removeIdea : undefined}
          />

          {query.hasNextPage && (
            <div className="flex justify-center">
              <button type="button" className={button} disabled={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}>
                {query.isFetchingNextPage ? 'Memuat…' : 'Muat lebih banyak'}
              </button>
            </div>
          )}
        </section>
      )}

      {/* TAB 2: LIST NASKAH & COPYWRITING */}
      {activeTab === 'scripts' && (
        <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-3.5 sm:p-5 dark:border-slate-800 dark:bg-[#111827]" aria-label="List Tabel Copywriting dan Skrip Naskah">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">Copywriting &amp; Bank Skrip Naskah</h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Kelola hook video, skrip 35-55 detik, dan caption lalu lampirkan langsung ke Ide atau Tugas.
              </p>
            </div>
          </div>

          {/* Filter Bar for Copywriting Table */}
          <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/70 bg-slate-50/70 p-3 sm:flex-row sm:items-end dark:border-slate-800 dark:bg-slate-900/50">
            <div className="grid grid-cols-1 gap-3 flex-1 sm:grid-cols-2 lg:grid-cols-4">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Cari judul / isi skrip
                <div className="relative mt-1">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    className={`${field} !pl-8`}
                    placeholder="Cari hook, skrip, caption…"
                    value={scriptSearch}
                    onChange={e => setScriptSearch(e.target.value)}
                  />
                </div>
              </label>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Filter format naskah
                <select className={`${field} mt-1`} value={scriptFormatFilter} onChange={e => setScriptFormatFilter(e.target.value)}>
                  <option value="">Semua format naskah</option>
                  <Options values={copyFormats} />
                </select>
              </label>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Filter tipe output
                <select className={`${field} mt-1`} value={scriptOutputFilter} onChange={e => setScriptOutputFilter(e.target.value)}>
                  <option value="">Semua tipe output</option>
                  <Options values={outputTypes} />
                </select>
              </label>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Urutkan
                <select className={`${field} mt-1`} value={sortBy} onChange={e => setSortBy(e.target.value as IdeaSortOrder)}>
                  <option value="newest">Terbaru</option>
                  <option value="unit_asc">Unit Bisnis (A → Z)</option>
                  <option value="unit_desc">Unit Bisnis (Z → A)</option>
                  <option value="title_asc">Judul Skrip (A → Z)</option>
                </select>
              </label>
            </div>
            <div className="flex items-center gap-2 self-end">
              <button
                type="button"
                onClick={() => void templatesQuery.refetch()}
                disabled={templatesQuery.isFetching}
                className={`${button} inline-flex items-center gap-1.5 !py-2`}
                title="Segarkan sinkronisasi naskah dari database"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${templatesQuery.isFetching ? 'animate-spin text-blue-600' : 'text-slate-500 dark:text-slate-400'}`} />
                <span>{templatesQuery.isFetching ? 'Sinkronisasi…' : 'Segarkan'}</span>
              </button>
              {(scriptSearch || scriptFormatFilter || scriptOutputFilter) && (
                <button
                  type="button"
                  onClick={() => {
                    setScriptSearch('');
                    setScriptFormatFilter('');
                    setScriptOutputFilter('');
                  }}
                  className={`${button} !py-2`}
                >
                  Reset Filter
                </button>
              )}
            </div>
          </div>

          {templatesQuery.isPending && <p role="status" className="text-sm text-slate-600">Memuat tabel naskah…</p>}
          {templatesQuery.isError && <p role="alert" className="text-sm text-red-700">{errorText(templatesQuery.error)}</p>}

          {filteredTemplates.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center">
              <p className="text-sm font-semibold text-slate-700">
                {(scriptSearch || scriptFormatFilter || scriptOutputFilter)
                  ? 'Tidak ada naskah yang cocok dengan pencarian atau filter.'
                  : 'Belum ada naskah copywriting atau skrip di database.'}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {(scriptSearch || scriptFormatFilter || scriptOutputFilter)
                  ? 'Coba ganti kata kunci pencarian atau hapus filter format/output.'
                  : 'Klik "+ Tambah Copy / Skrip" untuk membuat naskah baru, atau "Segarkan" jika baru saja diinput di perangkat lain.'}
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                {(scriptSearch || scriptFormatFilter || scriptOutputFilter) ? (
                  <button
                    type="button"
                    onClick={() => {
                      setScriptSearch('');
                      setScriptFormatFilter('');
                      setScriptOutputFilter('');
                    }}
                    className={button + ' inline-flex items-center gap-1.5'}
                  >
                    Reset Filter
                  </button>
                ) : (
                  <>
                    {canEdit && (
                      <button
                        type="button"
                        className={primary + ' inline-flex items-center gap-1.5'}
                        onClick={() => {
                          setEditingTemplate('new');
                          setNotice('');
                        }}
                      >
                        <Plus className="w-4 h-4" />
                        <span>Tambah Copy / Skrip Baru</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void templatesQuery.refetch()}
                      disabled={templatesQuery.isFetching}
                      className={button + ' inline-flex items-center gap-1.5'}
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${templatesQuery.isFetching ? 'animate-spin text-indigo-600 dark:text-indigo-400' : ''}`} />
                      <span>{templatesQuery.isFetching ? 'Menyinkronkan…' : 'Segarkan Data'}</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          ) : (
            <>
              {/* Mobile Script Cards (< md) */}
              <ul className="space-y-2.5 md:hidden">
                {filteredTemplates.map(tpl => (
                  <li key={tpl.id} className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900/40">
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setViewingTemplate(tpl)}
                        className="text-left text-sm font-bold text-slate-900 hover:text-indigo-600 dark:text-slate-100"
                      >
                        {tpl.title}
                      </button>
                      <div className="flex shrink-0 items-center gap-1">
                        {canEdit && (
                          <button type="button" onClick={() => setEditingTemplate(tpl)} className="grid h-7 w-7 place-items-center rounded-md border border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300" aria-label={`Edit ${tpl.title}`}>
                            <Pencil size={12} />
                          </button>
                        )}
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => {
                              if (confirm(`Hapus naskah "${tpl.title}" dari Bank Copy?`)) removeTemplateMutation.mutate(tpl.id);
                            }}
                            className="grid h-7 w-7 place-items-center rounded-md border border-slate-200 text-rose-600 dark:border-slate-700 dark:text-rose-400"
                            aria-label={`Hapus ${tpl.title}`}
                          >
                            <Trash2 size={12} />
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5 text-[11px]">
                      <span className="rounded-md bg-indigo-50 px-2 py-0.5 font-semibold text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-200">
                        {copyFormats[tpl.format] ?? tpl.format}
                      </span>
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        {outputTypes[tpl.output_type] ?? tpl.output_type}
                      </span>
                      <span className="text-slate-500">{unitLabel(tpl.business_unit_id)}</span>
                    </div>
                    <div
                      onClick={() => setViewingTemplate(tpl)}
                      className="max-h-24 cursor-pointer overflow-hidden rounded-lg border border-slate-200 bg-slate-50 p-2 text-xs text-slate-700 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-300"
                    >
                      <CopyRichTextContent content={tpl.body} />
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <button type="button" onClick={() => setViewingTemplate(tpl)} className={`${button} !h-7 !px-2 !text-xs`}>
                        <Eye size={12} /> Lihat
                      </button>
                      <button type="button" onClick={() => copyToClipboard(stripCopyRichText(tpl.body), tpl.id)} className={`${button} !h-7 !px-2 !text-xs`}>
                        <Copy size={12} /> {copiedId === tpl.id ? 'Tersalin!' : 'Salin'}
                      </button>
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => {
                            setInitialScriptForIdea(tpl);
                            setEditor('new');
                            setActiveTab('ideas');
                          }}
                          className={`${primary} !h-7 !px-2.5 !text-xs`}
                        >
                          + Buat Ide
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>

              <div className="hidden overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 md:block">
                <table className="creative-table w-full text-sm">
                <thead>
                  <tr>
                    <th scope="col" className="w-56">Judul &amp; Penjelasan Skrip</th>
                    <th scope="col" className="w-36">Format &amp; Output</th>
                    <th scope="col" className="w-36">
                      <button
                        type="button"
                        onClick={() => setSortBy(prev => prev === 'unit_asc' ? 'unit_desc' : 'unit_asc')}
                        className="inline-flex items-center gap-1 font-extrabold uppercase tracking-wider hover:text-blue-600 dark:hover:text-blue-400 cursor-pointer"
                        title="Klik untuk mengurutkan berdasarkan Unit Bisnis"
                      >
                        <span>Platform &amp; Unit</span>
                        <span className="text-[10px]">
                          {sortBy === 'unit_asc' ? '▲' : sortBy === 'unit_desc' ? '▼' : '⇅'}
                        </span>
                      </button>
                    </th>
                    <th scope="col">Pratinjau Naskah Copywriting</th>
                    <th scope="col" className="w-60 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredTemplates.map(tpl => (
                    <tr key={tpl.id} className="align-top">
                      <td>
                        <button
                          type="button"
                          onClick={() => setViewingTemplate(tpl)}
                          className="text-left font-bold text-slate-900 hover:text-blue-600 hover:underline dark:text-slate-100 dark:hover:text-blue-400"
                          title="Klik untuk membuka Mode Lihat & Baca Naskah"
                        >
                          {tpl.title}
                        </button>
                        {tpl.description ? (
                          <div className="mt-1.5 rounded-xl border border-amber-200/80 bg-amber-50/70 px-2.5 py-1.5 text-xs text-amber-950 dark:border-amber-800/50 dark:bg-amber-950/30 dark:text-amber-200">
                            <span className="font-bold text-amber-900 dark:text-amber-300 block">Arahan Brief:</span>
                            <p className="mt-0.5 line-clamp-3 whitespace-pre-wrap leading-snug">{tpl.description}</p>
                          </div>
                        ) : (
                          <p className="mt-1 text-xs italic text-slate-400 dark:text-slate-500">Tanpa catatan arahan</p>
                        )}
                      </td>
                      <td>
                        <div className="flex flex-col items-start gap-1">
                          <span className="rounded-full bg-blue-50 border border-blue-200/80 px-2.5 py-0.5 text-[11px] font-bold text-blue-700 dark:border-blue-800/70 dark:bg-blue-950/50 dark:text-blue-300">
                            {copyFormats[tpl.format] ?? tpl.format}
                          </span>
                          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                            {outputTypes[tpl.output_type] ?? tpl.output_type}
                          </span>
                        </div>
                      </td>
                      <td className="text-xs text-slate-600 dark:text-slate-400">
                        <span className="block font-semibold text-slate-800 dark:text-slate-200">
                          {tpl.platform ? platforms[tpl.platform] : 'Semua platform'}
                        </span>
                        <span className="block mt-0.5">{unitLabel(tpl.business_unit_id)}</span>
                      </td>
                      <td>
                        <div
                          onClick={() => setViewingTemplate(tpl)}
                          role="button"
                          tabIndex={0}
                          onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setViewingTemplate(tpl); } }}
                          title="Klik untuk membuka Mode Lihat Nyaman"
                          className="cursor-pointer max-h-36 overflow-y-auto rounded-2xl border border-slate-200/80 bg-slate-50/70 hover:border-blue-300 hover:bg-white p-3 transition-all dark:border-slate-800 dark:bg-slate-900/60 dark:hover:border-blue-700 dark:hover:bg-slate-900"
                        >
                          <CopyRichTextContent content={tpl.body} className="text-xs text-slate-800 leading-relaxed dark:text-slate-200" />
                        </div>
                      </td>
                      <td>
                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                          <button
                            type="button"
                            className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-bold text-indigo-800 hover:bg-indigo-100 transition-colors dark:border-indigo-500/30 dark:bg-indigo-500/15 dark:text-indigo-200"
                            onClick={() => setViewingTemplate(tpl)}
                            title="Buka Pratinjau Mode Dokumen PDF (A4) & Teleprompter"
                          >
                            <Eye size={13} />
                            <span>Mode PDF / Lihat</span>
                          </button>
                          <button
                            type="button"
                            className={`${button} !px-2.5 !py-1 !text-xs inline-flex items-center gap-1`}
                            onClick={() => copyToClipboard(stripCopyRichText(tpl.body), tpl.id)}
                          >
                            <Copy size={13} />
                            <span>{copiedId === tpl.id ? 'Tersalin!' : 'Salin'}</span>
                          </button>
                          {canEdit && (
                            <button
                              type="button"
                              className={`${primary} !px-2.5 !py-1 !text-xs`}
                              onClick={() => {
                                setInitialScriptForIdea(tpl);
                                setEditor('new');
                                setActiveTab('ideas');
                              }}
                            >
                              + Buat Ide
                            </button>
                          )}
                          {canEdit && (
                            <button
                              type="button"
                              className={`${button} !px-2.5 !py-1 !text-xs`}
                              onClick={() => setEditingTemplate(tpl)}
                            >
                              Edit
                            </button>
                          )}
                          {canEdit && (
                            <button
                              type="button"
                              className={`${button} !px-2 !py-1 !text-xs !text-red-700 hover:!bg-red-50`}
                              title="Hapus naskah ini"
                              aria-label={`Hapus ${tpl.title}`}
                              onClick={() => {
                                if (confirm(`Hapus naskah "${tpl.title}" dari tabel Bank Copy?`)) {
                                  removeTemplateMutation.mutate(tpl.id);
                                }
                              }}
                            >
                              <Trash2 size={13} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            </>
          )}
        </section>
      )}

      {/* TAB 3: REFERENSI BANK IDE (TAB MENU TERPISAH) */}
      {activeTab === 'references' && (
        <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-[#111827]" aria-label="Referensi Bank Ide">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-extrabold tracking-tight text-slate-900 dark:text-white">Katalog Referensi Bank Ide</h2>
              <p className="mt-0.5 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                Daftar seluruh tautan referensi kompetitor, benchmark visual, dan contoh konten yang tersimpan di Bank Ide.
              </p>
            </div>
            <div className="flex flex-wrap items-end gap-3">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Filter platform
                <select
                  className={`${field} mt-1 min-w-[160px]`}
                  value={referencePlatformFilter}
                  onChange={e => setReferencePlatformFilter(e.target.value)}
                >
                  <option value="">Semua platform</option>
                  <Options values={platforms} />
                </select>
              </label>
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Urutkan
                <select
                  className={`${field} mt-1 min-w-[160px]`}
                  value={sortBy}
                  onChange={e => setSortBy(e.target.value as IdeaSortOrder)}
                >
                  <option value="newest">Terbaru</option>
                  <option value="unit_asc">Unit Bisnis (A → Z)</option>
                  <option value="unit_desc">Unit Bisnis (Z → A)</option>
                  <option value="title_asc">Judul (A → Z)</option>
                </select>
              </label>
            </div>
          </div>

          {query.isPending && <p role="status" className="text-sm text-slate-600 dark:text-slate-400">Memuat referensi…</p>}

          {referenceEntries.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-600 dark:border-slate-700 dark:text-slate-400">
              <p className="font-semibold text-slate-800 dark:text-slate-200">Belum ada tautan referensi pada filter ini.</p>
              <p className="mt-1 text-xs">Tambahkan tautan referensi saat membuat atau mengedit ide konten.</p>
            </div>
          ) : (
            referenceGroups.map(group => (
              <section key={group.source} aria-label={group.source}>
                <h3 className="mb-2.5 flex items-center gap-2 text-sm font-extrabold text-slate-800 dark:text-slate-100">
                  {group.source}
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-600 dark:bg-white/10 dark:text-slate-300">{group.entries.length}</span>
                  <span className="h-px flex-1 bg-slate-200 dark:bg-white/10" />
                </h3>
                <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-[repeat(auto-fill,minmax(156px,1fr))]">
                  {group.entries.map(({ key, url, idea }) => (
                    <li key={key} className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white dark:border-white/10 dark:bg-white/[0.04]">
                      <a href={url} target="_blank" rel="noopener noreferrer" className="block aspect-[4/5] overflow-hidden" aria-label={`Buka referensi ${idea.title}`}>
                        <LinkThumb url={url} className="h-full w-full transition-transform duration-300 hover:scale-[1.03]" />
                      </a>
                      <div className="flex flex-1 flex-col gap-1.5 p-2.5">
                        <button type="button" className="break-words text-left text-sm font-bold leading-snug text-slate-900 hover:underline dark:text-slate-100" onClick={() => setDetail(idea)}><span className="line-clamp-2">{idea.title}</span></button>
                        <div className="mt-auto"><IdeaStatusChip idea={idea} /></div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <a href={url} target="_blank" rel="noopener noreferrer" className={`${button} !px-2.5 !py-1 !text-xs inline-flex items-center gap-1`}>Buka <ExternalLink size={12} aria-hidden="true" /></a>
                          <button type="button" className={`${button} !px-2.5 !py-1 !text-xs inline-flex items-center gap-1`} onClick={() => copyToClipboard(url, key)}>
                            <Copy size={12} aria-hidden="true" />{copiedId === key ? 'Tersalin' : 'Salin'}
                          </button>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            ))
          )}
          {query.hasNextPage && (
            <div className="flex justify-center">
              <button type="button" className={button} disabled={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}>
                {query.isFetchingNextPage ? 'Memuat…' : 'Muat lebih banyak'}
              </button>
            </div>
          )}
        </section>
      )}

      {detailIdea && !viewingTemplate && (
        <IdeaDetail
          idea={detailIdea}
          unitName={unitName(detailIdea.business_unit_id)}
          script={openScriptFor(detailIdea)}
          canEdit={canEdit}
          position={Math.max(detailPosition, 0)}
          total={detailPosition < 0 ? 1 : visibleIdeas.length}
          onStep={delta => setDetail(visibleIdeas[detailPosition + delta] ?? detailIdea)}
          onClose={() => setDetail(null)}
          onPatched={patch => setDetail(current => (current ? { ...current, ...patch } : current))}
          onEdit={() => { setActiveTab('ideas'); editFromDetail(detailIdea); }}
          onDelete={() => removeIdea(detailIdea)}
          onConvert={() => { setDetail(null); onConvert(detailIdea); }}
          onViewScript={() => setViewingTemplate(openScriptFor(detailIdea) ?? null)}
        />
      )}

      {/* SlideOverDrawer for Idea Create/Edit (NEVER off-screen!) */}
      <SlideOverDrawer
        open={Boolean(editor && canEdit)}
        onClose={() => {
          setEditor(null);
          setInitialScriptForIdea(undefined);
        }}
        title={editor && editor !== 'new' ? `Edit Ide — ${editor.title}` : 'Tambah Ide Konten Baru'}
        subtitle="Pilih tema konten, platform, lampiran skrip, dan referensi."
        size="lg"
      >
        {editor && canEdit && (
          <IdeaForm
            key={editor === 'new' ? `new-${initialScriptForIdea?.id ?? ''}` : editor.id}
            idea={editor === 'new' ? undefined : editor}
            initialTemplate={editor === 'new' ? initialScriptForIdea : undefined}
            defaultUnit={unit === 'all' || unit === 'unassigned' ? undefined : unit}
            onCancel={() => {
              setEditor(null);
              setInitialScriptForIdea(undefined);
            }}
            onSaved={saved}
          />
        )}
      </SlideOverDrawer>

      {/* SlideOverDrawer for Copy/Script Template Create/Edit (with proper key!) */}
      <SlideOverDrawer
        open={Boolean(editingTemplate && canEdit)}
        onClose={() => setEditingTemplate(null)}
        title={editingTemplate && editingTemplate !== 'new' ? `Edit Naskah — ${editingTemplate.title}` : 'Tambah Copy / Skrip Baru'}
        subtitle="Simpan hook, skrip video, atau caption ke Bank Copywriting."
        size="xl"
      >
        {editingTemplate && canEdit && (
          <CopyTemplateForm
            key={editingTemplate === 'new' ? 'new-copy-template' : editingTemplate.id}
            template={editingTemplate === 'new' ? undefined : editingTemplate}
            defaultUnit={unit === 'all' || unit === 'unassigned' ? undefined : unit}
            onCancel={() => setEditingTemplate(null)}
            onSaved={() => {
              setEditingTemplate(null);
              setNotice('Naskah copywriting berhasil disimpan.');
              void client.invalidateQueries({ queryKey: ['creative-copy-library'] });
            }}
          />
        )}
      </SlideOverDrawer>

      {/* Content Theme Manager Drawer */}
      <ContentThemeManager
        open={themeManagerOpen}
        onClose={() => setThemeManagerOpen(false)}
        unit={unit}
        canEdit={canEdit}
      />

      {viewingTemplate && (
        <CopyScriptViewerModal
          template={viewingTemplate}
          onClose={() => setViewingTemplate(null)}
          onEdit={canEdit ? (tpl) => {
            setViewingTemplate(null);
            setDetail(null);
            setActiveTab('scripts');
            setEditingTemplate(tpl);
          } : undefined}
          onUseForIdea={canEdit ? (tpl) => {
            setViewingTemplate(null);
            setDetail(null);
            setInitialScriptForIdea(tpl);
            setEditor('new');
            setActiveTab('ideas');
          } : undefined}
        />
      )}
    </div>
  );
}
