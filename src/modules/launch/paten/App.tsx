/**
 * Product Launch OS 3.0 - Main Application Controller
 */

import React, { Suspense, useState, useEffect, useRef } from 'react';
import { SaveStatus, SaveState } from './components/shared/SaveStatus';
import { Navbar } from './components/layout/Navbar';
import { Sidebar } from './components/layout/Sidebar';
import { BottomNav } from './components/layout/BottomNav';
import { ArticleStickyHeader } from './components/article/ArticleStickyHeader';
import { ProjectDiscussion } from '../discussion/ProjectDiscussion';
import { useWorkspaceNotifications } from '../notifications/useWorkspaceNotifications';

const DashboardView = React.lazy(() => import('./components/dashboard/DashboardView').then(m => ({ default: m.DashboardView })));
const ArticlePipelineView = React.lazy(() => import('./components/pipeline/ArticlePipelineView').then(m => ({ default: m.ArticlePipelineView })));
const QuickCreateModal = React.lazy(() => import('./components/pipeline/QuickCreateModal').then(m => ({ default: m.QuickCreateModal })));
const GlobalSearchModal = React.lazy(() => import('./components/modals/GlobalSearchModal').then(m => ({ default: m.GlobalSearchModal })));
const ArticleBriefView = React.lazy(() => import('./components/article/ArticleBriefView').then(m => ({ default: m.ArticleBriefView })));
const ArticleDetailView = React.lazy(() => import('./components/article/ArticleDetailView').then(m => ({ default: m.ArticleDetailView })));
const ArticleWorkspaceView = React.lazy(() => import('./components/workspace/ArticleWorkspaceView').then(m => ({ default: m.ArticleWorkspaceView })));
const ArticleImplementationView = React.lazy(() => import('./components/implementation/ArticleImplementationView').then(m => ({ default: m.ArticleImplementationView })));
const MasterDataView = React.lazy(() => import('./components/master/MasterDataView').then(m => ({ default: m.MasterDataView })));
const ApprovalsView = React.lazy(() => import('./components/approvals/ApprovalsView').then(m => ({ default: m.ApprovalsView })));
const TasksView = React.lazy(() => import('./components/tasks/TasksView').then(m => ({ default: m.TasksView })));
const CalendarView = React.lazy(() => import('./components/calendar/CalendarView').then(m => ({ default: m.CalendarView })));
const ReportsView = React.lazy(() => import('./components/reports/ReportsView').then(m => ({ default: m.ReportsView })));

import { StorageService } from './services/storage';
import { isAllBusinessUnits } from './services/businessUnits';
import { uploadArticleMedia } from './services/media';
import { compressImageForUpload } from './utils/cloudinary';
import type { PendingPhoto } from './components/pipeline/QuickCreateModal';
import { initOrRefreshSession } from './services/sessionManager';
import { deriveArticleIndicators } from './utils/calculations';
import { useLocation, useNavigate } from '@/app/router/simpleRouter';
import { signOut } from '@/core/auth/useAuth';
import { workspaceAccess } from '@/core/auth/workspaceAccess';
import {
  Article,
  Supplier,
  MaterialMaster,
  ServiceMaster,
  TaskItem,
  BlockerItem,
  DecisionRequest,
  ProgressUpdate,
  ApprovalGate,
  BusinessUnit,
} from './types';

interface PatenAppProps {
  currentUser?: {
    id: string;
    name: string;
    jobTitle?: string | null;
    avatarUrl?: string | null;
  };
  permissions?: string[];
}

type PatenTab =
  | 'dashboard'
  | 'pipeline'
  | 'workspace'
  | 'implementation'
  | 'brief'
  | 'detail'
  | 'discussion'
  | 'master'
  | 'approvals'
  | 'tasks'
  | 'calendar'
  | 'reports';

function routeState(pathname: string, search: string): { tab: PatenTab; articleId?: string } {
  const articleMatch = pathname.match(/^\/launch\/app\/projects\/([^/]+)/);
  if (articleMatch) {
    const view = new URLSearchParams(search).get('view');
    const tab: PatenTab = view === 'brief' || view === 'detail' || view === 'discussion' ? view : 'workspace';
    return { tab, articleId: decodeURIComponent(articleMatch[1]) };
  }
  const implementationMatch = pathname.match(/^\/launch\/app\/implementation\/([^/]+)/);
  if (implementationMatch) return { tab: 'implementation', articleId: decodeURIComponent(implementationMatch[1]) };
  if (pathname === '/launch/app/implementation' || pathname === '/launch/app/implementation/') return { tab: 'implementation' };
  if (pathname.includes('/projects')) return { tab: 'pipeline' };
  if (pathname.includes('/approvals')) return { tab: 'approvals' };
  if (pathname.includes('/tasks')) return { tab: 'tasks' };
  if (pathname.includes('/calendar')) return { tab: 'calendar' };
  if (pathname.includes('/master')) return { tab: 'master' };
  if (pathname.includes('/reports')) return { tab: 'reports' };
  return { tab: 'dashboard' };
}

