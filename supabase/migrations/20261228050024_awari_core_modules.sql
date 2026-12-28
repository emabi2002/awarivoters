-- Awari core modules. Run after 20261228_photo_registry.sql.
create or replace function awari_private.is_admin()
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.awari_staff s
    where s.user_id = auth.uid() and s.active and s.role = 'admin'
  );
$$;
grant usage on schema awari_private to authenticated;
revoke all on function awari_private.is_admin() from public, anon;
grant execute on function awari_private.is_admin() to authenticated;

create policy awari_staff_admin_read on public.awari_staff
for select to authenticated using (awari_private.is_admin());
create policy awari_staff_admin_insert on public.awari_staff
for insert to authenticated with check (awari_private.is_admin());
create policy awari_staff_admin_update on public.awari_staff
for update to authenticated using (awari_private.is_admin())
with check (awari_private.is_admin());
grant insert, update (role, province, district, llg, ward, active)
on public.awari_staff to authenticated;

create table public.awari_areas (
  id uuid primary key default gen_random_uuid(),
  province text not null,
  district text not null,
  llg text not null,
  ward text not null,
  village text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique nulls not distinct (province,district,llg,ward,village)
);
alter table public.awari_areas enable row level security;
revoke all on public.awari_areas from anon, authenticated;
grant select, insert, update (active) on public.awari_areas to authenticated;
create policy awari_areas_read on public.awari_areas
for select to authenticated using (
  exists (select 1 from public.awari_staff s where s.user_id = (select auth.uid()) and s.active
    and (s.role = 'admin' or
      (s.province = awari_areas.province and s.district = awari_areas.district
       and s.llg = awari_areas.llg and s.ward = awari_areas.ward)))
);
create policy awari_areas_create on public.awari_areas
for insert to authenticated with check (awari_private.is_admin());
create policy awari_areas_update on public.awari_areas
for update to authenticated using (awari_private.is_admin())
with check (awari_private.is_admin());

create table public.awari_households (
  id uuid primary key default gen_random_uuid(),
  household_ref text not null,
  province text not null,
  district text not null,
  llg text not null,
  ward text not null,
  village text not null,
  notes text,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  unique (province,district,llg,ward,village,household_ref)
);
alter table public.awari_households enable row level security;
revoke all on public.awari_households from anon, authenticated;
grant select, insert on public.awari_households to authenticated;
create policy awari_households_read on public.awari_households
for select to authenticated using (
  exists (select 1 from public.awari_staff s where s.user_id = (select auth.uid()) and s.active
    and (s.role = 'admin' or
      (s.province = awari_households.province and s.district = awari_households.district
       and s.llg = awari_households.llg and s.ward = awari_households.ward)))
);
create policy awari_households_insert on public.awari_households
for insert to authenticated with check (
  created_by = (select auth.uid()) and
  exists (select 1 from public.awari_staff s where s.user_id = (select auth.uid()) and s.active
    and (s.role = 'admin' or
      (s.province = awari_households.province and s.district = awari_households.district
       and s.llg = awari_households.llg and s.ward = awari_households.ward)))
);

alter table public.awari_people add column household_id uuid references public.awari_households(id);
create index awari_people_household_id on public.awari_people(household_id);
-- A household can be linked only within the same area. The trigger runs with the
-- caller's rights and is backed by the household's ward-scoped SELECT policy.
create or replace function public.awari_check_household()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if new.household_id is not null and not exists (
    select 1 from public.awari_households h
    where h.id = new.household_id and h.province = new.province
      and h.district = new.district and h.llg = new.llg and h.ward = new.ward
  ) then
    raise exception 'Household is not in the registered ward';
  end if;
  return new;
end;
$$;
create trigger awari_people_household_check
before insert or update of household_id on public.awari_people
for each row execute function public.awari_check_household();

create table public.awari_roll_snapshots (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  issuer text not null,
  publication_date date not null,
  source_url text,
  source_sha256 text not null check (source_sha256 ~ '^[a-f0-9]{64}$'),
  use_basis text not null,
  state text not null default 'staging' check (state in ('staging','ready')),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  unique (source_sha256)
);
alter table public.awari_roll_snapshots enable row level security;
revoke all on public.awari_roll_snapshots from anon, authenticated;
grant select, insert, update (state) on public.awari_roll_snapshots to authenticated;
create policy awari_snapshot_read on public.awari_roll_snapshots
for select to authenticated using (
  state = 'ready' and exists (
    select 1 from public.awari_staff s where s.user_id = (select auth.uid()) and s.active
  ) or awari_private.is_admin()
);
create policy awari_snapshot_insert on public.awari_roll_snapshots
for insert to authenticated with check (
  awari_private.is_admin() and created_by = (select auth.uid()) and state = 'staging'
);
create policy awari_snapshot_publish on public.awari_roll_snapshots
for update to authenticated using (awari_private.is_admin())
with check (awari_private.is_admin());

