import { useState } from 'react';
import { ChevronDown, FileText, Link2, Star } from 'lucide-react';
import { button, primary } from './CreativeForms';
import { LinkThumb } from './LinkThumb';
import { ideaStatusKey, type IdeaGroup } from './references';
import { ideaQueues, platforms, taskStatuses, type ListedIdea } from './repository';

const STATUS_TONES: Record<string, string> = {
  ready: 'bg-emerald-50 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-200',
  candidate: 'bg-amber-50 text-amber-900 dark:bg-amber-500/15 dark:text-amber-200',
  task: 'bg-indigo-50 text-indigo-800 dark:bg-indigo-500/15 dark:text-indigo-200',
  parked: 'bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-slate-200',
};

export function IdeaStatusChip({ idea }: { idea: ListedIdea }) {
  return (
    <span className={`inline-flex max-w-full items-center truncate rounded-full px-2 py-0.5 text-[11px] font-bold ${STATUS_TONES[ideaStatusKey(idea)] ?? STATUS_TONES.parked}`}>
      {idea.task ? `Tugas: ${taskStatuses[idea.task.status]}` : ideaQueues[idea.queue_state]}
    </span>
  );
}

export function platformNames(idea: ListedIdea) {
  return [idea.platform, ...(idea.additional_platforms ?? [])].map(platform => platforms[platform]).join(', ');
}

type ItemProps = {
  idea: ListedIdea;
  unitName?: string;
  hasScript: boolean;
  canEdit: boolean;
  onOpen: () => void;
  onConvert: () => void;
};

const canConvert = (idea: ListedIdea, canEdit: boolean) => canEdit && !idea.task && idea.queue_state === 'ready';

// Tombol judul direntangkan (after:inset-0) supaya seluruh kartu bisa diklik
// tanpa membungkus tombol lain di dalam tombol.
const stretched = 'text-left after:absolute after:inset-0 after:content-[""] focus-visible:outline-none focus-visible:after:rounded-2xl focus-visible:after:outline focus-visible:after:outline-2 focus-visible:after:outline-indigo-500';

