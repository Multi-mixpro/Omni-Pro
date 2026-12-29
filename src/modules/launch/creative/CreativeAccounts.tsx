import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, ExternalLink, LayoutGrid, Link2, Pencil, RefreshCw, Sparkles, Table2, Trash2 } from 'lucide-react';
import { useWorkspaceUnits, type WorkspaceUnit } from '../data/businessWorkspace';
import { button, Editor, errorText, field, Label, Options, People, primary } from './CreativeForms';
import { channelActivations, channelPlatforms, channelStatus, metrics } from './channelRepository';
import { parseProfileUrl, parseProfileUrlBatch } from './profileUrlParser';
import {
  accounts,
  accountSnapshots,
  accountStages,
  deleteAccount,
  monetizationGoals,
  patchAccountFields,
  publications,
  publicationSnapshots,
  saveAccount,
  savePublicationSnapshot,
  saveSnapshot,
  syncedPosts,
  triggerCloudAccountSync,
  type Publication,
  type Snapshot,
  type SocialAccount,
} from './commandRepository';
import { PAGE_SIZE, safeOutputUrl, type TeamMember } from './repository';
import { AccountIdentity } from './AccountIdentity';
import { SlideOverDrawer } from './ui/SlideOverDrawer';
import { TableSkeleton } from './ui/Skeletons';

const panel = 'rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111827]';
const value = (data: FormData, key: string) => String(data.get(key) ?? '').trim();
const format = new Intl.NumberFormat('id-ID');
const time = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Jakarta' });
const metric = (number: number | null) => (number === null ? '—' : format.format(number));
const rupiah = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 });

const SYNC_BADGES: Record<string, { label: string; className: string }> = {
  ok: {
    label: 'Auto-Sync OK',
    className: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30',
  },
  error: {
    label: 'Sync Gagal',
    className: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30',
  },
  manual: {
    label: 'Manual / Worker',
    className: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
  },
  never: {
    label: 'Belum Sync',
    className: 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700',
  },
};

