-- Етап 7: нагадування, які приходять і при закритому трекері (Web Push). Можна запускати повторно.
-- Перед запуском PROJECT_URL замінюється на адресу проєкту (команда в етапи/етап-7.md робить це сама).

-- Підписки пристроїв. Вмісту в push немає, тому ключі шифрування (p256dh, auth) не зберігаємо.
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
create index if not exists push_subs_user on public.push_subs (user_id);
alter table public.push_subs enable row level security;
drop policy if exists own_select on public.push_subs;
drop policy if exists own_delete on public.push_subs;
create policy own_select on public.push_subs for select to authenticated using (user_id = (select auth.uid()));
create policy own_delete on public.push_subs for delete to authenticated using (user_id = (select auth.uid()));
revoke all on public.push_subs from anon, authenticated;
grant select, delete on public.push_subs to authenticated;   -- додає рядки лише push_save

-- Записати цей пристрій за собою. Якщо на ньому раніше був інший акаунт — підписка переходить до нового.
create or replace function public.push_save(p_endpoint text, p_tz text) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'auth'; end if;
  perform now() at time zone p_tz;            -- невідомий часовий пояс — помилка тут, а не в remind_due для всіх
  insert into public.push_subs as p (endpoint, user_id, tz) values (p_endpoint, me, p_tz)
    on conflict (endpoint) do update set tz = excluded.tz, seen = now(), user_id = me,
      reminded = case when p.user_id = me then p.reminded end;
  delete from public.push_subs where user_id = me and endpoint not in   -- не більше 10 пристроїв на людину
    (select endpoint from public.push_subs where user_id = me order by seen desc limit 10);
end $$;
revoke all on function public.push_save(text, text) from public, anon;
grant execute on function public.push_save(text, text) to authenticated;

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
      coalesce(x.data->>'sleep', x.data->>'water', x.data->>'stress', x.data->>'energy', x.data->>'mood', x.data->>'well') is not null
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
