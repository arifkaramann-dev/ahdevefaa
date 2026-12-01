-- Teacher guidance tracking: typed assignments and read-only progress for active connections.
begin;

alter table public.assignments
  add column if not exists assignment_type text not null default 'general';

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.assignments'::regclass
      and conname = 'assignments_assignment_type_check'
  ) then
    alter table public.assignments
      add constraint assignments_assignment_type_check
      check (assignment_type in ('general','wird','nafile','lesson'));
  end if;
end $$;

-- Existing rows keep the neutral general type. The teacher may read progress only
-- across an active teacher-student connection; the owner policies remain intact.
drop policy if exists prayer_entries_teacher_read on public.prayer_entries;
create policy prayer_entries_teacher_read on public.prayer_entries
  for select to authenticated
  using (exists (
    select 1 from public.teacher_students ts
    where ts.teacher_id = (select auth.uid())
      and ts.student_id = prayer_entries.user_id
      and ts.active = true
  ));

drop policy if exists worship_entries_teacher_read on public.worship_entries;
create policy worship_entries_teacher_read on public.worship_entries
  for select to authenticated
  using (exists (
    select 1 from public.teacher_students ts
    where ts.teacher_id = (select auth.uid())
      and ts.student_id = worship_entries.user_id
      and ts.active = true
  ));

drop policy if exists wirds_teacher_read on public.wirds;
create policy wirds_teacher_read on public.wirds
  for select to authenticated
  using (exists (
    select 1 from public.teacher_students ts
    where ts.teacher_id = (select auth.uid())
      and ts.student_id = wirds.user_id
      and ts.active = true
  ));

drop policy if exists wird_logs_teacher_read on public.wird_logs;
create policy wird_logs_teacher_read on public.wird_logs
  for select to authenticated
  using (exists (
    select 1 from public.teacher_students ts
    where ts.teacher_id = (select auth.uid())
      and ts.student_id = wird_logs.user_id
      and ts.active = true
  ));

drop policy if exists assignment_logs_teacher_read on public.assignment_logs;
create policy assignment_logs_teacher_read on public.assignment_logs
  for select to authenticated
  using (exists (
    select 1
    from public.assignments a
    join public.teacher_students ts on ts.teacher_id = a.teacher_id and ts.student_id = a.student_id and ts.active = true
    where a.id = assignment_logs.assignment_id
      and a.teacher_id = (select auth.uid())
  ));

grant select on public.prayer_entries to authenticated;
grant select on public.worship_entries to authenticated;
grant select on public.wirds to authenticated;
grant select on public.wird_logs to authenticated;
grant select on public.assignments to authenticated;
grant insert, update on public.assignments to authenticated;

commit;
