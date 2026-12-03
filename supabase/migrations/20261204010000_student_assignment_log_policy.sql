-- A student may record progress for an assignment addressed to their account.
-- The assignment itself remains teacher-controlled; this only replaces the
-- overly strict active-link dependency on assignment_logs writes.
begin;

drop policy if exists assignment_logs_owner_all on public.assignment_logs;

drop policy if exists assignment_logs_student_owner_all on public.assignment_logs;
create policy assignment_logs_student_owner_all on public.assignment_logs
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1
      from public.assignments a
      where a.id = assignment_logs.assignment_id
        and a.student_id = (select auth.uid())
    )
  );

commit;
