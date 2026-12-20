-- Bugün (gün planlayıcı): kişiye ait, düzenlenebilir iş kategorileri.
-- Her üye beş varsayılan kategoriyle başlar; adlarını, renklerini değiştirebilir,
-- yenilerini ekleyebilir veya silebilir. Silinen kategorinin işleri kategorisiz kalır.
begin;

create table if not exists public.routine_categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 40),
  tone text not null default 'forest' check (tone in ('forest','gold','stone','plum','blue')),
  position smallint not null default 0 check (position between 0 and 100),
  created_at timestamptz not null default now(),
  unique (user_id, name)
);

create index if not exists routine_categories_user_idx on public.routine_categories(user_id, position);

alter table public.routine_categories enable row level security;

drop policy if exists routine_categories_owner_all on public.routine_categories;
create policy routine_categories_owner_all on public.routine_categories for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

revoke all on public.routine_categories from anon, authenticated;
grant select, insert, delete on public.routine_categories to authenticated;
grant update (name, tone, position) on public.routine_categories to authenticated;

alter table public.routines
  add column if not exists category_id uuid references public.routine_categories(id) on delete set null;

create index if not exists routines_category_idx on public.routines(category_id);

-- Bir iş yalnızca sahibinin kendi kategorisine bağlanabilir.
drop policy if exists routines_owner_all on public.routines;
create policy routines_owner_all on public.routines for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and (category_id is null or exists (
      select 1 from public.routine_categories c
      where c.id = category_id and c.user_id = (select auth.uid())
    ))
  );

-- Varsayılan kategoriler.
create or replace function private.seed_routine_categories(_user uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.routine_categories(user_id, name, tone, position)
  values (_user, 'İbadet', 'forest', 0),
         (_user, 'İlim', 'gold', 1),
         (_user, 'İş', 'stone', 2),
         (_user, 'Ev ve aile', 'plum', 3),
         (_user, 'Sağlık', 'blue', 4)
  on conflict (user_id, name) do nothing;
$$;

revoke all on function private.seed_routine_categories(uuid) from public, anon, authenticated;

create or replace function private.seed_routine_categories_for_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.seed_routine_categories(new.id);
  return new;
end;
$$;

revoke all on function private.seed_routine_categories_for_profile() from public, anon, authenticated;

drop trigger if exists profiles_seed_routine_categories on public.profiles;
create trigger profiles_seed_routine_categories
  after insert on public.profiles
  for each row execute function private.seed_routine_categories_for_profile();

-- Mevcut üyeler.
select private.seed_routine_categories(p.id) from public.profiles p;

commit;
