import { ExternalLink, Paperclip, Pencil, Trash2 } from 'lucide-react';
import { getThemeBadgeClass, type ContentTheme } from '../contentThemeRepository';
import { platforms, priorities, safeOutputUrl, taskStatuses, type ListedTask, type Task } from '../repository';

const STATUS_BADGE: Record<Task['status'], string> = {
  todo: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200',
  doing: 'bg-sky-100 text-sky-800 dark:bg-sky-500/20 dark:text-sky-200',
  review: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-500/20 dark:text-indigo-200',
  ready: 'bg-teal-100 text-teal-800 dark:bg-teal-500/20 dark:text-teal-200',
  done: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200',
  blocked: 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-200',
  cancelled: 'bg-slate-100 text-slate-500 dark:bg-slate-800/80 dark:text-slate-400',
};

const QUICK_STATUSES: Array<Exclude<Task['status'], 'blocked'>> = [
  'todo',
  'doing',
  'review',
  'ready',
  'done',
  'cancelled',
];

export interface TaskWorksheetTableProps {
  rows: ListedTask[];
  today: string;
  userId?: string;
  themes?: ContentTheme[];
  canEdit: boolean;
  canRemove: boolean;
  updatingTaskId?: string | null;
  person: (id: string | null) => string;
  unitName: (id?: string | null) => string;
  formatDate: (value: string | null) => string;
  onOpenDetail: (taskId: string) => void;
  onEdit: (task: Task) => void;
  onRemove: (task: Task) => void;
  onQuickStatus: (task: Task, nextStatus: Exclude<Task['status'], 'blocked'>) => void;
}

function getAllowedQuickStatuses(_task: ListedTask, _userId?: string): Array<Exclude<Task['status'], 'blocked'>> {
  return QUICK_STATUSES;
}

