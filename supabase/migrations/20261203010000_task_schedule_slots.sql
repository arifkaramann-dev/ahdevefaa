-- User-controlled daily task scheduling for personal routines and teacher assignments.
begin;

alter table public.routines
  add column if not exists scheduled_time time;

alter table public.assignments
  add column if not exists prayer_slot text not null default 'none',
  add column if not exists scheduled_time time;

do $$
begin
  if not exists (select 1 from pg_constraint where conrelid = 'public.assignments'::regclass and conname = 'assignments_prayer_slot_check') then
    alter table public.assignments add constraint assignments_prayer_slot_check
      check (prayer_slot in ('none','Sabah','Öğle','İkindi','Akşam','Yatsı'));
  end if;
end $$;

create index if not exists assignments_student_schedule_idx
  on public.assignments(student_id, prayer_slot, scheduled_time, start_date, due_date);

-- Students may move only the schedule of their own teacher assignments.
-- Other assignment fields remain teacher-controlled through the API and RLS.
create or replace function public.move_assignment_schedule(
  _assignment_id uuid,
  _prayer_slot text,
  _scheduled_time time
)
returns public.assignments
language plpgsql
security definer
set search_path = public
as $$
declare
  result public.assignments;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated';
  end if;
  if _prayer_slot not in ('none','Sabah','Öğle','İkindi','Akşam','Yatsı') then
    raise exception 'invalid_prayer_slot';
  end if;
  update public.assignments
  set prayer_slot = _prayer_slot,
      scheduled_time = _scheduled_time,
      updated_at = now()
  where id = _assignment_id
    and student_id = auth.uid()
  returning * into result;
  if result.id is null then
    raise exception 'assignment_not_found';
  end if;
  return result;
end;
$$;

grant execute on function public.move_assignment_schedule(uuid,text,time) to authenticated;
commit;
