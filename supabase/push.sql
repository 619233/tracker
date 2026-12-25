-- Етап 7: нагадування, які приходять і при закритому трекері (Web Push): вечірнє й плани. Можна запускати повторно.
-- Перед запуском PROJECT_URL замінюється на адресу проєкту (команда в етапи/етап-7.md робить це сама).

-- Підписки пристроїв. p256dh і auth — ключі, якими шифруємо текст плану для цього пристрою; відкрити ними нічого не можна.
-- Адресу перевіряємо за списком сервісів сповіщень: сервер ніколи не звертається на довільну адресу.
create table if not exists public.push_subs (
  endpoint text primary key,
  user_id uuid not null references auth.users on delete cascade,
  tz text not null,
  reminded date,                              -- за який день уже нагадано
  seen timestamptz not null default now()     -- коли пристрій востаннє відкривав трекер
);
-- Лише точні адреси сервісів сповіщень (Chrome, Firefox, Safari, Edge): script.google.com чи storage.googleapis.com може створити будь-хто.
-- Невідповідні підписки прибираємо: інакше перевірка спрацювала б у remind_due і зупинила нагадування всім.
do $$ declare re text := '^https://(fcm\.googleapis\.com|android\.googleapis\.com|jmt[0-9]+\.google\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)/';
begin
  alter table public.push_subs drop constraint if exists push_subs_endpoint_check;
  delete from public.push_subs where endpoint !~ re or length(endpoint) > 1000;
  execute format('alter table public.push_subs add constraint push_subs_endpoint_check check (length(endpoint) <= 1000 and endpoint ~ %L)', re);
end $$;
alter table public.push_subs add column if not exists p256dh text, add column if not exists auth text,
  add column if not exists told text[] not null default '{}';   -- про які плани (за останні 15 хв) уже нагадано
create index if not exists push_subs_user on public.push_subs (user_id);
alter table public.push_subs enable row level security;
drop policy if exists own_select on public.push_subs;
drop policy if exists own_delete on public.push_subs;
create policy own_select on public.push_subs for select to authenticated using (user_id = (select auth.uid()));
create policy own_delete on public.push_subs for delete to authenticated using (user_id = (select auth.uid()));
revoke all on public.push_subs from anon, authenticated;
grant select, delete on public.push_subs to authenticated;   -- додає рядки лише push_save

