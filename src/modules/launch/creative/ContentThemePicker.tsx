import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Settings2, X } from 'lucide-react';
import { ContentThemeManager } from './ContentThemeManager';
import {
  saveContentTheme,
  THEME_COLOR_LABELS,
  useContentThemes,
  type ThemeColor,
} from './contentThemeRepository';

const inputClass =
  'w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 transition-colors placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-100 dark:focus:border-indigo-400 dark:focus:bg-[#0f172a]';

export function ContentThemePicker({
  value,
  onChange,
  unit,
  label = 'Tema / Gaya Video (kategori konten)',
  name = 'contentTheme',
  canEdit = true,
}: {
  value: string;
  onChange: (next: string) => void;
  unit?: string | null;
  label?: string;
  name?: string;
  canEdit?: boolean;
}) {
  const client = useQueryClient();
  const themesQuery = useContentThemes(unit ?? 'all');
  const themes = themesQuery.data ?? [];

  const [adding, setAdding] = useState(false);
  const [managerOpen, setManagerOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState<ThemeColor>('indigo');
  const [newScope, setNewScope] = useState<'global' | 'unit'>(
    unit && unit !== 'all' && unit !== 'unassigned' ? 'unit' : 'global',
  );
  const [err, setErr] = useState('');

  const addMut = useMutation({
    mutationFn: () =>
      saveContentTheme({
        name: newName.trim(),
        business_unit_id:
          newScope === 'unit' && unit && unit !== 'all' && unit !== 'unassigned' ? unit : null,
        color: newColor,
        default_mode: 'bakso_ujo_stealth',
        ai_prompt_hint: '',
      }),
    onSuccess: (saved) => {
      void client.invalidateQueries({ queryKey: ['creative', 'content-themes'] });
      onChange(saved.name);
      setNewName('');
      setErr('');
      setAdding(false);
    },
    onError: (e) => {
      setErr(e instanceof Error ? e.message : 'Gagal menambah tema baru.');
    },
  });

  const handleQuickAdd = () => {
    if (!newName.trim() || addMut.isPending) return;
    setErr('');
    addMut.mutate();
  };

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <label className="text-sm font-medium text-slate-900 dark:text-slate-100">{label}</label>
        {canEdit && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setAdding((prev) => !prev);
                setErr('');
              }}
              className="inline-flex items-center gap-0.5 text-[11px] font-bold text-indigo-600 hover:underline dark:text-indigo-400"
            >
              {adding ? <X size={11} /> : <Plus size={11} />}
              <span>{adding ? 'Tutup' : 'Tema Baru'}</span>
            </button>
            <button
              type="button"
              onClick={() => setManagerOpen(true)}
              className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-slate-500 hover:text-slate-800 hover:underline dark:text-slate-400 dark:hover:text-slate-200"
              title="Edit / Hapus semua tema konten"
            >
              <Settings2 size={11} />
              <span>Kelola</span>
            </button>
          </div>
        )}
      </div>

      <select
        name={name}
        aria-label={label}
        className={inputClass}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">Tanpa tema khusus</option>
        {value && !themes.some((t) => t.name === value) && (
          <option value={value}>{value}</option>
        )}
        {themes.map((t) => (
          <option key={t.id} value={t.name}>
            {t.name}
          </option>
        ))}
      </select>

      {adding && canEdit && (
        <div className="space-y-2 rounded-xl border border-indigo-200 bg-indigo-50/60 p-2.5 dark:border-indigo-500/30 dark:bg-indigo-950/30">
          <div className="flex gap-1.5">
            <input
              type="text"
              maxLength={80}
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleQuickAdd();
                }
              }}
              placeholder="Ketik nama tema baru (misal: Review Jujur / Unboxing)…"
              className={`${inputClass} !h-8 !py-1 !text-xs`}
              autoFocus
            />
            <button
              type="button"
              disabled={!newName.trim() || addMut.isPending}
              onClick={handleQuickAdd}
              className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg bg-indigo-600 px-3 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {addMut.isPending ? '…' : 'Tambah'}
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <select
              aria-label="Warna tema baru"
              value={newColor}
              onChange={(e) => setNewColor(e.target.value as ThemeColor)}
              className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              {(Object.keys(THEME_COLOR_LABELS) as ThemeColor[]).map((c) => (
                <option key={c} value={c}>
                  Warna: {THEME_COLOR_LABELS[c]}
                </option>
              ))}
            </select>
            {unit && unit !== 'all' && unit !== 'unassigned' && (
              <select
                aria-label="Cakupan unit tema baru"
                value={newScope}
                onChange={(e) => setNewScope(e.target.value as 'global' | 'unit')}
                className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                <option value="unit">Khusus unit ini</option>
                <option value="global">Global (semua unit)</option>
              </select>
            )}
          </div>
          {err && <p className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">{err}</p>}
        </div>
      )}

      {managerOpen && (
        <ContentThemeManager
          open={managerOpen}
          onClose={() => setManagerOpen(false)}
          unit={unit ?? 'all'}
          canEdit={canEdit}
          onChanged={(saved) => {
            if (saved) onChange(saved.name);
          }}
        />
      )}
    </div>
  );
}
