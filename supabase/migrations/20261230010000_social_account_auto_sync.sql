-- ============================================================================
-- MIX-PRO Creative Hub: Auto-Sync Akun Sosial Media (YouTube, Instagram, TikTok)
-- Aman Free-Tier (Rp 0): Cloud API resmi (YouTube Data API v3 / RSS & Meta Graph)
-- + Local PC Worker untuk TikTok public profile (anti-ban, tanpa login cookie).
-- ============================================================================

begin;

-- 1. Kolom metadata auto-sync pada creative_accounts
alter table public.creative_accounts
  add column if not exists external_account_id text not null default '',
  add column if not exists last_synced_at timestamptz,
  add column if not exists sync_status text not null default 'never',
  add column if not exists sync_source text not null default 'manual',
  add column if not exists sync_error text not null default '',
  add column if not exists sync_meta jsonb not null default '{}'::jsonb;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'creative_accounts_sync_status_check'
  ) then
    alter table public.creative_accounts
      add constraint creative_accounts_sync_status_check
      check (sync_status in ('never', 'ok', 'error', 'manual'));
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'creative_accounts_sync_source_check'
  ) then
    alter table public.creative_accounts
      add constraint creative_accounts_sync_source_check
      check (sync_source in ('manual', 'youtube_api', 'youtube_rss', 'meta_graph', 'local_worker'));
  end if;
end $$;

-- 2. Izinkan source = 'api' pada creative_account_snapshots
do $$
declare
  v_constraint text;
begin
  select c.conname into v_constraint
  from pg_constraint c
  join pg_class t on t.oid = c.conrelid
  join pg_namespace n on n.oid = t.relnamespace
  where n.nspname = 'public'
    and t.relname = 'creative_account_snapshots'
    and c.contype = 'c'
    and pg_get_constraintdef(c.oid) ilike '%source%';

  if v_constraint is not null then
    execute format('alter table public.creative_account_snapshots drop constraint %I', v_constraint);
  end if;

  alter table public.creative_account_snapshots
    add constraint creative_account_snapshots_source_check
    check (source in ('platform', 'csv', 'api'));
end $$;

-- 3. Tabel feed video/postingan hasil auto-sync (terpisah dari creative_publications yg wajib task_id)
create table if not exists public.creative_synced_posts (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.creative_accounts(id) on delete cascade,
  external_post_id text not null,
  platform text not null,
  published_url text not null,
  title text not null default '',
  thumbnail_url text not null default '',
  published_at timestamptz,
  views bigint,
  likes bigint,
  comments bigint,
  shares bigint,
  sync_source text not null default 'youtube_api',
  synced_at timestamptz not null default now(),
  unique (account_id, external_post_id)
);

create index if not exists idx_creative_synced_posts_account_published
  on public.creative_synced_posts (account_id, published_at desc nulls last);

alter table public.creative_synced_posts enable row level security;

drop policy if exists creative_synced_posts_select on public.creative_synced_posts;
create policy creative_synced_posts_select on public.creative_synced_posts
  for select to authenticated
  using (
    public.is_active_user() and (
      public.has_permission('creative.view')
      or public.has_permission('creative.edit')
      or public.has_permission('launch.view')
      or public.has_permission('launch.edit')
      or public.has_permission('launch.admin')
    )
  );

drop policy if exists creative_synced_posts_write on public.creative_synced_posts;
create policy creative_synced_posts_write on public.creative_synced_posts
  for all to authenticated
  using (
    public.is_active_user() and (
      public.has_permission('creative.edit')
      or public.has_permission('launch.edit')
      or public.has_permission('launch.admin')
    )
  )
  with check (
    public.is_active_user() and (
      public.has_permission('creative.edit')
      or public.has_permission('launch.edit')
      or public.has_permission('launch.admin')
    )
  );

notify pgrst, 'reload schema';

commit;
