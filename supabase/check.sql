-- Етап 7: перевірка безпеки бази. SQL Editor → Run, скільки завгодно разів, після schema.sql, push.sql і account.sql.
-- Двоє вигаданих людей (A і B) пишуть, читають і намагаються зламати чуже; наприкінці все відкочується — у базі нічого не лишається.
-- Успіх — рядок «УСЕ ДОБРЕ»; інакше — помилка з назвою перевірки, що не пройшла.
begin;
do $$
declare
  a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); tb text; n int; ok boolean;
  ts timestamp := now() at time zone 'UTC' - interval '5 minutes';   -- «час нагадування» був 5 хв тому
  ea text := 'https://fcm.googleapis.com/fcm/send/check-' || a; eb text := 'https://fcm.googleapis.com/fcm/send/check-' || b;
begin
  insert into auth.users (id, email, encrypted_password) values (a, a || '@check.test', 'пароль зловмисника'), (b, b || '@check.test', null);
  update auth.users set encrypted_password = 'ще один' where id = b;
  select count(*) into n from auth.users where id in (a, b) and encrypted_password = '';
  assert n = 2, 'пароль зберігся — вхід має бути лише кодом';
  foreach tb in array array['settings', 'days', 'weeks', 'push_subs', 'feedback', 'assist_calls'] loop
    assert not has_table_privilege('authenticated', 'public.' || tb, 'truncate'), tb || ': зайве право TRUNCATE';
  end loop;

  -- кожен пише своє
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  insert into public.settings (data) values (jsonb_build_object('remind', true, 'remindAt', to_char(ts, 'HH24:MI')));
  insert into public.days (day, data) values (ts::date, '{"tasks":[{"done":false}],"habits":{"x":false}}');
  insert into public.weeks (week, data) values (ts::date, '{}');
  begin insert into public.weeks (week, data) values ('2001-01-01', jsonb_build_object('x', repeat('я', 60000))); ok := false; exception when check_violation then ok := true; end;
  assert ok, 'weeks: приймає завеликий запис';
  begin insert into public.weeks (week, data) select '1900-01-01'::date + g, '{}' from generate_series(1, 4001) g; ok := false; exception when check_violation then ok := true; end;
  assert ok, 'weeks: приймає забагато рядків';
  insert into public.weeks (week, data) values (ts::date, '{"goals":[]}') on conflict (user_id, week) do update set data = excluded.data;   -- звичайна правка проходить
  perform public.push_save(ea, 'UTC', repeat('A', 87), repeat('B', 22));
  begin perform public.push_save(ea, 'UTC', 'короткий', repeat('B', 22)); ok := false; exception when others then ok := true; end;
  assert ok, 'push_save: приймає зіпсований ключ';
  for i in 1..20 loop perform public.feedback_add('фраза', 'сон', 'uk'); end loop;
  begin perform public.feedback_add('21-ша', '', 'uk'); ok := false; exception when others then ok := true; end;
  assert ok, 'ліміт 20 фраз на день не працює';

  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  insert into public.settings (data) values (jsonb_build_object('remind', true, 'remindAt', to_char(ts, 'HH24:MI')));
  perform public.push_save(eb, 'UTC');

  -- B не бачить, не змінює, не видаляє й не підкидає рядків A
  foreach tb in array array['settings', 'days', 'weeks', 'push_subs'] loop
    execute format('select count(*) from public.%I where user_id = $1', tb) into n using a;
    assert n = 0, tb || ': видно чужі рядки';
    execute format('delete from public.%I where user_id = $1', tb) using a; get diagnostics n = row_count;
    assert n = 0, tb || ': можна видалити чуже';
    begin
      execute format('update public.%I set user_id = user_id where user_id = $1', tb) using a; get diagnostics n = row_count;
    exception when insufficient_privilege then n := 0; end;
    assert n = 0, tb || ': можна змінити чуже';
  end loop;
  begin insert into public.days (user_id, day, data) values (a, '2000-01-01', '{}'); ok := false; exception when insufficient_privilege then ok := true; end;
  assert ok, 'days: можна додати рядок від чужого імені';
  begin insert into public.push_subs (endpoint, user_id, tz) values (eb || '2', b, 'no/zone'); ok := false; exception when insufficient_privilege then ok := true; end;
  assert ok, 'push_subs: можна додати рядок в обхід push_save';
  begin perform count(*) from public.feedback; ok := false; exception when insufficient_privilege then ok := true; end;
  assert ok, 'feedback: можна прочитати фрази';
  begin perform count(*) from public.assist_calls; ok := false; exception when insufficient_privilege then ok := true; end;
  assert ok, 'assist_calls: видно лічильник';
  begin perform public.remind_due(); ok := false; exception when insufficient_privilege then ok := true; end;
  assert ok, 'remind_due: може викликати звичайний користувач';
  begin perform public.remind_fix('{}', '{}'); ok := false; exception when insufficient_privilege then ok := true; end;
  assert ok, 'remind_fix: може викликати звичайний користувач';
  begin perform public.plan_due(); ok := false; exception when insufficient_privilege then ok := true; end;
  assert ok, 'plan_due: може викликати звичайний користувач';
  begin perform public.plan_retry('{}'); ok := false; exception when insufficient_privilege then ok := true; end;
  assert ok, 'plan_retry: може викликати звичайний користувач';
  begin perform public.push_save(eb, 'no/zone'); ok := false; exception when others then ok := true; end;
  assert ok, 'push_save: приймає неіснуючий часовий пояс';
  foreach tb in array array['https://evil.example/x', 'https://script.google.com/macros/s/x/exec', 'https://storage.googleapis.com/x', 'https://fcm.googleapis.com.evil.example/x', 'http://fcm.googleapis.com/x'] loop
    begin perform public.push_save(tb, 'UTC'); ok := false; exception when check_violation then ok := true; end;
    assert ok, 'push_save: приймає сторонню адресу ' || tb;
  end loop;

  -- анонім не бачить нічого й не може видаляти
  perform set_config('role', 'anon', true); perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  foreach tb in array array['settings', 'days', 'weeks', 'push_subs', 'feedback', 'assist_calls'] loop
    begin execute format('select count(*) from public.%I', tb) into n; ok := false; exception when insufficient_privilege then ok := true; end;
    assert ok, tb || ': анонім має доступ';
  end loop;
  begin perform public.delete_me(); ok := false; exception when insufficient_privilege then ok := true; end;
  assert ok, 'delete_me: може викликати анонім';

  -- нагадування: двом порожнім дням — по одному, повтор — нікому; заповнений день не турбуємо
  perform set_config('role', 'service_role', true);
  select count(*) into n from public.remind_due() e where e in (ea, eb);
  assert n = 2, 'нагадати мали двом, а нагадано ' || n;
  select count(*) into n from public.remind_due() e where e in (ea, eb);
  assert n = 0, 'повторний виклик нагадує ще раз';
  perform public.remind_fix(array[eb], array[ea]);
  perform set_config('role', 'none', true);
  select count(*) into n from public.push_subs where endpoint = eb;
  assert n = 0, 'мертву підписку не видалено';
  update public.days set data = '{"tasks":[],"habits":{"x":true}}' where user_id = a;
  select count(*) into n from public.remind_due() e where e = ea;
  assert n = 0, 'нагадує, хоча день заповнено';
  update public.days set data = '"зіпсовано"' where user_id = a;   -- дивні дані однієї людини не ламають нагадування всім
  select count(*) into n from public.remind_due() e where e = ea;
  assert n = 1, 'після збою надсилання не пробує ще раз';

  -- плани: нагадуємо вчасний і щорічний «за день»; виконане, без нагадування й зіпсоване — ні; двічі — ні; чужому — ні
  perform set_config('role', 'none', true);
  update public.days set data = jsonb_build_object('tasks', jsonb_build_array(
    jsonb_build_object('id', 'p', 'text', 'Дзвінок', 'at', to_char(ts, 'HH24:MI'), 'rem', 0),
    jsonb_build_object('id', 'd', 'text', 'Зроблено', 'at', to_char(ts, 'HH24:MI'), 'rem', 0, 'done', true),
    jsonb_build_object('id', 'n', 'text', 'Мовчки', 'at', to_char(ts, 'HH24:MI')),
    jsonb_build_object('id', 'z', 'text', 'Зіпсоване', 'at', '99:99', 'rem', 'x'), 'рядок', 5), 'reg', jsonb_build_array('k'), 'habits', jsonb_build_object('w', true)) where user_id = a;
  update public.settings set data = data || jsonb_build_object('lang', 'it', 'habits', jsonb_build_array('сміття', jsonb_build_object('id', 'x', 'n', 'Я-звичка', 'e', '📖', 'at', to_char(ts, 'HH24:MI')),
    jsonb_build_object('id', 'w', 'n', 'Відмічена', 'at', to_char(ts, 'HH24:MI')), jsonb_build_object('id', 'v', 'n', 'Без часу')), 'regular', jsonb_build_array('сміття', jsonb_build_object('id', 'r', 'wd', extract(isodow from ts)::int - 1, 'text', 'Я-регулярна', 'at', to_char(ts, 'HH24:MI')),
    jsonb_build_object('id', 'k', 'wd', extract(isodow from ts)::int - 1, 'text', 'Видалена', 'at', to_char(ts, 'HH24:MI')), jsonb_build_object('id', 'o', 'wd', extract(isodow from ts)::int % 7, 'text', 'Інший день', 'at', to_char(ts, 'HH24:MI'))), 'yearly', jsonb_build_array('сміття', jsonb_build_object('id', 'q', 'md', '99-99', 'text', 'q', 'rem', 0),
    jsonb_build_object('id', 'y', 'text', 'День народження', 'md', to_char(ts + interval '1 day', 'MM-DD'), 'at', to_char(ts, 'HH24:MI'), 'rem', 1440))) where user_id = a;
  perform set_config('role', 'service_role', true);
  select string_agg(x->>'text' || e.lang, ',' order by x->>'text') into tb from public.plan_due() e cross join jsonb_array_elements(e.list) x where e.endpoint in (ea, eb);
  assert tb = 'День народженняit,Дзвінокit,Я-звичкаit,Я-регулярнаit', 'плани: нагадано не те — ' || coalesce(tb, 'нічого');
  select count(*) into n from public.plan_due() e where e.endpoint in (ea, eb);
  assert n = 0, 'плани: нагадує двічі';
  perform public.plan_retry(array[ea]);
  select count(*) into n from public.plan_due() e where e.endpoint = ea;
  assert n = 1, 'плани: після збою не пробує ще раз';
  perform public.plan_retry(array[ea]);
  perform set_config('role', 'none', true);
  update public.settings set data = data || '{"quiet":true}' where user_id = a;
  perform set_config('role', 'service_role', true);
  select count(*) into n from public.plan_due() e where e.endpoint = ea;
  assert n = 0, 'плани: нагадує, хоча нагадування вимкнено';

  -- видалення акаунта: зникає все A і нічого від B
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  perform public.delete_me();
  perform set_config('role', 'none', true);
  select (select count(*) from auth.users where id = a) + (select count(*) from public.settings where user_id = a) + (select count(*) from public.days where user_id = a)
    + (select count(*) from public.weeks where user_id = a) + (select count(*) from public.push_subs where user_id = a) + (select count(*) from public.feedback where user_id = a) into n;
  assert n = 0, 'після видалення акаунта лишились рядки';
  select count(*) into n from public.settings where user_id = b;
  assert n = 1, 'видалення A зачепило B';
