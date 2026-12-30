-- Isolated local test cluster only. No real accounts or application data.
begin;
create role authenticated;create role anon;
create schema auth;create schema awari_private;
create function auth.uid() returns uuid language sql as $$select current_setting('test.uid')::uuid$$;
grant usage on schema auth,awari_private to authenticated;
create table auth.users(id uuid primary key,email text,deleted_at timestamptz,email_confirmed_at timestamptz default now());
create table awari_staff(user_id uuid primary key,role text,province text,district text,llg text,ward text,active boolean,
constraint awari_staff_role_check check(true),constraint officer_has_area check(true),constraint awari_admin_only_pilot check(true));
create table awari_people(id uuid primary key default gen_random_uuid(),province text,district text,llg text,ward text,created_by uuid,assignment_id uuid,full_name text,photo_path text,consent_photo_at timestamptz);
create table awari_assignments(id uuid,device_id uuid,officer text,province text,district text,llg text,ward text,active boolean);
create table awari_custody(device_id uuid,returned_at timestamptz,login_id text,officer text);
create table awari_households(id uuid,province text,district text,llg text,ward text,created_by uuid);
create table awari_areas(id uuid,province text,district text,llg text,ward text);
create policy awari_households_read on awari_households for select to authenticated using(false);
create policy awari_households_insert on awari_households for insert to authenticated with check(false);
create policy awari_areas_read on awari_areas for select to authenticated using(false);
alter table awari_areas enable row level security;
alter table awari_households enable row level security;
grant select on awari_areas,awari_households to authenticated;
grant insert on awari_households to authenticated;
insert into awari_areas(province,district,llg,ward) values ('Hela','Tari','Tebi','A'),('Hela','Tari','Tebi','B'),('Hela','Tari','Pori','A');
create table awari_roll_snapshots(id uuid);create table awari_roll_rows(id uuid);
alter table awari_staff enable row level security;
alter table awari_people enable row level security;
grant select,insert on awari_people to authenticated;
grant update(full_name,ward,photo_path) on awari_people to authenticated;
grant select on awari_staff to authenticated;
CREATE OR REPLACE FUNCTION awari_private.is_admin()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1 from public.awari_staff s
    where s.user_id = auth.uid() and s.active and s.role = 'admin'
  );
$function$
;
create policy awari_staff_self on public.awari_staff for SELECT to authenticated using ((user_id = ( SELECT auth.uid() AS uid))) ;
create policy awari_people_read on public.awari_people for SELECT to authenticated using ((EXISTS ( SELECT 1
   FROM awari_staff s
  WHERE ((s.user_id = ( SELECT auth.uid() AS uid)) AND s.active AND ((s.role = 'admin'::text) OR ((s.province = awari_people.province) AND (s.district = awari_people.district) AND (s.llg = awari_people.llg) AND (s.ward = awari_people.ward))))))) ;
create policy awari_people_create on public.awari_people for INSERT to authenticated  with check (((created_by = ( SELECT auth.uid() AS uid)) AND (EXISTS ( SELECT 1
   FROM awari_staff s
  WHERE ((s.user_id = ( SELECT auth.uid() AS uid)) AND s.active AND ((s.role = 'admin'::text) OR ((s.province = awari_people.province) AND (s.district = awari_people.district) AND (s.llg = awari_people.llg) AND (s.ward = awari_people.ward))))))));
create policy awari_people_attach_photo on public.awari_people for UPDATE to authenticated using (((photo_path IS NULL) AND (EXISTS ( SELECT 1
   FROM awari_staff s
  WHERE ((s.user_id = ( SELECT auth.uid() AS uid)) AND s.active AND ((s.role = 'admin'::text) OR (s.user_id = awari_people.created_by))))))) with check (((photo_path IS NOT NULL) AND (EXISTS ( SELECT 1
   FROM awari_staff s
  WHERE ((s.user_id = ( SELECT auth.uid() AS uid)) AND s.active AND ((s.role = 'admin'::text) OR (s.user_id = awari_people.created_by)))))));
create policy awari_staff_admin_read on public.awari_staff for SELECT to authenticated using (awari_private.is_admin()) ;
create policy awari_staff_admin_insert on public.awari_staff for INSERT to authenticated  with check (awari_private.is_admin());
create policy awari_staff_admin_update on public.awari_staff for UPDATE to authenticated using (awari_private.is_admin()) with check (awari_private.is_admin());
create policy awari_people_admin_correct on public.awari_people for UPDATE to authenticated using (awari_private.is_admin()) with check (awari_private.is_admin());
\ir ../supabase/migrations/20261230030000_awari_roles.sql
\ir ../supabase/migrations/20261230040000_awari_llg_or_ward_access.sql
\ir ../supabase/migrations/20261230050000_awari_selected_wards.sql
create trigger guard before update on awari_people for each row execute function public.awari_guard_person_update();
insert into auth.users(id,email) select md5(i::text)::uuid,i||'@example.invalid' from generate_series(1,3)i;
insert into awari_staff(user_id,role,active) values(md5('1')::uuid,'admin',true);
set local role authenticated;
select set_config('test.uid',md5('1'),true);
select awari_set_access(md5('2')::uuid,'officer',true,'{"province":"Hela","district":"Tari","llg":"Tebi","ward":"A"}');
select awari_set_access(md5('3')::uuid,'management',true,'{}');
insert into awari_people(province,district,llg,ward,created_by,full_name) values('Hela','Tari','Tebi','B',auth.uid(),'Example B');
select set_config('test.uid',md5('2'),true);
insert into awari_people(province,district,llg,ward,created_by,full_name) values('Hela','Tari','Tebi','A',auth.uid(),'Example A');
do $$begin
 update awari_people set full_name='Edited';
 assert (select count(*) from awari_people where full_name='Edited')=1;
 assert (select count(*) from awari_people)=1;
 begin update awari_people set ward='B';raise exception 'Out-of-area update permitted';exception when insufficient_privilege then null;when raise_exception then if sqlerrm<>'Protected registration fields' then raise;end if;end;
 begin delete from awari_people;raise exception 'Delete permitted';exception when insufficient_privilege then null;end;
 begin perform awari_recycle(id,true) from awari_people;raise exception 'Removal permitted';exception when insufficient_privilege then null;end;
 begin perform awari_set_access(auth.uid(),'admin',true,'{}');raise exception 'Self promotion allowed';exception when insufficient_privilege then null;end;