export default function App({ currentUser, permissions = [] }: PatenAppProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const initialRoute = routeState(location.pathname, location.search);
  const access = workspaceAccess(permissions);
  const canEdit = permissions.some((permission) =>
    ['launch.edit', 'launch.admin'].includes(permission),
  );
  const canDecideApproval = canEdit && permissions.some(permission => ['launch.approve', 'launch.admin'].includes(permission));
  const canCreate = permissions.some((permission) =>
    ['launch.create', 'launch.edit', 'launch.admin'].includes(permission),
  );
  const stageOrder: Article['stage'][] = [
    'Prospect',
    'Specification',
    'Source & Pattern',
    'Sampling',
    'Costing',
    'Production Plan',
    'Production',
    'Launch',
  ];

  const requiredGateForStage: Partial<Record<Article['stage'], ApprovalGate['gateType']>> = {
    Sampling: 'Specification Approval',
    'Production Plan': 'Sample Approval',
    Production: 'Production Release',
    Launch: 'Launch Approval',
  };
  // Navigation & Filter States
  const [activeTab, setActiveTab] = useState<PatenTab>(initialRoute.tab);
  const notif = useWorkspaceNotifications(currentUser?.id, { scope: 'launch' });

  const [selectedUnit, setSelectedUnit] = useState<BusinessUnit>(() => new URLSearchParams(location.search).get('unit') || 'Semua Unit Bisnis');
  const [selectedArticleId, setSelectedArticleId] = useState<string>(initialRoute.articleId || '');
  const [showQuickCreateModal, setShowQuickCreateModal] = useState(false);
  const [showGlobalSearchModal, setShowGlobalSearchModal] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [pipelineView, setPipelineView] = useState<string>();

  // Persistence Data States
  const [articles, setArticles] = useState<Article[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [materials, setMaterials] = useState<MaterialMaster[]>([]);
  const [services, setServices] = useState<ServiceMaster[]>([]);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [blockers, setBlockers] = useState<BlockerItem[]>([]);
  const [decisions, setDecisions] = useState<DecisionRequest[]>([]);
  const [updates, setUpdates] = useState<ProgressUpdate[]>([]);
  const articlesRef = useRef(articles);
  articlesRef.current = articles;
  const [approvals, setApprovals] = useState<ApprovalGate[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [refreshVersion, setRefreshVersion] = useState(0);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [signOutError, setSignOutError] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [editingArticleId, setEditingArticleId] = useState<string | null>(null);
  const savedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Tandai proses autosave: 'saving' -> 'saved' (auto kembali ke idle) atau 'error'.
  const trackSave = <T,>(promise: Promise<T>): Promise<T> => {
    if (savedTimerRef.current) clearTimeout(savedTimerRef.current);
    setSaveState('saving');
    return promise.then(
      (value) => {
        setSaveState('saved');
        savedTimerRef.current = setTimeout(() => setSaveState('idle'), 2200);
        return value;
      },
      (reason) => {
        setSaveState('error');
        throw reason;
      },
    );
  };

  useEffect(() => {
    initOrRefreshSession();
    return () => {
      if (savedTimerRef.current) clearTimeout(savedTimerRef.current);
    };
  }, []);

  const tabUrl = (tab: PatenTab, articleId = selectedArticleId) => {
    if (tab === 'dashboard') return '/launch/app/today';
    if (tab === 'pipeline') return '/launch/app/projects';
    if (tab === 'implementation') return articleId ? `/launch/app/implementation/${encodeURIComponent(articleId)}` : '/launch/app/implementation';
    if (tab === 'workspace' || tab === 'brief' || tab === 'detail' || tab === 'discussion') {
      return articleId
        ? `/launch/app/projects/${encodeURIComponent(articleId)}?view=${tab}`
        : '/launch/app/projects';
    }
    return `/launch/app/${tab}`;
  };

  const selectTab = (tab: PatenTab, articleId?: string, view?: string) => {
    const nextArticleId = articleId || selectedArticleId;
    // Saringan bawaan Pipeline hanya berlaku untuk perpindahan ini.
    setPipelineView(view);
    if (articleId) setSelectedArticleId(articleId);
    setActiveTab(tab);
    navigate(tabUrl(tab, nextArticleId));
  };

  useEffect(() => {
    const next = routeState(location.pathname, location.search);
    setActiveTab(next.tab);
    if (next.articleId) setSelectedArticleId(next.articleId);
  }, [location.pathname, location.search]);

  // Load once on entry; the full workspace snapshot is expensive to poll.
  useEffect(() => {
    let active = true;

    const reload = async () => {
      try {
        const snapshot = await (refreshVersion ? StorageService.refreshWorkspace() : StorageService.loadWorkspace());
        if (!active) return;
        setArticles(snapshot.articles.map(deriveArticleIndicators));
        setSuppliers(snapshot.suppliers);
        setMaterials(snapshot.materials);
        setServices(snapshot.services);
        setTasks(snapshot.tasks);
        setBlockers(snapshot.blockers);
        setDecisions(snapshot.decisions);
        setUpdates(snapshot.updates);
        setApprovals(snapshot.approvals);
        setSyncError(null);
      } catch (reason) {
        if (!active) return;
        setSyncError(
          reason instanceof Error
            ? reason.message
            : 'Data workspace belum dapat dimuat dari database.',
        );
      } finally {
        if (active) { setIsLoading(false); setIsRefreshing(false); }
      }
    };

    void reload();
    const unsubscribeErrors = StorageService.subscribeErrors(setSyncError);

    return () => {
      active = false;
      unsubscribeErrors();
    };
  }, [refreshVersion]);

  // Keyboard shortcut Cmd+K for search
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setShowGlobalSearchModal(true);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Sync Article Changes
  const handleUpdateArticle = (updatedArticle: Article) => {
    if (!canEdit) {
      setSyncError('Akun Anda hanya memiliki akses lihat. Perubahan tidak disimpan.');
      return;
    }
    const currentArticle = articles.find((article) => article.id === updatedArticle.id);
    const isAdvancing = currentArticle
      && stageOrder.indexOf(updatedArticle.stage) > stageOrder.indexOf(currentArticle.stage);
    const requiredGate = requiredGateForStage[updatedArticle.stage];
    if (
      isAdvancing
      && requiredGate
      && !approvals.some((approval) =>
        approval.articleId === updatedArticle.id
        && approval.gateType === requiredGate
        && approval.status === 'Approved')
    ) {
      setSyncError(`Stage ${updatedArticle.stage} memerlukan ${requiredGate} yang sudah disetujui.`);
      return;
    }
    const derivedArticle = deriveArticleIndicators(updatedArticle);
    const previous = articles;
    const newArticles = articles.map((a) =>
      a.id === derivedArticle.id ? derivedArticle : a
    );
    setArticles(newArticles);
    void trackSave(StorageService.saveArticles(newArticles)).catch(() => setArticles(previous));
  };

  // Foto artikel baru baru bisa diunggah setelah artikelnya ada di database.
  const uploadPendingPhotos = async (articleId: string, photos: PendingPhoto[]) => {
    const uploaded: Array<{ url: string; primary: boolean }> = [];
    for (const photo of photos) {
      const optimized = await compressImageForUpload(photo.file);
      const media = await uploadArticleMedia(articleId, optimized, 'REFERENCE');
      uploaded.push({ url: media.url, primary: photo.primary });
    }
    const current = articlesRef.current;
    const next = current.map((article) => {
      if (article.id !== articleId) return article;
      const urls = uploaded.map((photo) => photo.url);
      return {
        ...article,
        mainImage: uploaded.find((photo) => photo.primary)?.url || article.mainImage || urls[0],
        galleryImages: [...(article.galleryImages || []), ...urls],
        lastUpdated: new Date().toISOString(),
      };
    });
    setArticles(next);
    await StorageService.saveArticles(next);
  };

  const handleCreateArticle = (newArticle: Article, photos: PendingPhoto[] = []) => {
    if (!canCreate) {
      setSyncError('Anda tidak memiliki izin membuat artikel.');
      return;
    }
    const previous = articles;
    const createdArticle = deriveArticleIndicators(newArticle);
    const updated = [createdArticle, ...articles];
    setArticles(updated);
    void StorageService.saveArticles(updated).then(
      () => {
        if (!photos.length) return;
        void uploadPendingPhotos(createdArticle.id, photos).catch((reason) => setSyncError(
          `Artikel tersimpan, tetapi foto gagal diunggah: ${reason instanceof Error ? reason.message : 'coba lagi dari Edit artikel.'}`,
        ));
      },
      () => setArticles(previous),
    );
    selectTab('workspace', createdArticle.id);
  };

  const handleDeleteArticle = (articleId: string) => {
    if (!canEdit) {
      setSyncError('Akun Anda hanya memiliki akses lihat. Artikel tidak dihapus.');
      return;
    }
    const previous = articles;
    const remaining = articles.filter((article) => article.id !== articleId);
    if (remaining.length === previous.length) return;
    setArticles(remaining);
    // persistCollection menulis tombstone (is_deleted) untuk id yang hilang.
    void StorageService.saveArticles(remaining).catch(() => setArticles(previous));
    if (selectedArticleId === articleId) {
      selectTab('pipeline');
    }
  };

  const handleAddProgressUpdate = (newUpdate: ProgressUpdate) => {
    if (!canEdit) return;
    const previous = updates;
    const updated = [newUpdate, ...updates];
    setUpdates(updated);
    void StorageService.saveUpdates(updated).catch(() => setUpdates(previous));
  };

  const handleUpdateApproval = (updatedApproval: ApprovalGate) => {
    if (!canDecideApproval) return;
    const previous = approvals;
    const updated = approvals.map((a) =>
      a.id === updatedApproval.id ? updatedApproval : a
    );
    setApprovals(updated);
    void StorageService.saveApprovals(updated).catch(() => setApprovals(previous));

    // Approval updates article counters, while stage movement remains explicit and gated.
    if (updatedApproval.articleCode) {
      const relatedArt = articles.find((a) => a.code === updatedApproval.articleCode);
      if (relatedArt) {
        const newArt: Article = {
          ...relatedArt,
          pendingApprovalCount: updated.filter(
            (approval) => approval.articleId === relatedArt.id && approval.status === 'Pending',
          ).length,
          lastUpdated: new Date().toISOString().split('T')[0],
        };
        handleUpdateArticle(newArt);
      }
    }
  };

  const handleCreateApprovalRequest = (newApproval: ApprovalGate) => {
    if (!canEdit) return;
    const previous = approvals;
    const updated = [newApproval, ...approvals];
    setApprovals(updated);
    void StorageService.saveApprovals(updated).catch(() => setApprovals(previous));
  };

  // Task & Blocker Handlers
  const handleUpdateTask = (updatedTask: TaskItem) => {
    if (!canEdit) return;
    const previous = tasks;
    const updated = tasks.map((t) => (t.id === updatedTask.id ? updatedTask : t));
    setTasks(updated);
    void StorageService.saveTasks(updated).catch(() => setTasks(previous));
  };

  const handleCreateTask = (newTask: TaskItem) => {
    if (!canEdit) return;
    const previous = tasks;
    const updated = [newTask, ...tasks];
    setTasks(updated);
    void StorageService.saveTasks(updated).catch(() => setTasks(previous));
  };

  const handleDeleteTask = (taskId: string) => {
    if (!canEdit) return;
    const previous = tasks;
    const updated = tasks.filter((t) => t.id !== taskId);
    setTasks(updated);
    void StorageService.saveTasks(updated).catch(() => setTasks(previous));
  };

  const handlePurgeTasks = (taskIds: string[]) => {
    if (!canEdit || !taskIds.length) return;
    const idSet = new Set(taskIds);
    const previous = tasks;
    const updated = tasks.filter((t) => !idSet.has(t.id));
    setTasks(updated);
    void StorageService.saveTasks(updated).catch(() => setTasks(previous));
  };

  const handleResolveBlocker = (blockerId: string) => {
    if (!canEdit) return;
    const previous = blockers;
    const updated = blockers.filter((b) => b.id !== blockerId);
    setBlockers(updated);
    void StorageService.saveBlockers(updated).catch(() => setBlockers(previous));

    // Reduce blocker count on matching article
    const targetBlocker = blockers.find((b) => b.id === blockerId);
    if (targetBlocker) {
      const art = articles.find((a) => a.code === targetBlocker.articleCode);
      if (art) {
        const newArt: Article = {
          ...art,
          blockerCount: Math.max(0, art.blockerCount - 1),
          scheduleHealth: art.blockerCount - 1 <= 0 ? 'On Track' : 'At Risk',
        };
        handleUpdateArticle(newArt);
      }
    }
  };

  const handleCreateBlocker = (newBlocker: BlockerItem) => {
    if (!canEdit) return;
    const previous = blockers;
    const updated = [newBlocker, ...blockers];
    setBlockers(updated);
    void StorageService.saveBlockers(updated).catch(() => setBlockers(previous));

    // Increase blocker count on article
    const art = articles.find((a) => a.code === newBlocker.articleCode);
    if (art) {
      const newArt: Article = {
        ...art,
        blockerCount: art.blockerCount + 1,
        scheduleHealth: 'At Risk',
      };
      handleUpdateArticle(newArt);
    }
  };

  const handleResolveDecision = (decisionId: string, choice: string) => {
    if (!canEdit) return;
    const previous = decisions;
    const updated = decisions.filter((d) => d.id !== decisionId);
    setDecisions(updated);
    void Promise.all([
      StorageService.resolveDecision(decisionId, choice),
      StorageService.saveDecisions(updated),
    ]).catch(() => setDecisions(previous));
  };

  // Master Data Handlers
  const handleAddSupplier = (newSup: Supplier) => {
    if (!canEdit) return;
    const previous = suppliers;
    const updated = [newSup, ...suppliers];
    setSuppliers(updated);
    void StorageService.saveSuppliers(updated).catch(() => setSuppliers(previous));
  };

  const handleUpdateSupplier = (updatedSup: Supplier) => {
    if (!canEdit) return;
    const previous = suppliers;
    const updated = suppliers.map((s) => (s.id === updatedSup.id ? updatedSup : s));
    setSuppliers(updated);
    void StorageService.saveSuppliers(updated).catch(() => setSuppliers(previous));
  };

  const handleDeleteSupplier = (id: string) => {
    if (!canEdit) return;
    const previous = suppliers;
    const updated = suppliers.filter((s) => s.id !== id);
    setSuppliers(updated);
    void StorageService.saveSuppliers(updated).catch(() => setSuppliers(previous));
  };

  const handleAddMaterial = (newMat: MaterialMaster) => {
    if (!canEdit) return;
    const previous = materials;
    const updated = [newMat, ...materials];
    setMaterials(updated);
    void StorageService.saveMaterials(updated).catch(() => setMaterials(previous));
  };

  const handleUpdateMaterial = (updatedMat: MaterialMaster) => {
    if (!canEdit) return;
    const previous = materials;
    const updated = materials.map((m) => (m.id === updatedMat.id ? updatedMat : m));
    setMaterials(updated);
    void StorageService.saveMaterials(updated).catch(() => setMaterials(previous));
  };

  const handleDeleteMaterial = (id: string) => {
    if (!canEdit) return;
    const previous = materials;
    const updated = materials.filter((m) => m.id !== id);
    setMaterials(updated);
    void StorageService.saveMaterials(updated).catch(() => setMaterials(previous));
  };

  const handleAddService = (newSvc: ServiceMaster) => {
    if (!canEdit) return;
    const previous = services;
    const updated = [newSvc, ...services];
    setServices(updated);
    void StorageService.saveServices(updated).catch(() => setServices(previous));
  };

  const handleUpdateService = (updatedSvc: ServiceMaster) => {
    if (!canEdit) return;
    const previous = services;
    const updated = services.map((s) => (s.id === updatedSvc.id ? updatedSvc : s));
    setServices(updated);
    void StorageService.saveServices(updated).catch(() => setServices(previous));
  };

  const handleDeleteService = (id: string) => {
    if (!canEdit) return;
    const previous = services;
    const updated = services.filter((s) => s.id !== id);
    setServices(updated);
    void StorageService.saveServices(updated).catch(() => setServices(previous));
  };

  // Filter Articles by Business Unit.
  // "Semua Unit Bisnis" (default) menampilkan seluruh artikel — sebelumnya cek
  // hanya cocok dengan 'Semua' sehingga default justru mengosongkan daftar.
  const filteredArticles = articles.filter((a) => {
    if (isAllBusinessUnits(selectedUnit)) return true;
    return a.businessUnit === selectedUnit;
  });
  const scopedArticleIds = new Set(filteredArticles.map(article => article.id));
  const inBusinessScope = (articleId?: string) => isAllBusinessUnits(selectedUnit) || (Boolean(articleId) && scopedArticleIds.has(articleId ?? ''));
  const scopedTasks = tasks.filter(task => inBusinessScope(task.articleId));
  const scopedBlockers = blockers.filter(blocker => inBusinessScope(blocker.articleId));
  const scopedDecisions = decisions.filter(decision => inBusinessScope(decision.articleId));
  const scopedApprovals = approvals.filter(approval => inBusinessScope(approval.articleId));

  const activeArticle =
    articles.find((a) => a.id === selectedArticleId) || (activeTab === 'discussion' ? undefined : articles[0]);

  const editingArticle = editingArticleId
    ? articles.find((article) => article.id === editingArticleId) || null
    : null;

  const openArticleEditor = (articleId: string) => {
    setEditingArticleId(articleId);
    setShowQuickCreateModal(true);
  };

  // Selalu bersihkan target edit, agar "Tambah Artikel" tidak membuka modal
  // dalam mode edit setelah sebelumnya dipakai untuk mengubah artikel.
  const handleDuplicateArticle = (articleId: string) => {
    if (!canCreate) return;
    const source = articles.find((a) => a.id === articleId);
    if (!source) return;
    const baseCode = source.code.replace(/-V\d+$/i, '');
    let suffix = 2;
    let nextCode = `${baseCode}-V${suffix}`;
    const existingCodes = new Set(articles.map((a) => a.code.toUpperCase()));
    while (existingCodes.has(nextCode.toUpperCase())) {
      suffix += 1;
      nextCode = `${baseCode}-V${suffix}`;
    }
    const now = new Date().toISOString();
    const cloned: Article = deriveArticleIndicators({
      ...source,
      id: crypto.randomUUID(),
      code: nextCode,
      name: `${source.name} (Copy V${suffix})`,
      stage: 'Prospect',
      status: 'Draft',
      sampleIterations: [],
      batches: [],
      scenarios: [],
      blockerCount: 0,
      pendingApprovalCount: 0,
      costConfidence: 'Medium - Quoted',
      lastUpdated: now,
    });
    const previous = articles;
    const next = [cloned, ...articles];
    setArticles(next);
    setSelectedArticleId(cloned.id);
    selectTab('workspace', cloned.id);
    void StorageService.saveArticles(next).catch(() => setArticles(previous));
  };

  const handleOpenQuickCreate = () => {
    setEditingArticleId(null);
    setShowQuickCreateModal(true);
  };

  const handleSignOut = async () => {
    try {
      setSignOutError(false);
      await signOut();
      navigate('/launch/login', { replace: true });
    } catch { setSignOutError(true); }
  };

  const pendingApprovals = scopedApprovals.filter((a) => a.status === 'Pending');
  const pendingApprovalsCount = pendingApprovals.length;
  const blockedTasksCount = scopedBlockers.length;
  const activeTasksCount = scopedTasks.filter((t) => t.status !== 'Completed').length;
  const pendingDecisionsCount = scopedDecisions.filter((d) => d.status === 'Pending').length;
  const menuBadges = {
    dashboard: scopedBlockers.length + pendingApprovals.length + pendingDecisionsCount + (notif.countsByCategory.discussion || 0),
    pipeline: notif.launchBadges?.pipeline || filteredArticles.filter((a) => a.scheduleHealth === 'At Risk').length,
    implementation: notif.launchBadges?.implementation || updates.length,
    tasks: activeTasksCount + scopedBlockers.length + pendingDecisionsCount,
    approvals: pendingApprovals.length,
    calendar: scopedTasks.filter((t) => t.status !== 'Completed' && Boolean(t.dueDate)).length,
  };

  if (isLoading) {
    return (
      <main className="paten-shell min-h-screen grid place-items-center p-6">
        <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-lg">
          <div className="mx-auto mb-4 grid h-12 w-12 place-items-center rounded-xl bg-[#087E79] text-sm font-black text-white">
            PL
          </div>
          <h1 className="text-base font-extrabold text-slate-900">Menyiapkan PATEN Workspace</h1>
          <p className="mt-2 text-xs leading-5 text-slate-500">
            Menyinkronkan artikel, workflow, master data, dan aktivitas tim.
          </p>
          <div className="mt-5 h-1.5 overflow-hidden rounded-full bg-slate-200">
            <div className="h-full w-2/3 animate-pulse rounded-full bg-[#087E79]" />
          </div>
        </div>
      </main>
    );
  }

  return (
    <div className="paten-shell min-h-screen text-slate-900 font-sans antialiased selection:bg-[#087E79]/20 selection:text-[#087E79]">
      {signOutError && <p role="alert" className="bg-rose-50 px-4 py-2 text-sm text-rose-800">Belum bisa keluar. Coba lagi dari menu akun.</p>}
      {syncError && (
        <div className="paten-floating-toast fixed right-3 z-[70] max-w-[calc(100vw-1.5rem)] sm:max-w-sm rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-900 shadow-lg">
          Perubahan tetap terlihat di layar, tetapi sinkronisasi database perlu diperiksa: {syncError}
        </div>
      )}
      {/* Navbar */}
      <Navbar
        activeBusinessUnit={selectedUnit}
        onSelectBusinessUnit={setSelectedUnit}
        onOpenQuickCreate={handleOpenQuickCreate}
        pendingApprovals={pendingApprovals}
        onOpenGlobalSearch={() => setShowGlobalSearchModal(true)}
        onSelectTab={(tab) => selectTab(tab as PatenTab)}
        onSignOut={() => void handleSignOut()}
        activeTab={activeTab}
        currentUser={currentUser}
        canCreate={canCreate}
        syncHealthy={!syncError}
        isRefreshing={isRefreshing}
        onRefresh={() => {
          if (isRefreshing) return;
          setIsRefreshing(true);
          setRefreshVersion(version => version + 1);
          void notif.refetch();
        }}
        notificationItems={notif.items}
        activeAlarms={notif.activeAlarms}
        snoozedAlarms={notif.snoozedAlarms}
        notificationCounts={notif.countsByCategory}
        notificationSeverityCounts={notif.countsBySeverity}
        isNotificationUnread={notif.isUnread}
        onMarkNotificationRead={notif.markAsRead}
        onMarkAllNotificationsRead={notif.markAllAsRead}
        onSnoozeNotification={notif.snoozeItem}
        onUnsnoozeAllNotifications={notif.unsnoozeAll}
        onDismissNotification={notif.dismissItem}
        alarmPrefs={notif.alarmPrefs}
        onUpdateAlarmPrefs={notif.updateAlarmPrefs}
        browserPermission={notif.browserPermission}
        onRequestBrowserPermission={notif.requestBrowserPermission}
        onTestAlarmSound={notif.testAlarmSound}
        canEscalate={canEdit}
        workspaceScope={notif.activeScope}
        onChangeWorkspaceScope={notif.setActiveScope}
        canViewAllWorkspaces={access.both}
        onRefreshNotifications={() => void notif.refetch()}
        onSelectNotification={(item) => {
          if (item.workspace === 'creative') {
            if (access.both) {
              navigate('/launch/app/creative?section=' + (item.targetSection || 'overview'));
            }
            return;
          }
          if (item.articleId && item.targetSection === 'discussion') {
            selectTab('discussion', item.articleId);
            return;
          }
          if (item.targetSection) {
            selectTab(item.targetSection as PatenTab, item.articleId);
          }
        }}
      />

      {/* Main Body Layout */}
      <Sidebar
        canSwitchWorkspace={access.both}
        canManageAccess={access.admin}
        activeTab={activeTab}
        onSelectTab={(tab) => selectTab(tab as PatenTab)}
        isCollapsed={isSidebarCollapsed}
        onToggleCollapse={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
        pendingApprovalsCount={pendingApprovalsCount}
        blockedTasksCount={blockedTasksCount}
        menuBadges={menuBadges}
      />

      <div className={`paten-main ${isSidebarCollapsed ? 'md:pl-[56px]' : 'md:pl-[208px]'} transition-all duration-200 min-h-screen flex flex-col`}>
        {/* Sticky Article Header (when inspecting specific article views) */}
        {activeArticle &&
          ['brief', 'workspace', 'implementation', 'detail', 'discussion'].includes(activeTab) && (
            <ArticleStickyHeader
              article={activeArticle}
              activeTab={activeTab as 'brief' | 'workspace' | 'implementation' | 'detail' | 'discussion'}
              onSelectTab={(tab) => selectTab(tab)}
              onBack={() => selectTab('pipeline')}
              onRequestApproval={() => selectTab('approvals')}
              discussionCount={notif.launchBadges?.articleDiscussions?.[activeArticle.id] ?? 0}
            />
          )}

        {/* View Switcher Engine */}
        <main className="p-3 sm:p-4">
        <Suspense fallback={<div className="flex items-center justify-center py-20"><div className="h-6 w-6 animate-spin rounded-full border-2 border-slate-300 border-t-[#087E79]" /></div>}>
          {activeTab === 'dashboard' && (
            <DashboardView
              articles={filteredArticles}
              pendingApprovals={pendingApprovals}
              decisions={scopedDecisions}
              blockers={scopedBlockers}
              activeBusinessUnit={selectedUnit}
              onOpenArticle={(artId, initialTab) => {
                selectTab(initialTab || 'workspace', artId);
              }}
              onSelectTab={(tab, view) => selectTab(tab as PatenTab, undefined, view)}
              onOpenQuickCreate={handleOpenQuickCreate}
              canCreate={canCreate}
            />
          )}

          {activeTab === 'pipeline' && (
            <ArticlePipelineView
              articles={filteredArticles}
              initialSavedView={pipelineView}
              activeBusinessUnit={selectedUnit}
              onOpenArticle={(artId, initialTab) => {
                selectTab(initialTab || 'workspace', artId);
              }}
              onDeleteArticle={canEdit ? handleDeleteArticle : undefined}
              onEditArticle={canEdit ? openArticleEditor : undefined}
              onDuplicateArticle={canCreate ? handleDuplicateArticle : undefined}
              onOpenQuickCreate={handleOpenQuickCreate}
              canCreate={canCreate}
            />
          )}

          {activeTab === 'workspace' && activeArticle && (
            <ArticleWorkspaceView
              key={`ws-${activeArticle.id}`}
              article={activeArticle}
              masterMaterials={materials}
              masterSuppliers={suppliers}
              masterServices={services}
              updates={updates}
              onUpdateArticle={handleUpdateArticle}
              onAddUpdate={handleAddProgressUpdate}
              onNavigateToDetail={() => selectTab('detail')}
              onNavigateToImplementation={() => selectTab('implementation')}
              saveStatus={<SaveStatus state={saveState} />}
              onEditArticle={canEdit ? openArticleEditor : undefined}
            />
          )}

          {activeTab === 'implementation' && (
            <ArticleImplementationView
              articles={filteredArticles}
              selectedArticleId={selectedArticleId}
              onSelectArticleId={(articleId) => selectTab('implementation', articleId)}
              masterMaterials={materials}
              masterSuppliers={suppliers}
              masterServices={services}
              updates={updates}
              onUpdateArticle={handleUpdateArticle}
              onAddUpdate={handleAddProgressUpdate}
              onNavigateToDetail={() => selectTab('detail')}
              currentUserName={currentUser?.name}
              onNavigateToDiscussion={id => selectTab('discussion', id)}
              currentUserAvatar={currentUser?.avatarUrl}
              saveStatus={<SaveStatus state={saveState} />}
            />
          )}

          {activeTab === 'brief' && activeArticle && (
            <ArticleBriefView
              key={`brief-${activeArticle.id}`}
              article={activeArticle}
              onUpdateArticle={handleUpdateArticle}
            />
          )}

          {activeTab === 'detail' && activeArticle && (
            <ArticleDetailView key={`detail-${activeArticle.id}`} article={activeArticle} />
          )}
          {activeTab === 'discussion' && activeArticle && currentUser && (
            <ProjectDiscussion scope="article" projectId={activeArticle.id} userId={currentUser.id} canPost={canEdit || canCreate} />
          )}
          {activeTab === 'discussion' && !activeArticle && (
            <p role="status" className="text-sm text-slate-600">Artikel untuk diskusi tidak ditemukan atau tidak dapat diakses.</p>
          )}

          {activeTab === 'master' && (
            <MasterDataView
              suppliers={suppliers}
              materials={materials}
              services={services}
              onAddSupplier={handleAddSupplier}
              onUpdateSupplier={handleUpdateSupplier}
              onDeleteSupplier={handleDeleteSupplier}
              onAddMaterial={handleAddMaterial}
              onUpdateMaterial={handleUpdateMaterial}
              onDeleteMaterial={handleDeleteMaterial}
              onAddService={handleAddService}
              onUpdateService={handleUpdateService}
              onDeleteService={handleDeleteService}
            />
          )}

          {activeTab === 'approvals' && (
            <ApprovalsView
              articles={filteredArticles}
              approvals={scopedApprovals}
              onUpdateApproval={handleUpdateApproval}
              onCreateApproval={handleCreateApprovalRequest}
              currentUserName={currentUser?.name || 'Pengguna Aktif'}
              canRequest={canEdit}
              canDecide={canDecideApproval}
            />
          )}

          {activeTab === 'tasks' && (
            <TasksView
              articles={filteredArticles}
              tasks={scopedTasks}
              blockers={scopedBlockers}
              decisions={scopedDecisions}
              onUpdateTask={canEdit ? handleUpdateTask : undefined}
              onCreateTask={canEdit ? handleCreateTask : undefined}
              onDeleteTask={canEdit ? handleDeleteTask : undefined}
              onPurgeTasks={canEdit ? handlePurgeTasks : undefined}
              onResolveBlocker={canEdit ? handleResolveBlocker : undefined}
              onCreateBlocker={canEdit ? handleCreateBlocker : undefined}
              onResolveDecision={canEdit ? handleResolveDecision : undefined}
              currentUserName={currentUser?.name}
              currentUserId={currentUser?.id}
            />
          )}

          {activeTab === 'calendar' && (
            <CalendarView
              articles={filteredArticles}
              tasks={scopedTasks}
              activeBusinessUnit={selectedUnit}
              onSelectBusinessUnit={setSelectedUnit}
              onSelectArticle={(artId, initialTab) => {
                selectTab(initialTab ? (initialTab as PatenTab) : 'workspace', artId);
              }}
              onUpdateArticle={handleUpdateArticle}
            />
          )}

          {activeTab === 'reports' && (
            <ReportsView articles={filteredArticles} />
          )}
        </Suspense>
        </main>

        {/* Bottom Navigation for Mobile */}
        <BottomNav
          canSwitchWorkspace={access.both}
          canManageAccess={access.admin}
          activeTab={activeTab}
          onSelectTab={(tab) => selectTab(tab as PatenTab)}
          onOpenQuickCreate={handleOpenQuickCreate}
          pendingApprovalsCount={pendingApprovalsCount}
          activeBusinessUnit={selectedUnit}
          onSelectBusinessUnit={setSelectedUnit}
        onSignOut={() => void handleSignOut()}
          canCreate={canCreate}
          menuBadges={menuBadges}
        />
      </div>

      {/* Quick Create Modal */}
      <Suspense fallback={null}>
      {showQuickCreateModal && (
        <QuickCreateModal
          isOpen={showQuickCreateModal}
          onClose={() => {
            setShowQuickCreateModal(false);
            setEditingArticleId(null);
          }}
          activeBusinessUnit={selectedUnit}
          materials={materials}
          onCreateArticle={handleCreateArticle}
          ownerName={currentUser?.name}
          editArticle={editingArticle}
          onUpdateArticle={handleUpdateArticle}
          existingCodes={articles
            .filter((article) => article.id !== editingArticleId)
            .map((article) => article.code)}
          onUploadPhoto={
            editingArticleId
              ? async (file) => {
                  // Perkecil di browser dulu: menghemat kuota bandwidth unggah
                  // sekaligus storage Cloudinary, tanpa mengubah alur upload.
                  const optimized = await compressImageForUpload(file);
                  const uploaded = await uploadArticleMedia(editingArticleId, optimized, 'REFERENCE');
                  return uploaded.url;
                }
              : undefined
          }
        />
      )}

      {/* Global Search Modal */}
      {showGlobalSearchModal && (
        <GlobalSearchModal
          isOpen={showGlobalSearchModal}
          onClose={() => setShowGlobalSearchModal(false)}
          articles={articles}
          materials={materials}
          suppliers={suppliers}
          tasks={tasks}
          onSelectArticle={(id) => {
            selectTab('workspace', id);
          }}
          onSelectTab={(tab) => selectTab(tab as PatenTab)}
        />
      )}
      </Suspense>

    </div>
  );
}
