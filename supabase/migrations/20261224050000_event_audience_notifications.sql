-- Hanımlara ya da beylere özel buluşma yalnızca o tarafa duyurulur.
create or replace function private.on_event_published()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if new.is_published and (tg_op = 'INSERT' or not coalesce(old.is_published, false)) then
    insert into private.published_notices(content_id) values (new.id) on conflict do nothing;
    if found then
      for v_id in select p.id from public.profiles p
        where not coalesce(p.suspended, false) and p.id is distinct from new.created_by
          and p.gender = new.audience
      loop
        perform private.notify(v_id, 'lesson', 'Yeni buluşma: ' || left(new.title, 100),
          'Ayrıntılar Buluşmalar bölümünde.', '/events');
      end loop;
    end if;
  end if;
  return new;
end;
$$;
revoke all on function private.on_event_published() from public, anon, authenticated;

-- Buluşmalar hanımlara ya da beylere açılır; ortak buluşma yoktur.
alter table public.events alter column audience drop default;
alter table public.events drop constraint if exists events_audience_check;
alter table public.events add constraint events_audience_check check (audience in ('kadin', 'erkek'));
drop policy if exists events_public_read on public.events;
