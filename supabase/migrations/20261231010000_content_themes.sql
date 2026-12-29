-- ============================================================================
-- MIX-PRO Overhaul Migration:
--   1. User-editable Tema / Gaya Video (creative_content_themes + content_theme)
--   2. P0-1: Exempt routine & operations tasks from strict due_on/assignee_id guard
--   3. P0-2: Align creative_copy_library format & platform CHECK constraints
--   4. P1-1, P1-4, P1-5: Safe Delete RPCs & DELETE policies for Accounts,
--      Campaigns, and Channel Activations
-- ============================================================================

begin;

-- 1. User-Editable Content Themes ("Tema / Gaya Video")
create table if not exists public.creative_content_themes (
  id uuid primary key default gen_random_uuid(),
  business_unit_id uuid references public.business_units(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 80),
  color text not null default 'indigo'
    check (color in ('indigo', 'emerald', 'amber', 'rose', 'sky', 'violet', 'teal', 'slate')),
  ai_prompt_hint text not null default '' check (length(ai_prompt_hint) <= 500),
  default_mode text not null default 'bakso_ujo_stealth'
    check (default_mode in ('bakso_ujo_stealth', 'alur_film', 'edukasi_3d', 'motivasi_story')),
  sort_order integer not null default 100,
  is_active boolean not null default true,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists idx_creative_content_themes_unit_name
  on public.creative_content_themes (
    coalesce(business_unit_id, '00000000-0000-0000-0000-000000000000'::uuid),
    lower(trim(name))
  );

create index if not exists idx_creative_content_themes_unit_sort
  on public.creative_content_themes (business_unit_id, sort_order, name);

alter table public.creative_content_themes enable row level security;
revoke all on public.creative_content_themes from public, anon;
grant select, insert, update, delete on public.creative_content_themes to authenticated;

drop policy if exists creative_content_themes_select on public.creative_content_themes;
create policy creative_content_themes_select on public.creative_content_themes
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

drop policy if exists creative_content_themes_write on public.creative_content_themes;
create policy creative_content_themes_write on public.creative_content_themes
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

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'creative_content_themes'
    ) then
      alter publication supabase_realtime add table public.creative_content_themes;
    end if;
  end if;
end $$;

alter table public.creative_ideas
  add column if not exists content_theme text not null default '' check (length(content_theme) <= 80);

alter table public.creative_tasks
  add column if not exists content_theme text not null default '' check (length(content_theme) <= 80);

create index if not exists idx_creative_ideas_theme
  on public.creative_ideas (business_unit_id, content_theme) where content_theme <> '';

create index if not exists idx_creative_tasks_theme
  on public.creative_tasks (business_unit_id, content_theme) where content_theme <> '';

insert into public.creative_content_themes (business_unit_id, name, color, default_mode, ai_prompt_hint, sort_order)
values
  (null, 'Hook Prank Stealth (Zero-Telegraph)', 'rose', 'bakso_ujo_stealth', 'Bangun cerita serius/penasaran lalu potong langsung ke twist produk tanpa kalimat transisi atau persiapan.', 10),
  (null, 'Review Makanan / Food Vlogger', 'amber', 'bakso_ujo_stealth', 'Fokus close-up tekstur makanan, kuah/sambal, ekspresi jujur, dan lokasi/harga jelas.', 20),
  (null, 'POV & Suasana Outlet / Keluarga', 'emerald', 'motivasi_story', 'Tampilkan suasana hangat outlet, pelayanan cepat, dan momen makan bersama keluarga/teman.', 30),
  (null, 'BTS Pola, Bahan & Jahitan Apparel', 'teal', 'edukasi_3d', 'Tunjukkan detail gramasi kain, kerapian jahitan, pola potongan, dan QC produksi.', 40),
  (null, 'Showcase Fitting Model & Lookbook', 'indigo', 'alur_film', 'Highlight siluet fit di badan, styling mix-and-match, dan detail warna/ukuran.', 50),
  (null, 'Launch Produk & Promo CTA', 'violet', 'bakso_ujo_stealth', 'Hook masalah audiens, tunjukkan solusi produk, harga/bonus terbatas, dan CTA jelas.', 60),
  (null, 'Alur Film Ringkas (Murni)', 'sky', 'alur_film', 'Ceritakan premis film yang bikin penasaran dalam 35-55 detik dengan tempo cepat dan cliffhanger.', 70),
  (null, 'Edukasi 3D / Sains & Fakta', 'emerald', 'edukasi_3d', 'Buka dengan fakta mengejutkan, jelaskan mekanisme singkat dalam 3 poin visual yang mudah dicerna.', 80),
  (null, 'Motivasi & Renungan', 'slate', 'motivasi_story', 'Narasi hangat dan tenang tentang realita sehari-hari dengan pesan reflektif yang kuat.', 90)
on conflict do nothing;

