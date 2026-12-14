// Етап 6: Edge Function «assistant» — текст розповіді про день → JSON полів дня.
// Ключі ШІ — лише тут, у Supabase Secrets (GROQ_API_KEY, GEMINI_API_KEY); у застосунок вони не потрапляють.
// Моделі можна змінити секретами GROQ_MODEL / GEMINI_MODEL, якщо сервіс прибере стару.
// Викликати може тільки залогінений користувач; не більше LIMIT викликів на день (таблиця assist_calls, див. ../../assistant.sql).
// Відповідь ШІ застосунок ще раз перевіряє сам (src/assist.js → clean), тож тут лише передаємо JSON.
import { createClient } from 'npm:@supabase/supabase-js@2';

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type' };
const out = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

const PROMPT = `You fill in a daily habit tracker from the user's short story about their day.
The story may be in Ukrainian, Russian, English or Italian. It may also be a correction like "actually sleep 8" (uk: "насправді сон 8") — then return only that field.
Return ONLY a JSON object with exactly these keys. Use null (or [] for lists) for anything NOT clearly said. Never guess.
- sleep: hours slept, number 0..12, step 0.5
- water: litres of water drunk, 0..4, step 0.25 (a glass ≈ 0.25)
- stress: 1..10 (words: low≈2, medium≈5, high≈8)
- energy: 1..5 (very low 1, low 2, medium 3, high 4, very high 5)
- mood: integer 0 great, 1 good, 2 okay / so-so, 3 bad, 4 very bad
- emo: emotions the user says they feel now (not negated), subset of ["спокій","радість","вдячність","натхнення","втома","тривога","стрес","сум","злість","самотність"] = calm, joy, gratitude, inspiration, tiredness, anxiety, stress, sadness, anger, loneliness
- well: physical wellbeing, integer 0 full of energy, 1 good, 2 okay, 3 unwell / tired / pain, 4 sick
- Word hints (uk/ru): "нормально/нормальне/норм/так собі" = 2, "добре/хороше" = 1, "чудово/відмінно" = 0, "погано" = 3 — for both mood and well.
- If a number is given as a range ("two or three", "2–3"), use the lower one. Words like "aggression/anger/irritation level N" mean stress N (and the emotion "злість").
- tasks: ids from the given "tasks" list that the user says are done
- habits: ids from the given "habits" list that the user says are done
- thought: the user's "thought of the day" in their own words if they give one, else null
- ops: list of changes to the tracker itself, ONLY when the user clearly asks for them (else []). The app asks the user to confirm. Each item is one of:
  {"op":"add_task","date":"YYYY-MM-DD","text":"...","done":false}   a one-off task on a date ("tomorrow", "on Friday" — count from "date"/"weekday" in the input).
     If the user says they DID something today that is not in "tasks", add it for "date" with "done":true.
  {"op":"add_goal","scope":"week"|"month"|"year","text":"..."}
  {"op":"done_goal","scope":"week"|"month"|"year","id":"<id from goals>"}   when the user says a goal from "goals" is finished
  {"op":"add_habit","name":"...","emoji":"<one fitting emoji>"}
  {"op":"del_habit","id":"<id from habits>"}
  {"op":"add_regular","wd":0-6,"text":"..."}   a task repeating every week; wd 0 = Monday … 6 = Sunday
  {"op":"del_regular","id":"<id from regular>"}
  Write texts in the user's language, short, capitalized. Today's tasks done/habits done go to "tasks"/"habits", not to ops.`;

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  const auth = req.headers.get('Authorization') ?? '';
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: auth } } });
  // 1) хто викликає: лише справжній користувач (токен входу), не анонім
  const { data: { user } } = await sb.auth.getUser(auth.replace(/^Bearer /, ''));
  if (!user) return out({ error: 'auth' }, 401);
  // 2) денний ліміт: лічильник у базі рахує сам сервер (assist_hit), користувач його не скине
  const { data: ok, error } = await sb.rpc('assist_hit');
  if (error) return out({ error: 'limit_check' }, 500);
  if (!ok) return out({ error: 'limit' }, 429);
  // 3) вхід: обрізаємо розміри, щоб ніхто не надіслав роман за наш ліміт токенів
  const b = await req.json().catch(() => ({}));
  const text = typeof b.text === 'string' ? b.text.trim().slice(0, 2000) : '';
  if (!text) return out({ error: 'empty' }, 400);
  const list = (l: unknown, f: string) => (Array.isArray(l) ? l.slice(0, 50).map(x => ({ id: String(x?.id).slice(0, 64), name: String(x?.[f] ?? '').slice(0, 200) })) : []);
  const g = b.goals ?? {}, day = /^\d{4}-\d{2}-\d{2}$/.test(b.date) ? b.date : null;
  const input = { lang: String(b.lang).slice(0, 5), date: day, weekday: day ? new Date(day + 'T12:00Z').toLocaleDateString('en', { weekday: 'long' }) : null,
    tasks: list(b.tasks, 'text'), habits: list(b.habits, 'n'),
    goals: { week: list(g.week, 'text'), month: list(g.month, 'text'), year: list(g.year, 'text') },
    regular: Array.isArray(b.regular) ? list(b.regular, 'text').map((x, i) => ({ ...x, wd: Number(b.regular[i]?.wd) })) : [], story: text };
  // 4) ШІ (кожен не довше 10 с): спершу Groq, а якщо він не відповів (ліміт, збій, немає ключа) — Gemini. Обидва ключі необовʼязкові, потрібен хоча б один.
  const msg = JSON.stringify(input);
  const why: string[] = [];   // чому не вийшло — у відповідь і в Logs (без ключів)
  // { only: 'gemini' } — перевірити запасний ШІ, не вимикаючи Groq
  for (const ask of b.only === 'gemini' ? [gemini] : [groq, gemini]) {
    const txt = await ask(msg).catch(e => `!${ask.name}: ${e}`);
    if (txt.startsWith('!')) { why.push(txt.slice(1)); continue; }
    try { return out({ result: JSON.parse(txt) }); } catch { why.push(`${ask.name}: bad json`); }
  }
  console.error('assistant: AI failed', why);
  return out({ error: 'ai', why }, 502);
});

