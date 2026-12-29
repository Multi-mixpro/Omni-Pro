import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  Bell,
  BellRing,
  CheckCheck,
  ClipboardList,
  Clock,
  MessageSquare,
  RefreshCw,
  Send,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { SlideOverDrawer } from '../creative/ui/SlideOverDrawer';
import { escalateAlarmsToTelegram } from './telegramEscalation';
import {
  nextTomorrowMorningWibMs,
  type AlarmPreferences,
  type NotificationCategory,
  type NotificationItem,
} from './useWorkspaceNotifications';

function formatRelativeTime(isoDate: string): string {
  if (!isoDate) return '';
  const diffMs = Date.now() - new Date(isoDate).getTime();
  if (Number.isNaN(diffMs)) return '';
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 1) return 'Baru saja';
  if (mins < 60) return `${mins}m lalu`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}j lalu`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}h lalu`;
  return new Intl.DateTimeFormat('id-ID', { dateStyle: 'short', timeZone: 'Asia/Jakarta' }).format(new Date(isoDate));
}

const categoryStyle: Record<
  NotificationCategory,
  { pill: string; dot: string; iconBg: string }
> = {
  discussion: {
    pill: 'bg-indigo-50 text-indigo-800 border-indigo-200 dark:bg-indigo-500/15 dark:text-indigo-200 dark:border-indigo-500/30',
    dot: 'bg-indigo-600',
    iconBg: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300',
  },
  task: {
    pill: 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-500/15 dark:text-rose-200 dark:border-rose-500/30',
    dot: 'bg-rose-600',
    iconBg: 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300',
  },
  update: {
    pill: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-200 dark:border-amber-500/30',
    dot: 'bg-amber-500',
    iconBg: 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300',
  },
};

export interface NotificationBellProps {
  items: NotificationItem[];
  activeAlarms?: NotificationItem[];
  snoozedAlarms?: NotificationItem[];
  countsByCategory: {
    all: number;
    discussion: number;
    task: number;
    update: number;
  };
  countsBySeverity?: {
    critical: number;
    warning: number;
    totalAlarms: number;
  };
  isUnread: (item: NotificationItem) => boolean;
  onMarkAsRead: (id: string) => void;
  onMarkAllAsRead: () => void;
  onSelectNotification: (item: NotificationItem) => void;
  onRefresh?: () => void;
  onSnooze?: (id: string, durationOrUntilMs: number, isAbsolute?: boolean) => void;
  onUnsnoozeAll?: () => void;
  onDismiss?: (id: string) => void;
  alarmPrefs?: AlarmPreferences;
  onUpdateAlarmPrefs?: (patch: Partial<AlarmPreferences>) => void;
  browserPermission?: NotificationPermission;
  onRequestBrowserPermission?: () => Promise<NotificationPermission>;
  onTestAlarmSound?: () => void;
  canEscalate?: boolean;
  businessUnitId?: string | null;
  workspaceScope?: 'launch' | 'creative' | 'all';
  onChangeWorkspaceScope?: (scope: 'launch' | 'creative' | 'all') => void;
  canViewAllWorkspaces?: boolean;
  currentWorkspace?: 'launch' | 'creative';
  buttonClassName?: string;
  compact?: boolean;
}

type DrawerTab = 'alarm' | 'all' | NotificationCategory;

