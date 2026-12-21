-- Beş vakte birden eklenen işler ve vakitten sonra hatırlatma.

-- Eksi dakika = vakitten sonra (ör. -15: ezandan 15 dakika sonra).
alter table public.routines drop constraint if exists routines_remind_minutes_check;
alter table public.routines add constraint routines_remind_minutes_check check (remind_minutes is null or remind_minutes between -180 and 180);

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
        case when v_row.remind_minutes <= 0 then 'Vakti geldi.' else v_row.remind_minutes || ' dakika sonra.' end, '/journey');
      v_count := v_count + 1;
    end if;
  end loop;

  delete from private.reminder_log where day < (_now at time zone 'UTC')::date - 3;
  return v_count;
end;
$$;
revoke all on function private.queue_due_reminders(timestamptz) from public, anon, authenticated;

-- Şablon beş vaktin hepsine birden bağlanabilir; eklenince her vakte ayrı bir iş açılır.
alter table public.routine_templates drop constraint if exists routine_templates_anchor_prayer_check;
alter table public.routine_templates add constraint routine_templates_anchor_prayer_check
  check (anchor_prayer in ('none','Sabah','Öğle','İkindi','Akşam','Yatsı','Beş vakit'));
update public.routine_templates set anchor_prayer = 'Beş vakit', updated_at = now()
where owner_id is null and kind = 'evrad' and title = 'Namaz sonrası tesbihat' and anchor_prayer = 'none';
