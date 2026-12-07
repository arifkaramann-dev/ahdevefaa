-- Practice records remain private until the dervish explicitly shares the
-- relevant section with the active teacher.
begin;

alter table public.privacy_permissions
  drop constraint if exists privacy_permissions_module_check;

alter table public.privacy_permissions
  add constraint privacy_permissions_module_check
  check (module in ('dreams','mood_entries','self_reflections','prayer_entries','worship_entries','wirds'));

create or replace function private.valid_permission_target(
  _owner_id uuid,
  _teacher_id uuid,
  _module text,
  _record_id uuid
)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.has_role(_owner_id, 'dervish')
     or not private.is_active_teacher_link(_owner_id, _teacher_id) then
    return false;
  end if;
  if _record_id is null then
    return true;
  end if;
  if _module = 'dreams' then
    return exists(select 1 from public.dreams d where d.id = _record_id and d.user_id = _owner_id);
  elsif _module = 'mood_entries' then
    return exists(select 1 from public.mood_entries m where m.id = _record_id and m.user_id = _owner_id);
  elsif _module = 'self_reflections' then
    return exists(select 1 from public.self_reflections r where r.id = _record_id and r.user_id = _owner_id);
  elsif _module = 'prayer_entries' then
    return exists(select 1 from public.prayer_entries p where p.id = _record_id and p.user_id = _owner_id);
  elsif _module = 'worship_entries' then
    return exists(select 1 from public.worship_entries w where w.id = _record_id and w.user_id = _owner_id);
  elsif _module = 'wirds' then
    return exists(select 1 from public.wirds w where w.id = _record_id and w.user_id = _owner_id);
  end if;
  return false;
end;
$$;

drop policy if exists prayer_entries_teacher_read on public.prayer_entries;
create policy prayer_entries_teacher_read on public.prayer_entries
  for select to authenticated
  using (private.can_teacher_read_record(user_id, 'prayer_entries', id));

drop policy if exists worship_entries_teacher_read on public.worship_entries;
create policy worship_entries_teacher_read on public.worship_entries
  for select to authenticated
  using (private.can_teacher_read_record(user_id, 'worship_entries', id));

drop policy if exists wirds_teacher_read on public.wirds;
create policy wirds_teacher_read on public.wirds
  for select to authenticated
  using (private.can_teacher_read_record(user_id, 'wirds', id));

drop policy if exists wird_logs_teacher_read on public.wird_logs;
create policy wird_logs_teacher_read on public.wird_logs
  for select to authenticated
  using (private.can_teacher_read_record(user_id, 'wirds', wird_id));

commit;
