import { ArrowRight, CalendarClock, CircleAlert, ClipboardCheck, Flag, ListTodo } from 'lucide-react';
import type { summary } from './repository';
import type { Focus } from './schedule';

export function CreativeOverview({ counts, period, onFocus }: {
  counts: Awaited<ReturnType<typeof summary>>; period: string; onFocus: (focus: Focus) => void;
}) {
  const metrics = [
    { focus: 'overdue', label: 'Terlambat', count: counts.overdue, icon: CalendarClock, color: 'coral' },
    { focus: 'review', label: 'Menunggu review', count: counts.review, icon: ClipboardCheck, color: 'blue' },
    { focus: 'blocked', label: 'Terhambat', count: counts.blocked, icon: CircleAlert, color: 'yellow' },
    { focus: 'unplanned', label: 'Tanpa PIC / deadline', count: counts.unplanned, icon: ListTodo, color: 'mint' },
  ] as const;
  const percent = counts.target ? Math.round(100 * counts.closed / counts.target) : 0;
  return <div className="space-y-4">
    <section className="creative-weekly-hero relative overflow-hidden space-y-3 rounded-2xl p-5 text-white sm:p-6" aria-label="Target minggu ini">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-bold text-indigo-100">
          <span className="grid h-7 w-7 place-items-center rounded-lg bg-white/15"><Flag size={15} /></span>
          <span>Target tim minggu ini</span>
        </div>
        <span className="rounded-full bg-white/15 px-3 py-1 font-mono text-xs font-bold text-white">{percent}% tercapai</span>
      </div>
      <p className="text-xs font-medium text-indigo-100/80">{period} · WIB</p>
      <p className="flex items-baseline gap-2">
        <strong className="font-mono text-3xl font-extrabold tracking-tight tabular-nums sm:text-4xl">{counts.closed}</strong>
        <span className="font-mono text-xl font-semibold text-indigo-200/80">/ {counts.target}</span>
        <span className="text-sm font-medium text-indigo-100">tugas selesai</span>
      </p>
      <div className="h-2 overflow-hidden rounded-full bg-white/20" role="progressbar" aria-valuenow={percent} aria-label="Persentase target mingguan">
        <div className="h-full rounded-full bg-gradient-to-r from-indigo-300 to-emerald-300 transition-all duration-300" style={{width:percent+'%'}} />
      </div>
      <div className="flex flex-wrap gap-2 text-xs font-semibold text-white">
        <span className="rounded-full bg-white/15 px-3 py-1">{counts.on_time} tepat waktu</span>
        <span className="rounded-full bg-white/15 px-3 py-1">{counts.target-counts.closed} masih terbuka</span>
        <span className="rounded-full bg-white/15 px-3 py-1">{counts.published_week} publikasi aktual</span>
      </div>
      {!counts.target && <p className="text-sm text-indigo-100">Belum ada tugas dengan deadline minggu ini.</p>}
      <button onClick={() => onFocus('week')} className="inline-flex items-center gap-2 rounded-lg bg-white px-3.5 py-2 text-xs sm:text-sm font-bold !text-slate-900 shadow-sm transition-colors hover:bg-indigo-50">
        Lihat tugas minggu ini <ArrowRight size={15} />
      </button>
    </section>
    <section className="space-y-3.5 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111827] sm:p-5" aria-label="Perlu ditindak">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-white">Perlu ditindak</h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">Ringkasan prioritas semua PIC pada unit &amp; kampanye terpilih.</p>
        </div>
        <span className="rounded-lg bg-slate-100 px-2.5 py-1 font-mono text-xs font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
          {counts.done}/{counts.total} selesai
        </span>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {metrics.map(({ focus, label, count, icon: Icon, color }) => <button key={focus} onClick={() => onFocus(focus)} data-tone={color}
          className="creative-focus-card group flex min-w-0 flex-col items-start gap-2 rounded-xl border p-3.5 text-left">
          <div className="flex w-full items-center justify-between">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-white/80 dark:bg-slate-900/60"><Icon size={16} /></span>
            <ArrowRight size={14} className="opacity-0 transition-opacity group-hover:opacity-80" />
          </div>
          <span className="font-mono text-2xl font-extrabold tabular-nums">{count}</span>
          <span className="text-xs font-bold leading-snug">{label}</span>
        </button>)}
      </div>
    </section>
  </div>;
}