export function TaskWorksheetTable({
  rows,
  today,
  userId,
  themes,
  canEdit,
  canRemove,
  updatingTaskId,
  person,
  unitName,
  formatDate,
  onOpenDetail,
  onEdit,
  onRemove,
  onQuickStatus,
}: TaskWorksheetTableProps) {
  return (
    <>
      {/* MOBILE CARD LIST (< 768px) — Zero Horizontal Scroll */}
      <ul className="space-y-2.5 md:hidden">
        {rows.map((task) => {
          const overdue = Boolean(
            task.due_on && task.due_on < today && !['done', 'cancelled'].includes(task.status),
          );
          const output = safeOutputUrl(task.output_url);
          const isUpdating = updatingTaskId === task.id;
          const allowedStatuses = getAllowedQuickStatuses(task, userId);
          const assigneeLabel = task.assignee_id ? person(task.assignee_id) : 'Belum ditugaskan';
          const hasAttachment = Boolean(
            task.copy_template_id ||
              output ||
              (task.source_idea?.reference_urls && task.source_idea.reference_urls.length > 0),
          );

          return (
            <li
              key={task.id}
              data-status={task.status}
              onClick={() => onOpenDetail(task.id)}
              className="creative-task-card cursor-pointer space-y-2.5 rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-[#111827]"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {task.priority !== 'normal' && (
                      <span className="rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-bold text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">
                        {priorities[task.priority]}
                      </span>
                    )}
                    {task.content_theme && (
                      <span className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${getThemeBadgeClass(task.content_theme, themes)}`}>
                        {task.content_theme}
                      </span>
                    )}
                    {hasAttachment && <Paperclip size={11} className="text-slate-400" />}
                  </div>
                  <p className="line-clamp-2 text-sm font-bold leading-snug text-slate-900 dark:text-slate-100">
                    {task.title}
                  </p>
                  <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                    {unitName(task.business_unit_id)} · {platforms[task.platform]} · {assigneeLabel}
                  </p>
                  {task.blocker && (
                    <p className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                      Hambatan: {task.blocker}
                    </p>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-1" onClick={(e) => e.stopPropagation()}>
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => onEdit(task)}
                      aria-label={`Edit ${task.title}`}
                      className="grid h-8 w-8 place-items-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      <Pencil size={13} />
                    </button>
                  )}
                  {canRemove && (
                    <button
                      type="button"
                      onClick={() => onRemove(task)}
                      aria-label={`Hapus ${task.title}`}
                      className="grid h-8 w-8 place-items-center rounded-lg border border-slate-200 text-slate-400 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 dark:border-slate-700 dark:hover:bg-rose-500/15"
                    >
                      <Trash2 size={13} />
                    </button>
                  )}
                </div>
              </div>

              <div
                className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 dark:border-slate-800"
                onClick={(e) => e.stopPropagation()}
              >
                {canEdit ? (
                  <select
                    aria-label={`Ubah stage ${task.title}`}
                    value={task.status}
                    disabled={isUpdating}
                    onChange={(e) =>
                      onQuickStatus(task, e.target.value as Exclude<Task['status'], 'blocked'>)
                    }
                    className={`h-8 rounded-lg border border-transparent px-2.5 text-xs font-bold focus:border-indigo-500 focus:outline-none ${STATUS_BADGE[task.status]}`}
                  >
                    {task.status === 'blocked' && (
                      <option value="blocked" disabled className="bg-white text-rose-700 dark:bg-slate-900">
                        {taskStatuses.blocked}
                      </option>
                    )}
                    {allowedStatuses.map((st) => (
                      <option key={st} value={st} className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100">
                        {taskStatuses[st]}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span className={`inline-block rounded-lg px-2.5 py-1 text-xs font-bold ${STATUS_BADGE[task.status]}`}>
                    {taskStatuses[task.status]}
                  </span>
                )}

                <div className="flex items-center gap-2 font-mono text-[11px] tabular-nums">
                  <span className={overdue ? 'font-bold text-rose-600 dark:text-rose-400' : 'text-slate-500 dark:text-slate-400'}>
                    Due {formatDate(task.due_on)}
                  </span>
                  {output && (
                    <a
                      href={output}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-0.5 font-sans font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                    >
                      Hasil <ExternalLink size={11} />
                    </a>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ul>

      {/* ADAPTIVE DESKTOP & TABLET TABLE (>= 768px) — Fixed layout, zero clipped Deadline */}
      <div className="hidden overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#111827] md:block">
        <table className="creative-table w-full table-fixed text-xs">
          <thead>
            <tr>
              <th className="w-auto">Tugas &amp; Konteks</th>
              <th className="hidden w-[104px] xl:table-cell">Platform</th>
              <th className="hidden w-[124px] lg:table-cell">PIC</th>
              <th className="w-[126px]">Stage</th>
              <th className="w-[114px]">Deadline</th>
              <th className="hidden w-[106px] xl:table-cell">Tayang</th>
              <th className="w-[116px] text-right">Aksi</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((task) => {
              const overdue = Boolean(
                task.due_on && task.due_on < today && !['done', 'cancelled'].includes(task.status),
              );
              const output = safeOutputUrl(task.output_url);
              const isUpdating = updatingTaskId === task.id;
              const allowedStatuses = getAllowedQuickStatuses(task, userId);
              const hasAttachment = Boolean(
                task.copy_template_id ||
                  output ||
                  (task.source_idea?.reference_urls && task.source_idea.reference_urls.length > 0),
              );
              const assigneeLabel = task.assignee_id ? person(task.assignee_id) : 'Belum ditugaskan';
              const extraPlatforms = task.additional_platforms?.length ?? 0;
              const isRoutine = Boolean(task.routine_mode && task.routine_mode !== 'once');
              return (
                <tr
                  key={task.id}
                  className="group cursor-pointer"
                  onClick={() => onOpenDetail(task.id)}
                >
                  <td className="overflow-hidden">
                    <div className="min-w-0">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span
                          title={task.title}
                          className="min-w-0 flex-1 truncate font-semibold text-slate-900 group-hover:text-indigo-600 dark:text-slate-100 dark:group-hover:text-indigo-400"
                        >
                          {task.title}
                        </span>
                        {task.priority !== 'normal' && (
                          <span
                            className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold ${
                              task.priority === 'urgent'
                                ? 'bg-rose-600 text-white'
                                : 'bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30'
                            }`}
                          >
                            {priorities[task.priority]}
                          </span>
                        )}
                        {hasAttachment && (
                          <Paperclip size={12} className="shrink-0 text-slate-400" aria-label="Punya lampiran" />
                        )}
                      </div>
                      <div className="mt-1 flex min-w-0 flex-wrap items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="truncate font-medium text-slate-600 dark:text-slate-300">
                          {unitName(task.business_unit_id)}
                        </span>
                        <span className="xl:hidden">· {platforms[task.platform]}</span>
                        <span className="lg:hidden">· {assigneeLabel}</span>
                        {task.content_theme && (
                          <span className={`shrink-0 rounded border px-1.5 py-0 text-[10px] font-semibold ${getThemeBadgeClass(task.content_theme, themes)}`}>
                            {task.content_theme}
                          </span>
                        )}
                        {isRoutine && (
                          <span className="shrink-0 rounded bg-indigo-50 px-1.5 py-0 text-[10px] font-bold text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">
                            🔁 Rutin
                          </span>
                        )}
                        {task.ref_article_id && (
                          <span className="shrink-0 rounded bg-teal-50 px-1.5 py-0 text-[10px] font-bold text-teal-800 border border-teal-200 dark:bg-teal-500/15 dark:text-teal-300 dark:border-teal-500/30">
                            PATEN
                          </span>
                        )}
                        {task.campaign?.name && (
                          <span className="truncate text-slate-400">· {task.campaign.name}</span>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="hidden whitespace-nowrap font-medium text-slate-700 dark:text-slate-300 xl:table-cell">
                    <span>{platforms[task.platform]}</span>
                    {extraPlatforms > 0 && (
                      <span className="ml-1 rounded bg-slate-100 px-1 py-0.5 font-mono text-[9px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        +{extraPlatforms}
                      </span>
                    )}
                  </td>
                  <td className="hidden truncate text-slate-700 dark:text-slate-300 lg:table-cell" title={assigneeLabel}>
                    {assigneeLabel}
                  </td>
                  <td onClick={(e) => e.stopPropagation()}>
                    {canEdit ? (
                      <select
                        aria-label={`Ubah stage ${task.title}`}
                        value={task.status}
                        disabled={isUpdating}
                        onChange={(e) =>
                          onQuickStatus(task, e.target.value as Exclude<Task['status'], 'blocked'>)
                        }
                        className={`w-full rounded-md border border-transparent px-1.5 py-1 text-[11px] font-bold transition-colors focus:border-indigo-500 focus:outline-none ${STATUS_BADGE[task.status]}`}
                      >
                        {task.status === 'blocked' && (
                          <option value="blocked" disabled className="bg-white text-rose-700 dark:bg-slate-900">
                            {taskStatuses.blocked}
                          </option>
                        )}
                        {allowedStatuses.map((st) => (
                          <option key={st} value={st} className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100">
                            {taskStatuses[st]}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span className={`inline-block rounded-md px-2 py-0.5 text-[11px] font-bold ${STATUS_BADGE[task.status]}`}>
                        {taskStatuses[task.status]}
                      </span>
                    )}
                  </td>
                  <td className={`whitespace-nowrap font-mono text-[11px] tabular-nums ${overdue ? 'font-bold text-rose-600 dark:text-rose-400' : 'text-slate-600 dark:text-slate-400'}`}>
                    <span>{formatDate(task.due_on)}</span>
                    {task.publish_on && (
                      <span className="block text-[10px] font-normal text-slate-400 xl:hidden">
                        Tayang {formatDate(task.publish_on)}
                      </span>
                    )}
                  </td>
                  <td className="hidden whitespace-nowrap font-mono text-[11px] tabular-nums text-slate-600 dark:text-slate-400 xl:table-cell">
                    {formatDate(task.publish_on)}
                  </td>
                  <td
                    className="whitespace-nowrap text-right"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="inline-flex items-center justify-end gap-0.5">
                      {output && (
                        <a
                          href={output}
                          target="_blank"
                          rel="noopener noreferrer"
                          title="Buka hasil"
                          className="grid h-7 w-7 place-items-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-indigo-600 dark:text-slate-400 dark:hover:bg-slate-800"
                        >
                          <ExternalLink size={13} />
                        </a>
                      )}
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => onEdit(task)}
                          className="rounded-md px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                        >
                          Edit
                        </button>
                      )}
                      {canRemove && (
                        <button
                          type="button"
                          aria-label={`Hapus ${task.title}`}
                          onClick={() => onRemove(task)}
                          className="grid h-7 w-7 place-items-center rounded-md text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/15 dark:hover:text-rose-400"
                        >
                          <Trash2 size={13} />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
