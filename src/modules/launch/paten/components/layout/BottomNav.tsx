/**
 * Product Launch OS 3.0 - Mobile Bottom Navigation
 */

import React, { useState, useEffect } from 'react';
import { Link } from '@/app/router/simpleRouter';
import {
  Home,
  Kanban,
  Plus,
  CheckSquare,
  MoreHorizontal,
  FileCheck2,
  Database,
  BarChart3,
  X,
  Layers,
  Rocket,
  Calendar,
  Settings,
  LogOut,
  Smartphone,
  Sparkles,
  Sun,
  Moon,
} from 'lucide-react';
import { BusinessUnit } from '../../types';
import { useWorkspaceUnits } from '../../../data/businessWorkspace';
import { UNASSIGNED_BUSINESS_UNIT } from '../../services/businessUnits';

interface BottomNavProps {
  activeTab: string;
  onSelectTab: (tab: string) => void;
  onOpenQuickCreate: () => void;
  pendingApprovalsCount: number;
  activeBusinessUnit: BusinessUnit;
  onSelectBusinessUnit: (bu: BusinessUnit) => void;
  onSignOut: () => void;
  canCreate?: boolean;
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

export const BottomNav: React.FC<BottomNavProps> = ({
  activeTab,
  onSelectTab,
  onOpenQuickCreate,
  pendingApprovalsCount,
  activeBusinessUnit,
  onSelectBusinessUnit,
  onSignOut,
  canCreate = false,
  canSwitchWorkspace,
  canManageAccess,
  menuBadges,
}) => {
  const [showMoreSheet, setShowMoreSheet] = useState(false);
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [showIosGuide, setShowIosGuide] = useState(false);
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

  const { data: buList = [] } = useWorkspaceUnits();

  useEffect(() => {
    const handlePrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };
    window.addEventListener('beforeinstallprompt', handlePrompt);
    return () => window.removeEventListener('beforeinstallprompt', handlePrompt);
  }, []);