create table public.awari_roll_rows (
  id bigint generated always as identity primary key,
  snapshot_id uuid not null references public.awari_roll_snapshots(id) on delete cascade,
  source_line integer not null check (source_line > 0),
  full_name text not null,
  province text not null,
  district text not null,
  llg text not null,
  ward text not null,
  village text,
  source_reference text,
  unique (snapshot_id,source_line)
);
create index awari_roll_rows_match on public.awari_roll_rows
  (snapshot_id,lower(btrim(full_name)),province,district,llg,ward);
create index awari_roll_rows_area on public.awari_roll_rows
  (snapshot_id,province,district,llg,ward);
alter table public.awari_roll_rows enable row level security;
revoke all on public.awari_roll_rows from anon, authenticated;
grant select, insert on public.awari_roll_rows to authenticated;
create policy awari_roll_rows_read on public.awari_roll_rows
for select to authenticated using (
  exists (
    select 1 from public.awari_roll_snapshots snap
    join public.awari_staff s on s.user_id = (select auth.uid()) and s.active
    where snap.id = awari_roll_rows.snapshot_id
      and (snap.state = 'ready' or s.role = 'admin')
      and (s.role = 'admin' or
        (s.province = awari_roll_rows.province and s.district = awari_roll_rows.district
         and s.llg = awari_roll_rows.llg and s.ward = awari_roll_rows.ward))
  )
);
create policy awari_roll_rows_insert on public.awari_roll_rows
for insert to authenticated with check (
  awari_private.is_admin() and
  exists (select 1 from public.awari_roll_snapshots snap
    where snap.id = awari_roll_rows.snapshot_id and snap.state = 'staging')
);

create table public.awari_review_cases (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references public.awari_people(id),
  snapshot_id uuid references public.awari_roll_snapshots(id),
  kind text not null check (kind in ('possible_duplicate','roll_not_found','ward_difference','other')),
  status text not null default 'open' check (status in ('open','resolved','dismissed')),
  note text not null,
  resolution_note text,
  created_by uuid not null references auth.users(id),
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.awari_review_cases enable row level security;
revoke all on public.awari_review_cases from anon, authenticated;
grant select, insert, update (status,resolution_note,resolved_at) on public.awari_review_cases to authenticated;
create policy awari_review_read on public.awari_review_cases
for select to authenticated using (
  exists (select 1 from public.awari_people p where p.id = awari_review_cases.person_id)
);
create policy awari_review_create on public.awari_review_cases
for insert to authenticated with check (
  created_by = (select auth.uid()) and status = 'open' and resolved_at is null
  and exists (select 1 from public.awari_people p where p.id = awari_review_cases.person_id)
);
create policy awari_review_resolve on public.awari_review_cases
for update to authenticated using (awari_private.is_admin())
with check (awari_private.is_admin());

alter table public.awari_audit drop constraint awari_audit_event_check;
alter table public.awari_audit add constraint awari_audit_event_check
check (event in ('record_created','photo_attached','review_created','review_resolved'));
create or replace function awari_private.review_audit()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.awari_audit(person_id,actor_id,event)
    values (new.person_id,auth.uid(),'review_created');
  elsif new.status is distinct from old.status then
    insert into public.awari_audit(person_id,actor_id,event)
    values (new.person_id,auth.uid(),'review_resolved');
  end if;
  return new;
end;
$$;
revoke all on function awari_private.review_audit() from public, anon, authenticated;
create trigger awari_review_audit
after insert or update of status on public.awari_review_cases
for each row execute function awari_private.review_audit();

create or replace function public.awari_area_counts()
returns table(province text,district text,llg text,ward text,private_count bigint,photo_count bigint)
language sql stable security invoker set search_path = ''
as $$
  select p.province,p.district,p.llg,p.ward,count(*),count(p.photo_path)
  from public.awari_people p
  group by p.province,p.district,p.llg,p.ward
  order by p.province,p.district,p.llg,p.ward;
$$;
revoke all on function public.awari_area_counts() from public, anon;
grant execute on function public.awari_area_counts() to authenticated;