export function NotificationBell({
  items,
  activeAlarms = [],
  snoozedAlarms = [],
  countsByCategory,
  countsBySeverity,
  isUnread,
  onMarkAsRead,
  onMarkAllAsRead,
  onSelectNotification,
  onRefresh,
  onSnooze,
  onUnsnoozeAll,
  onDismiss,
  alarmPrefs,
  onUpdateAlarmPrefs,
  browserPermission,
  onRequestBrowserPermission,
  onTestAlarmSound,
  canEscalate = false,
  businessUnitId,
  workspaceScope,
  onChangeWorkspaceScope,
  canViewAllWorkspaces = false,
  currentWorkspace,
  buttonClassName,
}: NotificationBellProps) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<DrawerTab>(() => (activeAlarms.length > 0 ? 'alarm' : 'all'));
  const [onlyUnread, setOnlyUnread] = useState(false);
  const [escalatingId, setEscalatingId] = useState<string | null>(null);
  const [escalationNotice, setEscalationNotice] = useState('');
  const [escalationError, setEscalationError] = useState('');
  const [lastBatchSentAt, setLastBatchSentAt] = useState(0);

  const criticalCount = countsBySeverity?.critical ?? activeAlarms.filter((a) => a.severity === 'critical').length;
  const totalAlarms = countsBySeverity?.totalAlarms ?? activeAlarms.length;
  const badgeCount = totalAlarms > 0 ? totalAlarms : countsByCategory.all;
  const hasCritical = criticalCount > 0;

  const prevOpenRef = useRef(false);
  useEffect(() => {
    if (open && !prevOpenRef.current) {
      setTab(activeAlarms.length > 0 ? 'alarm' : 'all');
      setEscalationNotice('');
      setEscalationError('');
    }
    prevOpenRef.current = open;
  }, [open, activeAlarms.length]);

  const filteredItems = useMemo(() => {
    const base =
      tab === 'alarm'
        ? activeAlarms
        : tab === 'all'
          ? items
          : items.filter((item) => item.category === tab);
    return onlyUnread ? base.filter(isUnread) : base;
  }, [tab, activeAlarms, items, onlyUnread, isUnread]);

  const handleEscalate = async (targets: NotificationItem[], key: string) => {
    if (!canEscalate || targets.length === 0) return;
    if (key === 'batch' && Date.now() - lastBatchSentAt < 30_000) {
      setEscalationError('Tunggu 30 detik sebelum mengirim alarm massal lagi.');
      return;
    }
    setEscalatingId(key);
    setEscalationNotice('');
    setEscalationError('');
    try {
      const res = await escalateAlarmsToTelegram(targets, { business_unit_id: businessUnitId });
      if (key === 'batch') setLastBatchSentAt(Date.now());
      setEscalationNotice(`Alarm terkirim ke Telegram (${res.delivery.sent}/${res.delivery.total} chat).`);
    } catch (e) {
      setEscalationError(e instanceof Error ? e.message : 'Gagal mengirim alarm ke Telegram.');
    } finally {
      setEscalatingId(null);
    }
  };

  const tabs: Array<{ id: DrawerTab; label: string; count: number; tone: string }> = [
    {
      id: 'alarm',
      label: 'Alarm',
      count: totalAlarms,
      tone: hasCritical ? 'bg-rose-600 text-white' : 'bg-amber-600 text-white',
    },
    {
      id: 'all',
      label: 'Semua',
      count: countsByCategory.all,
      tone: 'bg-slate-800 text-white dark:bg-slate-200 dark:text-slate-900',
    },
    {
      id: 'discussion',
      label: 'Diskusi',
      count: countsByCategory.discussion,
      tone: 'bg-indigo-600 text-white',
    },
    {
      id: 'update',
      label: 'Update',
      count: countsByCategory.update,
      tone: 'bg-amber-600 text-white',
    },
  ];

  return (
    <>
      <button
        type="button"
        aria-label={hasCritical ? `Pusat Alarm (${criticalCount} kritis)` : 'Pusat Notifikasi & Alarm'}
        aria-expanded={open}
        title={
          hasCritical
            ? `${criticalCount} Alarm Kritis · ${totalAlarms} total alarm`
            : `Notifikasi & Smart Alarm (${countsByCategory.all} belum dibaca)`
        }
        onClick={() => setOpen(true)}
        className={
          buttonClassName ??
          `relative grid h-8 w-8 shrink-0 place-items-center rounded-lg border transition-colors ${
            hasCritical
              ? 'border-rose-300 bg-rose-50 text-rose-700 hover:bg-rose-100 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-300'
              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:bg-slate-800'
          }`
        }
      >
        {hasCritical ? <BellRing className="h-4 w-4" /> : <Bell className="h-4 w-4" />}
        {badgeCount > 0 && (
          <span
            className={`absolute -right-1 -top-1 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 font-mono text-[9px] font-extrabold text-white ring-2 ring-white dark:ring-[#111827] ${
              hasCritical ? 'bg-rose-600' : totalAlarms > 0 ? 'bg-amber-600' : 'bg-indigo-600'
            }`}
          >
            {badgeCount > 99 ? '99+' : badgeCount}
          </span>
        )}
      </button>

      <SlideOverDrawer
        open={open}
        onClose={() => setOpen(false)}
        title="Smart Alarm & Notifikasi"
        subtitle={
          totalAlarms > 0
            ? `${criticalCount} kritis · ${Math.max(0, totalAlarms - criticalCount)} perhatian · ${countsByCategory.all} belum dibaca`
            : 'Semua tenggat, review, dan diskusi terpantau aman.'
        }
        size="md"
      >
        <div className="space-y-3">
          {/* Alarm Controls & Settings Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/80 p-2.5 dark:border-slate-800 dark:bg-slate-900/60">
            <div className="flex flex-wrap items-center gap-1.5">
              {onUpdateAlarmPrefs && alarmPrefs && (
                <button
                  type="button"
                  onClick={() => {
                    const next = !alarmPrefs.soundEnabled;
                    onUpdateAlarmPrefs({ soundEnabled: next });
                    if (next) onTestAlarmSound?.();
                  }}
                  title="Bunyi alarm otomatis saat ada alarm baru"
                  className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition-colors ${
                    alarmPrefs.soundEnabled
                      ? 'border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-500/30 dark:bg-indigo-500/15 dark:text-indigo-200'
                      : 'border-slate-200 bg-white text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400'
                  }`}
                >
                  {alarmPrefs.soundEnabled ? <Volume2 size={12} /> : <VolumeX size={12} />}
                  <span>Suara</span>
                </button>
              )}

              {onRequestBrowserPermission && (
                <button
                  type="button"
                  onClick={() => {
                    if (browserPermission === 'granted' && onUpdateAlarmPrefs && alarmPrefs) {
                      onUpdateAlarmPrefs({ browserPushEnabled: !alarmPrefs.browserPushEnabled });
                    } else {
                      void onRequestBrowserPermission();
                    }
                  }}
                  title="Notifikasi pop-up browser / HP"
                  className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition-colors ${
                    browserPermission === 'granted' && alarmPrefs?.browserPushEnabled
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-200'
                      : 'border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  <BellRing size={12} />
                  <span>{browserPermission === 'granted' && alarmPrefs?.browserPushEnabled ? 'Push Aktif' : 'Aktifkan Push'}</span>
                </button>
              )}

              {onTestAlarmSound && (
                <button
                  type="button"
                  onClick={onTestAlarmSound}
                  className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                >
                  Tes
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              {onRefresh && (
                <button
                  type="button"
                  onClick={onRefresh}
                  title="Segarkan alarm"
                  aria-label="Segarkan alarm"
                  className="grid h-7 w-7 place-items-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                >
                  <RefreshCw size={12} />
                </button>
              )}
              {countsByCategory.all > 0 && (
                <button
                  type="button"
                  onClick={onMarkAllAsRead}
                  className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-2.5 py-1 text-[11px] font-bold text-indigo-700 hover:bg-indigo-100 dark:bg-indigo-500/15 dark:text-indigo-200"
                >
                  <CheckCheck size={12} />
                  <span>Baca semua</span>
                </button>
              )}
            </div>
          </div>

          {/* Workspace Scope Switcher (Strict per-workspace default; dual-workspace users can opt-in to All) */}
          {canViewAllWorkspaces && currentWorkspace && onChangeWorkspaceScope && (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 dark:border-slate-800 dark:bg-slate-900/70">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                Cakupan Alarm:
              </span>
              <div className="inline-flex rounded-lg bg-white p-0.5 border border-slate-200 dark:border-slate-700 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => onChangeWorkspaceScope(currentWorkspace)}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-bold transition-colors ${
                    workspaceScope !== 'all'
                      ? 'bg-slate-900 text-white dark:bg-indigo-600'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                  }`}
                >
                  {currentWorkspace === 'launch' ? 'PATEN Saja' : 'Creative Hub Saja'}
                </button>
                <button
                  type="button"
                  onClick={() => onChangeWorkspaceScope('all')}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-bold transition-colors ${
                    workspaceScope === 'all'
                      ? 'bg-slate-900 text-white dark:bg-indigo-600'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                  }`}
                >
                  Semua Ruang
                </button>
              </div>
            </div>
          )}

          {/* 1-Click Telegram Batch Escalation for Active Alarms */}
          {canEscalate && activeAlarms.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50/70 px-3 py-2 dark:border-rose-500/30 dark:bg-rose-500/10">
              <span className="text-xs font-semibold text-rose-800 dark:text-rose-200">
                {criticalCount > 0
                  ? `${criticalCount} alarm kritis butuh tindakan segera`
                  : `${activeAlarms.length} alarm aktif perlu perhatian`}
              </span>
              <button
                type="button"
                disabled={escalatingId !== null}
                onClick={() => void handleEscalate(activeAlarms, 'batch')}
                className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-rose-700 disabled:opacity-50"
              >
                <Send size={11} />
                <span>{escalatingId === 'batch' ? 'Mengirim…' : 'Kirim Alarm ke Telegram'}</span>
              </button>
            </div>
          )}

          {escalationNotice && (
            <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-200">
              {escalationNotice}
            </p>
          )}
          {escalationError && (
            <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-200">
              {escalationError}
            </p>
          )}

          {/* 4 Segmented Tabs + Unread Toggle */}
          <div className="space-y-2">
            <div className="grid grid-cols-4 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800/80">
              {tabs.map((t) => {
                const active = tab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTab(t.id)}
                    className={`flex items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-bold transition-colors ${
                      active
                        ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                    }`}
                  >
                    <span className="truncate">{t.label}</span>
                    {t.count > 0 && (
                      <span className={`inline-flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 font-mono text-[9px] font-bold ${t.tone}`}>
                        {t.count > 99 ? '99+' : t.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between px-0.5 text-[11px]">
              <label className="inline-flex cursor-pointer items-center gap-1.5 font-semibold text-slate-600 dark:text-slate-400">
                <input
                  type="checkbox"
                  checked={onlyUnread}
                  onChange={(e) => setOnlyUnread(e.target.checked)}
                />
                <span>Hanya belum dibaca</span>
              </label>
              <span className="font-mono text-slate-400">{filteredItems.length} item</span>
            </div>
          </div>

          {/* Feed Items */}
          <div className="space-y-2">
            {filteredItems.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 py-10 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-400">
                {tab === 'alarm' ? 'Tidak ada alarm aktif. Semua target aman!' : 'Belum ada notifikasi pada kategori ini.'}
              </div>
            ) : (
              filteredItems.slice(0, 40).map((item) => {
                const unread = isUnread(item);
                const isAlarm = item.severity === 'critical' || item.severity === 'warning';
                const style = categoryStyle[item.category];
                const Icon =
                  item.severity === 'critical'
                    ? AlertOctagon
                    : item.severity === 'warning'
                      ? AlertTriangle
                      : item.category === 'discussion'
                        ? MessageSquare
                        : item.category === 'task'
                          ? ClipboardList
                          : Sparkles;
                const iconBoxClass =
                  item.severity === 'critical'
                    ? 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300'
                    : item.severity === 'warning'
                      ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
                      : style.iconBg;
                const pillClass =
                  item.severity === 'critical'
                    ? 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/20 dark:text-rose-200'
                    : item.severity === 'warning'
                      ? 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/20 dark:text-amber-200'
                      : style.pill;

                return (
                  <div
                    key={item.id}
                    className={`rounded-xl border p-3 transition-colors ${
                      item.severity === 'critical'
                        ? 'border-rose-200 bg-rose-50/40 dark:border-rose-500/30 dark:bg-rose-500/10'
                        : unread
                          ? 'border-indigo-200 bg-indigo-50/30 dark:border-indigo-500/30 dark:bg-indigo-500/10'
                          : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/40'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onMarkAsRead(item.id);
                        setOpen(false);
                        onSelectNotification(item);
                      }}
                      className="flex w-full items-start gap-2.5 text-left"
                    >
                      <span className={`mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg ${iconBoxClass}`}>
                        <Icon className="h-3.5 w-3.5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-1">
                          <div className="flex flex-wrap items-center gap-1">
                            <span className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${pillClass}`}>
                              {item.badgeLabel}
                            </span>
                            {workspaceScope === 'all' && (
                              <span
                                className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wide ${
                                  item.workspace === 'launch'
                                    ? 'bg-teal-100 text-teal-800 dark:bg-teal-500/20 dark:text-teal-200'
                                    : 'bg-indigo-100 text-indigo-800 dark:bg-indigo-500/20 dark:text-indigo-200'
                                }`}
                              >
                                {item.workspace === 'launch' ? 'PATEN' : 'Creative'}
                              </span>
                            )}
                          </div>
                          <span className="font-mono text-[10px] text-slate-400">
                            {formatRelativeTime(item.createdAt)}
                          </span>
                        </div>
                        <p className="mt-1 line-clamp-2 text-xs font-bold text-slate-900 dark:text-slate-100">
                          {item.title}
                        </p>
                        <p className="mt-0.5 line-clamp-2 text-[11px] text-slate-600 dark:text-slate-400">
                          {item.body}
                        </p>
                      </div>
                      {unread && (
                        <span
                          title="Belum dibaca"
                          className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                            item.severity === 'critical' ? 'bg-rose-600' : style.dot
                          }`}
                        />
                      )}
                    </button>

                    {/* Alarm Inline Quick Actions: Snooze / Telegram / Dismiss */}
                    {isAlarm && (onSnooze || onDismiss || canEscalate) && (
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5 border-t border-slate-200/70 pt-2 dark:border-slate-800">
                        <div className="flex flex-wrap items-center gap-1">
                          {onSnooze && (
                            <>
                              <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-slate-400">
                                <Clock size={10} /> Tunda:
                              </span>
                              <button
                                type="button"
                                onClick={() => onSnooze(item.id, 30 * 60_000)}
                                className="rounded bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700"
                              >
                                30m
                              </button>
                              <button
                                type="button"
                                onClick={() => onSnooze(item.id, 2 * 3600_000)}
                                className="rounded bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700"
                              >
                                2j
                              </button>
                              <button
                                type="button"
                                onClick={() => onSnooze(item.id, nextTomorrowMorningWibMs(), true)}
                                className="rounded bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700"
                              >
                                Besok 08:00
                              </button>
                            </>
                          )}
                        </div>
                        <div className="flex items-center gap-1">
                          {canEscalate && (
                            <button
                              type="button"
                              disabled={escalatingId !== null}
                              onClick={() => void handleEscalate([item], item.id)}
                              className="inline-flex items-center gap-1 rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-bold text-indigo-700 hover:bg-indigo-100 dark:bg-indigo-500/20 dark:text-indigo-200"
                              title="Kirim alarm ini ke Telegram"
                            >
                              <Send size={10} />
                              <span>{escalatingId === item.id ? '…' : 'Telegram'}</span>
                            </button>
                          )}
                          {onDismiss && (
                            <button
                              type="button"
                              onClick={() => onDismiss(item.id)}
                              className="grid h-5 w-5 place-items-center rounded text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-700 dark:hover:text-slate-200"
                              title="Abaikan alarm ini"
                              aria-label="Abaikan alarm"
                            >
                              <X size={11} />
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Snoozed Footer */}
          {snoozedAlarms.length > 0 && onUnsnoozeAll && (
            <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-900/50">
              <span className="text-slate-600 dark:text-slate-400">
                {snoozedAlarms.length} alarm sedang ditunda (snooze)
              </span>
              <button
                type="button"
                onClick={onUnsnoozeAll}
                className="font-bold text-indigo-600 hover:underline dark:text-indigo-400"
              >
                Aktifkan semua
              </button>
            </div>
          )}
        </div>
      </SlideOverDrawer>
    </>
  );
}
