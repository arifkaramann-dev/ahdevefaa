-- Message notifications: keep a single unread notification per conversation
-- in the bell, but refresh it on every new message so the phone is notified
-- again. A re-push happens at most once a minute per conversation, so a burst
-- of messages does not ring the phone for each line.
create or replace function private.notify_conversation(_conversation uuid, _sender uuid, _kind text, _title text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_member uuid;
  v_link text := '/messages?c=' || _conversation::text;
  v_body text;
  v_title text;
  v_existing uuid;
begin
  select case when c.kind = 'group' then 'Halka: ' || c.title else null end into v_title
  from public.conversations c where c.id = _conversation;
  select coalesce(p.full_name, 'Bir yol arkadaşı') || ' size yazdı.' into v_body from public.profiles p where p.id = _sender;
  for v_member in
    select cm.user_id from public.conversation_members cm
    where cm.conversation_id = _conversation and cm.user_id <> _sender
  loop
    select n.id into v_existing from public.notifications n
    where n.user_id = v_member and n.link = v_link and n.read_at is null
    order by n.created_at desc limit 1;
    if v_existing is null then
      perform private.notify(v_member, _kind, coalesce(v_title, _title), v_body, v_link);
    else
      update public.notifications n set
        kind = _kind,
        title = left(coalesce(v_title, _title), 200),
        body = left(v_body, 1000),
        created_at = now(),
        push_sent_at = case when n.push_sent_at is null or n.push_sent_at < now() - interval '1 minute' then null else n.push_sent_at end
      where n.id = v_existing;
    end if;
  end loop;
end;
$$;
revoke all on function private.notify_conversation(uuid, uuid, text, text) from public, anon, authenticated;
