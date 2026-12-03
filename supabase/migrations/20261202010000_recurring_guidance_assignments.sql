-- Recurring teacher assignments: date window, cadence, total goal and a human-readable unit.
begin;

alter table public.assignments
  add column if not exists start_date date not null default current_date,
  add column if not exists cadence text not null default 'daily',
  add column if not exists unit text not null default 'adet',
  add column if not exists total_target integer;

-- Existing assignments predate start_date. For old rows whose due_date is
-- already in the past, keep the due date and backfill start_date to that same
-- day so the new date-window constraint can be added without deleting data.
update public.assignments
set start_date = due_date
where due_date is not null
  and due_date < start_date;

do $$
begin
  if not exists (select 1 from pg_constraint where conrelid = 'public.assignments'::regclass and conname = 'assignments_cadence_check') then
    alter table public.assignments add constraint assignments_cadence_check check (cadence in ('daily','once'));
  end if;
  if not exists (select 1 from pg_constraint where conrelid = 'public.assignments'::regclass and conname = 'assignments_dates_check') then
    alter table public.assignments add constraint assignments_dates_check check (due_date is null or due_date >= start_date);
  end if;
  if not exists (select 1 from pg_constraint where conrelid = 'public.assignments'::regclass and conname = 'assignments_unit_check') then
    alter table public.assignments add constraint assignments_unit_check check (char_length(unit) between 1 and 40);
  end if;
  if not exists (select 1 from pg_constraint where conrelid = 'public.assignments'::regclass and conname = 'assignments_total_target_check') then
    alter table public.assignments add constraint assignments_total_target_check check (total_target is null or total_target between 1 and 1000000);
  end if;
end $$;

create index if not exists assignments_student_active_idx on public.assignments(student_id, start_date, due_date, cadence);
grant select, insert, update, delete on public.assignments to authenticated;
commit;
