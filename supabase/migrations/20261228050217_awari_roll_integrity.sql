alter table public.awari_roll_snapshots
  add column expected_rows integer not null default 0 check (expected_rows >= 0);
create or replace function public.awari_validate_snapshot_publish()
returns trigger language plpgsql set search_path = ''
as $$
declare actual_rows bigint;
begin
  if old.state = 'ready' and new.state <> 'ready' then
    raise exception 'A published snapshot is immutable';
  end if;
  if new.state = 'ready' and old.state <> 'ready' then
    select count(*) into actual_rows from public.awari_roll_rows r where r.snapshot_id = new.id;
    if new.expected_rows = 0 or actual_rows <> new.expected_rows then
      raise exception 'Snapshot has % rows; expected %', actual_rows, new.expected_rows;
    end if;
  end if;
  return new;
end;
$$;
create trigger awari_snapshot_publish_check
before update of state on public.awari_roll_snapshots
for each row execute function public.awari_validate_snapshot_publish();
