-- Sekiz ilke: içerik bir ilkeye bağlanır, üye kendine ahit yazar, Hizmet panosunda yardım istenir ve teklif edilir.

-- 1. İçerik ilkeye bağlanır ------------------------------------------------
create or replace function private.is_principle(_slug text)
returns boolean language sql immutable set search_path = '' as $$
  select _slug in ('vefa', 'ilim', 'irfan', 'edep', 'muhabbet', 'tezkiye', 'istikamet', 'hizmet');
$$;
revoke all on function private.is_principle(text) from public, anon;
grant execute on function private.is_principle(text) to authenticated;

alter table public.lessons add column if not exists principle text;
alter table public.lessons drop constraint if exists lessons_principle_check;
alter table public.lessons add constraint lessons_principle_check check (principle is null or private.is_principle(principle));
grant insert(principle) on public.lessons to authenticated;
grant update(principle) on public.lessons to authenticated;

alter table public.library_items add column if not exists principle text;
alter table public.library_items drop constraint if exists library_items_principle_check;
alter table public.library_items add constraint library_items_principle_check check (principle is null or private.is_principle(principle));
grant insert(principle) on public.library_items to authenticated;
grant update(principle) on public.library_items to authenticated;

alter table public.events add column if not exists principle text;
alter table public.events drop constraint if exists events_principle_check;
alter table public.events add constraint events_principle_check check (principle is null or private.is_principle(principle));
grant insert(principle) on public.events to authenticated;
grant update(principle) on public.events to authenticated;

alter table public.posts add column if not exists principle text;
alter table public.posts drop constraint if exists posts_principle_check;
alter table public.posts add constraint posts_principle_check check (principle is null or private.is_principle(principle));

create index if not exists lessons_principle_idx on public.lessons(principle) where principle is not null;
create index if not exists library_items_principle_idx on public.library_items(principle) where principle is not null;
create index if not exists events_principle_idx on public.events(principle) where principle is not null;
create index if not exists posts_principle_idx on public.posts(principle) where principle is not null;

create or replace function public.create_post(_data jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  x public.posts;
  anon boolean;
  v_side text := private.my_gender();
  v_principle text := nullif(_data ->> 'principle', '');
begin
  if (select auth.uid()) is null then raise exception 'auth required'; end if;
  if v_side is null then raise exception 'gender required' using errcode = '42501'; end if;
  if v_principle is not null and not private.is_principle(v_principle) then raise exception 'invalid principle'; end if;
  anon := coalesce((_data ->> 'anonymous')::boolean, false);
  insert into public.posts(author_id, title, body, type, area, visibility, status, anonymous, teacher_id, side, principle)
  values (case when anon then null else (select auth.uid()) end, coalesce(_data ->> 'title', ''), coalesce(_data ->> 'body', ''),
    coalesce(_data ->> 'type', 'text'), coalesce(_data ->> 'area', 'dergah'), coalesce(_data ->> 'visibility', 'public'),
    'published', anon, nullif(_data ->> 'teacher_id', '')::uuid, v_side, v_principle)
  returning * into x;
  insert into private.post_owners(post_id, user_id) values (x.id, (select auth.uid()));
  return to_jsonb(x);
end;
$$;
revoke all on function public.create_post(jsonb) from public, anon;
grant execute on function public.create_post(jsonb) to authenticated;

-- 2. Ahit: üyenin kendine verdiği söz. Yalnız sahibi görür. ---------------------
create table if not exists public.ahits (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  principle text not null check (private.is_principle(principle)),
  title text not null check (char_length(btrim(title)) between 2 and 160),
  intention text not null default '' check (char_length(intention) <= 2000),
  starts_on date not null default current_date,
  ends_on date not null,
  letter_id uuid references public.letters(id) on delete set null,
  status text not null default 'active' check (status in ('active', 'kept', 'released')),
  created_at timestamptz not null default now(),
  check (ends_on > starts_on and ends_on <= starts_on + 366)
);
create index if not exists ahits_owner_idx on public.ahits(owner_id, created_at desc);
alter table public.ahits enable row level security;
revoke all on public.ahits from anon, authenticated;
grant select, delete on public.ahits to authenticated;
grant insert(owner_id, principle, title, intention, starts_on, ends_on, letter_id) on public.ahits to authenticated;
grant update(status) on public.ahits to authenticated;
drop policy if exists ahits_owner_all on public.ahits;
create policy ahits_owner_select on public.ahits for select to authenticated using (owner_id = (select auth.uid()));
create policy ahits_owner_insert on public.ahits for insert to authenticated
  with check (owner_id = (select auth.uid()) and (letter_id is null or exists(
    select 1 from public.letters l where l.id = letter_id and l.sender_id = (select auth.uid()) and l.recipient_id = (select auth.uid()))));
create policy ahits_owner_update on public.ahits for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy ahits_owner_delete on public.ahits for delete to authenticated using (owner_id = (select auth.uid()));

-- 3. Hizmet panosu ------------------------------------------------------------
create table if not exists public.service_posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('istek', 'teklif')),
  title text not null check (char_length(btrim(title)) between 3 and 140),
  body text not null default '' check (char_length(body) <= 1500),
  side text not null check (side in ('kadin', 'erkek')),
  status text not null default 'open' check (status in ('open', 'closed')),
  created_at timestamptz not null default now()
);
create index if not exists service_posts_side_idx on public.service_posts(side, status, created_at desc);
alter table public.service_posts enable row level security;
revoke all on public.service_posts from anon, authenticated;
grant select, delete on public.service_posts to authenticated;
grant update(status) on public.service_posts to authenticated;
create policy service_posts_side_read on public.service_posts for select to authenticated
  using (author_id = (select auth.uid()) or (status = 'open' and side = private.my_gender()));