-- Записати цей пристрій за собою. Якщо на ньому раніше був інший акаунт — підписка переходить до нового.
-- Старий застосунок передає лише перші два параметри — тоді плани на цей пристрій не йдуть, доки він не оновиться.
drop function if exists public.push_save(text, text);
create or replace function public.push_save(p_endpoint text, p_tz text, p_key text default null, p_auth text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'auth'; end if;
  perform now() at time zone p_tz;            -- невідомий часовий пояс — помилка тут, а не в remind_due для всіх
  if p_key !~ '^[A-Za-z0-9_-]{87}$' or p_auth !~ '^[A-Za-z0-9_-]{22}$' then raise exception 'keys'; end if;
  insert into public.push_subs as p (endpoint, user_id, tz, p256dh, auth) values (p_endpoint, me, p_tz, p_key, p_auth)
    on conflict (endpoint) do update set tz = excluded.tz, seen = now(), user_id = me,
      p256dh = coalesce(excluded.p256dh, p.p256dh), auth = coalesce(excluded.auth, p.auth), told = case when p.user_id = me then p.told else '{}' end,
      reminded = case when p.user_id = me then p.reminded end;
  delete from public.push_subs where user_id = me and endpoint not in   -- не більше 10 пристроїв на людину
    (select endpoint from public.push_subs where user_id = me order by seen desc limit 10);
end $$;
revoke all on function public.push_save(text, text, text, text) from public, anon;
grant execute on function public.push_save(text, text, text, text) to authenticated;

-- Кому час нагадати: позначає «нагадано» і повертає адреси одним запитом, тож повторний виклик нічого не дасть.
-- hm — час із налаштувань; d — день останнього настання цього часу (враховує північ); порожній день — як dayEmpty у src/calc.js.
create or replace function public.remind_due() returns setof text
language sql security definer set search_path = '' as $$
  with u as (
    select p.endpoint, p.user_id, now() at time zone p.tz as ts,
      (case when s.data->>'remindAt' ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then s.data->>'remindAt' else '21:00' end)::time as hm
    from public.push_subs p join public.settings s on s.user_id = p.user_id
    where s.data->'remind' = 'true'::jsonb
  ), o as (select endpoint, user_id, ts, hm, (ts - hm::interval)::date as d from u)
  update public.push_subs p set reminded = o.d from o
  where p.endpoint = o.endpoint and p.reminded is distinct from o.d
    and o.ts < o.d + o.hm + interval '15 minutes'
    and not exists (select 1 from public.days x where x.user_id = o.user_id and x.day = o.d and (
      coalesce(x.data->>'sleep', x.data->>'nap', x.data->>'water', x.data->>'stress', x.data->>'energy', x.data->>'mood', x.data->>'well') is not null
      or jsonb_path_exists(x.data, '$.tasks[*] ? (@.done == true)', '{}', true)
      or jsonb_path_exists(x.data, '$.habits.* ? (@ == true)', '{}', true)))
  returning p.endpoint
$$;

-- Після надсилання: мертві підписки видалити, невдалі — спробувати ще раз через хвилину (поки не минуло 15 хв)
create or replace function public.remind_fix(gone text[], retry text[]) returns void
language sql security definer set search_path = '' as $$
  delete from public.push_subs where endpoint = any(gone);
  update public.push_subs set reminded = null where endpoint = any(retry);
$$;
revoke all on function public.remind_due() from public, anon, authenticated;
revoke all on function public.remind_fix(text[], text[]) from public, anon, authenticated;
grant execute on function public.remind_due() to service_role;
grant execute on function public.remind_fix(text[], text[]) to service_role;

-- Плани, про які час нагадати (та сама логіка, що в src/plans.js — міняти разом): задачі дня з rem, щорічні дати, звички й регулярні з часом.
-- Мить нагадування: день + at (або 9:00) − rem хвилин, за часом пристрою. Запізнитися можна на 15 хв; told не дає нагадати двічі.
-- case замість «умова and перетворення»: порядок перевірок база не гарантує, а зіпсований запис однієї людини не має спиняти всіх.
-- shortcut: щохвилини читаємо 10 днів кожної підписаної людини; коли їх стане тисячі — окрема таблиця з готовим часом
create or replace function public.plan_due() returns table (endpoint text, p256dh text, auth text, lang text, list jsonb)
language sql security definer set search_path = '' as $$
  with u as (
    select p.endpoint, p.user_id, p.told, now() at time zone p.tz as ts, s.data as st
    from public.push_subs p join public.settings s on s.user_id = p.user_id where p.p256dh is not null and p.auth is not null
      and (s.data->'quiet') is distinct from 'true'::jsonb   -- нагадування вимкнено в «Профілі»
  ), t as (
    select u.endpoint, u.ts, u.told, d.day, v, false as yearly from u join public.days d on d.user_id = u.user_id and d.day between u.ts::date - 1 and u.ts::date + 8
      cross join lateral jsonb_array_elements(case when jsonb_typeof(d.data->'tasks') = 'array' then d.data->'tasks' else '[]' end) v
      where (v->'done') is distinct from 'true'::jsonb
    union all
    select u.endpoint, u.ts, u.told, g.day, v, true from u
      cross join lateral jsonb_array_elements(case when jsonb_typeof(u.st->'yearly') = 'array' then u.st->'yearly' else '[]' end) v
      cross join lateral (select u.ts::date - 1 + i as day from generate_series(0, 9) i) g
      where g.day = case when v->>'md' ~ '^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$'   -- 29 лютого у звичайний рік — 1 березня
          then make_date(extract(year from g.day)::int, left(v->>'md', 2)::int, 1) + right(v->>'md', 2)::int - 1 end
        and not exists (select 1 from public.days x where x.user_id = u.user_id and x.day = g.day
          and jsonb_path_exists(x.data, '$.tasks[*] ? (@.id == $id && (@.done == true || exists(@.rem)))', jsonb_build_object('id', (v->>'id') || '-' || g.day), true))
    union all   -- звички з часом: щодня, поки не відмічені
    select u.endpoint, u.ts, u.told, g.day, jsonb_build_object('id', 'h-' || (h->>'id'), 'text', h->>'n', 'e', left(h->>'e', 16), 'at', h->>'at', 'rem', 0), false from u
      cross join lateral jsonb_array_elements(case when jsonb_typeof(u.st->'habits') = 'array' then u.st->'habits' else '[]' end) h
      cross join lateral (values (u.ts::date - 1), (u.ts::date)) g(day)
      where h->>'at' ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
        and not exists (select 1 from public.days x where x.user_id = u.user_id and x.day = g.day and x.data->'habits'->(h->>'id') = 'true'::jsonb)
    union all   -- регулярні з часом: щотижня; виконана, видалена з дня або з іншим часом саме сьогодні — ні
    select u.endpoint, u.ts, u.told, g.day, jsonb_build_object('id', 'r-' || (r->>'id'), 'text', r->>'text', 'at', r->>'at', 'rem', 0), false from u
      cross join lateral jsonb_array_elements(case when jsonb_typeof(u.st->'regular') = 'array' then u.st->'regular' else '[]' end) r
      cross join lateral (values (u.ts::date - 1), (u.ts::date)) g(day)
      where r->>'at' ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' and r->>'wd' = (extract(isodow from g.day)::int - 1)::text
        and not exists (select 1 from public.days x where x.user_id = u.user_id and x.day = g.day and x.data->'reg' ? (r->>'id')
          and not jsonb_path_exists(x.data, '$.tasks[*] ? (@.id == $id && !(@.done == true) && !exists(@.rem))', jsonb_build_object('id', (r->>'id') || '-' || g.day), true))
    union all   -- вода (settings.waterRem = {every год, from, to}; старе true — кожні 2 год 9–21): поки за сьогодні випито менше норми
    select u.endpoint, u.ts, u.told, u.ts::date, jsonb_build_object('id', 'w-' || w.at, 'e', '💧', 'at', w.at, 'rem', 0,
        'text', case u.st->>'lang' when 'ru' then 'Время выпить стакан воды · ' when 'en' then 'Time for a glass of water · ' when 'it' then 'È ora di un bicchiere d''acqua · ' else 'Час випити склянку води · ' end
          || replace(trim_scale(round(a.had, 2))::text, '.', case when u.st->>'lang' = 'en' then '.' else ',' end) || case u.st->>'lang' when 'ru' then ' из ' when 'en' then ' of ' when 'it' then ' di ' else ' з ' end
          || replace(trim_scale(round(a.need, 2))::text, '.', case when u.st->>'lang' = 'en' then '.' else ',' end) || case when u.st->>'lang' in ('en', 'it') then ' L' else ' л' end), false from u
      cross join lateral (select case when jsonb_typeof(u.st->'waterRem') = 'object' then u.st->'waterRem' else '{}' end as wr) c
      cross join lateral generate_series(
        coalesce(case when c.wr->>'from' ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then extract(epoch from (c.wr->>'from')::time)::int / 60 end, 540),
        coalesce(case when c.wr->>'to' ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then extract(epoch from (c.wr->>'to')::time)::int / 60 end, 1260),
        coalesce(case when jsonb_typeof(c.wr->'every') = 'number' then least(greatest(round((c.wr->>'every')::numeric * 60), 30), 720)::int end, 120)) m
      cross join lateral (select to_char(make_time(m / 60, m % 60, 0), 'HH24:MI') as at) w
      cross join lateral (select coalesce((select case when jsonb_typeof(x.data->'water') = 'number' then (x.data->>'water')::numeric end
          from public.days x where x.user_id = u.user_id and x.day = u.ts::date), 0) as had,
        coalesce(case when jsonb_typeof(u.st->'norm'->'water') = 'number' then least(greatest((u.st->'norm'->>'water')::numeric, 0.25), 10) end, 2) as need) a
      where (u.st->'waterRem' = 'true'::jsonb or jsonb_typeof(u.st->'waterRem') = 'object') and a.had < a.need
  ), f as (
    select t.*, t.day + (case when v->>'at' ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then v->>'at' else '09:00' end)::time
      - make_interval(mins => case when v->>'rem' ~ '^[0-9]{1,5}$' then (v->>'rem')::int end) as fire from t
  ), n as (
    select f.endpoint, f.told, array_agg(k) as keys, jsonb_agg(jsonb_build_object('id', left(v->>'id', 64), 'text', left(v->>'text', 200), 'date', day, 'at', left(v->>'at', 5), 'yearly', yearly, 'e', left(v->>'e', 16))
      order by fire, k) filter (where k <> all (f.told)) as list
    from f cross join lateral (select (v->>'id') || ' ' || fire as k) q
    where fire <= ts and fire > ts - interval '15 minutes' and v->>'id' is not null and v->>'text' is not null group by f.endpoint, f.told
  )
  update public.push_subs p set told = n.keys from n, u
  where n.list is not null and p.endpoint = n.endpoint and u.endpoint = n.endpoint
  returning p.endpoint, p.p256dh, p.auth, coalesce(case when u.st->>'lang' in ('uk', 'ru', 'en', 'it') then u.st->>'lang' end, 'uk'), n.list
$$;
-- не вдалося надіслати план — спробувати ще через хвилину (поки не минуло 15 хв)
create or replace function public.plan_retry(urls text[]) returns void language sql security definer set search_path = '' as $$
  update public.push_subs set told = '{}' where endpoint = any(urls);
$$;
revoke all on function public.plan_due() from public, anon, authenticated;
revoke all on function public.plan_retry(text[]) from public, anon, authenticated;
grant execute on function public.plan_due() to service_role;
grant execute on function public.plan_retry(text[]) to service_role;

-- Запуск щохвилини, щоб нагадування приходило у вибраний час; раз на добу прибираємо журнал запусків, щоб не ріс
create extension if not exists pg_cron;
create extension if not exists pg_net;
do $$ begin if 'PROJECT_URL' !~ '^https://' then raise exception 'Спершу замініть адресу проєкту — команда в етапи/безпека.md'; end if; end $$;
-- Секрет, за яким функція remind впізнає наш cron. Створюється сам у Vault один раз; той самий — у Edge Functions → Secrets → CRON_SECRET
select vault.create_secret(replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), 'cron_secret')
  where not exists (select 1 from vault.secrets where name = 'cron_secret');
select cron.schedule('remind', '* * * * *', $$ select net.http_post(url := 'PROJECT_URL/functions/v1/remind', headers := jsonb_build_object(
  'Content-Type', 'application/json', 'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret'))) $$);
select cron.schedule('cron-clean', '17 3 * * *', $$ delete from cron.job_run_details where end_time < now() - interval '7 days' $$);