  const handleInstallClick = () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      deferredPrompt.userChoice.then(() => setDeferredPrompt(null));
    } else {
      const isIos = /iPad|iPhone|iPod/.test(navigator.userAgent) && !(window as any).MSStream;
      if (isIos) {
        setShowIosGuide(!showIosGuide);
      } else {
        alert(
          'Untuk memasang di HP / Laptop:\n1. Klik menu browser (titik 3 di kanan atas)\n2. Pilih "Tambah ke Layar Utama" / "Install Aplikasi"'
        );
      }
    }
  };

  const businessUnits: BusinessUnit[] = [
    'Semua Unit Bisnis',
    ...Array.from(new Set(buList.map((u) => u.name))),
    UNASSIGNED_BUSINESS_UNIT,
  ];

  const homeBadge = menuBadges?.dashboard ?? 0;
  const pipelineBadge = menuBadges?.pipeline ?? 0;
  const tasksBadge = menuBadges?.tasks ?? 0;
  const implementationBadge = menuBadges?.implementation ?? 0;
  const calendarBadge = menuBadges?.calendar ?? 0;
  const approvalsBadge = menuBadges?.approvals ?? pendingApprovalsCount;
  const moreBadge = implementationBadge + calendarBadge + approvalsBadge;

  return (
    <>
      <nav className="paten-bottom-nav md:hidden fixed z-40 px-2 py-1 flex items-center justify-around pb-[env(safe-area-inset-bottom,8px)]">
        {/* Home / Dashboard */}
        <button
          onClick={() => onSelectTab('dashboard')}
          className={`relative flex flex-col items-center justify-center py-1 px-2.5 rounded-lg transition-colors ${
            activeTab === 'dashboard'
              ? 'text-[#087E79] font-bold'
              : 'text-slate-400'
          }`}
        >
          <Home className="w-4 h-4 stroke-[2]" />
          <span className="text-[10px] font-mono mt-0.5">Home</span>
          {homeBadge > 0 && (
            <span className="absolute top-0 right-1 min-w-[15px] h-[15px] px-1 rounded-full bg-sky-600 text-white text-[9px] font-mono font-bold flex items-center justify-center">
              {homeBadge > 99 ? '99+' : homeBadge}
            </span>
          )}
        </button>

        {/* Pipeline */}
        <button
          onClick={() => onSelectTab('pipeline')}
          className={`relative flex flex-col items-center justify-center py-1 px-2.5 rounded-lg transition-colors ${
            ['pipeline', 'workspace', 'brief', 'detail'].includes(activeTab)
              ? 'text-[#087E79] font-bold'
              : 'text-slate-400'
          }`}
        >
          <Kanban className="w-4 h-4 stroke-[2]" />
          <span className="text-[10px] font-mono mt-0.5">Pipeline</span>
          {pipelineBadge > 0 && (
            <span className="absolute top-0 right-1 min-w-[15px] h-[15px] px-1 rounded-full bg-indigo-600 text-white text-[9px] font-mono font-bold flex items-center justify-center">
              {pipelineBadge > 99 ? '99+' : pipelineBadge}
            </span>
          )}
        </button>

        {/* Center Inline Add Button */}
        {canCreate && (
          <button
            onClick={onOpenQuickCreate}
            className="w-10 h-10 rounded-xl bg-[#087E79] text-white flex items-center justify-center shadow-sm hover:bg-[#066864] active:scale-95 transition-transform"
            title="Tambah Artikel"
          >
            <Plus className="w-5 h-5 stroke-[2.5]" />
          </button>
        )}

        {/* Tasks */}
        <button
          onClick={() => onSelectTab('tasks')}
          className={`relative flex flex-col items-center justify-center py-1 px-2.5 rounded-lg transition-colors ${
            activeTab === 'tasks'
              ? 'text-[#087E79] font-bold'
              : 'text-slate-400'
          }`}
        >
          <CheckSquare className="w-4 h-4 stroke-[2]" />
          <span className="text-[10px] font-mono mt-0.5">Tasks</span>
          {tasksBadge > 0 && (
            <span className="absolute top-0 right-1 min-w-[15px] h-[15px] px-1 rounded-full bg-rose-600 text-white text-[9px] font-mono font-bold flex items-center justify-center">
              {tasksBadge > 99 ? '99+' : tasksBadge}
            </span>
          )}
        </button>

        {/* More Sheet Trigger */}
        <button
          onClick={() => setShowMoreSheet(true)}
          className={`flex flex-col items-center justify-center py-1 px-2.5 rounded-lg transition-colors relative ${
            ['approvals', 'master', 'reports', 'calendar', 'implementation'].includes(activeTab)
              ? 'text-[#087E79] font-bold'
              : 'text-slate-400'
          }`}
        >
          <MoreHorizontal className="w-4 h-4 stroke-[2]" />
          <span className="text-[10px] font-mono mt-0.5">Lainnya</span>
          {moreBadge > 0 && (
            <span className="absolute top-0 right-1 min-w-[15px] h-[15px] px-1 rounded-full bg-amber-600 text-white text-[9px] font-mono font-bold flex items-center justify-center">
              {moreBadge > 99 ? '99+' : moreBadge}
            </span>
          )}
        </button>
      </nav>

      {/* More Sheet Modal */}
      {showMoreSheet && (
        <div
          className="paten-fade-in md:hidden fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex flex-col justify-end"
          onClick={(event) => {
            if (event.target === event.currentTarget) setShowMoreSheet(false);
          }}
        >
          <div className="paten-sheet bg-white rounded-t-2xl p-4 border-t border-slate-200 shadow-2xl max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <div>
                <h3 className="font-mono font-bold text-xs text-slate-900 uppercase">Menu & Business Unit</h3>
                <p className="text-[10px] text-slate-400">Akses modul dan ganti brand</p>
              </div>
              <button
                onClick={() => setShowMoreSheet(false)}
                className="p-1 rounded-full bg-slate-100 text-slate-500"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Business Unit Selector in More Sheet */}
            <div className="my-2.5 p-2.5 rounded-xl bg-slate-50 border border-slate-200">
              <div className="flex items-center justify-between gap-2 mb-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
                  <Layers className="w-3.5 h-3.5 text-[#087E79]" />
                  <span>Unit Bisnis Aktif:</span>
                </div>
                <div className="inline-flex items-center gap-0.5 rounded-lg border border-slate-200 bg-white p-0.5">
                  <button
                    type="button"
                    onClick={() => setAppTheme('light')}
                    className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[10px] font-bold ${
                      !isDarkMode ? 'bg-teal-50 text-[#087E79]' : 'text-slate-400'
                    }`}
                  >
                    <Sun className="w-3 h-3" /> Terang
                  </button>
                  <button
                    type="button"
                    onClick={() => setAppTheme('dark')}
                    className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[10px] font-bold ${
                      isDarkMode ? 'bg-slate-800 text-white' : 'text-slate-500'
                    }`}
                  >
                    <Moon className="w-3 h-3" /> Gelap
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {businessUnits.map((bu) => (
                  <button
                    key={bu}
                    onClick={() => {
                      onSelectBusinessUnit(bu);
                      setShowMoreSheet(false);
                    }}
                    className={`py-1.5 px-2 text-[10px] font-mono font-bold rounded-lg text-center truncate border transition-all ${
                      activeBusinessUnit === bu
                        ? 'bg-[#087E79] text-white border-[#087E79] shadow-2xs'
                        : 'bg-white text-slate-700 border-slate-200'
                    }`}
                  >
                    {bu}
                  </button>
                ))}
              </div>
            </div>

            {/* Navigation Grid */}
            <div className="grid grid-cols-2 gap-1.5 mt-2">
              {canSwitchWorkspace && (
                <Link
                  to="/launch/app/creative"
                  onClick={() => setShowMoreSheet(false)}
                  className="flex items-center gap-2.5 p-2.5 rounded-xl bg-indigo-50 border border-indigo-200 text-xs font-bold text-indigo-700"
                >
                  <Sparkles className="w-4 h-4" /> Creative Hub &amp; AI
                </Link>
              )}
              {canSwitchWorkspace && <Link to="/launch/app" className="flex items-center gap-2.5 p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold">
                <Layers className="w-4 h-4" /> Pilih ruang kerja
              </Link>}
              <button
                onClick={() => {
                  onSelectTab('implementation');
                  setShowMoreSheet(false);
                }}
                className="flex items-center gap-2.5 p-2.5 rounded-xl bg-teal-100 border border-[#087E79]/30 text-left text-xs font-bold text-[#087E79]"
              >
                <Rocket className="w-4 h-4 text-[#087E79]" />
                <div className="flex-1 flex items-center justify-between gap-1">
                  <span>Implementasi Artikel</span>
                  {implementationBadge > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full font-mono bg-orange-600 text-white text-[9px]">
                      {implementationBadge}
                    </span>
                  )}
                </div>
              </button>

              <button
                onClick={() => {
                  onSelectTab('calendar');
                  setShowMoreSheet(false);
                }}
                className="flex items-center gap-2.5 p-2.5 rounded-xl bg-teal-50 border border-teal-200 text-left text-xs font-bold text-[#087E79]"
              >
                <Calendar className="w-4 h-4 text-[#087E79]" />
                <div className="flex-1 flex items-center justify-between gap-1">
                  <span>Calendar & Jadwal</span>
                  {calendarBadge > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full font-mono bg-indigo-600 text-white text-[9px]">
                      {calendarBadge}
                    </span>
                  )}
                </div>
              </button>

              <button
                onClick={() => {
                  onSelectTab('approvals');
                  setShowMoreSheet(false);
                }}
                className="flex items-center gap-2.5 p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-left text-xs font-bold text-slate-900"
              >
                <FileCheck2 className="w-4 h-4 text-amber-500" />
                <div className="flex-1 flex items-center justify-between gap-1">
                  <span>Approvals Gate</span>
                  {approvalsBadge > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full font-mono bg-amber-800 text-white text-[9px]">
                      {approvalsBadge}
                    </span>
                  )}
                </div>
              </button>

              <button
                onClick={() => {
                  onSelectTab('master');
                  setShowMoreSheet(false);
                }}
                className="flex items-center gap-2.5 p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-left text-xs font-bold text-slate-900"
              >
                <Database className="w-4 h-4 text-[#087E79]" />
                <span>Master Data</span>
              </button>

              <button
                onClick={() => {
                  onSelectTab('reports');
                  setShowMoreSheet(false);
                }}
                className="flex items-center gap-2.5 p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-left text-xs font-bold text-slate-900"
              >
                <BarChart3 className="w-4 h-4 text-purple-600" />
                <span>Reports & KPI</span>
              </button>

              {canManageAccess && <Link
                to="/launch/app/settings"
                onClick={() => setShowMoreSheet(false)}
                className="flex items-center gap-2.5 p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-left text-xs font-bold text-slate-900"
              >
                <Settings className="w-4 h-4 text-slate-500" />
                <span>Pengaturan & Akses</span>
              </Link>}

              <button
                type="button"
                onClick={handleInstallClick}
                className="flex items-center gap-2.5 p-2.5 rounded-xl bg-teal-50 border border-teal-200 text-left text-xs font-bold text-[#087E79]"
              >
                <Smartphone className="w-4 h-4 text-[#087E79]" />
                <span>Install App ke HP</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowMoreSheet(false);
                  onSignOut();
                }}
                className="flex items-center gap-2.5 p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-left text-xs font-bold text-rose-700"
              >
                <LogOut className="w-4 h-4 text-rose-500" />
                <span>Keluar</span>
              </button>

            </div>

            {/* iOS / PWA Guide Modal */}
            {showIosGuide && (
              <div className="mt-3 p-3 bg-teal-50 border border-teal-200 rounded-xl text-xs space-y-1 text-[#087E79]">
                <p className="font-bold">Cara Pasang Pintasan di iPhone / iOS:</p>
                <ol className="list-decimal list-inside text-[11px] space-y-0.5 text-slate-700">
                  <li>Tekan tombol <strong>Bagikan / Share (ikon kotak panah ke atas)</strong> di bagian bawah Safari.</li>
                  <li>Gulir ke bawah dan pilih <strong>"Tambah ke Layar Utama" (Add to Home Screen)</strong>.</li>
                  <li>Tekan <strong>Tambah (Add)</strong> di kanan atas.</li>
                </ol>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
};
