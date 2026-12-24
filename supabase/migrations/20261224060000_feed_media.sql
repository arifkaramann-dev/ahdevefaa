-- Dergâh akışı: paylaşımlara fotoğraf ve video. Dosya yalnızca paylaşanın kendi yüklediği dosya olabilir
-- ve yalnızca aynı taraftaki üyelere açılır.
alter table public.posts add column if not exists video_id text;
alter table public.posts drop constraint if exists posts_video_id_check;
alter table public.posts add constraint posts_video_id_check check (video_id is null or video_id ~ '^[A-Za-z0-9_-]{11}$');

create or replace function private.can_read_media(_path text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(
    select 1 from public.media_files m
    where m.path = _path
      and (
        m.owner_id = auth.uid()
        or exists(
          select 1 from public.message_attachments ma
          join public.messages msg on msg.id = ma.message_id
          where ma.storage_path = _path and private.is_conversation_member(msg.conversation_id, auth.uid())
        )
        or exists(
          select 1 from public.posts p
          join private.post_owners o on o.post_id = p.id and o.user_id = m.owner_id
          where _path = any(p.media_paths) and p.visibility = 'public' and p.status = 'published'
            and p.side is not null and p.side = private.my_gender()
        )
      )
  )
$$;
revoke all on function private.can_read_media(text) from public, anon;
grant execute on function private.can_read_media(text) to authenticated;

create or replace function public.create_post(_data jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  x public.posts;
  anon boolean;
  v_side text := private.my_gender();
  v_principle text := nullif(_data ->> 'principle', '');
  v_video text := nullif(_data ->> 'video_id', '');
  v_paths text[] := coalesce((select array_agg(value) from jsonb_array_elements_text(coalesce(nullif(_data -> 'media_paths', 'null'::jsonb), '[]'::jsonb))), '{}');
begin
  if (select auth.uid()) is null then raise exception 'auth required'; end if;
  if v_side is null then raise exception 'gender required' using errcode = '42501'; end if;
  if v_principle is not null and not private.is_principle(v_principle) then raise exception 'invalid principle'; end if;
  anon := coalesce((_data ->> 'anonymous')::boolean, false);
  -- Dosya yolu paylaşanın kimliğini taşır; anonim paylaşıma dosya eklenmez.
  if anon and cardinality(v_paths) > 0 then raise exception 'anonymous media' using errcode = '22023'; end if;
  if cardinality(v_paths) > 4 or exists(
    select 1 from unnest(v_paths) as chosen(file_path) where not exists(
      select 1 from public.media_files m where m.path = chosen.file_path and m.owner_id = (select auth.uid())
        and (m.mime_type like 'image/%' or m.mime_type like 'video/%')))
  then raise exception 'invalid media' using errcode = '42501'; end if;
  if btrim(coalesce(_data ->> 'body', '')) = '' and cardinality(v_paths) = 0 and v_video is null then
    raise exception 'empty post' using errcode = '22023';
  end if;
  insert into public.posts(author_id, title, body, type, area, visibility, status, anonymous, teacher_id, side, principle, media_paths, video_id)
  values (case when anon then null else (select auth.uid()) end, coalesce(_data ->> 'title', ''), coalesce(_data ->> 'body', ''),
    coalesce(_data ->> 'type', 'text'), coalesce(_data ->> 'area', 'dergah'), coalesce(_data ->> 'visibility', 'public'),
    'published', anon, nullif(_data ->> 'teacher_id', '')::uuid, v_side, v_principle, v_paths, v_video)
  returning * into x;
  insert into private.post_owners(post_id, user_id) values (x.id, (select auth.uid()));
  return to_jsonb(x);
end;
$$;
revoke all on function public.create_post(jsonb) from public, anon;
grant execute on function public.create_post(jsonb) to authenticated;
