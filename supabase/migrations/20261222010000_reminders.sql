-- Hatırlatıcılar: ezandan önce haber ve göreve hatırlatma. Kişi isterse açar, isterse kapatır.
-- Vakitler güneşin konumundan hesaplanır (src/lib/prayer-times.ts ile aynı formül; yaklaşık).

-- 1. Konum ve vakit hatırlatıcı ayarları (yalnız sahibi) ---------------------
create table if not exists public.reminder_settings (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  place text not null default '' check (char_length(place) <= 80),
  latitude numeric(5, 2) check (latitude between -66 and 66),
  longitude numeric(6, 2) check (longitude between -180 and 180),
  timezone text not null default 'Europe/Istanbul' check (char_length(timezone) between 3 and 60),
  -- {"Sabah": 15, "Akşam": 10}: vakitten kaç dakika önce; olmayan vakit için hatırlatma yok.
  prayer_minutes jsonb not null default '{}'::jsonb check (jsonb_typeof(prayer_minutes) = 'object'),
  updated_at timestamptz not null default now()
);
alter table public.reminder_settings enable row level security;
revoke all on public.reminder_settings from anon, authenticated;
grant select, insert, update, delete on public.reminder_settings to authenticated;
create policy reminder_settings_owner on public.reminder_settings for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create or replace function private.valid_timezone(_tz text)
returns boolean language plpgsql stable set search_path = '' as $$
begin
  perform now() at time zone _tz;
  return true;
exception when others then
  return false;
end;
$$;
alter table public.reminder_settings drop constraint if exists reminder_settings_timezone_check;
alter table public.reminder_settings add constraint reminder_settings_timezone_check check (private.valid_timezone(timezone));
revoke all on function private.valid_timezone(text) from public, anon;
grant execute on function private.valid_timezone(text) to authenticated;

-- 2. Göreve hatırlatma: işin saatinden ya da bağlı olduğu vakitten kaç dakika önce.
alter table public.routines add column if not exists remind_minutes smallint;
alter table public.routines drop constraint if exists routines_remind_minutes_check;
alter table public.routines add constraint routines_remind_minutes_check check (remind_minutes is null or remind_minutes between 0 and 180);

-- 3. Vakit hesabı (UTC) ----------------------------------------------------------
create or replace function private.prayer_utc(_lat double precision, _lon double precision, _day date)
returns table(slot text, at timestamptz)
language plpgsql immutable set search_path = '' as $$
declare
  d double precision := (_day - date '2000-01-01') - _lon / 360;
  g double precision := 357.529 + 0.98560028 * d;
  q double precision := 280.459 + 0.98564736 * d;
  l double precision;
  e double precision := 23.439 - 0.00000036 * d;
  ra double precision;
  decl double precision;
  eqt double precision;
  noon double precision;
  asr_alt double precision;
  base timestamptz := (_day::timestamp at time zone 'UTC');
begin
  l := q + 1.915 * sind(g) + 0.02 * sind(2 * g);
  ra := atan2d(cosd(e) * sind(l), cosd(l)) / 15;
  ra := ra - 24 * floor(ra / 24);
  decl := asind(sind(e) * sind(l));
  eqt := q / 15 - ra + 12;
  eqt := eqt - 24 * floor(eqt / 24) - 12;
  noon := 12 - _lon / 15 - eqt;
  asr_alt := atand(1 / (1 + tand(abs(_lat - decl))));
  return query select s.slot, base + make_interval(mins => round(s.hours * 60)::int) from (values
    ('Sabah', noon - acosd(greatest(-1, least(1, (-sind(18) - sind(decl) * sind(_lat)) / (cosd(decl) * cosd(_lat))))) / 15),
    ('Öğle', noon),
    ('İkindi', noon + acosd(greatest(-1, least(1, (sind(asr_alt) - sind(_lat) * sind(decl)) / (cosd(_lat) * cosd(decl))))) / 15),
    ('Akşam', noon + acosd(greatest(-1, least(1, (-sind(0.833) - sind(decl) * sind(_lat)) / (cosd(decl) * cosd(_lat))))) / 15),
    ('Yatsı', noon + acosd(greatest(-1, least(1, (-sind(17) - sind(decl) * sind(_lat)) / (cosd(decl) * cosd(_lat))))) / 15)
  ) as s(slot, hours);
end;
$$;
revoke all on function private.prayer_utc(double precision, double precision, date) from public, anon, authenticated;

-- 4. Sıraya koyma: dakikada bir çalışır, zamanı gelen hatırlatmayı bir kez bildirime çevirir.
create table if not exists private.reminder_log (
  user_id uuid not null references public.profiles(id) on delete cascade,
  key text not null,
  day date not null,
  created_at timestamptz not null default now(),
  primary key (user_id, key, day)
);
create index if not exists reminder_log_day_idx on private.reminder_log(day);

create or replace function private.queue_due_reminders(_now timestamptz default now())
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_count integer := 0;
  v_row record;
