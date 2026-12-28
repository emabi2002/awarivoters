-- Awari photo-first registry, for a dedicated Supabase project.
-- Run only after reviewing the operating notice and retention policy.
create extension if not exists pgcrypto;

create table if not exists public.awari_staff (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('admin', 'officer')),
  province text,
  district text,
  llg text,
  ward text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint officer_has_area check (
    role = 'admin' or
    (province is not null and district is not null and llg is not null and ward is not null)
  )
);

create table if not exists public.awari_people (
  id uuid primary key default gen_random_uuid(),
  full_name text not null check (char_length(btrim(full_name)) between 2 and 160),
  phone text,
  province text not null check (char_length(btrim(province)) between 1 and 100),
  district text not null check (char_length(btrim(district)) between 1 and 100),
  llg text not null check (char_length(btrim(llg)) between 1 and 100),
  ward text not null check (char_length(btrim(ward)) between 1 and 100),
  village text not null check (char_length(btrim(village)) between 1 and 120),
  household_ref text,
  roll_assistance text not null default 'not_checked'
    check (roll_assistance in ('not_checked','refer_official_check','person_reports_enrolled')),
  consent_private_at timestamptz not null,
  consent_photo_at timestamptz,
  photo_path text,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  constraint awari_photo_requires_consent check (
    photo_path is null or consent_photo_at is not null
  ),
  constraint awari_photo_path_prefix check (
    photo_path is null or photo_path like id::text || '/%'
  )
);

create index if not exists awari_people_area_created
  on public.awari_people (province, district, llg, ward, created_at desc);
create index if not exists awari_people_name
  on public.awari_people (full_name);

create table if not exists public.awari_audit (
  id bigint generated always as identity primary key,
  person_id uuid not null,
  actor_id uuid,
  event text not null check (event in ('record_created','photo_attached')),
  occurred_at timestamptz not null default now()
);

create schema if not exists awari_private;
revoke all on schema awari_private from public, anon, authenticated;

create or replace function awari_private.record_audit()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.awari_audit(person_id, actor_id, event)
    values (new.id, auth.uid(), 'record_created');
  elsif new.photo_path is distinct from old.photo_path then
    insert into public.awari_audit(person_id, actor_id, event)
    values (new.id, auth.uid(), 'photo_attached');
  end if;
  return new;
end;
$$;
revoke all on function awari_private.record_audit() from public, anon, authenticated;
drop trigger if exists awari_people_audit on public.awari_people;
create trigger awari_people_audit
after insert or update of photo_path on public.awari_people
for each row execute function awari_private.record_audit();

alter table public.awari_staff enable row level security;
alter table public.awari_people enable row level security;
alter table public.awari_audit enable row level security;

revoke all on public.awari_staff, public.awari_people, public.awari_audit from anon, authenticated;
grant select on public.awari_staff to authenticated;
grant select, insert on public.awari_people to authenticated;
grant update (photo_path) on public.awari_people to authenticated;
grant select on public.awari_audit to authenticated;

create policy awari_staff_self on public.awari_staff
for select to authenticated using (user_id = (select auth.uid()));

create policy awari_people_read on public.awari_people
for select to authenticated using (
  exists (
    select 1 from public.awari_staff s
    where s.user_id = (select auth.uid()) and s.active
      and (s.role = 'admin' or
        (s.province = awari_people.province and s.district = awari_people.district
         and s.llg = awari_people.llg and s.ward = awari_people.ward))
  )
);

create policy awari_people_create on public.awari_people
for insert to authenticated with check (
  created_by = (select auth.uid()) and
  exists (
    select 1 from public.awari_staff s
    where s.user_id = (select auth.uid()) and s.active
      and (s.role = 'admin' or
        (s.province = awari_people.province and s.district = awari_people.district
         and s.llg = awari_people.llg and s.ward = awari_people.ward))
  )
);

create policy awari_people_attach_photo on public.awari_people
for update to authenticated using (
  photo_path is null and
  exists (
    select 1 from public.awari_staff s
    where s.user_id = (select auth.uid()) and s.active
      and (s.role = 'admin' or s.user_id = awari_people.created_by)
  )
) with check (
  photo_path is not null and
  exists (
    select 1 from public.awari_staff s
    where s.user_id = (select auth.uid()) and s.active
      and (s.role = 'admin' or s.user_id = awari_people.created_by)
  )
);

create policy awari_audit_admin on public.awari_audit
for select to authenticated using (
  exists (
    select 1 from public.awari_staff s
    where s.user_id = (select auth.uid()) and s.active and s.role = 'admin'
  )
);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('awari-photos','awari-photos',false,1048576,array['image/jpeg'])
on conflict (id) do update set public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy awari_photo_upload on storage.objects
for insert to authenticated with check (
  bucket_id = 'awari-photos' and
  exists (
    select 1 from public.awari_people p
    where p.id::text = split_part(name, '/', 1)
      and p.created_by = (select auth.uid())
      and p.consent_photo_at is not null
      and p.photo_path is null
  )
);

create policy awari_photo_read on storage.objects
for select to authenticated using (
  bucket_id = 'awari-photos' and
  exists (
    select 1 from public.awari_people p
    where p.photo_path = name
  )
);
