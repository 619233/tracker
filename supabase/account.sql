-- Етап 7: видалення акаунта й «Не так зрозуміла». Можна запускати повторно.

-- Видаляє лише того, хто викликає; його рядки в усіх таблицях зникають каскадом
create or replace function public.delete_me() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'auth'; end if;
  delete from auth.users where id = auth.uid();
end $$;
revoke all on function public.delete_me() from public, anon;
grant execute on function public.delete_me() to authenticated;

-- Фрази, які асистент зрозумів неправильно. Читати — у Table Editor; через застосунок їх не прочитати й не змінити:
-- RLS увімкнено, політик немає, додає лише feedback_add від свого імені, до 20 на день.
create table if not exists public.feedback (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users on delete cascade,
  at timestamptz not null default now(),
  lang text not null,
  said text not null,
  got text not null
);
create index if not exists feedback_user on public.feedback (user_id, at);
alter table public.feedback enable row level security;
revoke all on public.feedback from anon, authenticated;

create or replace function public.feedback_add(p_said text, p_got text, p_lang text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'auth'; end if;
  if (select count(*) from public.feedback where user_id = auth.uid() and at >= current_date) >= 20 then raise exception 'limit'; end if;
  insert into public.feedback (user_id, lang, said, got)
    values (auth.uid(), left(coalesce(p_lang, ''), 5), left(coalesce(p_said, ''), 2000), left(coalesce(p_got, ''), 2000));
end $$;
revoke all on function public.feedback_add(text, text, text) from public, anon;
grant execute on function public.feedback_add(text, text, text) to authenticated;
