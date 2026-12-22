-- İlahiler: YouTube videosu (yalnızca kimliği) ve güfte.
-- Onaylı hocalar ve yöneticiler ekler; yayımlananlar herkese açıktır.
create table if not exists public.hymns (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 200),
  lyrics text not null default '' check (char_length(lyrics) <= 10000),
  poet text not null default '' check (char_length(poet) <= 200),
  performer text not null default '' check (char_length(performer) <= 200),
  video_id text check (video_id is null or video_id ~ '^[A-Za-z0-9_-]{11}$'),
  is_published boolean not null default true,
  created_at timestamptz not null default now(),
  constraint hymns_has_content check (video_id is not null or char_length(btrim(lyrics)) > 0)
);
create index if not exists hymns_published_created_idx on public.hymns(is_published, created_at desc);
create index if not exists hymns_owner_idx on public.hymns(owner_id);

alter table public.hymns enable row level security;
revoke all on public.hymns from anon, authenticated;
grant select on public.hymns to anon, authenticated;
grant insert(owner_id, title, lyrics, poet, performer, video_id, is_published) on public.hymns to authenticated;
grant update(title, lyrics, poet, performer, video_id, is_published) on public.hymns to authenticated;
grant delete on public.hymns to authenticated;

drop policy if exists hymns_public_read on public.hymns;
create policy hymns_public_read on public.hymns for select to anon, authenticated
  using (is_published);
drop policy if exists hymns_author_read on public.hymns;
create policy hymns_author_read on public.hymns for select to authenticated
  using (owner_id = (select auth.uid()) or private.is_admin((select auth.uid())));
drop policy if exists hymns_author_insert on public.hymns;
create policy hymns_author_insert on public.hymns for insert to authenticated
  with check (
    owner_id = (select auth.uid())
    and (private.is_approved_teacher((select auth.uid())) or private.is_admin((select auth.uid())))
  );
drop policy if exists hymns_author_update on public.hymns;
create policy hymns_author_update on public.hymns for update to authenticated
  using (owner_id = (select auth.uid()) or private.is_admin((select auth.uid())))
  with check (owner_id = (select auth.uid()) or private.is_admin((select auth.uid())));
drop policy if exists hymns_author_delete on public.hymns;
create policy hymns_author_delete on public.hymns for delete to authenticated
  using (owner_id = (select auth.uid()) or private.is_admin((select auth.uid())));