// Groq (безкоштовний рівень, режим JSON); рядок з «!» — причина невдачі
async function groq(msg: string) {
  const key = Deno.env.get('GROQ_API_KEY'); if (!key) return '!groq: no key';
  const r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(10000),
    body: JSON.stringify({ model: Deno.env.get('GROQ_MODEL') || 'openai/gpt-oss-120b', temperature: 0, response_format: { type: 'json_object' },
      messages: [{ role: 'system', content: PROMPT }, { role: 'user', content: msg }] }),
  });
  if (!r.ok) return `!groq: ${r.status} ${(await r.text()).slice(0, 200)}`;
  return (await r.json()).choices?.[0]?.message?.content ?? '!groq: empty';
}

// Gemini (безкоштовний рівень, відповідь одразу JSON); запасний, бо безкоштовно Google може використовувати тексти для навчання
async function gemini(msg: string) {
  const key = Deno.env.get('GEMINI_API_KEY'); if (!key) return '!gemini: no key';
  const model = Deno.env.get('GEMINI_MODEL') || 'gemini-flash-latest';   // «latest» — Google сам веде на чинну модель, не зникне, як llama у Groq
  let r: Response | undefined;
  // спершу без «роздумів» (швидко); якщо модель такого не підтримує (400) — звичайний запит
  for (const thinking of [{ thinkingConfig: { thinkingBudget: 0 } }, {}]) {
    r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(10000),
      body: JSON.stringify({ systemInstruction: { parts: [{ text: PROMPT }] }, contents: [{ role: 'user', parts: [{ text: msg }] }],
        generationConfig: { temperature: 0, responseMimeType: 'application/json', ...thinking } }),
    });
    if (r.status !== 400) break;
  }
  if (!r!.ok) return `!gemini: ${r!.status} ${(await r!.text()).slice(0, 200)}`;
  return (await r!.json()).candidates?.[0]?.content?.parts?.[0]?.text ?? '!gemini: empty';
}
