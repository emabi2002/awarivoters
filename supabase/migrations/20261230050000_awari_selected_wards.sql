alter table public.awari_staff add column wards text[] check(wards is null or (role='officer' and ward is not null and cardinality(wards)>=2 and ward=wards[1] and array_position(wards,null) is null));

create function public.awari_users_scoped() returns table(uid uuid,email text,access_role text,enabled boolean,province text,district text,llg text,ward text,wards text[]) language plpgsql stable security definer set search_path='' as $$
begin
 if not awari_private.is_admin() then raise exception 'Administrator required' using errcode='42501'; end if;
 return query select u.id,u.email::text,s.role::text,coalesce(s.active,false),s.province::text,s.district::text,s.llg::text,s.ward::text,s.wards
 from auth.users u left join public.awari_staff s on s.user_id=u.id where u.deleted_at is null and u.email_confirmed_at is not null order by u.email;
end;$$;
revoke all on function public.awari_users_scoped() from public,anon;
grant execute on function public.awari_users_scoped() to authenticated;
create or replace function public.awari_set_access(account_id uuid,access_role text,enabled boolean,scope jsonb) returns void language plpgsql security definer set search_path='' as $$
declare prev jsonb; changed jsonb; chosen text[];
begin
 lock table public.awari_staff in share row exclusive mode;
 if not awari_private.is_admin() or account_id=auth.uid() then raise exception 'Another administrator must change your access' using errcode='42501';end if;
 if access_role not in ('admin','officer','management') or access_role is null or enabled is null or not exists(select 1 from auth.users u where u.id=account_id and u.deleted_at is null and u.email_confirmed_at is not null) then raise exception 'Invalid account or group';end if;
 if access_role<>'officer' then scope:='{}';
 elsif scope ? 'wards' then
   if scope->'all_wards'='true'::jsonb or jsonb_typeof(scope->'wards')<>'array' then raise exception 'Choose selected wards or all wards';end if;
   if exists(select 1 from jsonb_array_elements(scope->'wards') x where jsonb_typeof(x)<>'string' or length(trim(x#>>'{}')) not between 1 and 100) then raise exception 'Invalid ward';end if;
   select array_agg(distinct trim(w) order by trim(w)) into chosen from jsonb_array_elements_text(scope->'wards') as w;
   if coalesce(cardinality(chosen),0)<2 then raise exception 'Select at least two distinct wards';end if;
   scope:=jsonb_set(scope,'{ward}',to_jsonb(chosen[1]));
 elsif scope->'all_wards'='true'::jsonb then scope:=scope-'ward';
 elsif nullif(trim(scope->>'ward'),'') is null then raise exception 'Choose a ward or explicitly grant the entire LLG';
 end if;
 select to_jsonb(s) into prev from public.awari_staff s where s.user_id=account_id;
 insert into public.awari_staff as s(user_id,role,active,province,district,llg,ward,wards)
 values(account_id,access_role,enabled,trim(scope->>'province'),trim(scope->>'district'),trim(scope->>'llg'),trim(scope->>'ward'),chosen)
 on conflict(user_id) do update set role=excluded.role,active=excluded.active,province=excluded.province,district=excluded.district,llg=excluded.llg,ward=excluded.ward,wards=excluded.wards
 returning to_jsonb(s) into changed;
 insert into awari_private.access_history(actor,account,previous,current_access) values(auth.uid(),account_id,prev,changed);
end;$$;

alter policy awari_areas_read on public.awari_areas using ((EXISTS ( SELECT 1
   FROM awari_staff s
  WHERE ((s.user_id = ( SELECT auth.uid() AS uid)) AND s.active AND ((s.role = 'admin'::text) OR ((s.province = awari_areas.province) AND (s.district = awari_areas.district) AND (s.llg = awari_areas.llg) AND (s.role='officer' and (s.ward is null or s.ward = awari_areas.ward or awari_areas.ward = any(s.wards)))))))));
alter policy awari_households_insert on public.awari_households with check (((created_by = ( SELECT auth.uid() AS uid)) AND (EXISTS ( SELECT 1
   FROM awari_staff s
  WHERE ((s.user_id = ( SELECT auth.uid() AS uid)) AND s.active AND ((s.role = 'admin'::text) OR ((s.province = awari_households.province) AND (s.district = awari_households.district) AND (s.llg = awari_households.llg) AND (s.role='officer' and (s.ward is null or s.ward = awari_households.ward or awari_households.ward = any(s.wards))))))))));
alter policy awari_households_read on public.awari_households using ((EXISTS ( SELECT 1
   FROM awari_staff s
  WHERE ((s.user_id = ( SELECT auth.uid() AS uid)) AND s.active AND ((s.role = 'admin'::text) OR ((s.province = awari_households.province) AND (s.district = awari_households.district) AND (s.llg = awari_households.llg) AND (s.role='officer' and (s.ward is null or s.ward = awari_households.ward or awari_households.ward = any(s.wards)))))))));
alter policy awari_people_create on public.awari_people with check (((created_by = ( SELECT auth.uid() AS uid)) AND (EXISTS ( SELECT 1
   FROM awari_staff s
  WHERE ((s.user_id = ( SELECT auth.uid() AS uid)) AND s.active AND ((s.role = 'admin'::text) OR ((s.province = awari_people.province) AND (s.district = awari_people.district) AND (s.llg = awari_people.llg) AND (s.role='officer' and (s.ward is null or s.ward = awari_people.ward or awari_people.ward = any(s.wards))))))))));
alter policy awari_people_read on public.awari_people using ((EXISTS ( SELECT 1
   FROM awari_staff s
  WHERE ((s.user_id = ( SELECT auth.uid() AS uid)) AND s.active AND ((s.role = 'admin'::text) OR ((s.province = awari_people.province) AND (s.district = awari_people.district) AND (s.llg = awari_people.llg) AND (s.role='officer' and (s.ward is null or s.ward = awari_people.ward or awari_people.ward = any(s.wards)))))))));
alter policy officer_correction on public.awari_people using (((removed_at IS NULL) AND (EXISTS ( SELECT 1
   FROM awari_staff s
  WHERE ((s.user_id = auth.uid()) AND s.active AND (s.role = 'officer'::text) AND ((s.province = awari_people.province) AND (s.district = awari_people.district) AND (s.llg = awari_people.llg) AND (s.role='officer' and (s.ward is null or s.ward = awari_people.ward or awari_people.ward = any(s.wards))))))))) with check (((removed_at IS NULL) AND (EXISTS ( SELECT 1
   FROM awari_staff s
  WHERE ((s.user_id = auth.uid()) AND s.active AND (s.role = 'officer'::text) AND ((s.province = awari_people.province) AND (s.district = awari_people.district) AND (s.llg = awari_people.llg) AND (s.role='officer' and (s.ward is null or s.ward = awari_people.ward or awari_people.ward = any(s.wards)))))))));
notify pgrst,'reload schema';