-- Етап 4: таблиці трекера в Supabase. Вставити цілком у SQL Editor → Run (можна запускати повторно).
-- Дані — ті самі обʼєкти, що й у localStorage 'tracker-v1': налаштування, дні за датою, тижні за понеділком.
-- RLS: кожен користувач бачить і змінює лише свої рядки (user_id = auth.uid()); анонім — нічого.

create table if not exists public.settings (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  data jsonb not null,
  updated_at timestamptz not null default now()
);
create table if not exists public.days (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  day date not null,
  data jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, day)
);
create table if not exists public.weeks (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  week date not null,
  data jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, week)
);

-- час зміни ставить сервер (за ним інші пристрої забирають нове), а не годинник телефона
create or replace function public.touch() returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;

-- Межі, щоб один акаунт не забив спільну безкоштовну базу: рядок до 100 КБ, на таблицю до 4000 рядків і ~5 МБ (понад 10 років щоденних записів).
-- Свій рядок, який саме змінюють, не рахуємо. TG_ARGV[0] — колонка дати; у settings рядок один, там досить першої перевірки.
-- shortcut: паралельні запити можуть трохи перевищити межу; якщо цим почнуть зловживати — додати pg_advisory_xact_lock
create or replace function public.quota() returns trigger language plpgsql set search_path = '' as $$
declare n int; b bigint;
begin
  if octet_length(new.data::text) > 100000 then raise exception 'quota: row' using errcode = 'check_violation'; end if;
  if TG_NARGS = 1 then
    execute format('select count(*), coalesce(sum(pg_column_size(data)), 0) from public.%I where user_id = $1 and %I <> $2', TG_TABLE_NAME, TG_ARGV[0])
      into n, b using new.user_id, (to_json(new)->>TG_ARGV[0])::date;
    if n >= 4000 or b > 5000000 then raise exception 'quota: total' using errcode = 'check_violation'; end if;
  end if;
  return new;
end $$;

do $$ declare t text; begin
  foreach t in array array['settings', 'days', 'weeks'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop trigger if exists touch on public.%I', t);
    execute format('create trigger touch before insert or update on public.%I for each row execute function public.touch()', t);
    execute format('drop trigger if exists quota on public.%I', t);
    execute format('create trigger quota before insert or update on public.%I for each row execute function public.quota(%s)', t,
      case t when 'days' then '''day''' when 'weeks' then '''week''' else '' end);
    execute format('drop policy if exists own on public.%I', t);
    execute format('create policy own on public.%I for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
    execute format('revoke all on public.%I from anon, authenticated', t);   -- і зайве на кшталт TRUNCATE, яке Supabase дає сам
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('create index if not exists %I on public.%I (user_id, updated_at)', t || '_upd', t);
  end loop;
end $$;
