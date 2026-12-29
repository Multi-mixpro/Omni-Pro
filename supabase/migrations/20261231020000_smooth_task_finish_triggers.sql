-- ============================================================================
-- MIX-PRO Smooth Task Completion Triggers:
--   1. Allow Owner/Admin (launch.admin) or assigned reviewer/approver to finish
--      a task directly to 'done' (auto-stamping reviewed_at / approved_at).
--   2. Remove the hard lock requiring a separate creative_publications row for
--      every single additional_platform (e.g. WhatsApp/Marketplace/Other).
-- ============================================================================

begin;

create or replace function public.guard_creative_task_completion_requirements()
returns trigger language plpgsql security invoker set search_path = '' as $$
declare
  v_is_routine boolean := coalesce(new.creative_brief->>'_routine_mode', '') in ('event_triggered', 'scheduled_recurring');
begin
  if tg_op = 'INSERT' then
    new.requires_completion_evidence := new.source_activation_id is null;
  else
    new.requires_completion_evidence := old.requires_completion_evidence;
  end if;

  if new.requires_completion_evidence
    and not v_is_routine
    and new.workstream <> 'operations'
    and new.status in ('doing', 'review', 'ready', 'done') then
    if new.assignee_id is null or new.due_on is null
      or btrim(new.deliverable) = '' or btrim(new.acceptance_criteria) = '' then
      raise exception 'Isi PIC utama, deadline, hasil yang harus diserahkan, dan kriteria penerimaan sebelum melanjutkan.';
    end if;
    if new.status in ('review', 'ready', 'done') and btrim(new.completion_note) = ''
      and btrim(coalesce(new.output_url, '')) = ''
      and not exists (select 1 from public.creative_publications p where p.task_id = new.id) then
      raise exception 'Lampirkan tautan hasil atau isi catatan bukti sebelum melanjutkan.';
    end if;
  end if;

  return new;
end;
$$;

create or replace function public.guard_creative_task_review()
returns trigger language plpgsql security invoker set search_path = '' as $$
declare
  v_is_admin boolean := public.has_permission('launch.admin');
begin
  if new.reviewer_id is not null and (tg_op = 'INSERT' or new.reviewer_id is distinct from old.reviewer_id)
    and not exists (select 1 from public.profiles where id = new.reviewer_id and is_active) then
    raise exception 'Pilih reviewer yang masih aktif.';
  end if;

  if tg_op = 'INSERT' then
    new.reviewed_by := null;
    new.reviewed_at := null;
    if new.reviewer_id is not null and new.status in ('ready', 'done') then
      if auth.uid() = new.reviewer_id or v_is_admin then
        new.reviewed_by := auth.uid();
        new.reviewed_at := now();
      else
        raise exception 'Ajukan tugas untuk review sebelum menandai siap atau selesai.';
      end if;
    end if;
    return new;
  end if;

  if new.reviewed_by is distinct from old.reviewed_by
    and (new.reviewed_by is not null or exists (select 1 from public.profiles where id = old.reviewed_by)) then
    raise exception 'Pencatat review ditentukan oleh sistem.';
  end if;
  new.reviewed_at := old.reviewed_at;

  if new.reviewer_id is distinct from old.reviewer_id then
    if (old.reviewer_id is not null or old.status in ('review', 'ready', 'done')) and not v_is_admin
      and (new.reviewer_id is not null or exists (select 1 from public.profiles where id = old.reviewer_id)) then
      raise exception 'Hanya admin yang dapat mengganti reviewer yang sudah ditugaskan.';
    end if;
    if new.reviewer_id is not null and new.status in ('ready', 'done') and not v_is_admin then
      raise exception 'Kembalikan tugas ke review untuk mengganti reviewer.';
    end if;
  end if;

  if old.status = 'review' and new.status in ('doing', 'ready', 'done') and old.reviewer_id is not null
    and auth.uid() is distinct from old.reviewer_id and not v_is_admin then
    raise exception 'Keputusan review hanya dapat dicatat oleh reviewer yang ditugaskan.' using errcode = '42501';
  end if;

  if old.status is distinct from new.status then
    if new.status = 'ready' and new.reviewer_id is not null then
      if auth.uid() = new.reviewer_id or v_is_admin then
        new.reviewed_by := auth.uid();
        new.reviewed_at := now();
      else
        raise exception 'Reviewer harus menyetujui tugas dari status Review.';
      end if;
    elsif new.status = 'done' and new.reviewer_id is not null then
      if old.reviewed_at is null then
        if auth.uid() = new.reviewer_id or v_is_admin then
          new.reviewed_by := auth.uid();
          new.reviewed_at := now();
        else
          raise exception 'Selesaikan review sebelum menutup tugas.';
        end if;
      end if;
    elsif new.status not in ('ready', 'done') then
      new.reviewed_by := null;
      new.reviewed_at := null;
    end if;
  end if;

  return new;
end;
$$;

create or replace function public.guard_creative_task_approval()
returns trigger language plpgsql security invoker set search_path = '' as $$
declare
  v_is_admin boolean := public.has_permission('launch.admin');
begin
  if tg_op = 'INSERT' then
    new.approved_at := null;
    if new.approver_id is not null and new.status = 'done' then
      if auth.uid() = new.approver_id or v_is_admin then
        new.approved_at := now();
      else
        raise exception 'Tugas memerlukan persetujuan sebelum diselesaikan.';
      end if;
    end if;
  else
    if new.approver_id is distinct from old.approver_id then
      if (old.approver_id is not null or old.status in ('ready', 'done'))
        and not v_is_admin
        and (new.approver_id is not null or exists (select 1 from public.profiles where id = old.approver_id)) then
        raise exception 'Hanya admin yang dapat mengganti pemberi persetujuan yang sudah ditugaskan.' using errcode = '42501';
      end if;
      if new.approver_id is not null and new.status = 'done' and not v_is_admin then
        raise exception 'Buka kembali tugas sebelum mengganti pemberi persetujuan.';
      end if;
      new.approved_at := null;
    elsif new.approved_at is distinct from old.approved_at then
      if new.approver_id is null
        or (auth.uid() is distinct from new.approver_id and not v_is_admin)
        or new.approved_at is null then
        raise exception 'Persetujuan hanya dapat dicatat oleh pemberi persetujuan yang ditugaskan.' using errcode = '42501';
      end if;
      new.approved_at := now();
    end if;
  end if;

  if new.approver_id is not null and (tg_op = 'INSERT' or new.approver_id is distinct from old.approver_id)
    and not exists (select 1 from public.profiles where id = new.approver_id and is_active) then
    raise exception 'Pilih pemberi persetujuan yang masih aktif.';
  end if;

  if new.status not in ('ready', 'done') then
    new.approved_at := null;
  end if;

  if new.status = 'done' and new.approver_id is not null and new.approved_at is null then
    if auth.uid() = new.approver_id or v_is_admin then
      new.approved_at := now();
    else
      raise exception 'Tugas memerlukan persetujuan sebelum diselesaikan.';
    end if;
  end if;

  return new;
end;
$$;

notify pgrst, 'reload schema';

commit;
