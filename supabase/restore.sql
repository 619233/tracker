-- Відновлення з копії (backup.sql). Запускати лише коли дані справді зникли чи зіпсувались. Порядок:
--   1) виконати КРОК 1; 2) Table Editor → backup_import → Insert → Import data from CSV → файл копії; 3) виконати КРОК 2.
-- Якщо проєкт Supabase новий: спершу schema.sql та інші файли, і кожна людина має один раз увійти (шукаємо за поштою).

-- ===== КРОК 1: тимчасова таблиця, закрита для всіх, крім власника бази =====
drop table if exists public.backup_import;
create table public.backup_import (email text primary key, days_n int, weeks_n int, settings text, days text, weeks text);
alter table public.backup_import enable row level security;
revoke all on public.backup_import from anon, authenticated;

-- ===== КРОК 2: повернути дані =====
do $$
declare
  only_email text := '';           -- '' = усі; або пошта однієї людини
  overwrite boolean := false;      -- false: додати лише те, чого немає; true: ще й замінити наявне записами з копії
  r record;
begin
  -- порожня клітинка CSV може прийти як null, '' чи 'null'
  update public.backup_import set settings = case when settings like '{%' then settings end,
    days = case when days like '[%' then days else '[]' end, weeks = case when weeks like '[%' then weeks else '[]' end;
  for r in select u.id, b.* from public.backup_import b join auth.users u on lower(u.email) = lower(b.email)
           where only_email = '' or lower(b.email) = lower(only_email) loop
    if overwrite then
      update public.settings set data = r.settings::jsonb where user_id = r.id and r.settings is not null;
      update public.days t set data = x.data from json_to_recordset(r.days::json) as x(day date, data jsonb) where t.user_id = r.id and t.day = x.day;
      update public.weeks t set data = x.data from json_to_recordset(r.weeks::json) as x(week date, data jsonb) where t.user_id = r.id and t.week = x.week;
    end if;
    insert into public.settings (user_id, data) select r.id, r.settings::jsonb
      where r.settings is not null and not exists (select 1 from public.settings where user_id = r.id);
    insert into public.days (user_id, day, data) select r.id, x.day, x.data from json_to_recordset(r.days::json) as x(day date, data jsonb)
      where not exists (select 1 from public.days t where t.user_id = r.id and t.day = x.day);
    insert into public.weeks (user_id, week, data) select r.id, x.week, x.data from json_to_recordset(r.weeks::json) as x(week date, data jsonb)
      where not exists (select 1 from public.weeks t where t.user_id = r.id and t.week = x.week);
  end loop;
end $$;
-- Звірка: days_now має бути не менше за days_n. has_account = false — людина ще не увійшла, її не відновлено.
select b.email, u.id is not null as has_account, b.days_n,
  (select count(*) from public.days d where d.user_id = u.id) as days_now, b.weeks_n,
  (select count(*) from public.weeks w where w.user_id = u.id) as weeks_now
from public.backup_import b left join auth.users u on lower(u.email) = lower(b.email);

-- ===== КРОК 3: коли все на місці — прибрати =====
-- drop table public.backup_import;
