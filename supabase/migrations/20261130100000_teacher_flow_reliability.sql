-- Teacher flow reliability fixes. Apply after 20261129100000_weekly_review_period.sql.
begin;

-- RLS policies do not grant table privileges. Admin and users must be able to
-- read their own request; the policy still limits which rows are visible.
grant select on public.teacher_requests to authenticated;
drop policy if exists teacher_requests_owner on public.teacher_requests;
create policy teacher_requests_owner on public.teacher_requests
  for select to authenticated
  using (user_id = (select auth.uid()) or exists (
    select 1 from public.roles where user_id = (select auth.uid()) and role = 'admin'
  ));

-- Keep the RPC contract safe even when the hardening migration is applied out
-- of order or an older function body is still present in the database.
create or replace function public.apply_as_teacher(_bio text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  x public.teacher_requests;
begin
  if auth.uid() is null then
    raise exception 'auth required';
  end if;
  if exists (select 1 from public.profiles where id = auth.uid() and suspended) then
    raise exception 'suspended user';
  end if;
  insert into public.teacher_requests(user_id, bio)
  values (auth.uid(), left(coalesce(_bio, ''), 2000))
  on conflict (user_id) do update
    set bio = excluded.bio,
        status = 'pending',
        decided_at = null
  returning * into x;
  return to_jsonb(x);
end;
$$;

create or replace function public.apply_teacher(_teacher_id uuid, _message text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  x public.teacher_applications;
begin
  if auth.uid() is null then raise exception 'auth required'; end if;
  if exists (select 1 from public.profiles where id = auth.uid() and suspended) then raise exception 'suspended user'; end if;
  if _teacher_id = auth.uid() then raise exception 'self application'; end if;
  if not exists (select 1 from public.teachers where id = _teacher_id and approved) then raise exception 'teacher not approved'; end if;
  if exists (select 1 from public.teacher_students where student_id = auth.uid() and active) then raise exception 'active teacher connection exists'; end if;
  insert into public.teacher_applications(student_id, teacher_id, message)
  values (auth.uid(), _teacher_id, left(coalesce(_message, ''), 1000))
  returning * into x;
  return to_jsonb(x);
exception
  when unique_violation then
    raise exception 'pending application exists';
end;
$$;

create or replace function public.approve_teacher(_request_id uuid, _approve boolean)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  x public.teacher_requests;
begin
  if not exists (select 1 from public.roles where user_id = auth.uid() and role = 'admin') then raise exception 'not allowed'; end if;
  select * into x from public.teacher_requests where id = _request_id for update;
  if x.id is null then raise exception 'not found'; end if;
  if x.status <> 'pending' then raise exception 'request already decided'; end if;
  update public.teacher_requests
    set status = case when _approve then 'approved' else 'rejected' end,
        decided_at = now()
    where id = x.id;
  if _approve then
    insert into public.teachers(id, display_name, bio, approved)
    select x.user_id, p.full_name, x.bio, true
    from public.profiles p
    where p.id = x.user_id
    on conflict (id) do update set display_name = excluded.display_name, bio = excluded.bio, approved = true;
    update public.roles set role = 'teacher', updated_at = now() where user_id = x.user_id;
  end if;
  return jsonb_build_object('id', x.id, 'approved', _approve);
end;
$$;

revoke all on function public.apply_as_teacher(text) from public;
grant execute on function public.apply_as_teacher(text) to authenticated;
revoke all on function public.apply_teacher(uuid, text) from public;
grant execute on function public.apply_teacher(uuid, text) to authenticated;
revoke all on function public.approve_teacher(uuid, boolean) from public;
grant execute on function public.approve_teacher(uuid, boolean) to authenticated;

commit;
