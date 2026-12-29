import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ExternalLink, FolderOpen, HardDrive, Image, Search } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { MIXPRO_DRIVE_FOLDERS } from '../shared/driveArchive';
import { CreativePager } from './CreativeAccounts';
import { button, errorText, field } from './CreativeForms';
import { isDemoText, PAGE_SIZE, safeOutputUrl } from './repository';
import { TableSkeleton } from './ui/Skeletons';

export function CreativeAssetLibrary({
  userId,
  unit,
  scope,
  onTask,
}: {
  userId: string;
  unit: string;
  scope: string;
  onTask: (id: string) => void;
}) {
  const [page, setPage] = useState(0);
  const [search, setSearch] = useState('');
  const assets = useQuery({
    queryKey: ['creative', userId, 'tasks', 'assets', unit, scope, page],
    queryFn: async ({ signal }) => {
      const start = page * PAGE_SIZE;
      let query = supabase.from('creative_tasks').select('id,title,output_url').neq('output_url', '');
      if (unit !== 'all') query = unit === 'unassigned' ? query.is('business_unit_id', null) : query.eq('business_unit_id', unit);
      if (scope !== 'all') query = scope === 'standalone' ? query.is('campaign_id', null) : query.eq('campaign_id', scope);
      const { data, error } = await query
        .order('updated_at', { ascending: false })
        .order('id')
        .range(start, start + PAGE_SIZE)
        .abortSignal(signal);
      if (error) throw error;
      return (data ?? []).filter((item) => !isDemoText(item.title) && !/example\.com/i.test(item.output_url ?? ''));
    },
  });

  const q = search.trim().toLowerCase();
  const visibleAssets = (assets.data ?? [])
    .slice(0, PAGE_SIZE)
    .filter((asset) => !q || `${asset.title} ${asset.output_url}`.toLowerCase().includes(q));

  return (
    <section
      className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-[#111827]"
      aria-label="Pustaka Aset Creative"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">Pustaka Aset &amp; Arsip Google Drive (5 TB)</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Tautan hasil produksi dari tugas Creative beserta akses cepat ke folder arsip video 5 TB.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href={MIXPRO_DRIVE_FOLDERS.rawFootage}
            target="_blank"
            rel="noopener noreferrer"
            className={`${button} !h-8 !text-xs`}
          >
            <FolderOpen size={13} /> Raw Footage ↗
          </a>
          <a
            href={MIXPRO_DRIVE_FOLDERS.finalVideos}
            target="_blank"
            rel="noopener noreferrer"
            className={`${button} !h-8 !text-xs`}
          >
            <HardDrive size={13} className="text-indigo-500" /> Arsip Video Final ↗
          </a>
          <div className="relative min-w-[190px]">
            <Search size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari judul atau domain…"
              aria-label="Cari aset"
              className={`${field} !h-8 !py-1 !pl-8 !pr-3 !text-xs`}
            />
          </div>
        </div>
      </div>

      {assets.isPending && <TableSkeleton rows={5} />}
      {assets.isError && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{errorText(assets.error)}</p>}
      {assets.isSuccess && !visibleAssets.length && (
        <p className="rounded-lg border border-dashed border-slate-200 p-5 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
          {q
            ? 'Tidak ada aset yang cocok dengan pencarian.'
            : 'Belum ada tautan hasil pada lingkup ini. Simpan link Google Drive / hasil akhir di detail tugas.'}
        </p>
      )}
      <ul className="divide-y divide-slate-100 dark:divide-slate-800">
        {visibleAssets.map((asset) => {
          const url = safeOutputUrl(asset.output_url);
          return (
            <li key={asset.id} className="flex flex-wrap items-center gap-3 py-3">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                <Image size={15} />
              </span>
              <div className="min-w-0 flex-1 break-words">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{asset.title}</h3>
                <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                  {url ? new URL(url).hostname : 'Tautan tidak valid'}
                </p>
              </div>
              <button type="button" className={`${button} !text-xs`} onClick={() => onTask(asset.id)}>
                Buka tugas
              </button>
              {url && (
                <a className={`${button} !text-xs`} href={url} target="_blank" rel="noopener noreferrer">
                  Buka aset <ExternalLink size={12} />
                </a>
              )}
            </li>
          );
        })}
      </ul>
      <CreativePager page={page} next={(assets.data?.length ?? 0) > PAGE_SIZE} onPage={setPage} />
    </section>
  );
}
