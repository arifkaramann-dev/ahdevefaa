-- Ariflerin satrancı, uzaktan: iki arkadaş kendi telefonundan sırayla oynar.
-- Zar ve bütün hamleler burada olur; istemci tabloya doğrudan dokunamaz.
begin;

create table if not exists public.satranc_games (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null references public.profiles(id) on delete cascade,
  guest_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'invited' check (status in ('invited', 'active', 'finished')),
  host_at integer not null default 5 check (host_at between 1 and 101),
  guest_at integer not null default 5 check (guest_at between 1 and 101),
  turn uuid not null,
  card_open boolean not null default false,
  card_shown boolean not null default false,
  dice_a integer check (dice_a between 1 and 6),
  dice_b integer check (dice_b between 1 and 6),
  rolled_from integer,
  roller uuid,
  rolls integer not null default 0,
  moves integer not null default 0,
  host_seen timestamptz not null default now(),
  guest_seen timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (host_id <> guest_id),
  check (turn in (host_id, guest_id))
);
-- İki kişi arasında aynı anda tek açık oyun olur.
create unique index if not exists satranc_open_pair_idx
  on public.satranc_games (least(host_id, guest_id), greatest(host_id, guest_id)) where status <> 'finished';
create index if not exists satranc_guest_idx on public.satranc_games (guest_id);
create index if not exists satranc_host_idx on public.satranc_games (host_id);

alter table public.satranc_games enable row level security;
drop policy if exists satranc_participant_read on public.satranc_games;
create policy satranc_participant_read on public.satranc_games for select to authenticated
  using (host_id = (select auth.uid()) or guest_id = (select auth.uid()));
revoke all on public.satranc_games from anon, authenticated;

-- Oklar ve yılanlar (src/lib/satranc.ts ile aynı; test ikisini karşılaştırır).
create or replace function private.satranc_jump(_n integer)
returns integer language sql immutable security definer set search_path = '' as $$
  select case _n
    when 24 then 31 when 27 then 46 when 38 then 65 when 41 then 62 when 42 then 53 when 54 then 81 when 60 then 76
    when 73 then 94 when 77 then 84 when 79 then 88 when 80 then 89 when 86 then 95 when 87 then 101
    when 11 then 2 when 21 then 3 when 22 then 13 when 23 then 12 when 29 then 6 when 32 then 4 when 33 then 5
    when 34 then 7 when 39 then 15 when 43 then 14 when 47 then 18 when 91 then 1 when 100 then 10
  end;
$$;
revoke all on function private.satranc_jump(integer) from public, anon, authenticated;

