-- Namaz hatırlatmaları zilde kalmaz: telefona gider, yarım saat sonra listeden silinir.
create or replace function private.clear_prayer_reminders(_now timestamptz default now())
returns integer language plpgsql security definer set search_path = '' as $$
declare v_count integer;
begin
  delete from public.notifications n
  where n.kind = 'reminder' and n.created_at < _now - interval '30 minutes'
    and n.title in ('Sabah vakti yaklaşıyor', 'Öğle vakti yaklaşıyor', 'İkindi vakti yaklaşıyor', 'Akşam vakti yaklaşıyor', 'Yatsı vakti yaklaşıyor');
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;
revoke all on function private.clear_prayer_reminders(timestamptz) from public, anon, authenticated;

do $outer$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('ahde-clear-prayer', '*/5 * * * *', 'select private.clear_prayer_reminders();');
  end if;
end;
$outer$;
