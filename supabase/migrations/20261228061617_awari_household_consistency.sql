-- Keep a linked household consistent with the person's recorded location.
create or replace function public.awari_check_household()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if new.household_id is not null and not exists (
    select 1 from public.awari_households h
    where h.id = new.household_id
      and h.household_ref = new.household_ref
      and h.province = new.province
      and h.district = new.district
      and h.llg = new.llg
      and h.ward = new.ward
      and h.village = new.village
  ) then
    raise exception 'Linked household reference and location must match the registration';
  end if;
  return new;
end;
$$;
drop trigger awari_people_household_check on public.awari_people;
create trigger awari_people_household_check
before insert or update of household_id, household_ref, province, district, llg, ward, village
on public.awari_people
for each row execute function public.awari_check_household();