end$$;
select set_config('test.uid',md5('3'),true);
do $$begin
 assert (select count(*) from awari_people)=0;
 assert jsonb_array_length(awari_dashboard_totals())=2;
 assert awari_dashboard_totals()::text not like '%full_name%';
 begin perform awari_users();raise exception 'Directory exposed';exception when insufficient_privilege then null;end;
 begin insert into awari_people(created_by,ward) values(auth.uid(),'A');raise exception 'Insert permitted';exception when insufficient_privilege then null;end;
end$$;
select set_config('test.uid',md5('1'),true);
do $$declare item uuid;begin
 assert (select count(*) from awari_users())=3;
 select id into item from awari_people where ward='A';
 perform awari_recycle(item,true);
 assert (select count(*) from awari_people)=1;
 assert (select count(*) from awari_removed())=1;
 perform awari_recycle(item,false);
 assert (select count(*) from awari_people)=2;
end$$;
do $$begin
 begin perform awari_set_access(md5('2')::uuid,'officer',true,'{"province":"Hela","district":"Tari","llg":"Tebi"}');
 raise exception 'Missing ward accidentally granted all wards';
 exception when raise_exception then if sqlerrm not like 'Choose a ward%' then raise;end if;end;
end$$;
insert into awari_people(province,district,llg,ward,created_by,full_name) values('Hela','Tari','Pori','A',auth.uid(),'Other LLG');
select awari_set_access(md5('2')::uuid,'officer',true,'{"province":"Hela","district":"Tari","llg":"Tebi","all_wards":true}');
select set_config('test.uid',md5('2'),true);
do $$begin
 assert (select count(*) from awari_people)=2;
 assert (select count(*) from awari_areas)=2;
 insert into awari_households(province,district,llg,ward,created_by) values('Hela','Tari','Tebi','B',auth.uid());
 assert (select count(*) from awari_households)=1;
 insert into awari_people(province,district,llg,ward,created_by,full_name) values('Hela','Tari','Tebi','C',auth.uid(),'New ward');
 update awari_people set full_name='LLG edited';
 assert (select count(*) from awari_people where full_name='LLG edited')=3;
 begin insert into awari_people(province,district,llg,ward,created_by,full_name) values('Hela','Tari','Pori','A',auth.uid(),'Other');
 raise exception 'Wrong LLG insert allowed';exception when insufficient_privilege then null;end;
 begin perform awari_recycle(id,true) from awari_people;raise exception 'Delete allowed';exception when insufficient_privilege then null;end;
end$$;
select set_config('test.uid',md5('1'),true);
select awari_set_access(md5('2')::uuid,'officer',true,'{"province":"Hela","district":"Tari","llg":"Tebi","ward":"A"}');
select set_config('test.uid',md5('2'),true);
do $$begin assert (select count(*) from awari_people)=1;assert (select count(*) from awari_areas)=1;end$$;
select set_config('test.uid',md5('1'),true);
select awari_set_access(md5('2')::uuid,'officer',true,'{"province":"Hela","district":"Tari","llg":"Tebi","wards":["C","A","C"]}');
do $$begin
 assert (select wards from awari_users_scoped() where uid=md5('2')::uuid)=array['A','C'];
 begin perform awari_set_access(md5('2')::uuid,'officer',true,'{"province":"Hela","district":"Tari","llg":"Tebi","wards":[]}');
 raise exception 'Empty list accepted';exception when raise_exception then if sqlerrm not like 'Select at least two%' then raise;end if;end;
end$$;
select set_config('test.uid',md5('2'),true);
do $$begin
 assert (select count(*) from awari_people)=2;
 assert (select count(*) from awari_areas)=1;
 assert (select count(*) from awari_households)=0;
 update awari_people set full_name='Allowed';
 assert (select count(*) from awari_people where full_name='Allowed')=2;
 insert into awari_people(province,district,llg,ward,created_by,full_name) values('Hela','Tari','Tebi','C',auth.uid(),'Permitted');
 begin insert into awari_people(province,district,llg,ward,created_by,full_name) values('Hela','Tari','Tebi','B',auth.uid(),'Denied');
 raise exception 'Unselected ward accepted';exception when insufficient_privilege then null;end;
 begin perform awari_recycle(id,true) from awari_people;raise exception 'Deletion allowed';exception when insufficient_privilege then null;end;
end$$;
select set_config('test.uid',md5('1'),true);
select awari_set_access(md5('2')::uuid,'officer',true,'{"province":"Hela","district":"Tari","llg":"Tebi","all_wards":true}');
select set_config('test.uid',md5('2'),true);
do $$begin assert (select count(*) from awari_people)=4;end$$;
rollback;
