import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowUpRight, CalendarDays, ChevronLeft, ChevronRight, Flame } from 'lucide-react';
import { button, errorText, field, Options } from './CreativeForms';
import { channelPlatforms, eventKinds, monthEvents, type CalendarEvent } from './channelRepository';
import { accounts } from './commandRepository';
import { platforms } from './repository';
import { calendarMonth, shiftMonth } from './schedule';

const monthFormat = new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const dayFormat = new Intl.DateTimeFormat('id-ID', { dateStyle: 'full', timeZone: 'UTC' });
const shortDayFormat = new Intl.DateTimeFormat('id-ID', { weekday: 'short', day: '2-digit', timeZone: 'UTC' });
const weekdays = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];
const dateOf = (date: string) => new Date(date + 'T00:00:00Z');

function next7DaysFrom(baseIso: string): string[] {
  const start = dateOf(baseIso);
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(start.getTime() + i * 86_400_000);
    return d.toISOString().slice(0, 10);
  });
}

export function CreativeCalendar({ userId, unit, scope, today, selected, onSelect, onEvent, onOpenCalendar }: {
  userId: string; unit: string; scope: string; today: string; selected: string;
  onSelect: (day: string) => void; onEvent: (event: CalendarEvent) => void; onOpenCalendar?: () => void;
}) {
  const [kind, setKind] = useState('');
  const [calView, setCalView] = useState<'month' | 'heatmap'>('month');
  const compact = Boolean(onOpenCalendar);
  const { from, until, days } = calendarMonth(selected);
  const query = useQuery({
    queryKey: ['creative', userId, 'calendar', unit, scope, from],
    queryFn: ({ signal }) => monthEvents(unit, scope, from, until, signal),
  });
  const activeAccountsQuery = useQuery({
    queryKey: ['creative', userId, 'calendar-heatmap-accounts', unit],
    enabled: !compact && calView === 'heatmap',
    queryFn: ({ signal }) => accounts(unit, 0, signal, true),
    staleTime: 60_000,
  });

  const byDay = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    for (const event of query.data ?? []) {
      if (kind && event.kind !== kind) continue;
      const entries = map.get(event.event_day);
      if (entries) entries.push(event);
      else map.set(event.event_day, [event]);
    }
    return map;
  }, [query.data, kind]);

  const heatmapDays = useMemo(() => next7DaysFrom(today), [today]);
  const agenda = byDay.get(selected) ?? [];

  return <section className={'creative-calendar ' + (compact ? 'creative-calendar-compact' : 'creative-calendar-full')} aria-label={compact ? 'Kalender bulanan Pusat Kerja' : 'Kalender bulanan Creative'}>
    <div className="creative-calendar-heading">
      <div className="flex items-center gap-3"><span className="creative-color-icon" data-color="mint"><CalendarDays size={17} /></span>
        <div><p className="creative-eyebrow text-[10px] font-bold uppercase tracking-widest">Jadwal tim · WIB</p>
          <h2 className="text-lg font-bold">{compact ? 'Kalender tim' : 'Kalender & Slot Multi-Akun'}</h2></div></div>
      <div className="flex flex-wrap items-center gap-1.5">
        {!compact && (
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs font-bold dark:border-slate-700 dark:bg-slate-800/80">
            <button
              type="button"
              onClick={() => setCalView('month')}
              className={`rounded-md px-2.5 py-1 transition-colors ${calView === 'month' ? 'bg-white text-slate-900 shadow-2xs dark:bg-slate-700 dark:text-white' : 'text-slate-500 dark:text-slate-300'}`}
            >
              Kalender Bulanan
            </button>
            <button
              type="button"
              onClick={() => setCalView('heatmap')}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 transition-colors ${calView === 'heatmap' ? 'bg-white text-indigo-700 shadow-2xs dark:bg-slate-700 dark:text-indigo-300' : 'text-slate-500 dark:text-slate-300'}`}
            >
              <Flame size={12} /> Slot Akun (7 Hari)
            </button>
          </div>
        )}
        {onOpenCalendar && <button className={button + ' inline-flex items-center gap-1.5'} onClick={onOpenCalendar}>Buka kalender <ArrowUpRight size={15} /></button>}
      </div>
    </div>

    {!compact && calView === 'heatmap' ? (
      <div className="space-y-3">
        <p className="text-xs text-slate-600 dark:text-slate-400">
          Pantau slot jadwal konten harian per akun selama 7 hari ke depan (merah = slot kosong, hijau = target harian terpenuhi).
        </p>
        {activeAccountsQuery.isPending ? (
          <p className="text-xs text-slate-500">Memuat daftar akun aktif…</p>
        ) : !(activeAccountsQuery.data?.length) ? (
          <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-xs text-slate-500 dark:border-slate-700">
            Belum ada akun aktif pada unit bisnis ini. Tambahkan akun di menu Kanal &amp; Akun.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#111827]">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-900/70">
                  <th className="py-2.5 px-3 font-bold text-slate-600 dark:text-slate-300">Akun &amp; Platform</th>
                  {heatmapDays.map((d) => (
                    <th key={d} className={`py-2.5 px-2 text-center font-mono text-[11px] ${d === today ? 'text-indigo-700 dark:text-indigo-300 font-extrabold' : 'text-slate-500 dark:text-slate-400'}`}>
                      {shortDayFormat.format(dateOf(d))}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {(activeAccountsQuery.data ?? []).map((acc) => {
                  const quota = Math.max(1, Number(acc.daily_post_quota) || 1);
                  return (
                    <tr key={acc.id}>
                      <td className="py-2.5 px-3">
                        <span className="font-bold text-slate-900 dark:text-slate-100 block">{acc.handle}</span>
                        <span className="text-[10px] text-slate-500 dark:text-slate-400">
                          {channelPlatforms[acc.platform]} · Target {quota}/hari
                        </span>
                      </td>
                      {heatmapDays.map((d) => {
                        const scheduled = (byDay.get(d) ?? []).filter(
                          (e) => e.platform === acc.platform && (e.kind === 'publish' || e.kind === 'deadline'),
                        ).length;
                        const tone =
                          scheduled >= quota
                            ? 'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-500/20 dark:text-emerald-200 dark:border-emerald-500/30'
                            : scheduled > 0
                              ? 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-500/20 dark:text-amber-200 dark:border-amber-500/30'
                              : 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30';
                        return (
                          <td key={d} className="py-2 px-1.5 text-center">
                            <button
                              type="button"
                              onClick={() => { onSelect(d); setCalView('month'); }}
                              title={`${acc.handle} (${d}): ${scheduled}/${quota} terjadwal`}
                              className={`w-full rounded-lg border py-1.5 font-mono text-[11px] font-bold transition-transform hover:scale-[1.03] ${tone}`}
                            >
                              {scheduled}/{quota}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    ) : (
      <>
        <div className="creative-calendar-tools">
          <button className={button} aria-label="Bulan sebelumnya" onClick={() => onSelect(shiftMonth(selected, -1))}><ChevronLeft size={17} /></button>
          <h3 aria-live="polite" className="min-w-0 grow font-bold capitalize">{monthFormat.format(dateOf(from))}</h3>
          <button className={button} onClick={() => onSelect(today)}>Hari ini</button>
          <button className={button} aria-label="Bulan berikutnya" onClick={() => onSelect(shiftMonth(selected, 1))}><ChevronRight size={17} /></button>
          {!compact && <select className={field + ' sm:w-auto'} aria-label="Jenis jadwal" value={kind} onChange={event => setKind(event.target.value)}>
            <option value="">Semua jadwal</option><Options values={eventKinds} />
          </select>}
        </div>
        <div className="creative-calendar-grid">
          {weekdays.map(day => <span key={day} className="creative-calendar-weekday">{day}</span>)}
          {days.map(day => {
            const inside = day >= from && day < until;
            const entries = byDay.get(day) ?? [];
            const marks = [...new Set(entries.map(event => event.kind))];
            return inside ? <button type="button" key={day} className="creative-calendar-day" aria-pressed={day === selected}
              aria-current={day === today ? 'date' : undefined} aria-label={dayFormat.format(dateOf(day)) + (entries.length ? ', ' + entries.length + ' jadwal' : '')}
              onClick={() => onSelect(day)}>
              <span className="creative-calendar-number">{Number(day.slice(-2))}</span>
              <span className="creative-calendar-marks" aria-hidden="true">{marks.map(mark => <i key={mark} data-kind={mark} />)}</span>
              {!compact && <span className="creative-calendar-previews" aria-hidden="true">
                {entries.slice(0, 2).map(event => <span data-kind={event.kind} key={`${event.kind}:${event.item_id}`}>{event.title}</span>)}
                {entries.length > 2 && <small>+{entries.length - 2} lagi</small>}
              </span>}
            </button> : <span key={day} className="creative-calendar-blank" aria-hidden="true">{Number(day.slice(-2))}</span>;
          })}
        </div>
        <ul className="creative-calendar-legend" aria-label="Legenda jadwal">
          {Object.entries(eventKinds).filter(([key]) => !kind || key === kind).map(([key, label]) => <li key={key}><i data-kind={key} />{label}</li>)}
        </ul>
      </>
    )}
    <div className="creative-calendar-agenda">
      <h3 className="text-sm font-bold capitalize">{dayFormat.format(dateOf(selected))}</h3>
      {query.isPending && <p role="status" className="text-sm text-slate-600 dark:text-slate-400">Memuat jadwal…</p>}
      {query.isError && <p role="alert" className="text-sm text-rose-800 dark:text-rose-300">{errorText(query.error)}</p>}
      {query.isSuccess && !agenda.length && <p className="text-sm text-slate-600 dark:text-slate-400">Tidak ada jadwal pada tanggal ini.</p>}
      <ul className="grid gap-2">
        {agenda.map(event => <li key={`${event.kind}:${event.item_id}`}><button type="button" onClick={() => onEvent(event)}
          className="creative-calendar-event" data-kind={event.kind}>
          <span className="min-w-0"><strong className="block break-words text-sm">{event.title}</strong>
            <span className="block text-xs">{eventKinds[event.kind]} · {platforms[event.platform]}
              {selected < today && ((event.kind === 'deadline' && event.status !== 'done') || (event.kind === 'evaluation' && event.status !== 'evaluated')) ? ' · Terlambat' : ''}</span></span><ArrowUpRight size={15} className="shrink-0" />
        </button></li>)}
      </ul>
    </div>
  </section>;
}
