-- Paginated, human-review comparison. RLS on both sources remains in force.
create or replace function public.awari_compare_snapshot(
  selected_snapshot uuid, page_limit integer default 100, page_offset integer default 0
)
returns table (
  person_id uuid, full_name text, province text, district text, llg text,
  ward text, match_count bigint, roll_row_id bigint, result text
)
language sql stable security invoker set search_path = ''
as $$
  select p.id, p.full_name, p.province, p.district, p.llg, p.ward,
    (select count(*) from public.awari_roll_rows r
     where r.snapshot_id = selected_snapshot
       and lower(btrim(r.full_name)) = lower(btrim(p.full_name))
       and r.province = p.province and r.district = p.district
       and r.llg = p.llg and r.ward = p.ward) as match_count,
    (select min(r.id) from public.awari_roll_rows r
     where r.snapshot_id = selected_snapshot
       and lower(btrim(r.full_name)) = lower(btrim(p.full_name))
       and r.province = p.province and r.district = p.district
       and r.llg = p.llg and r.ward = p.ward) as roll_row_id,
    case when exists (
      select 1 from public.awari_roll_rows r
      where r.snapshot_id = selected_snapshot
        and lower(btrim(r.full_name)) = lower(btrim(p.full_name))
        and r.province = p.province and r.district = p.district
        and r.llg = p.llg and r.ward = p.ward
    ) then 'possible_match' else 'not_found_in_snapshot' end as result
  from public.awari_people p
  where exists (select 1 from public.awari_roll_snapshots s
                where s.id = selected_snapshot and s.state = 'ready')
  order by p.created_at desc, p.id
  limit least(greatest(page_limit,1),200)
  offset greatest(page_offset,0);
$$;
revoke all on function public.awari_compare_snapshot(uuid,integer,integer) from public, anon;
grant execute on function public.awari_compare_snapshot(uuid,integer,integer) to authenticated;

create or replace function public.awari_roll_area_counts(selected_snapshot uuid)
returns table(province text,district text,llg text,ward text,roll_count bigint)
language sql stable security invoker set search_path = ''
as $$
  select r.province,r.district,r.llg,r.ward,count(*)
  from public.awari_roll_rows r
  join public.awari_roll_snapshots s on s.id = r.snapshot_id and s.state = 'ready'
  where r.snapshot_id = selected_snapshot
  group by r.province,r.district,r.llg,r.ward
  order by r.province,r.district,r.llg,r.ward;
$$;
revoke all on function public.awari_roll_area_counts(uuid) from public, anon;
grant execute on function public.awari_roll_area_counts(uuid) to authenticated;
