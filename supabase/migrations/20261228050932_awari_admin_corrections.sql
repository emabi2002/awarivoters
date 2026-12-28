-- Administrator corrections with immutable audit metadata.
grant update (full_name,phone,province,district,llg,ward,village,household_ref,household_id,roll_assistance)
on public.awari_people to authenticated;

create policy awari_people_admin_correct on public.awari_people
for update to authenticated using (awari_private.is_admin())
with check (awari_private.is_admin());

create or replace function public.awari_guard_person_update()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if old.photo_path is not null and new.photo_path is distinct from old.photo_path then
    raise exception 'Existing photo cannot be replaced through this workflow';
  end if;
  if not awari_private.is_admin()
     and (to_jsonb(new) - 'photo_path') is distinct from (to_jsonb(old) - 'photo_path') then
    raise exception 'Only an administrator may correct registration fields';
  end if;
  return new;
end;
$$;
create trigger awari_people_update_guard
before update on public.awari_people
for each row execute function public.awari_guard_person_update();

alter table public.awari_audit drop constraint awari_audit_event_check;
alter table public.awari_audit add constraint awari_audit_event_check
check (event in ('record_created','record_corrected','photo_attached','review_created','review_resolved'));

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
  elsif new is distinct from old then
    insert into public.awari_audit(person_id, actor_id, event)
    values (new.id, auth.uid(), 'record_corrected');
  end if;
  return new;
end;
$$;
drop trigger awari_people_audit on public.awari_people;
create trigger awari_people_audit
after insert or update on public.awari_people
for each row execute function awari_private.record_audit();
