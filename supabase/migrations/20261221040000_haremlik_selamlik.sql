-- Haremlik-selamlık: kadın ve erkek üyeler birbirine yazışmaz, aynı akışı görmez,
-- birbirini aramada ve çevrim içi listesinde görmez; hoca ile derviş aynı cinsiyettendir.
-- İlim içerikleri (sohbet, Okuma Meclisi, kütüphane) herkese ortak kalır.
-- Cinsiyeti seçmemiş üye, seçene kadar hiçbir tarafa dahil değildir.

-- 1. Cinsiyet --------------------------------------------------------------
alter table public.profiles add column if not exists gender text;
alter table public.profiles drop constraint if exists profiles_gender_check;
alter table public.profiles add constraint profiles_gender_check check (gender is null or gender in ('kadin', 'erkek'));
-- Üye kendi profilini okuyabilir (profiles_select_own); cinsiyet doğrudan güncellenemez (update izni sütun bazlı ve gender yok).

create or replace function private.my_gender()
returns text language sql stable security definer set search_path = '' as $$
  select p.gender from public.profiles p where p.id = (select auth.uid());
$$;
revoke all on function private.my_gender() from public, anon;
grant execute on function private.my_gender() to authenticated;

create or replace function private.same_side(_a uuid, _b uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(
    select 1 from public.profiles a join public.profiles b on b.id = _b
    where a.id = _a and a.gender is not null and a.gender = b.gender
  );
$$;
revoke all on function private.same_side(uuid, uuid) from public, anon;
grant execute on function private.same_side(uuid, uuid) to authenticated;

-- Verilen kişilerden benimle aynı tarafta olanlar (arayüz süzgeçleri için).
create or replace function public.same_side_ids(_ids uuid[])
returns setof uuid language sql stable security definer set search_path = '' as $$
  select p.id from public.profiles p
  where p.id = any(coalesce(_ids, '{}'::uuid[]))
    and p.gender is not null and p.gender = private.my_gender();
$$;
revoke all on function public.same_side_ids(uuid[]) from public, anon;
grant execute on function public.same_side_ids(uuid[]) to authenticated;

-- 2. Paylaşımların tarafı -------------------------------------------------
alter table public.posts add column if not exists side text;
alter table public.posts drop constraint if exists posts_side_check;
alter table public.posts add constraint posts_side_check check (side is null or side in ('kadin', 'erkek'));
create index if not exists posts_side_area_created_idx on public.posts(side, area, created_at desc);

update public.posts p set side = pr.gender
from private.post_owners o join public.profiles pr on pr.id = o.user_id
where o.post_id = p.id and p.side is null and pr.gender is not null;

-- Cinsiyet seçme (bir kez) ve yönetici düzeltmesi. Seçimden sonra eski paylaşımlar da o tarafa yerleşir.
create or replace function private.apply_gender(_user uuid, _gender text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if _gender not in ('kadin', 'erkek') then raise exception 'invalid gender'; end if;
  update public.profiles set gender = _gender, updated_at = now() where id = _user;
  update public.posts p set side = _gender
  from private.post_owners o where o.post_id = p.id and o.user_id = _user;
end;
$$;
revoke all on function private.apply_gender(uuid, text) from public, anon, authenticated;

create or replace function public.set_my_gender(_gender text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then raise exception 'auth required' using errcode = '42501'; end if;
  if private.my_gender() is not null then raise exception 'already set' using errcode = '42501'; end if;
  perform private.apply_gender((select auth.uid()), _gender);
end;
$$;
revoke all on function public.set_my_gender(text) from public, anon;
grant execute on function public.set_my_gender(text) to authenticated;

create or replace function public.admin_set_gender(_user uuid, _gender text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin((select auth.uid())) then raise exception 'not allowed' using errcode = '42501'; end if;
  perform private.apply_gender(_user, _gender);
end;
$$;
revoke all on function public.admin_set_gender(uuid, text) from public, anon;
grant execute on function public.admin_set_gender(uuid, text) to authenticated;

-- Kayıtta seçilen cinsiyet (kullanıcı verisinde "gender") profile yazılır.
create or replace function public.handle_new_auth_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_username text;
  v_full_name text;
  v_bio text;
  v_gender text;
begin
  v_full_name := left(coalesce(nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''), 'Yeni üye'), 100);
  v_username := lower(coalesce(nullif(btrim(new.raw_user_meta_data ->> 'username'), ''), 'u' || substr(replace(new.id::text, '-', ''), 1, 23)));
  if v_username !~ '^[a-z0-9_]{3,24}$' then
    v_username := 'u' || substr(replace(new.id::text, '-', ''), 1, 23);
  end if;
  v_bio := left(coalesce(new.raw_user_meta_data ->> 'bio', ''), 400);
  v_gender := new.raw_user_meta_data ->> 'gender';
  if v_gender is not null and v_gender not in ('kadin', 'erkek') then v_gender := null; end if;
  insert into public.profiles(id, full_name, username, bio, gender)
    values (new.id, v_full_name, v_username, v_bio, v_gender)
    on conflict (id) do nothing;
  insert into public.roles(user_id, role) values (new.id, 'member') on conflict (user_id) do nothing;
  return new;
end;
$$;
revoke all on function public.handle_new_auth_user() from public, anon, authenticated;

-- 3. Kardeşlik akışı --------------------------------------------------------
-- Paylaşımlar ve yorumlar yalnızca aynı taraftaki üyelere görünür; giriş yapmamış ziyaretçiye görünmez.
drop policy if exists posts_public_read on public.posts;
create policy posts_public_read on public.posts for select to authenticated
  using (visibility = 'public' and status = 'published' and side is not null and side = private.my_gender());

drop policy if exists comments_public_read on public.comments;
create policy comments_public_read on public.comments for select to authenticated
  using (exists(select 1 from public.posts p where p.id = post_id and p.visibility = 'public' and p.status = 'published'
    and p.side is not null and p.side = private.my_gender()));
drop policy if exists comments_owner_write on public.comments;
drop policy if exists comments_owner_read on public.comments;
create policy comments_owner_read on public.comments for select to authenticated using (author_id = (select auth.uid()));
drop policy if exists comments_owner_update on public.comments;
create policy comments_owner_update on public.comments for update to authenticated
  using (author_id = (select auth.uid())) with check (author_id = (select auth.uid()));
drop policy if exists comments_owner_delete on public.comments;
create policy comments_owner_delete on public.comments for delete to authenticated using (author_id = (select auth.uid()));
drop policy if exists comments_visible_insert on public.comments;
create policy comments_visible_insert on public.comments for insert to authenticated
  with check (author_id = (select auth.uid()) and exists(select 1 from public.posts p where p.id = post_id
    and p.visibility = 'public' and p.status = 'published' and p.side is not null and p.side = private.my_gender()));

create or replace function public.create_post(_data jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  x public.posts;
  anon boolean;
  v_side text := private.my_gender();
begin
  if (select auth.uid()) is null then raise exception 'auth required'; end if;
  if v_side is null then raise exception 'gender required' using errcode = '42501'; end if;
  anon := coalesce((_data ->> 'anonymous')::boolean, false);
  insert into public.posts(author_id, title, body, type, area, visibility, status, anonymous, teacher_id, side)
  values (case when anon then null else (select auth.uid()) end, coalesce(_data ->> 'title', ''), coalesce(_data ->> 'body', ''),
    coalesce(_data ->> 'type', 'text'), coalesce(_data ->> 'area', 'dergah'), coalesce(_data ->> 'visibility', 'public'),
    'published', anon, nullif(_data ->> 'teacher_id', '')::uuid, v_side)
  returning * into x;
  insert into private.post_owners(post_id, user_id) values (x.id, (select auth.uid()));
  return to_jsonb(x);
end;
$$;
revoke all on function public.create_post(jsonb) from public, anon;
grant execute on function public.create_post(jsonb) to authenticated;

-- 4. Yazışma, arkadaşlık, halka, çevrim içi, arama -------------------------
create or replace function private.can_message_user(_a uuid, _b uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select _a is not null and _b is not null and _a <> _b
    and private.same_side(_a, _b)
    and not private.is_blocked(_a, _b)
    and not coalesce((select p.suspended from public.profiles p where p.id = _b), true)
    and (private.has_active_link(_a, _b) or private.are_friends(_a, _b) or private.share_teacher(_a, _b));
$$;

create or replace function public.send_friend_request(_other uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := auth.uid();
  v_row public.friendships;
  v_name text;
begin
  if v_me is null or _other is null or _other = v_me then raise exception 'invalid request'; end if;
  if not exists(select 1 from public.profiles p where p.id = _other and not p.suspended) then raise exception 'user not found'; end if;
  if not private.same_side(v_me, _other) then raise exception 'not allowed' using errcode = '42501'; end if;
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
    perform private.notify(_other, 'friend', 'Yeni arkadaşlık isteği', coalesce(v_name, 'Bir yol arkadaşı') || ' seninle arkadaş olmak istiyor.', '/messages?tab=friends');
  elsif v_row.status = 'pending' and v_row.addressee_id = v_me then
    update public.friendships set status = 'accepted', responded_at = now() where id = v_row.id returning * into v_row;
    perform private.notify(_other, 'friend', 'Arkadaşlık isteğin kabul edildi', coalesce(v_name, 'Bir yol arkadaşı') || ' artık arkadaşın.', '/messages?tab=friends');
  elsif v_row.status = 'declined' then
    update public.friendships
    set requester_id = v_me, addressee_id = _other, status = 'pending', created_at = now(), responded_at = null
    where id = v_row.id returning * into v_row;
    perform private.notify(_other, 'friend', 'Yeni arkadaşlık isteği', coalesce(v_name, 'Bir yol arkadaşı') || ' seninle arkadaş olmak istiyor.', '/messages?tab=friends');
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
  if _accept and not private.same_side(auth.uid(), v_row.requester_id) then raise exception 'not allowed' using errcode = '42501'; end if;
  update public.friendships
  set status = case when _accept then 'accepted' else 'declined' end, responded_at = now()
  where id = _id returning * into v_row;
  if _accept then
    select p.full_name into v_name from public.profiles p where p.id = auth.uid();
    perform private.notify(v_row.requester_id, 'friend', 'Arkadaşlık isteğin kabul edildi', coalesce(v_name, 'Bir yol arkadaşı') || ' artık arkadaşın.', '/messages?tab=friends');
  end if;
  return to_jsonb(v_row);
end;
$$;

-- Halkaya yalnız aynı taraftan kişiler eklenebilir (can_message_user bunu zaten sağlar); halkada yazmak da aynı kurala bağlı.
create or replace function private.can_post(_conversation uuid, _user uuid)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare
  v_kind text;
  v_other uuid;
begin
  if not private.is_conversation_member(_conversation, _user) then return false; end if;
  select c.kind into v_kind from public.conversations c where c.id = _conversation;
  if v_kind = 'group' then
    return private.my_gender() is not null and not exists(
      select 1 from public.conversation_members cm
      where cm.conversation_id = _conversation and cm.user_id <> _user and not private.same_side(_user, cm.user_id));
  end if;
  select cm.user_id into v_other from public.conversation_members cm
  where cm.conversation_id = _conversation and cm.user_id <> _user limit 1;
  return private.can_message_user(_user, v_other);
end;
$$;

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
  where c.id <> me.uid and private.same_side(me.uid, c.id) and not private.is_blocked(me.uid, c.id)
  order by c.id, c.rank;
$$;

create or replace function public.search_members(_query text)
returns table(id uuid, full_name text, username text, bio text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.full_name, p.username, p.bio from public.profiles p
  where auth.uid() is not null and char_length(btrim(_query)) >= 2
    and (p.username ilike '%' || btrim(_query) || '%' or p.full_name ilike '%' || btrim(_query) || '%')
    and not p.suspended and p.id <> auth.uid()
    and private.same_side(auth.uid(), p.id)
  limit 20;
$$;
revoke all on function public.search_members(text) from public, anon;
grant execute on function public.search_members(text) to authenticated;

-- 5. Hoca ve derviş aynı cinsiyetten -----------------------------------------
create or replace function public.apply_teacher(_teacher_id uuid, _message text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  x public.teacher_applications;
begin
  if auth.uid() is null then raise exception 'auth required'; end if;
  if exists (select 1 from public.profiles where id = auth.uid() and suspended) then raise exception 'suspended user'; end if;
  if _teacher_id = auth.uid() then raise exception 'self application'; end if;
  if not exists (select 1 from public.teachers where id = _teacher_id and approved) then raise exception 'teacher not approved'; end if;
  if not private.same_side(auth.uid(), _teacher_id) then raise exception 'not allowed' using errcode = '42501'; end if;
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

create or replace function public.decide_teacher_application(_application_id uuid, _approve boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare a public.teacher_applications;
begin
  select * into a from public.teacher_applications where id = _application_id for update;
  if a.id is null
    or a.teacher_id <> auth.uid()
    or not exists(select 1 from public.teachers where id = auth.uid() and approved = true)
    or exists(select 1 from public.profiles where id = a.student_id and suspended = true)
  then raise exception 'not allowed'; end if;
  if a.status <> 'pending' then raise exception 'already decided'; end if;
  if _approve and not private.same_side(auth.uid(), a.student_id) then raise exception 'not allowed' using errcode = '42501'; end if;
  update public.teacher_applications
    set status = case when _approve then 'approved' else 'rejected' end, decided_at = now()
    where id = a.id;
  if _approve then
    insert into public.teacher_students(teacher_id, student_id)
      values (auth.uid(), a.student_id)
      on conflict (teacher_id, student_id) do update set active = true, ended_at = null;
    update public.roles set role = 'dervish', updated_at = now()
      where user_id = a.student_id and role = 'member';
  end if;
  return jsonb_build_object('id', a.id, 'approved', _approve);
end;
$$;

-- 6. Buluşmalar: herkese, kadınlara ya da erkeklere --------------------------
alter table public.events add column if not exists audience text not null default 'herkes';
alter table public.events drop constraint if exists events_audience_check;
alter table public.events add constraint events_audience_check check (audience in ('herkes', 'kadin', 'erkek'));
grant insert(audience) on public.events to authenticated;
grant update(audience) on public.events to authenticated;

drop policy if exists events_public_read on public.events;
create policy events_public_read on public.events for select to anon, authenticated
  using (is_published = true and audience = 'herkes');
drop policy if exists events_side_read on public.events;
create policy events_side_read on public.events for select to authenticated
  using (is_published = true and audience = private.my_gender());

drop policy if exists event_reg_owner on public.event_registrations;
drop policy if exists registrations_self on public.event_registrations;
create policy registrations_self_read on public.event_registrations for select to authenticated using (user_id = (select auth.uid()));
create policy registrations_self_delete on public.event_registrations for delete to authenticated using (user_id = (select auth.uid()));
create policy registrations_visible_insert on public.event_registrations for insert to authenticated
  with check (user_id = (select auth.uid()) and exists(select 1 from public.events e where e.id = event_id and e.is_published
    and (e.audience = 'herkes' or e.audience = private.my_gender())));

-- 7. Yönetim: üye listesinde cinsiyet --------------------------------------
drop function if exists public.admin_users(text);
create function public.admin_users(_query text default '')
returns table(id uuid, full_name text, username text, email text, role text, suspended boolean, created_at timestamptz, gender text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.full_name, p.username, u.email::text, r.role, p.suspended, p.created_at, p.gender
  from public.profiles p join auth.users u on u.id = p.id join public.roles r on r.user_id = p.id
  where private.is_admin(auth.uid())
    and (coalesce(_query, '') = '' or p.username ilike '%' || _query || '%' or p.full_name ilike '%' || _query || '%')
  order by p.created_at desc
  limit 100;
$$;
revoke all on function public.admin_users(text) from public, anon;
grant execute on function public.admin_users(text) to authenticated;
