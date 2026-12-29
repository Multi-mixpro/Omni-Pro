begin;

-- =============================================================================
-- MIX-PRO Creative Hub: Multi-Account Network Metadata, AI Reports & Render Jobs
-- =============================================================================

-- 1. Extend creative_accounts for Multi-Channel / Network Management
alter table public.creative_accounts
  add column if not exists niche_pillar text not null default '' check (length(niche_pillar) <= 80),
  add column if not exists voice_persona text not null default '' check (length(voice_persona) <= 60),
  add column if not exists daily_post_quota integer not null default 1 check (daily_post_quota between 0 and 20),
  add column if not exists account_stage text not null default 'warmup'
    check (account_stage in ('warmup', 'growth', 'monetized', 'paused')),
  add column if not exists monetization_goal text not null default 'brand_traffic'
    check (monetization_goal in ('brand_traffic', 'adsense', 'affiliate', 'endorse', 'other'));

-- 2. AI Analysis & Scorecard History (Web, Telegram, and Scheduled Cron)
create table if not exists public.creative_ai_reports (
  id uuid primary key default gen_random_uuid(),
  business_unit_id uuid references public.business_units(id) on delete set null,
  report_kind text not null check (report_kind in ('idea_score', 'video_script', 'performance_analysis', 'digest')),
  source_channel text not null default 'web' check (source_channel in ('web', 'telegram', 'cron')),
  summary text not null check (length(trim(summary)) between 1 and 500),
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists creative_ai_reports_recent_idx
  on public.creative_ai_reports(created_at desc, report_kind);

alter table public.creative_ai_reports enable row level security;
revoke all on public.creative_ai_reports from anon, authenticated;
grant select on public.creative_ai_reports to authenticated;

drop policy if exists creative_ai_reports_read on public.creative_ai_reports;
create policy creative_ai_reports_read on public.creative_ai_reports
  for select to authenticated
  using (
    (select public.is_active_user())
    and ((select public.has_permission('launch.view')) or (select public.has_permission('launch.admin')))
  );

-- 3. Video Render Job Queue (Bridge MIX-PRO <-> Local Remotion + ElevenLabs v4 Worker)
create table if not exists public.creative_render_jobs (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.creative_tasks(id) on delete cascade,
  business_unit_id uuid references public.business_units(id) on delete set null,
  source_url text not null default '' check (length(source_url) <= 1024),
  mode text not null default 'bakso_ujo_stealth'
    check (mode in ('bakso_ujo_stealth', 'alur_film', 'edukasi_3d', 'motivasi_story')),
  voice_id text not null default 'Daniel' check (length(voice_id) <= 80),
  twist_angle text not null default '' check (length(twist_angle) <= 160),
  script_payload jsonb not null default '{}'::jsonb,
  status text not null default 'queued'
    check (status in ('queued', 'rendering', 'uploading', 'completed', 'failed', 'cancelled')),
  output_video_url text not null default '' check (length(output_video_url) <= 1024),
  error_message text not null default '' check (length(error_message) <= 1000),
  requested_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default clock_timestamp()
);
create index if not exists creative_render_jobs_queue_idx
  on public.creative_render_jobs(status, created_at asc);
create index if not exists creative_render_jobs_task_idx
  on public.creative_render_jobs(task_id, created_at desc);

drop trigger if exists creative_render_jobs_touch on public.creative_render_jobs;
create trigger creative_render_jobs_touch before update on public.creative_render_jobs
for each row execute function public.touch_creative_row();

alter table public.creative_render_jobs enable row level security;
revoke all on public.creative_render_jobs from anon, authenticated;
grant select, insert, update on public.creative_render_jobs to authenticated;

drop policy if exists creative_render_jobs_read on public.creative_render_jobs;
create policy creative_render_jobs_read on public.creative_render_jobs
  for select to authenticated
  using (
    (select public.is_active_user())
    and ((select public.has_permission('launch.view')) or (select public.has_permission('launch.admin')))
  );

drop policy if exists creative_render_jobs_insert on public.creative_render_jobs;
create policy creative_render_jobs_insert on public.creative_render_jobs
  for insert to authenticated
  with check (
    (select public.is_active_user())
    and ((select public.has_permission('launch.edit')) or (select public.has_permission('launch.admin')))
  );

drop policy if exists creative_render_jobs_update on public.creative_render_jobs;
create policy creative_render_jobs_update on public.creative_render_jobs
  for update to authenticated
  using (
    (select public.is_active_user())
    and ((select public.has_permission('launch.edit')) or (select public.has_permission('launch.admin')))
  )
  with check (
    (select public.is_active_user())
    and ((select public.has_permission('launch.edit')) or (select public.has_permission('launch.admin')))
  );

notify pgrst, 'reload schema';

commit;
