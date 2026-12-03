-- Record assignment progress without depending on client-side upsert grants.
-- The function can only write a log for the authenticated student's own assignment.
begin;

create or replace function public.log_assignment_progress(
  _assignment_id uuid,
  _date date,
  _amount integer
)
returns public.assignment_logs
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  result public.assignment_logs;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated';
  end if;
  if _amount < 0 or _amount > 1000000 then
    raise exception 'invalid_amount';
  end if;
  if not exists (
    select 1
    from public.assignments
    where id = _assignment_id
      and student_id = auth.uid()
  ) then
    raise exception 'assignment_not_found';
  end if;

  insert into public.assignment_logs(user_id, assignment_id, date, amount)
  values (auth.uid(), _assignment_id, _date, _amount)
  on conflict (user_id, assignment_id, date)
  do update set amount = excluded.amount, updated_at = now()
  returning * into result;

  return result;
end;
$$;

revoke all on function public.log_assignment_progress(uuid, date, integer) from public;
grant execute on function public.log_assignment_progress(uuid, date, integer) to authenticated;

commit;
