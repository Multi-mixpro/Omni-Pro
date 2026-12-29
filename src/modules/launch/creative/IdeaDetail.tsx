import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Copy, ExternalLink, Eye, Star, Trash2, X } from 'lucide-react';
import { getThemeBadgeClass, useContentThemes } from './contentThemeRepository';
import { CopyRichTextContent, stripCopyRichText } from './CopyRichText';
import { button, errorText, field, Options, primary } from './CreativeForms';
import { IdeaStatusChip, platformNames } from './IdeaGallery';
import { LinkThumb } from './LinkThumb';
import { sourceLabel } from './references';
import { ideaQueues, safeOutputUrl, saveIdea, type CopyTemplate, type Idea, type ListedIdea } from './repository';

export type IdeaPatch = Partial<Pick<Idea, 'queue_state' | 'prioritized' | 'content_theme'>>;

/** Panel detail ide di sisi kanan: pratinjau referensi besar dan aksi alur kerja. */
export function IdeaDetail({ idea, unitName, script, canEdit, position, total, onStep, onClose, onPatched, onEdit, onDelete, onConvert, onViewScript }: {
  idea: ListedIdea;
  unitName: string;
  script?: CopyTemplate;
  canEdit: boolean;
  position: number;
  total: number;
  onStep: (delta: number) => void;
  onClose: () => void;
  onPatched: (patch: IdeaPatch) => void;
  onEdit: () => void;
  onDelete: () => void;
  onConvert: () => void;
  onViewScript: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const client = useQueryClient();
  const themesQuery = useContentThemes(idea.business_unit_id ?? 'all');
  const contentThemes = themesQuery.data ?? [];
  const [selected, setSelected] = useState(0);
  const [copied, setCopied] = useState('');
  const [hint, setHint] = useState('');
  const links = [...new Set((idea.reference_urls ?? []).map(safeOutputUrl).filter(Boolean))];
  const link = links[Math.min(selected, links.length - 1)];

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => dialog?.close();
  }, []);

  useEffect(() => {
    setSelected(0);
    setHint('');
  }, [idea.id]);

  const update = useMutation({
    mutationFn: async (patch: IdeaPatch) => {
      await saveIdea({
        title: idea.title,
        brief: idea.brief,
        platform: idea.platform,
        additional_platforms: idea.additional_platforms ?? [],
        content_theme: idea.content_theme ?? '',
        reference_urls: idea.reference_urls ?? [],
        prioritized: idea.prioritized,
        queue_state: idea.queue_state,
        business_unit_id: idea.business_unit_id ?? null,
        ...patch,
      }, idea);
      // Tunggu data baru supaya perubahan berikutnya memakai versi terbaru.
      await client.invalidateQueries({ queryKey: ['creative'] });
    },
    onSuccess: (_result, patch) => onPatched(patch),
  });

  const copy = (text: string, key: string) => {
    navigator.clipboard.writeText(text).then(() => {
      setCopied(key);
      setTimeout(() => setCopied(''), 2000);
    }).catch(() => setHint('Browser menolak menyalin. Salin manual dari tautannya.'));
  };

  const changeQueue = (queue: Idea['queue_state']) => {
    if (queue === 'ready' && !idea.brief.trim()) {
      setHint('Isi catatan ide dulu (tombol Edit ide) sebelum menandai siap dikerjakan.');
      return;
    }
    setHint('');
    update.mutate({ queue_state: queue });
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.target instanceof HTMLSelectElement || event.target instanceof HTMLInputElement) return;
    if (event.key === 'ArrowLeft' && position > 0) onStep(-1);
    if (event.key === 'ArrowRight' && position < total - 1) onStep(1);
  };

  return (
    <dialog ref={ref} aria-label={`Detail ide ${idea.title}`} className="idea-drawer" onKeyDown={onKeyDown}
      onCancel={event => { event.preventDefault(); onClose(); }}
      onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="flex h-full min-h-0 flex-col">
        <header className="flex items-start gap-3 border-b border-slate-200/80 px-4 py-3 dark:border-white/10">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <IdeaStatusChip idea={idea} />
              {idea.content_theme && (
                <span className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${getThemeBadgeClass(idea.content_theme, contentThemes)}`}>
                  {idea.content_theme}
                </span>
              )}
              {idea.prioritized && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-900">Prioritas</span>}
            </div>
            <h2 className="mt-1 break-words text-lg font-extrabold leading-snug text-slate-900 dark:text-white">{idea.title}</h2>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <button type="button" className={`${button} !px-2`} disabled={position <= 0} onClick={() => onStep(-1)} aria-label="Ide sebelumnya"><ChevronLeft size={16} /></button>
            <span className="hidden text-xs font-semibold text-slate-500 sm:block dark:text-slate-400">{position + 1}/{total}</span>
            <button type="button" className={`${button} !px-2`} disabled={position >= total - 1} onClick={() => onStep(1)} aria-label="Ide berikutnya"><ChevronRight size={16} /></button>
            <button type="button" autoFocus className={`${button} !px-2`} onClick={onClose} aria-label="Tutup detail"><X size={16} /></button>
          </div>
        </header>

        <div className="grid min-h-0 flex-1 content-start gap-5 overflow-y-auto p-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <section aria-label="Referensi" className="min-w-0 space-y-2.5">
            {link ? (
              <a href={link} target="_blank" rel="noopener noreferrer" className="block overflow-hidden rounded-2xl" aria-label={`Buka referensi ${sourceLabel(link)}`}>
                <LinkThumb key={link} url={link} fit="contain" className="h-64 w-full md:h-[min(62vh,560px)]" />
              </a>
            ) : (
              <p className="rounded-2xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-600 dark:border-white/15 dark:text-slate-400">Ide ini belum punya tautan referensi.</p>
            )}
            {links.length > 1 && (
              <ul className="flex gap-2 overflow-x-auto pb-1">
                {links.map((url, index) => (
                  <li key={url}>
                    <button type="button" aria-label={`Referensi ${index + 1}`} aria-pressed={url === link} onClick={() => setSelected(index)}
                      className={`block overflow-hidden rounded-xl border-2 ${url === link ? 'border-indigo-500' : 'border-transparent'}`}>
                      <LinkThumb url={url} compact className="h-14 w-14" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {link && (
              <div className="flex flex-wrap items-center gap-2">
                <a href={link} target="_blank" rel="noopener noreferrer" className={`${button} inline-flex items-center gap-1.5`}>Buka {sourceLabel(link)} <ExternalLink size={13} aria-hidden="true" /></a>
                <button type="button" className={`${button} inline-flex items-center gap-1.5`} onClick={() => copy(link, 'link')}>
                  <Copy size={13} aria-hidden="true" />{copied === 'link' ? 'Tersalin' : 'Salin tautan'}
                </button>
                <p className="w-full break-all text-xs text-slate-500 dark:text-slate-400">{link}</p>
              </div>
            )}
          </section>

          <section aria-label="Rincian ide" className="min-w-0 space-y-4">
            <dl className="grid grid-cols-2 gap-3 text-sm">
              <div><dt className="text-xs font-semibold text-slate-500 dark:text-slate-400">Platform</dt><dd className="font-semibold text-slate-800 dark:text-slate-100">{platformNames(idea)}</dd></div>
              <div><dt className="text-xs font-semibold text-slate-500 dark:text-slate-400">Unit bisnis</dt><dd className="font-semibold text-slate-800 dark:text-slate-100">{unitName}</dd></div>
            </dl>
            <div>
              <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">Catatan ide</h3>
              <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-800 dark:text-slate-200">{idea.brief || 'Belum ada catatan.'}</p>
            </div>
            {script && (
              <div className="space-y-2 rounded-2xl border border-slate-200 p-3 dark:border-white/10">
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">Naskah: {script.title}</h3>
                {script.description && <p className="whitespace-pre-wrap rounded-lg border border-amber-200 bg-amber-50/80 px-2.5 py-1.5 text-xs text-amber-950 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-200">{script.description}</p>}
                <div className="max-h-56 overflow-y-auto rounded-xl bg-slate-50 p-2.5 text-xs text-slate-800 dark:bg-white/[0.04] dark:text-slate-200">
                  <CopyRichTextContent content={script.body} />
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" className={`${button} inline-flex items-center gap-1.5`} onClick={onViewScript}><Eye size={13} aria-hidden="true" />Mode baca</button>
                  <button type="button" className={`${button} inline-flex items-center gap-1.5`} onClick={() => copy(stripCopyRichText(script.body), 'script')}>
                    <Copy size={13} aria-hidden="true" />{copied === 'script' ? 'Tersalin' : 'Salin naskah'}
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>

        <footer className="space-y-2 border-t border-slate-200/80 px-4 py-3 dark:border-white/10">
          {hint && <p role="status" className="text-xs font-semibold text-amber-800 dark:text-amber-300">{hint}</p>}
          {update.isError && <p role="alert" className="text-xs font-semibold text-red-700">{errorText(update.error)}</p>}
          {canEdit ? (
            <div className="flex flex-wrap items-center gap-2">
              {!idea.task && idea.queue_state === 'ready' && (
                <button type="button" className={primary} onClick={onConvert}>Jadikan tugas</button>
              )}
              {!idea.task && (
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  <span className="sr-only">Antrean ide</span>
                  <select className={`${field} !w-auto !py-1.5`} value={idea.queue_state} disabled={update.isPending} onChange={event => changeQueue(event.target.value as Idea['queue_state'])}>
                    <Options values={ideaQueues} />
                  </select>
                </label>
              )}
              {canEdit && (
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  <span className="sr-only">Tema konten</span>
                  <select
                    className={`${field} !w-auto max-w-[180px] !py-1.5 !text-xs`}
                    value={idea.content_theme ?? ''}
                    disabled={update.isPending}
                    onChange={(event) => update.mutate({ content_theme: event.target.value })}
                  >
                    <option value="">Tanpa tema</option>
                    {contentThemes.map((t) => (
                      <option key={t.id} value={t.name}>{t.name}</option>
                    ))}
                  </select>
                </label>
              )}
              <button type="button" className={`${button} inline-flex items-center gap-1.5`} aria-pressed={idea.prioritized} disabled={update.isPending} onClick={() => update.mutate({ prioritized: !idea.prioritized })}>
                <Star size={13} aria-hidden="true" className={idea.prioritized ? 'fill-current text-amber-600' : ''} />Prioritas
              </button>
              <button type="button" className={button} onClick={onEdit}>Edit ide</button>
              <button type="button" className={`${button} ml-auto inline-flex items-center gap-1.5 !text-red-700`} onClick={onDelete}><Trash2 size={13} aria-hidden="true" />Hapus</button>
              {update.isPending && <span role="status" className="text-xs text-slate-500">Menyimpan…</span>}
            </div>
          ) : (
            <p className="text-xs text-slate-500">Akun Anda memiliki akses lihat.</p>
          )}
        </footer>
      </div>
    </dialog>
  );
}
