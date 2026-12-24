-- "Güne başlarken": her sabah, sabah namazı vakti girince en son sabah videosu bildirim olarak gelir.
-- Vakit, kişinin kayıtlı konumuna göredir; konum yoksa İstanbul esas alınır. Tercih anahtarı: 'morning'.

create or replace function private.queue_morning_video(_now timestamptz default now())
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_count integer := 0;
  v_row record;
  v_title text;
begin
  for v_row in
    with m as (
      select p.id as user_id,
        case when s.latitude is not null and s.longitude is not null then s.latitude::double precision else 41.01 end as lat,
        case when s.latitude is not null and s.longitude is not null then s.longitude::double precision else 28.98 end as lon,
        (_now at time zone coalesce(s.timezone, 'Europe/Istanbul'))::date as day
      from public.profiles p
      left join public.reminder_settings s on s.user_id = p.id
      where not coalesce(p.suspended, false)
        and (p.notification_preferences -> 'morning') is distinct from 'false'::jsonb
    )
    select m.user_id, m.day
    from m cross join lateral private.prayer_utc(m.lat, m.lon, m.day) t
    where t.slot = 'Sabah' and _now >= t.at and _now < t.at + interval '1 hour'
      and not exists (select 1 from private.reminder_log g where g.user_id = m.user_id and g.key = 'sabah-video' and g.day = m.day)
  loop
    -- Bugün sayfasındaki seçimle aynı: o güne ya da en yakın geçmiş güne ayrılmış yayımlanmış video.
    select l.title into v_title from public.lessons l
    where l.is_published and l.video_id is not null and l.featured_on <= v_row.day
    order by l.featured_on desc, l.created_at desc limit 1;
    continue when not found;

    insert into private.reminder_log(user_id, key, day) values (v_row.user_id, 'sabah-video', v_row.day)
    on conflict do nothing;
    if found then
      -- Her gün yenisi gelir; eskiler listede birikmez.
      delete from public.notifications where user_id = v_row.user_id and kind = 'morning';
      perform private.notify(v_row.user_id, 'morning', 'Hayırlı sabahlar', 'Güne başlarken beraber dinleyelim: ' || v_title, '/journey');
      v_count := v_count + 1;
    end if;
  end loop;
  return v_count;
end;
$$;
revoke all on function private.queue_morning_video(timestamptz) from public, anon, authenticated;

-- Ayrı iş: burada bir aksama olursa vakit ve görev hatırlatmaları etkilenmez.
-- Sıraya konan bildirimi mevcut 'ahde-reminders' işi en geç bir dakika içinde gönderir.
do $outer$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('ahde-morning-video', '* * * * *', 'select private.queue_morning_video();');
  end if;
end;
$outer$;
