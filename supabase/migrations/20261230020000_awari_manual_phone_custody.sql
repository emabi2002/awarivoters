create table public.awari_custody (
 id uuid primary key default gen_random_uuid(),
 asset text not null check(char_length(btrim(asset)) between 1 and 64),
 officer text not null check(char_length(btrim(officer)) between 1 and 100),
 login_id text not null check(char_length(btrim(login_id)) between 1 and 254),
 device_id uuid references public.awari_devices(id),
 issued_at timestamptz not null default now(),
 issued_by uuid not null default auth.uid() references auth.users(id),
 returned_at timestamptz
);
create unique index awari_custody_asset on public.awari_custody(lower(btrim(asset))) where returned_at is null;
create unique index awari_custody_device on public.awari_custody(device_id) where returned_at is null;
alter table public.awari_custody enable row level security;
revoke all on public.awari_custody from public, anon, authenticated;
grant select,insert(asset,officer,login_id,device_id),update(returned_at) on public.awari_custody to authenticated;
create policy custody_read on public.awari_custody for select to authenticated using ((select awari_private.is_admin()));
create policy custody_issue on public.awari_custody for insert to authenticated with check ((select awari_private.is_admin()) and issued_by=(select auth.uid()) and returned_at is null);
create policy custody_return on public.awari_custody for update to authenticated using ((select awari_private.is_admin()) and returned_at is null) with check ((select awari_private.is_admin()) and returned_at is not null);
notify pgrst,'reload schema';