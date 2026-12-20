-- Ahde Vefa: friendships, peer messaging and group conversations ("halka").
--
-- Who may message whom (private.can_message_user):
--   * an active teacher <-> dervish link,
--   * an accepted friendship,
--   * two dervishes of the same active teacher,
-- and never when either side has blocked the other.
-- Group conversations accept messages from any current member.

begin;

-- ---------------------------------------------------------------------------
-- Friendships
-- ---------------------------------------------------------------------------
create table if not exists public.friendships (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles(id) on delete cascade,
  addressee_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  check (requester_id <> addressee_id)
);
create unique index if not exists friendships_pair_idx
  on public.friendships (least(requester_id, addressee_id), greatest(requester_id, addressee_id));
create index if not exists friendships_addressee_idx on public.friendships (addressee_id, status);

alter table public.friendships enable row level security;
drop policy if exists friendships_participant_read on public.friendships;
create policy friendships_participant_read on public.friendships for select to authenticated
  using (requester_id = (select auth.uid()) or addressee_id = (select auth.uid()));
revoke all on public.friendships from anon, authenticated;
grant select on public.friendships to authenticated;

create or replace function private.is_blocked(_a uuid, _b uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(
    select 1 from public.user_blocks b
    where (b.blocker_id = _a and b.blocked_id = _b) or (b.blocker_id = _b and b.blocked_id = _a)
  );
$$;

create or replace function private.are_friends(_a uuid, _b uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(
    select 1 from public.friendships f
    where f.status = 'accepted'
      and least(f.requester_id, f.addressee_id) = least(_a, _b)
      and greatest(f.requester_id, f.addressee_id) = greatest(_a, _b)
  );
$$;

create or replace function private.share_teacher(_a uuid, _b uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(
    select 1 from public.teacher_students one
    join public.teacher_students two on two.teacher_id = one.teacher_id and two.active
    where one.active and one.student_id = _a and two.student_id = _b
  );
$$;

create or replace function private.can_message_user(_a uuid, _b uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select _a is not null and _b is not null and _a <> _b
    and not private.is_blocked(_a, _b)
    and not coalesce((select p.suspended from public.profiles p where p.id = _b), true)
    and (private.has_active_link(_a, _b) or private.are_friends(_a, _b) or private.share_teacher(_a, _b));
$$;

revoke all on function private.is_blocked(uuid, uuid) from public, anon;
revoke all on function private.are_friends(uuid, uuid) from public, anon;
revoke all on function private.share_teacher(uuid, uuid) from public, anon;
revoke all on function private.can_message_user(uuid, uuid) from public, anon;
grant execute on function private.is_blocked(uuid, uuid) to authenticated;
grant execute on function private.are_friends(uuid, uuid) to authenticated;
grant execute on function private.share_teacher(uuid, uuid) to authenticated;
grant execute on function private.can_message_user(uuid, uuid) to authenticated;

-- Kept for existing callers; an existing conversation no longer grants access by itself.
create or replace function public.can_message(_other uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.can_message_user(auth.uid(), _other);
$$;
revoke all on function public.can_message(uuid) from public, anon;
grant execute on function public.can_message(uuid) to authenticated;

create or replace function public.send_friend_request(_other uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := auth.uid();
  v_row public.friendships;
  v_name text;
begin
  if v_me is null or _other is null or _other = v_me then raise exception 'invalid request'; end if;
  if not exists(select 1 from public.profiles p where p.id = _other and not p.suspended) then raise exception 'user not found'; end if;
  if private.is_blocked(v_me, _other) then raise exception 'blocked' using errcode = '42501'; end if;
  if (select count(*) from public.friendships f where f.requester_id = v_me and f.status = 'pending') >= 50 then
    raise exception 'too many pending requests';
  end if;

  select * into v_row from public.friendships f
  where least(f.requester_id, f.addressee_id) = least(v_me, _other)
    and greatest(f.requester_id, f.addressee_id) = greatest(v_me, _other);

  select p.full_name into v_name from public.profiles p where p.id = v_me;

  if v_row.id is null then
    insert into public.friendships(requester_id, addressee_id) values (v_me, _other) returning * into v_row;
    perform private.notify(_other, 'friend', 'Yeni arkadaşlık isteği', coalesce(v_name, 'Bir yol arkadaşı') || ' sizinle arkadaş olmak istiyor.', '/messages?tab=friends');
  elsif v_row.status = 'pending' and v_row.addressee_id = v_me then
    -- They already asked us: sending a request back accepts it.
    update public.friendships set status = 'accepted', responded_at = now() where id = v_row.id returning * into v_row;
    perform private.notify(_other, 'friend', 'Arkadaşlık isteğiniz kabul edildi', coalesce(v_name, 'Bir yol arkadaşı') || ' artık arkadaşınız.', '/messages?tab=friends');
  elsif v_row.status = 'declined' then
    update public.friendships
    set requester_id = v_me, addressee_id = _other, status = 'pending', created_at = now(), responded_at = null
    where id = v_row.id returning * into v_row;
    perform private.notify(_other, 'friend', 'Yeni arkadaşlık isteği', coalesce(v_name, 'Bir yol arkadaşı') || ' sizinle arkadaş olmak istiyor.', '/messages?tab=friends');
  end if;
  return to_jsonb(v_row);
end;
$$;

create or replace function public.respond_friend_request(_id uuid, _accept boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_row public.friendships;
  v_name text;
begin
  select * into v_row from public.friendships f where f.id = _id and f.addressee_id = auth.uid() and f.status = 'pending';
  if v_row.id is null then raise exception 'request not found'; end if;
  update public.friendships
  set status = case when _accept then 'accepted' else 'declined' end, responded_at = now()
  where id = _id returning * into v_row;
  if _accept then
    select p.full_name into v_name from public.profiles p where p.id = auth.uid();
    perform private.notify(v_row.requester_id, 'friend', 'Arkadaşlık isteğiniz kabul edildi', coalesce(v_name, 'Bir yol arkadaşı') || ' artık arkadaşınız.', '/messages?tab=friends');
  end if;
  return to_jsonb(v_row);
end;
$$;

-- Removes a friendship or withdraws/declines a pending request.
create or replace function public.remove_friend(_other uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  delete from public.friendships f
  where least(f.requester_id, f.addressee_id) = least(auth.uid(), _other)
    and greatest(f.requester_id, f.addressee_id) = greatest(auth.uid(), _other);
  return found;
end;
$$;

revoke all on function public.send_friend_request(uuid) from public, anon;
revoke all on function public.respond_friend_request(uuid, boolean) from public, anon;
revoke all on function public.remove_friend(uuid) from public, anon;
grant execute on function public.send_friend_request(uuid) to authenticated;
grant execute on function public.respond_friend_request(uuid, boolean) to authenticated;
grant execute on function public.remove_friend(uuid) to authenticated;

-- Everyone the caller can message, with the strongest relation first.
create or replace function public.my_contacts()
returns table(id uuid, relation text)
language sql stable security definer set search_path = '' as $$
  with me as (select auth.uid() as uid),
  candidates as (
    select ts.student_id as id, 'talebe'::text as relation, 1 as rank
      from public.teacher_students ts, me where ts.active and ts.teacher_id = me.uid
    union all
    select ts.teacher_id, 'hoca', 0
      from public.teacher_students ts, me where ts.active and ts.student_id = me.uid
    union all
    select case when f.requester_id = me.uid then f.addressee_id else f.requester_id end, 'arkadas', 2
      from public.friendships f, me where f.status = 'accepted' and me.uid in (f.requester_id, f.addressee_id)
    union all
    select two.student_id, 'yoldas', 3
      from public.teacher_students one
      join public.teacher_students two on two.teacher_id = one.teacher_id and two.active, me
      where one.active and one.student_id = me.uid and two.student_id <> me.uid
  )
  select distinct on (c.id) c.id, c.relation
  from candidates c, me
  where c.id <> me.uid and not private.is_blocked(me.uid, c.id)
  order by c.id, c.rank;
$$;
revoke all on function public.my_contacts() from public, anon;
grant execute on function public.my_contacts() to authenticated;

-- ---------------------------------------------------------------------------
-- Group conversations and per-member read state
-- ---------------------------------------------------------------------------
alter table public.conversations add column if not exists kind text not null default 'direct';
alter table public.conversations drop constraint if exists conversations_kind_check;
alter table public.conversations add constraint conversations_kind_check check (kind in ('direct', 'group'));
alter table public.conversations add column if not exists title text not null default '';
alter table public.conversation_members drop constraint if exists conversation_members_role_check;
alter table public.conversation_members add constraint conversation_members_role_check check (member_role in ('member', 'owner'));

create table if not exists public.conversation_reads (
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  last_read_at timestamptz not null default now(),
  primary key (conversation_id, user_id)
);
alter table public.conversation_reads enable row level security;
drop policy if exists conversation_reads_self on public.conversation_reads;
create policy conversation_reads_self on public.conversation_reads for select to authenticated
  using (user_id = (select auth.uid()));
revoke all on public.conversation_reads from anon, authenticated;
grant select on public.conversation_reads to authenticated;

-- Existing direct conversations: treat everything already marked read as read.
insert into public.conversation_reads(conversation_id, user_id, last_read_at)
select cm.conversation_id, cm.user_id,
  coalesce((select max(m.created_at) from public.messages m
            where m.conversation_id = cm.conversation_id and m.sender_id <> cm.user_id and m.read_at is not null), cm.joined_at)
from public.conversation_members cm
on conflict do nothing;

-- Whether the caller may post in a conversation right now.
create or replace function private.can_post(_conversation uuid, _user uuid)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare
  v_kind text;
  v_other uuid;
begin
  if not private.is_conversation_member(_conversation, _user) then return false; end if;
  select c.kind into v_kind from public.conversations c where c.id = _conversation;
  if v_kind = 'group' then return true; end if;
  select cm.user_id into v_other from public.conversation_members cm
  where cm.conversation_id = _conversation and cm.user_id <> _user limit 1;
  return private.can_message_user(_user, v_other);
end;
$$;
revoke all on function private.can_post(uuid, uuid) from public, anon;
grant execute on function private.can_post(uuid, uuid) to authenticated;

-- Notifies the other members, but at most one unread notification per conversation.
create or replace function private.notify_conversation(_conversation uuid, _sender uuid, _kind text, _title text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_member uuid;
  v_link text := '/messages?c=' || _conversation::text;
  v_body text;
  v_title text;
begin
  select case when c.kind = 'group' then 'Halka: ' || c.title else null end into v_title
  from public.conversations c where c.id = _conversation;
  select coalesce(p.full_name, 'Bir yol arkadaşı') || ' size yazdı.' into v_body from public.profiles p where p.id = _sender;
  for v_member in
    select cm.user_id from public.conversation_members cm
    where cm.conversation_id = _conversation and cm.user_id <> _sender
  loop
    if not exists(select 1 from public.notifications n where n.user_id = v_member and n.link = v_link and n.read_at is null) then
      perform private.notify(v_member, _kind, coalesce(v_title, _title), v_body, v_link);
    end if;
  end loop;
end;
$$;
revoke all on function private.notify_conversation(uuid, uuid, text, text) from public, anon, authenticated;

create or replace function public.create_direct_conversation(_other uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if auth.uid() is null or not private.can_message_user(auth.uid(), _other) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  select cm.conversation_id into v_id
  from public.conversation_members cm
  join public.conversation_members other on other.conversation_id = cm.conversation_id and other.user_id = _other
  join public.conversations c on c.id = cm.conversation_id and c.kind = 'direct'
  where cm.user_id = auth.uid()
  limit 1;
  if v_id is not null then return v_id; end if;
  insert into public.conversations(created_by, kind) values (auth.uid(), 'direct') returning id into v_id;
  insert into public.conversation_members(conversation_id, user_id, member_role)
  values (v_id, auth.uid(), 'member'), (v_id, _other, 'member');
  insert into public.conversation_reads(conversation_id, user_id) values (v_id, auth.uid()), (v_id, _other);
  return v_id;
end;
$$;

create or replace function public.send_direct_message(_conversation uuid, _body text, _kind text default 'text')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_message public.messages;
begin
  if auth.uid() is null or char_length(btrim(coalesce(_body, ''))) = 0 or char_length(_body) > 10000 then
    raise exception 'invalid message';
  end if;
  if coalesce(_kind, 'text') <> 'text' then raise exception 'attachments use send_direct_attachment'; end if;
  if not private.is_conversation_member(_conversation, auth.uid()) then raise exception 'not allowed' using errcode = '42501'; end if;
  -- History stays readable when messaging is no longer allowed, but it becomes read-only.
  if not private.can_post(_conversation, auth.uid()) then raise exception 'connection ended' using errcode = '42501'; end if;
  insert into public.messages(conversation_id, sender_id, body, kind)
  values (_conversation, auth.uid(), btrim(_body), 'text') returning * into v_message;
  update public.conversations set updated_at = now() where id = _conversation;
  insert into public.conversation_reads(conversation_id, user_id, last_read_at) values (_conversation, auth.uid(), now())
  on conflict (conversation_id, user_id) do update set last_read_at = excluded.last_read_at;
  perform private.notify_conversation(_conversation, auth.uid(), 'message', 'Yeni mesaj');
  return to_jsonb(v_message);
end;
$$;

create or replace function public.send_direct_attachment(_conversation uuid, _path text, _kind text, _file_name text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_message public.messages;
  v_media public.media_files;
begin
  if auth.uid() is null or _kind not in ('audio', 'file') then raise exception 'invalid attachment'; end if;
  if not private.is_conversation_member(_conversation, auth.uid()) then raise exception 'not allowed' using errcode = '42501'; end if;
  select * into v_media from public.media_files m where m.path = _path and m.owner_id = auth.uid();
  if v_media.id is null then raise exception 'file not found' using errcode = '42501'; end if;
  if not private.can_post(_conversation, auth.uid()) then raise exception 'connection ended' using errcode = '42501'; end if;
  insert into public.messages(conversation_id, sender_id, body, kind)
  values (_conversation, auth.uid(), left(coalesce(nullif(btrim(_file_name), ''), case when _kind = 'audio' then 'Sesli mesaj' else 'Dosya' end), 200), _kind)
  returning * into v_message;
  insert into public.message_attachments(message_id, owner_id, storage_path, mime_type, file_name)
  values (v_message.id, auth.uid(), v_media.path, v_media.mime_type, left(coalesce(_file_name, ''), 200));
  update public.conversations set updated_at = now() where id = _conversation;
  insert into public.conversation_reads(conversation_id, user_id, last_read_at) values (_conversation, auth.uid(), now())
  on conflict (conversation_id, user_id) do update set last_read_at = excluded.last_read_at;
  perform private.notify_conversation(_conversation, auth.uid(),
    case when _kind = 'audio' then 'audio_message' else 'message' end,
    case when _kind = 'audio' then 'Yeni sesli mesaj' else 'Yeni dosya' end);
  return to_jsonb(v_message);
end;
$$;

create or replace function public.mark_conversation_read(_conversation uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare n integer := 0;
begin
  if not private.is_conversation_member(_conversation, auth.uid()) then raise exception 'not allowed' using errcode = '42501'; end if;
  insert into public.conversation_reads(conversation_id, user_id, last_read_at) values (_conversation, auth.uid(), now())
  on conflict (conversation_id, user_id) do update set last_read_at = excluded.last_read_at;
  -- Per-message receipts ("okundu") only make sense with a single recipient.
  if (select c.kind from public.conversations c where c.id = _conversation) = 'direct' then
    update public.messages set read_at = coalesce(read_at, now())
    where conversation_id = _conversation and sender_id <> auth.uid() and read_at is null;
    get diagnostics n = row_count;
  end if;
  update public.notifications set read_at = now()
  where user_id = auth.uid() and link = '/messages?c=' || _conversation::text and read_at is null;
  return n;
end;
$$;

create or replace function public.create_group_conversation(_title text, _members uuid[])
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_member uuid;
  v_members uuid[];
  v_name text;
begin
  if auth.uid() is null or char_length(btrim(coalesce(_title, ''))) not between 1 and 80 then raise exception 'invalid title'; end if;
  select coalesce(array_agg(distinct m), '{}') into v_members from unnest(coalesce(_members, '{}')) m where m <> auth.uid();
  if cardinality(v_members) not between 1 and 49 then raise exception 'invalid members'; end if;
  foreach v_member in array v_members loop
    if not private.can_message_user(auth.uid(), v_member) then raise exception 'not allowed' using errcode = '42501'; end if;
  end loop;
  insert into public.conversations(created_by, kind, title) values (auth.uid(), 'group', btrim(_title)) returning id into v_id;
  insert into public.conversation_members(conversation_id, user_id, member_role) values (v_id, auth.uid(), 'owner');
  insert into public.conversation_members(conversation_id, user_id, member_role) select v_id, m, 'member' from unnest(v_members) m;
  insert into public.conversation_reads(conversation_id, user_id) select v_id, m from unnest(v_members || auth.uid()) m;
  select p.full_name into v_name from public.profiles p where p.id = auth.uid();
  foreach v_member in array v_members loop
    perform private.notify(v_member, 'message', 'Yeni halka: ' || btrim(_title),
      coalesce(v_name, 'Bir yol arkadaşı') || ' sizi bir halkaya ekledi.', '/messages?c=' || v_id::text);
  end loop;
  return v_id;
end;
$$;

create or replace function private.is_group_owner(_conversation uuid, _user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(
    select 1 from public.conversation_members cm
    join public.conversations c on c.id = cm.conversation_id and c.kind = 'group'
    where cm.conversation_id = _conversation and cm.user_id = _user and cm.member_role = 'owner'
  );
$$;
revoke all on function private.is_group_owner(uuid, uuid) from public, anon, authenticated;

create or replace function public.add_group_members(_conversation uuid, _members uuid[])
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_member uuid;
  v_added integer := 0;
  v_title text;
begin
  if not private.is_group_owner(_conversation, auth.uid()) then raise exception 'not allowed' using errcode = '42501'; end if;
  select c.title into v_title from public.conversations c where c.id = _conversation;
  foreach v_member in array coalesce(_members, '{}') loop
    if private.is_conversation_member(_conversation, v_member) then continue; end if;
    if not private.can_message_user(auth.uid(), v_member) then raise exception 'not allowed' using errcode = '42501'; end if;
    insert into public.conversation_members(conversation_id, user_id, member_role) values (_conversation, v_member, 'member');
    insert into public.conversation_reads(conversation_id, user_id) values (_conversation, v_member) on conflict do nothing;
    perform private.notify(v_member, 'message', 'Yeni halka: ' || v_title, 'Bir halkaya eklendiniz.', '/messages?c=' || _conversation::text);
    v_added := v_added + 1;
  end loop;
  if (select count(*) from public.conversation_members cm where cm.conversation_id = _conversation) > 50 then
    raise exception 'too many members';
  end if;
  return v_added;
end;
$$;

create or replace function public.remove_group_member(_conversation uuid, _user uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if _user = auth.uid() or not private.is_group_owner(_conversation, auth.uid()) then raise exception 'not allowed' using errcode = '42501'; end if;
  delete from public.conversation_members where conversation_id = _conversation and user_id = _user;
  delete from public.conversation_reads where conversation_id = _conversation and user_id = _user;
  return found;
end;
$$;

create or replace function public.rename_group(_conversation uuid, _title text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_group_owner(_conversation, auth.uid()) then raise exception 'not allowed' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(_title, ''))) not between 1 and 80 then raise exception 'invalid title'; end if;
  update public.conversations set title = btrim(_title), updated_at = now() where id = _conversation;
  return true;
end;
$$;

create or replace function public.leave_group(_conversation uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  v_was_owner boolean;
  v_next uuid;
begin
  if (select c.kind from public.conversations c where c.id = _conversation) is distinct from 'group'
     or not private.is_conversation_member(_conversation, auth.uid()) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  v_was_owner := private.is_group_owner(_conversation, auth.uid());
  delete from public.conversation_members where conversation_id = _conversation and user_id = auth.uid();
  delete from public.conversation_reads where conversation_id = _conversation and user_id = auth.uid();
  if not exists(select 1 from public.conversation_members cm where cm.conversation_id = _conversation) then
    delete from public.conversations where id = _conversation;
  elsif v_was_owner then
    select cm.user_id into v_next from public.conversation_members cm
    where cm.conversation_id = _conversation order by cm.joined_at limit 1;
    update public.conversation_members set member_role = 'owner' where conversation_id = _conversation and user_id = v_next;
  end if;
  return true;
end;
$$;

revoke all on function public.create_direct_conversation(uuid) from public, anon;
revoke all on function public.send_direct_message(uuid, text, text) from public, anon;
revoke all on function public.send_direct_attachment(uuid, text, text, text) from public, anon;
revoke all on function public.mark_conversation_read(uuid) from public, anon;
revoke all on function public.create_group_conversation(text, uuid[]) from public, anon;
revoke all on function public.add_group_members(uuid, uuid[]) from public, anon;
revoke all on function public.remove_group_member(uuid, uuid) from public, anon;
revoke all on function public.rename_group(uuid, text) from public, anon;
revoke all on function public.leave_group(uuid) from public, anon;
grant execute on function public.create_direct_conversation(uuid) to authenticated;
grant execute on function public.send_direct_message(uuid, text, text) to authenticated;
grant execute on function public.send_direct_attachment(uuid, text, text, text) to authenticated;
grant execute on function public.mark_conversation_read(uuid) to authenticated;
grant execute on function public.create_group_conversation(text, uuid[]) to authenticated;
grant execute on function public.add_group_members(uuid, uuid[]) to authenticated;
grant execute on function public.remove_group_member(uuid, uuid) to authenticated;
grant execute on function public.rename_group(uuid, text) to authenticated;
grant execute on function public.leave_group(uuid) to authenticated;

commit;
