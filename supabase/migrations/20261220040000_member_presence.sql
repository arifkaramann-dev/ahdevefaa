-- Ahde Vefa: "çevrim içi" göstergesi (presence).
--
-- Gizlilik: çevrim içi bilgisi yalnızca kişinin zaten yazışabildiği kişilere
-- (public.my_contacts) görünür; herkes kendi durumunu kapatabilir. Engellenen
-- kişiler my_contacts içinde zaten yer almaz. Konum, cihaz veya sayfa bilgisi
-- tutulmaz; yalnızca "son görülme" zamanı saklanır.

begin;

create table if not exists public.member_presence (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  last_seen_at timestamptz not null default now(),
  show_online boolean not null default true
);

alter table public.member_presence enable row level security;
drop policy if exists member_presence_self_read on public.member_presence;
create policy member_presence_self_read on public.member_presence for select to authenticated
  using (user_id = (select auth.uid()));
revoke all on public.member_presence from anon, authenticated;
grant select on public.member_presence to authenticated;

-- Çağıranın "son görülme" zamanını günceller; görünürlük tercihine dokunmaz.
create or replace function public.touch_presence()
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not authenticated' using errcode = '42501'; end if;
  insert into public.member_presence(user_id, last_seen_at)
  values (auth.uid(), now())
  on conflict (user_id) do update set last_seen_at = excluded.last_seen_at;
end;
$$;

create or replace function public.set_presence_visibility(_show boolean)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not authenticated' using errcode = '42501'; end if;
  insert into public.member_presence(user_id, show_online)
  values (auth.uid(), coalesce(_show, true))
  on conflict (user_id) do update set show_online = excluded.show_online;
  return coalesce(_show, true);
end;
$$;

-- Yazışabildiğim kişiler arasında son 5 dakikada görülmüş ve görünürlüğü açık olanlar.
create or replace function public.online_contacts()
returns table(id uuid)
language sql stable security definer set search_path = '' as $$
  select c.id
  from public.my_contacts() c
  join public.member_presence p on p.user_id = c.id
  join public.profiles pr on pr.id = c.id and not pr.suspended
  where auth.uid() is not null
    and p.show_online
    and p.last_seen_at > now() - interval '5 minutes';
$$;

revoke all on function public.touch_presence() from public, anon;
revoke all on function public.set_presence_visibility(boolean) from public, anon;
revoke all on function public.online_contacts() from public, anon;
grant execute on function public.touch_presence() to authenticated;
grant execute on function public.set_presence_visibility(boolean) to authenticated;
grant execute on function public.online_contacts() to authenticated;

commit;
