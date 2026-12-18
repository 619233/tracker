import { expect, it } from 'vitest';
import { iconFor } from './habitIcon.js';
import { HABIT_ICONS } from './i18n.js';
it.each([
  ['🏃', 'Біг', 'Ранкова пробіжка', 'Бег', 'Running', 'Run 5 km', 'Corsa', 'Correre'], ['💧', 'Пити воду', 'Пить воду', 'Drink water', 'Bere acqua', "Bevi l'acqua"],
  ['📚', 'Читання', 'Читати 20 сторінок', 'Чтение', 'Читать книгу', 'Read a book', 'Leggere'], ['🐶', 'Гуляти з собакою', 'Погулять с собакой', 'Walk the dog', 'Passeggiare con il cane'],
  ['🚶', 'Прогулянка', '10 000 кроків', 'Прогулка', 'Walk', 'Passeggiata'], ['🧘', 'Медитація', 'Йога', 'Медитация', 'Meditation', 'Yoga', 'Meditazione'],
  ['🦷', 'Чистити зуби', 'Почистить зубы', 'Clean teeth', 'Lavare i denti'], ['🗣️', 'Англійська', 'Английский', 'English', 'Inglese'], ['💪', 'Тренування', 'Програма тренувань', 'Тренировка', 'Workout', 'Allenamento'],
  ['🏋️', 'Спортзал', 'Go to the gym', 'Palestra'], ['😴', 'Лягти до 23:00', 'Лечь спать вовремя', 'Sleep 8 hours', 'Dormire'], ['⏰', 'Ранній підйом', 'Подъём в 7', 'Wake up early', 'Svegliarsi presto'],
  ['📵', 'Без телефону', 'Без телефона', 'No phone', 'Meno social'], ['📞', 'Подзвонити мамі', 'Позвонить маме', 'Call mom', 'Chiamare la mamma'], ['🌱', 'Полити квіти', 'Water the plants'],
  ['🧹', 'Прибирання', 'Уборка', 'Cleaning', 'Pulizie'], ['🍬', 'Без цукру', 'Без сахара', 'No sugar', 'Niente zucchero'], ['🚭', 'Не курити', 'Не курить', 'No smoking', 'Non fumare'], ['🎸', 'Гітара', 'Гитара', 'Guitar', 'Chitarra'],
  ['🎓', 'Вивчити 10 слів', 'Выучить 10 слов'], ['🎲', 'Шахи', 'Шахматы', 'Chess', 'Scacchi'], ['🧶', 'Вʼязання', "В'язання", 'Вязание', 'Knitting'],
  // схожі початки слів, які не мають збивати
  ['🌱', 'Йогурт', 'Співбесіда', 'Кожний день щось нове', 'Готуватися до іспиту', 'Семь дел', 'Single task', 'Correct posture', 'Душа', 'Водіння', 'Винос сміття', '', '123', '🦄'],
])('іконка за назвою: %s', (e, ...names) => names.forEach(n => expect([n, iconFor(n)]).toEqual([n, e])));
it('усі підібрані іконки є в каталозі', () => { for (const w of ['біг', 'душ', 'ванна', 'крем', 'прання', 'посуд', 'покупки', 'піаніно', 'вино', 'постіль', 'родина']) expect(HABIT_ICONS).toContain(iconFor(w)); });
