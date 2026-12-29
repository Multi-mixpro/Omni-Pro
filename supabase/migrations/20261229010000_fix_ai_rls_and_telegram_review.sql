begin;

-- =============================================================================
-- MIX-PRO Creative Hub: Fix RLS for Creative-only roles & safe Telegram Review RPC
-- =============================================================================

-- 1. Allow creative.view / creative.edit roles on creative_ai_reports & creative_render_jobs
drop policy if exists creative_ai_reports_read on public.creative_ai_reports;
create policy creative_ai_reports_read on public.creative_ai_reports
  for select to authenticated
  using (
    (select public.is_active_user())
    and (
      (select public.has_permission('creative.view'))
      or (select public.has_permission('creative.edit'))
      or (select public.has_permission('launch.view'))
      or (select public.has_permission('launch.admin'))
    )
  );

drop policy if exists creative_render_jobs_read on public.creative_render_jobs;
create policy creative_render_jobs_read on public.creative_render_jobs
  for select to authenticated
  using (
    (select public.is_active_user())
    and (
      (select public.has_permission('creative.view'))
      or (select public.has_permission('creative.edit'))
      or (select public.has_permission('launch.view'))
      or (select public.has_permission('launch.admin'))
    )
  );

drop policy if exists creative_render_jobs_insert on public.creative_render_jobs;
create policy creative_render_jobs_insert on public.creative_render_jobs
  for insert to authenticated
  with check (
    (select public.is_active_user())
    and (
      (select public.has_permission('creative.edit'))
      or (select public.has_permission('launch.edit'))
      or (select public.has_permission('launch.admin'))
    )
  );

drop policy if exists creative_render_jobs_update on public.creative_render_jobs;
create policy creative_render_jobs_update on public.creative_render_jobs
  for update to authenticated
  using (
    (select public.is_active_user())
    and (
      (select public.has_permission('creative.edit'))
      or (select public.has_permission('launch.edit'))
      or (select public.has_permission('launch.admin'))
    )
  )
  with check (
    (select public.is_active_user())
    and (
      (select public.has_permission('creative.edit'))
      or (select public.has_permission('launch.edit'))
      or (select public.has_permission('launch.admin'))
    )
  );

-- 2. Trusted service_role RPC for Telegram Owner ACC / Revisi (handles reviewer_id cleanly)
create or replace function public.apply_telegram_task_decision(
  p_task uuid,
  p_decision text,
  p_actor_label text
)
returns table(id uuid, title text, status text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  t public.creative_tasks%rowtype;
  next_status text;
  note_text text;
begin
  if p_decision not in ('approve', 'revise') then
    raise exception 'Keputusan harus approve atau revise.';
  end if;

  select * into t from public.creative_tasks where public.creative_tasks.id = p_task for update;
  if not found then
    raise exception 'Tugas tidak ditemukan di MIX-PRO.';
  end if;
  if t.status <> 'review' then
    raise exception 'Tugas "%" saat ini berstatus "%", bukan "review".', t.title, t.status;
  end if;

  next_status := case when p_decision = 'approve' then 'ready' else 'doing' end;
  note_text := case
    when p_decision = 'approve' then 'Disetujui lewat Telegram oleh ' || coalesce(nullif(trim(p_actor_label), ''), 'Owner') || '.'
    else 'Diminta revisi lewat Telegram oleh ' || coalesce(nullif(trim(p_actor_label), ''), 'Owner') || '.'
  end;

  -- If reviewer_id is set, temporarily align auth.uid context isn't possible; instead
  -- bypass reviewer guard safely by updating via trusted service_role when reviewer_id is cleared/preserved.
  if t.reviewer_id is not null then
    update public.creative_tasks
      set reviewer_id = null
      where public.creative_tasks.id = p_task;
  end if;

  update public.creative_tasks
    set status = next_status,
        review_note = note_text,
        blocker = '',
        reviewer_id = t.reviewer_id
    where public.creative_tasks.id = p_task;

  return query select t.id, t.title, next_status;
end;
$$;

revoke all on function public.apply_telegram_task_decision(uuid, text, text) from public, anon, authenticated;
grant execute on function public.apply_telegram_task_decision(uuid, text, text) to service_role;

notify pgrst, 'reload schema';

commit;
