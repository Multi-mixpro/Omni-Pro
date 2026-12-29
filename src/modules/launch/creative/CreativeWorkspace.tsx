import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowRight,
  AtSign,
  Bell,
  Command,
  ExternalLink,
  Kanban,
  LayoutDashboard,
  Lightbulb,
  List,
  ListTodo,
  Megaphone,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Table2,
  Tag,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { Link, useLocation, useNavigate } from '@/app/router/simpleRouter';
import { AccountSignOut } from '@/core/auth/AccountSignOut';
import { supabase } from '@/integrations/supabase/client';
import { ProjectDiscussion } from '../discussion/ProjectDiscussion';
import { isProjectId } from '../discussion/repository';
import { NotificationBell } from '../notifications/NotificationBell';
import { useWorkspaceNotifications } from '../notifications/useWorkspaceNotifications';
import { unitSectors, useWorkspaceUnits } from '../data/businessWorkspace';
import { CommandPalette } from './CommandPalette';
import { ContentThemeManager } from './ContentThemeManager';
import { getThemeBadgeClass, useContentThemes } from './contentThemeRepository';
import { button, CampaignForm, errorText, field, Options, primary, TaskForm, type TaskPresetSeed } from './CreativeForms';
import { CreativeOverview } from './CreativeOverview';
import { SavedTaskViews } from './SavedTaskViews';
import { CreativeTeamPerformance, WeeklyProgress } from './CreativePerformance';
import { channelSummary, type CalendarEvent } from './channelRepository';
import { publicationTaskId } from './commandRepository';
import { focusLabels, jakartaToday, mondayWeek, type Focus } from './schedule';
import {
  getAllNavigableItems,
  getVisibleSubTabs,
  getWorkspaceForSection,
  resolveSection,
  SECTION_DESCRIPTIONS,
  WORKSPACES,
  type CreativeSection,
  type WorkspaceKey,
} from './sectionRouting';
import { SlideOverDrawer } from './ui/SlideOverDrawer';
import { BoardSkeleton, OverviewSkeleton, TableSkeleton } from './ui/Skeletons';
import { TaskWorksheetTable } from './ui/TaskWorksheetTable';
import {
  advanceTask,
  boardTasks,
  BOARD_PAGE_SIZE,
  campaigns,
  campaignStatuses,
  deleteCampaign,
  isDemoText,
  outputTypes,
  PAGE_SIZE,
  platforms,
  priorities,
  purgeCreativeDemoData,
  removeTask,
  safeOutputUrl,
  summary,
  taskRoutineCategories,
  taskRoutineModes,
  tasks,
  taskStatuses,
  team,
  workload,
  workstreams,
  type Campaign,
  type Filters,
  type Idea,
  type Task,
} from './repository';
import './creativeDesignSystem.css';

const IdeaBank = lazy(() => import('./IdeaBank').then((m) => ({ default: m.IdeaBank })));
const CreativeCalendar = lazy(() => import('./CreativeCalendar').then((m) => ({ default: m.CreativeCalendar })));
const ChannelHub = lazy(() => import('./ChannelHub').then((m) => ({ default: m.ChannelHub })));
const CreativeAccounts = lazy(() => import('./CreativeAccounts').then((m) => ({ default: m.CreativeAccounts })));
const CreativeInbox = lazy(() => import('./CreativeActions').then((m) => ({ default: m.CreativeInbox })));
const CreativeTaskDetail = lazy(() => import('./CreativeActions').then((m) => ({ default: m.CreativeTaskDetail })));
const CreativeDecisionQueue = lazy(() => import('./CreativeActions').then((m) => ({ default: m.CreativeDecisionQueue })));
const CreativeStudio = lazy(() => import('./CreativeStudio').then((m) => ({ default: m.CreativeStudio })));
const CreativeManagement = lazy(() => import('./CreativeManagement').then((m) => ({ default: m.CreativeManagement })));
const CreativeAssetLibrary = lazy(() => import('./CreativeAssetLibrary').then((m) => ({ default: m.CreativeAssetLibrary })));
const CreativeAccess = lazy(() => import('./CreativeAccess').then((m) => ({ default: m.CreativeAccess })));
const TaskRoutinesHub = lazy(() => import('./TaskRoutinesHub').then((m) => ({ default: m.TaskRoutinesHub })));
const CreativeAiAssistant = lazy(() => import('./CreativeAiAssistant').then((m) => ({ default: m.CreativeAiAssistant })));
const ContentResearchHub = lazy(() => import('./ContentResearchHub').then((m) => ({ default: m.ContentResearchHub })));
const ContentPerformanceMonitor = lazy(() =>
  import('./ContentPerformanceMonitor').then((m) => ({ default: m.ContentPerformanceMonitor })),
);

const panel = 'rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-[#111827]';
const defaultFilters: Filters = { platform: '', status: '', assignee: '', workstream: '', order: 'due_on' };
const dateFormat = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeZone: 'UTC' });
const rupiah = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 });
const date = (value: string | null) => (value ? dateFormat.format(new Date(value + 'T00:00:00Z')) : '—');

type Editor =
  | { kind: 'campaign'; row?: Campaign }
  | { kind: 'task'; row?: Task; sourceIdea?: Idea; initialPreset?: TaskPresetSeed; initialRefArticleId?: string };

type AiTab = 'score' | 'script' | 'performance' | 'render' | 'history';

const WORKSPACE_ICONS: Record<WorkspaceKey, typeof LayoutDashboard> = {
  home: LayoutDashboard,
  ideas: Lightbulb,
  production: ListTodo,
  campaigns: Megaphone,
  channels: AtSign,
  ai: Sparkles,
  team: Users,
};

const nextAction = {
  todo: { status: 'doing', label: 'Mulai' },
  doing: { status: 'review', label: 'Ajukan review' },
  review: { status: 'ready', label: 'Tandai siap' },
  ready: { status: 'done', label: 'Tandai selesai' },
} as const;

const statusColor: Record<Task['status'], string> = {
  todo: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200',
  doing: 'bg-sky-100 text-sky-800 dark:bg-sky-500/20 dark:text-sky-200',
  review: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-500/20 dark:text-indigo-200',
  ready: 'bg-teal-100 text-teal-800 dark:bg-teal-500/20 dark:text-teal-200',
  done: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200',
  blocked: 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-200',
  cancelled: 'bg-slate-100 text-slate-500 dark:bg-slate-800/80 dark:text-slate-400',
};

function InlineReferenceLinks({ urls }: { urls: string[] }) {
  const links = [...new Set(urls.map(safeOutputUrl).filter(Boolean))];
  if (!links.length) return null;
  return (
    <ul className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs">
      {links.map((url, idx) => (
        <li key={url}>
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-medium text-indigo-600 underline dark:text-indigo-400"
          >
            <span>Ref {idx + 1} · {new URL(url).hostname}</span>
            <ExternalLink size={11} aria-hidden="true" />
          </a>
        </li>
      ))}
    </ul>
  );
}

function EditorDialog({
  children,
  onClose,
  wide,
  label = 'Form pekerjaan kreatif',
}: {
  children: ReactNode;
  onClose: () => void;
  wide?: boolean;
  label?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={label}
      onClick={(event) => {
        if (event.target === ref.current && !ref.current?.querySelector('form[aria-busy="true"]')) {
          onClose();
        }
      }}
      onCancel={(event) => {
        event.preventDefault();
        if (ref.current?.querySelector('[role="dialog"]')) return;
        if (!ref.current?.querySelector('form[aria-busy="true"]')) onClose();
      }}
      className={`m-auto max-h-[92dvh] w-[calc(100%-1.5rem)] overflow-auto rounded-2xl bg-white p-0 text-slate-900 shadow-2xl dark:border dark:border-slate-700 dark:bg-[#111827] dark:text-slate-100 ${wide ? 'max-w-5xl' : 'max-w-2xl'}`}
    >
      {children}
    </dialog>
  );
}

const SHORT_FOCUS_LABELS: Record<Focus, string> = {
  all: 'Semua',
  week: 'Minggu Ini',
  today: 'Hari Ini',
  overdue: 'Terlambat',
  review: 'Review',
  ready: 'Siap Tayang',
  blocked: 'Terhambat',
  unplanned: 'Tanpa PIC',
  publish: 'Tayang Minggu Ini',
};