export function PublicationList({ items, onSelect }: { items: Publication[]; onSelect?: (item: Publication) => void }) {
  return (
    <ul className="space-y-2">
      {items.map((row) => (
        <li key={row.id} className="text-sm">
          <a
            className="font-semibold text-indigo-600 underline dark:text-indigo-400"
            href={safeOutputUrl(row.published_url) || undefined}
            target="_blank"
            rel="noopener noreferrer"
          >
            Buka hasil tayang
          </a>
          <span className="text-slate-600 dark:text-slate-400">
            {' '}· {row.account?.handle ?? 'Akun'} · {time.format(new Date(row.published_at))} WIB
          </span>
          {onSelect && (
            <button className={button + ' ml-2 !py-1 !px-2.5 !text-xs'} onClick={() => onSelect(row)}>
              Performa konten
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}

function PostHistory({ post, userId, today, canEdit }: { post: Publication; userId: string; today: string; canEdit: boolean }) {
  const [page, setPage] = useState(0);
  const [adding, setAdding] = useState(false);
  const client = useQueryClient();
  const key = ['creative', userId, 'post-snapshots', post.id];
  const query = useQuery({ queryKey: [...key, page], queryFn: ({ signal }) => publicationSnapshots(post.id, page, signal) });
  return (
    <section className="space-y-3 rounded-xl border border-slate-200 p-3 dark:border-slate-800 dark:bg-slate-900/40" aria-label="Performa konten terpilih">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-sm font-bold">Performa konten · {time.format(new Date(post.published_at))} WIB</h4>
        {canEdit && <button className={`${button} !text-xs`} onClick={() => setAdding(true)}>Catat hasil konten</button>}
      </div>
      {adding && (
        <Editor
          title="Hasil konten per periode"
          onCancel={() => setAdding(false)}
          onSaved={() => {
            setAdding(false);
            setPage(0);
            void client.invalidateQueries({ queryKey: key });
          }}
          onSave={(data) => {
            const start = value(data, 'start');
            const end = value(data, 'end');
            const min = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Jakarta' }).format(new Date(post.published_at));
            if (!start || !end || start < min || start > end || end > today) {
              throw new Error('Periode harus berada di antara tanggal tayang dan hari ini.');
            }
            const number = (k: string) => (value(data, k) === '' ? null : Number(value(data, k)));
            const draft = { period_start: start, period_end: end, views: number('views'), reach: number('reach'), link_clicks: number('clicks') };
            if ([draft.views, draft.reach, draft.link_clicks].every((x) => x === null)) throw new Error('Isi minimal satu metrik.');
            return savePublicationSnapshot(post.id, draft);
          }}
        >
          <Label title="Awal periode"><input className={field} name="start" type="date" required max={today} /></Label>
          <Label title="Akhir periode"><input className={field} name="end" type="date" required defaultValue={today} max={today} /></Label>
          {[['views', 'Views'], ['reach', 'Akun dijangkau'], ['clicks', 'Klik tautan']].map(([k, label]) => (
            <Label key={k} title={label}><input className={field} type="number" min={0} max={2147483647} name={k} /></Label>
          ))}
        </Editor>
      )}
      {query.isPending && <TableSkeleton rows={3} />}
      {query.isError && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{errorText(query.error)}</p>}
      {query.isSuccess && !query.data.length && <p className="text-sm text-slate-500 dark:text-slate-400">Belum ada hasil konten.</p>}
      <ul className="divide-y divide-slate-200 dark:divide-slate-800">
        {query.data?.slice(0, PAGE_SIZE).map((row) => (
          <li className="py-2 text-sm" key={row.period_start + row.period_end}>
            <strong>{row.period_start} – {row.period_end}</strong>
            <p className="font-mono text-xs text-slate-600 dark:text-slate-300">
              Views {metric(row.views)} · Jangkauan {metric(row.reach)} · Klik {metric(row.link_clicks)}
            </p>
          </li>
        ))}
      </ul>
      <CreativePager page={page} next={(query.data?.length ?? 0) > PAGE_SIZE} onPage={setPage} />
    </section>
  );
}

export function CreativePager({ page, next, onPage }: { page: number; next: boolean; onPage: (page: number) => void }) {
  if (!page && !next) return null;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" className={button} disabled={!page} onClick={() => onPage(page - 1)}>Sebelumnya</button>
      <span className="font-mono text-xs text-slate-500 dark:text-slate-400">Halaman {page + 1}</span>
      <button type="button" className={button} disabled={!next} onClick={() => onPage(page + 1)}>Berikutnya</button>
    </div>
  );
}

function AccountHistory({
  account,
  unit,
  userId,
  today,
  canEdit,
  onActivation,
  onSyncOne,
  syncing,
}: {
  account: SocialAccount;
  unit?: WorkspaceUnit;
  userId: string;
  today: string;
  canEdit: boolean;
  onActivation: (id: string, campaignId: string) => void;
  onSyncOne: () => void;
  syncing: boolean;
}) {
  const client = useQueryClient();
  const [mode, setMode] = useState<'metrics' | 'feed' | 'publications' | 'ads'>('metrics');
  const [selectedPost, setSelectedPost] = useState<Publication | null>(null);
  const [adding, setAdding] = useState(false);
  const [page, setPage] = useState(0);
  const key = ['creative', userId];

  const history = useQuery({
    queryKey: [...key, 'snapshots', account.id, page],
    queryFn: ({ signal }) => accountSnapshots(account.id, page, signal),
    enabled: mode === 'metrics',
  });
  const feed = useQuery({
    queryKey: [...key, 'synced-posts', account.id, page],
    queryFn: ({ signal }) => syncedPosts(account.id, page, signal),
    enabled: mode === 'feed',
  });
  const posts = useQuery({
    queryKey: [...key, 'publications', 'account', account.id, page],
    queryFn: ({ signal }) => publications('account_id', account.id, page, signal),
    enabled: mode === 'publications',
  });
  const ads = useQuery({
    queryKey: [...key, 'activations', 'account', account.id, page],
    queryFn: ({ signal }) => channelActivations('all', 'all', page, '', '', today, signal, account.id),
    enabled: mode === 'ads',
  });

  const current = mode === 'metrics' ? history : mode === 'feed' ? feed : mode === 'publications' ? posts : ads;
  const syncBadge = SYNC_BADGES[account.sync_status ?? 'never'] ?? SYNC_BADGES.never;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/50">
        <div className="space-y-1">
          <AccountIdentity account={account} unit={unit} />
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className={`rounded-md border px-2 py-0.5 font-semibold ${syncBadge.className}`}>
              {syncBadge.label}
            </span>
            {account.last_synced_at && (
              <span className="font-mono text-slate-500 dark:text-slate-400">
                Terakhir: {time.format(new Date(account.last_synced_at))} WIB
              </span>
            )}
          </div>
          {account.sync_error && (
            <p className="text-xs text-amber-700 dark:text-amber-300">{account.sync_error}</p>
          )}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {canEdit && ['youtube', 'instagram', 'tiktok', 'threads', 'x', 'facebook'].includes(account.platform) && (
            <button type="button" className={`${button} !text-xs`} disabled={syncing} onClick={onSyncOne}>
              <RefreshCw size={12} className={syncing ? 'animate-spin' : ''} />
              {syncing ? 'Menyinkronkan…' : 'Sync Profil & Metrik'}
            </button>
          )}
          {canEdit && mode === 'metrics' && (
            <button className={`${primary} !text-xs`} onClick={() => setAdding(true)}>
              Catat metrik manual
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-2.5 dark:border-slate-800">
        <button
          className={mode === 'metrics' ? primary : button}
          aria-pressed={mode === 'metrics'}
          onClick={() => { setMode('metrics'); setPage(0); }}
        >
          Performa
        </button>
        <button
          className={mode === 'feed' ? primary : button}
          aria-pressed={mode === 'feed'}
          onClick={() => { setMode('feed'); setPage(0); setAdding(false); }}
        >
          Feed Auto-Sync
        </button>
        <button
          className={mode === 'publications' ? primary : button}
          aria-pressed={mode === 'publications'}
          onClick={() => { setMode('publications'); setPage(0); setAdding(false); }}
        >
          Bukti Tayang Tugas
        </button>
        <button
          className={mode === 'ads' ? primary : button}
          aria-pressed={mode === 'ads'}
          onClick={() => { setMode('ads'); setPage(0); setAdding(false); }}
        >
          Iklan &amp; Aktivasi
        </button>
      </div>

      {adding && (
        <Editor
          title="Snapshot dari laporan platform"
          onCancel={() => setAdding(false)}
          onSaved={() => {
            setAdding(false);
            setPage(0);
            void client.invalidateQueries({ queryKey: [...key, 'snapshots', account.id] });
          }}
          onSave={(data) => {
            const start = value(data, 'start');
            const end = value(data, 'end');
            if (!start || !end || start > end || end > today) throw new Error('Pilih periode laporan yang valid sampai hari ini.');
            const numeric = (k: string) => (value(data, k) === '' ? null : Number(value(data, k)));
            const draft: Snapshot = {
              period_start: start,
              period_end: end,
              source: 'platform',
              followers: numeric('followers'),
              views: numeric('views'),
              reach: numeric('reach'),
              link_clicks: numeric('clicks'),
            };
            if ([draft.followers, draft.views, draft.reach, draft.link_clicks].every((x) => x === null)) {
              throw new Error('Isi minimal satu metrik.');
            }
            return saveSnapshot(account.id, draft);
          }}
        >
          <Label title="Awal periode"><input className={field} name="start" type="date" max={today} required /></Label>
          <Label title="Akhir periode"><input className={field} name="end" type="date" max={today} defaultValue={today} required /></Label>
          {[['followers', 'Pengikut akhir periode'], ['views', 'Views'], ['reach', 'Akun dijangkau'], ['clicks', 'Klik tautan']].map(([k, label]) => (
            <Label key={k} title={label}><input className={field} name={k} type="number" min={0} max={2147483647} placeholder="Kosong jika belum tersedia" /></Label>
          ))}
        </Editor>
      )}

      {current.isPending && <TableSkeleton rows={4} />}
      {current.isError && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{errorText(current.error)}</p>}
      {current.isSuccess && !current.data.length && (
        <p className="rounded-lg border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
          {mode === 'feed'
            ? 'Belum ada postingan hasil auto-sync. Klik "Sync Akun Ini" (YouTube/IG) atau jalankan Local PC Worker (TikTok).'
            : 'Belum ada catatan.'}
        </p>
      )}

      {mode === 'metrics' && !!history.data?.length && (
        <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
          <table className="creative-table min-w-[520px] text-xs">
            <thead>
              <tr>
                {['Periode / Sumber', 'Pengikut', 'Views', 'Jangkauan', 'Klik'].map((label) => (
                  <th key={label}>{label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {history.data.slice(0, PAGE_SIZE).map((row, index) => {
                const earlier = history.data.slice(index + 1).find(
                  (item) => item.period_end < row.period_start && item.followers !== null,
                );
                const delta =
                  row.followers !== null && earlier?.followers != null ? row.followers - earlier.followers : null;
                const sourceText =
                  row.source === 'api' ? 'Auto-Sync API' : row.source === 'platform' ? 'Laporan platform' : 'CSV';
                return (
                  <tr key={row.period_start + row.period_end + row.source}>
                    <td>
                      <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                        {row.period_start} – {row.period_end}
                      </span>
                      <span className="block text-[11px] text-slate-500 dark:text-slate-400">{sourceText}</span>
                    </td>
                    <td className="font-mono font-semibold">
                      {metric(row.followers)}
                      {delta !== null && (
                        <span className={`block text-[10px] ${delta >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                          {delta > 0 ? '+' : ''}{format.format(delta)}
                        </span>
                      )}
                    </td>
                    <td className="font-mono">{metric(row.views)}</td>
                    <td className="font-mono">{metric(row.reach)}</td>
                    <td className="font-mono">{metric(row.link_clicks)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {mode === 'feed' && !!feed.data?.length && (
        <div className="space-y-2">
          {feed.data.slice(0, PAGE_SIZE).map((post) => (
            <div
              key={post.id}
              className="flex items-start justify-between gap-3 rounded-lg border border-slate-200 p-3 dark:border-slate-800"
            >
              <div className="min-w-0 flex-1 space-y-1">
                <a
                  href={safeOutputUrl(post.published_url) || undefined}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-sm font-semibold text-slate-900 hover:text-indigo-600 dark:text-slate-100 dark:hover:text-indigo-400"
                >
                  <span className="truncate">{post.title || post.published_url}</span>
                  <ExternalLink size={12} className="shrink-0" />
                </a>
                <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                  {post.published_at ? `${time.format(new Date(post.published_at))} WIB` : 'Tanggal tidak tersedia'}
                  {' · '}Sumber: {post.sync_source}
                </p>
              </div>
              <div className="flex shrink-0 gap-3 font-mono text-xs text-slate-700 dark:text-slate-300">
                <div className="text-right">
                  <span className="block text-[10px] text-slate-400">Views</span>
                  <strong>{metric(post.views)}</strong>
                </div>
                <div className="text-right">
                  <span className="block text-[10px] text-slate-400">Likes</span>
                  <strong>{metric(post.likes)}</strong>
                </div>
                <div className="text-right">
                  <span className="block text-[10px] text-slate-400">Komen</span>
                  <strong>{metric(post.comments)}</strong>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {mode === 'publications' && (
        <>
          <PublicationList items={posts.data?.slice(0, PAGE_SIZE) ?? []} onSelect={setSelectedPost} />
          {selectedPost && <PostHistory key={selectedPost.id} post={selectedPost} userId={userId} today={today} canEdit={canEdit} />}
        </>
      )}

      {mode === 'ads' && (
        <ul className="divide-y divide-slate-200 dark:divide-slate-800">
          {ads.data?.slice(0, PAGE_SIZE).map((row) => (
            <li key={row.id} className="py-2.5 text-sm">
              <strong>{row.name}</strong>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {row.campaign?.name} · {channelStatus[row.status]} · Evaluasi {row.review_on}
              </p>
              <p className="font-mono text-xs text-slate-700 dark:text-slate-300">
                {metrics[row.metric]} {format.format(row.actual_result)} / {format.format(row.target_result)}
                {row.distribution === 'paid'
                  ? ' · Belanja ' + rupiah.format(row.spent_idr) + ' / ' + rupiah.format(row.budget_idr)
                  : ' · Organik'}
              </p>
              <button type="button" className={`${button} mt-2 !text-xs`} onClick={() => onActivation(row.id, row.campaign_id)}>
                Buka evaluasi
              </button>
            </li>
          ))}
        </ul>
      )}

      <CreativePager
        page={page}
        next={(current.data?.length ?? 0) > PAGE_SIZE}
        onPage={(next) => {
          setPage(next);
          setSelectedPost(null);
        }}
      />
    </div>
  );
}

export function CreativeAccounts({
  userId,
  unit,
  today,
  canEdit,
  members,
  onActivation,
  onOpenAi,
}: {
  userId: string;
  unit: string;
  today: string;
  canEdit: boolean;
  members: TeamMember[];
  onActivation: (id: string, campaignId: string) => void;
  onOpenAi?: () => void;
}) {
  const client = useQueryClient();
  const units = useWorkspaceUnits();
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [editor, setEditor] = useState<SocialAccount | 'new' | null>(null);
  const [platform, setPlatform] = useState('');
  const [activeOnly, setActiveOnly] = useState(false);
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [viewMode, setViewMode] = useState<'matrix' | 'cards'>('matrix');
  const [patchError, setPatchError] = useState('');
  const [syncNotice, setSyncNotice] = useState('');
  const [copiedWorkerCmd, setCopiedWorkerCmd] = useState(false);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkUnit, setBulkUnit] = useState(unit !== 'all' && unit !== 'unassigned' ? unit : '');
  const [bulkText, setBulkText] = useState('');
  const [bulkBusy, setBulkBusy] = useState(false);

  // Controlled fields for single-account editor so pasting a profile URL auto-fills Platform, Handle & Channel ID
  const [draftUnit, setDraftUnit] = useState('');
  const [draftPlatform, setDraftPlatform] = useState<SocialAccount['platform']>('instagram');
  const [draftHandle, setDraftHandle] = useState('');
  const [draftUrl, setDraftUrl] = useState('');
  const [draftExternalId, setDraftExternalId] = useState('');
  const [detectedHint, setDetectedHint] = useState('');

  const openAccountEditor = (target: SocialAccount | 'new') => {
    setEditor(target);
    setBulkOpen(false);
    setDetectedHint('');
    if (target === 'new') {
      setDraftUnit(unit !== 'all' && unit !== 'unassigned' ? unit : '');
      setDraftPlatform('instagram');
      setDraftHandle('');
      setDraftUrl('');
      setDraftExternalId('');
    } else {
      setDraftUnit(target.business_unit_id ?? '');
      setDraftPlatform(target.platform);
      setDraftHandle(target.handle);
      setDraftUrl(target.profile_url ?? '');
      setDraftExternalId(target.external_account_id ?? '');
    }
  };

  const handleProfileUrlChange = (rawValue: string) => {
    setDraftUrl(rawValue);
    const parsed = parseProfileUrl(rawValue);
    if (parsed) {
      if (editor === 'new') setDraftPlatform(parsed.platform);
      if (!draftHandle || editor === 'new') setDraftHandle(parsed.handle);
      if (parsed.externalAccountId) setDraftExternalId(parsed.externalAccountId);
      setDetectedHint(`Terdeteksi otomatis: ${channelPlatforms[parsed.platform]} · ${parsed.handle}`);
    } else {
      setDetectedHint('');
    }
  };

  const parsedBulk = useMemo(() => parseProfileUrlBatch(bulkText), [bulkText]);

  const handleBulkImport = async () => {
    const targetUnit = bulkUnit || (unit !== 'all' && unit !== 'unassigned' ? unit : '');
    if (!targetUnit || !parsedBulk.length) {
      setPatchError('Pilih unit bisnis dan tempel minimal 1 tautan profil IG / TikTok / YouTube yang valid.');
      return;
    }
    setBulkBusy(true);
    setPatchError('');
    setSyncNotice('');
    let created = 0;
    let skipped = 0;
    for (const item of parsedBulk) {
      try {
        await saveAccount({
          business_unit_id: targetUnit,
          platform: item.platform,
          handle: item.handle,
          profile_url: item.profileUrl,
          external_account_id: item.externalAccountId,
          owner_id: null,
          is_active: true,
          niche_pillar: '',
          voice_persona: '',
          daily_post_quota: 1,
          account_stage: 'warmup',
          monetization_goal: 'brand_traffic',
        });
        created += 1;
      } catch {
        skipped += 1;
      }
    }
    setBulkBusy(false);
    setBulkText('');
    setBulkOpen(false);
    setSyncNotice(
      `Impor selesai: ${created} akun ditambahkan${skipped ? `, ${skipped} dilewati (sudah ada)` : ''}. Menjalankan auto-sync…`,
    );
    void client.invalidateQueries({ queryKey: ['creative', userId, 'accounts'] });
    if (created > 0) {
      syncMutation.mutate(undefined);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput);
      setPage(0);
    }, 250);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const query = useQuery({
    queryKey: ['creative', userId, 'accounts', unit, page, platform, activeOnly, debouncedSearch],
    queryFn: ({ signal }) => accounts(unit, page, signal, activeOnly, platform, debouncedSearch),
  });

  const patchMutation = useMutation({
    mutationFn: (vars: {
      item: SocialAccount;
      patch: Parameters<typeof patchAccountFields>[2];
    }) => patchAccountFields(vars.item.id, vars.item.updated_at, vars.patch),
    onSuccess: () => {
      setPatchError('');
      void client.invalidateQueries({ queryKey: ['creative', userId, 'accounts'] });
    },
    onError: (e) => setPatchError(errorText(e)),
  });

  const syncMutation = useMutation({
    mutationFn: (accountId?: string) =>
      triggerCloudAccountSync({
        account_id: accountId ?? null,
        business_unit_id: !accountId && unit !== 'all' && unit !== 'unassigned' ? unit : null,
      }),
    onSuccess: (res) => {
      setPatchError('');
      setSyncNotice(
        `Sync selesai: ${res.synced_ok} berhasil, ${res.manual_or_skipped} manual/worker lokal, ${res.failed} gagal.`,
      );
      void client.invalidateQueries({ queryKey: ['creative', userId, 'accounts'] });
      void client.invalidateQueries({ queryKey: ['creative', userId, 'snapshots'] });
      void client.invalidateQueries({ queryKey: ['creative', userId, 'synced-posts'] });
    },
    onError: (e) => setPatchError(errorText(e)),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteAccount(id),
    onSuccess: (_, id) => {
      setPatchError('');
      if (selected === id) setSelected(null);
      setSyncNotice('Akun berhasil dihapus.');
      void client.invalidateQueries({ queryKey: ['creative', userId, 'accounts'] });
    },
    onError: (e) => setPatchError(errorText(e)),
  });

  const handleDeleteAccount = (item: SocialAccount) => {
    if (confirm(`Hapus akun "${item.handle}" (${channelPlatforms[item.platform]})?`)) {
      deleteMutation.mutate(item.id);
    }
  };

  const visibleAccounts = useMemo(() => query.data?.slice(0, PAGE_SIZE) ?? [], [query.data]);
  const kpi = useMemo(() => {
    let activeCount = 0;
    let totalDailyQuota = 0;
    let warmup = 0;
    let growth = 0;
    let monetized = 0;
    for (const acc of visibleAccounts) {
      if (acc.is_active) {
        activeCount += 1;
        totalDailyQuota += Number(acc.daily_post_quota ?? 1);
      }
      if (acc.account_stage === 'warmup') warmup += 1;
      else if (acc.account_stage === 'growth') growth += 1;
      else if (acc.account_stage === 'monetized') monetized += 1;
    }
    return { activeCount, totalDailyQuota, warmup, growth, monetized };
  }, [visibleAccounts]);

  const row = editor === 'new' ? undefined : editor ?? undefined;
  const current = query.data?.find((item) => item.id === selected) ?? null;

  const memberMap = useMemo(() => new Map(members.map((m) => [m.id, m.full_name])), [members]);
  const unitMap = useMemo(() => new Map((units.data ?? []).map((u) => [u.id, u])), [units.data]);

  return (
    <div className="space-y-4">
      <section className={panel + ' space-y-3.5'} aria-label="Akun dan performa">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">Jaringan Multi-Akun &amp; Auto-Sync</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Worksheet multi-akun dengan auto-sync resmi YouTube/IG &amp; worker lokal TikTok (Rp 0, anti-ban).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <div className="hidden rounded-lg border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-800/80 lg:inline-flex">
              <button
                type="button"
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold ${
                  viewMode === 'matrix'
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
                onClick={() => setViewMode('matrix')}
              >
                <Table2 className="h-3.5 w-3.5" /> Worksheet
              </button>
              <button
                type="button"
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold ${
                  viewMode === 'cards'
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
                onClick={() => setViewMode('cards')}
              >
                <LayoutGrid className="h-3.5 w-3.5" /> Kartu
              </button>
            </div>
            {canEdit && (
              <button
                type="button"
                className={`${button} !text-xs`}
                disabled={syncMutation.isPending}
                onClick={() => syncMutation.mutate(undefined)}
              >
                <RefreshCw size={13} className={syncMutation.isPending ? 'animate-spin' : ''} />
                {syncMutation.isPending ? 'Menyinkronkan…' : 'Sync Semua Akun'}
              </button>
            )}
            {onOpenAi && (
              <button type="button" className={`${button} !text-xs`} onClick={onOpenAi}>
                <Sparkles size={13} /> Analisa AI
              </button>
            )}
            {canEdit && unit !== 'unassigned' && (
              <>
                <button
                  type="button"
                  className={`${bulkOpen ? primary : button} !text-xs`}
                  onClick={() => {
                    setBulkOpen((prev) => !prev);
                    setEditor(null);
                    if (!bulkUnit && unit !== 'all') setBulkUnit(unit);
                  }}
                >
                  <Link2 size={13} /> Impor Link Profil
                </button>
                <button className={`${primary} !text-xs`} onClick={() => openAccountEditor('new')}>
                  + Tambah akun
                </button>
              </>
            )}
          </div>
        </div>

        {/* KPI Rollup Bar */}
        {visibleAccounts.length > 0 && (
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 dark:border-slate-800 dark:bg-slate-900/40">
              <p className="text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">Akun Aktif</p>
              <p className="font-mono text-lg font-bold text-slate-900 dark:text-slate-100">
                {kpi.activeCount} <span className="text-xs font-normal text-slate-500">/ {visibleAccounts.length}</span>
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 dark:border-slate-800 dark:bg-slate-900/40">
              <p className="text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">Kapasitas / Hari</p>
              <p className="font-mono text-lg font-bold text-indigo-600 dark:text-indigo-400">
                {kpi.totalDailyQuota} <span className="text-xs font-normal text-slate-500">konten</span>
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 dark:border-slate-800 dark:bg-slate-900/40">
              <p className="text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">Warm-up / Growth</p>
              <p className="font-mono text-lg font-bold text-teal-600 dark:text-teal-400">
                {kpi.warmup} / {kpi.growth}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 dark:border-slate-800 dark:bg-slate-900/40">
              <p className="text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">Monetized</p>
              <p className="font-mono text-lg font-bold text-amber-600 dark:text-amber-400">{kpi.monetized}</p>
            </div>
          </div>
        )}

        <div className="grid gap-2 rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 dark:border-slate-800 dark:bg-slate-900/40 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <Label title="Cari akun">
            <input
              className={`${field} !text-xs`}
              type="search"
              value={searchInput}
              maxLength={100}
              placeholder="Nama atau handle"
              onChange={(event) => {
                setSearchInput(event.target.value);
                setSelected(null);
              }}
            />
          </Label>
          <Label title="Platform">
            <select
              className={`${field} !text-xs`}
              value={platform}
              onChange={(event) => {
                setPlatform(event.target.value);
                setPage(0);
                setSelected(null);
              }}
            >
              <option value="">Semua platform</option>
              <Options values={channelPlatforms} />
            </select>
          </Label>
          <label className="flex min-h-9 items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200">
            <input
              type="checkbox"
              checked={activeOnly}
              onChange={(event) => {
                setActiveOnly(event.target.checked);
                setPage(0);
                setSelected(null);
              }}
            />
            Hanya akun aktif
          </label>
        </div>

        {syncNotice && (
          <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-200">
            {syncNotice}
          </p>
        )}
        {patchError && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-200">{patchError}</p>}

        {visibleAccounts.some((a) => a.sync_status === 'manual' && ['instagram', 'tiktok'].includes(a.platform)) && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
            <span>
              Beberapa akun IG/TikTok dibatasi IP cloud. Jalankan <strong>Local PC Worker</strong> dari PC lokal agar foto profil &amp; follower tertarik 100% aman (Rp 0):
            </span>
            <button
              type="button"
              onClick={() => {
                const cmd = 'python tools/sync_social_accounts.py';
                navigator.clipboard.writeText(cmd).then(() => {
                  setCopiedWorkerCmd(true);
                  setTimeout(() => setCopiedWorkerCmd(false), 2000);
                }).catch(() => {});
              }}
              className="inline-flex shrink-0 items-center gap-1 rounded-md border border-amber-300 bg-white px-2.5 py-1 font-mono text-[11px] font-bold text-amber-900 hover:bg-amber-100 dark:border-amber-500/40 dark:bg-slate-900 dark:text-amber-200"
            >
              <Copy size={11} />
              {copiedWorkerCmd ? 'Perintah Tersalin!' : 'Salin Perintah Worker'}
            </button>
          </div>
        )}

        {bulkOpen && canEdit && (
          <div className="space-y-3 rounded-xl border border-indigo-200 bg-indigo-50/50 p-3.5 dark:border-indigo-500/30 dark:bg-indigo-950/20">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Impor Cepat dari Link Profil (Auto-Deteksi Platform &amp; Handle)
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Tempel link profil IG, TikTok, YouTube (@handle atau /channel/UC...), Threads, atau X — 1 link per baris.
                </p>
              </div>
              <select
                aria-label="Unit bisnis impor"
                className={`${field} !w-auto !h-8 !py-1 !text-xs`}
                value={bulkUnit || (unit !== 'all' && unit !== 'unassigned' ? unit : '')}
                onChange={(e) => setBulkUnit(e.target.value)}
              >
                <option value="">Pilih unit bisnis…</option>
                {units.data?.filter((item) => item.is_active).map((item) => (
                  <option key={item.id} value={item.id}>{item.name}</option>
                ))}
              </select>
            </div>
            <textarea
              rows={3}
              className={`${field} font-mono text-xs`}
              value={bulkText}
              onChange={(e) => setBulkText(e.target.value)}
              placeholder={'https://www.instagram.com/ggsupply.id/\nhttps://www.tiktok.com/@ggsupply.id\nhttps://www.tiktok.com/@baksoujobogor\nhttps://www.youtube.com/@BaksoUjoBogor'}
            />
            {parsedBulk.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {parsedBulk.map((item) => (
                  <span
                    key={`${item.platform}:${item.handle}`}
                    className="inline-flex items-center gap-1 rounded-md border border-indigo-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-indigo-800 dark:border-indigo-500/40 dark:bg-slate-900 dark:text-indigo-200"
                  >
                    <span className="uppercase text-[10px] text-slate-400">{item.platform}</span>
                    <span>{item.handle}</span>
                  </span>
                ))}
              </div>
            )}
            <div className="flex justify-end gap-2">
              <button type="button" className={`${button} !text-xs`} onClick={() => setBulkOpen(false)}>
                Batal
              </button>
              <button
                type="button"
                className={`${primary} !text-xs`}
                disabled={bulkBusy || !parsedBulk.length}
                onClick={() => void handleBulkImport()}
              >
                {bulkBusy ? 'Mengimpor…' : `Impor ${parsedBulk.length} Akun & Sync`}
              </button>
            </div>
          </div>
        )}

        {query.isPending && <TableSkeleton rows={5} />}
        {query.isError && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{errorText(query.error)}</p>}
        {query.isSuccess && !visibleAccounts.length && (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {debouncedSearch || platform || activeOnly ? 'Tidak ada akun yang cocok dengan filter.' : 'Belum ada akun pada unit ini.'}
          </p>
        )}

        {/* VIEW 1: DESKTOP ADAPTIVE WORKSHEET MATRIX (>= 1024px) with Sticky Right Action */}
        {viewMode === 'matrix' && visibleAccounts.length > 0 && (
          <div className="hidden overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800 lg:block">
            <table className="creative-table w-full text-xs">
              <thead>
                <tr>
                  <th className="min-w-[210px]">Akun &amp; Platform</th>
                  <th className="w-[115px]">Status Sync</th>
                  <th className="hidden xl:table-cell">Niche &amp; VO</th>
                  <th className="w-[82px]">Kuota/Hari</th>
                  <th className="w-[155px]">Fase Akun</th>
                  <th className="hidden 2xl:table-cell">Target Monetisasi</th>
                  <th className="hidden xl:table-cell">PIC</th>
                  <th className="sticky right-0 z-10 w-[166px] bg-slate-100/95 text-right dark:bg-[#161f32]">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {visibleAccounts.map((item) => {
                  const badge = SYNC_BADGES[item.sync_status ?? 'never'] ?? SYNC_BADGES.never;
                  return (
                    <tr key={item.id} className={`group ${!item.is_active ? 'opacity-60' : ''}`}>
                      <td>
                        <AccountIdentity account={item} unit={unitMap.get(item.business_unit_id)} />
                      </td>
                      <td>
                        <span className={`inline-block rounded-md border px-2 py-0.5 text-[11px] font-semibold ${badge.className}`}>
                          {badge.label}
                        </span>
                        {item.last_synced_at && (
                          <span className="mt-0.5 block font-mono text-[10px] text-slate-400">
                            {time.format(new Date(item.last_synced_at))}
                          </span>
                        )}
                      </td>
                      <td className="hidden xl:table-cell">
                        <p className="font-medium text-slate-800 dark:text-slate-100">{item.niche_pillar || '—'}</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">VO: {item.voice_persona || 'Belum diset'}</p>
                      </td>
                      <td>
                        {canEdit ? (
                          <input
                            key={`${item.id}-${item.daily_post_quota ?? 1}`}
                            type="number"
                            min={0}
                            max={20}
                            aria-label={`Kuota harian ${item.handle}`}
                            defaultValue={item.daily_post_quota ?? 1}
                            className="w-14 rounded-md border border-slate-200 bg-white px-2 py-1 font-mono text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                            onBlur={(e) => {
                              const next = Math.min(Math.max(Math.round(Number(e.target.value) || 0), 0), 20);
                              if (next !== (item.daily_post_quota ?? 1)) {
                                patchMutation.mutate({ item, patch: { daily_post_quota: next } });
                              }
                            }}
                          />
                        ) : (
                          <span className="font-mono">{item.daily_post_quota ?? 1}/hari</span>
                        )}
                      </td>
                      <td>
                        {canEdit ? (
                          <select
                            aria-label={`Fase akun ${item.handle}`}
                            className="w-full rounded-md border border-slate-200 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                            value={item.account_stage ?? 'warmup'}
                            onChange={(e) =>
                              patchMutation.mutate({
                                item,
                                patch: { account_stage: e.target.value as SocialAccount['account_stage'] },
                              })
                            }
                          >
                            <Options values={accountStages} />
                          </select>
                        ) : (
                          <span>{accountStages[item.account_stage] ?? item.account_stage}</span>
                        )}
                      </td>
                      <td className="hidden 2xl:table-cell">
                        {canEdit ? (
                          <select
                            aria-label={`Monetisasi ${item.handle}`}
                            className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                            value={item.monetization_goal ?? 'brand_traffic'}
                            onChange={(e) =>
                              patchMutation.mutate({
                                item,
                                patch: { monetization_goal: e.target.value as SocialAccount['monetization_goal'] },
                              })
                            }
                          >
                            <Options values={monetizationGoals} />
                          </select>
                        ) : (
                          <span>{monetizationGoals[item.monetization_goal] ?? item.monetization_goal}</span>
                        )}
                      </td>
                      <td className="hidden text-slate-600 dark:text-slate-300 xl:table-cell">
                        {item.owner_id ? memberMap.get(item.owner_id) ?? '—' : '—'}
                      </td>
                      <td className="sticky right-0 z-10 whitespace-nowrap bg-white text-right shadow-[-8px_0_12px_-8px_rgba(15,23,42,0.1)] group-hover:bg-slate-50 dark:bg-[#111827] dark:group-hover:bg-[#1b253b]">
                        <div className="inline-flex items-center justify-end gap-1">
                          {canEdit && (
                            <button
                              type="button"
                              title="Sync foto profil & follower"
                              aria-label={`Sync ${item.handle}`}
                              disabled={syncMutation.isPending && syncMutation.variables === item.id}
                              className={`${button} !h-7 !w-7 !p-0`}
                              onClick={() => syncMutation.mutate(item.id)}
                            >
                              <RefreshCw size={12} className={syncMutation.isPending && syncMutation.variables === item.id ? 'animate-spin' : ''} />
                            </button>
                          )}
                          <button
                            type="button"
                            className={`${selected === item.id ? primary : button} !h-7 !px-2 !text-[11px]`}
                            onClick={() => setSelected(item.id)}
                          >
                            Performa
                          </button>
                          {canEdit && (
                            <button
                              type="button"
                              title="Edit akun"
                              aria-label={`Edit ${item.handle}`}
                              className={`${button} !h-7 !w-7 !p-0`}
                              onClick={() => openAccountEditor(item)}
                            >
                              <Pencil size={12} />
                            </button>
                          )}
                          {canEdit && (
                            <button
                              type="button"
                              title="Hapus akun"
                              aria-label={`Hapus ${item.handle}`}
                              disabled={deleteMutation.isPending}
                              className={`${button} !h-7 !w-7 !p-0 !text-rose-600 hover:!bg-rose-50 dark:!text-rose-400`}
                              onClick={() => handleDeleteAccount(item)}
                            >
                              <Trash2 size={12} />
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
        )}

        {/* VIEW 2: RESPONSIVE CARDS (Always shown on < 1024px, or when viewMode === 'cards') */}
        {visibleAccounts.length > 0 && (
          <ul className={`grid gap-2.5 sm:grid-cols-2 ${viewMode === 'matrix' ? 'lg:hidden' : ''}`}>
            {visibleAccounts.map((item) => {
              const badge = SYNC_BADGES[item.sync_status ?? 'never'] ?? SYNC_BADGES.never;
              return (
                <li
                  className={`space-y-2.5 rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900/40 ${!item.is_active ? 'opacity-65' : ''}`}
                  key={item.id}
                >
                  <div className="flex items-start justify-between gap-2">
                    <AccountIdentity account={item} unit={unitMap.get(item.business_unit_id)} />
                    <span className={`shrink-0 rounded-md border px-2 py-0.5 text-[10px] font-semibold ${badge.className}`}>
                      {badge.label}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5 text-xs">
                    {item.niche_pillar && (
                      <span className="rounded-md bg-indigo-50 px-2 py-0.5 font-medium text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-200">
                        {item.niche_pillar}
                      </span>
                    )}
                    {item.voice_persona && (
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                        VO: {item.voice_persona}
                      </span>
                    )}
                  </div>
                  {canEdit ? (
                    <div className="grid grid-cols-[72px_1fr] gap-2">
                      <input
                        key={`${item.id}-card-${item.daily_post_quota ?? 1}`}
                        type="number"
                        min={0}
                        max={20}
                        aria-label={`Kuota harian ${item.handle}`}
                        defaultValue={item.daily_post_quota ?? 1}
                        className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 font-mono text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                        onBlur={(e) => {
                          const next = Math.min(Math.max(Math.round(Number(e.target.value) || 0), 0), 20);
                          if (next !== (item.daily_post_quota ?? 1)) {
                            patchMutation.mutate({ item, patch: { daily_post_quota: next } });
                          }
                        }}
                      />
                      <select
                        aria-label={`Fase akun ${item.handle}`}
                        className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                        value={item.account_stage ?? 'warmup'}
                        onChange={(e) =>
                          patchMutation.mutate({
                            item,
                            patch: { account_stage: e.target.value as SocialAccount['account_stage'] },
                          })
                        }
                      >
                        <Options values={accountStages} />
                      </select>
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {item.daily_post_quota ?? 1}/hari · {accountStages[item.account_stage] ?? item.account_stage} · PIC: {item.owner_id ? memberMap.get(item.owner_id) ?? '—' : '—'}
                    </p>
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-1.5 border-t border-slate-100 pt-2 dark:border-slate-800">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {canEdit && (
                        <button
                          type="button"
                          disabled={syncMutation.isPending}
                          className={`${button} !h-7 !px-2 !text-xs`}
                          onClick={() => syncMutation.mutate(item.id)}
                          title="Sync profil & follower"
                        >
                          <RefreshCw
                            size={12}
                            className={
                              syncMutation.isPending &&
                              (syncMutation.variables === undefined || syncMutation.variables === item.id)
                                ? 'animate-spin'
                                : ''
                            }
                          /> Sync
                        </button>
                      )}
                      <button className={`${button} !h-7 !px-2.5 !text-xs`} onClick={() => setSelected(item.id)}>
                        Performa
                      </button>
                      {canEdit && (
                        <button className={`${button} !h-7 !px-2.5 !text-xs`} onClick={() => openAccountEditor(item)}>
                          Edit
                        </button>
                      )}
                    </div>
                    <div className="flex items-center gap-1">
                      {safeOutputUrl(item.profile_url) && (
                        <a className={`${button} !h-7 !px-2 !text-xs`} href={safeOutputUrl(item.profile_url)} target="_blank" rel="noopener noreferrer">
                          ↗
                        </a>
                      )}
                      {canEdit && (
                        <button
                          type="button"
                          disabled={deleteMutation.isPending}
                          aria-label={`Hapus ${item.handle}`}
                          className={`${button} !h-7 !w-7 !p-0 !text-rose-600 hover:!bg-rose-50 dark:!text-rose-400`}
                          onClick={() => handleDeleteAccount(item)}
                        >
                          <Trash2 size={12} />
                        </button>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        <CreativePager page={page} next={(query.data?.length ?? 0) > PAGE_SIZE} onPage={(next) => { setPage(next); setSelected(null); }} />
      </section>

      {/* Slide-Over Drawer for Create / Edit Account (NEVER off-screen!) */}
      <SlideOverDrawer
        open={Boolean(editor)}
        onClose={() => setEditor(null)}
        title={row ? `Edit Akun — ${row.handle}` : 'Tambah Akun Kanal Baru'}
        subtitle="Tempel link profil IG, TikTok, YouTube, Threads, atau X untuk auto-deteksi."
        size="lg"
      >
        {editor && (
          <Editor
            key={row?.id ?? 'new'}
            title={row ? 'Edit akun kanal' : 'Akun kanal baru (Auto-Deteksi Link Profil)'}
            onCancel={() => setEditor(null)}
            onSaved={(savedId) => {
              setEditor(null);
              setSyncNotice(row ? 'Perubahan akun tersimpan. Menyinkronkan profil…' : 'Akun baru ditambahkan. Menyinkronkan profil…');
              void client.invalidateQueries({ queryKey: ['creative', userId, 'accounts'] });
              if (savedId) {
                syncMutation.mutate(savedId);
              }
            }}
            onSave={(data) => {
              const input = value(data, 'url');
              const parsed = parseProfileUrl(input);
              const url = safeOutputUrl(parsed?.profileUrl || input);
              if (input && !url) throw new Error('Gunakan URL profil HTTP atau HTTPS yang valid.');
              const quotaRaw = Number(value(data, 'daily_post_quota') || '1');
              const quota = Number.isFinite(quotaRaw) ? Math.min(Math.max(Math.round(quotaRaw), 0), 20) : 1;
              return saveAccount(
                {
                  business_unit_id: value(data, 'unit') || row?.business_unit_id || '',
                  handle: value(data, 'handle') || parsed?.handle || '',
                  platform: (value(data, 'platform') || row?.platform || parsed?.platform || 'instagram') as SocialAccount['platform'],
                  profile_url: url,
                  external_account_id: value(data, 'external_account_id') || parsed?.externalAccountId || '',
                  owner_id: value(data, 'person') || null,
                  is_active: data.has('active'),
                  niche_pillar: value(data, 'niche_pillar'),
                  voice_persona: value(data, 'voice_persona'),
                  daily_post_quota: quota,
                  account_stage: (value(data, 'account_stage') || 'warmup') as SocialAccount['account_stage'],
                  monetization_goal: (value(data, 'monetization_goal') || 'brand_traffic') as SocialAccount['monetization_goal'],
                },
                row,
              );
            }}
          >
            <div className="sm:col-span-2">
              <Label title="Tempel Link Profil (otomatis deteksi Platform, Handle & Channel ID)">
                <input
                  name="url"
                  className={field}
                  type="url"
                  maxLength={1024}
                  value={draftUrl}
                  onChange={(e) => handleProfileUrlChange(e.target.value)}
                  placeholder="https://www.instagram.com/baksoujo__/ atau https://www.tiktok.com/@ggsupply.id"
                />
              </Label>
              {detectedHint && (
                <p className="mt-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">✓ {detectedHint}</p>
              )}
            </div>
            <Label title="Unit bisnis">
              <select
                name="unit"
                className={field}
                value={draftUnit}
                onChange={(e) => setDraftUnit(e.target.value)}
                required
              >
                <option value="">Pilih unit</option>
                {units.data?.filter((item) => item.is_active || item.id === row?.business_unit_id).map((item) => (
                  <option key={item.id} value={item.id}>{item.name}</option>
                ))}
              </select>
            </Label>
            <Label title="Platform">
              <select
                name="platform"
                className={field}
                value={draftPlatform}
                onChange={(e) => setDraftPlatform(e.target.value as SocialAccount['platform'])}
              >
                <Options values={channelPlatforms} />
              </select>
            </Label>
            <Label title="Handle / nama akun">
              <input
                name="handle"
                className={field}
                maxLength={100}
                required
                value={draftHandle}
                onChange={(e) => setDraftHandle(e.target.value)}
              />
            </Label>
            <Label title="ID Kanal Auto-Sync (Opsional)">
              <input
                name="external_account_id"
                className={field}
                maxLength={120}
                value={draftExternalId}
                onChange={(e) => setDraftExternalId(e.target.value)}
                placeholder="YouTube Channel ID (UC...) atau IG Business ID"
              />
            </Label>
            <Label title="Niche / Pilar Konten"><input name="niche_pillar" className={field} maxLength={80} defaultValue={row?.niche_pillar ?? ''} placeholder="Bakso Ujo Stealth / Review Makanan / BTS Pola" /></Label>
            <Label title="Persona Suara VO (Eleven v4)"><input name="voice_persona" className={field} maxLength={60} defaultValue={row?.voice_persona ?? ''} placeholder="Daniel / Chris / Alice / Bella" /></Label>
            <Label title="Kuota Posting / Hari"><input name="daily_post_quota" className={field} type="number" min={0} max={20} defaultValue={row?.daily_post_quota ?? 1} /></Label>
            <Label title="Fase Akun"><select name="account_stage" className={field} defaultValue={row?.account_stage ?? 'warmup'}><Options values={accountStages} /></select></Label>
            <Label title="Target Monetisasi"><select name="monetization_goal" className={field} defaultValue={row?.monetization_goal ?? 'brand_traffic'}><Options values={monetizationGoals} /></select></Label>
            <Label title="PIC akun"><People members={members} current={row?.owner_id} /></Label>
            <label className="flex items-center gap-2 text-sm"><input name="active" type="checkbox" defaultChecked={row?.is_active ?? true} /> Akun aktif</label>
          </Editor>
        )}
      </SlideOverDrawer>

      {/* Slide-Over Drawer for Account Performance & Synced Feed */}
      <SlideOverDrawer
        open={Boolean(current)}
        onClose={() => setSelected(null)}
        title={current ? `Performa & Feed — ${current.handle}` : 'Performa Akun'}
        subtitle={current ? `${channelPlatforms[current.platform]} · Riwayat snapshot, feed auto-sync, dan bukti tayang.` : undefined}
        size="xl"
      >
        {current && (
          <AccountHistory
            key={current.id}
            account={current}
            unit={unitMap.get(current.business_unit_id)}
            userId={userId}
            today={today}
            canEdit={canEdit}
            onActivation={(id, cid) => {
              setSelected(null);
              onActivation(id, cid);
            }}
            onSyncOne={() => syncMutation.mutate(current.id)}
            syncing={syncMutation.isPending}
          />
        )}
      </SlideOverDrawer>
    </div>
  );
}
