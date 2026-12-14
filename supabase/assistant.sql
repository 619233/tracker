-- Етап 6: денний ліміт асистента. Вставити цілком у SQL Editor → Run (можна запускати повторно).
-- Лічильник викликів на користувача за день. RLS увімкнено й політик немає — напряму таблицю ніхто не бачить і не змінює;
-- пише лише функція assist_hit (security definer), яку викликає Edge Function від імені користувача.
create table if not exists public.assist_calls (
  user_id uuid not null references auth.users on delete cascade,
  day date not null,
  n int not null default 0,
  primary key (user_id, day)
);
alter table public.assist_calls enable row level security;
revoke all on public.assist_calls from anon, authenticated;

-- +1 виклик сьогодні; повертає, який це виклик за день (ліміт 30 перевіряє Edge Function і каже застосунку, скільки лишилось)
drop function if exists public.assist_hit();
create function public.assist_hit() returns int language plpgsql security definer set search_path = '' as $$
declare c int;
begin
  if auth.uid() is null then return 999; end if;
  insert into public.assist_calls (user_id, day, n) values (auth.uid(), current_date, 1)
    on conflict (user_id, day) do update set n = public.assist_calls.n + 1
    returning n into c;
  return c;
end $$;
revoke all on function public.assist_hit() from public, anon;
grant execute on function public.assist_hit() to authenticated;