export default function CreativeWorkspace({
  userId,
  userName,
  canEdit,
  canRemove,
  canSwitchWorkspace,
  permissions,
}: {
  userId: string;
  userName: string;
  canEdit: boolean;
  canRemove: boolean;
  canSwitchWorkspace: boolean;
  permissions: string[];
}) {
  const location = useLocation();
  const navigate = useNavigate();
  const client = useQueryClient();
  const isOwnerRole = permissions.includes('launch.admin');

  const search = new URLSearchParams(location.search);
  const section: CreativeSection = resolveSection(search.get('section'), {
    isOwnerRole,
    mineFlag: search.get('mine') === '1',
  });
  const activeWorkspace = getWorkspaceForSection(section);
  const visibleSubTabs = getVisibleSubTabs(activeWorkspace, isOwnerRole);

  const setSection = (next: CreativeSection) => {
    const params = new URLSearchParams(location.search);
    params.set('section', next);
    navigate(location.pathname + '?' + params.toString());
  };

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCompact, setSidebarCompact] = useState(() => {
    try {
      return localStorage.getItem('creative-sidebar-compact') === 'true';
    } catch {
      return false;
    }
  });
  const [detailId, setDetailId] = useState<string | null>(null);
  const [showFilters, setShowFilters] = useState(false);
  const [taskView, setTaskView] = useState<'sheet' | 'board' | 'list'>('sheet');
  const [taskSearch, setTaskSearch] = useState('');
  const [campaignSearch, setCampaignSearch] = useState('');
  const [commandOpen, setCommandOpen] = useState(false);
  const [aiDrawerOpen, setAiDrawerOpen] = useState(false);
  const [aiDrawerTab, setAiDrawerTab] = useState<AiTab>('score');
  const [showClosedLanes, setShowClosedLanes] = useState(false);

  const openAiDrawer = (tab?: AiTab) => {
    setAiDrawerTab(
      tab ?? (section === 'accounts' ? 'performance' : section === 'work' ? 'render' : 'score'),
    );
    setAiDrawerOpen(true);
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setCommandOpen((prev) => !prev);
      } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'j') {
        event.preventDefault();
        setAiDrawerOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const [adsReview, setAdsReview] = useState('');
  const [adsActivation, setAdsActivation] = useState<string>();
  const [calendarDay, setCalendarDay] = useState(jakartaToday);
  const [navigationError, setNavigationError] = useState('');
  const [scope, setScope] = useState('all');
  const [unit, setUnit] = useState(() => {
    const value = new URLSearchParams(location.search).get('unit');
    return value && (value === 'unassigned' || isProjectId(value)) ? value : 'all';
  });
  const [filters, setFilters] = useState(() => ({
    ...defaultFilters,
    assignee: new URLSearchParams(location.search).get('mine') === '1' ? userId : '',
  }));
  const [focus, setFocus] = useState<Focus>('all');
  const [routineFilter, setRoutineFilter] = useState<'all' | 'routine' | 'once'>('all');
  const [themeFilter, setThemeFilter] = useState('');
  const [themeManagerOpen, setThemeManagerOpen] = useState(false);
  const [page, setPage] = useState(0);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [taskToRemove, setTaskToRemove] = useState<Task | null>(null);
  const [campaignToRemove, setCampaignToRemove] = useState<Campaign | null>(null);
  const [discussionCampaign, setDiscussionCampaign] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [dragOverLane, setDragOverLane] = useState<Task['status'] | null>(null);
  const [isDarkMode, setIsDarkMode] = useState(() => document.documentElement.dataset.theme === 'dark');

  useEffect(() => {
    const onThemeChange = (e: Event) => {
      const dark = (e as CustomEvent<{ dark?: boolean }>).detail?.dark;
      if (typeof dark === 'boolean') setIsDarkMode(dark);
    };
    window.addEventListener('gg-theme-change', onThemeChange);
    return () => window.removeEventListener('gg-theme-change', onThemeChange);
  }, []);

  const setAppTheme = (mode: 'light' | 'dark') => {
    window.dispatchEvent(new CustomEvent('gg-theme-request', { detail: { theme: mode } }));
  };

  const prefix = ['creative', userId];
  const notif = useWorkspaceNotifications(userId, { scope: 'creative' });

  // Deep-link dari PATEN ("Buat Tugas Konten dari Artikel Ini") -> buka form tugas dengan referensi artikel opsional
  useEffect(() => {
    if (!canEdit) return;
    const params = new URLSearchParams(location.search);
    const refArt = params.get('newTaskArticle')?.trim();
    if (!refArt) return;
    setEditor({ kind: 'task', initialRefArticleId: refArt });
    params.delete('newTaskArticle');
    const clean = params.toString();
    navigate(clean ? `/launch/app/creative?${clean}` : '/launch/app/creative', { replace: true });
  }, [canEdit, location.search, navigate]);
  const units = useWorkspaceUnits();
  const themesQuery = useContentThemes(unit);
  const contentThemes = themesQuery.data ?? [];
  const unitName = (id?: string | null) =>
    id ? units.data?.find((row) => row.id === id)?.name ?? 'Unit bisnis' : 'Belum ditetapkan';
  const defaultUnit = unit !== 'all' && unit !== 'unassigned' ? unit : undefined;
  const today = jakartaToday();
  const { monday, nextMonday } = mondayWeek(today);
  const sunday = new Date(Date.parse(nextMonday + 'T00:00:00Z') - 86_400_000).toISOString().slice(0, 10);

  const campaignQuery = useInfiniteQuery({
    enabled: !['ideas', 'accounts', 'access', 'ai'].includes(section) || !!editor,
    queryKey: [...prefix, 'campaigns', unit],
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) => campaigns(pageParam, signal, unit),
    getNextPageParam: (last, _, lastPage) => (last.length > PAGE_SIZE ? lastPage + 1 : undefined),
  });
  const campaignList = campaignQuery.data?.pages.flatMap((rows) => rows.slice(0, PAGE_SIZE)) ?? [];
  const currentCampaign = campaignList.find((c) => c.id === scope);
  const campaignId = scope === 'standalone' ? null : scope;

  const teamQuery = useQuery({
    enabled: ['work', 'campaigns', 'ads', 'team', 'accounts'].includes(section) || !!editor,
    queryKey: [...prefix, 'team'],
    queryFn: ({ signal }) => team(signal),
    staleTime: 10 * 60_000,
  });
  const members = teamQuery.data ?? [];
  const names = useMemo(() => new Map(members.map((m) => [m.id, m.full_name])), [members]);
  const person = (id: string | null) => (id ? names.get(id) ?? 'PIC tidak tersedia' : 'Belum ditugaskan');

  const taskQuery = useQuery({
    enabled: section === 'work' && taskView !== 'board',
    queryKey: [...prefix, 'tasks', unit, campaignId, filters, page, focus, today],
    queryFn: ({ signal }) => tasks(campaignId, filters, page, signal, focus, today, unit),
    placeholderData: keepPreviousData,
  });

  const boardQuery = useQuery({
    enabled: section === 'work' && taskView === 'board',
    queryKey: [...prefix, 'tasks', 'board', unit, scope, filters, page, focus, today],
    queryFn: ({ signal }) => boardTasks(scope, unit, filters, focus, today, page, signal),
    placeholderData: keepPreviousData,
  });

  const visibleQuery = taskView === 'board' ? boardQuery : taskQuery;

  const summaryQuery = useQuery({
    enabled: section === 'overview' || section === 'inbox' || section === 'analytics',
    queryKey: [...prefix, 'summary', unit, campaignId, today],
    queryFn: ({ signal }) => summary(campaignId, today, signal, unit),
    placeholderData: keepPreviousData,
  });
  const counts = summaryQuery.data;

  const group = section === 'team' ? 'team' : 'campaign';
  const performanceScope = group === 'team' ? scope : 'all';
  const performance = useQuery({
    enabled: section === 'team' || section === 'campaigns',
    queryKey: [...prefix, 'workload', group, unit, performanceScope, today],
    queryFn: ({ signal }) => workload(group, unit, performanceScope, today, signal),
    placeholderData: keepPreviousData,
  });
  const campaignStats = new Map(performance.data?.map((item) => [item.subject_id, item]));

  const adsScope = scope === 'standalone' ? 'all' : scope;
  const channels = useQuery({
    enabled: section === 'ads' || (['overview', 'inbox', 'analytics'].includes(section) && scope !== 'standalone'),
    queryKey: [...prefix, 'channel-summary', unit, adsScope, today],
    queryFn: ({ signal }) => channelSummary(unit, adsScope, today, signal),
  });
  const overdueEvaluations = channels.data?.reduce((sum, row) => sum + Number(row.overdue), 0) ?? 0;
  const pendingEvaluations = channels.data?.reduce((sum, row) => sum + Number(row.pending_review), 0) ?? 0;

  const loading =
    campaignQuery.isFetching ||
    visibleQuery.isFetching ||
    summaryQuery.isFetching ||
    teamQuery.isFetching ||
    performance.isFetching ||
    channels.isFetching;

  const error =
    (!['ideas', 'accounts', 'access', 'ai'].includes(section) || editor ? campaignQuery.error : null) ||
    (section === 'work' ? visibleQuery.error : null) ||
    (['overview', 'inbox', 'analytics'].includes(section) ? summaryQuery.error : null) ||
    (['work', 'campaigns', 'ads', 'team', 'accounts'].includes(section) || editor ? teamQuery.error : null);

  const changeScope = (next: string) => {
    setScope(next);
    setPage(0);
    setEditor(null);
    setNotice('');
    setDiscussionCampaign(null);
  };
  const changeFilter = (values: Partial<Filters>) => {
    setFilters((current) => ({ ...current, ...values }));
    setPage(0);
  };
  const chooseFocus = (next: Focus, resetFilters = false) => {
    setFocus(next);
    setPage(0);
    setFilters((current) => ({
      ...(resetFilters ? defaultFilters : current),
      status: '',
      order: next === 'publish' ? 'publish_on' : 'due_on',
    }));
  };
  const openFocus = (next: Focus) => {
    chooseFocus(next, true);
    setSection('work');
  };
  const openSection = (next: CreativeSection, review = '') => {
    if (next === 'ads') {
      setAdsReview(review);
      setAdsActivation(undefined);
      if (scope === 'standalone') changeScope('all');
    }
    setSection(next);
    setMobileMenuOpen(false);
    setNotice('');
    setNavigationError('');
  };

  const openCalendarEvent = async (event: CalendarEvent) => {
    setNavigationError('');
    if (event.kind === 'evaluation') {
      openSection('ads');
      setAdsActivation(event.item_id);
      return;
    }
    try {
      setDetailId(event.kind === 'published' ? await publicationTaskId(event.item_id) : event.item_id);
    } catch (reason) {
      setNavigationError(errorText(reason));
    }
  };

  const openEditor = (next: Editor) => {
    setEditor(next);
    setNotice('');
  };

  const refresh = () => {
    void client.invalidateQueries({ queryKey: prefix });
    void client.invalidateQueries({ queryKey: ['creative-copy-library'] });
    void notif.refetch();
  };

  const workspaceBadge = (wsKey: WorkspaceKey): { count: number; tone: 'rose' | 'amber' | 'indigo' } => {
    const b = notif.creativeBadges;
    if (!b) return { count: 0, tone: 'indigo' };
    switch (wsKey) {
      case 'home': {
        const urgent = (counts ? counts.overdue + counts.blocked + counts.review : b.overview + b.decisions);
        return { count: urgent, tone: 'rose' };
      }
      case 'ideas':
        return { count: b.ideas, tone: 'amber' };
      case 'production':
        return { count: b.work, tone: 'indigo' };
      case 'campaigns':
        return { count: pendingEvaluations || b.ads, tone: overdueEvaluations > 0 ? 'rose' : 'indigo' };
      default:
        return { count: 0, tone: 'indigo' };
    }
  };

  const taskChanged = () => {
    for (const key of ['tasks', 'task-detail', 'task-events', 'publications', 'summary', 'calendar', 'ideas', 'workload']) {
      void client.invalidateQueries({ queryKey: [...prefix, key] });
    }
    void client.invalidateQueries({ queryKey: ['business-execution', userId] });
  };

  const saved = () => {
    setEditor(null);
    setNotice('Perubahan tersimpan.');
    taskChanged();
    if (editor?.kind === 'campaign') {
      void client.invalidateQueries({ queryKey: [...prefix, 'campaigns'] });
      void client.invalidateQueries({ queryKey: [...prefix, 'activations'] });
      void client.invalidateQueries({ queryKey: [...prefix, 'channel-summary'] });
    }
  };

  const quickUpdate = useMutation({
    mutationFn: ({ task, status }: { task: Task; status: Exclude<Task['status'], 'blocked'> }) =>
      advanceTask(task, status),
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: [...prefix, 'tasks'] }),
        client.invalidateQueries({ queryKey: [...prefix, 'summary'] }),
        client.invalidateQueries({ queryKey: [...prefix, 'workload'] }),
        client.invalidateQueries({ queryKey: [...prefix, 'calendar'] }),
        client.invalidateQueries({ queryKey: [...prefix, 'task-detail'] }),
      ]);
      setNotice('Progres tersimpan.');
    },
  });

  const removal = useMutation({
    mutationFn: removeTask,
    onSuccess: () => {
      setTaskToRemove(null);
      setPage(0);
      setNotice('Tugas dihapus dari daftar.');
      refresh();
    },
  });

  const campaignRemoval = useMutation({
    mutationFn: (id: string) => deleteCampaign(id),
    onSuccess: () => {
      setCampaignToRemove(null);
      if (scope === campaignToRemove?.id) setScope('all');
      setNotice('Kampanye berhasil dihapus.');
      refresh();
    },
  });

  const purgeDemo = useMutation({
    mutationFn: purgeCreativeDemoData,
    onSuccess: (res) => {
      setPage(0);
      setNotice(`Data demo dibersihkan (${res.removedTasks} tugas, ${res.removedIdeas} ide, ${res.removedCampaigns} kampanye).`);
      refresh();
    },
  });

  // Scoped per-table Realtime invalidation with 1500ms debounce (hemat egress Supabase Free)
  useEffect(() => {
    if (!userId || typeof supabase.channel !== 'function') return;
    const timers = new Map<string, ReturnType<typeof setTimeout>>();
    const debounceInvalidate = (bucket: string, keys: Array<readonly unknown[]>) => {
      const existing = timers.get(bucket);
      if (existing) clearTimeout(existing);
      timers.set(
        bucket,
        setTimeout(() => {
          for (const k of keys) {
            void client.invalidateQueries({ queryKey: k });
          }
          timers.delete(bucket);
        }, 1500),
      );
    };

    const channel = supabase
      .channel(`creative-scoped-${userId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'creative_tasks' }, () => {
        debounceInvalidate('tasks', [
          ['creative', userId, 'tasks'],
          ['creative', userId, 'summary'],
          ['creative', userId, 'calendar'],
          ['creative', 'routines-hub'],
        ]);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'creative_ideas' }, () => {
        debounceInvalidate('ideas', [['creative', userId, 'ideas']]);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'creative_campaigns' }, () => {
        debounceInvalidate('campaigns', [['creative', userId, 'campaigns']]);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'creative_publications' }, () => {
        debounceInvalidate('pubs', [
          ['creative', userId, 'publications'],
          ['creative', userId, 'calendar'],
        ]);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'creative_channel_activations' }, () => {
        debounceInvalidate('ads', [
          ['creative', userId, 'activations'],
          ['creative', userId, 'channel-summary'],
        ]);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'creative_copy_library' }, () => {
        debounceInvalidate('copy', [['creative-copy-library']]);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'creative_render_jobs' }, () => {
        debounceInvalidate('render', [['creative', 'render-jobs']]);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'creative_content_themes' }, () => {
        debounceInvalidate('themes', [['creative', 'content-themes']]);
      })
      .subscribe();

    return () => {
      timers.forEach((t) => clearTimeout(t));
      timers.clear();
      void supabase.removeChannel(channel);
    };
  }, [client, userId]);

  const matchTaskFilter = (row: Task) => {
    const isRoutine = Boolean(row.routine_mode && row.routine_mode !== 'once');
    if (routineFilter === 'routine' && !isRoutine) return false;
    if (routineFilter === 'once' && isRoutine) return false;
    if (themeFilter) {
      const rowTheme = (row.content_theme ?? '').trim().toLowerCase();
      if (themeFilter === '__none__' && rowTheme) return false;
      if (themeFilter !== '__none__' && rowTheme !== themeFilter.toLowerCase()) return false;
    }
    const q = taskSearch.trim().toLowerCase();
    if (q) {
      const titleMatch = row.title.toLowerCase().includes(q);
      const briefMatch = (row.brief ?? '').toLowerCase().includes(q);
      const themeMatch = (row.content_theme ?? '').toLowerCase().includes(q);
      const assigneeMatch = row.assignee_id ? person(row.assignee_id).toLowerCase().includes(q) : false;
      if (!titleMatch && !briefMatch && !themeMatch && !assigneeMatch) return false;
    }
    return true;
  };

  const tasksOnPage = (taskQuery.data?.slice(0, PAGE_SIZE) ?? []).filter(matchTaskFilter);
  const boardStatuses: Task['status'][] = showClosedLanes
    ? ['todo', 'doing', 'review', 'ready', 'blocked', 'done', 'cancelled']
    : ['todo', 'doing', 'review', 'ready', 'blocked'];

  const taskGroups =
    taskView === 'board'
      ? boardStatuses.map((status) => {
          const lane = boardQuery.data?.find((row) => row.stage === status);
          const filteredRows = (lane?.items ?? []).filter(matchTaskFilter);
          return {
            status,
            rows: filteredRows,
            total:
              routineFilter === 'all' && !taskSearch.trim() && !themeFilter
                ? Number(lane?.total ?? 0)
                : filteredRows.length,
          };
        })
      : [{ status: null, rows: tasksOnPage, total: tasksOnPage.length }];

  const hasDemoItems =
    taskGroups.some((g) => g.rows.some((r) => isDemoText(r.title))) ||
    campaignList.some((c) => isDemoText(c.name));
  const hasNextTasks =
    taskView === 'board'
      ? taskGroups.some((g) => g.total > (page + 1) * BOARD_PAGE_SIZE)
      : (taskQuery.data?.length ?? 0) > PAGE_SIZE;

  const highlights = (
    currentCampaign
      ? [currentCampaign]
      : [...campaignList]
          .filter((item) => item.status === 'active' || item.status === 'planned')
          .sort(
            (a, b) =>
              Number(b.status === 'active') - Number(a.status === 'active') ||
              (a.ends_on ?? '9999-12-31').localeCompare(b.ends_on ?? '9999-12-31'),
          )
  ).slice(0, 3);

  const showCampaignScope = !['campaigns', 'accounts', 'monitor', 'ideas', 'research', 'access', 'ai'].includes(section);
  const mainWorkspaces = WORKSPACES.filter((ws) => !ws.footer);
  const footerWorkspaces = WORKSPACES.filter((ws) => ws.footer);

  const renderSidebarContent = (compact: boolean) => (
    <div className="flex h-full flex-col justify-between gap-4 p-3">
      <div className="space-y-4">
        {/* Brand + Collapse */}
        <div className={`flex items-center ${compact ? 'flex-col gap-2' : 'justify-between gap-2'} px-1`}>
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-indigo-600 text-xs font-extrabold text-white">
              MP
            </span>
            {!compact && (
              <div className="min-w-0">
                <strong className="block truncate text-sm font-bold text-slate-900 dark:text-white">MIX-PRO</strong>
                <span className="block truncate text-[11px] text-slate-500 dark:text-slate-400">Creative Hub</span>
              </div>
            )}
          </div>
          <button
            type="button"
            className="hidden h-7 w-7 place-items-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white lg:grid"
            aria-label={compact ? 'Perluas sidebar' : 'Ciutkan sidebar'}
            title={compact ? 'Perluas sidebar' : 'Ciutkan sidebar'}
            onClick={() => {
              const next = !sidebarCompact;
              setSidebarCompact(next);
              try {
                localStorage.setItem('creative-sidebar-compact', String(next));
              } catch {
                /* ignore */
              }
            }}
          >
            {compact ? <PanelLeftOpen size={15} /> : <PanelLeftClose size={15} />}
          </button>
        </div>

        {/* Unit Bisnis Switcher inside Sidebar */}
        {!compact && (
          <div className="px-0.5">
            <label className="block">
              <span className="mb-1 block px-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Unit Bisnis
              </span>
              <select
                className={`${field} !h-8 !py-1 !px-2.5 !text-xs font-semibold`}
                aria-label="Unit bisnis"
                value={unit}
                onChange={(event) => {
                  setUnit(event.target.value);
                  changeScope('all');
                }}
              >
                <option value="all">Semua unit bisnis</option>
                <option value="unassigned">Belum ditetapkan</option>
                {defaultUnit && !units.data?.some((row) => row.id === defaultUnit) && (
                  <option value={defaultUnit}>Unit terpilih</option>
                )}
                {units.data?.map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.name} · {unitSectors[row.sector]}
                    {row.is_active ? '' : ' (arsip)'}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}

        {/* 6 Main Workspaces */}
        <nav aria-label="Menu Creative Hub" className="space-y-1">
          {mainWorkspaces.map((ws) => {
            const Icon = WORKSPACE_ICONS[ws.key];
            const isCurrent = activeWorkspace.key === ws.key;
            const badge = workspaceBadge(ws.key);
            const badgeClass =
              badge.tone === 'rose'
                ? 'bg-rose-500 text-white'
                : badge.tone === 'amber'
                  ? 'bg-amber-500 text-white'
                  : 'bg-indigo-600 text-white';
            return (
              <button
                key={ws.key}
                type="button"
                aria-current={isCurrent ? 'page' : undefined}
                title={ws.label}
                onClick={() => openSection(ws.defaultSection)}
                className={`ch-nav-item relative ${compact ? 'justify-center !px-0' : ''}`}
              >
                <Icon size={16} className="shrink-0" />
                {!compact && <span className="min-w-0 flex-1 truncate text-left">{ws.label}</span>}
                {badge.count > 0 && (
                  <span
                    className={`inline-flex h-4 min-w-[18px] items-center justify-center rounded-full px-1 font-mono text-[10px] font-bold ${badgeClass} ${
                      compact ? 'absolute right-1 top-0.5' : ''
                    }`}
                  >
                    {badge.count > 99 ? '99+' : badge.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Footer: Tim & Akses + Theme + Workspace Switcher + Account */}
      <div className="space-y-2 border-t border-slate-200 pt-3 dark:border-slate-800">
        {footerWorkspaces.map((ws) => {
          const Icon = WORKSPACE_ICONS[ws.key];
          const isCurrent = activeWorkspace.key === ws.key;
          return (
            <button
              key={ws.key}
              type="button"
              aria-current={isCurrent ? 'page' : undefined}
              title={ws.label}
              onClick={() => openSection(ws.defaultSection)}
              className={`ch-nav-item ${compact ? 'justify-center !px-0' : ''}`}
            >
              <Icon size={16} className="shrink-0" />
              {!compact && <span className="min-w-0 flex-1 truncate text-left">{ws.label}</span>}
            </button>
          );
        })}

        <div
          className={`grid gap-1 rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800/80 ${compact ? 'grid-cols-1' : 'grid-cols-2'}`}
          role="group"
          aria-label="Mode tampilan"
        >
          <button
            type="button"
            onClick={() => setAppTheme('light')}
            aria-pressed={!isDarkMode}
            title="Mode Terang"
            className={`inline-flex items-center justify-center gap-1 rounded-md py-1 text-[11px] font-semibold transition-colors ${
              !isDarkMode
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            <Sun size={13} className={!isDarkMode ? 'text-amber-500' : ''} />
            {!compact && <span>Terang</span>}
          </button>
          <button
            type="button"
            onClick={() => setAppTheme('dark')}
            aria-pressed={isDarkMode}
            title="Mode Gelap"
            className={`inline-flex items-center justify-center gap-1 rounded-md py-1 text-[11px] font-semibold transition-colors ${
              isDarkMode
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-500 hover:text-slate-900'
            }`}
          >
            <Moon size={13} />
            {!compact && <span>Gelap</span>}
          </button>
        </div>

        {!compact && canSwitchWorkspace && (
          <Link
            to="/launch/app"
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <ArrowLeft size={14} />
            <span>Pindah ke PATEN</span>
          </Link>
        )}

        {!compact && (
          <AccountSignOut
            name={userName}
            className="flex w-full items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-200 dark:hover:bg-slate-800"
          />
        )}
      </div>
    </div>
  );

  return (
    <main className="creative-shell text-slate-900 dark:text-slate-100">
      <div className="ch-layout" data-compact={sidebarCompact}>
        {/* Desktop Sidebar */}
        <aside className="ch-sidebar hidden lg:block">{renderSidebarContent(sidebarCompact)}</aside>

        {/* Mobile Drawer Sidebar */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true" aria-label="Navigasi">
            <div className="fixed inset-0 bg-slate-950/50" onClick={() => setMobileMenuOpen(false)} />
            <aside className="relative z-10 h-full w-64 bg-white shadow-xl dark:bg-[#111827]">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Tutup menu"
                className="absolute right-2.5 top-2.5 grid h-7 w-7 place-items-center rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X size={15} />
              </button>
              {renderSidebarContent(false)}
            </aside>
          </div>
        )}

        {/* Right Main Content Column */}
        <div className="flex min-w-0 flex-col">
          {/* Rigid 52px Single-Row Topbar + Dedicated <xl Subtab Strip */}
          <header className="ch-topbar">
            <div className="flex h-[52px] flex-nowrap items-center justify-between gap-2 px-3 sm:px-5">
              <div className="flex min-w-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(true)}
                  aria-label="Buka navigasi"
                  className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 lg:hidden"
                >
                  <Menu size={16} />
                </button>
                <h1 className="truncate text-sm font-bold text-slate-900 dark:text-white sm:text-base">
                  {activeWorkspace.label}
                </h1>

                {visibleSubTabs.length > 1 && (
                  <div className="ch-subtabs ml-1 hidden border-l border-slate-200 pl-2.5 dark:border-slate-800 xl:flex" role="tablist">
                    {visibleSubTabs.map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={section === tab.id}
                        onClick={() => openSection(tab.id)}
                        className="ch-subtab"
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setCommandOpen(true)}
                  title="Cari cepat (Ctrl+K)"
                  aria-label="Cari cepat"
                  className={`${button} !h-8 !w-8 !p-0 md:!w-auto md:!px-2.5 !text-xs`}
                >
                  <Command size={14} />
                  <span className="hidden md:inline">Cari</span>
                  <kbd className="hidden rounded bg-slate-100 px-1 py-0.5 font-mono text-[10px] text-slate-500 dark:bg-slate-700 dark:text-slate-300 lg:inline">
                    ⌘K
                  </kbd>
                </button>

                {section !== 'ai' && (
                  <button
                    type="button"
                    onClick={() => openAiDrawer()}
                    title="Quick AI Gemini & Telegram (Ctrl+J)"
                    aria-label="Buka AI Gemini"
                    className={`${aiDrawerOpen ? primary : button} !h-8 !w-8 !p-0 sm:!w-auto sm:!px-2.5 !text-xs`}
                  >
                    <Sparkles size={14} />
                    <span className="hidden sm:inline">AI</span>
                  </button>
                )}

                <NotificationBell
                  items={notif.items}
                  activeAlarms={notif.activeAlarms}
                  snoozedAlarms={notif.snoozedAlarms}
                  countsByCategory={notif.countsByCategory}
                  countsBySeverity={notif.countsBySeverity}
                  isUnread={notif.isUnread}
                  onMarkAsRead={notif.markAsRead}
                  onMarkAllAsRead={notif.markAllAsRead}
                  onSnooze={notif.snoozeItem}
                  onUnsnoozeAll={notif.unsnoozeAll}
                  onDismiss={notif.dismissItem}
                  alarmPrefs={notif.alarmPrefs}
                  onUpdateAlarmPrefs={notif.updateAlarmPrefs}
                  browserPermission={notif.browserPermission}
                  onRequestBrowserPermission={notif.requestBrowserPermission}
                  onTestAlarmSound={notif.testAlarmSound}
                  canEscalate={canEdit}
                  businessUnitId={defaultUnit ?? null}
                  workspaceScope={notif.activeScope}
                  onChangeWorkspaceScope={notif.setActiveScope}
                  canViewAllWorkspaces={canSwitchWorkspace}
                  currentWorkspace="creative"
                  onRefresh={() => void notif.refetch()}
                  onSelectNotification={(item) => {
                    if (item.workspace === 'launch') {
                      if (!canSwitchWorkspace) return;
                      if (item.articleId && item.targetSection === 'discussion') {
                        navigate(`/launch/app/projects/${encodeURIComponent(item.articleId)}?view=discussion`);
                      } else if (item.targetSection) {
                        navigate(`/launch/app/${item.targetSection}`);
                      } else {
                        navigate('/launch/app/today');
                      }
                      return;
                    }
                    if (item.taskId) {
                      setDetailId(item.taskId);
                      return;
                    }
                    if (item.campaignId) {
                      openSection('campaigns');
                      setDiscussionCampaign(item.campaignId);
                      return;
                    }
                    if (item.targetSection === 'ads' && item.targetId) {
                      openSection('ads');
                      setAdsActivation(item.targetId);
                      return;
                    }
                    if (item.targetSection) {
                      openSection(resolveSection(item.targetSection, { isOwnerRole }));
                    }
                  }}
                />

                <button
                  type="button"
                  className={`${button} hidden !h-8 !w-8 !p-0 sm:inline-flex`}
                  disabled={loading}
                  onClick={refresh}
                  title="Segarkan data"
                  aria-label="Segarkan data"
                >
                  <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
                </button>

                {canEdit && section === 'campaigns' && (
                  <button
                    className={`${primary} !h-8 !px-2.5 sm:!px-3 !text-xs`}
                    onClick={() => openEditor({ kind: 'campaign' })}
                  >
                    <Plus size={14} />
                    <span className="hidden sm:inline">Kampanye</span>
                  </button>
                )}
                {canEdit && (section === 'overview' || section === 'work') && (
                  <button
                    className={`${primary} !h-8 !px-2.5 sm:!px-3 !text-xs`}
                    disabled={currentCampaign?.status === 'archived'}
                    onClick={() => openEditor({ kind: 'task' })}
                  >
                    <Plus size={14} />
                    <span className="hidden sm:inline">Tugas Baru</span>
                  </button>
                )}
              </div>
            </div>

            {visibleSubTabs.length > 1 && (
              <div
                className="ch-subtabs flex h-[40px] flex-nowrap items-center gap-1 border-t border-slate-100 px-3 sm:px-5 dark:border-slate-800/80 xl:hidden"
                role="tablist"
              >
                {visibleSubTabs.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={section === tab.id}
                    onClick={() => openSection(tab.id)}
                    className="ch-subtab"
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            )}
          </header>

          {/* Content Container */}
          <div className="mx-auto w-full max-w-[1440px] flex-1 space-y-4 p-3 pb-24 sm:p-5 sm:pb-24 lg:pb-6">
            {(canRemove || canEdit) && hasDemoItems && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2 text-xs text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
                <span>Ditemukan data contoh [DEMO] di ruang kerja ini.</span>
                <button
                  type="button"
                  className="rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-rose-700 disabled:opacity-50"
                  disabled={purgeDemo.isPending}
                  onClick={() => {
                    if (confirm('Bersihkan seluruh tugas, ide, dan kampanye [DEMO] dari ruang kerja?')) {
                      purgeDemo.mutate();
                    }
                  }}
                >
                  {purgeDemo.isPending ? 'Membersihkan…' : 'Hapus Semua Demo'}
                </button>
              </div>
            )}
            {units.isError && (
              <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">
                Daftar unit bisnis belum dapat dimuat.
              </p>
            )}
            {!canEdit && section !== 'access' && (
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Mode lihat saja · {SECTION_DESCRIPTIONS[section]}
              </p>
            )}
            {error && (
              <p
                className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-300"
                role="alert"
              >
                Data belum dapat dimuat: {errorText(error)}
              </p>
            )}
            {navigationError && (
              <p className="rounded-xl bg-rose-50 p-3 text-sm text-rose-800 dark:bg-rose-500/10 dark:text-rose-300" role="alert">
                {navigationError}
              </p>
            )}
            {notice && (
              <p
                className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-700 dark:border-indigo-500/30 dark:bg-indigo-500/15 dark:text-indigo-300"
                role="status"
              >
                {notice}
              </p>
            )}

            {/* WORKSPACE: AI & RENDER HUB (Full-Page) */}
            {section === 'ai' && (
              <Suspense fallback={<TableSkeleton rows={6} />}>
                <CreativeAiAssistant
                  unit={unit}
                  canEdit={canEdit}
                  initialTab="score"
                  onIdeaSaved={() => {
                    void client.invalidateQueries({ queryKey: ['creative', userId, 'ideas'] });
                  }}
                  onClose={() => openSection('overview')}
                />
              </Suspense>
            )}

            {/* WORKSPACE: ACCESS */}
            {section === 'access' && (
              <Suspense fallback={<TableSkeleton rows={5} />}>
                <CreativeAccess permissions={permissions} userName={userName} userId={userId} />
              </Suspense>
            )}

            {/* WORKSPACE: ANALYTICS */}
            {section === 'analytics' && (
              <Suspense fallback={<OverviewSkeleton />}>
                <CreativeManagement
                  mode="analytics"
                  counts={counts}
                  channels={scope === 'standalone' ? undefined : channels.data}
                  standalone={scope === 'standalone'}
                  pending={summaryQuery.isPending || (scope !== 'standalone' && channels.isPending)}
                  error={summaryQuery.error ?? (scope === 'standalone' ? null : channels.error)}
                  onFocus={openFocus}
                  onAds={() => openSection('ads')}
                />
              </Suspense>
            )}

            {/* WORKSPACE: ASSETS */}
            {section === 'assets' && (
              <Suspense fallback={<TableSkeleton rows={6} />}>
                <CreativeAssetLibrary userId={userId} unit={unit} scope={scope} onTask={setDetailId} />
              </Suspense>
            )}

            {/* WORKSPACE: DECISIONS */}
            {section === 'decisions' && (
              <Suspense fallback={<TableSkeleton rows={5} />}>
                <CreativeDecisionQueue userId={userId} unit={unit} scope={scope} onTask={setDetailId} />
              </Suspense>
            )}

            {/* WORKSPACE: ROUTINES */}
            {section === 'routines' && (
              <Suspense fallback={<TableSkeleton rows={6} />}>
                <TaskRoutinesHub
                  unit={unit}
                  campaignId={campaignId}
                  canEdit={canEdit}
                  canRemove={canRemove}
                  unitName={unitName}
                  person={person}
                  onOpen={setDetailId}
                  onEdit={(row) => openEditor({ kind: 'task', row })}
                  onCreateTask={(initialPreset) => openEditor({ kind: 'task', initialPreset })}
                />
              </Suspense>
            )}

            {/* WORKSPACE: STUDIO */}
            {section === 'studio' && (
              <Suspense fallback={<TableSkeleton rows={6} />}>
                <CreativeStudio
                  userId={userId}
                  unit={unit}
                  campaign={campaignId}
                  canEdit={canEdit}
                  onOpen={setDetailId}
                  onEdit={(row) => openEditor({ kind: 'task', row })}
                />
              </Suspense>
            )}

            {/* WORKSPACE: IDEAS */}
            {section === 'ideas' && (
              <Suspense fallback={<TableSkeleton rows={6} />}>
                <IdeaBank
                  unit={unit}
                  userId={userId}
                  canEdit={canEdit}
                  onOpenAi={openAiDrawer}
                  onConvert={(sourceIdea) => {
                    openEditor({ kind: 'task', sourceIdea });
                    setSection('work');
                    window.scrollTo({ top: 0 });
                  }}
                />
              </Suspense>
            )}

            {/* WORKSPACE: CONTENT RESEARCH & THEME BLUEPRINTS */}
            {section === 'research' && (
              <Suspense fallback={<TableSkeleton rows={6} />}>
                <ContentResearchHub
                  unit={unit}
                  userId={userId}
                  canEdit={canEdit}
                  onConvertToTask={(sourceIdea) => {
                    openEditor({ kind: 'task', sourceIdea });
                    setSection('work');
                    window.scrollTo({ top: 0 });
                  }}
                />
              </Suspense>
            )}

            {/* WORKSPACE: CONTENT PERFORMANCE MONITOR (3H/6H AUTO-REFRESH + TELEGRAM) */}
            {section === 'monitor' && (
              <Suspense fallback={<OverviewSkeleton />}>
                <ContentPerformanceMonitor userId={userId} unit={unit} canEdit={canEdit} />
              </Suspense>
            )}

            {/* WORKSPACE: OVERVIEW */}
            {section === 'overview' && (
              <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(340px,0.75fr)]">
                <div className="min-w-0 space-y-4">
                  {counts ? (
                    <CreativeOverview
                      counts={counts}
                      period={date(monday) + ' – ' + date(sunday)}
                      onFocus={openFocus}
                    />
                  ) : (
                    <OverviewSkeleton />
                  )}

                  <div className={panel + ' flex flex-wrap items-center gap-2'} aria-label="Pintasan eksekusi">
                    <button
                      className={primary}
                      onClick={() => {
                        chooseFocus('all', true);
                        changeFilter({ assignee: userId });
                        openSection('work');
                      }}
                    >
                      Tugas saya
                    </button>
                    <button type="button" className={button} onClick={() => openSection('decisions')}>
                      Review &amp; ACC
                    </button>
                    <button type="button" className={button} onClick={() => openSection('accounts')}>
                      Multi-Akun &amp; Sync
                    </button>
                    <button type="button" className={button} onClick={() => openAiDrawer('performance')}>
                      <Sparkles size={13} /> Analisa AI Gemini
                    </button>
                  </div>

                  {highlights.length > 0 && (
                    <section className={panel + ' space-y-2.5'} aria-label="Sorotan kampanye">
                      <div className="flex items-center justify-between gap-2">
                        <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">Sorotan kampanye</h2>
                        <button
                          type="button"
                          className="text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                          onClick={() => openSection('campaigns')}
                        >
                          Lihat semua
                        </button>
                      </div>
                      <div className="space-y-1.5">
                        {highlights.map((campaign) => (
                          <button
                            type="button"
                            key={campaign.id}
                            onClick={() => {
                              changeScope(campaign.id);
                              openFocus('all');
                            }}
                            className="flex w-full items-center justify-between gap-2 rounded-lg border border-slate-200 p-3 text-left transition-colors hover:border-indigo-300 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/60"
                          >
                            <span className="min-w-0">
                              <span className="block truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                                {campaign.name}
                              </span>
                              <span className="text-xs text-slate-500 dark:text-slate-400">
                                {unitName(campaign.business_unit_id)} · {campaignStatuses[campaign.status]} ·{' '}
                                {campaign.ends_on ? 'Sampai ' + date(campaign.ends_on) : 'Tanpa tanggal akhir'}
                              </span>
                            </span>
                            <ArrowRight size={15} className="shrink-0 text-slate-400" />
                          </button>
                        ))}
                      </div>
                    </section>
                  )}

                  {scope !== 'standalone' && (
                    <section className={panel + ' flex flex-wrap items-center justify-between gap-3'} aria-label="Pengingat evaluasi">
                      <div>
                        <h2 className="flex items-center gap-2 text-sm font-bold">
                          <Bell size={15} /> Pengingat evaluasi kanal
                        </h2>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                          {channels.isPending
                            ? 'Memuat pengingat…'
                            : channels.isError
                              ? 'Pengingat belum dapat dimuat.'
                              : `${pendingEvaluations} perlu dievaluasi dalam 7 hari ke depan (${overdueEvaluations} terlambat).`}
                        </p>
                      </div>
                      <button
                        className={button}
                        onClick={() => openSection('ads', overdueEvaluations ? 'overdue' : 'open')}
                      >
                        Buka evaluasi
                      </button>
                    </section>
                  )}
                </div>

                <Suspense fallback={<TableSkeleton rows={5} />}>
                  <CreativeCalendar
                    userId={userId}
                    unit={unit}
                    scope={scope}
                    today={today}
                    selected={calendarDay}
                    onSelect={setCalendarDay}
                    onOpenCalendar={() => openSection('calendar')}
                    onEvent={openCalendarEvent}
                  />
                </Suspense>
              </div>
            )}

            {/* WORKSPACE: CAMPAIGNS */}
            {section === 'campaigns' && (
              <section className="space-y-3" aria-label="Daftar kampanye">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">Portofolio kampanye</h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Target tugas, PIC, anggaran, dan aksi berikutnya per kampanye.
                    </p>
                  </div>
                  <div className="relative min-w-[200px]">
                    <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="search"
                      value={campaignSearch}
                      onChange={(e) => setCampaignSearch(e.target.value)}
                      placeholder="Cari kampanye…"
                      aria-label="Cari kampanye"
                      className={`${field} !h-8 !pl-8 !pr-3 !py-1 !text-xs`}
                    />
                  </div>
                </div>
                {campaignQuery.isPending && <TableSkeleton rows={4} />}
                {campaignQuery.isSuccess && !campaignList.length && (
                  <p className={panel + ' text-sm text-slate-500 dark:text-slate-400'}>
                    Belum ada kampanye pada unit ini.
                  </p>
                )}
                <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                  {campaignList
                    .filter(
                      (c) =>
                        !campaignSearch.trim() ||
                        `${c.name} ${c.objective}`.toLowerCase().includes(campaignSearch.trim().toLowerCase()),
                    )
                    .map((campaign) => (
                      <article key={campaign.id} className={panel + ' min-w-0 space-y-3'}>
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <h3 className="min-w-0 break-words font-bold text-slate-900 dark:text-slate-100">
                            {campaign.name}
                          </h3>
                          <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">
                            {campaignStatuses[campaign.status]}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {unitName(campaign.business_unit_id)} · PIC: {person(campaign.owner_id)}
                        </p>
                        <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                          {date(campaign.starts_on)} – {date(campaign.ends_on)}
                        </p>
                        {performance.data && (
                          <WeeklyProgress
                            stats={
                              campaignStats.get(campaign.id) ?? {
                                subject_id: campaign.id,
                                week_done: 0,
                                week_target: 0,
                                open_count: 0,
                                review_count: 0,
                                blocked_count: 0,
                                overdue_count: 0,
                              }
                            }
                          />
                        )}
                        <dl className="grid grid-cols-2 gap-2 rounded-lg bg-slate-50 p-2.5 text-xs dark:bg-slate-800/50">
                          <div>
                            <dt className="text-[11px] text-slate-500 dark:text-slate-400">Anggaran</dt>
                            <dd className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                              {rupiah.format(campaign.budget_idr)}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-[11px] text-slate-500 dark:text-slate-400">Realisasi</dt>
                            <dd className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                              {rupiah.format(campaign.spent_idr)}
                            </dd>
                          </div>
                        </dl>
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            className={`${button} !text-xs`}
                            onClick={() => {
                              changeScope(campaign.id);
                              openFocus('all');
                            }}
                          >
                            Lihat tugas <ArrowRight size={13} />
                          </button>
                          <button
                            className={`${button} !text-xs`}
                            onClick={() => {
                              openSection('ads');
                              changeScope(campaign.id);
                            }}
                          >
                            Iklan
                          </button>
                          <button
                            className={`${button} !text-xs`}
                            aria-expanded={discussionCampaign === campaign.id}
                            onClick={() =>
                              setDiscussionCampaign(discussionCampaign === campaign.id ? null : campaign.id)
                            }
                          >
                            Diskusi
                            {Boolean(notif.creativeBadges?.campaignDiscussions[campaign.id]) && (
                              <span className="rounded-full bg-indigo-600 px-1.5 text-[10px] font-mono text-white">
                                {notif.creativeBadges?.campaignDiscussions[campaign.id]}
                              </span>
                            )}
                          </button>
                          {canEdit && (
                            <button
                              className={`${button} !text-xs`}
                              onClick={() => openEditor({ kind: 'campaign', row: campaign })}
                            >
                              Edit
                            </button>
                          )}
                          {(canRemove || canEdit) && (
                            <button
                              type="button"
                              aria-label={`Hapus kampanye ${campaign.name}`}
                              title="Hapus kampanye"
                              className={`${button} !px-2 !text-xs !text-rose-600 hover:!bg-rose-50 dark:!text-rose-400`}
                              onClick={() => {
                                campaignRemoval.reset();
                                setCampaignToRemove(campaign);
                              }}
                            >
                              <Trash2 size={13} />
                            </button>
                          )}
                        </div>
                        {discussionCampaign === campaign.id && (
                          <ProjectDiscussion scope="campaign" projectId={campaign.id} userId={userId} canPost={canEdit} />
                        )}
                      </article>
                    ))}
                </div>
                {campaignQuery.hasNextPage && (
                  <button
                    className={button}
                    disabled={campaignQuery.isFetchingNextPage}
                    onClick={() => void campaignQuery.fetchNextPage()}
                  >
                    Muat kampanye lain
                  </button>
                )}
              </section>
            )}

            {/* WORKSPACE: ADS / CHANNEL HUB */}
            {section === 'ads' && (
              <Suspense fallback={<TableSkeleton rows={6} />}>
                <ChannelHub
                  unit={unit}
                  scope={adsScope}
                  userId={userId}
                  today={today}
                  canEdit={canEdit}
                  campaigns={campaignList}
                  members={members}
                  overview={channels.data}
                  initialReview={adsReview}
                  initialActivation={adsActivation}
                  onTask={setDetailId}
                />
              </Suspense>
            )}

            {/* WORKSPACE: CALENDAR */}
            {section === 'calendar' && (
              <Suspense fallback={<TableSkeleton rows={6} />}>
                <CreativeCalendar
                  userId={userId}
                  unit={unit}
                  scope={scope}
                  today={today}
                  selected={calendarDay}
                  onSelect={setCalendarDay}
                  onEvent={openCalendarEvent}
                />
              </Suspense>
            )}

            {/* WORKSPACE: ACCOUNTS */}
            {section === 'accounts' && (
              <Suspense fallback={<TableSkeleton rows={6} />}>
                <CreativeAccounts
                  userId={userId}
                  unit={unit}
                  today={today}
                  members={members}
                  canEdit={canEdit}
                  onOpenAi={() => openAiDrawer('performance')}
                  onActivation={(id, cid) => {
                    openSection('ads');
                    changeScope(cid);
                    setAdsActivation(id);
                  }}
                />
              </Suspense>
            )}

            {/* WORKSPACE: INBOX */}
            {section === 'inbox' && (
              <Suspense fallback={<TableSkeleton rows={5} />}>
                <CreativeInbox
                  userId={userId}
                  counts={counts}
                  evaluations={scope === 'standalone' || !channels.data ? undefined : overdueEvaluations}
                  onFocus={openFocus}
                  onAds={() => openSection('ads', 'overdue')}
                  onTask={setDetailId}
                  onDecisions={() => openSection('decisions')}
                />
              </Suspense>
            )}

            {/* WORKSPACE: TEAM */}
            {section === 'team' && (
              <CreativeTeamPerformance
                members={members}
                stats={performance.data}
                userId={userId}
                loading={teamQuery.isPending || performance.isPending}
                failed={teamQuery.isError || performance.isError}
                onSelect={(id) => {
                  chooseFocus('all', true);
                  changeFilter({ assignee: id });
                  openSection('work');
                }}
              />
            )}

            {/* WORKSPACE: WORK (Unified Worksheet + Kanban) */}
            {section === 'work' && (
              <section id="creative-task-list" className="space-y-3" aria-label="Daftar tugas kreatif">
                {/* 2-Row Compact Linear/Vercel Toolbar */}
                <div className={panel + ' !p-3 space-y-2'}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex min-w-0 flex-1 items-center gap-2">
                      <div className="relative min-w-0 flex-1 sm:max-w-[260px]">
                        <Search size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input
                          type="search"
                          value={taskSearch}
                          onChange={(e) => setTaskSearch(e.target.value)}
                          placeholder="Cari tugas, tema, atau PIC…"
                          aria-label="Cari tugas"
                          className={`${field} !h-8 !pl-8 !pr-3 !py-1 !text-xs`}
                        />
                      </div>

                      <select
                        aria-label="Filter tema konten"
                        value={themeFilter}
                        onChange={(e) => setThemeFilter(e.target.value)}
                        className={`${field} hidden !h-8 !w-auto max-w-[180px] !py-1 !px-2.5 !text-xs md:block`}
                      >
                        <option value="">Semua tema</option>
                        <option value="__none__">Tanpa tema</option>
                        {contentThemes.map((t) => (
                          <option key={t.id} value={t.name}>{t.name}</option>
                        ))}
                      </select>

                      <button
                        type="button"
                        className={`${filters.assignee === userId ? primary : button} hidden !h-8 !px-2.5 !text-xs sm:inline-flex`}
                        onClick={() => changeFilter({ assignee: filters.assignee === userId ? '' : userId })}
                      >
                        {filters.assignee === userId ? 'Tugas Saya ✓' : 'Tugas Saya'}
                      </button>

                      {scope !== 'all' && (
                        <button
                          type="button"
                          onClick={() => changeScope('all')}
                          title="Hapus filter lingkup kampanye"
                          className="inline-flex h-8 max-w-[200px] items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 text-xs font-semibold text-indigo-800 hover:bg-indigo-100 dark:border-indigo-500/30 dark:bg-indigo-500/15 dark:text-indigo-200"
                        >
                          <span className="truncate">
                            {scope === 'standalone' ? 'Tanpa Kampanye' : currentCampaign?.name ?? 'Kampanye terpilih'}
                          </span>
                          <X size={12} className="shrink-0" />
                        </button>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => setThemeManagerOpen(true)}
                          className={`${button} !h-8 !px-2.5 !text-xs`}
                          title="Tambah / Edit Tema & Gaya Video"
                        >
                          <Tag size={12} />
                          <span className="hidden sm:inline">Tema</span>
                        </button>
                      )}

                      <button
                        type="button"
                        className={`${showFilters ? primary : button} !h-8 !px-2.5 !text-xs`}
                        aria-expanded={showFilters}
                        onClick={() => setShowFilters((prev) => !prev)}
                      >
                        <SlidersHorizontal size={12} />
                        <span>Filter</span>
                        {(() => {
                          const activeCount = [
                            filters.platform,
                            filters.workstream,
                            filters.status,
                            filters.assignee,
                            themeFilter,
                            routineFilter !== 'all' ? routineFilter : '',
                            scope !== 'all' ? scope : '',
                          ].filter(Boolean).length;
                          return activeCount > 0 ? (
                            <span className="rounded-full bg-indigo-600 px-1.5 font-mono text-[10px] text-white">
                              {activeCount}
                            </span>
                          ) : null;
                        })()}
                      </button>

                      {/* Clean 2-Mode Switcher: Sheet / Kanban */}
                      <div
                        className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-800/80"
                        role="group"
                        aria-label="Mode tampilan tugas"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setTaskView('sheet');
                            setPage(0);
                          }}
                          className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold transition-colors ${
                            taskView !== 'board'
                              ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white'
                              : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                          }`}
                        >
                          <Table2 size={13} />
                          <span className="hidden sm:inline">Sheet</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setTaskView('board');
                            setPage(0);
                          }}
                          className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold transition-colors ${
                            taskView === 'board'
                              ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white'
                              : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                          }`}
                        >
                          <Kanban size={13} />
                          <span className="hidden sm:inline">Kanban</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Row 2: Single-Line Horizontal Scrollable Focus Strip (NEVER wraps) */}
                  <div className="flex flex-nowrap items-center gap-1 overflow-x-auto border-t border-slate-100 pt-2 scrollbar-none dark:border-slate-800">
                    {(Object.keys(focusLabels) as Focus[]).map((option) => (
                      <button
                        key={option}
                        type="button"
                        onClick={() => chooseFocus(option)}
                        className={`shrink-0 whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                          focus === option
                            ? 'bg-slate-900 text-white dark:bg-indigo-600 dark:text-white'
                            : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'
                        }`}
                      >
                        {SHORT_FOCUS_LABELS[option] ?? focusLabels[option]}
                      </button>
                    ))}
                    {taskView === 'board' && (
                      <button
                        type="button"
                        className="ml-auto shrink-0 whitespace-nowrap rounded-md border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300"
                        aria-pressed={showClosedLanes}
                        onClick={() => setShowClosedLanes((prev) => !prev)}
                      >
                        {showClosedLanes ? 'Sembunyikan Selesai' : '+ Kolom Selesai'}
                      </button>
                    )}
                  </div>

                  {showFilters && (
                    <div className="space-y-2.5 border-t border-slate-100 pt-2.5 dark:border-slate-800">
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                        {showCampaignScope && (
                          <select
                            aria-label="Lingkup kampanye"
                            value={scope}
                            onChange={(event) => changeScope(event.target.value)}
                            className={`${field} !text-xs`}
                          >
                            <option value="all">Semua kampanye</option>
                            <option value="standalone">Tanpa kampanye</option>
                            {campaignList.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.name}{c.status === 'archived' ? ' (arsip)' : ''}
                              </option>
                            ))}
                          </select>
                        )}
                        <select
                          aria-label="Filter tema konten lanjutan"
                          value={themeFilter}
                          onChange={(e) => setThemeFilter(e.target.value)}
                          className={`${field} !text-xs`}
                        >
                          <option value="">Semua tema / gaya video</option>
                          <option value="__none__">Tanpa tema</option>
                          {contentThemes.map((t) => (
                            <option key={t.id} value={t.name}>{t.name}</option>
                          ))}
                        </select>
                        <select
                          className={`${field} !text-xs`}
                          aria-label="Filter pola rutinitas"
                          value={routineFilter}
                          onChange={(e) => setRoutineFilter(e.target.value as 'all' | 'routine' | 'once')}
                        >
                          <option value="all">Semua pola (1x &amp; Rutin)</option>
                          <option value="routine">Hanya Rutinitas</option>
                          <option value="once">Hanya 1x Buat</option>
                        </select>
                        <select
                          className={`${field} !text-xs`}
                          aria-label="Filter pos kerja"
                          value={filters.workstream}
                          onChange={(e) => changeFilter({ workstream: e.target.value })}
                        >
                          <option value="">Semua pos kerja</option>
                          <Options values={workstreams} />
                        </select>
                        <select
                          className={`${field} !text-xs`}
                          aria-label="Filter platform"
                          value={filters.platform}
                          onChange={(e) => changeFilter({ platform: e.target.value })}
                        >
                          <option value="">Semua platform</option>
                          <Options values={platforms} />
                        </select>
                        <select
                          className={`${field} !text-xs`}
                          aria-label="Filter status"
                          value={filters.status}
                          onChange={(e) => changeFilter({ status: e.target.value })}
                        >
                          <option value="">Semua status</option>
                          <Options values={taskStatuses} />
                        </select>
                        <select
                          className={`${field} !text-xs`}
                          aria-label="Filter PIC"
                          value={filters.assignee}
                          onChange={(e) => changeFilter({ assignee: e.target.value })}
                        >
                          <option value="">Semua PIC</option>
                          <option value="unassigned">Belum ditugaskan</option>
                          {!names.has(userId) && <option value={userId}>Saya</option>}
                          {members.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.full_name}
                            </option>
                          ))}
                        </select>
                        <select
                          className={`${field} !text-xs`}
                          aria-label="Urutkan tugas"
                          value={filters.order}
                          onChange={(e) => changeFilter({ order: e.target.value as Filters['order'] })}
                        >
                          <option value="due_on">Urutkan deadline</option>
                          <option value="publish_on">Urutkan jadwal tayang</option>
                        </select>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            className={`${button} !h-7 !px-2.5 !text-xs`}
                            onClick={() => {
                              setTaskSearch('');
                              setThemeFilter('');
                              setRoutineFilter('all');
                              setScope('all');
                              chooseFocus('all', true);
                            }}
                          >
                            Reset Semua Filter
                          </button>
                          {canEdit && (
                            <button
                              type="button"
                              className={`${button} !h-7 !px-2.5 !text-xs`}
                              onClick={() => setThemeManagerOpen(true)}
                            >
                              <Tag size={12} /> Kelola Tema Konten
                            </button>
                          )}
                        </div>
                        <SavedTaskViews
                          key={userId}
                          userId={userId}
                          view={{ filters, focus, mode: taskView }}
                          onApply={(v) => {
                            setFilters(v.filters);
                            setFocus(v.focus);
                            setTaskView(v.mode);
                            setPage(0);
                          }}
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* Task Content: Skeleton / Empty / Sheet / Board / Cards */}
                {quickUpdate.isError && (
                  <div
                    role="alert"
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-200"
                  >
                    <span>Gagal mengubah status: {errorText(quickUpdate.error)}</span>
                    {quickUpdate.variables?.task && (
                      <button
                        type="button"
                        onClick={() => {
                          setDetailId(quickUpdate.variables!.task.id);
                          quickUpdate.reset();
                        }}
                        className="rounded-lg bg-rose-700 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-rose-800"
                      >
                        Buka Detail &amp; Lengkapi
                      </button>
                    )}
                  </div>
                )}
                {visibleQuery.isPending ? (
                  taskView === 'board' ? <BoardSkeleton /> : <TableSkeleton rows={7} />
                ) : taskGroups.every((g) => !g.total) ? (
                  <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-[#111827] dark:text-slate-400">
                    <p className="font-medium">Tidak ada tugas untuk filter ini.</p>
                    <button
                      className={`${button} mt-3`}
                      onClick={() => {
                        setTaskSearch('');
                        setThemeFilter('');
                        setRoutineFilter('all');
                        setScope('all');
                        chooseFocus('all', true);
                      }}
                    >
                      Tampilkan semua tugas
                    </button>
                  </div>
                ) : taskView !== 'board' ? (
                  <TaskWorksheetTable
                    rows={tasksOnPage}
                    today={today}
                    userId={userId}
                    themes={contentThemes}
                    canEdit={canEdit}
                    canRemove={canRemove}
                    updatingTaskId={quickUpdate.isPending ? quickUpdate.variables?.task.id : null}
                    person={person}
                    unitName={unitName}
                    formatDate={date}
                    onOpenDetail={setDetailId}
                    onEdit={(row) => openEditor({ kind: 'task', row })}
                    onRemove={(row) => {
                      removal.reset();
                      setNotice('');
                      setTaskToRemove(row);
                    }}
                    onQuickStatus={(task, nextStatus) => {
                      setNotice('');
                      quickUpdate.mutate({ task, status: nextStatus });
                    }}
                  />
                ) : (
                  <div className={taskView === 'board' ? 'flex gap-3 overflow-x-auto pb-2 snap-x' : ''}>
                    {taskGroups.map((g) => {
                      const dotColor =
                        g.status === 'doing'
                          ? 'bg-sky-500'
                          : g.status === 'review'
                            ? 'bg-amber-500'
                            : g.status === 'ready'
                              ? 'bg-teal-500'
                              : g.status === 'done'
                                ? 'bg-emerald-500'
                                : g.status === 'blocked'
                                  ? 'bg-rose-500'
                                  : 'bg-slate-400';
                      const isDropTarget = Boolean(g.status && dragOverLane === g.status);
                      return (
                        <div
                          key={g.status ?? 'list'}
                          onDragOver={(e) => {
                            if (!canEdit || !g.status) return;
                            e.preventDefault();
                            e.dataTransfer.dropEffect = 'move';
                            if (dragOverLane !== g.status) setDragOverLane(g.status);
                          }}
                          onDragLeave={(e) => {
                            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                              setDragOverLane((prev) => (prev === g.status ? null : prev));
                            }
                          }}
                          onDrop={(e) => {
                            e.preventDefault();
                            setDragOverLane(null);
                            const id = e.dataTransfer.getData('text/plain') || draggedTaskId;
                            setDraggedTaskId(null);
                            if (!id || !g.status || !canEdit) return;
                            const found = taskGroups.flatMap((grp) => grp.rows).find((r) => r.id === id);
                            if (!found || found.status === g.status) return;
                            if (g.status === 'blocked') {
                              setDetailId(found.id);
                              return;
                            }
                            setNotice('');
                            quickUpdate.mutate({ task: found, status: g.status });
                          }}
                          className={
                            g.status
                              ? `w-[18.5rem] shrink-0 snap-start rounded-xl border p-2.5 transition-colors ${
                                  isDropTarget
                                    ? 'border-indigo-400 bg-indigo-50/70 ring-2 ring-indigo-500/40 dark:border-indigo-500 dark:bg-indigo-950/40'
                                    : 'border-slate-200 bg-slate-100/70 dark:border-slate-800 dark:bg-slate-900/50'
                                }`
                              : ''
                          }
                        >
                          {g.status && (
                            <div className="mb-2 flex items-center justify-between px-1">
                              <div className="flex items-center gap-2">
                                <span className={`h-2 w-2 rounded-full ${dotColor}`} />
                                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                                  {taskStatuses[g.status]}
                                </h3>
                              </div>
                              <span className="rounded-md bg-white px-1.5 py-0.5 font-mono text-[11px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                                {g.total}
                              </span>
                            </div>
                          )}
                          <ul className="space-y-2">
                            {g.rows.map((task) => {
                              const overdue =
                                task.due_on && task.due_on < today && !['done', 'cancelled'].includes(task.status);
                              const output = safeOutputUrl(task.output_url);
                              const platformNames = [task.platform, ...(task.additional_platforms ?? [])]
                                .map((k) => platforms[k])
                                .join(', ');
                              const publishable =
                                task.platform !== 'internal' &&
                                task.workstream !== 'operations' &&
                                !task.source_activation_id;
                              const waitingForReviewer =
                                task.status === 'review' && task.reviewer_id && task.reviewer_id !== userId;
                              const awaitingApproval =
                                task.status === 'ready' && task.approver_id && !task.approved_at;
                              const action =
                                task.status in nextAction &&
                                !waitingForReviewer &&
                                !awaitingApproval &&
                                !(task.status === 'ready' && publishable)
                                  ? nextAction[task.status as keyof typeof nextAction]
                                  : null;
                              const updating = quickUpdate.isPending && quickUpdate.variables?.task.id === task.id;
                              return (
                                <li
                                  key={task.id}
                                  data-status={task.status}
                                  draggable={canEdit && !quickUpdate.isPending}
                                  onDragStart={(e) => {
                                    setDraggedTaskId(task.id);
                                    e.dataTransfer.setData('text/plain', task.id);
                                    e.dataTransfer.effectAllowed = 'move';
                                  }}
                                  onDragEnd={() => {
                                    setDraggedTaskId(null);
                                    setDragOverLane(null);
                                  }}
                                  className={`creative-task-card space-y-2 rounded-xl border border-slate-200 bg-white p-3 transition-opacity dark:border-slate-800 dark:bg-[#111827] ${
                                    canEdit ? 'cursor-grab active:cursor-grabbing' : ''
                                  } ${draggedTaskId === task.id ? 'opacity-50' : ''}`}
                                >
                                  <div className="flex flex-wrap items-center gap-1">
                                    <span className={'rounded px-1.5 py-0.5 text-[10px] font-bold ' + statusColor[task.status]}>
                                      {taskStatuses[task.status]}
                                    </span>
                                    {task.output_type && task.output_type !== 'other' && (
                                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                                        {outputTypes[task.output_type] ?? task.output_type}
                                      </span>
                                    )}
                                    {task.routine_mode && task.routine_mode !== 'once' && (
                                      <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-bold text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">
                                        🔁 {task.routine_category ? taskRoutineCategories[task.routine_category] : taskRoutineModes[task.routine_mode]}
                                      </span>
                                    )}
                                    {task.content_theme && (
                                      <span className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${getThemeBadgeClass(task.content_theme, contentThemes)}`}>
                                        {task.content_theme}
                                      </span>
                                    )}
                                    {task.priority !== 'normal' && (
                                      <span className="rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-bold text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">
                                        {priorities[task.priority]}
                                      </span>
                                    )}
                                  </div>

                                  <button
                                    type="button"
                                    onClick={() => setDetailId(task.id)}
                                    className="block w-full text-left text-sm font-semibold leading-snug text-slate-900 hover:text-indigo-600 dark:text-slate-100 dark:hover:text-indigo-400"
                                  >
                                    {task.title}
                                  </button>

                                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                    {person(task.assignee_id)} · {platformNames}
                                  </p>
                                  <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                                    <span className={overdue ? 'font-bold text-rose-600 dark:text-rose-400' : ''}>
                                      Due {date(task.due_on)}
                                    </span>{' '}
                                    · Tayang {date(task.publish_on)}
                                  </p>
                                  {task.source_idea && (
                                    <InlineReferenceLinks urls={task.source_idea.reference_urls} />
                                  )}
                                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                                    {canEdit && action && (
                                      <button
                                        className={`${primary} !py-1 !px-2.5 !text-[11px]`}
                                        disabled={quickUpdate.isPending}
                                        onClick={() => {
                                          setNotice('');
                                          quickUpdate.mutate({ task, status: action.status });
                                        }}
                                      >
                                        {updating ? '…' : action.label}
                                      </button>
                                    )}
                                    <button
                                      className={`${button} !py-1 !px-2 !text-[11px]`}
                                      onClick={() => setDetailId(task.id)}
                                    >
                                      Detail
                                    </button>
                                    {canEdit && (
                                      <button
                                        className={`${button} !py-1 !px-2 !text-[11px]`}
                                        onClick={() => openEditor({ kind: 'task', row: task })}
                                      >
                                        Edit
                                      </button>
                                    )}
                                    {output && (
                                      <a
                                        href={output}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="ml-auto text-[11px] font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                                      >
                                        Hasil ↗
                                      </a>
                                    )}
                                    {(canRemove || (canEdit && isDemoText(task.title))) && (
                                      <button
                                        className="grid h-6 w-6 place-items-center rounded text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/15"
                                        aria-label={'Hapus ' + task.title}
                                        onClick={() => {
                                          removal.reset();
                                          setNotice('');
                                          setTaskToRemove(task);
                                        }}
                                      >
                                        <Trash2 size={12} />
                                      </button>
                                    )}
                                  </div>
                                </li>
                              );
                            })}
                          </ul>
                          {g.status && !g.rows.length && (
                            <p className="px-1 py-2 text-xs text-slate-400">Kosong</p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {(page > 0 || hasNextTasks) && (
                  <div className="flex items-center justify-between pt-1">
                    <span className="font-mono text-xs text-slate-500">Halaman {page + 1}</span>
                    <div className="flex items-center gap-2">
                      <button className={button} disabled={page === 0} onClick={() => setPage(page - 1)}>
                        Sebelumnya
                      </button>
                      <button className={button} disabled={!hasNextTasks} onClick={() => setPage(page + 1)}>
                        Berikutnya
                      </button>
                    </div>
                  </div>
                )}
              </section>
            )}
          </div>
        </div>
      </div>

      {/* Command Palette (Ctrl+K) */}
      <CommandPalette
        open={commandOpen}
        onClose={() => setCommandOpen(false)}
        navItems={getAllNavigableItems(isOwnerRole)}
        tasks={taskGroups.flatMap((g) => g.rows)}
        campaigns={campaignList}
        isDarkMode={isDarkMode}
        canEdit={canEdit}
        onNavigate={(id) => openSection(resolveSection(id, { isOwnerRole }))}
        onOpenTask={(id) => setDetailId(id)}
        onCreateTask={() => openEditor({ kind: 'task' })}
        onCreateRoutine={() => {
          openSection('routines');
          openEditor({
            kind: 'task',
            initialPreset: {
              workstream: 'operations',
              platform: 'threads',
              output_type: 'other',
              routine_mode: 'scheduled_recurring',
              routine_trigger: 'Setiap Hari (Daily)',
            },
          });
        }}
        onOpenAi={() => openAiDrawer()}
        onToggleTheme={() => setAppTheme(isDarkMode ? 'light' : 'dark')}
      />

      {/* Quick AI Gemini & Telegram Slide-Over Drawer (Ctrl+J) */}
      <SlideOverDrawer
        open={aiDrawerOpen}
        onClose={() => setAiDrawerOpen(false)}
        title="AI Gemini, Telegram & Render Hub"
        subtitle="Kurasi ide S-Tier, generator skrip 35-55s, analisa multi-akun, dan antrean render."
        size="xl"
      >
        <Suspense fallback={<TableSkeleton rows={5} />}>
          <CreativeAiAssistant
            unit={unit}
            canEdit={canEdit}
            initialTab={aiDrawerTab}
            onIdeaSaved={() => {
              void client.invalidateQueries({ queryKey: ['creative', userId, 'ideas'] });
            }}
            onClose={() => setAiDrawerOpen(false)}
          />
        </Suspense>
      </SlideOverDrawer>

      {/* Task Detail Slide-Over Drawer */}
      <SlideOverDrawer
        open={Boolean(detailId)}
        onClose={() => setDetailId(null)}
        title="Detail Tugas & Bukti Tayang"
        subtitle="Brief, checklist, review, diskusi, dan catatan publikasi."
        size="lg"
      >
        {detailId && (
          <Suspense fallback={<TableSkeleton rows={5} />}>
            <CreativeTaskDetail
              key={detailId}
              taskId={detailId}
              userId={userId}
              canEdit={canEdit}
              onClose={() => setDetailId(null)}
              onChanged={taskChanged}
            />
          </Suspense>
        )}
      </SlideOverDrawer>

      {/* Campaign / Task Form Dialog */}
      {canEdit && editor && (
        <EditorDialog wide={editor.kind === 'task'} onClose={() => setEditor(null)}>
          {editor.kind === 'campaign' ? (
            <CampaignForm
              key={editor.row?.id ?? 'new-campaign'}
              campaign={editor.row}
              defaultUnit={defaultUnit}
              members={members}
              onCancel={() => setEditor(null)}
              onSaved={saved}
            />
          ) : (
            <TaskForm
              key={editor.row?.id ?? editor.sourceIdea?.id ?? editor.initialRefArticleId ?? editor.initialPreset?.title ?? 'new-task'}
              task={editor.row}
              sourceIdea={editor.sourceIdea}
              initialPreset={editor.initialPreset}
              initialRefArticleId={editor.initialRefArticleId}
              campaignId={campaignId === 'all' ? null : campaignId}
              campaignList={campaignList}
              defaultUnit={defaultUnit}
              members={members}
              onCancel={() => setEditor(null)}
              onSaved={saved}
            />
          )}
        </EditorDialog>
      )}

      {/* Mobile Bottom Navigation Bar (< lg) */}
      <nav
        aria-label="Navigasi cepat mobile"
        className="ch-mobile-nav grid grid-cols-5 items-center px-1 py-1.5 lg:hidden"
      >
        {(
          [
            { key: 'home', label: 'Beranda', icon: LayoutDashboard, section: 'overview' },
            { key: 'ideas', label: 'Ide', icon: Lightbulb, section: 'ideas' },
            { key: 'production', label: 'Konten', icon: ListTodo, section: 'work' },
            { key: 'channels', label: 'Akun', icon: AtSign, section: 'accounts' },
            { key: 'ai', label: 'AI', icon: Sparkles, section: 'ai' },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = activeWorkspace.key === item.key;
          const badge = workspaceBadge(item.key);
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => openSection(item.section)}
              className={`relative flex flex-col items-center justify-center gap-0.5 rounded-lg py-1 text-[10px] font-semibold transition-colors ${
                active
                  ? 'text-indigo-600 dark:text-indigo-400'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
              }`}
            >
              <Icon size={18} />
              <span className="truncate">{item.label}</span>
              {badge.count > 0 && (
                <span className="absolute right-2 top-0.5 inline-flex h-3.5 min-w-[14px] items-center justify-center rounded-full bg-rose-600 px-1 font-mono text-[8px] font-bold text-white">
                  {badge.count > 99 ? '99+' : badge.count}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Content Theme Manager Drawer */}
      <ContentThemeManager
        open={themeManagerOpen}
        onClose={() => setThemeManagerOpen(false)}
        unit={unit}
        canEdit={canEdit}
      />

      {/* Delete Campaign Confirmation */}
      {(canRemove || canEdit) && campaignToRemove && (
        <EditorDialog label="Hapus kampanye kreatif" onClose={() => setCampaignToRemove(null)}>
          <form
            className="space-y-4 p-5"
            aria-busy={campaignRemoval.isPending}
            onSubmit={(event) => {
              event.preventDefault();
              if (!campaignRemoval.isPending) campaignRemoval.mutate(campaignToRemove.id);
            }}
          >
            <h2 className="text-base font-bold">Hapus kampanye ini?</h2>
            <p className="break-words text-sm text-slate-600 dark:text-slate-300">
              Kampanye <strong>{campaignToRemove.name}</strong> akan dihapus permanen. Tugas yang terhubung akan dilepas ke "Tanpa kampanye".
            </p>
            {campaignRemoval.isError && (
              <p role="alert" className="text-sm text-rose-600">{errorText(campaignRemoval.error)}</p>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                className={button}
                disabled={campaignRemoval.isPending}
                onClick={() => setCampaignToRemove(null)}
              >
                Batal
              </button>
              <button
                type="submit"
                className="rounded-lg bg-rose-600 px-3.5 py-1.5 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                disabled={campaignRemoval.isPending}
              >
                {campaignRemoval.isPending ? 'Menghapus…' : 'Hapus kampanye'}
              </button>
            </div>
          </form>
        </EditorDialog>
      )}

      {/* Delete Task Confirmation */}
      {(canRemove || canEdit) && taskToRemove && (
        <EditorDialog label="Hapus tugas kreatif" onClose={() => setTaskToRemove(null)}>
          <form
            className="space-y-4 p-5"
            aria-busy={removal.isPending}
            onSubmit={(event) => {
              event.preventDefault();
              if (!removal.isPending) removal.mutate(taskToRemove);
            }}
          >
            <h2 className="text-base font-bold">Hapus tugas ini?</h2>
            <p className="break-words text-sm text-slate-600 dark:text-slate-300">
              <strong>{taskToRemove.title}</strong> akan keluar dari daftar aktif. Riwayat dan bukti tayang tetap tersimpan.
            </p>
            {removal.isError && <p role="alert" className="text-sm text-rose-600">{errorText(removal.error)}</p>}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                autoFocus
                className={button}
                disabled={removal.isPending}
                onClick={() => {
                  if (removal.isError) refresh();
                  setTaskToRemove(null);
                }}
              >
                Batal
              </button>
              <button
                type="submit"
                className="rounded-lg bg-rose-600 px-3.5 py-1.5 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                disabled={removal.isPending}
              >
                {removal.isPending ? 'Menghapus…' : 'Hapus tugas'}
              </button>
            </div>
          </form>
        </EditorDialog>
      )}
    </main>
  );
}
