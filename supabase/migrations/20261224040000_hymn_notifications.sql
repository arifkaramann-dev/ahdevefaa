-- Yeni ilahi yayımlanınca üyelere bir kez bildirim gider.
create or replace function private.on_hymn_published()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.is_published and (tg_op = 'INSERT' or not coalesce(old.is_published, false)) then
    insert into private.published_notices(content_id) values (new.id) on conflict do nothing;
    if found then
      perform private.notify_all('lesson', 'Yeni ilahi: ' || left(new.title, 100),
        'İlahiler bölümünde seni bekliyor.', '/ilahiler', new.owner_id);
    end if;
  end if;
  return new;
end;
$$;
revoke all on function private.on_hymn_published() from public, anon, authenticated;

drop trigger if exists hymns_notify_published on public.hymns;
create trigger hymns_notify_published after insert or update of is_published on public.hymns
  for each row execute function private.on_hymn_published();
