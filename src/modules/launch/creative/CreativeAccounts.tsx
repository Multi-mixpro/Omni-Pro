import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { LayoutGrid, Table2 } from 'lucide-react';
import { useWorkspaceUnits, type WorkspaceUnit } from '../data/businessWorkspace';
import { button, Editor, errorText, field, Label, Options, People, primary } from './CreativeForms';
import { channelActivations, channelPlatforms, channelStatus, metrics } from './channelRepository';
import {
  accounts,
  accountSnapshots,
  accountStages,
  monetizationGoals,
  patchAccountFields,
  publications,
  publicationSnapshots,
  saveAccount,
  savePublicationSnapshot,
  saveSnapshot,
  type Publication,
  type Snapshot,
  type SocialAccount,
} from './commandRepository';
import { PAGE_SIZE, safeOutputUrl, type TeamMember } from './repository';
import { AccountIdentity } from './AccountIdentity';
import { CreativeAiAssistant } from './CreativeAiAssistant';

const panel = 'rounded-2xl border border-slate-200/80 bg-white/95 p-4 shadow-[0_4px_24px_-4px_rgba(15,23,42,0.04)] dark:border-slate-800/80 dark:bg-[#111622]/95';
const value = (data: FormData, key: string) => String(data.get(key) ?? '').trim();
const format = new Intl.NumberFormat('id-ID');
const time = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Jakarta' });
const metric = (number: number | null) => (number === null ? '—' : format.format(number));
const rupiah = new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 });