create policy service_posts_owner_update on public.service_posts for update to authenticated
  using (author_id = (select auth.uid())) with check (author_id = (select auth.uid()));
create policy service_posts_owner_delete on public.service_posts for delete to authenticated
  using (author_id = (select auth.uid()) or private.is_admin((select auth.uid())));

create table if not exists public.service_responses (
  post_id uuid not null references public.service_posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
alter table public.service_responses enable row level security;
revoke all on public.service_responses from anon, authenticated;
grant select on public.service_responses to authenticated;
create policy service_responses_read on public.service_responses for select to authenticated
  using (user_id = (select auth.uid()) or exists(select 1 from public.service_posts p where p.id = post_id and p.author_id = (select auth.uid())));

create or replace function public.create_service_post(_kind text, _title text, _body text default '')
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_side text := private.my_gender();
begin
  if (select auth.uid()) is null then raise exception 'auth required' using errcode = '42501'; end if;
  if v_side is null then raise exception 'gender required' using errcode = '42501'; end if;
  if exists(select 1 from public.profiles p where p.id = (select auth.uid()) and p.suspended) then raise exception 'suspended' using errcode = '42501'; end if;
  if (select count(*) from public.service_posts s where s.author_id = (select auth.uid()) and s.status = 'open') >= 10 then
    raise exception 'too many open' using errcode = '54000';
  end if;
  insert into public.service_posts(author_id, kind, title, body, side)
  values ((select auth.uid()), _kind, btrim(_title), btrim(coalesce(_body, '')), v_side)
  returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.create_service_post(text, text, text) from public, anon;
grant execute on function public.create_service_post(text, text, text) to authenticated;

-- "Ben varım": sahibine haber gider; ikisi de görür. Yazışma için arkadaşlık yolu açıktır.
create or replace function public.respond_service_post(_post uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_post public.service_posts;
  v_name text;
begin
  select * into v_post from public.service_posts s where s.id = _post and s.status = 'open';
  if v_post.id is null or v_post.author_id = (select auth.uid()) or not private.same_side((select auth.uid()), v_post.author_id)
    or private.is_blocked((select auth.uid()), v_post.author_id) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  insert into public.service_responses(post_id, user_id) values (_post, (select auth.uid())) on conflict do nothing;
  if found then
    select p.full_name into v_name from public.profiles p where p.id = (select auth.uid());
    perform private.notify(v_post.author_id, 'service',
      case when v_post.kind = 'istek' then 'Yardıma gelen var' else 'Teklifine karşılık var' end,
      coalesce(v_name, 'Bir yol arkadaşı') || ': ' || v_post.title, '/hizmet-panosu');
  end if;
end;
$$;
revoke all on function public.respond_service_post(uuid) from public, anon;
grant execute on function public.respond_service_post(uuid) to authenticated;
