create table public.awari_devices (
 id uuid primary key, number bigint generated always as identity unique,
 reported timestamptz not null default now(), battery int check(battery between 0 and 100),
 pending int not null default 0 check(pending>=0)
);
create table public.awari_assignments (
 id uuid primary key default gen_random_uuid(), device_id uuid not null references public.awari_devices,
 officer text not null check(length(trim(officer)) between 1 and 100),
 province text not null, district text not null,llg text not null,ward text not null,
 target integer not null check(target>0), active boolean not null default true, assigned_at timestamptz not null default now(),
 check(least(length(trim(province)),length(trim(district)),length(trim(llg)),length(trim(ward)))>0)
);
create unique index awari_active_ward on public.awari_assignments(lower(province),lower(district),lower(llg),lower(ward)) where active;
create index awari_assignment_device on public.awari_assignments(device_id);
create table public.awari_visits (
 id uuid primary key, assignment_id uuid not null references public.awari_assignments,
 recorded_at timestamptz not null, lat numeric not null check(lat between -90 and 90),
 lng numeric not null check(lng between -180 and 180), accuracy integer check(accuracy>=0)
);
create index awari_visit_time on public.awari_visits(assignment_id,recorded_at desc);
alter table public.awari_people add column assignment_id uuid references public.awari_assignments;
create index awari_person_assignment on public.awari_people(assignment_id);
alter table public.awari_devices enable row level security;
revoke all on public.awari_devices from public,anon,authenticated;
grant select,insert,update(reported,battery,pending) on public.awari_devices to authenticated;
create policy admin_access on public.awari_devices for all to authenticated using ((select awari_private.is_admin())) with check ((select awari_private.is_admin()));
alter table public.awari_assignments enable row level security;
revoke all on public.awari_assignments from public,anon,authenticated;
grant select,insert,update(active,target) on public.awari_assignments to authenticated;
create policy admin_access on public.awari_assignments for all to authenticated using ((select awari_private.is_admin())) with check ((select awari_private.is_admin()));
alter table public.awari_visits enable row level security;
revoke all on public.awari_visits from public,anon,authenticated;
grant select,insert on public.awari_visits to authenticated;
create policy admin_access on public.awari_visits for all to authenticated using ((select awari_private.is_admin())) with check ((select awari_private.is_admin()));
create view public.awari_coverage with(security_invoker=true) as
select a.*,coalesce(t.registrations,0) registrations,coalesce(t.outside,0) outside,
 v.lat,v.lng,v.accuracy,v.recorded_at
from public.awari_assignments a
left join lateral (select count(*) filter(where lower(p.province)=lower(a.province) and lower(p.district)=lower(a.district) and lower(p.llg)=lower(a.llg) and lower(p.ward)=lower(a.ward)) registrations,
count(*) filter(where (lower(p.province),lower(p.district),lower(p.llg),lower(p.ward)) is distinct from (lower(a.province),lower(a.district),lower(a.llg),lower(a.ward))) outside
from public.awari_people p where p.assignment_id=a.id) t on true
left join lateral (select lat,lng,accuracy,recorded_at from public.awari_visits where assignment_id=a.id order by recorded_at desc limit 1) v on true;
revoke all on public.awari_coverage from public,anon;
grant select on public.awari_coverage to authenticated;
notify pgrst,'reload schema';