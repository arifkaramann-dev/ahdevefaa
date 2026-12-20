-- "Bize yaz": öneri, şikâyet, hata ve geliştirme isteği. Herkes (giriş yapmamış ziyaretçi de) gönderebilir;
-- yalnızca yöneticiler okur. Gönderim RPC ile yapılır, tabloya doğrudan yazma yetkisi verilmez.
create table if not exists public.feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete set null,
  kind text not null check (kind in ('oneri', 'sikayet', 'hata', 'gelistirme')),
  message text not null check (char_length(message) between 3 and 2000),
  page text not null default '' check (char_length(page) <= 200),
  contact text not null default '' check (char_length(contact) <= 200),
  status text not null default 'new' check (status in ('new', 'read', 'done')),
  created_at timestamptz not null default now()
);
create index if not exists feedback_created_idx on public.feedback(created_at desc);
create index if not exists feedback_user_created_idx on public.feedback(user_id, created_at desc);

alter table public.feedback enable row level security;
revoke all on public.feedback from anon, authenticated;

drop policy if exists feedback_admin_read on public.feedback;
create policy feedback_admin_read on public.feedback for select to authenticated
  using (private.is_admin((select auth.uid())));
drop policy if exists feedback_admin_update on public.feedback;
create policy feedback_admin_update on public.feedback for update to authenticated
  using (private.is_admin((select auth.uid()))) with check (private.is_admin((select auth.uid())));
grant select on public.feedback to authenticated;
grant update(status) on public.feedback to authenticated;

create or replace function public.submit_feedback(_kind text, _message text, _page text default '', _contact text default '')
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := (select auth.uid());
  v_id uuid;
  v_admin record;
  v_label text;
begin
  if v_user is not null and (select count(*) from public.feedback f where f.user_id = v_user and f.created_at > now() - interval '1 hour') >= 10 then
    raise exception 'Biraz sonra yeniden dene.' using errcode = '54000';
  end if;
  insert into public.feedback(user_id, kind, message, page, contact)
  values (v_user, _kind, btrim(_message), left(coalesce(_page, ''), 200), left(btrim(coalesce(_contact, '')), 200))
  returning id into v_id;
  v_label := case _kind when 'oneri' then 'Yeni öneri' when 'sikayet' then 'Yeni şikâyet' when 'hata' then 'Hata bildirimi' else 'Geliştirme isteği' end;
  for v_admin in select r.user_id from public.roles r where r.role = 'admin' loop
    perform private.notify(v_admin.user_id, 'feedback', v_label, left(btrim(_message), 140), '/admin?tab=feedback');
  end loop;
  return v_id;
end;
$$;
revoke all on function public.submit_feedback(text, text, text, text) from public;
grant execute on function public.submit_feedback(text, text, text, text) to anon, authenticated;
