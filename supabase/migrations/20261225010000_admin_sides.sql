-- Yönetim de haremlik-selamlık: yönetici yalnız kendi tarafını görür ve yönetir (yöneticiler dahil).
create or replace function private.admin_over(_target uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.is_admin((select auth.uid()))
    and (_target = (select auth.uid()) or private.same_side((select auth.uid()), _target));
$$;
revoke all on function private.admin_over(uuid) from public, anon;
grant execute on function private.admin_over(uuid) to authenticated;

-- Şikâyetin tarafı: hakkında şikâyet edilenin tarafı; bilinmiyorsa şikâyet edenin.
create or replace function private.report_side(_report uuid)
returns text language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select p.gender from public.profiles p where p.id = case r.target_type
      when 'post' then (select o.user_id from private.post_owners o where o.post_id = r.target_id)
      when 'comment' then (select c.author_id from public.comments c where c.id = r.target_id)
      when 'user' then r.target_id end),
    (select p.gender from public.profiles p where p.id = r.reporter_id))
  from public.reports r where r.id = _report;
$$;
revoke all on function private.report_side(uuid) from public, anon, authenticated;

create or replace function public.admin_users(_query text default '')
returns table(id uuid, full_name text, username text, email text, role text, suspended boolean, created_at timestamptz, gender text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.full_name, p.username, u.email::text, r.role, p.suspended, p.created_at, p.gender
  from public.profiles p join auth.users u on u.id = p.id join public.roles r on r.user_id = p.id
  where private.admin_over(p.id)
    and (coalesce(_query, '') = '' or p.username ilike '%' || _query || '%' or p.full_name ilike '%' || _query || '%')
  order by p.created_at desc
  limit 100;
$$;

-- Henüz seçim yapmamış üyelerin yalnız sayısı görünür.
create or replace function public.admin_undecided_count()
returns integer language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.profiles p where p.gender is null and private.is_admin((select auth.uid()));
$$;
revoke all on function public.admin_undecided_count() from public, anon;
grant execute on function public.admin_undecided_count() to authenticated;

create or replace function public.admin_report_queue()
returns table(id uuid, reporter_id uuid, reporter_name text, target_type text, target_id uuid, target_excerpt text, reason text, status text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select r.id,
    case when private.admin_over(r.reporter_id) then r.reporter_id end,
    case when private.admin_over(r.reporter_id) then rp.full_name else 'Üye' end,
    r.target_type, r.target_id,
    left(coalesce(
      case r.target_type
        when 'post' then (select p.body from public.posts p where p.id = r.target_id)
        when 'comment' then (select c.body from public.comments c where c.id = r.target_id)
        when 'user' then (select u.full_name || ' (@' || u.username || ')' from public.profiles u where u.id = r.target_id)
      end, 'İçerik bulunamadı'), 280),
    r.reason, r.status, r.created_at
  from public.reports r
  left join public.profiles rp on rp.id = r.reporter_id
  where private.is_admin((select auth.uid())) and private.report_side(r.id) = private.my_gender()
  order by (r.status in ('open', 'reviewing')) desc, r.created_at desc
  limit 200
$$;

create or replace function public.admin_resolve_report(_report_id uuid, _status text, _remove_target boolean default false)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_report public.reports;
begin
  if not private.is_admin(auth.uid()) then raise exception 'not allowed' using errcode = '42501'; end if;
  if _status not in ('reviewing', 'resolved', 'dismissed') then raise exception 'invalid status'; end if;
  select * into v_report from public.reports where id = _report_id for update;
  if v_report.id is null then raise exception 'not found'; end if;
  if private.report_side(v_report.id) is distinct from private.my_gender() or private.my_gender() is null then
    raise exception 'not allowed' using errcode = '42501';
  end if;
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

create or replace function public.admin_set_role(_user_id uuid, _role text)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if not private.admin_over(_user_id) or _role not in ('member', 'dervish', 'teacher', 'admin') then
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

create or replace function public.admin_set_suspension(_user_id uuid, _suspended boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if not private.admin_over(_user_id) or _user_id = auth.uid() then raise exception 'not allowed' using errcode = '42501'; end if;
  update public.profiles set suspended = _suspended, updated_at = now() where id = _user_id;
  return jsonb_build_object('user_id', _user_id, 'suspended', _suspended);
end;
$$;

-- Taraf değiştirmek ayrımı aşmaya yaramasın: yönetici kendisinin ya da başka yöneticinin tarafını değiştiremez.
create or replace function public.admin_set_gender(_user uuid, _gender text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.admin_over(_user) or private.is_admin(_user) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  perform private.apply_gender(_user, _gender);
  insert into public.audit_logs(actor_id, action, target_id, details)
  values (auth.uid(), 'set_gender', _user, jsonb_build_object('gender', _gender));
end;
$$;

create or replace function public.set_my_gender(_gender text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then raise exception 'auth required' using errcode = '42501'; end if;
  if private.my_gender() is not null then raise exception 'already set' using errcode = '42501'; end if;
  if private.is_admin((select auth.uid())) then raise exception 'not allowed' using errcode = '42501'; end if;
  perform private.apply_gender((select auth.uid()), _gender);
end;
$$;

drop policy if exists teacher_requests_owner on public.teacher_requests;
create policy teacher_requests_owner on public.teacher_requests for select to authenticated
  using (user_id = (select auth.uid()) or private.admin_over(user_id));

create or replace function public.approve_teacher(_request_id uuid, _approve boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  x public.teacher_requests;
begin
  select * into x from public.teacher_requests where id = _request_id for update;
  if x.id is null or not private.admin_over(x.user_id) then raise exception 'not allowed' using errcode = '42501'; end if;
  if x.status <> 'pending' then raise exception 'request already decided'; end if;
  update public.teacher_requests
    set status = case when _approve then 'approved' else 'rejected' end, decided_at = now()
    where id = x.id;
  if _approve then
    insert into public.teachers(id, display_name, bio, approved)
    select x.user_id, p.full_name, x.bio, true from public.profiles p where p.id = x.user_id
    on conflict (id) do update set display_name = excluded.display_name, bio = excluded.bio, approved = true;
    update public.roles set role = 'teacher', updated_at = now() where user_id = x.user_id;
  end if;
  return jsonb_build_object('id', x.id, 'approved', _approve);
end;
$$;

drop policy if exists events_author_read on public.events;
create policy events_author_read on public.events for select to authenticated
  using (created_by = (select auth.uid()) or (private.is_admin((select auth.uid())) and audience = private.my_gender()));
drop policy if exists events_author_update on public.events;
create policy events_author_update on public.events for update to authenticated
  using (created_by = (select auth.uid()) or (private.is_admin((select auth.uid())) and audience = private.my_gender()))
  with check (created_by = (select auth.uid()) or (private.is_admin((select auth.uid())) and audience = private.my_gender()));
drop policy if exists events_author_delete on public.events;
create policy events_author_delete on public.events for delete to authenticated
  using (created_by = (select auth.uid()) or (private.is_admin((select auth.uid())) and audience = private.my_gender()));

drop policy if exists comments_admin_delete on public.comments;
create policy comments_admin_delete on public.comments for delete to authenticated using (private.admin_over(author_id));
drop policy if exists service_posts_owner_delete on public.service_posts;
create policy service_posts_owner_delete on public.service_posts for delete to authenticated
  using (author_id = (select auth.uid()) or private.admin_over(author_id));

-- Bize yazılanlar: isimsiz ve henüz seçim yapmamış olanlarınki ortaktır, ötekiler kendi tarafının yöneticisine gider.
create or replace function private.feedback_visible(_admin uuid, _sender uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.is_admin(_admin) and (_sender is null or _sender = _admin or private.same_side(_admin, _sender)
    or exists(select 1 from public.profiles p where p.id = _sender and p.gender is null));
$$;
revoke all on function private.feedback_visible(uuid, uuid) from public, anon;
grant execute on function private.feedback_visible(uuid, uuid) to authenticated;
drop policy if exists feedback_admin_read on public.feedback;
create policy feedback_admin_read on public.feedback for select to authenticated
  using (private.feedback_visible((select auth.uid()), user_id));
drop policy if exists feedback_admin_update on public.feedback;
create policy feedback_admin_update on public.feedback for update to authenticated
  using (private.feedback_visible((select auth.uid()), user_id))
  with check (private.feedback_visible((select auth.uid()), user_id));

create or replace function public.submit_feedback(_kind text, _message text, _page text default '', _contact text default '')
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := (select auth.uid());
  v_id uuid;
  v_admin record;
  v_label text;
begin
  if v_user is not null and (select count(*) from public.feedback f where f.user_id = v_user and f.created_at > now() - interval '1 hour') >= 10 then
    raise exception 'Biraz sonra yeniden dene.' using errcode = '54000';
  end if;
  insert into public.feedback(user_id, kind, message, page, contact)
  values (v_user, _kind, btrim(_message), left(coalesce(_page, ''), 200), left(btrim(coalesce(_contact, '')), 200))
  returning id into v_id;
  v_label := case _kind when 'oneri' then 'Yeni öneri' when 'sikayet' then 'Yeni şikâyet' when 'hata' then 'Hata bildirimi' else 'Geliştirme isteği' end;
  for v_admin in select r.user_id from public.roles r where private.feedback_visible(r.user_id, v_user) loop
    perform private.notify(v_admin.user_id, 'feedback', v_label, left(btrim(_message), 140), '/admin?tab=feedback');
  end loop;
  return v_id;
end;
$$;