function IdeaCard({ idea, unitName, hasScript, canEdit, onOpen, onConvert }: ItemProps) {
  const links = idea.reference_urls?.length ?? 0;
  return (
    <li className="group relative flex min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white transition-shadow duration-200 hover:shadow-[0_10px_28px_-10px_rgba(15,23,42,0.22)] dark:border-white/10 dark:bg-white/[0.04]">
      <div className="relative aspect-[4/5] overflow-hidden">
        <LinkThumb url={idea.reference_urls?.[0]} className="h-full w-full transition-transform duration-300 group-hover:scale-[1.03]" />
        {idea.prioritized && (
          <span className="absolute left-2 top-2 grid h-6 w-6 place-items-center rounded-full bg-amber-100 text-amber-800 shadow-sm" title="Prioritas">
            <Star size={13} className="fill-current" aria-label="Prioritas" />
          </span>
        )}
        {links > 1 && (
          <span className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-slate-950/70 px-2 py-0.5 text-[11px] font-bold text-slate-50">
            <Link2 size={11} aria-hidden="true" />{links}
          </span>
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5 p-2.5">
        <h4 className="break-words text-sm font-bold leading-snug text-slate-900 dark:text-slate-100">
          <button type="button" className={stretched} onClick={onOpen}><span className="line-clamp-2">{idea.title}</span></button>
        </h4>
        <p className="truncate text-xs text-slate-500 dark:text-slate-400">
          {platformNames(idea)}{unitName ? ` · ${unitName}` : ''}
        </p>
        <div className="mt-auto flex flex-wrap items-center gap-1.5">
          <IdeaStatusChip idea={idea} />
          {hasScript && <FileText size={13} className="text-indigo-600 dark:text-indigo-300" aria-label="Ada lampiran naskah" />}
        </div>
        {canConvert(idea, canEdit) && (
          <button type="button" className={`${primary} relative z-10 !px-3 !py-1 !text-xs`} onClick={onConvert}>Jadikan tugas</button>
        )}
      </div>
    </li>
  );
}

function IdeaRow({ idea, unitName, hasScript, canEdit, onOpen, onConvert }: ItemProps) {
  return (
    <li className="relative flex min-w-0 items-center gap-3 px-2.5 py-2 transition-colors hover:bg-slate-50 dark:hover:bg-white/[0.05]">
      <LinkThumb url={idea.reference_urls?.[0]} compact className="h-14 w-14 shrink-0 rounded-xl" />
      <div className="min-w-0 flex-1">
        <h4 className="flex min-w-0 items-center text-sm font-bold text-slate-900 dark:text-slate-100">
          {idea.prioritized && <Star size={12} className="mr-1 shrink-0 fill-current text-amber-600" aria-label="Prioritas" />}
          <button type="button" className={`${stretched} min-w-0`} onClick={onOpen}><span className="block truncate">{idea.title}</span></button>
        </h4>
        <p className="truncate text-xs text-slate-500 dark:text-slate-400">
          {platformNames(idea)}{unitName ? ` · ${unitName}` : ''}{idea.brief ? ` · ${idea.brief}` : ''}
        </p>
      </div>
      {hasScript && <FileText size={14} className="shrink-0 text-indigo-600 dark:text-indigo-300" aria-label="Ada lampiran naskah" />}
      <span className="hidden shrink-0 sm:block"><IdeaStatusChip idea={idea} /></span>
      {canConvert(idea, canEdit) && (
        <button type="button" className={`${button} relative z-10 shrink-0 !px-2.5 !py-1 !text-xs`} onClick={onConvert}>Jadikan tugas</button>
      )}
    </li>
  );
}

export function IdeaGallery({ groups, view, showHeadings, canEdit, unitName, hasScript, onOpen, onConvert }: {
  groups: IdeaGroup<ListedIdea>[];
  view: 'grid' | 'list';
  showHeadings: boolean;
  canEdit: boolean;
  unitName: (idea: ListedIdea) => string | undefined;
  hasScript: (idea: ListedIdea) => boolean;
  onOpen: (idea: ListedIdea) => void;
  onConvert: (idea: ListedIdea) => void;
}) {
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const toggle = (key: string) => setCollapsed(current => {
    const next = new Set(current);
    if (!next.delete(key)) next.add(key);
    return next;
  });

  return (
    <div className="space-y-5">
      {groups.map(group => {
        const open = !showHeadings || !collapsed.has(group.key);
        const Item = view === 'grid' ? IdeaCard : IdeaRow;
        return (
          <section key={group.key} aria-label={group.label}>
            {showHeadings && (
              <h3 className="mb-2.5">
                <button type="button" aria-expanded={open} onClick={() => toggle(group.key)} className="flex w-full items-center gap-2 text-left text-sm font-extrabold text-slate-800 dark:text-slate-100">
                  <ChevronDown size={15} aria-hidden="true" className={`transition-transform ${open ? '' : '-rotate-90'}`} />
                  <span>{group.label}</span>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-600 dark:bg-white/10 dark:text-slate-300">{group.items.length}</span>
                  <span className="h-px flex-1 bg-slate-200 dark:bg-white/10" />
                </button>
              </h3>
            )}
            {open && (
              <ul className={view === 'grid'
                ? 'grid grid-cols-2 gap-2.5 sm:grid-cols-[repeat(auto-fill,minmax(156px,1fr))]'
                : 'divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200/80 dark:divide-white/10 dark:border-white/10'}>
                {group.items.map(idea => (
                  <Item key={idea.id} idea={idea} unitName={unitName(idea)} hasScript={hasScript(idea)} canEdit={canEdit}
                    onOpen={() => onOpen(idea)} onConvert={() => onConvert(idea)} />
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}
