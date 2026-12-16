-- Копія бази: один рядок на людину. SQL Editor → вставити цілком → Run → Export → Download CSV.
-- Лише читає. У файлі чужі щоденники: тримати його тільки в себе, не в папці app (вона публікується на GitHub).
-- Не входять: журнал фраз feedback, лічильник асистента й підписки на нагадування (їх люди вмикають знову).
select u.email::text as email,
  (select count(*) from public.days d where d.user_id = u.id) as days_n,
  (select count(*) from public.weeks w where w.user_id = u.id) as weeks_n,
  (select s.data::text from public.settings s where s.user_id = u.id) as settings,
  (select json_agg(json_build_object('day', d.day, 'data', d.data) order by d.day)::text from public.days d where d.user_id = u.id) as days,
  (select json_agg(json_build_object('week', w.week, 'data', w.data) order by w.week)::text from public.weeks w where w.user_id = u.id) as weeks
from auth.users u
where exists (select 1 from public.settings s where s.user_id = u.id)
   or exists (select 1 from public.days d where d.user_id = u.id)
   or exists (select 1 from public.weeks w where w.user_id = u.id)
order by u.created_at;
