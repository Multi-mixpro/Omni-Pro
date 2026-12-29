import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Moon, Plus, Repeat, Search, Sparkles, Sun } from 'lucide-react';
import type { Campaign, Task } from './repository';

export type CommandNavItem = {
  id: string;
  label: string;
  group: string;
};

type PaletteEntry = {
  key: string;
  section: string;
  label: string;
  meta?: string;
  icon?: 'plus' | 'repeat' | 'ai' | 'theme' | 'arrow';
  run: () => void;
};

export function CommandPalette({
  open,
  onClose,
  navItems,
  tasks,
  campaigns,
  isDarkMode,
  canEdit,
  onNavigate,
  onOpenTask,
  onCreateTask,
  onCreateRoutine,
  onOpenAi,
  onToggleTheme,
}: {
  open: boolean;
  onClose: () => void;
  navItems: CommandNavItem[];
  tasks: Task[];
  campaigns: Campaign[];
  isDarkMode: boolean;
  canEdit: boolean;
  onNavigate: (sectionId: string) => void;
  onOpenTask: (taskId: string) => void;
  onCreateTask: () => void;
  onCreateRoutine: () => void;
  onOpenAi?: () => void;
  onToggleTheme: () => void;
}) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) {
      setQuery('');
      setActiveIndex(0);
      return;
    }
    const timer = window.setTimeout(() => inputRef.current?.focus(), 10);
    return () => window.clearTimeout(timer);
  }, [open]);

  const q = query.trim().toLowerCase();

  const entries = useMemo<PaletteEntry[]>(() => {
    const list: PaletteEntry[] = [];

    if (!q || 'ai gemini telegram render script'.includes(q)) {
      if (onOpenAi) {
        list.push({
          key: 'action:ai',
          section: 'Aksi Cepat',
          label: 'Buka Quick AI Gemini & Telegram',
          meta: 'Ctrl J',
          icon: 'ai',
          run: () => { onClose(); onOpenAi(); },
        });
      }
    }
    if (!q || 'buat tugas baru rutinitas tema'.includes(q)) {
      if (canEdit) {
        list.push({
          key: 'action:task',
          section: 'Aksi Cepat',
          label: 'Buat Tugas Produksi Konten Baru',
          icon: 'plus',
          run: () => { onClose(); onCreateTask(); },
        });
        list.push({
          key: 'action:routine',
          section: 'Aksi Cepat',
          label: 'Buat Task Rutinitas / Daily Activity',
          icon: 'repeat',
          run: () => { onClose(); onCreateRoutine(); },
        });
      }
    }
    if (!q || 'ganti tema mode gelap terang dark light theme'.includes(q)) {
      list.push({
        key: 'action:theme',
        section: 'Aksi Cepat',
        label: `Ganti ke ${isDarkMode ? 'Mode Terang' : 'Mode Gelap'}`,
        icon: 'theme',
        run: () => { onToggleTheme(); onClose(); },
      });
    }

    for (const item of navItems) {
      if (!q || `${item.label} ${item.group}`.toLowerCase().includes(q)) {
        list.push({
          key: `nav:${item.id}`,
          section: 'Workspace',
          label: item.label,
          meta: item.group,
          run: () => { onNavigate(item.id); onClose(); },
        });
      }
    }

    const matchingTasks = q ? tasks.filter((t) => t.title.toLowerCase().includes(q)).slice(0, 6) : tasks.slice(0, 4);
    for (const task of matchingTasks) {
      list.push({
        key: `task:${task.id}`,
        section: 'Tugas',
        label: task.title,
        meta: task.platform,
        run: () => { onOpenTask(task.id); onClose(); },
      });
    }

    if (q) {
      for (const c of campaigns.filter((item) => item.name.toLowerCase().includes(q)).slice(0, 4)) {
        list.push({
          key: `camp:${c.id}`,
          section: 'Kampanye',
          label: c.name,
          icon: 'arrow',
          run: () => { onNavigate('campaigns'); onClose(); },
        });
      }
    }

    return list;
  }, [q, navItems, tasks, campaigns, canEdit, isDarkMode, onClose, onOpenAi, onCreateTask, onCreateRoutine, onToggleTheme, onNavigate, onOpenTask]);

  useEffect(() => {
    setActiveIndex(0);
  }, [q, open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      } else if (event.key === 'ArrowDown') {
        event.preventDefault();
        setActiveIndex((prev) => (entries.length ? (prev + 1) % entries.length : 0));
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        setActiveIndex((prev) => (entries.length ? (prev - 1 + entries.length) % entries.length : 0));
      } else if (event.key === 'Enter' && entries[activeIndex]) {
        event.preventDefault();
        entries[activeIndex].run();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, entries, activeIndex]);

  if (!open) return null;

  const grouped: Array<{ section: string; items: Array<{ entry: PaletteEntry; idx: number }> }> = [];
  entries.forEach((entry, idx) => {
    const existing = grouped.find((g) => g.section === entry.section);
    if (existing) existing.items.push({ entry, idx });
    else grouped.push({ section: entry.section, items: [{ entry, idx }] });
  });

  return (
    <div
      className="fixed inset-0 z-[100] flex items-start justify-center bg-slate-950/50 p-4 pt-[12vh]"
      role="dialog"
      aria-modal="true"
      aria-label="Command Palette"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-[#111827]"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
          <Search size={16} className="shrink-0 text-slate-400" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Ketik nama menu, tugas, kampanye, atau aksi…"
            className="w-full bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-slate-100 dark:placeholder:text-slate-500"
          />
          <kbd className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
            ESC
          </kbd>
        </div>

        <div className="max-h-[60vh] space-y-3 overflow-y-auto p-2">
          {grouped.map((group) => (
            <div key={group.section} className="space-y-0.5">
              <p className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                {group.section}
              </p>
              {group.items.map(({ entry, idx }) => {
                const active = idx === activeIndex;
                return (
                  <button
                    key={entry.key}
                    type="button"
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={entry.run}
                    className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-medium transition-colors ${
                      active
                        ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-200'
                        : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800/80'
                    }`}
                  >
                    <span className="inline-flex min-w-0 items-center gap-2 truncate pr-3">
                      {entry.icon === 'plus' && <Plus size={14} className="shrink-0" />}
                      {entry.icon === 'repeat' && <Repeat size={14} className="shrink-0" />}
                      {entry.icon === 'ai' && <Sparkles size={14} className="shrink-0 text-indigo-500" />}
                      {entry.icon === 'theme' && (isDarkMode ? <Sun size={14} className="shrink-0" /> : <Moon size={14} className="shrink-0" />)}
                      <span className="truncate">{entry.label}</span>
                    </span>
                    {entry.meta ? (
                      <span className="shrink-0 font-mono text-[10px] text-slate-400">{entry.meta}</span>
                    ) : entry.icon === 'arrow' ? (
                      <ArrowRight size={13} className="shrink-0 opacity-50" />
                    ) : null}
                  </button>
                );
              })}
            </div>
          ))}

          {!entries.length && (
            <p className="p-4 text-center text-xs text-slate-500">
              Tidak ditemukan hasil untuk “{query}”.
            </p>
          )}
        </div>
        <div className="flex items-center justify-between border-t border-slate-200 px-3.5 py-2 text-[11px] text-slate-400 dark:border-slate-800">
          <span>↑↓ Navigasi · Enter Buka</span>
          <span>Ctrl+K Cari · Ctrl+J AI</span>
        </div>
      </div>
    </div>
  );
}
