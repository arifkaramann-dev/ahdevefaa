-- Sohbetlere YouTube videosu: video dosyası burada tutulmaz, yalnızca YouTube kimliği saklanır.
-- featured_on: Bugün sayfasında "Güne başlarken" olarak gösterileceği gün.
alter table public.lessons add column if not exists video_id text;
alter table public.lessons add column if not exists featured_on date;

alter table public.lessons drop constraint if exists lessons_video_id_format;
alter table public.lessons add constraint lessons_video_id_format check (video_id is null or video_id ~ '^[A-Za-z0-9_-]{11}$');

create index if not exists lessons_daily_video_idx on public.lessons(featured_on desc, created_at desc)
  where is_published and video_id is not null;

grant insert(video_id, featured_on) on public.lessons to authenticated;
grant update(video_id, featured_on) on public.lessons to authenticated;
