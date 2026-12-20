-- Phone (Web Push) notifications, admin announcements, blessed-day greetings
-- and notifications for newly published sohbets and gatherings.
--
-- Pushes are sent by the Next.js server. It never holds a privileged database
-- key: it calls public.push_run with a dispatch secret whose SHA-256 hash is
-- stored in private.push_config (set once by the operator, never in git).

-- ---------------------------------------------------------------------------
-- Configuration (dispatch secret hash)
-- ---------------------------------------------------------------------------
create table if not exists private.push_config (
  id int primary key default 1 check (id = 1),
  secret_hash text not null check (secret_hash ~ '^[0-9a-f]{64}$'),
  updated_at timestamptz not null default now()
);
revoke all on private.push_config from public, anon, authenticated;

create or replace function private.push_secret_ok(_secret text)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(length(_secret) between 32 and 200, false) and exists (
    select 1 from private.push_config c
    where c.secret_hash = encode(sha256(convert_to(_secret, 'UTF8')), 'hex')
  );
$$;
revoke all on function private.push_secret_ok(text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Device subscriptions
-- ---------------------------------------------------------------------------
create table if not exists public.push_subscriptions (
  endpoint text primary key check (endpoint ~ '^https://' and length(endpoint) <= 1000),
  user_id uuid not null references public.profiles(id) on delete cascade,
  p256dh text not null check (length(p256dh) between 20 and 200),
  auth text not null check (length(auth) between 8 and 100),
  created_at timestamptz not null default now()
);
create index if not exists push_subscriptions_user_idx on public.push_subscriptions(user_id);
alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from anon, authenticated;
drop policy if exists push_subscriptions_own on public.push_subscriptions;
create policy push_subscriptions_own on public.push_subscriptions for select to authenticated
  using (user_id = (select auth.uid()));
grant select on public.push_subscriptions to authenticated;

create or replace function public.push_subscribe(_endpoint text, _p256dh text, _auth text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_user uuid := auth.uid();
begin
  if v_user is null then raise exception 'not allowed' using errcode = '42501'; end if;
  insert into public.push_subscriptions(endpoint, user_id, p256dh, auth)
  values (_endpoint, v_user, _p256dh, _auth)
  on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh,
    auth = excluded.auth, created_at = now();
  -- Keep at most 10 devices per member.
  delete from public.push_subscriptions s
  where s.user_id = v_user and s.endpoint in (
    select endpoint from public.push_subscriptions where user_id = v_user
    order by created_at desc offset 10
  );
end;
$$;

create or replace function public.push_unsubscribe(_endpoint text)
returns void language sql security definer set search_path = '' as $$
  delete from public.push_subscriptions where endpoint = _endpoint and user_id = auth.uid();
$$;

create or replace function public.push_test()
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not allowed' using errcode = '42501'; end if;
  perform private.notify(auth.uid(), 'test', 'Bildirimler açık',
    'Ahde Vefa bildirimleri bu cihaza ulaşıyor.', '/notifications');
end;
$$;
revoke all on function public.push_test() from public, anon;
grant execute on function public.push_test() to authenticated;

revoke all on function public.push_subscribe(text, text, text) from public, anon;
revoke all on function public.push_unsubscribe(text) from public, anon;
grant execute on function public.push_subscribe(text, text, text) to authenticated;
grant execute on function public.push_unsubscribe(text) to authenticated;

-- ---------------------------------------------------------------------------
-- Delivery bookkeeping on notifications
-- ---------------------------------------------------------------------------
alter table public.notifications add column if not exists push_sent_at timestamptz;
-- Existing notifications are never pushed retroactively.
update public.notifications set push_sent_at = created_at where push_sent_at is null;
create index if not exists notifications_push_pending_idx on public.notifications(created_at)
  where push_sent_at is null;

-- ---------------------------------------------------------------------------
-- Fan-out helper
-- ---------------------------------------------------------------------------
create or replace function private.notify_all(_kind text, _title text, _body text, _link text, _except uuid default null)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_count integer := 0;
begin
  for v_id in select p.id from public.profiles p
    where not coalesce(p.suspended, false) and p.id is distinct from _except
  loop
    perform private.notify(v_id, _kind, _title, _body, _link);
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;
revoke all on function private.notify_all(text, text, text, text, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Admin announcements
-- ---------------------------------------------------------------------------
create or replace function public.admin_broadcast(_title text, _body text, _link text default '')
returns integer language plpgsql security definer set search_path = '' as $$
declare v_count integer;
begin
  if not private.is_admin(auth.uid()) then raise exception 'not allowed' using errcode = '42501'; end if;
  if length(btrim(coalesce(_title, ''))) not between 1 and 120 or length(coalesce(_body, '')) > 500
     or (coalesce(_link, '') <> '' and coalesce(_link, '') !~ '^/[A-Za-z0-9/_?=&%-]*$') then
    raise exception 'invalid announcement' using errcode = '22023';
  end if;
  v_count := private.notify_all('announcement', btrim(_title), btrim(coalesce(_body, '')), coalesce(nullif(_link, ''), '/dergah'), null);
  insert into public.audit_logs(actor_id, action, target_id, details)
  values (auth.uid(), 'broadcast', null, jsonb_build_object('title', left(btrim(_title), 120), 'recipients', v_count));
  return v_count;
end;
$$;
revoke all on function public.admin_broadcast(text, text, text) from public, anon;
grant execute on function public.admin_broadcast(text, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Blessed days and nights (kandil, bayram, Ramazan …)
-- ---------------------------------------------------------------------------
create table if not exists public.special_days (
  id uuid primary key default gen_random_uuid(),
  day date not null,
  slot text not null check (slot in ('morning', 'evening')),
  title text not null check (length(btrim(title)) between 1 and 120),
  message text not null check (length(btrim(message)) between 1 and 500),
  enabled boolean not null default true,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  unique (day, title)
);
alter table public.special_days enable row level security;
revoke all on public.special_days from anon, authenticated;
drop policy if exists special_days_admin_read on public.special_days;
create policy special_days_admin_read on public.special_days for select to authenticated
  using (private.is_admin((select auth.uid())));
grant select on public.special_days to authenticated;

create or replace function public.admin_save_special_day(_id uuid, _day date, _slot text, _title text, _message text, _enabled boolean)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if not private.is_admin(auth.uid()) then raise exception 'not allowed' using errcode = '42501'; end if;
  if _id is null then
    insert into public.special_days(day, slot, title, message, enabled)
    values (_day, _slot, btrim(_title), btrim(_message), coalesce(_enabled, true))
    on conflict (day, title) do nothing
    returning id into v_id;
  else
    update public.special_days set day = _day, slot = _slot, title = btrim(_title), message = btrim(_message),
      enabled = coalesce(_enabled, true),
      -- Moving a greeting to a later date makes it sendable again.
      sent_at = case when _day > current_date then null else sent_at end
    where id = _id returning id into v_id;
  end if;
  return v_id;
end;
$$;

create or replace function public.admin_delete_special_day(_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin(auth.uid()) then raise exception 'not allowed' using errcode = '42501'; end if;
  delete from public.special_days where id = _id;
end;
$$;
revoke all on function public.admin_save_special_day(uuid, date, text, text, text, boolean) from public, anon;
revoke all on function public.admin_delete_special_day(uuid) from public, anon;
grant execute on function public.admin_save_special_day(uuid, date, text, text, text, boolean) to authenticated;
grant execute on function public.admin_delete_special_day(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- New sohbets and gatherings notify every member (preference: 'lesson')
-- ---------------------------------------------------------------------------
create or replace function private.on_lesson_published()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.is_published and (tg_op = 'INSERT' or not coalesce(old.is_published, false)) then
    perform private.notify_all('lesson', 'Yeni sohbet: ' || left(new.title, 100),
      'Sohbetler bölümünde sizi bekliyor.', '/conversations', new.teacher_id);
  end if;
  return new;
end;
$$;
drop trigger if exists lessons_notify_members on public.lessons;
create trigger lessons_notify_members after insert or update of is_published on public.lessons
  for each row execute function private.on_lesson_published();

create or replace function private.on_event_published()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.is_published and (tg_op = 'INSERT' or not coalesce(old.is_published, false)) then
    perform private.notify_all('lesson', 'Yeni buluşma: ' || left(new.title, 100),
      'Buluşmalar bölümünde ayrıntıları görebilirsiniz.', '/conversations', new.created_by);
  end if;
  return new;
end;
$$;
drop trigger if exists events_notify_members on public.events;
create trigger events_notify_members after insert or update of is_published on public.events
  for each row execute function private.on_event_published();

revoke all on function private.on_lesson_published() from public, anon, authenticated;
revoke all on function private.on_event_published() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Dispatcher entry point (called by the server with the dispatch secret)
-- ---------------------------------------------------------------------------
create or replace function public.push_run(_secret text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_local timestamp := now() at time zone 'Europe/Istanbul';
  v_day record;
  v_ids uuid[];
  v_out jsonb;
begin
  if not private.push_secret_ok(_secret) then raise exception 'not allowed' using errcode = '42501'; end if;

  -- Due greetings: morning ones from 07:00, evening (kandil) ones from 16:00, Turkey time.
  for v_day in
    select * from public.special_days d
    where d.enabled and d.sent_at is null and d.day = v_local::date
      and ((d.slot = 'morning' and extract(hour from v_local) >= 7) or (d.slot = 'evening' and extract(hour from v_local) >= 16))
    for update skip locked
  loop
    perform private.notify_all('special_day', v_day.title, v_day.message, '/dergah', null);
    update public.special_days set sent_at = now() where id = v_day.id;
  end loop;

  -- Stale notifications are never pushed late.
  update public.notifications set push_sent_at = now()
  where push_sent_at is null and created_at < now() - interval '1 day';

  select array_agg(id) into v_ids from (
    select n.id from public.notifications n where n.push_sent_at is null
    order by n.created_at limit 500 for update skip locked
  ) pending;
  if v_ids is null then return '[]'::jsonb; end if;

  update public.notifications set push_sent_at = now() where id = any(v_ids);

  select coalesce(jsonb_agg(jsonb_build_object(
    'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth,
    'title', n.title, 'body', n.body, 'link', n.link, 'tag', n.kind, 'id', n.id
  )), '[]'::jsonb) into v_out
  from public.notifications n join public.push_subscriptions s on s.user_id = n.user_id
  where n.id = any(v_ids);
  return v_out;
end;
$$;

create or replace function public.push_remove_endpoint(_secret text, _endpoint text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.push_secret_ok(_secret) then raise exception 'not allowed' using errcode = '42501'; end if;
  delete from public.push_subscriptions where endpoint = _endpoint;
end;
$$;

-- The server calls these without a member session; the secret is the guard.
revoke all on function public.push_run(text) from public;
revoke all on function public.push_remove_endpoint(text, text) from public;
grant execute on function public.push_run(text) to anon, authenticated;
grant execute on function public.push_remove_endpoint(text, text) to anon, authenticated;

-- Advisor finding: this RPC needs a member session.
revoke execute on function public.move_assignment_schedule(uuid, text, time) from anon;