export function PublicationList({ items, onSelect }: { items: Publication[]; onSelect?: (item: Publication) => void }) {
  return (
    <ul className="space-y-2">
      {items.map((row) => (
        <li key={row.id} className="text-sm">
          <a
            className="font-semibold text-teal-800 underline dark:text-teal-300"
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
            <button className={button + ' ml-2'} onClick={() => onSelect(row)}>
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
    <section className="space-y-3 rounded-xl border border-slate-200 p-3 dark:border-white/10 dark:bg-white/[0.02]" aria-label="Performa konten terpilih">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="font-bold">Performa konten · {time.format(new Date(post.published_at))} WIB</h4>
        {canEdit && <button className={button} onClick={() => setAdding(true)}>Catat hasil konten</button>}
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
      {query.isPending && <p role="status" className="text-sm text-slate-600 dark:text-slate-400">Memuat hasil konten…</p>}
      {query.isError && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{errorText(query.error)}</p>}
      {query.isSuccess && !query.data.length && <p className="text-sm text-slate-600 dark:text-slate-400">Belum ada hasil konten.</p>}
      <ul className="divide-y divide-slate-200 dark:divide-white/10">
        {query.data?.slice(0, PAGE_SIZE).map((row) => (
          <li className="py-2 text-sm" key={row.period_start + row.period_end}>
            <strong>{row.period_start} – {row.period_end}</strong>
            <p className="text-slate-700 dark:text-slate-300">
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
      <span className="text-sm text-slate-600 dark:text-slate-400">Halaman {page + 1}</span>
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
}: {
  account: SocialAccount;
  unit?: WorkspaceUnit;
  userId: string;
  today: string;
  canEdit: boolean;
  onActivation: (id: string, campaignId: string) => void;
}) {
  const client = useQueryClient();
  const [mode, setMode] = useState<'metrics' | 'publications' | 'ads'>('metrics');
  const [selectedPost, setSelectedPost] = useState<Publication | null>(null);
  const [adding, setAdding] = useState(false);
  const [page, setPage] = useState(0);
  const key = ['creative', userId];
  const history = useQuery({
    queryKey: [...key, 'snapshots', account.id, page],
    queryFn: ({ signal }) => accountSnapshots(account.id, page, signal),
    enabled: mode === 'metrics',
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
  const current = mode === 'metrics' ? history : mode === 'publications' ? posts : ads;
  return (
    <section className={panel + ' space-y-3'} aria-label={'Riwayat ' + account.handle}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <AccountIdentity account={account} unit={unit} />
        {canEdit && mode === 'metrics' && <button className={primary} onClick={() => setAdding(true)}>Catat metrik</button>}
      </div>
      <div className="flex flex-wrap gap-2">
        <button className={mode === 'metrics' ? primary : button} aria-pressed={mode === 'metrics'} onClick={() => { setMode('metrics'); setPage(0); }}>Performa</button>
        <button className={mode === 'publications' ? primary : button} aria-pressed={mode === 'publications'} onClick={() => { setMode('publications'); setPage(0); setAdding(false); }}>Konten tayang</button>
        <button className={mode === 'ads' ? primary : button} aria-pressed={mode === 'ads'} onClick={() => { setMode('ads'); setPage(0); setAdding(false); }}>Iklan &amp; aktivasi</button>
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
      {current.isPending && <p role="status" className="text-sm text-slate-600 dark:text-slate-400">Memuat riwayat…</p>}
      {current.isError && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{errorText(current.error)}</p>}
      {current.isSuccess && !current.data.length && <p className="text-sm text-slate-600 dark:text-slate-400">Belum ada catatan.</p>}
      {mode === 'metrics' && !!history.data?.length && (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-slate-700 dark:border-white/10 dark:text-slate-300">
                {['Periode / sumber', 'Pengikut', 'Views', 'Jangkauan', 'Klik tautan'].map((label) => (
                  <th className="p-2" key={label}>{label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {history.data.slice(0, PAGE_SIZE).map((row, index) => {
                const earlier = history.data.slice(index + 1).find((item) => item.source === row.source && item.period_end < row.period_start && item.followers !== null);
                const delta = row.followers !== null && earlier?.followers != null ? row.followers - earlier.followers : null;
                return (
                  <tr key={row.period_start + row.period_end + row.source} className="border-b border-slate-100 dark:border-white/[0.06]">
                    <th scope="row" className="p-2 font-medium text-slate-900 dark:text-slate-100">
                      {row.period_start} – {row.period_end}
                      <br />
                      <span className="text-xs text-slate-600 dark:text-slate-400">{row.source === 'platform' ? 'Laporan platform' : 'CSV'}</span>
                    </th>
                    <td className="p-2 text-slate-800 dark:text-slate-200">
                      {metric(row.followers)}
                      {delta !== null && (
                        <span className="block text-xs text-teal-800 dark:text-teal-300">
                          {delta > 0 ? '+' : ''}{format.format(delta)} vs periode sebelumnya
                        </span>
                      )}
                    </td>
                    <td className="p-2 text-slate-800 dark:text-slate-200">{metric(row.views)}</td>
                    <td className="p-2 text-slate-800 dark:text-slate-200">{metric(row.reach)}</td>
                    <td className="p-2 text-slate-800 dark:text-slate-200">{metric(row.link_clicks)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {mode === 'publications' && (
        <>
          <PublicationList items={posts.data?.slice(0, PAGE_SIZE) ?? []} onSelect={setSelectedPost} />
          {selectedPost && <PostHistory key={selectedPost.id} post={selectedPost} userId={userId} today={today} canEdit={canEdit} />}
        </>
      )}
      {mode === 'ads' && (
        <ul className="divide-y divide-slate-200 dark:divide-white/10">
          {ads.data?.slice(0, PAGE_SIZE).map((row) => (
            <li key={row.id} className="py-2 text-sm">
              <strong>{row.name}</strong>
              <p className="text-slate-600 dark:text-slate-400">{row.campaign?.name} · {channelStatus[row.status]} · Evaluasi {row.review_on}</p>
              <p className="text-slate-700 dark:text-slate-300">
                {metrics[row.metric]} {format.format(row.actual_result)} / {format.format(row.target_result)}
                {row.distribution === 'paid' ? ' · Belanja ' + rupiah.format(row.spent_idr) + ' / ' + rupiah.format(row.budget_idr) : ' · Organik'}
              </p>
              <button type="button" className={`${button} mt-2`} onClick={() => onActivation(row.id, row.campaign_id)}>Buka evaluasi</button>
            </li>
          ))}
        </ul>
      )}
      <CreativePager page={page} next={(current.data?.length ?? 0) > PAGE_SIZE} onPage={(next) => { setPage(next); setSelectedPost(null); }} />
    </section>
  );
}

export function CreativeAccounts({
  userId,
  unit,
  today,
  canEdit,
  members,
  onActivation,
}: {
  userId: string;
  unit: string;
  today: string;
  canEdit: boolean;
  members: TeamMember[];
  onActivation: (id: string, campaignId: string) => void;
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
  const [showAi, setShowAi] = useState(false);
  const [patchError, setPatchError] = useState('');
  const historyAnchor = useRef<HTMLDivElement>(null);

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
  const current = query.data?.find((item) => item.id === selected);
  const currentId = current?.id;
  useEffect(() => {
    if (currentId) historyAnchor.current?.focus();
  }, [currentId]);

  const memberMap = useMemo(() => new Map(members.map((m) => [m.id, m.full_name])), [members]);
  const unitMap = useMemo(() => new Map((units.data ?? []).map((u) => [u.id, u])), [units.data]);

  return (
    <div className="space-y-3">
      <section className={panel + ' space-y-3'} aria-label="Akun dan performa">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">Jaringan Multi-Akun &amp; Performa</h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Worksheet cepat untuk mengatur niche, persona suara VO, kuota harian, fase akun, dan analisa Gemini.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <div className="inline-flex rounded-xl border border-slate-200 p-0.5 dark:border-white/10">
              <button
                type="button"
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold ${
                  viewMode === 'matrix' ? 'bg-indigo-600 text-white' : 'text-slate-600 dark:text-slate-300'
                }`}
                onClick={() => setViewMode('matrix')}
              >
                <Table2 className="h-3.5 w-3.5" /> Worksheet
              </button>
              <button
                type="button"
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold ${
                  viewMode === 'cards' ? 'bg-indigo-600 text-white' : 'text-slate-600 dark:text-slate-300'
                }`}
                onClick={() => setViewMode('cards')}
              >
                <LayoutGrid className="h-3.5 w-3.5" /> Kartu
              </button>
            </div>
            <button type="button" className={showAi ? primary : button} onClick={() => setShowAi((prev) => !prev)}>
              {showAi ? 'Tutup AI & Telegram' : 'AI Gemini & Telegram'}
            </button>
            {canEdit && unit !== 'unassigned' && (
              <button className={primary} onClick={() => setEditor('new')}>Tambah akun</button>
            )}
          </div>
        </div>

        {/* KPI Rollup Bar */}
        {visibleAccounts.length > 0 && (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2 dark:border-white/10 dark:bg-white/[0.03]">
              <p className="text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">Akun Aktif</p>
              <p className="text-lg font-bold text-slate-900 dark:text-slate-100">{kpi.activeCount} <span className="text-xs font-normal text-slate-500">/ {visibleAccounts.length}</span></p>
            </div>
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2 dark:border-white/10 dark:bg-white/[0.03]">
              <p className="text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">Kapasitas / Hari</p>
              <p className="text-lg font-bold text-indigo-700 dark:text-indigo-300">{kpi.totalDailyQuota} <span className="text-xs font-normal text-slate-500">konten</span></p>
            </div>
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2 dark:border-white/10 dark:bg-white/[0.03]">
              <p className="text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">Warm-up / Growth</p>
              <p className="text-lg font-bold text-teal-700 dark:text-teal-300">{kpi.warmup} / {kpi.growth}</p>
            </div>
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2 dark:border-white/10 dark:bg-white/[0.03]">
              <p className="text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">Monetized</p>
              <p className="text-lg font-bold text-amber-700 dark:text-amber-300">{kpi.monetized}</p>
            </div>
          </div>
        )}

        {showAi && <CreativeAiAssistant unit={unit} canEdit={canEdit} initialTab="performance" onClose={() => setShowAi(false)} />}

        <div className="grid gap-2 rounded-xl bg-slate-50/80 p-3 dark:bg-white/[0.04] sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <Label title="Cari akun">
            <input
              className={field}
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
              className={field}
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
          <label className="flex min-h-9 items-center gap-2 text-sm text-slate-700 dark:text-slate-200">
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

        {patchError && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{patchError}</p>}

        {editor && (
          <Editor
            key={row?.id ?? 'new'}
            title={row ? 'Edit akun kanal' : 'Akun kanal baru'}
            onCancel={() => setEditor(null)}
            onSaved={() => {
              setEditor(null);
              void client.invalidateQueries({ queryKey: ['creative', userId, 'accounts'] });
            }}
            onSave={(data) => {
              const input = value(data, 'url');
              const url = safeOutputUrl(input);
              if (input && !url) throw new Error('Gunakan URL profil HTTP atau HTTPS yang valid.');
              const quotaRaw = Number(value(data, 'daily_post_quota') || '1');
              const quota = Number.isFinite(quotaRaw) ? Math.min(Math.max(Math.round(quotaRaw), 0), 20) : 1;
              return saveAccount(
                {
                  business_unit_id: row?.business_unit_id ?? value(data, 'unit'),
                  handle: value(data, 'handle'),
                  platform: (row?.platform ?? value(data, 'platform')) as SocialAccount['platform'],
                  profile_url: url,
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
            {!row && (
              <Label title="Unit bisnis">
                <select name="unit" className={field} defaultValue={unit !== 'all' ? unit : ''} required>
                  <option value="">Pilih unit</option>
                  {units.data?.filter((item) => item.is_active).map((item) => (
                    <option key={item.id} value={item.id}>{item.name}</option>
                  ))}
                </select>
              </Label>
            )}
            {!row && <Label title="Platform"><select name="platform" className={field}><Options values={channelPlatforms} /></select></Label>}
            <Label title="Handle / nama akun"><input name="handle" className={field} maxLength={100} required defaultValue={row?.handle} /></Label>
            <Label title="Tautan profil"><input name="url" className={field} type="url" maxLength={1024} defaultValue={row?.profile_url} /></Label>
            <Label title="Niche / Pilar Konten"><input name="niche_pillar" className={field} maxLength={80} defaultValue={row?.niche_pillar ?? ''} placeholder="Contoh: Bakso Ujo Stealth / Alur Film / Edukasi 3D" /></Label>
            <Label title="Persona Suara VO (Eleven v4)"><input name="voice_persona" className={field} maxLength={60} defaultValue={row?.voice_persona ?? ''} placeholder="Contoh: Daniel / Chris / Alice / Bella" /></Label>
            <Label title="Kuota Posting / Hari"><input name="daily_post_quota" className={field} type="number" min={0} max={20} defaultValue={row?.daily_post_quota ?? 1} /></Label>
            <Label title="Fase Akun"><select name="account_stage" className={field} defaultValue={row?.account_stage ?? 'warmup'}><Options values={accountStages} /></select></Label>
            <Label title="Target Monetisasi"><select name="monetization_goal" className={field} defaultValue={row?.monetization_goal ?? 'brand_traffic'}><Options values={monetizationGoals} /></select></Label>
            <Label title="PIC akun"><People members={members} current={row?.owner_id} /></Label>
            <label className="flex items-center gap-2 text-sm"><input name="active" type="checkbox" defaultChecked={row?.is_active ?? true} /> Akun aktif</label>
          </Editor>
        )}

        {query.isPending && <p role="status" className="text-sm text-slate-600 dark:text-slate-400">Memuat akun…</p>}
        {query.isError && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{errorText(query.error)}</p>}
        {query.isSuccess && !visibleAccounts.length && (
          <p className="text-sm text-slate-600 dark:text-slate-400">
            {debouncedSearch || platform || activeOnly ? 'Tidak ada akun yang cocok dengan filter.' : 'Belum ada akun pada unit ini.'}
          </p>
        )}

        {/* VIEW 1: COMPACT WORKSHEET MATRIX */}
        {viewMode === 'matrix' && visibleAccounts.length > 0 && (
          <div className="overflow-x-auto rounded-xl border border-slate-200/80 dark:border-white/10">
            <table className="w-full min-w-[900px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/90 text-slate-700 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300">
                  <th className="p-2.5">Akun &amp; Platform</th>
                  <th className="p-2.5">Niche &amp; VO</th>
                  <th className="p-2.5">Kuota/Hari</th>
                  <th className="p-2.5">Fase Akun</th>
                  <th className="p-2.5">Target Monetisasi</th>
                  <th className="p-2.5">PIC</th>
                  <th className="p-2.5">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                {visibleAccounts.map((item) => (
                  <tr key={item.id} className={!item.is_active ? 'opacity-60' : ''}>
                    <td className="p-2.5">
                      <AccountIdentity account={item} unit={unitMap.get(item.business_unit_id)} />
                    </td>
                    <td className="p-2.5">
                      <p className="font-medium text-slate-800 dark:text-slate-100">{item.niche_pillar || '—'}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">VO: {item.voice_persona || 'Belum diset'}</p>
                    </td>
                    <td className="p-2.5">
                      {canEdit ? (
                        <input
                          type="number"
                          min={0}
                          max={20}
                          aria-label={`Kuota harian ${item.handle}`}
                          defaultValue={item.daily_post_quota ?? 1}
                          className="w-16 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs dark:border-white/15 dark:bg-white/5 dark:text-slate-100"
                          onBlur={(e) => {
                            const next = Math.min(Math.max(Math.round(Number(e.target.value) || 0), 0), 20);
                            if (next !== (item.daily_post_quota ?? 1)) {
                              patchMutation.mutate({ item, patch: { daily_post_quota: next } });
                            }
                          }}
                        />
                      ) : (
                        <span>{item.daily_post_quota ?? 1}/hari</span>
                      )}
                    </td>
                    <td className="p-2.5">
                      {canEdit ? (
                        <select
                          aria-label={`Fase akun ${item.handle}`}
                          className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs dark:border-white/15 dark:bg-[#0f1624] dark:text-slate-100"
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
                    <td className="p-2.5">
                      {canEdit ? (
                        <select
                          aria-label={`Monetisasi ${item.handle}`}
                          className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs dark:border-white/15 dark:bg-[#0f1624] dark:text-slate-100"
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
                    <td className="p-2.5 text-slate-600 dark:text-slate-300">
                      {item.owner_id ? memberMap.get(item.owner_id) ?? '—' : '—'}
                    </td>
                    <td className="p-2.5">
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          className={`${selected === item.id ? primary : button} !px-2.5 !py-1 text-xs`}
                          onClick={() => setSelected(selected === item.id ? null : item.id)}
                        >
                          {selected === item.id ? 'Tutup' : 'Performa'}
                        </button>
                        {canEdit && (
                          <button type="button" className={`${button} !px-2.5 !py-1 text-xs`} onClick={() => setEditor(item)}>
                            Edit
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* VIEW 2: CARDS */}
        {viewMode === 'cards' && visibleAccounts.length > 0 && (
          <ul className="grid gap-2 sm:grid-cols-2">
            {visibleAccounts.map((item) => (
              <li className="space-y-2 rounded-xl border border-slate-200/80 p-3 dark:border-white/[0.08] dark:bg-white/[0.02]" key={item.id}>
                <AccountIdentity account={item} unit={unitMap.get(item.business_unit_id)} />
                <div className="flex flex-wrap gap-1.5 text-xs">
                  {item.niche_pillar && <span className="rounded-full bg-indigo-50 px-2 py-0.5 font-medium text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-200">{item.niche_pillar}</span>}
                  {item.voice_persona && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-700 dark:bg-white/10 dark:text-slate-200">VO: {item.voice_persona}</span>}
                  <span className="rounded-full bg-teal-50 px-2 py-0.5 text-teal-800 dark:bg-teal-500/20 dark:text-teal-200">{item.daily_post_quota ?? 1}/hari · {accountStages[item.account_stage] ?? item.account_stage}</span>
                  <span className="rounded-full bg-amber-50 px-2 py-0.5 text-amber-800 dark:bg-amber-500/20 dark:text-amber-200">{monetizationGoals[item.monetization_goal] ?? item.monetization_goal}</span>
                </div>
                <p className="text-sm text-slate-600 dark:text-slate-400">PIC: {item.owner_id ? memberMap.get(item.owner_id) ?? 'Belum ditetapkan' : 'Belum ditetapkan'}</p>
                <div className="flex flex-wrap gap-2">
                  <button className={selected === item.id ? primary : button} aria-expanded={selected === item.id} onClick={() => setSelected(selected === item.id ? null : item.id)}>
                    {selected === item.id ? 'Tutup riwayat' : 'Lihat performa'}
                  </button>
                  {canEdit && <button className={button} onClick={() => setEditor(item)}>Edit</button>}
                  {safeOutputUrl(item.profile_url) && <a className={button} href={safeOutputUrl(item.profile_url)} target="_blank" rel="noopener noreferrer">Profil</a>}
                </div>
              </li>
            ))}
          </ul>
        )}

        <CreativePager page={page} next={(query.data?.length ?? 0) > PAGE_SIZE} onPage={(next) => { setPage(next); setSelected(null); }} />
      </section>

      {current && (
        <div ref={historyAnchor} tabIndex={-1} aria-label={`Performa ${current.handle}`}>
          <AccountHistory
            key={current.id}
            account={current}
            unit={unitMap.get(current.business_unit_id)}
            userId={userId}
            today={today}
            canEdit={canEdit}
            onActivation={onActivation}
          />
        </div>
      )}
    </div>
  );
}
