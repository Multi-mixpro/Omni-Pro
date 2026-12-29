import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Tag, Trash2 } from 'lucide-react';
import { useWorkspaceUnits } from '../data/businessWorkspace';
import { button, errorText, field, Label, primary } from './CreativeForms';
import { SlideOverDrawer } from './ui/SlideOverDrawer';
import {
  deleteContentTheme,
  saveContentTheme,
  THEME_COLOR_BADGE,
  THEME_COLOR_LABELS,
  THEME_RENDER_MODES,
  useContentThemes,
  type ContentTheme,
  type ThemeColor,
  type ThemeRenderMode,
} from './contentThemeRepository';

export function ContentThemeManager({
  open,
  onClose,
  unit,
  canEdit,
  onChanged,
}: {
  open: boolean;
  onClose: () => void;
  unit?: string;
  canEdit: boolean;
  onChanged?: (savedTheme?: ContentTheme) => void;
}) {
  const client = useQueryClient();
  const units = useWorkspaceUnits();
  const themesQuery = useContentThemes('all');
  const [editing, setEditing] = useState<ContentTheme | null>(null);
  const [name, setName] = useState('');
  const [businessUnitId, setBusinessUnitId] = useState<string>(
    unit && unit !== 'all' && unit !== 'unassigned' ? unit : '',
  );
  const [color, setColor] = useState<ThemeColor>('indigo');
  const [defaultMode, setDefaultMode] = useState<ThemeRenderMode>('bakso_ujo_stealth');
  const [aiPromptHint, setAiPromptHint] = useState('');
  const [err, setErr] = useState('');
  const [notice, setNotice] = useState('');

  const resetForm = () => {
    setEditing(null);
    setName('');
    setBusinessUnitId(unit && unit !== 'all' && unit !== 'unassigned' ? unit : '');
    setColor('indigo');
    setDefaultMode('bakso_ujo_stealth');
    setAiPromptHint('');
    setErr('');
  };

  const startEdit = (theme: ContentTheme) => {
    setEditing(theme);
    setName(theme.name);
    setBusinessUnitId(theme.business_unit_id ?? '');
    setColor(theme.color);
    setDefaultMode(theme.default_mode);
    setAiPromptHint(theme.ai_prompt_hint ?? '');
    setErr('');
    setNotice('');
  };

  const saveMut = useMutation({
    mutationFn: () =>
      saveContentTheme(
        {
          name,
          business_unit_id: businessUnitId || null,
          color,
          default_mode: defaultMode,
          ai_prompt_hint: aiPromptHint,
        },
        editing?.id,
      ),
    onSuccess: (saved) => {
      void client.invalidateQueries({ queryKey: ['creative', 'content-themes'] });
      setNotice(editing ? `Tema "${saved.name}" diperbarui.` : `Tema "${saved.name}" ditambahkan.`);
      onChanged?.(saved);
      resetForm();
    },
    onError: (e) => setErr(errorText(e)),
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => deleteContentTheme(id),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['creative', 'content-themes'] });
      setNotice('Tema dihapus.');
      onChanged?.();
      if (editing) resetForm();
    },
    onError: (e) => setErr(errorText(e)),
  });

  const unitMap = new Map((units.data ?? []).map((u) => [u.id, u.name]));
  const themes = themesQuery.data ?? [];

  return (
    <SlideOverDrawer
      open={open}
      onClose={onClose}
      title="Kelola Tema / Gaya Video"
      subtitle="Tambah, edit, atau hapus kategori tema konten per Unit Bisnis atau Global. Otomatis tersedia di Bank Ide, Produksi, dan AI Gemini."
      size="lg"
    >
      <div className="space-y-4">
        {err && (
          <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-200">
            {err}
          </p>
        )}
        {notice && (
          <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-200">
            {notice}
          </p>
        )}

        {canEdit && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setErr('');
              setNotice('');
              saveMut.mutate();
            }}
            className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/50"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-900 dark:text-slate-100">
                <Tag size={14} className="text-indigo-600 dark:text-indigo-400" />
                {editing ? `Edit Tema: ${editing.name}` : 'Tambah Tema / Gaya Video Baru'}
              </h3>
              {editing && (
                <button type="button" className={`${button} !py-1 !text-xs`} onClick={resetForm}>
                  Batal Edit
                </button>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <Label title="Nama Tema / Gaya Video">
                <input
                  className={field}
                  required
                  maxLength={80}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Contoh: Review Menu Pedas / BTS Sablon / Prank Stealth"
                />
              </Label>

              <Label title="Unit Bisnis">
                <select
                  className={field}
                  value={businessUnitId}
                  onChange={(e) => setBusinessUnitId(e.target.value)}
                >
                  <option value="">Global (Semua Unit Bisnis)</option>
                  {units.data?.filter((u) => u.is_active).map((u) => (
                    <option key={u.id} value={u.id}>{u.name}</option>
                  ))}
                </select>
              </Label>

              <Label title="Warna Label">
                <select
                  className={field}
                  value={color}
                  onChange={(e) => setColor(e.target.value as ThemeColor)}
                >
                  {(Object.keys(THEME_COLOR_LABELS) as ThemeColor[]).map((c) => (
                    <option key={c} value={c}>{THEME_COLOR_LABELS[c]}</option>
                  ))}
                </select>
              </Label>

              <Label title="Mode Default AI Gemini">
                <select
                  className={field}
                  value={defaultMode}
                  onChange={(e) => setDefaultMode(e.target.value as ThemeRenderMode)}
                >
                  {(Object.keys(THEME_RENDER_MODES) as ThemeRenderMode[]).map((m) => (
                    <option key={m} value={m}>{THEME_RENDER_MODES[m]}</option>
                  ))}
                </select>
              </Label>
            </div>

            <Label title="Arahan Gaya / Prompt AI (opsional)">
              <textarea
                className={field}
                rows={2}
                maxLength={500}
                value={aiPromptHint}
                onChange={(e) => setAiPromptHint(e.target.value)}
                placeholder="Contoh: Buka dengan close-up bahan atau suasana outlet 3 detik pertama, intonasi santai tapi meyakinkan."
              />
            </Label>

            <div className="flex items-center justify-between gap-2 pt-1">
              <span className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold ${THEME_COLOR_BADGE[color]}`}>
                {name.trim() || 'Pratinjau Label Tema'}
              </span>
              <button type="submit" className={primary} disabled={saveMut.isPending || !name.trim()}>
                <Plus size={14} />
                {saveMut.isPending ? 'Menyimpan…' : editing ? 'Simpan Perubahan' : 'Tambah Tema'}
              </button>
            </div>
          </form>
        )}

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Daftar Tema Aktif ({themes.length})
            </h3>
          </div>
          {themesQuery.isPending ? (
            <p className="text-xs text-slate-500">Memuat tema…</p>
          ) : themes.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-300 p-4 text-center text-xs text-slate-500 dark:border-slate-700">
              Belum ada tema konten. Tambahkan tema pertama di atas.
            </p>
          ) : (
            <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-[#111827]">
              {themes.map((theme) => (
                <li key={theme.id} className="flex items-start justify-between gap-3 p-3">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-semibold ${THEME_COLOR_BADGE[theme.color] ?? THEME_COLOR_BADGE.indigo}`}>
                        {theme.name}
                      </span>
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        {theme.business_unit_id ? unitMap.get(theme.business_unit_id) ?? 'Unit' : 'Global'}
                      </span>
                      <span className="text-[10px] text-slate-400">
                        · {THEME_RENDER_MODES[theme.default_mode] ?? theme.default_mode}
                      </span>
                    </div>
                    {theme.ai_prompt_hint && (
                      <p className="text-xs text-slate-500 dark:text-slate-400">{theme.ai_prompt_hint}</p>
                    )}
                  </div>
                  {canEdit && (
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => startEdit(theme)}
                        className="grid h-7 w-7 place-items-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-indigo-600 dark:text-slate-400 dark:hover:bg-slate-800"
                        title={`Edit ${theme.name}`}
                        aria-label={`Edit ${theme.name}`}
                      >
                        <Pencil size={13} />
                      </button>
                      <button
                        type="button"
                        disabled={deleteMut.isPending}
                        onClick={() => {
                          if (confirm(`Hapus tema "${theme.name}"? Ide dan tugas lama tetap aman.`)) {
                            deleteMut.mutate(theme.id);
                          }
                        }}
                        className="grid h-7 w-7 place-items-center rounded-md text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/15 dark:hover:text-rose-400"
                        title={`Hapus ${theme.name}`}
                        aria-label={`Hapus ${theme.name}`}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </SlideOverDrawer>
  );
}
