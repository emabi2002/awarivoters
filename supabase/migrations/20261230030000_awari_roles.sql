alter table public.awari_staff drop constraint awari_admin_only_pilot,drop constraint awari_staff_role_check,drop constraint officer_has_area;
alter table public.awari_staff add constraint awari_role_valid check(role in ('admin','officer','management')),
 add constraint awari_scope_valid check(
 (role='officer' and province is not null and district is not null and llg is not null and ward is not null and least(length(trim(province)),length(trim(district)),length(trim(llg)),length(trim(ward)))>0)
 or role='admin' or (role='management' and province is null and district is null and llg is null and ward is null));
create table awari_private.access_history(
 changed_at timestamptz default now(), actor uuid not null, account uuid not null, previous jsonb, current_access jsonb
);
revoke all on awari_private.access_history from public,anon,authenticated;
drop policy awari_staff_admin_insert on public.awari_staff;
drop policy awari_staff_admin_update on public.awari_staff;
revoke insert,update,delete on public.awari_staff from authenticated,anon;
create function public.awari_users() returns table(uid uuid,email text,access_role text,enabled boolean,province text,district text,llg text,ward text) language plpgsql stable security definer set search_path='' as $$
begin
 if not awari_private.is_admin() then raise exception 'Administrator required' using errcode='42501'; end if;
 return query select u.id,u.email::text,s.role::text,coalesce(s.active,false),s.province::text,s.district::text,s.llg::text,s.ward::text
 from auth.users u left join public.awari_staff s on s.user_id=u.id where u.deleted_at is null and u.email_confirmed_at is not null order by u.email;
end;$$;
create function public.awari_set_access(account_id uuid,access_role text,enabled boolean,scope jsonb) returns void language plpgsql security definer set search_path='' as $$
declare prev jsonb; changed jsonb;
begin
 lock table public.awari_staff in share row exclusive mode;
 if not awari_private.is_admin() or account_id=auth.uid() then raise exception 'Another administrator must change your access' using errcode='42501';end if;
 if access_role not in ('admin','officer','management') or access_role is null or enabled is null or not exists(select 1 from auth.users u where u.id=account_id and u.deleted_at is null and u.email_confirmed_at is not null) then raise exception 'Invalid account or group';end if;
 if access_role<>'officer' then scope:='{}';end if;
 select to_jsonb(s) into prev from public.awari_staff s where s.user_id=account_id;
 insert into public.awari_staff as s(user_id,role,active,province,district,llg,ward)
 values(account_id,access_role,enabled,trim(scope->>'province'),trim(scope->>'district'),trim(scope->>'llg'),trim(scope->>'ward'))
 on conflict(user_id) do update set role=excluded.role,active=excluded.active,province=excluded.province,district=excluded.district,llg=excluded.llg,ward=excluded.ward
 returning to_jsonb(s) into changed;
 insert into awari_private.access_history(actor,account,previous,current_access) values(auth.uid(),account_id,prev,changed);
end;$$;
alter table public.awari_people add column removed_at timestamptz;
revoke delete on public.awari_people, public.awari_households from public,anon,authenticated;
create policy visible_people on public.awari_people as restrictive for select to authenticated using (removed_at is null);
create policy active_people_insert on public.awari_people as restrictive for insert to authenticated with check (removed_at is null);
drop policy awari_people_attach_photo on public.awari_people;
create policy officer_correction on public.awari_people for update to authenticated
 using(removed_at is null and exists(select 1 from public.awari_staff s where s.user_id=auth.uid() and s.active and s.role='officer' and (s.province,s.district,s.llg,s.ward)=(awari_people.province,awari_people.district,awari_people.llg,awari_people.ward)))
 with check(removed_at is null and exists(select 1 from public.awari_staff s where s.user_id=auth.uid() and s.active and s.role='officer' and (s.province,s.district,s.llg,s.ward)=(awari_people.province,awari_people.district,awari_people.llg,awari_people.ward)));