-- 2. P0-1: Exempt routine & operations tasks from strict due_on / deliverable guard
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

  if new.status = 'done' and not v_is_routine and new.workstream <> 'operations' and new.source_activation_id is null
    and cardinality(new.additional_platforms) > 0
    and (tg_op = 'INSERT' or old.status is distinct from new.status)
    and exists (
      select 1 from unnest(array_prepend(new.platform, new.additional_platforms)) as required(platform)
      where not exists (
        select 1 from public.creative_publications p
        join public.creative_accounts account on account.id = p.account_id
        where p.task_id = new.id and account.platform = required.platform
      )
    ) then
    raise exception 'Catat bukti tayang untuk setiap platform sebelum menyelesaikan tugas.';
  end if;

  return new;
end;
$$;

-- 3. P0-2: Align creative_copy_library CHECK constraints for format & platform
do $$
declare
  v_con record;
begin
  for v_con in
    select c.conname
    from pg_constraint c
    join pg_class t on t.oid = c.conrelid
    join pg_namespace n on n.oid = t.relnamespace
    where n.nspname = 'public'
      and t.relname = 'creative_copy_library'
      and c.contype = 'c'
      and (pg_get_constraintdef(c.oid) ilike '%format%' or pg_get_constraintdef(c.oid) ilike '%platform%')
  loop
    execute format('alter table public.creative_copy_library drop constraint if exists %I', v_con.conname);
  end loop;

  alter table public.creative_copy_library
    add constraint creative_copy_library_format_check
    check (format in ('caption', 'hook', 'script', 'listing', 'ad', 'other', 'angle', 'hashtag', 'cta'));

  alter table public.creative_copy_library
    add constraint creative_copy_library_platform_check
    check (platform is null or platform in ('instagram', 'threads', 'x', 'tiktok', 'youtube', 'facebook', 'whatsapp', 'marketplace', 'website', 'internal', 'other'));
end $$;

-- 4. P1-1, P1-4, P1-5: DELETE grants, RLS policies & safe delete RPCs
grant delete on public.creative_accounts to authenticated;
grant delete on public.creative_campaigns to authenticated;
grant delete on public.creative_channel_activations to authenticated;

drop policy if exists creative_accounts_delete on public.creative_accounts;
create policy creative_accounts_delete on public.creative_accounts
  for delete to authenticated
  using (
    public.is_active_user() and (
      public.has_permission('creative.edit')
      or public.has_permission('launch.admin')
    )
  );

drop policy if exists creative_campaigns_delete on public.creative_campaigns;
create policy creative_campaigns_delete on public.creative_campaigns
  for delete to authenticated
  using (
    public.is_active_user() and (
      public.has_permission('creative.edit')
      or public.has_permission('launch.admin')
    )
  );

drop policy if exists creative_channel_activations_delete on public.creative_channel_activations;
create policy creative_channel_activations_delete on public.creative_channel_activations
  for delete to authenticated
  using (
    public.is_active_user() and (
      public.has_permission('creative.edit')
      or public.has_permission('launch.admin')
    )
  );

create or replace function public.delete_creative_account(p_account uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
begin
  if not (public.is_active_user() and (public.has_permission('creative.edit') or public.has_permission('launch.admin'))) then
    raise exception 'Tidak memiliki izin menghapus akun.' using errcode = '42501';
  end if;
  if exists (select 1 from public.creative_publications where account_id = p_account) then
    raise exception 'Akun sudah dipakai di bukti tayang tugas. Nonaktifkan akun saja agar riwayat tayang tetap aman.';
  end if;
  if exists (select 1 from public.creative_channel_activations where account_id = p_account) then
    raise exception 'Akun sudah dipakai di evaluasi iklan/aktivasi. Nonaktifkan akun atau pindahkan aktivasi terlebih dahulu.';
  end if;
  delete from public.creative_account_snapshots where account_id = p_account;
  delete from public.creative_synced_posts where account_id = p_account;
  delete from public.creative_accounts where id = p_account;
  return p_account;
end;
$$;

create or replace function public.delete_creative_campaign(p_campaign uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
begin
  if not (public.is_active_user() and (public.has_permission('creative.edit') or public.has_permission('launch.admin'))) then
    raise exception 'Tidak memiliki izin menghapus kampanye.' using errcode = '42501';
  end if;
  if exists (select 1 from public.creative_channel_activations where campaign_id = p_campaign) then
    raise exception 'Kampanye masih memiliki iklan/aktivasi. Hapus atau pindahkan aktivasi terlebih dahulu, atau arsipkan kampanye.';
  end if;
  update public.creative_tasks set campaign_id = null where campaign_id = p_campaign;
  delete from public.creative_campaign_comments where campaign_id = p_campaign;
  delete from public.creative_campaigns where id = p_campaign;
  return p_campaign;
end;
$$;

create or replace function public.delete_creative_activation(p_activation uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
begin
  if not (public.is_active_user() and (public.has_permission('creative.edit') or public.has_permission('launch.admin'))) then
    raise exception 'Tidak memiliki izin menghapus aktivasi kanal.' using errcode = '42501';
  end if;
  update public.creative_tasks set source_activation_id = null where source_activation_id = p_activation;
  delete from public.creative_channel_activations where id = p_activation;
  return p_activation;
end;
$$;

grant execute on function public.delete_creative_account(uuid) to authenticated;
grant execute on function public.delete_creative_campaign(uuid) to authenticated;
grant execute on function public.delete_creative_activation(uuid) to authenticated;

notify pgrst, 'reload schema';

commit;
