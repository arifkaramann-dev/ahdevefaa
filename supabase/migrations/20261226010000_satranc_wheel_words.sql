-- Zarın yerini çarkıfelek aldı: bildirim sözleri güncellendi, kurallar aynı.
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
    perform private.satranc_tell(v_game.host_id, _id, 'Oyun başladı', coalesce(v_name, 'Arkadaşın') || ' daveti kabul etti, çarkı ilk sen çevir.');
  end if;
  return private.satranc_view(v_game, v_me);
end;
$$;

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
    perform private.satranc_tell(v_other, _id, 'Sıra sende', coalesce(v_name, 'Arkadaşın') || ' oynadı, çarkı sen çevir.');
  end if;
  return private.satranc_view(v_game, v_me);
end;
$$;