create or replace function public.awari_guard_person_update() returns trigger language plpgsql set search_path='' as $$
begin
 if old.photo_path is not null and new.photo_path is distinct from old.photo_path then raise exception 'Existing photo cannot be replaced'; end if;
 if not awari_private.is_admin() then
  if (to_jsonb(new)-array['full_name','phone','village','household_ref','household_id','roll_assistance','photo_path']) is distinct from
     (to_jsonb(old)-array['full_name','phone','village','household_ref','household_id','roll_assistance','photo_path']) then raise exception 'Protected registration fields'; end if;
  if new.photo_path is distinct from old.photo_path and (old.created_by<>auth.uid() or old.consent_photo_at is null) then raise exception 'Consent and original officer required';end if;
 end if;
 return new;
end;$$;
create policy admin_snapshot_only on public.awari_roll_snapshots as restrictive for select to authenticated using(awari_private.is_admin());
create policy admin_roll_only on public.awari_roll_rows as restrictive for select to authenticated using(awari_private.is_admin());
create function public.awari_dashboard_totals() returns jsonb language plpgsql security definer stable set search_path='' as $$
begin
 if not exists(select 1 from public.awari_staff where user_id=auth.uid() and active and role in ('admin','management')) then raise exception 'Access denied' using errcode='42501'; end if;
 return (select coalesce(jsonb_agg(to_jsonb(g)),'[]'::jsonb) from
 (select province,district,llg,ward,count(*) as total from public.awari_people where removed_at is null group by province,district,llg,ward) g);
end;$$;
create function public.awari_recycle(person uuid,remove_record boolean) returns void language plpgsql security definer set search_path='' as $$
begin
 if not awari_private.is_admin() then raise exception 'Administrator required' using errcode='42501';end if;
 update public.awari_people set removed_at=case when remove_record then now() else null end where id=person and (removed_at is null)=remove_record;
 if not found then raise exception 'Record status changed. Refresh the list.';end if;
end;$$;
create function public.awari_removed() returns table(id uuid,full_name text,ward text,removed_at timestamptz) language plpgsql security definer stable set search_path='' as $$
begin
 if not awari_private.is_admin() then raise exception 'Administrator required' using errcode='42501';end if;
 return query select p.id,p.full_name::text,p.ward::text,p.removed_at from public.awari_people p where p.removed_at is not null order by p.removed_at desc;
end;$$;
revoke all on function public.awari_users() from public,anon;
grant execute on function public.awari_users() to authenticated;
revoke all on function public.awari_set_access(uuid,text,boolean,jsonb) from public,anon;
grant execute on function public.awari_set_access(uuid,text,boolean,jsonb) to authenticated;
revoke all on function public.awari_dashboard_totals() from public,anon;
grant execute on function public.awari_dashboard_totals() to authenticated;
revoke all on function public.awari_recycle(uuid,boolean) from public,anon;
grant execute on function public.awari_recycle(uuid,boolean) to authenticated;
revoke all on function public.awari_removed() from public,anon;
grant execute on function public.awari_removed() to authenticated;
notify pgrst,'reload schema';
create function awari_private.credit_officer() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if exists(select 1 from public.awari_staff where user_id=auth.uid() and role='officer' and active) then
   select a.id into new.assignment_id from public.awari_assignments a
   join public.awari_custody c on c.device_id=a.device_id and c.returned_at is null
   join auth.users u on u.id=auth.uid() and lower(u.email)=lower(trim(c.login_id))
   where a.active and lower(trim(a.officer))=lower(trim(c.officer))
     and (a.province,a.district,a.llg,a.ward)=(new.province,new.district,new.llg,new.ward)
   limit 1;
 end if;
 return new;
end;$$;
revoke all on function awari_private.credit_officer() from public,anon,authenticated;
create trigger awari_credit_officer before insert on public.awari_people for each row execute function awari_private.credit_officer();
