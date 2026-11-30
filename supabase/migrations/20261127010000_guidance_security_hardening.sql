-- Ahde Vefa guidance security hardening. Apply after 20261126010000_guidance_core.sql.
begin;

-- A student may see their own application; the addressed approved teacher may also see it.
drop policy if exists teacher_applications_select_student on public.teacher_applications;
drop policy if exists teacher_applications_select_participant on public.teacher_applications;
create policy teacher_applications_select_participant on public.teacher_applications
  for select to authenticated
  using (
    student_id = (select auth.uid())
    or (
      teacher_id = (select auth.uid())
      and exists (select 1 from public.teachers t where t.id = (select auth.uid()) and t.approved = true)
    )
  );

-- Harden both directions of the connection RPC.
create or replace function public.apply_teacher(_teacher_id uuid,_message text)
returns jsonb language plpgsql security definer
set search_path=public,pg_catalog as $$
declare x public.teacher_applications;
begin
  if auth.uid() is null
    or exists(select 1 from public.profiles where id=auth.uid() and suspended)
    or _teacher_id = auth.uid()
    or not exists(select 1 from public.teachers where id=_teacher_id and approved=true)
  then raise exception 'not allowed'; end if;
  insert into public.teacher_applications(student_id,teacher_id,message)
  values(auth.uid(),_teacher_id,left(coalesce(_message,''),2000)) returning * into x;
  return to_jsonb(x);
end $$;

create or replace function public.decide_teacher_application(_application_id uuid,_approve boolean)
returns jsonb language plpgsql security definer
set search_path=public,pg_catalog as $$
declare a public.teacher_applications;
begin
  select * into a from public.teacher_applications where id=_application_id for update;
  if a.id is null
    or a.teacher_id<>auth.uid()
    or not exists(select 1 from public.teachers where id=auth.uid() and approved=true)
    or exists(select 1 from public.profiles where id=a.student_id and suspended=true)
  then raise exception 'not allowed'; end if;
  if a.status<>'pending' then raise exception 'already decided'; end if;
  update public.teacher_applications
    set status=case when _approve then 'approved' else 'rejected' end, decided_at=now()
    where id=a.id;
  if _approve then
    insert into public.teacher_students(teacher_id,student_id)
      values(auth.uid(),a.student_id)
      on conflict(teacher_id,student_id) do update set active=true,ended_at=null;
    update public.roles set role='dervish',updated_at=now()
      where user_id=a.student_id and role='member';
  end if;
  return jsonb_build_object('id',a.id,'approved',_approve);
end $$;

-- The target student cannot be changed to someone outside the teacher's active connections.
drop policy if exists assignments_teacher_update on public.assignments;
create policy assignments_teacher_update on public.assignments for update to authenticated
  using (teacher_id=(select auth.uid()))
  with check (
    teacher_id=(select auth.uid())
    and exists(select 1 from public.teacher_students ts
      where ts.teacher_id=(select auth.uid()) and ts.student_id=assignments.student_id and ts.active=true)
  );

-- Every teacher-side check-in/note path must remain inside an active connection.
drop policy if exists teacher_checkins_teacher_all on public.teacher_checkins;
create policy teacher_checkins_teacher_all on public.teacher_checkins for all to authenticated
  using (teacher_id=(select auth.uid()) and exists(select 1 from public.teacher_students ts where ts.teacher_id=(select auth.uid()) and ts.student_id=teacher_checkins.student_id and ts.active=true))
  with check (teacher_id=(select auth.uid()) and exists(select 1 from public.teacher_students ts where ts.teacher_id=(select auth.uid()) and ts.student_id=teacher_checkins.student_id and ts.active=true));

grant select on public.teacher_applications to authenticated;

grant execute on function public.apply_teacher(uuid,text) to authenticated;
grant execute on function public.decide_teacher_application(uuid,boolean) to authenticated;

commit;