create or replace function private.satranc_allowed(_a uuid, _b uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.are_friends(_a, _b) and private.same_side(_a, _b) and not private.is_blocked(_a, _b);
$$;
revoke all on function private.satranc_allowed(uuid, uuid) from public, anon, authenticated;

-- Oyunun, bakan kişinin gözünden hâli.
create or replace function private.satranc_view(_g public.satranc_games, _me uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', _g.id, 'status', _g.status, 'invited_by_me', _g.host_id = _me,
    'other_name', coalesce((select p.full_name from public.profiles p
      where p.id = case when _g.host_id = _me then _g.guest_id else _g.host_id end), 'Yol arkadaşı'),
    'other_here', coalesce(case when _g.host_id = _me then _g.guest_seen else _g.host_seen end > now() - interval '25 seconds', false),
    'mine', case when _g.host_id = _me then _g.host_at else _g.guest_at end,
    'theirs', case when _g.host_id = _me then _g.guest_at else _g.host_at end,
    'my_turn', _g.turn = _me, 'open', _g.card_open, 'shown', _g.card_shown,
    'dice', case when _g.dice_a is null then null else jsonb_build_array(_g.dice_a, _g.dice_b) end,
    'rolled_from', _g.rolled_from, 'rolled_by_me', _g.roller = _me, 'rolls', _g.rolls, 'moves', _g.moves);
$$;
revoke all on function private.satranc_view(public.satranc_games, uuid) from public, anon, authenticated;

-- Zilde oyun başına tek satır durur; yenisi eskisinin yerine geçer.
create or replace function private.satranc_tell(_user uuid, _game uuid, _title text, _body text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_link text := '/satranc?oyun=' || _game::text;
begin
  delete from public.notifications n where n.user_id = _user and n.link = v_link;
  if _title is not null then perform private.notify(_user, 'friend', _title, _body, v_link); end if;
end;
$$;
revoke all on function private.satranc_tell(uuid, uuid, text, text) from public, anon, authenticated;

create or replace function public.satranc_invite(_other uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_me uuid := auth.uid(); v_game public.satranc_games; v_name text;
begin
  if v_me is null or _other is null or _other = v_me then raise exception 'invalid request'; end if;
  if not private.satranc_allowed(v_me, _other) then raise exception 'not allowed' using errcode = '42501'; end if;
  select * into v_game from public.satranc_games g
  where g.status <> 'finished' and least(g.host_id, g.guest_id) = least(v_me, _other) and greatest(g.host_id, g.guest_id) = greatest(v_me, _other)
  for update;
  if v_game.id is not null then
    if v_game.status = 'invited' and v_game.guest_id = v_me then return public.satranc_respond(v_game.id, true); end if;
    return private.satranc_view(v_game, v_me);
  end if;
  if (select count(*) from public.satranc_games g where g.host_id = v_me and g.status <> 'finished') >= 10 then raise exception 'too many games'; end if;
  delete from public.satranc_games g
  where g.status = 'finished' and least(g.host_id, g.guest_id) = least(v_me, _other) and greatest(g.host_id, g.guest_id) = greatest(v_me, _other);
  insert into public.satranc_games(host_id, guest_id, turn) values (v_me, _other, v_me) returning * into v_game;
  select p.full_name into v_name from public.profiles p where p.id = v_me;
  perform private.satranc_tell(_other, v_game.id, 'Oyuna davet', coalesce(v_name, 'Bir yol arkadaşı') || ' seni Ariflerin satrancına çağırıyor.');
  return private.satranc_view(v_game, v_me);
end;
$$;

create or replace function public.satranc_respond(_id uuid, _accept boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_me uuid := auth.uid(); v_game public.satranc_games; v_name text;
begin
  select * into v_game from public.satranc_games g where g.id = _id and g.guest_id = v_me and g.status = 'invited' for update;
  if v_game.id is null then raise exception 'game not found'; end if;
  perform private.satranc_tell(v_me, _id, null, null);
  if not coalesce(_accept, false) then
    delete from public.satranc_games g where g.id = _id;
    return null;
  end if;
  if not private.satranc_allowed(v_me, v_game.host_id) then raise exception 'not allowed' using errcode = '42501'; end if;
  update public.satranc_games g set status = 'active', guest_seen = now(), moves = g.moves + 1, updated_at = now() where g.id = _id returning * into v_game;
  if v_game.host_seen < now() - interval '25 seconds' then
    select p.full_name into v_name from public.profiles p where p.id = v_me;
    perform private.satranc_tell(v_game.host_id, _id, 'Oyun başladı', coalesce(v_name, 'Arkadaşın') || ' daveti kabul etti, ilk zar sende.');
  end if;
  return private.satranc_view(v_game, v_me);
end;
$$;

-- Oyunu getirir ve "buradayım" der; ekranda olana ayrıca bildirim gitmez.
create or replace function public.satranc_state(_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_me uuid := auth.uid(); v_game public.satranc_games;
begin
  update public.satranc_games g set
    host_seen = case when g.host_id = v_me then now() else g.host_seen end,
    guest_seen = case when g.guest_id = v_me then now() else g.guest_seen end
  where g.id = _id and v_me in (g.host_id, g.guest_id) returning * into v_game;
  if v_game.id is null then return null; end if;
  return private.satranc_view(v_game, v_me);
end;
$$;

create or replace function public.my_satranc_games()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(private.satranc_view(g, auth.uid()) order by g.updated_at desc), '[]'::jsonb)
  from public.satranc_games g where g.status <> 'finished' and auth.uid() in (g.host_id, g.guest_id);
$$;

-- _moves: istemcinin gördüğü son hamle. Eskiyse hiçbir şey yapılmaz, güncel hâl döner (çift dokunma).
create or replace function public.satranc_play(_id uuid, _action text, _moves integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := auth.uid(); v_game public.satranc_games; v_other uuid; v_host boolean;
  v_at integer; v_other_at integer; v_jump integer; v_name text;
begin
  select * into v_game from public.satranc_games g where g.id = _id and v_me in (g.host_id, g.guest_id) for update;
  if v_game.id is null then raise exception 'game not found'; end if;
  if v_game.moves is distinct from _moves then return private.satranc_view(v_game, v_me); end if;
  v_host := v_game.host_id = v_me;
  v_other := case when v_host then v_game.guest_id else v_game.host_id end;
  if v_game.status <> 'active' or v_game.turn <> v_me then raise exception 'not your turn'; end if;
  if not private.satranc_allowed(v_me, v_other) then raise exception 'not allowed' using errcode = '42501'; end if;
  v_at := case when v_host then v_game.host_at else v_game.guest_at end;
  v_other_at := case when v_host then v_game.guest_at else v_game.host_at end;

  if _action = 'roll' and not v_game.card_open then
    v_game.dice_a := 1 + floor(random() * 6)::integer;
    v_game.dice_b := 1 + floor(random() * 6)::integer;
    v_game.rolled_from := v_at;
    v_game.roller := v_me;
    v_game.rolls := v_game.rolls + 1;
    v_at := least(v_at + v_game.dice_a + v_game.dice_b, 101);
    v_game.card_open := true;
    v_game.card_shown := false;
    perform private.satranc_tell(v_me, _id, null, null);
  elsif _action = 'show' and v_game.card_open and not v_game.card_shown then
    v_game.card_shown := true;
  elsif _action = 'next' and v_game.card_open and v_game.card_shown then
    v_jump := private.satranc_jump(v_at);
    if v_jump is not null then
      v_at := v_jump;
    else
      v_game.card_open := false;
      v_game.card_shown := false;
      if v_at = 101 and v_other_at = 101 then
        v_game.status := 'finished';
      elsif v_other_at < 101 then
        v_game.turn := v_other;
      end if;
    end if;
  else
    raise exception 'invalid move';
  end if;

  update public.satranc_games g set
    status = v_game.status, turn = v_game.turn, card_open = v_game.card_open, card_shown = v_game.card_shown,
    dice_a = v_game.dice_a, dice_b = v_game.dice_b, rolled_from = v_game.rolled_from, roller = v_game.roller, rolls = v_game.rolls,
    host_at = case when v_host then v_at else g.host_at end,
    guest_at = case when v_host then g.guest_at else v_at end,
    host_seen = case when v_host then now() else g.host_seen end,
    guest_seen = case when v_host then g.guest_seen else now() end,
    moves = g.moves + 1, updated_at = now()
  where g.id = _id returning * into v_game;

  if v_game.turn = v_other and v_game.status = 'active'
     and coalesce(case when v_host then v_game.guest_seen else v_game.host_seen end, '-infinity') < now() - interval '25 seconds' then
    select p.full_name into v_name from public.profiles p where p.id = v_me;
    perform private.satranc_tell(v_other, _id, 'Zar sende', coalesce(v_name, 'Arkadaşın') || ' oynadı, sıra sende.');
  end if;
  return private.satranc_view(v_game, v_me);
end;
$$;

-- Daveti geri çeker ya da oyunu iki taraf için de kapatır.
create or replace function public.satranc_leave(_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_game public.satranc_games;
begin
  delete from public.satranc_games g where g.id = _id and auth.uid() in (g.host_id, g.guest_id) returning * into v_game;
  if v_game.id is null then return false; end if;
  delete from public.notifications n where n.user_id in (v_game.host_id, v_game.guest_id) and n.link = '/satranc?oyun=' || _id::text;
  return true;
end;
$$;

revoke all on function public.satranc_invite(uuid) from public, anon;
revoke all on function public.satranc_respond(uuid, boolean) from public, anon;
revoke all on function public.satranc_state(uuid) from public, anon;
revoke all on function public.my_satranc_games() from public, anon;
revoke all on function public.satranc_play(uuid, text, integer) from public, anon;
revoke all on function public.satranc_leave(uuid) from public, anon;
grant execute on function public.satranc_invite(uuid) to authenticated;
grant execute on function public.satranc_respond(uuid, boolean) to authenticated;
grant execute on function public.satranc_state(uuid) to authenticated;
grant execute on function public.my_satranc_games() to authenticated;
grant execute on function public.satranc_play(uuid, text, integer) to authenticated;
grant execute on function public.satranc_leave(uuid) to authenticated;

commit;
