import { ExternalLink, Paperclip, Trash2 } from 'lucide-react';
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

export function TaskWorksheetTable({
  rows,
  today,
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
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#111827]">
      <table className="creative-table min-w-[820px] text-xs">
        <thead>
          <tr>
            <th className="w-[34%]">Tugas &amp; Unit</th>
            <th className="w-[12%]">Platform</th>
            <th className="w-[14%]">PIC</th>
            <th className="w-[14%]">Stage</th>
            <th className="w-[10%]">Deadline</th>
            <th className="w-[9%]">Tayang</th>
            <th className="w-[7%] text-right">Aksi</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((task) => {
            const overdue = Boolean(
              task.due_on && task.due_on < today && !['done', 'cancelled'].includes(task.status),
            );
            const output = safeOutputUrl(task.output_url);
            const isUpdating = updatingTaskId === task.id;
            const hasAttachment = Boolean(
              task.copy_template_id ||
                output ||
                (task.source_idea?.reference_urls && task.source_idea.reference_urls.length > 0),
            );
            const assigneeLabel = task.assignee_id ? person(task.assignee_id) : 'Belum ditugaskan';
            return (
              <tr
                key={task.id}
                className="group cursor-pointer"
                onClick={() => onOpenDetail(task.id)}
              >
                <td>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate font-semibold text-slate-900 group-hover:text-indigo-600 dark:text-slate-100 dark:group-hover:text-indigo-400">
                        {task.title}
                      </span>
                      {task.priority !== 'normal' && (
                        <span className="shrink-0 rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-bold text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">
                          {priorities[task.priority]}
                        </span>
                      )}
                      {hasAttachment && (
                        <Paperclip size={12} className="shrink-0 text-slate-400" aria-label="Punya lampiran" />
                      )}
                    </div>
                    <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                      {unitName(task.business_unit_id)}
                      {task.campaign?.name ? ` · ${task.campaign.name}` : ''}
                      {task.blocker ? ` · Hambatan: ${task.blocker}` : ''}
                    </p>
                  </div>
                </td>
                <td className="whitespace-nowrap font-medium text-slate-700 dark:text-slate-300">
                  {platforms[task.platform]}
                </td>
                <td className="max-w-[140px] truncate text-slate-700 dark:text-slate-300">
                  {assigneeLabel}
                </td>
                <td onClick={(e) => e.stopPropagation()}>
                  {canEdit && task.status !== 'blocked' ? (
                    <select
                      aria-label={`Ubah stage ${task.title}`}
                      value={task.status}
                      disabled={isUpdating}
                      onChange={(e) =>
                        onQuickStatus(task, e.target.value as Exclude<Task['status'], 'blocked'>)
                      }
                      className={`rounded-md border border-transparent px-2 py-1 text-[11px] font-bold transition-colors focus:border-indigo-500 focus:outline-none ${STATUS_BADGE[task.status]}`}
                    >
                      {QUICK_STATUSES.map((st) => (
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
                  {formatDate(task.due_on)}
                </td>
                <td className="whitespace-nowrap font-mono text-[11px] tabular-nums text-slate-600 dark:text-slate-400">
                  {formatDate(task.publish_on)}
                </td>
                <td className="whitespace-nowrap text-right" onClick={(e) => e.stopPropagation()}>
                  <div className="inline-flex items-center justify-end gap-1">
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
  );
}
