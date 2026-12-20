-- Ahde Vefa platform repairs (20 Dec 2026 review).
-- * Messaging RLS: the previous policies recursed into conversation_members
--   and compared the wrong column, so no conversation could be read.
-- * Members can no longer edit other people's messages.
-- * Letters can only be addressed to yourself or an active teacher/dervish.
-- * Server-side notifications that respect notification preferences.
-- * Public like counts, content publishing, report moderation, ending a
--   teacher connection and message attachments.
begin;

-- ---------------------------------------------------------------------------
-- Shared helpers
-- ---------------------------------------------------------------------------
create or replace function private.is_admin(_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.roles r where r.user_id = _user and r.role = 'admin')
$$;

create or replace function private.is_approved_teacher(_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.teachers t where t.id = _user and t.approved)
$$;

create or replace function private.is_conversation_member(_conversation uuid, _user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(
    select 1 from public.conversation_members cm
    where cm.conversation_id = _conversation and cm.user_id = _user
  )
$$;

create or replace function private.has_active_link(_a uuid, _b uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(
    select 1 from public.teacher_students ts
    where ts.active
      and ((ts.teacher_id = _a and ts.student_id = _b) or (ts.teacher_id = _b and ts.student_id = _a))
  )
$$;

revoke all on function private.is_admin(uuid) from public, anon;
revoke all on function private.is_approved_teacher(uuid) from public, anon;
revoke all on function private.is_conversation_member(uuid, uuid) from public, anon;
revoke all on function private.has_active_link(uuid, uuid) from public, anon;
grant execute on function private.is_admin(uuid) to authenticated;
grant execute on function private.is_approved_teacher(uuid) to authenticated;
grant execute on function private.is_conversation_member(uuid, uuid) to authenticated;
grant execute on function private.has_active_link(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Notifications
-- ---------------------------------------------------------------------------
alter table public.notifications add column if not exists link text not null default '';

create or replace function private.notify(_user uuid, _kind text, _title text, _body text, _link text default '')
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_prefs jsonb;
begin
  if _user is null then return; end if;
  select p.notification_preferences into v_prefs from public.profiles p where p.id = _user;
  if not found then return; end if;
  if v_prefs is not null and jsonb_typeof(v_prefs -> _kind) = 'boolean' and (v_prefs -> _kind)::boolean = false then
    return;
  end if;
  insert into public.notifications(user_id, kind, title, body, link)
  values (_user, _kind, left(_title, 200), left(coalesce(_body, ''), 1000), coalesce(_link, ''));
end;
$$;
revoke all on function private.notify(uuid, text, text, text, text) from public, anon, authenticated;

create or replace function private.on_assignment_created()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform private.notify(new.student_id, 'assignment', 'Yeni vazife',
    'Hocanız size yeni bir vazife bıraktı: ' || new.title, '/journey');
  return new;
end;
$$;
drop trigger if exists assignments_notify_student on public.assignments;
create trigger assignments_notify_student after insert on public.assignments
  for each row execute function private.on_assignment_created();

create or replace function private.on_teacher_application_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform private.notify(new.teacher_id, 'teacher_approval', 'Yeni bağlantı başvurusu',
      'Bir yol arkadaşı rehberliğiniz için başvurdu.', '/teacher');
  elsif new.status is distinct from old.status and new.status in ('approved', 'rejected') then
    perform private.notify(new.student_id, 'teacher_approval',
      case when new.status = 'approved' then 'Hoca bağlantınız onaylandı' else 'Bağlantı başvurunuz sonuçlandı' end,
      case when new.status = 'approved' then 'Kişisel odanız artık hocanızla bağlantılı.' else 'Dilerseniz başka bir hocaya başvurabilirsiniz.' end,
      '/teacher');
  end if;
  return new;
end;
$$;
drop trigger if exists teacher_applications_notify on public.teacher_applications;
create trigger teacher_applications_notify after insert or update of status on public.teacher_applications
  for each row execute function private.on_teacher_application_change();

create or replace function private.on_teacher_request_decided()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status is distinct from old.status and new.status in ('approved', 'rejected') then
    perform private.notify(new.user_id, 'teacher_approval',
      case when new.status = 'approved' then 'Hoca başvurunuz onaylandı' else 'Hoca başvurunuz sonuçlandı' end,
      case when new.status = 'approved' then 'Artık talebelerinize eşlik edebilirsiniz.' else 'Tanıtımınızı güncelleyip yeniden başvurabilirsiniz.' end,
      '/teacher');
  end if;
  return new;
end;
$$;
drop trigger if exists teacher_requests_notify on public.teacher_requests;
create trigger teacher_requests_notify after update of status on public.teacher_requests
  for each row execute function private.on_teacher_request_decided();

create or replace function private.on_comment_created()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_owner uuid;
  v_area text;
begin
  select po.user_id, p.area into v_owner, v_area
  from private.post_owners po join public.posts p on p.id = po.post_id
  where po.post_id = new.post_id;
  if v_owner is not null and v_owner <> new.author_id then
    perform private.notify(v_owner, 'comment', 'Paylaşımınıza yorum geldi',
      left(new.body, 140), case when v_area = 'community' then '/community' else '/dergah' end);
  end if;
  return new;
end;
$$;
drop trigger if exists comments_notify_owner on public.comments;
create trigger comments_notify_owner after insert on public.comments
  for each row execute function private.on_comment_created();

revoke all on function private.on_assignment_created() from public, anon, authenticated;
revoke all on function private.on_teacher_application_change() from public, anon, authenticated;
revoke all on function private.on_teacher_request_decided() from public, anon, authenticated;
revoke all on function private.on_comment_created() from public, anon, authenticated;

-- Users may remove their own notifications.
drop policy if exists notifications_delete_self on public.notifications;
create policy notifications_delete_self on public.notifications for delete to authenticated using (user_id = (select auth.uid()));
revoke insert on public.notifications from anon, authenticated;
grant delete on public.notifications to authenticated;
revoke update on public.notifications from anon, authenticated;
grant update(read_at) on public.notifications to authenticated;

-- ---------------------------------------------------------------------------
-- Messaging
-- ---------------------------------------------------------------------------
drop policy if exists conversations_member_read on public.conversations;
create policy conversations_member_read on public.conversations for select to authenticated
  using (private.is_conversation_member(id, (select auth.uid())));

drop policy if exists conversation_members_self_read on public.conversation_members;
drop policy if exists conversation_members_member_read on public.conversation_members;
create policy conversation_members_member_read on public.conversation_members for select to authenticated
  using (user_id = (select auth.uid()) or private.is_conversation_member(conversation_id, (select auth.uid())));

drop policy if exists messages_member_read on public.messages;
create policy messages_member_read on public.messages for select to authenticated
  using (private.is_conversation_member(conversation_id, (select auth.uid())));

-- Read receipts go through mark_conversation_read(); nobody edits message rows directly.
drop policy if exists messages_member_update on public.messages;
revoke insert, update, delete on public.messages from anon, authenticated;
revoke insert, update, delete on public.conversations, public.conversation_members from anon, authenticated;

create or replace function public.send_direct_message(_conversation uuid, _body text, _kind text default 'text')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_message public.messages;
  v_recipient uuid;
begin
  if auth.uid() is null or char_length(btrim(coalesce(_body, ''))) = 0 or char_length(_body) > 10000 then
    raise exception 'invalid message';
  end if;
  if coalesce(_kind, 'text') <> 'text' then raise exception 'attachments use send_direct_attachment'; end if;
  if not private.is_conversation_member(_conversation, auth.uid()) then raise exception 'not allowed' using errcode = '42501'; end if;
  select cm.user_id into v_recipient from public.conversation_members cm
  where cm.conversation_id = _conversation and cm.user_id <> auth.uid() limit 1;
  -- Conversations stay readable after a connection ends, but become read-only.
  if not private.has_active_link(auth.uid(), v_recipient) then raise exception 'connection ended' using errcode = '42501'; end if;
  insert into public.messages(conversation_id, sender_id, body, kind)
  values (_conversation, auth.uid(), btrim(_body), 'text') returning * into v_message;
  update public.conversations set updated_at = now() where id = _conversation;
  perform private.notify(v_recipient, 'message', 'Yeni mesaj', 'Bir yol arkadaşından yeni bir mesajınız var.', '/messages');
  return to_jsonb(v_message);
end;
$$;
revoke all on function public.send_direct_message(uuid, text, text) from public, anon;
grant execute on function public.send_direct_message(uuid, text, text) to authenticated;

-- Attachments: the file must already be uploaded by the sender (media_files).
alter table public.message_attachments add column if not exists file_name text not null default '';

create or replace function public.send_direct_attachment(_conversation uuid, _path text, _kind text, _file_name text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_message public.messages;
  v_media public.media_files;
  v_recipient uuid;
begin
  if auth.uid() is null or _kind not in ('audio', 'file') then raise exception 'invalid attachment'; end if;
  if not private.is_conversation_member(_conversation, auth.uid()) then raise exception 'not allowed' using errcode = '42501'; end if;
  select * into v_media from public.media_files m where m.path = _path and m.owner_id = auth.uid();
  if v_media.id is null then raise exception 'file not found' using errcode = '42501'; end if;
  select cm.user_id into v_recipient from public.conversation_members cm
  where cm.conversation_id = _conversation and cm.user_id <> auth.uid() limit 1;
  if not private.has_active_link(auth.uid(), v_recipient) then raise exception 'connection ended' using errcode = '42501'; end if;
  insert into public.messages(conversation_id, sender_id, body, kind)
  values (_conversation, auth.uid(), left(coalesce(nullif(btrim(_file_name), ''), case when _kind = 'audio' then 'Sesli mesaj' else 'Dosya' end), 200), _kind)
  returning * into v_message;
  insert into public.message_attachments(message_id, owner_id, storage_path, mime_type, file_name)
  values (v_message.id, auth.uid(), v_media.path, v_media.mime_type, left(coalesce(_file_name, ''), 200));
  update public.conversations set updated_at = now() where id = _conversation;
  perform private.notify(v_recipient, case when _kind = 'audio' then 'audio_message' else 'message' end,
    case when _kind = 'audio' then 'Yeni sesli mesaj' else 'Yeni dosya' end,
    'Bir yol arkadaşından yeni bir mesajınız var.', '/messages');
  return to_jsonb(v_message);
end;
$$;
revoke all on function public.send_direct_attachment(uuid, text, text, text) from public, anon;
grant execute on function public.send_direct_attachment(uuid, text, text, text) to authenticated;

drop policy if exists message_attachments_member_read on public.message_attachments;
create policy message_attachments_member_read on public.message_attachments for select to authenticated
  using (exists(
    select 1 from public.messages m
    where m.id = message_attachments.message_id and private.is_conversation_member(m.conversation_id, (select auth.uid()))
  ));
revoke all on public.message_attachments from anon, authenticated;
grant select on public.message_attachments to authenticated;

-- Media may be read by its owner, by members of a conversation it was sent to,
-- or by anyone when it belongs to a public post.
alter table public.media_files drop constraint if exists media_files_path_owner_check;
alter table public.media_files add constraint media_files_path_owner_check
  check (split_part(path, '/', 1) = owner_id::text) not valid;

create or replace function private.can_read_media(_path text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(
    select 1 from public.media_files m
    where m.path = _path
      and (
        m.owner_id = auth.uid()
        or exists(
          select 1 from public.message_attachments ma
          join public.messages msg on msg.id = ma.message_id
          where ma.storage_path = _path and private.is_conversation_member(msg.conversation_id, auth.uid())
        )
        or exists(
          select 1 from public.posts p
          where _path = any(p.media_paths) and p.visibility = 'public' and p.status = 'published'
        )
      )
  )
$$;
revoke all on function private.can_read_media(text) from public, anon;
grant execute on function private.can_read_media(text) to authenticated;

drop policy if exists media_files_shared_read on public.media_files;
create policy media_files_shared_read on public.media_files for select to authenticated
  using (private.can_read_media(path));
drop policy if exists ahde_platform_media_shared_select on storage.objects;
create policy ahde_platform_media_shared_select on storage.objects for select to authenticated
  using (bucket_id = 'platform-media' and private.can_read_media(name));

-- ---------------------------------------------------------------------------
-- Letters
-- ---------------------------------------------------------------------------
create or replace function private.can_send_letter(_recipient uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select _recipient is null or _recipient = auth.uid() or private.has_active_link(auth.uid(), _recipient)
$$;
revoke all on function private.can_send_letter(uuid) from public, anon;
grant execute on function private.can_send_letter(uuid) to authenticated;

drop policy if exists letters_sender_write on public.letters;
drop policy if exists letters_sender_insert on public.letters;
drop policy if exists letters_sender_update on public.letters;
drop policy if exists letters_sender_delete_draft on public.letters;
create policy letters_sender_insert on public.letters for insert to authenticated
  with check (sender_id = (select auth.uid()) and private.can_send_letter(recipient_id));
create policy letters_sender_update on public.letters for update to authenticated
  using (sender_id = (select auth.uid())) with check (sender_id = (select auth.uid()));
create policy letters_sender_delete_draft on public.letters for delete to authenticated
  using (sender_id = (select auth.uid()) and status = 'draft');
revoke insert, update, delete on public.letters from anon, authenticated;
grant insert(sender_id, recipient_id, title, subject, body, deliver_at, status) on public.letters to authenticated;
grant update(archived_at) on public.letters to authenticated;
grant delete on public.letters to authenticated;

-- ---------------------------------------------------------------------------
-- Social: public like counts and own-content cleanup
-- ---------------------------------------------------------------------------
create or replace function public.post_like_counts(_ids uuid[])
returns table(post_id uuid, likes bigint) language sql stable security definer set search_path = '' as $$
  select l.post_id, count(*)::bigint
  from public.likes l
  join public.posts p on p.id = l.post_id and p.visibility = 'public' and p.status = 'published'
  where l.post_id = any(coalesce(_ids, '{}'::uuid[]))
  group by l.post_id
$$;
revoke all on function public.post_like_counts(uuid[]) from public;
grant execute on function public.post_like_counts(uuid[]) to anon, authenticated;

-- Admins may hide posts and remove comments during moderation.
drop policy if exists comments_admin_delete on public.comments;
create policy comments_admin_delete on public.comments for delete to authenticated using (private.is_admin((select auth.uid())));

-- The unused teacher_notes table let students write into it; teacher_student_notes replaces it.
drop table if exists public.teacher_notes;

-- ---------------------------------------------------------------------------
-- Content publishing (lessons, library, events)
-- ---------------------------------------------------------------------------
drop policy if exists lessons_author_read on public.lessons;
create policy lessons_author_read on public.lessons for select to authenticated
  using (teacher_id = (select auth.uid()) or private.is_admin((select auth.uid())));
drop policy if exists lessons_author_insert on public.lessons;
create policy lessons_author_insert on public.lessons for insert to authenticated
  with check (teacher_id = (select auth.uid()) and private.is_approved_teacher((select auth.uid())));
drop policy if exists lessons_author_update on public.lessons;
create policy lessons_author_update on public.lessons for update to authenticated
  using (teacher_id = (select auth.uid()) or private.is_admin((select auth.uid())))
  with check (teacher_id = (select auth.uid()) or private.is_admin((select auth.uid())));
drop policy if exists lessons_author_delete on public.lessons;
create policy lessons_author_delete on public.lessons for delete to authenticated
  using (teacher_id = (select auth.uid()) or private.is_admin((select auth.uid())));
grant insert(teacher_id, title, body, category, source, kind, work_title, license, permission_confirmed, is_published) on public.lessons to authenticated;
grant update(title, body, category, source, kind, work_title, license, permission_confirmed, is_published) on public.lessons to authenticated;
grant delete on public.lessons to authenticated;

drop policy if exists library_author_read on public.library_items;
create policy library_author_read on public.library_items for select to authenticated
  using (owner_id = (select auth.uid()) or private.is_admin((select auth.uid())));
drop policy if exists library_author_insert on public.library_items;
create policy library_author_insert on public.library_items for insert to authenticated
  with check (
    owner_id = (select auth.uid())
    and (teacher_id is null or teacher_id = (select auth.uid()))
    and (private.is_approved_teacher((select auth.uid())) or private.is_admin((select auth.uid())))
  );
drop policy if exists library_author_update on public.library_items;
create policy library_author_update on public.library_items for update to authenticated
  using (owner_id = (select auth.uid()) or private.is_admin((select auth.uid())))
  with check (owner_id = (select auth.uid()) or private.is_admin((select auth.uid())));
drop policy if exists library_author_delete on public.library_items;
create policy library_author_delete on public.library_items for delete to authenticated
  using (owner_id = (select auth.uid()) or private.is_admin((select auth.uid())));
grant insert(teacher_id, owner_id, title, description, category, source, is_published) on public.library_items to authenticated;
grant update(title, description, category, source, is_published) on public.library_items to authenticated;
grant delete on public.library_items to authenticated;

alter table public.events add column if not exists created_by uuid references public.profiles(id) on delete set null;
drop policy if exists events_author_read on public.events;
create policy events_author_read on public.events for select to authenticated
  using (created_by = (select auth.uid()) or private.is_admin((select auth.uid())));
drop policy if exists events_author_insert on public.events;
create policy events_author_insert on public.events for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and (host_teacher_id is null or host_teacher_id = (select auth.uid()))
    and (private.is_approved_teacher((select auth.uid())) or private.is_admin((select auth.uid())))
  );
drop policy if exists events_author_update on public.events;
create policy events_author_update on public.events for update to authenticated
  using (created_by = (select auth.uid()) or private.is_admin((select auth.uid())))
  with check (created_by = (select auth.uid()) or private.is_admin((select auth.uid())));
drop policy if exists events_author_delete on public.events;
create policy events_author_delete on public.events for delete to authenticated
  using (created_by = (select auth.uid()) or private.is_admin((select auth.uid())));
grant insert(host_teacher_id, created_by, title, description, starts_at, ends_at, location, is_published) on public.events to authenticated;
grant update(title, description, starts_at, ends_at, location, is_published) on public.events to authenticated;
grant delete on public.events to authenticated;

create or replace function public.event_registration_counts(_ids uuid[])
returns table(event_id uuid, registrations bigint) language sql stable security definer set search_path = '' as $$
  select r.event_id, count(*)::bigint
  from public.event_registrations r
  join public.events e on e.id = r.event_id and e.is_published
  where r.event_id = any(coalesce(_ids, '{}'::uuid[]))
  group by r.event_id
$$;
revoke all on function public.event_registration_counts(uuid[]) from public;
grant execute on function public.event_registration_counts(uuid[]) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Moderation
-- ---------------------------------------------------------------------------
create or replace function public.admin_report_queue()
returns table(id uuid, reporter_id uuid, reporter_name text, target_type text, target_id uuid, target_excerpt text, reason text, status text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select r.id, r.reporter_id, rp.full_name, r.target_type, r.target_id,
    left(coalesce(
      case r.target_type
        when 'post' then (select p.body from public.posts p where p.id = r.target_id)
        when 'comment' then (select c.body from public.comments c where c.id = r.target_id)
        when 'user' then (select u.full_name || ' (@' || u.username || ')' from public.profiles u where u.id = r.target_id)
      end, 'İçerik bulunamadı'), 280),
    r.reason, r.status, r.created_at
  from public.reports r
  left join public.profiles rp on rp.id = r.reporter_id
  where private.is_admin(auth.uid())
  order by (r.status in ('open', 'reviewing')) desc, r.created_at desc
  limit 200
$$;
revoke all on function public.admin_report_queue() from public, anon;
grant execute on function public.admin_report_queue() to authenticated;

create or replace function public.admin_resolve_report(_report_id uuid, _status text, _remove_target boolean default false)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_report public.reports;
begin
  if not private.is_admin(auth.uid()) then raise exception 'not allowed' using errcode = '42501'; end if;
  if _status not in ('reviewing', 'resolved', 'dismissed') then raise exception 'invalid status'; end if;
  select * into v_report from public.reports where id = _report_id for update;
  if v_report.id is null then raise exception 'not found'; end if;
  if _remove_target then
    if v_report.target_type = 'post' then
      update public.posts set status = 'removed', updated_at = now() where id = v_report.target_id;
    elsif v_report.target_type = 'comment' then
      delete from public.comments where id = v_report.target_id;
    elsif v_report.target_type = 'user' and v_report.target_id <> auth.uid() then
      update public.profiles set suspended = true, updated_at = now() where id = v_report.target_id;
    end if;
  end if;
  update public.reports
    set status = _status, resolved_at = case when _status in ('resolved', 'dismissed') then now() else null end
    where id = v_report.id;
  insert into public.audit_logs(actor_id, action, target_id, details)
  values (auth.uid(), 'report_' || _status, v_report.id,
    jsonb_build_object('target_type', v_report.target_type, 'target_id', v_report.target_id, 'removed', _remove_target));
  return jsonb_build_object('id', v_report.id, 'status', _status, 'removed', _remove_target);
end;
$$;
revoke all on function public.admin_resolve_report(uuid, text, boolean) from public, anon;
grant execute on function public.admin_resolve_report(uuid, text, boolean) to authenticated;

-- Changing a role keeps the teacher directory consistent.
create or replace function public.admin_set_role(_user_id uuid, _role text)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin(auth.uid()) or _role not in ('member', 'dervish', 'teacher', 'admin') then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if _user_id = auth.uid() and _role <> 'admin' then raise exception 'cannot demote yourself' using errcode = '42501'; end if;
  update public.roles set role = _role, updated_at = now() where user_id = _user_id;
  if _role = 'teacher' then
    insert into public.teachers(id, display_name, bio, approved)
    select p.id, p.full_name, coalesce(p.bio, ''), true from public.profiles p where p.id = _user_id
    on conflict (id) do update set approved = true;
  else
    update public.teachers set approved = false where id = _user_id;
  end if;
  insert into public.audit_logs(actor_id, action, target_id, details)
  values (auth.uid(), 'set_role', _user_id, jsonb_build_object('role', _role));
  return jsonb_build_object('user_id', _user_id, 'role', _role);
end;
$$;
revoke all on function public.admin_set_role(uuid, text) from public, anon;
grant execute on function public.admin_set_role(uuid, text) to authenticated;

-- An approved teacher re-applying must not reset their request to pending.
create or replace function public.apply_as_teacher(_bio text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  x public.teacher_requests;
begin
  if auth.uid() is null then raise exception 'auth required'; end if;
  if exists (select 1 from public.profiles where id = auth.uid() and suspended) then raise exception 'suspended user'; end if;
  if private.is_approved_teacher(auth.uid()) then raise exception 'already teacher'; end if;
  insert into public.teacher_requests(user_id, bio)
  values (auth.uid(), left(coalesce(_bio, ''), 2000))
  on conflict (user_id) do update set bio = excluded.bio, status = 'pending', decided_at = null
  returning * into x;
  return to_jsonb(x);
end;
$$;
revoke all on function public.apply_as_teacher(text) from public, anon;
grant execute on function public.apply_as_teacher(text) to authenticated;

-- ---------------------------------------------------------------------------
-- Ending a teacher connection (either side)
-- ---------------------------------------------------------------------------
create or replace function public.end_teacher_connection(_other uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_link public.teacher_students;
begin
  if auth.uid() is null then raise exception 'auth required' using errcode = '42501'; end if;
  select * into v_link from public.teacher_students ts
  where ts.active
    and ((ts.teacher_id = auth.uid() and ts.student_id = _other) or (ts.student_id = auth.uid() and ts.teacher_id = _other))
  for update;
  if v_link.id is null then raise exception 'connection not found'; end if;
  update public.teacher_students set active = false, ended_at = now() where id = v_link.id;
  -- Sharing never outlives the connection.
  delete from public.privacy_permissions where owner_id = v_link.student_id and teacher_id = v_link.teacher_id;
  perform private.notify(
    case when auth.uid() = v_link.teacher_id then v_link.student_id else v_link.teacher_id end,
    'teacher_approval', 'Rehberlik bağlantısı sona erdi',
    'Bağlantı karşı taraf tarafından sonlandırıldı. Paylaşım izinleri kapatıldı.', '/teacher');
  return jsonb_build_object('ended', true);
end;
$$;
revoke all on function public.end_teacher_connection(uuid) from public, anon;
grant execute on function public.end_teacher_connection(uuid) to authenticated;

commit;
