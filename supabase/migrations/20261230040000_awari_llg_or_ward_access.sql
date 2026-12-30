-- Existing ward assignments remain unchanged. A null officer ward requires explicit LLG access.
alter table public.awari_staff drop constraint awari_scope_valid,
 add constraint awari_scope_valid check (
 (role='officer' and nullif(trim(province),'') is not null and nullif(trim(district),'') is not null
 and nullif(trim(llg),'') is not null and (ward is null or length(trim(ward))>0))
 or role='admin' or (role='management' and province is null and district is null and llg is null and ward is null));
create or replace function public.awari_set_access(account_id uuid,access_role text,enabled boolean,scope jsonb) returns void language plpgsql security definer set search_path='' as $$
declare prev jsonb; changed jsonb;
begin
 lock table public.awari_staff in share row exclusive mode;
 if not awari_private.is_admin() or account_id=auth.uid() then raise exception 'Another administrator must change your access' using errcode='42501';end if;
 if access_role not in ('admin','officer','management') or access_role is null or enabled is null or not exists(select 1 from auth.users u where u.id=account_id and u.deleted_at is null and u.email_confirmed_at is not null) then raise exception 'Invalid account or group';end if;
 if access_role<>'officer' then scope:='{}';
 elsif scope->'all_wards'='true'::jsonb then scope:=scope-'ward';
 elsif nullif(trim(scope->>'ward'),'') is null then raise exception 'Choose a ward or explicitly grant the entire LLG';
 end if;
 select to_jsonb(s) into prev from public.awari_staff s where s.user_id=account_id;
 insert into public.awari_staff as s(user_id,role,active,province,district,llg,ward)
 values(account_id,access_role,enabled,trim(scope->>'province'),trim(scope->>'district'),trim(scope->>'llg'),trim(scope->>'ward'))
 on conflict(user_id) do update set role=excluded.role,active=excluded.active,province=excluded.province,district=excluded.district,llg=excluded.llg,ward=excluded.ward
 returning to_jsonb(s) into changed;
 insert into awari_private.access_history(actor,account,previous,current_access) values(auth.uid(),account_id,prev,changed);
end;$$;

alter policy awari_areas_read on public.awari_areas using ((EXISTS ( SELECT 1
   FROM awari_staff s
  WHERE ((s.user_id = ( SELECT auth.uid() AS uid)) AND s.active AND ((s.role = 'admin'::text) OR ((s.province = awari_areas.province) AND (s.district = awari_areas.district) AND (s.llg = awari_areas.llg) AND (s.role='officer' and (s.ward is null or s.ward = awari_areas.ward))))))));
alter policy awari_households_insert on public.awari_households with check (((created_by = ( SELECT auth.uid() AS uid)) AND (EXISTS ( SELECT 1
   FROM awari_staff s
  WHERE ((s.user_id = ( SELECT auth.uid() AS uid)) AND s.active AND ((s.role = 'admin'::text) OR ((s.province = awari_households.province) AND (s.district = awari_households.district) AND (s.llg = awari_households.llg) AND (s.role='officer' and (s.ward is null or s.ward = awari_households.ward)))))))));
alter policy awari_households_read on public.awari_households using ((EXISTS ( SELECT 1
   FROM awari_staff s
  WHERE ((s.user_id = ( SELECT auth.uid() AS uid)) AND s.active AND ((s.role = 'admin'::text) OR ((s.province = awari_households.province) AND (s.district = awari_households.district) AND (s.llg = awari_households.llg) AND (s.role='officer' and (s.ward is null or s.ward = awari_households.ward))))))));
alter policy awari_people_create on public.awari_people with check (((created_by = ( SELECT auth.uid() AS uid)) AND (EXISTS ( SELECT 1
   FROM awari_staff s
  WHERE ((s.user_id = ( SELECT auth.uid() AS uid)) AND s.active AND ((s.role = 'admin'::text) OR ((s.province = awari_people.province) AND (s.district = awari_people.district) AND (s.llg = awari_people.llg) AND (s.role='officer' and (s.ward is null or s.ward = awari_people.ward)))))))));
alter policy awari_people_read on public.awari_people using ((EXISTS ( SELECT 1
   FROM awari_staff s
  WHERE ((s.user_id = ( SELECT auth.uid() AS uid)) AND s.active AND ((s.role = 'admin'::text) OR ((s.province = awari_people.province) AND (s.district = awari_people.district) AND (s.llg = awari_people.llg) AND (s.role='officer' and (s.ward is null or s.ward = awari_people.ward))))))));
alter policy officer_correction on public.awari_people using (((removed_at IS NULL) AND (EXISTS ( SELECT 1
   FROM awari_staff s
  WHERE ((s.user_id = auth.uid()) AND s.active AND (s.role = 'officer'::text) AND ((s.province = awari_people.province) AND (s.district = awari_people.district) AND (s.llg = awari_people.llg) AND (s.role='officer' and (s.ward is null or s.ward = awari_people.ward)))))))) with check (((removed_at IS NULL) AND (EXISTS ( SELECT 1
   FROM awari_staff s
  WHERE ((s.user_id = auth.uid()) AND s.active AND (s.role = 'officer'::text) AND ((s.province = awari_people.province) AND (s.district = awari_people.district) AND (s.llg = awari_people.llg) AND (s.role='officer' and (s.ward is null or s.ward = awari_people.ward))))))));
notify pgrst,'reload schema';