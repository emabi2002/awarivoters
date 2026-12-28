-- Pilot restriction: exactly one active administrator, no officer assignments.
alter table public.awari_staff
  add constraint awari_admin_only_pilot check (role = 'admin');
create unique index awari_single_active_staff_pilot
  on public.awari_staff ((1)) where active;
