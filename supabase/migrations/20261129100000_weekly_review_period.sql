-- Store adaptive reviews by the week they describe, not only by the day they were written.
-- Apply after 20261126010000_guidance_core.sql.
begin;

alter table public.daily_plan_reviews
  add column if not exists week_start date,
  add column if not exists week_end date;

update public.daily_plan_reviews
set
  week_start = date - (extract(isodow from date)::integer - 1),
  week_end = date - (extract(isodow from date)::integer - 1) + 6
where week_start is null or week_end is null;

-- Keep the newest record when old data contains more than one review in a week.
delete from public.daily_plan_reviews older
using public.daily_plan_reviews newer
where older.user_id = newer.user_id
  and older.week_start = newer.week_start
  and older.ctid <> newer.ctid
  and (
    older.updated_at < newer.updated_at
    or (older.updated_at = newer.updated_at and older.ctid < newer.ctid)
  );

alter table public.daily_plan_reviews
  alter column week_start set not null,
  alter column week_end set not null;

create unique index if not exists daily_plan_reviews_user_week_start_key
  on public.daily_plan_reviews(user_id, week_start);

create index if not exists daily_plan_reviews_user_week_range_idx
  on public.daily_plan_reviews(user_id, week_start desc, week_end desc);

commit;
