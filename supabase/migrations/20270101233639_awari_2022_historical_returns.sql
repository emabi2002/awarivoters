-- Public aggregate election returns, independent of participant records.
create table public.awari_results_2022 (
 source_path text primary key check(source_path ~ '^[0-9A-Za-z/_.-]+$'),
 province text not null, seat text not null, district text not null default '', llg text not null default '', ward text not null default '',
 formal integer check(formal>=0), candidates jsonb not null check(jsonb_typeof(candidates)='array'),
 status text not null check(status in ('ok','check','error')), loaded_at timestamptz default now()
);
alter table public.awari_results_2022 enable row level security;
revoke all on public.awari_results_2022 from public, anon, authenticated;
grant select on public.awari_results_2022 to authenticated;
create policy read_history on public.awari_results_2022 for select to authenticated using (exists(select from public.awari_staff s where s.user_id=(select auth.uid()) and s.active and s.role in ('admin','management')));
create index awari_history_geography on public.awari_results_2022(province,seat,district,llg);
