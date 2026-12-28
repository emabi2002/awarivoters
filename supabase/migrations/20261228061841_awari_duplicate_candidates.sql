-- Indexed exact-name candidate lookup within the caller's visible ward.
create index awari_people_duplicate_lookup
on public.awari_people (province, district, llg, ward, lower(btrim(full_name)));
create or replace function public.awari_duplicate_candidates(
  candidate_name text,
  candidate_province text,
  candidate_district text,
  candidate_llg text,
  candidate_ward text
)
returns table(id uuid, full_name text, village text, household_ref text, created_at timestamptz)
language sql stable security invoker set search_path = ''
as $$
  select p.id,p.full_name,p.village,p.household_ref,p.created_at
  from public.awari_people p
  where length(btrim(candidate_name)) between 2 and 160
    and p.province = candidate_province
    and p.district = candidate_district
    and p.llg = candidate_llg
    and p.ward = candidate_ward
    and lower(btrim(p.full_name)) = lower(btrim(candidate_name))
  order by p.created_at desc
  limit 20;
$$;
revoke all on function public.awari_duplicate_candidates(text,text,text,text,text) from public, anon;
grant execute on function public.awari_duplicate_candidates(text,text,text,text,text) to authenticated;
