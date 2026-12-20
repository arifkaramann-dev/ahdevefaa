-- Bugün şablonları (Evrad ve Gündelik).
-- owner_id boş olanlar herkesin gördüğü ortak listedir ve yalnızca yöneticiler RPC ile değiştirir.
-- owner_id dolu olanlar üyenin kendi şablonlarıdır; yalnızca sahibi görür ve değiştirir.
begin;

create table if not exists public.routine_templates (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('evrad','gundelik')),
  title text not null check (char_length(btrim(title)) between 1 and 160),
  description text not null default '' check (char_length(description) <= 500),
  frequency text not null default 'daily' check (frequency in ('once','daily','weekdays','weekly','monthly')),
  days_of_week smallint[] not null default '{}'::smallint[] check (array_position(days_of_week, null) is null and cardinality(days_of_week) <= 7),
  anchor_prayer text not null default 'none' check (anchor_prayer in ('none','Sabah','Öğle','İkindi','Akşam','Yatsı')),
  category text not null default '' check (char_length(category) <= 40),
  position smallint not null default 0 check (position between 0 and 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists routine_templates_owner_idx on public.routine_templates(owner_id, kind, position);

alter table public.routine_templates enable row level security;

drop policy if exists routine_templates_read on public.routine_templates;
create policy routine_templates_read on public.routine_templates for select to authenticated
  using (owner_id is null or owner_id = (select auth.uid()));

drop policy if exists routine_templates_owner_insert on public.routine_templates;
create policy routine_templates_owner_insert on public.routine_templates for insert to authenticated
  with check (owner_id = (select auth.uid()));

drop policy if exists routine_templates_owner_update on public.routine_templates;
create policy routine_templates_owner_update on public.routine_templates for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

drop policy if exists routine_templates_owner_delete on public.routine_templates;
create policy routine_templates_owner_delete on public.routine_templates for delete to authenticated
  using (owner_id = (select auth.uid()));

revoke all on public.routine_templates from anon, authenticated;
grant select, insert, delete on public.routine_templates to authenticated;
grant update (kind, title, description, frequency, days_of_week, anchor_prayer, category, position, updated_at) on public.routine_templates to authenticated;

-- Ortak şablonu ekler (_id boşsa) veya günceller. Yalnızca yöneticiler.
create or replace function public.admin_save_routine_template(
  _id uuid, _kind text, _title text, _description text, _frequency text,
  _days smallint[], _anchor text, _category text
)
returns public.routine_templates
language plpgsql
security definer
set search_path = ''
as $$
declare
  result public.routine_templates;
begin
  if not private.is_admin((select auth.uid())) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if _id is null then
    insert into public.routine_templates(owner_id, kind, title, description, frequency, days_of_week, anchor_prayer, category, position)
    values (null, _kind, btrim(_title), coalesce(_description, ''), _frequency, coalesce(_days, '{}'), _anchor, coalesce(_category, ''),
            coalesce((select max(t.position) + 1 from public.routine_templates t where t.owner_id is null and t.kind = _kind), 0))
    returning * into result;
  else
    update public.routine_templates t
    set kind = _kind, title = btrim(_title), description = coalesce(_description, ''), frequency = _frequency,
        days_of_week = coalesce(_days, '{}'), anchor_prayer = _anchor, category = coalesce(_category, ''), updated_at = now()
    where t.id = _id and t.owner_id is null
    returning * into result;
    if result.id is null then
      raise exception 'template_not_found';
    end if;
  end if;
  return result;
end;
$$;

create or replace function public.admin_delete_routine_template(_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_admin((select auth.uid())) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  delete from public.routine_templates t where t.id = _id and t.owner_id is null;
end;
$$;

revoke all on function public.admin_save_routine_template(uuid, text, text, text, text, smallint[], text, text) from public, anon;
revoke all on function public.admin_delete_routine_template(uuid) from public, anon;
grant execute on function public.admin_save_routine_template(uuid, text, text, text, text, smallint[], text, text) to authenticated;
grant execute on function public.admin_delete_routine_template(uuid) to authenticated;

-- Başlangıç listesi (daha önce uygulamanın içinde sabit duran şablonlar).
insert into public.routine_templates(owner_id, kind, title, description, frequency, days_of_week, anchor_prayer, category, position)
select null, v.kind, v.title, v.description, v.frequency, v.days::smallint[], v.anchor, v.category, v.position
from (values
  ('evrad', 'Namaz sonrası tesbihat', '33 Sübhânallah · 33 Elhamdülillah · 33 Allâhu ekber', 'daily', '{}', 'none', 'İbadet', 0),
  ('evrad', 'Kur’an-ı Kerîm tilaveti', '', 'daily', '{}', 'Sabah', 'İbadet', 1),
  ('evrad', 'İstiğfar', '100 defa Estağfirullah', 'daily', '{}', 'none', 'İbadet', 2),
  ('evrad', 'Salavât-ı şerîfe', '100 defa', 'daily', '{}', 'none', 'İbadet', 3),
  ('evrad', 'Kelime-i tevhîd', '100 defa Lâ ilâhe illallah', 'daily', '{}', 'none', 'İbadet', 4),
  ('evrad', 'Kuşluk namazı', '', 'daily', '{}', 'Sabah', 'İbadet', 5),
  ('evrad', 'Teheccüd namazı', '', 'daily', '{}', 'Yatsı', 'İbadet', 6),
  ('evrad', 'Mülk sûresi', '', 'daily', '{}', 'Yatsı', 'İbadet', 7),
  ('evrad', 'Kehf sûresi', 'Cuma günü', 'weekly', '{5}', 'none', 'İbadet', 8),
  ('evrad', 'Nafile oruç', 'Pazartesi ve perşembe', 'weekly', '{1,4}', 'none', 'İbadet', 9),
  ('gundelik', 'Günün işlerini planla', '', 'daily', '{}', 'Sabah', 'İş', 0),
  ('gundelik', 'E-postalara bak', '', 'weekdays', '{}', 'Öğle', 'İş', 1),
  ('gundelik', 'Haftanın işlerini gözden geçir', '', 'weekly', '{5}', 'İkindi', 'İş', 2),
  ('gundelik', 'Kitap oku', '20 sayfa', 'daily', '{}', 'Akşam', 'İlim', 3),
  ('gundelik', 'Ders çalış', '', 'weekdays', '{}', 'Akşam', 'İlim', 4),
  ('gundelik', 'Aileyle sofra', '', 'daily', '{}', 'Akşam', 'Ev ve aile', 5),
  ('gundelik', 'Çocuklarla vakit', '', 'daily', '{}', 'Akşam', 'Ev ve aile', 6),
  ('gundelik', 'Anne babayı ara', '', 'weekly', '{0}', 'none', 'Ev ve aile', 7),
  ('gundelik', 'Akraba ziyareti', '', 'monthly', '{}', 'none', 'Ev ve aile', 8),
  ('gundelik', 'Ev temizliği', '', 'weekly', '{6}', 'none', 'Ev ve aile', 9),
  ('gundelik', 'Haftalık alışveriş', '', 'weekly', '{6}', 'none', 'Ev ve aile', 10),
  ('gundelik', 'Faturaları öde', '', 'monthly', '{}', 'none', 'Ev ve aile', 11),
  ('gundelik', 'Su iç', 'Günde 8 bardak', 'daily', '{}', 'none', 'Sağlık', 12),
  ('gundelik', 'Yürüyüş', '30 dakika', 'daily', '{}', 'İkindi', 'Sağlık', 13),
  ('gundelik', 'Egzersiz', '', 'weekly', '{1,3,5}', 'Sabah', 'Sağlık', 14),
  ('gundelik', 'İlaç / vitamin', '', 'daily', '{}', 'Sabah', 'Sağlık', 15),
  ('gundelik', 'Erken yat', '', 'daily', '{}', 'Yatsı', 'Sağlık', 16)
) as v(kind, title, description, frequency, days, anchor, category, position)
where not exists (select 1 from public.routine_templates t where t.owner_id is null);

commit;