end $$;
-- вода: свій часовий пояс, щоб «зараз» було 11:05 — тоді нагадування о 11:00 саме в межах 15 хв
do $$
declare a uuid := gen_random_uuid(); e text := 'https://fcm.googleapis.com/fcm/send/water-' || a; d interval := (time '11:05' - (now() at time zone 'UTC')::time) + interval '24 hours';
  z text := format('<X>-%s:%s', extract(hour from d)::int % 24, lpad(extract(minute from d)::int::text, 2, '0')); l jsonb; n int;
begin
  insert into auth.users (id, email) values (a, a || '@check.test');
  insert into public.settings (user_id, data) values (a, '{"lang":"uk","waterRem":true,"norm":{"water":2}}');
  insert into public.push_subs (endpoint, user_id, tz, p256dh, auth) values (e, a, z, repeat('A', 87), repeat('B', 22));
  insert into public.days (user_id, day, data) values (a, (now() at time zone z)::date, '{"water":0.75}');
  select list into l from public.plan_due() where endpoint = e;
  assert l->0->>'text' = 'Час випити склянку води · 0,75 з 2 л' and l->0->>'id' = 'w-11:00' and jsonb_array_length(l) = 1, 'вода: ' || coalesce(l::text, 'нічого');
  select count(*) into n from public.plan_due() where endpoint = e; assert n = 0, 'вода: двічі';
  update public.push_subs set told = '{}' where endpoint = e; update public.days set data = '{"water":2}' where user_id = a;
  select count(*) into n from public.plan_due() where endpoint = e; assert n = 0, 'вода: норму випито, а нагадує';
  update public.days set data = '{"water":1}' where user_id = a; update public.settings set data = data - 'waterRem' where user_id = a;
  select count(*) into n from public.plan_due() where endpoint = e; assert n = 0, 'вода: вимкнено, а нагадує';
  update public.settings set data = '{"lang":"en","waterRem":true,"norm":{"water":"x"}}' where user_id = a;
  select list into l from public.plan_due() where endpoint = e; assert l->0->>'text' = 'Time for a glass of water · 1 of 2 L', 'вода en: ' || coalesce(l::text, 'нічого');
  update public.push_subs set told = '{}' where endpoint = e;   -- свій розклад: кожні 1,5 год з 08:00 — 11:00 є
  update public.settings set data = '{"waterRem":{"every":1.5,"from":"08:00","to":"20:00"}}' where user_id = a;
  select list into l from public.plan_due() where endpoint = e; assert l->0->>'id' = 'w-11:00', 'вода 1,5 год: ' || coalesce(l::text, 'нічого');
  update public.push_subs set told = '{}' where endpoint = e;   -- кожні 2 год з 08:00 — 11:00 немає
  update public.settings set data = '{"waterRem":{"every":2,"from":"08:00","to":"20:00"}}' where user_id = a;
  select count(*) into n from public.plan_due() where endpoint = e; assert n = 0, 'вода: нагадує не за розкладом';
end $$;
rollback;
select 'УСЕ ДОБРЕ: чужого не видно й не змінити, нагадування й видалення працюють' as "перевірка";