begin
  -- Vakit hatırlatmaları
  for v_row in
    with s as (
      select r.user_id, r.latitude::double precision lat, r.longitude::double precision lon, r.timezone, r.prayer_minutes,
             (_now at time zone r.timezone)::date as day
      from public.reminder_settings r
      join public.profiles p on p.id = r.user_id and not p.suspended
      where r.latitude is not null and r.longitude is not null and r.prayer_minutes <> '{}'::jsonb
    )
    select s.user_id, s.day, t.slot, t.at, (s.prayer_minutes ->> t.slot)::int as minutes
    from s cross join lateral private.prayer_utc(s.lat, s.lon, s.day) t
    where jsonb_typeof(s.prayer_minutes -> t.slot) = 'number'
      and _now >= t.at - make_interval(mins => (s.prayer_minutes ->> t.slot)::int)
      and _now < t.at
  loop
    insert into private.reminder_log(user_id, key, day) values (v_row.user_id, 'vakit:' || v_row.slot, v_row.day)
    on conflict do nothing;
    if found then
      perform private.notify(v_row.user_id, 'reminder', v_row.slot || ' vakti yaklaşıyor',
        case when v_row.minutes = 0 then 'Vakit girdi.' else v_row.minutes || ' dakika sonra ' || lower(v_row.slot) || ' ezanı.' end,
        '/journey');
      v_count := v_count + 1;
    end if;
  end loop;

  -- Görev hatırlatmaları
  for v_row in
    with r as (
      select rt.id, rt.user_id, rt.title, rt.remind_minutes, rt.scheduled_time, rt.anchor_prayer, rt.frequency,
             rt.days_of_week, rt.start_date, rt.due_date,
             coalesce(st.timezone, 'Europe/Istanbul') as tz, st.latitude::double precision lat, st.longitude::double precision lon,
             (_now at time zone coalesce(st.timezone, 'Europe/Istanbul'))::date as day
      from public.routines rt
      join public.profiles p on p.id = rt.user_id and not p.suspended
      left join public.reminder_settings st on st.user_id = rt.user_id
      where rt.remind_minutes is not null and not rt.is_archived
        and (rt.scheduled_time is not null or rt.anchor_prayer <> 'none')
    ),
    due as (
      select r.*,
        case when r.scheduled_time is not null then (r.day + r.scheduled_time) at time zone r.tz
             when r.lat is not null then (select t.at from private.prayer_utc(r.lat, r.lon, r.day) t where t.slot = r.anchor_prayer)
        end as target
      from r
      where r.day >= r.start_date and (r.due_date is null or r.day <= r.due_date)
        and case r.frequency
          when 'once' then r.day = r.start_date
          when 'daily' then true
          when 'weekdays' then extract(dow from r.day) between 1 and 5
          when 'weekly' then case when cardinality(r.days_of_week) > 0 then extract(dow from r.day)::smallint = any(r.days_of_week)
                                  else extract(dow from r.day) = extract(dow from r.start_date) end
          else extract(day from r.day) = extract(day from r.start_date)
        end
        and not exists(select 1 from public.routine_logs lg where lg.routine_id = r.id and lg.date = r.day and lg.completed)
    )
    select * from due
    where target is not null
      and _now >= target - make_interval(mins => remind_minutes)
      and _now < target - make_interval(mins => remind_minutes) + interval '30 minutes'
  loop
    insert into private.reminder_log(user_id, key, day) values (v_row.user_id, 'is:' || v_row.id::text, v_row.day)
    on conflict do nothing;
    if found then
      perform private.notify(v_row.user_id, 'reminder', v_row.title,
        case when v_row.remind_minutes = 0 then 'Vakti geldi.' else v_row.remind_minutes || ' dakika sonra.' end, '/journey');
      v_count := v_count + 1;
    end if;
  end loop;

  delete from private.reminder_log where day < (_now at time zone 'UTC')::date - 3;
  return v_count;
end;
$$;
revoke all on function private.queue_due_reminders(timestamptz) from public, anon, authenticated;

-- 5. Dakikada bir: hatırlatmaları sıraya koy, bekleyen bildirim varsa sunucuya "gönder" de.
do $outer$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron')
     and exists (select 1 from pg_available_extensions where name = 'pg_net') then
    create extension if not exists pg_cron with schema pg_catalog;
    create extension if not exists pg_net with schema extensions;
    perform cron.schedule('ahde-reminders', '* * * * *', $job$
      select private.queue_due_reminders();
      select net.http_post(
        url := 'https://ahdevefaa.onrender.com/api/push/dispatch',
        body := '{}'::jsonb,
        headers := '{"Content-Type": "application/json"}'::jsonb,
        timeout_milliseconds := 60000
      ) where exists (select 1 from public.notifications n where n.push_sent_at is null and n.created_at > now() - interval '1 day');
    $job$);
  end if;
end;
$outer$;
