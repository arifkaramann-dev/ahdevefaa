-- Yayın bildirimi her kayıt için bir kez gider; "Güne başlarken" bildirimi kendi sekmesini açar.
create table if not exists private.published_notices (
  content_id uuid primary key,
  created_at timestamptz not null default now()
);
revoke all on private.published_notices from public, anon, authenticated;

-- Daha önce duyurulmuş kayıtlar (şu an taslak olsalar da) yeniden duyurulmaz.
insert into private.published_notices(content_id)
select l.id from public.lessons l where l.is_published
  or exists (select 1 from public.notifications n where n.kind = 'lesson' and n.title = 'Yeni sohbet: ' || left(l.title, 100))
union
select e.id from public.events e where e.is_published
  or exists (select 1 from public.notifications n where n.kind = 'lesson' and n.title = 'Yeni buluşma: ' || left(e.title, 100))
on conflict do nothing;

create or replace function private.on_lesson_published()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.is_published and (tg_op = 'INSERT' or not coalesce(old.is_published, false)) then
    insert into private.published_notices(content_id) values (new.id) on conflict do nothing;
    if found then
      perform private.notify_all('lesson', 'Yeni sohbet: ' || left(new.title, 100),
        case when new.featured_on is null then 'Sohbetler bölümünde seni bekliyor.' else 'Güne başlarken bölümünde seni bekliyor.' end,
        case when new.featured_on is null then '/conversations' else '/conversations?tur=sabah' end, new.teacher_id);
    end if;
  end if;
  return new;
end;
$$;

create or replace function private.on_event_published()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.is_published and (tg_op = 'INSERT' or not coalesce(old.is_published, false)) then
    insert into private.published_notices(content_id) values (new.id) on conflict do nothing;
    if found then
      perform private.notify_all('lesson', 'Yeni buluşma: ' || left(new.title, 100),
        'Ayrıntılar Buluşmalar bölümünde.', '/events', new.created_by);
    end if;
  end if;
  return new;
end;
$$;
revoke all on function private.on_lesson_published() from public, anon, authenticated;
revoke all on function private.on_event_published() from public, anon, authenticated;

-- Daha önce gönderilmiş bildirimler de doğru yere gitsin.
update public.notifications n set link = '/conversations?tur=sabah'
where n.kind = 'lesson' and n.link = '/conversations'
  and exists (select 1 from public.lessons l where l.featured_on is not null and n.title = 'Yeni sohbet: ' || left(l.title, 100));
