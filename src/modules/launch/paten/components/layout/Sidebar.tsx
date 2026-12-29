/**
 * Product Launch OS 3.0 - Sidebar Navigation (Desktop)
 */

import React, { useEffect, useState } from 'react';
import { Link } from '@/app/router/simpleRouter';
import {
  LayoutDashboard,
  Kanban,
  Rocket,
  CheckSquare,
  FileCheck2,
  Calendar,
  Database,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  Settings,
  Sparkles,
  Sun,
  Moon,
} from 'lucide-react';

interface SidebarProps {
  activeTab: string;
  onSelectTab: (tab: string) => void;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  pendingApprovalsCount: number;
  blockedTasksCount: number;
  canSwitchWorkspace: boolean;
  canManageAccess: boolean;
  menuBadges?: {
    dashboard?: number;
    pipeline?: number;
    implementation?: number;
    tasks?: number;
    approvals?: number;
    calendar?: number;
  };
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  onSelectTab,
  isCollapsed,
  onToggleCollapse,
  pendingApprovalsCount,
  blockedTasksCount,
  canSwitchWorkspace,
  canManageAccess,
  menuBadges,
}) => {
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

  const dashboardBadge = menuBadges?.dashboard ?? 0;
  const pipelineBadge = menuBadges?.pipeline ?? 0;
  const tasksBadge = menuBadges?.tasks ?? blockedTasksCount;
  const approvalsBadge = menuBadges?.approvals ?? pendingApprovalsCount;
  // Halaman detail artikel tetap menyorot Pipeline sebagai induknya.
  const currentTab = ['workspace', 'brief', 'detail', 'discussion'].includes(activeTab) ? 'pipeline' : activeTab;
  const groupStart: Record<string, string> = { dashboard: 'Produk', tasks: 'Operasional', master: 'Data' };

  const menuItems = [
    {
      id: 'dashboard',
      label: 'Dashboard',
      icon: LayoutDashboard,
      badge: dashboardBadge > 0 ? `${dashboardBadge}` : undefined,
      badgeColor: 'bg-[#087E79]',
    },
    {
      id: 'pipeline',
      label: 'Article Pipeline',
      icon: Kanban,
      badge: pipelineBadge > 0 ? `${pipelineBadge}` : undefined,
      badgeColor: 'bg-indigo-600',
    },
    {
      id: 'implementation',
      label: 'Implementasi Artikel',
      icon: Rocket,
      badge: undefined,
      badgeColor: 'bg-[#087E79]',
    },
    {
      id: 'tasks',
      label: 'Tasks & Updates',
      icon: CheckSquare,
      badge: tasksBadge > 0 ? `${tasksBadge}` : undefined,
      badgeColor: 'bg-[#C83B3B]',
    },
    {
      id: 'approvals',
      label: 'Approvals Gate',
      icon: FileCheck2,
      badge: approvalsBadge > 0 ? `${approvalsBadge}` : undefined,
      badgeColor: 'bg-[#B86A05]',
    },
    {
      id: 'calendar',
      label: 'Calendar',
      icon: Calendar,
      badge: undefined,
      badgeColor: 'bg-indigo-600',
    },
    { id: 'master', label: 'Master Data', icon: Database },
    { id: 'reports', label: 'Reports & KPI', icon: BarChart3 },
  ];

  return (
    <aside
      className={`paten-sidebar hidden md:flex flex-col fixed z-20 transition-all duration-200 ${
        isCollapsed ? 'w-14' : 'w-52'
      }`}
    >
      {/* Menu List */}
      <nav className="min-h-0 flex-1 overflow-y-auto px-2 py-2 space-y-0.5">
        {canSwitchWorkspace && (
          <div className="space-y-1 pb-1">
            <Link to="/launch/app" title="Pilih ruang kerja" className="flex items-center gap-2 rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800">
              <ChevronLeft className="h-4 w-4 shrink-0" />{!isCollapsed && 'Pilih ruang kerja'}
            </Link>
            <Link to="/launch/app/creative" title="Creative Hub (Konten & AI)" className="flex items-center gap-2 rounded-xl bg-indigo-50 px-3 py-1.5 text-xs font-bold text-indigo-700 hover:bg-indigo-100 dark:bg-indigo-500/15 dark:text-indigo-200 dark:hover:bg-indigo-500/25">
              <Sparkles className="h-4 w-4 shrink-0" />{!isCollapsed && 'Creative Hub & AI'}
            </Link>
          </div>
        )}
        {menuItems.map((item) => {
          const Icon = item.icon;
          const isActive = currentTab === item.id;
          const group = groupStart[item.id];

          return (
            <React.Fragment key={item.id}>
              {group && (isCollapsed
                ? item.id !== 'dashboard' && <div className="mx-2 my-1.5 border-t border-slate-200 dark:border-slate-800" />
                : <p className="px-3 pb-0.5 pt-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">{group}</p>)}
            <button
              type="button"
              aria-current={isActive ? 'page' : undefined}
              onClick={() => onSelectTab(item.id)}
              className={`w-full flex items-center gap-2.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all group relative ${
                isActive
                  ? 'bg-teal-50 text-[#087E79] border border-teal-200/70 font-bold shadow-2xs dark:bg-teal-500/15 dark:text-teal-300 dark:border-teal-500/30'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 border border-transparent dark:text-slate-300 dark:hover:bg-slate-800/80 dark:hover:text-white'
              }`}
              title={isCollapsed ? item.label : undefined}
            >
              <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-[#087E79] dark:text-teal-300' : 'text-slate-400 group-hover:text-slate-600 dark:group-hover:text-slate-200'}`} />

              {!isCollapsed && (
                <span className="truncate flex-1 text-left tracking-tight">{item.label}</span>
              )}

              {/* Badge */}
              {item.badge && (
                <span
                  className={`text-[9px] font-mono font-bold px-1.5 py-0.5 rounded-full text-white ${
                    item.badgeColor || 'bg-[#087E79]'
                  } ${isCollapsed ? 'absolute top-1 right-1' : ''}`}
                >
                  {item.badge}
                </span>
              )}
            </button>
            </React.Fragment>
          );
        })}
      </nav>

      {/* Sticky Footer (shrink-0 prevents overlap with scrollable nav) */}
      <div className="shrink-0 border-t border-slate-200 bg-[var(--pt-surface)] p-2 space-y-1.5 dark:border-slate-800">
        {canManageAccess && (
          <Link
            to="/launch/app/settings"
            title={isCollapsed ? 'Pengaturan & Hak Akses' : undefined}
            className="w-full flex items-center gap-2.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-900 border border-transparent transition-all group dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <Settings className="w-4 h-4 shrink-0 text-slate-400 group-hover:text-slate-600 dark:group-hover:text-slate-200" />
            {!isCollapsed && (
              <span className="truncate flex-1 text-left tracking-tight">Pengaturan & Akses</span>
            )}
          </Link>
        )}

        {/* Theme Toggle + Collapse Row */}
        <div className="flex items-center gap-1.5">
          {isCollapsed ? (
            <button
              type="button"
              onClick={() => setAppTheme(isDarkMode ? 'light' : 'dark')}
              title={isDarkMode ? 'Ganti ke Mode Terang' : 'Ganti ke Mode Gelap'}
              className="flex-1 flex items-center justify-center p-1.5 rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors dark:hover:bg-slate-800"
            >
              {isDarkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-500" />}
            </button>
          ) : (
            <div className="grid flex-1 grid-cols-2 gap-1 rounded-xl border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-800 dark:bg-slate-900/70">
              <button
                type="button"
                onClick={() => setAppTheme('light')}
                className={`flex items-center justify-center gap-1 rounded-lg py-1 text-[11px] font-bold transition-colors ${
                  !isDarkMode
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Sun className="w-3.5 h-3.5 text-amber-500" />
                <span>Terang</span>
              </button>
              <button
                type="button"
                onClick={() => setAppTheme('dark')}
                className={`flex items-center justify-center gap-1 rounded-lg py-1 text-[11px] font-bold transition-colors ${
                  isDarkMode
                    ? 'bg-slate-800 text-white shadow-2xs'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                <Moon className="w-3.5 h-3.5" />
                <span>Gelap</span>
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={onToggleCollapse}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors dark:border-slate-800 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            title={isCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
            aria-label={isCollapsed ? 'Perluas sidebar' : 'Ciutkan sidebar'}
          >
            {isCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        </div>
      </div>
    </aside>
  );
};
