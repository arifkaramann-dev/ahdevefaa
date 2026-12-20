-- Mektep: structured curriculum. Lesson texts live in the repository
-- (content/mektep/*.md) so every change is versioned; the database stores
-- only who approved which exact text (content hash), each member's progress
-- and their private answers. Spiritual growth is never scored: progress is a
-- set of three self-reported steps, answers are visible only to their owner.

create table if not exists public.mektep_reviews (
  lesson_slug text primary key check (lesson_slug ~ '^ders-[0-9]{2}$'),
  content_hash text not null check (content_hash ~ '^[0-9a-f]{64}$'),
  status text not null check (status in ('published', 'withdrawn')),
  note text not null default '' check (char_length(note) <= 1000),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz not null default now()
);

create table if not exists public.mektep_progress (
  user_id uuid not null references auth.users(id) on delete cascade,
  lesson_slug text not null check (lesson_slug ~ '^ders-[0-9]{2}$'),
  read_at timestamptz,
  assessed_at timestamptz,
  practiced_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (user_id, lesson_slug)
);

create table if not exists public.mektep_answers (
  user_id uuid not null references auth.users(id) on delete cascade,
  lesson_slug text not null check (lesson_slug ~ '^ders-[0-9]{2}$'),
  -- d = değerlendirme, m = muhasebe, u = uygulama notu
  question_key text not null check (question_key ~ '^[dmu][0-9]{1,2}$'),
  body text not null check (char_length(body) between 1 and 5000),
  updated_at timestamptz not null default now(),
  primary key (user_id, lesson_slug, question_key)
);

alter table public.mektep_reviews enable row level security;
alter table public.mektep_progress enable row level security;
alter table public.mektep_answers enable row level security;
revoke all on public.mektep_reviews from anon, authenticated;
revoke all on public.mektep_progress from anon, authenticated;
revoke all on public.mektep_answers from anon, authenticated;

-- Publication state is public: visitors need it to see which lessons are open.
drop policy if exists mektep_reviews_read on public.mektep_reviews;
create policy mektep_reviews_read on public.mektep_reviews for select to anon, authenticated using (true);
grant select on public.mektep_reviews to anon, authenticated;

drop policy if exists mektep_progress_own on public.mektep_progress;
create policy mektep_progress_own on public.mektep_progress for select to authenticated using (user_id = (select auth.uid()));
grant select on public.mektep_progress to authenticated;

-- Answers are private: not even admins or teachers can read them.
drop policy if exists mektep_answers_own on public.mektep_answers;
create policy mektep_answers_own on public.mektep_answers for select to authenticated using (user_id = (select auth.uid()));
grant select on public.mektep_answers to authenticated;

create or replace function private.is_mektep_reviewer(_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.is_admin(_user) or private.is_approved_teacher(_user)
$$;
revoke all on function private.is_mektep_reviewer(uuid) from public, anon;
grant execute on function private.is_mektep_reviewer(uuid) to authenticated;

create or replace function public.is_mektep_reviewer()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(private.is_mektep_reviewer((select auth.uid())), false)
$$;
revoke all on function public.is_mektep_reviewer() from public, anon;
grant execute on function public.is_mektep_reviewer() to authenticated;

create or replace function public.mektep_review(_slug text, _hash text, _publish boolean, _note text default '')
returns void language plpgsql security definer set search_path = '' as $$
declare v_user uuid := (select auth.uid());
begin
  if v_user is null or not private.is_mektep_reviewer(v_user) then raise exception 'not allowed'; end if;
  if _slug !~ '^ders-[0-9]{2}$' or _hash !~ '^[0-9a-f]{64}$' then raise exception 'invalid lesson'; end if;
  insert into public.mektep_reviews(lesson_slug, content_hash, status, note, reviewed_by, reviewed_at)
  values (_slug, _hash, case when _publish then 'published' else 'withdrawn' end, left(coalesce(_note, ''), 1000), v_user, now())
  on conflict (lesson_slug) do update
    set content_hash = excluded.content_hash, status = excluded.status, note = excluded.note,
        reviewed_by = excluded.reviewed_by, reviewed_at = excluded.reviewed_at;
end $$;
revoke all on function public.mektep_review(text, text, boolean, text) from public, anon;
grant execute on function public.mektep_review(text, text, boolean, text) to authenticated;

create or replace function public.mektep_mark(_slug text, _step text, _done boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare v_user uuid := (select auth.uid()); v_at timestamptz := case when _done then now() end;
begin
  if v_user is null then raise exception 'not allowed'; end if;
  if _slug !~ '^ders-[0-9]{2}$' or _step not in ('read', 'assessed', 'practiced') then raise exception 'invalid step'; end if;
  insert into public.mektep_progress(user_id, lesson_slug) values (v_user, _slug) on conflict do nothing;
  update public.mektep_progress p set
    read_at = case when _step = 'read' then v_at else p.read_at end,
    assessed_at = case when _step = 'assessed' then v_at else p.assessed_at end,
    practiced_at = case when _step = 'practiced' then v_at else p.practiced_at end,
    updated_at = now()
  where p.user_id = v_user and p.lesson_slug = _slug;
end $$;
revoke all on function public.mektep_mark(text, text, boolean) from public, anon;
grant execute on function public.mektep_mark(text, text, boolean) to authenticated;

create or replace function public.mektep_save_answer(_slug text, _key text, _body text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_user uuid := (select auth.uid()); v_body text := btrim(coalesce(_body, ''));
begin
  if v_user is null then raise exception 'not allowed'; end if;
  if _slug !~ '^ders-[0-9]{2}$' or _key !~ '^[dmu][0-9]{1,2}$' then raise exception 'invalid question'; end if;
  if v_body = '' then
    delete from public.mektep_answers a where a.user_id = v_user and a.lesson_slug = _slug and a.question_key = _key;
    return;
  end if;
  if char_length(v_body) > 5000 then raise exception 'answer too long'; end if;
  if not exists(select 1 from public.mektep_answers a where a.user_id = v_user and a.lesson_slug = _slug and a.question_key = _key)
     and (select count(*) from public.mektep_answers a where a.user_id = v_user) >= 2000 then
    raise exception 'too many answers';
  end if;
  insert into public.mektep_answers(user_id, lesson_slug, question_key, body) values (v_user, _slug, _key, v_body)
  on conflict (user_id, lesson_slug, question_key) do update set body = excluded.body, updated_at = now();
end $$;
revoke all on function public.mektep_save_answer(text, text, text) from public, anon;
grant execute on function public.mektep_save_answer(text, text, text) to authenticated;
