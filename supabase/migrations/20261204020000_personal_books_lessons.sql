-- Private study workspace: books to read/read and personal lesson checklists.
begin;

create table if not exists public.personal_books (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  author text not null default '',
  status text not null default 'planned' check (status in ('planned','reading','completed')),
  started_at date,
  completed_at date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists personal_books_user_status_idx on public.personal_books(user_id,status,created_at desc);

create table if not exists public.personal_book_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  book_id uuid not null references public.personal_books(id) on delete cascade,
  note text not null check (char_length(note) between 1 and 10000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists personal_book_notes_user_book_idx on public.personal_book_notes(user_id,book_id,created_at desc);

create table if not exists public.personal_lessons (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  category text not null default 'Genel ders',
  description text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists personal_lessons_user_created_idx on public.personal_lessons(user_id,created_at desc);

create table if not exists public.personal_lesson_tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  lesson_id uuid not null references public.personal_lessons(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 300),
  completed boolean not null default false,
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists personal_lesson_tasks_user_lesson_idx on public.personal_lesson_tasks(user_id,lesson_id,position,created_at);

alter table public.personal_books enable row level security;
alter table public.personal_book_notes enable row level security;
alter table public.personal_lessons enable row level security;
alter table public.personal_lesson_tasks enable row level security;

drop policy if exists personal_books_owner_all on public.personal_books;
create policy personal_books_owner_all on public.personal_books for all to authenticated using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));
drop policy if exists personal_book_notes_owner_all on public.personal_book_notes;
create policy personal_book_notes_owner_all on public.personal_book_notes for all to authenticated using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()) and exists(select 1 from public.personal_books b where b.id=book_id and b.user_id=(select auth.uid())));
drop policy if exists personal_lessons_owner_all on public.personal_lessons;
create policy personal_lessons_owner_all on public.personal_lessons for all to authenticated using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));
drop policy if exists personal_lesson_tasks_owner_all on public.personal_lesson_tasks;
create policy personal_lesson_tasks_owner_all on public.personal_lesson_tasks for all to authenticated using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()) and exists(select 1 from public.personal_lessons l where l.id=lesson_id and l.user_id=(select auth.uid())));

grant select,delete on public.personal_books,public.personal_book_notes,public.personal_lessons,public.personal_lesson_tasks to authenticated;
grant insert(user_id,title,author,status,started_at,completed_at), update(title,author,status,started_at,completed_at,updated_at) on public.personal_books to authenticated;
grant insert(user_id,book_id,note), update(note,updated_at) on public.personal_book_notes to authenticated;
grant insert(user_id,title,category,description), update(title,category,description,updated_at) on public.personal_lessons to authenticated;
grant insert(user_id,lesson_id,title,completed,position), update(title,completed,position,updated_at) on public.personal_lesson_tasks to authenticated;

commit;
