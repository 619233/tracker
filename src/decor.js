/* ═══ Сезони і свята (перенесено з макету сьогодні.html) ═══
   Модуль малює прикраси поверх DOM, який намалював Preact: фон (#decor), фігурки, гілки, кучки, сніг, гірлянди, знахідку.
   App перед кожним малюванням кличе setDeco(...) (тема, дата, вкладка, звук), а після — placeDeco() і applyDeco().
   Тема: fall — що падає фоном; figs — набір фігурок (щодня 4 випадкові); pile — кучка; branch — гілка на кутку картки;
   find — «знахідка дня», у кожної теми своя; scene — ілюстрація порожніх екранів (лише анімація, без тапів).
   Фігурка F(емодзі, 'назва УКР|РУС|EN', анімація тапу, ['репліка УКР|РУС|EN', …], {k — як рухається кожен 3-й тап: fly/walk/roll;
   або особлива поведінка, bits — на що розлітається від 6 швидких тапів (sway — неживе, замість вибуху гойдається), snd — звук (немає — тихо),
   goo — «стікає» (торт, тістечко, гарбуз, мед), rt — емодзі дивиться вправо, hot — пара, candle, lit}; репліка '||' — «не говорить») */
import { pic, picUrl, preload, picText, EMO } from './fluent.js';
import { WOLF, DOG } from './pals.js';
import { t, li } from './i18n.js';
import { buzz, calm } from './fx.js';
import { clamp, findAward, findFam, findCount, findsClosed } from './calc.js';

// рядок 'УКР|РУС|EN|ITA'; якщо перекладу немає — береться англійський
const P4 = s => { const a = s.split('|'); while (a.length < 4) a.push(a[2] ?? ''); return a; };
const F = (e, n, a, say, o = {}) => ({ e, n: P4(n), a, say: say.map(P4), ...o });
const WIN = { fall: 'snow', caps: 1, pile: 'drift', branch: 'fir', family: 'winter' };
export const DECO = {
  winter: { ...WIN, scene: 'winter', find: '🎁', figs: [
    F('☃️', 'Сніговик|Снеговик|Snowman|Pupazzo di neve', 'p-jump', ['Брр! ❄️|Брр! ❄️|Brrr! ❄️|Brrr! ❄️', 'Де моя морква? 🥕|Где моя морковка? 🥕|Where’s my carrot? 🥕|Dov’è la mia carota? 🥕', 'Холодно, але весело!|Холодно, но весело!|Cold but fun!|Freddo ma divertente!'], { bits: ['snowball', 'snowball', '🥕', '🎩', 'flake'], snd: 'puff' }),
    F('🐧', 'Пінгвін|Пингвин|Penguin|Pinguino', 'p-waddle', ['Ковзаю! ⛸️|Скольжу! ⛸️|Sliding! ⛸️|Scivolo! ⛸️', 'Тут як удома 🧊|Тут как дома 🧊|Feels like home 🧊|Mi sento a casa 🧊', 'Лап-лап|Шлёп-шлёп|Waddle-waddle|Dondola-dondola'], { k: 'walk', bits: ['flake', '🐟', 'snowball'], snd: 'squeak' }),
    F('🐕', 'Сірко|Серко|Sirko the dog|Sirko il cane', 'p-wag', ['Га? Що кажеш? Не чую 👂|А? Что говоришь? Не слышу 👂|Eh? Speak up, I can’t hear 👂|Eh? Parla più forte, non sento 👂', 'Ох, старі мої лапи… 🐾|Ох, старые мои лапы… 🐾|Oh, my poor old paws… 🐾|Ahi, le mie vecchie zampe… 🐾', 'Гав… Ні, здалося 😌|Гав… Нет, показалось 😌|Woof… no, just imagined it 😌|Bau… no, mi era sembrato 😌', 'Сніжки? Я краще подрімаю 😴|Снежки? Я лучше подремлю 😴|Snowballs? I’d rather nap 😴|Palle di neve? Meglio un pisolino 😴', 'Ти вдома? От і добре 💛|Ты дома? Вот и хорошо 💛|You’re home? That’s good 💛|Sei a casa? Bene così 💛', 'Вовк співає? А я й не чую 🙉|Волк поёт? А я и не слышу 🙉|The wolf is singing? Can’t hear a thing 🙉|Il lupo canta? Non sento niente 🙉', 'Хату стережу. Одним оком 🏠|Дом стерегу. Одним глазом 🏠|Guarding the house. With one eye 🏠|Faccio la guardia. Con un occhio solo 🏠', 'Старий друг дорожчий за кісточку 🦴|Старый друг дороже косточки 🦴|An old friend beats any bone 🦴|Un vecchio amico vale più di un osso 🦴', 'То не я вив. То вовк 😏|Это не я выл. Это волк 😏|That howl wasn’t me. It was the wolf 😏|Non ero io a ululare. Era il lupo 😏', 'Заходь, вареників на всіх вистачить 🥟|Заходи, вареников на всех хватит 🥟|Come in, dumplings for everyone 🥟|Entra, ci sono ravioli per tutti 🥟'], { k: 'walk', svg: 'dog', cls: 'dog pal', bits: ['🐾', '🦴', 'flake', 'snowball'] }),
    F('🐺', 'Вовк із казки|Волк из сказки|Folktale wolf|Lupo della fiaba', 'p-howl', ['Ох і наївся… 🥟|Ох и наелся… 🥟|Oof, I’m so full… 🥟|Uff, sono pienissimo… 🥟', 'Тримайте мене, бо заспіваю! 🎶|Держите меня, а то запою! 🎶|Hold me back or I’ll sing! 🎶|Tenetemi, o mi metto a cantare! 🎶', 'Ау-у-у! Це я ще розспівуюсь 🎶|Ау-у-у! Это я ещё распеваюсь 🎶|Awooo! Just warming up 🎶|Auuu! Mi sto solo scaldando 🎶', 'Собачка? Ми з ним давні друзі 🐾|Пёсик? Мы с ним старые друзья 🐾|The dog? We go way back 🐾|Il cane? Siamo vecchi amici 🐾', 'Я тут тихенько, під столом 🤫|Я тут тихонько, под столом 🤫|I’ll just sit quietly under the table 🤫|Sto qui buono buono, sotto il tavolo 🤫', 'Ще один вареник — і додому|Ещё один вареник — и домой|One more dumpling, then home|Ancora un raviolo e poi a casa'], { k: 'walk', svg: 'wolf', cls: 'wolf pal', bits: ['🥟', '🎶', '🐾', 'fluff'] }),
    F('🐦', 'Снігурик|Снегирь|Bullfinch|Ciuffolotto', 'p-jump', ['Цвірінь!|Чирик!|Tweet!|Cip!', 'Зернятко? 🌾|Зёрнышко? 🌾|A seed? 🌾|Un semino? 🌾', 'Тьох!|Фьюить!|Chirp!|Cip-cip!'], { k: 'fly', bits: ['feather', 'flake'], snd: 'chirp' }),
    F('🐇', 'Зайчик|Зайчик|Bunny|Coniglietto', 'p-jump', ['Стриб-стриб!|Прыг-скок!|Hop-hop!|Hop-hop!', 'Сліди на снігу 🐾|Следы на снегу 🐾|Tracks in the snow 🐾|Impronte sulla neve 🐾'], { k: 'walk', bits: ['snowball', 'fluff'], snd: 'squeak' }),
    F('🦌', 'Олень|Олень|Deer|Cervo', 'p-nod', ['Тихий ліс 🌲|Тихий лес 🌲|Quiet forest 🌲|Bosco silenzioso 🌲', 'Дзень-дзень 🔔|Дзинь-дзинь 🔔|Jingle-jingle 🔔|Din-din 🔔'], { k: 'walk', bits: ['flake', '🌿'], snd: 'puff' }),
    F('🍷', 'Глінтвейн|Глинтвейн|Mulled wine|Vin brulé', 'p-sip', ['Ммм, тепло 🍷|Ммм, тепло 🍷|Mmm, warm 🍷|Mmm, che calore 🍷', 'З корицею й апельсином 🍊|С корицей и апельсином 🍊|With cinnamon and orange 🍊|Con cannella e arancia 🍊'], { hot: 1, svg: 'mulled', bits: ['🍊', 'ember', '✨'] })] },
  spring: { fall: 'petal', pile: 'petals', branch: 'sakura', family: 'spring', scene: 'spring', find: '🐞', figs: [
    F('🐝', 'Бджілка|Пчёлка|Bee|Ape', 'p-buzz', ['Дзззз 🌸|Жжжж 🌸|Bzzzz 🌸|Bzzzz 🌸', 'Де тут мед?|Где тут мёд?|Where’s the honey?|Dov’è il miele?', 'Працюю!|Работаю!|Busy!|Al lavoro!'], { k: 'fly', bits: ['🍯', 'petalY', 'petal'], snd: 'buzz' }),
    F('🎐', 'Ліхтарик|Фонарик|Lantern|Lanterna', 'p-lamp', ['|||'], { bits: ['✨', '✨'] }),
    F('🐦', 'Пташка|Птичка|Bird|Uccellino', 'p-jump', ['Тьох-тьох!|Фьюить!|Tweet-tweet!|Cip-cip!', 'Весна! 🌱|Весна! 🌱|Spring! 🌱|Primavera! 🌱'], { k: 'fly', bits: ['feather', 'petal'], snd: 'chirp' }),
    F('🌷', 'Тюльпан|Тюльпан|Tulip|Tulipano', 'p-swing', ['|||'], { bits: ['petalR', 'petalR', '🌱'] }),
    F('🦌', 'Олень|Олень|Deer|Cervo', 'p-nod', ['Нові роги ростуть 🦌|Новые рога растут 🦌|New antlers growing 🦌|Crescono le nuove corna 🦌', 'Пасуся 🌿|Пасусь 🌿|Grazing 🌿|Bruco l’erba 🌿'], { k: 'walk', bits: ['🌿', 'petal'], snd: 'puff' }),
    F('🦆', 'Качечка|Уточка|Duck|Paperella', 'p-waddle', ['Кря-кря! 🌱|Кря-кря! 🌱|Quack-quack! 🌱|Qua-qua! 🌱', 'Плюх у калюжу 💧|Плюх в лужу 💧|Splash in a puddle 💧|Splash nella pozzanghera 💧', 'Весна прийшла!|Весна пришла!|Spring is here!|È arrivata la primavera!'], { k: 'walk', bits: ['feather', '💧'] }),
    F('🍯', 'Барильце меду|Бочонок мёда|Honey pot|Vasetto di miele', 'p-wiggle', ['Солоденько 🍯|Сладенько 🍯|So sweet 🍯|Che dolce 🍯', 'Не для ведмедя!|Не для медведя!|Not for bears!|Non per gli orsi!'], { goo: '#f0a92b', bits: ['honey', '🐝'], snd: 'pop' }),
    F('🍵', 'Чай|Чай|Tea|Tè', 'p-sip', ['Зелений чай 🍵|Зелёный чай 🍵|Green tea 🍵|Tè verde 🍵', 'Чай під сакурою 🌸|Чай под сакурой 🌸|Tea under sakura 🌸|Tè sotto i ciliegi 🌸'], { hot: 1, bits: ['🍃', '✨'], snd: 'sip' })] },
  summer: { fall: 'firefly', pile: 'shells', branch: 'palm', family: 'summer', scene: 'summer', find: '🦀', figs: [
    F('🦋', 'Метелик|Бабочка|Butterfly|Farfalla', 'p-flutter', ['|||', 'Лечу! 🌼|Лечу! 🌼|Flying! 🌼|Volo! 🌼'], { k: 'fly', bf: 1, bits: ['✨', 'petalY'], snd: 'flutter' }),
    F('🫙', 'Баночка світлячків|Баночка светлячков|Firefly jar|Barattolo di lucciole', 'p-wiggle', ['Летіть! ✨|Летите! ✨|Fly! ✨|Volate! ✨', 'Світиться!|Светится!|It glows!|Brilla!'], { k: 'jar', bits: ['firefly'] }),
    F('🐚', 'Мушля|Ракушка|Seashell|Conchiglia', 'p-wiggle', ['Шшш… море 🌊|Шшш… море 🌊|Shhh… the sea 🌊|Shhh… il mare 🌊', 'Послухай!|Послушай!|Listen!|Ascolta!'], { bits: ['🫧', 'sand'], snd: 'wave' }),
    F('🌻', 'Соняшник|Подсолнух|Sunflower|Girasole', 'p-swing', ['|||'], { bits: ['seed', 'seed', 'seed', 'petalY'], snd: 'pop' }),
    F('🦀', 'Крабик|Крабик|Crab|Granchio', 'p-wiggle', ['Клац-клац 🦀|Щёлк-щёлк 🦀|Click-clack 🦀|Clic-clac 🦀', 'Боком, боком!|Боком, боком!|Sideways, sideways!|Di lato, di lato!'], { k: 'walk', bits: ['🫧', 'sand'], snd: 'click' }),
    F('🍹', 'Лимонад|Лимонад|Lemonade|Limonata', 'p-sip', ['Лимонад! 🍋|Лимонад! 🍋|Lemonade! 🍋|Limonata! 🍋', 'Дзень — лід 🧊|Дзынь — лёд 🧊|Clink — ice 🧊|Tin — ghiaccio 🧊'], { bits: ['🍋', 'shard', '🫧'], snd: 'tinkle' })] },
  autumn: { fall: 'leaf', pile: 'leaves', branch: 'maple', family: 'autumn', scene: 'autumn', find: '🍄', figs: [
    F('🦔', 'Їжачок|Ёжик|Hedgehog|Riccio', 'p-sniff', ['Пф-пф 🍎|Пф-пф 🍎|Sniff-sniff 🍎|Snif-snif 🍎', 'Шурх-шурх 🍂|Шурх-шурх 🍂|Rustle-rustle 🍂|Fruscio-fruscio 🍂', 'Я колючий!|Я колючий!|I’m prickly!|Sono pungente!'], { k: 'roll', bits: ['leaf', '🍎', '🍄'], snd: 'sniff' }),
    F('🦉', 'Сова|Сова|Owl|Gufo', 'p-nod', ['Угу! 🌙|Угу! 🌙|Hoot! 🌙|Uh-uh! 🌙', 'Угу-угу…|Угу-угу…|Hoo-hoo…|Uh-uh…', 'Хто тут?|Кто тут?|Who’s there?|Chi c’è?'], { k: 'fly', bits: ['feather', 'leaf'], snd: 'hoot' }),
    F('🦌', 'Олень|Олень|Deer|Cervo', 'p-nod', ['Осінній ліс 🍂|Осенний лес 🍂|Autumn forest 🍂|Bosco d’autunno 🍂', 'Мої роги — найкращі! 🦌|Мои рога — лучшие! 🦌|My antlers are the best! 🦌|Le mie corna sono le più belle! 🦌'], { k: 'walk', bits: ['leaf', '🌰'] }),
    F('🐿️', 'Білочка|Белочка|Squirrel|Scoiattolo', 'p-jump', ['Горішок! 🌰|Орешек! 🌰|A nut! 🌰|Una nocciola! 🌰', 'Запаси на зиму!|Запасы на зиму!|Stocking up for winter!|Faccio scorte per l’inverno!', 'Цок-цок|Цок-цок|Chitter-chatter|Chiacchiera-chiacchiera'], { k: 'walk', bits: ['🌰', 'leaf'], snd: 'squeak' }),
    F('🍄', 'Грибочок|Грибочек|Mushroom|Funghetto', 'p-swing', ['|||'], { sway: 1, bits: ['spore', 'spore', 'leaf'], snd: 'pop' }),
    F('☕', 'Кава|Кофе|Coffee|Caffè', 'p-sip', ['Тепла кава ☕|Тёплый кофе ☕|Warm coffee ☕|Caffè caldo ☕', 'Тепло і затишно ☕|Тепло и уютно ☕|Warm and cosy ☕|Caldo e accogliente ☕'], { hot: 1, bits: ['✨', 'leaf'] }),
    F('🍎', 'Яблучко|Яблочко|Apple|Mela', 'p-swing', ['|||'], { sway: 1, bits: ['seed', '🍏'], snd: 'crunch' })] },
  mykolai: { ...WIN, scene: 'fir', find: '🍬', figs: [
    F('🎁', 'Подарунок|Подарок|Gift|Regalo', 'p-jump', ['Від Миколая! 🎁|От Николая! 🎁|From St Nicholas! 🎁|Da San Nicola! 🎁', 'Під подушкою!|Под подушкой!|Under the pillow!|Sotto il cuscino!'], { bits: ['🍬', '🍭', 'confetti'], snd: 'pop' }),
    F('🍭', 'Льодяник|Леденец|Lollipop|Lecca-lecca', 'p-twirl', ['Солоденький 🍭|Сладенький 🍭|Sweet 🍭|Dolce 🍭'], { bits: ['🍬', '✨'] }),
    F('☃️', 'Сніговик|Снеговик|Snowman|Pupazzo di neve', 'p-jump', ['Брр! ❄️|Брр! ❄️|Brrr! ❄️|Brrr! ❄️', 'Чекаю Миколая|Жду Николая|Waiting for St Nicholas|Aspetto San Nicola'], { bits: ['snowball', '🥕', 'flake'], snd: 'puff' }),
    F('🍪', 'Пряник|Пряник|Gingerbread|Pan di zenzero', 'p-wiggle', ['Хрум! 🍪|Хрум! 🍪|Crunch! 🍪|Crunch! 🍪'], { bits: ['crumb', 'crumb', '✨'], snd: 'crunch' }),
    F('🥛', 'Молоко|Молоко|Milk|Latte', 'p-sip', ['Для Миколая 🥛|Для Николая 🥛|For St Nicholas 🥛|Per San Nicola 🥛'], { bits: ['drop', '🍪'], snd: 'sip' })] },
  christmas: { ...WIN, garland: 1, scene: 'fir', find: '🌟', figs: [
    F('🌟', 'Звізда колядників|Звезда колядников|Carollers’ star|Stella dei cantori', 'p-shine', ['Добрий вечір тобі! 🎶|Добрый вечер тебе! 🎶|Good evening to you! 🎶|Buonasera a voi! 🎶', 'Нова радість стала ✨|Новая радость настала ✨|A new joy has come ✨|È arrivata una nuova gioia ✨', 'Христос народився!|Христос родился!|Christ is born!|Cristo è nato!'], { bits: ['✨', '⭐'], snd: 'chime' }),
    F('🔔', 'Дзвоник|Колокольчик|Bell|Campanella', 'p-ring', ['Дзінь-дзінь! 🔔|Дзинь-дзинь! 🔔|Ding-dong! 🔔|Din-don! 🔔'], { bits: ['note', '✨'], snd: 'bell' }),
    F('🕯️', 'Свічка|Свеча|Candle|Candela', 'p-flicker', ['Тепло і тихо 🕯️|Тепло и тихо 🕯️|Warm and quiet 🕯️|Calore e silenzio 🕯️', 'Свят-вечір|Святой вечер|Holy Eve|Santa Vigilia'], { candle: 1, bits: ['ember', '✨'] }),
    F('🐑', 'Ягнятко|Ягнёнок|Lamb|Agnellino', 'p-jump', ['Бе-е! 🐑|Бе-е! 🐑|Baa! 🐑|Beee! 🐑', 'Бе-е-е…|Бе-е-е…|Baa-a-a…|Be-e-e…'], { k: 'walk', bits: ['wool', 'wool', 'wool'], snd: 'bleat' }),
    F('🐐', 'Коза з вертепу|Коза из вертепа|Nativity goat|Capra del presepe', 'p-jump', ['Де коза ходить, там жито родить 🌾|Где коза ходит, там рожь родит 🌾|Where the goat walks, the rye grows 🌾|Dove passa la capra, cresce la segale 🌾', 'Ме-е!|Ме-е!|Meh-eh!|Meee!'], { k: 'walk', bits: ['🌾', 'wool'], snd: 'bleat' }),
    F('🫖', 'Узвар|Узвар|Uzvar|Uzvar', 'p-sip', ['Узвар! 🍐|Узвар! 🍐|Uzvar! 🍐|Uzvar! 🍐', 'Кутя і узвар 🥣|Кутья и узвар 🥣|Kutia and uzvar 🥣|Kutia e uzvar 🥣'], { hot: 1, bits: ['🍐', '✨'], snd: 'sip' })] },
  newyear: { ...WIN, garland: 1, scene: 'fir', find: '🔴', figs: [
    F('🎄', 'Ялинка|Ёлочка|Christmas tree|Albero di Natale', 'p-glow', ['Хо-хо-хо! 🎅|Хо-хо-хо! 🎅|Ho-ho-ho! 🎅|Oh-oh-oh! 🎅', 'З Новим роком! 🎆|С Новым годом! 🎆|Happy New Year! 🎆|Buon anno! 🎆'], { bits: ['bauble', '⭐', '✨'], snd: 'chime' }),
    F('🎁', 'Подарунок|Подарок|Gift|Regalo', 'p-jump', ['Сюрприз! 🎉|Сюрприз! 🎉|Surprise! 🎉|Sorpresa! 🎉', 'Що всередині?|Что внутри?|What’s inside?|Cosa c’è dentro?'], { bits: ['confetti', '🎀', '✨'], snd: 'pop' }),
    F('🧸', 'Ведмедик|Мишка|Teddy bear|Orsacchiotto', 'p-wiggle', ['Обійми! 🤗|Обнимашки! 🤗|Hugs! 🤗|Abbracci! 🤗'], { bits: ['fluff', '💛'] }),
    F('🍾', 'Шампанське|Шампанское|Champagne|Spumante', 'p-jump', ['Пум! 🥂|Пум! 🥂|Pop! 🥂|Pop! 🥂'], { bits: ['🫧', 'confetti'], snd: 'pop' }),
    F('🦌', 'Олень|Олень|Reindeer|Renna', 'p-nod', ['Везу подарунки 🛷|Везу подарки 🛷|Bringing gifts 🛷|Porto i regali 🛷'], { k: 'walk', bits: ['flake', '🔔'], snd: 'bell' }),
    F('☕', 'Какао|Какао|Cocoa|Cioccolata calda', 'p-sip', ['Какао з зефірками ☕|Какао с зефирками ☕|Cocoa with marshmallows ☕|Cioccolata con marshmallow ☕'], { hot: 1, bits: ['fluff', '✨'], snd: 'sip' })] },
  vodokhreshche: { ...WIN, scene: 'winter', find: '🕊️', figs: [
    F('🕊️', 'Голуб|Голубь|Dove|Colomba', 'p-nod', ['Мир! 🕊️|Мир! 🕊️|Peace! 🕊️|Pace! 🕊️', 'Гуль-гуль|Гуль-гуль|Coo-coo|Tru-tru'], { k: 'fly', bits: ['feather', 'feather'], snd: 'coo' }),
    F('🧊', 'Крижинка|Льдинка|Ice cube|Cubetto di ghiaccio', 'p-wiggle', ['Холодно! 🥶|Холодно! 🥶|So cold! 🥶|Che freddo! 🥶', 'Хрусь!|Хрусь!|Crack!|Crac!'], { bits: ['shard', 'shard', 'drop'] }),
    F('🕯️', 'Свічка|Свеча|Candle|Candela', 'p-flicker', ['Світло 🕯️|Свет 🕯️|Light 🕯️|Luce 🕯️'], { candle: 1, bits: ['ember', '✨'] }),
    F('🫖', 'Чай|Чай|Tea|Tè', 'p-sip', ['Зігрітись ☕|Согреться ☕|Warming up ☕|Mi scaldo ☕'], { hot: 1, bits: ['drop', '✨'], snd: 'sip' })] },
  valentine: { fall: 'heart', pile: 'petals', family: 'valentine', scene: 'hearts', find: '💌', figs: [
    F('💝', 'Серце|Сердце|Heart|Cuore', 'p-squash', ['Тук-тук 💓|Тук-тук 💓|Thump-thump 💓|Tum-tum 💓', 'Для тебе!|Для тебя!|For you!|Per te!'], { bits: ['💗', '💖', '💕'], snd: 'heartbeat' }),
    F('👼', 'Купідон|Купидон|Cupid|Cupido', 'p-nod', ['Влучив! 💘|Попал! 💘|Bullseye! 💘|Centro! 💘', 'Ціль обрано 🎯|Цель выбрана 🎯|Target locked 🎯|Bersaglio puntato 🎯'], { k: 'cupid', bits: ['💘', '✨'], snd: 'twang' }),
    F('🧸', 'Ведмедик|Мишка|Teddy bear|Orsacchiotto', 'p-wiggle', ['Обійми! 🤗|Обнимашки! 🤗|Hugs! 🤗|Abbracci! 🤗'], { bits: ['fluff', '💗'] }),
    F('🌹', 'Троянда|Роза|Rose|Rosa', 'p-swing', ['Обережно, колюча 🌹|Осторожно, колючая 🌹|Careful, thorns 🌹|Attento, spine 🌹'], { bits: ['petalR', 'petalR', '🌿'] }),
    F('🍫', 'Шоколад|Шоколад|Chocolate|Cioccolato', 'p-squash', ['Солодко 🍫|Сладко 🍫|Sweet 🍫|Dolce 🍫'], { bits: ['crumbC', 'crumbC', '💗'], snd: 'crunch' })] },
  easter: { fall: 'petal', pile: 'petals', branch: 'willow', family: 'spring', scene: 'easter', find: '🥚', figs: [
    F('🥚', 'Писанка|Писанка|Easter egg|Uovo di Pasqua', 'p-wiggle', ['|||'], { k: 'hatch', bits: ['shell', 'shell', '🐣'], snd: 'crack' }),
    F('🐇', 'Кролик|Кролик|Bunny|Coniglietto', 'p-jump', ['Стриб! 🥕|Прыг! 🥕|Hop! 🥕|Hop! 🥕', 'Де ж яйця?|Где же яйца?|Where are the eggs?|Dove sono le uova?'], { k: 'walk', bits: ['fluff', '🥕'], snd: 'squeak' }),
    F('🐥', 'Курчатко|Цыплёнок|Chick|Pulcino', 'p-jump', ['Пі-пі!|Пи-пи!|Cheep-cheep!|Pio-pio!', 'Пі!|Пи!|Cheep!|Pio!'], { bits: ['feather', 'petalY'], snd: 'chirp' }),
    F('🧺', 'Кошик|Корзинка|Basket|Cestino', 'p-wiggle', ['Паска і писанки 🧺|Пасха и писанки 🧺|Paska and painted eggs 🧺|Paska e uova dipinte 🧺'], { k: 'basket', sway: 1, bits: ['🥚', '🌷', 'crumb'], snd: 'pop' }),
    F('🌷', 'Тюльпан|Тюльпан|Tulip|Tulipano', 'p-swing', ['|||'], { bits: ['petalR', '🌱'] })] },
  independence: { fall: 'ribbon', family: 'independence', scene: 'field', find: '🌻', figs: [
    F('🌻', 'Соняшник|Подсолнух|Sunflower|Girasole', 'p-swing', ['|||'], { bits: ['seed', 'seed', 'petalY'], snd: 'pop' }),
    F('🕊️', 'Голуб|Голубь|Dove|Colomba', 'p-nod', ['Мир! 🕊️|Мир! 🕊️|Peace! 🕊️|Pace! 🕊️'], { k: 'fly', bits: ['feather'], snd: 'coo' }),
    F('🌾', 'Колосок|Колосок|Wheat ear|Spiga di grano', 'p-swing', ['Хліб — усьому голова 🍞|Хлеб — всему голова 🍞|Bread is the head of all 🍞|Il pane è il re della tavola 🍞'], { bits: ['grain', 'grain', 'grain'], snd: 'crunch' }),
    F('🇺🇦', 'Прапор|Флаг|Flag|Bandiera', 'p-wave', ['Слава Україні! 💙💛|Слава Украине! 💙💛|Glory to Ukraine! 💙💛|Gloria all’Ucraina! 💙💛'], { bits: ['ribbonB', 'ribbonY'], snd: 'chime' })] },
  halloween: { fall: 'spooky', pile: 'leaves', branch: 'bare', family: 'halloween', scene: 'halloween', find: '👻', figs: [
    F('🎃', 'Гарбуз|Тыква|Pumpkin|Zucca', 'p-glow', ['Бу! 👻|Бу! 👻|Boo! 👻|Bu! 👻', 'Хі-хі-хі|Хи-хи-хи|Hee-hee-hee|Ih-ih-ih'], { lit: 1, goo: '#ff8c1a', bits: ['🎃', 'seed', 'ember'], snd: 'boo' }),
    F('🐈‍⬛', 'Котик|Котик|Cat|Gatto', 'p-arch', ['Мяу! 🐾|Мяу! 🐾|Meow! 🐾|Miao! 🐾', 'Ш-ш-ш!|Ш-ш-ш!|Hiss!|Fff!'], { k: 'walk', bits: ['🐾', 'fluff'], snd: 'meow' }),
    F('🕷️', 'Павучок|Паучок|Spider|Ragno', 'p-drop', ['Плету павутину 🕸️|Плету паутину 🕸️|Spinning a web 🕸️|Tesso la ragnatela 🕸️'], { k: 'spider', bits: ['🕸️', 'web'], snd: 'creak' }),
    F('🦇', 'Кажан|Летучая мышь|Bat|Pipistrello', 'p-nod', ['Ій-ій!|Ий-ий!|Eek-eek!|Squit-squit!'], { k: 'fly', bits: ['🦇'] }),
    F('👻', 'Привид|Привидение|Ghost|Fantasma', 'p-float', ['Бу! 👻|Бу! 👻|Boo! 👻|Bu! 👻', 'У-у-у…|У-у-у…|Ooo-ooo…|Uuu-uuu…'], { bits: ['mist', 'mist'], snd: 'whoo' }),
    F('🪦', 'Надгробок|Надгробие|Tombstone|Lapide', 'p-wiggle', ['Тут спочиває вчорашня лінь 💤|Здесь покоится вчерашняя лень 💤|Here lies yesterday’s laziness 💤|Qui giace la pigrizia di ieri 💤'], { k: 'grave', bits: ['🦴', '🌫️'], snd: 'creak' })] },
  // ── США (вибір країни в «Профілі», 14.12) ──
  xmas: { ...WIN, garland: 1, stockings: 1, scene: 'fir', find: '🌟', figs: [
    F('🎅', 'Санта|Санта|Santa|Babbo Natale', 'p-jump', ['Хо-хо-хо! 🎁|Хо-хо-хо! 🎁|Ho-ho-ho! 🎁|Oh-oh-oh! 🎁', 'Ти був слухняним? 😉|Ты был послушным? 😉|Have you been good? 😉|Sei stato buono? 😉', 'Сани готові 🛷|Сани готовы 🛷|Sleigh is ready 🛷|La slitta è pronta 🛷'], { k: 'walk', svg: 'santa', bits: ['🎁', 'flake'] }),
    F('🥛', 'Молоко й печиво для Санти|Молоко и печенье для Санты|Milk and cookies for Santa|Latte e biscotti per Babbo Natale', 'p-sip', ['Санта любить молоко 🥛|Санта любит молоко 🥛|Santa loves milk 🥛|Babbo Natale adora il latte 🥛', 'І печиво! 🍪|И печенье! 🍪|And cookies! 🍪|E i biscotti! 🍪'], { svg: 'milk', bits: ['drop', 'crumb', 'crumb'] }),
    F('☃️', 'Сніговик|Снеговик|Snowman|Pupazzo di neve', 'p-jump', ['Веселого Різдва! 🎄|Весёлого Рождества! 🎄|Merry Christmas! 🎄|Buon Natale! 🎄', 'Де моя морква? 🥕|Где моя морковка? 🥕|Where’s my carrot? 🥕|Dov’è la mia carota? 🥕'], { bits: ['snowball', 'flake', '🥕'] }),
    F('🦌', 'Рудольф|Рудольф|Rudolph|Rudolph', 'p-nod', ['Мій ніс світиться! ✨|Мой нос светится! ✨|My nose glows! ✨|Il mio naso brilla! ✨', 'Дзень-дзень 🔔|Дзинь-дзинь 🔔|Jingle-jingle 🔔|Din-din 🔔'], { k: 'walk', bits: ['flake', '✨'] }),
    F('🔔', 'Дзвоник|Колокольчик|Bell|Campanella', 'p-ring', ['Дзінь-дзінь! 🔔|Дзинь-дзинь! 🔔|Ding-dong! 🔔|Din-don! 🔔'], { bits: ['note', '✨'] })] },
  stpatrick: { fall: 'clover', family: 'stpatrick', scene: 'spring', find: '🍀', figs: [
    F('☘️', 'Конюшина|Клевер|Shamrock|Trifoglio', 'p-swing', ['На щастя! ☘️|На удачу! ☘️|For luck! ☘️|Porta fortuna! ☘️', 'Зелений день 💚|Зелёный день 💚|A green day 💚|Una giornata verde 💚'], { sway: 1, bits: ['leaf', '✨'] }),
    F('🌈', 'Веселка|Радуга|Rainbow|Arcobaleno', 'p-rainbow', ['А в кінці — золото! 🪙|А в конце — золото! 🪙|Gold at the end! 🪙|In fondo c’è l’oro! 🪙'], { sway: 1, bits: ['✨', '✨'] }),
    F('🪙', 'Монетка|Монетка|Gold coin|Moneta d’oro', 'p-hop', ['Дзень! ✨|Дзинь! ✨|Clink! ✨|Tin! ✨', 'Золото лепрекона|Золото лепрекона|Leprechaun’s gold|L’oro del leprecauno'], { k: 'roll', bits: ['✨', '✨'] }),
    F('🎩', 'Капелюх|Шляпа|Top hat|Cilindro', 'p-tip', ['Святковий капелюх 🎩|Праздничная шляпа 🎩|Party hat 🎩|Cappello della festa 🎩'], { bits: ['☘️', '✨'] }),
    F('🐸', 'Жабка|Лягушка|Frog|Rana', 'p-frog', ['Ква! 💚|Ква! 💚|Ribbit! 💚|Cra-cra! 💚', 'Я теж зелена!|Я тоже зелёная!|I’m green too!|Anch’io sono verde!'], { k: 'walk', svg: 'frog', bits: ['drop', 'leaf'] }),
    F('🎻', 'Скрипка|Скрипка|Fiddle|Violino', 'p-dance', ['Ірландська мелодія 🎶|Ирландская мелодия 🎶|An Irish tune 🎶|Una melodia irlandese 🎶', 'Танцюймо! 💚|Танцуем! 💚|Let’s dance! 💚|Balliamo! 💚'], { sway: 1, bits: ['note', 'note'] })] },
  july4: { fall: 'ribbon', rc: ['#b22234', '#ffffff', '#3c3b6e'], family: 'july4', scene: 'summer', find: '🎆', figs: [
    F('🇺🇸', 'Прапор|Флаг|Flag|Bandiera', 'p-wave', ['З Днем незалежності! 🎆|С Днём независимости! 🎆|Happy Fourth of July! 🎆|Buon 4 luglio! 🎆'], { sway: 1, bits: ['✨', '⭐'] }),
    F('🦅', 'Орел|Орёл|Eagle|Aquila', 'p-nod', ['Свобода! 🦅|Свобода! 🦅|Freedom! 🦅|Libertà! 🦅', 'Лечу високо ☁️|Лечу высоко ☁️|Flying high ☁️|Volo in alto ☁️'], { k: 'fly', bits: ['feather', 'feather'] }),
    F('🌭', 'Хот-дог|Хот-дог|Hot dog|Hot dog', 'p-wiggle', ['Пікнік! 🧺|Пикник! 🧺|Picnic! 🧺|Picnic! 🧺', 'З гірчицею 😋|С горчицей 😋|With mustard 😋|Con la senape 😋'], { bits: ['crumb', 'crumb'] }),
    F('🍉', 'Кавун|Арбуз|Watermelon|Anguria', 'p-squash', ['Соковитий! 🍉|Сочный! 🍉|So juicy! 🍉|Che succosa! 🍉'], { bits: ['drop', 'seed'] }),
    F('🍔', 'Бургер|Бургер|Burger|Hamburger', 'p-squash', ['З гриля! 🔥|С гриля! 🔥|Off the grill! 🔥|Appena dalla griglia! 🔥'], { bits: ['crumb', 'crumb'] })] },
  thanksgiving: { fall: 'leaf', pile: 'leaves', branch: 'maple', family: 'thanksgiving', scene: 'autumn', find: '🌽', figs: [
    F('🦃', 'Індичка|Индейка|Turkey|Tacchino', 'p-waddle', ['Гул-гул! 🍂|Гулы-гулы! 🍂|Gobble-gobble! 🍂|Glu-glu! 🍂', 'Дякую за все! 🙏|Спасибо за всё! 🙏|Thankful for everything! 🙏|Grato per tutto! 🙏'], { k: 'walk', bits: ['feather', 'feather', 'leaf'] }),
    F('🥧', 'Гарбузовий пиріг|Тыквенный пирог|Pumpkin pie|Torta di zucca', 'p-squash', ['Ще шматочок? 😋|Ещё кусочек? 😋|One more slice? 😋|Un’altra fetta? 😋'], { goo: '#e9a04a', bits: ['🥧', 'crumb', 'crumb'] }),
    F('🌽', 'Кукурудза|Кукуруза|Corn|Mais', 'p-wiggle', ['Урожай! 🌾|Урожай! 🌾|Harvest! 🌾|Raccolto! 🌾'], { bits: ['grain', 'grain'] }),
    F('🍠', 'Батат|Батат|Sweet potato|Patata dolce', 'p-squash', ['Запечений 🔥|Запечённый 🔥|Roasted 🔥|Al forno 🔥'], { bits: ['crumb'] }),
    F('🍎', 'Яблучко|Яблочко|Apple|Mela', 'p-squash', ['|||'], { bits: ['seed', 'drop'] })] },
  // ── Канада, Британія, Польща, Німеччина (14.12) ──
  canadaday: { fall: 'leaf', family: 'canadaday', scene: 'summer', find: '🍁', figs: [
    F('🇨🇦', 'Прапор|Флаг|Flag|Bandiera', 'p-wave', ['З Днем Канади! 🍁|С Днём Канады! 🍁|Happy Canada Day! 🍁|Buon Canada Day! 🍁'], { sway: 1, bits: ['✨', '🍁'] }),
    F('🦫', 'Бобер|Бобр|Beaver|Castoro', 'p-chew', ['Будую греблю 🪵|Строю плотину 🪵|Building a dam 🪵|Costruisco una diga 🪵', 'Хрусь-хрусь!|Хрусь-хрусь!|Gnaw-gnaw!|Rosicchia-rosicchia!'], { k: 'walk', bits: ['leaf', 'crumb'] }),
    F('🥞', 'Млинці з кленовим сиропом|Блины с кленовым сиропом|Pancakes with maple syrup|Pancake con sciroppo d’acero', 'p-squash', ['Кленовий сироп! 🍁|Кленовый сироп! 🍁|Maple syrup! 🍁|Sciroppo d’acero! 🍁'], { goo: '#c98a2e', bits: ['🥞', 'drop'] }),
    F('🏒', 'Хокейна ключка|Хоккейная клюшка|Hockey stick|Bastone da hockey', 'p-slap', ['Гол! 🥅|Гол! 🥅|Goal! 🥅|Gol! 🥅'], { sway: 1, bits: ['✨', '✨'] }),
    F('🍁', 'Кленовий лист|Кленовый лист|Maple leaf|Foglia d’acero', 'p-twirl', ['|||'], { sway: 1, bits: ['leaf', 'leaf'] })] },
  bonfire: { fall: 'firefly', family: 'bonfire', scene: 'autumn', find: '🎇', figs: [
    F('🔥', 'Багаття|Костёр|Bonfire|Falò', 'p-flare', ['Remember, remember… 🎆|Remember, remember… 🎆|Remember, remember… 🎆|Remember, remember… 🎆', 'Тепло 🔥|Тепло 🔥|So warm 🔥|Che calore 🔥'], { cls: 'fire', bits: ['ember', 'ember'] }),
    F('🎆', 'Феєрверк|Фейерверк|Fireworks|Fuochi d’artificio', 'p-boom', ['Бум! ✨|Бум! ✨|Boom! ✨|Bum! ✨', 'Ого, як яскраво! 🎆|Ого, как ярко! 🎆|Wow, so bright! 🎆|Wow, che luce! 🎆'], { svg: 'firework', cls: 'firework', sway: 1, bits: ['✨', '⭐', 'confetti'] }),
    F('🎇', 'Бенгальський вогник|Бенгальский огонь|Sparkler|Stellina scintillante', 'p-spark', ['Ш-ш-ш ✨|Ш-ш-ш ✨|Fizz ✨|Sfrizz ✨', 'Загадай бажання ✨|Загадай желание ✨|Make a wish ✨|Esprimi un desiderio ✨'], { svg: 'sparkler', cls: 'sparkler', sway: 1, bits: ['ember', '✨'] }),
    F('🍎', 'Яблуко в карамелі|Яблоко в карамели|Toffee apple|Mela caramellata', 'p-shine', ['Солодке! 🍬|Сладкое! 🍬|So sweet! 🍬|Che dolce! 🍬'], { svg: 'toffee', cls: 'glossy', sway: 1, bits: ['seed', 'drop'] }),
    F('🦉', 'Сова|Сова|Owl|Gufo', 'p-nod', ['Угу! 🌙|Угу! 🌙|Hoo-hoo! 🌙|Uh-uh! 🌙'], { k: 'fly', bits: ['feather', 'feather'] })] },
  plindep: { fall: 'ribbon', rc: ['#ffffff', '#dc143c'], family: 'plindep', scene: 'autumn', find: '🌹', figs: [
    F('🇵🇱', 'Прапор|Флаг|Flag|Bandiera', 'p-wave', ['Свято Незалежності! 🎆|Праздник Независимости! 🎆|Independence Day! 🎆|Festa dell’Indipendenza! 🎆'], { sway: 1, bits: ['✨', '🌹'] }),
    F('🦅', 'Білий орел|Белый орёл|White Eagle|Aquila bianca', 'p-nod', ['Білий орел — герб Польщі 🦅|Белый орёл — герб Польши 🦅|The White Eagle of Poland 🦅|L’Aquila bianca della Polonia 🦅'], { k: 'fly', cls: 'white', bits: ['feather', 'feather'] }),
    F('🥐', 'Рогалик святого Мартіна|Рогалик святого Мартина|St. Martin’s croissant|Cornetto di San Martino', 'p-wiggle', ['З маком! 😋|С маком! 😋|With poppy seeds! 😋|Ai semi di papavero! 😋'], { bits: ['crumb', 'crumb'] }),
    F('🌹', 'Троянда|Роза|Rose|Rosa', 'p-bloom', ['|||'], { sway: 1, bits: ['petal', 'petal'] }),
    F('🕯️', 'Свічка|Свеча|Candle|Candela', 'p-flicker', ['Памʼятаємо 🕯️|Помним 🕯️|We remember 🕯️|Ricordiamo 🕯️'], { candle: 1, bits: ['ember', '✨'] })] },
  martin: { fall: 'leaf', pile: 'leaves', branch: 'maple', family: 'martin', scene: 'autumn', find: '🏮', figs: [
    F('🏮', 'Ліхтарик|Фонарик|Lantern|Lanterna', 'p-lampsw', ['|||'], { lit: 1, sway: 1, bits: ['✨', 'ember'] }),
    F('🐎', 'Кінь святого Мартіна|Конь святого Мартина|St. Martin’s horse|Cavallo di San Martino', 'p-gallop', ['І-го-го! 🍂|И-го-го! 🍂|Neigh! 🍂|Iiih! 🍂'], { k: 'walk', bits: ['leaf', 'leaf'] }),
    F('🪿', 'Гуска|Гусь|Goose|Oca', 'p-honk', ['Га-га-га!|Га-га-га!|Honk-honk!|Qua-qua-qua!'], { k: 'walk', bits: ['feather', 'feather'] }),
    F('🥨', 'Брецель|Брецель|Pretzel|Brezel', 'p-wiggle', ['Солоний 🧂|Солёный 🧂|Salty 🧂|Salato 🧂'], { bits: ['crumb', 'crumb'] }),
    F('🕯️', 'Свічка|Свеча|Candle|Candela', 'p-flicker', ['Тепле світло 🕯️|Тёплый свет 🕯️|Warm light 🕯️|Luce calda 🕯️'], { candle: 1, bits: ['ember', '✨'] })] },
  birthday: { fall: 'balloon', family: 'birthday', scene: 'cake', find: '🍰', figs: [
    F('🎂', 'Торт|Торт|Cake|Torta', 'p-dance', ['З днем народження! 🎉|С днём рождения! 🎉|Happy birthday! 🎉|Buon compleanno! 🎉', 'Загадай бажання 🕯️|Загадай желание 🕯️|Make a wish 🕯️|Esprimi un desiderio 🕯️'], { goo: '#fde7ef', bits: ['🍰', '🍓', '🍒', '🕯️'], snd: 'party' }),
    F('🥳', 'Святкуємо|Празднуем|Party|Festa', 'p-dance', ['Ура! 🥳|Ура! 🥳|Hooray! 🥳|Evviva! 🥳'], { bits: ['confetti', '🎉'], snd: 'party' }),
    F('🎁', 'Подарунок|Подарок|Gift|Regalo', 'p-jump', ['Сюрприз! 🎁|Сюрприз! 🎁|Surprise! 🎁|Sorpresa! 🎁'], { bits: ['confetti', '🎀'], snd: 'pop' }),
    F('🧁', 'Капкейк|Капкейк|Cupcake|Cupcake', 'p-squash', ['|||'], { goo: '#f7d6e0', bits: ['crumb', '🍒'], snd: 'pop' })] },
};
// Звуки фігурок (14.12): справжні записи з freesound.org (CC0) і mixkit.co (Mixkit License), вибрані користувачем на слух; список — public/snd/README.md.
// Фігурка без свого запису — мовчить (синтез звучав ненатурально). Ключ — тема → емодзі фігурки.
const VOICE = {
  winter: { '☃️': 'snow', '🦌': 'snort', '🐧': 'penguin', '🐕': 'dog', '🐺': 'wolf', '🐇': 'sniff2', '🐦': 'chirp', '🍷': 'mulled' },
  spring: { '🐝': 'buzz', '🐦': 'bird', '🦌': 'branch', '🍯': 'honey', '🍵': 'teaS', '🦆': 'duck' },
  summer: { '🦋': 'flutter', '🐚': 'shell', '🦀': 'click', '🍹': 'lemon', '🫙': 'cricket' },
  autumn: { '🦔': 'sniff', '🦌': 'rut', '🦉': 'hoot', '🐿️': 'squirrel', '🍄': 'mush', '☕': 'coffee', '🍎': 'crunch' },
  mykolai: { '🎁': 'paper', '🍭': 'lolly', '☃️': 'snow', '🍪': 'ginger', '🥛': 'milk' },
  christmas: { '🌟': 'star', '🔔': 'bell', '🕯️': 'candle', '🐑': 'bleat', '🐐': 'goat', '🫖': 'kettle' },
  newyear: { '🎄': 'tree', '🎁': 'paper', '🧸': 'teddy', '🍾': 'pop', '🦌': 'deerN', '☕': 'cocoa' },
  vodokhreshche: { '🕊️': 'coo', '🕯️': 'candle', '🫖': 'teaV', '🧊': 'ice' },
  valentine: { '💝': 'heartbeat', '👼': 'twang', '🧸': 'teddy', '🍫': 'choc' },
  easter: { '🐇': 'sniff2', '🐥': 'chick', '🥚': 'egg' }, independence: { '🕊️': 'coo', '🌾': 'flag', '🇺🇦': 'flag' },
  halloween: { '🎃': 'boo', '🐈‍⬛': 'meow', '🦇': 'bat', '👻': 'ghost', '🪦': 'creak', '🕷️': 'spider' },
  xmas: { '🎅': 'santa', '☃️': 'snow', '🥛': 'milk', '🦌': 'deerN', '🔔': 'bell' },
  stpatrick: { '☘️': 'magic', '🌈': 'harp', '🪙': 'coin', '🎩': 'hat', '🐸': 'frog', '🎻': 'fiddle' },
  july4: { '🇺🇸': 'flag', '🦅': 'eagle', '🌭': 'sausage', '🍉': 'melon', '🍔': 'burger' },
  thanksgiving: { '🦃': 'turkey', '🥧': 'oven', '🌽': 'popcorn', '🍠': 'cutting', '🍎': 'crunch' },
  canadaday: { '🦫': 'timber', '🇨🇦': 'flag', '🥞': 'syrup', '🏒': 'hockey', '🍁': 'leaves' },
  bonfire: { '🔥': 'fire', '🎆': 'boom', '🎇': 'sparkle', '🦉': 'hoot', '🍎': 'crunch' },
  plindep: { '🇵🇱': 'flag', '🦅': 'eagle', '🕯️': 'candle' },
  martin: { '🐎': 'gallop', '🪿': 'goose', '🥨': 'chips', '🕯️': 'candle' },
  birthday: { '🎂': 'cake', '🥳': 'party', '🎁': 'paper', '🧁': 'cupcake' },
};
for (const [k, v] of Object.entries(DECO)) v.figs.forEach(f => { f.snd = VOICE[k]?.[f.e]; });

// стан від App: тема (null — оформлення вимкнено), дата на екрані, сьогодні, вкладка, звук, налаштування (st) й що робити при новій знахідці
let cfg = { key: null, date: '', today: '', tab: 'today', sound: true, st: {}, onFind: () => {} };
let found = '';   // день, коли знайшли щойно (App зберігає дату трохи пізніше)
export const setDeco = c => { cfg = c; };
const decoKey = () => cfg.key;
const $ = id => document.getElementById(id);

// детермінований «рандом» за рядком: однаковий протягом дня, інший завтра і для іншої теми
function rng(seed) {
  let a = 7; for (const c of seed) a = Math.imul(a ^ c.charCodeAt(0), 2654435761) >>> 0;
  return () => { a = a + 0x6D2B79F5 >>> 0; let t = a; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
const pick = (R, a) => a[Math.floor(R() * a.length)];
const NS = 'http://www.w3.org/2000/svg';
const mkEl = (tag, cls, css) => { const e = document.createElement(tag); if (cls) e.className = cls; if (css) e.style.cssText = css; return e; };
const say = s => s[li()];   // репліка поточною мовою

/* ── звуки: тихий синтез без файлів (вимикається в «Профілі») ── */
let AC; const ac = () => AC || (AC = new (window.AudioContext || window.webkitAudioContext)());
function tone(f0, f1, dur, type = 'sine', vol = .04, delay = 0, lp) {
  const c = ac(), t = c.currentTime + delay, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t);
  if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .012); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  let n = o; if (lp) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; o.connect(f); n = f; }
  n.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + .05); return o;
}
// мікрофон: два тони вгору — слухаю, вниз — вимкнувся; чути, навіть не дивлячись на екран (не залежить від сезонних звуків)
export function micTone(on) { try { const [a, b] = on ? [660, 990] : [990, 660]; tone(a, 0, .11, 'sine', .07); tone(b, 0, .14, 'sine', .07, .12); } catch { /* без звуку — не біда */ } }
function noise(dur, freq, vol = .04, delay = 0, q = 1) {
  const c = ac(), t = c.currentTime + delay, b = c.createBuffer(1, Math.ceil(c.sampleRate * dur), c.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = b; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + dur); s.connect(f).connect(g).connect(c.destination); s.start(t);
}
function bleat() {   // «бе-е»: пилка з вібрато через фільтр
  const c = ac(); [[0, 440, .28], [.3, 400, .6]].forEach(([d, f0, len]) => {
    const t = c.currentTime + d, o = c.createOscillator(), l = c.createOscillator(), lg = c.createGain(), fl = c.createBiquadFilter(), g = c.createGain();
    o.type = 'sawtooth'; o.frequency.value = f0; l.frequency.value = 9; lg.gain.value = 30; l.connect(lg).connect(o.frequency); fl.type = 'lowpass'; fl.frequency.value = 1300;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.03, t + .04); g.gain.exponentialRampToValueAtTime(.0001, t + len);
    o.connect(fl).connect(g).connect(c.destination); o.start(t); l.start(t); o.stop(t + len + .05); l.stop(t + len + .05);
  });
}
const SND = {
  bell: () => { [[880, 1.6, .035], [2430, .9, .012], [4750, .5, .006]].forEach(([f, d, v]) => { tone(f, 0, d, 'sine', v); tone(f, 0, d, 'sine', v * .7, .38); }); },
  chime: () => [0, 1, 2, 3].forEach(i => tone(pick(Math.random, [1047, 1175, 1319, 1568, 1760]), 0, 1.2, 'sine', .02, i * .13)),
  bleat, chirp: () => [0, .13].forEach(d => tone(2300, 3500, .08, 'sine', .03, d)),
  squeak: () => tone(900, 1400, .12, 'triangle', .03), yip: () => tone(700, 1050, .09, 'triangle', .03),
  pop: () => tone(520, 120, .13, 'sine', .05), puff: () => noise(.28, 700, .035, 0, .8),
  crack: () => { noise(.05, 3200, .06, 0, 2); noise(.05, 2200, .045, .08, 2); },
  boom: () => { noise(.5, 180, .07, 0, .6); tone(110, 38, .45, 'sine', .05); },
  sip: () => { noise(.2, 1100, .025, 0, 3); tone(280, 520, .14, 'sine', .015, .2); },
  buzz: () => tone(205, 225, .5, 'sawtooth', .012, 0, 900),
  hoot: () => { tone(420, 380, .25, 'sine', .04); tone(400, 350, .4, 'sine', .04, .38); },
  coo: () => { tone(320, 270, .25, 'sine', .035); tone(330, 260, .32, 'sine', .035, .3); },
  meow: () => { tone(520, 820, .18, 'sawtooth', .016, 0, 1600); tone(820, 460, .32, 'sawtooth', .016, .18, 1600); },
  tinkle: () => [0, .07, .15].forEach(d => tone(2600 + Math.random() * 900, 0, .3, 'sine', .015, d)),
  heartbeat: () => { tone(75, 50, .12, 'sine', .09); tone(75, 50, .12, 'sine', .07, .2); },
  twang: () => { tone(330, 310, .45, 'triangle', .035); noise(.2, 3000, .02, .05, 1); },
  whoo: () => tone(300, 520, .9, 'sine', .025), boo: () => { tone(180, 120, .4, 'sawtooth', .015, 0, 700); tone(600, 900, .3, 'sine', .015, .25); },
  creak: () => tone(120, 190, .5, 'sawtooth', .012, 0, 800), wave: () => noise(1, 450, .03, 0, .5),
  party: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0, .25, 'triangle', .025, i * .09)),
  crunch: () => { for (let i = 0; i < 4; i++) noise(.05, 2500, .03, i * .05, 2); }, flutter: () => { for (let i = 0; i < 5; i++) noise(.035, 1800, .018, i * .06, 4); },
  click: () => [0, .11].forEach(d => noise(.03, 4200, .045, d, 5)), grumble: () => tone(110, 85, .5, 'sawtooth', .015, 0, 600),
  sniff: () => [0, .12, .24].forEach(d => noise(.07, 2000, .022, d, 2)), frost: () => [0, .05, .1].forEach(d => tone(3000 + d * 4000, 0, .2, 'sine', .008, d)),
};
// записи: вантажаться при першому тапі, далі з памʼяті; тихо, не довше 2,6 с, з плавним згасанням
const FILES = new Set(['bleat', 'goat', 'hoot', 'coo', 'meow', 'chirp', 'sniff', 'click', 'crunch', 'snow', 'flutter', 'buzz', 'bell', 'pop', 'paper', 'kettle', 'twang', 'heartbeat', 'boo', 'creak',
  'penguin', 'squirrel', 'teddy', 'ginger', 'shell', 'branch', 'cocoa', 'bat', 'ach', 'dog', 'wolf', 'deerN', 'bird', 'ghost', 'mulled', 'honey', 'teaS', 'lemon', 'mush', 'coffee', 'lolly', 'milk', 'star', 'candle', 'tree', 'teaV', 'choc', 'flag', 'cake', 'party', 'cupcake', 'pile', 'find', 'sniff2',
  'santa', 'magic', 'harp', 'coin', 'hat', 'frog', 'fiddle', 'eagle', 'sausage', 'melon', 'burger', 'turkey', 'oven', 'popcorn', 'cutting', 'syrup', 'hockey', 'leaves', 'fire', 'boom', 'sparkle', 'gallop', 'goose', 'chips', 'timber', 'snort', 'rut', 'duck', 'chick', 'spider', 'cricket', 'egg', 'ice']);
// вирівнювання гучності (14.12): множник під гучність найгучніших 50-мс шматків кожного запису (90-й перцентиль), щоб усі звучали однаково;
// пік не вище 0,95. Їжачок (sniff) і зайчик/кролик (sniff2) — без змін, так попросив користувач.
// гучність кожного файлу: однаковий рівень у найгучніших 0,4 с, але пік не вище 0,95 (вимірено 14.12 у браузері). sniff/sniff2 — свідомо як є
const LOUD = {ach: 0.21, timber: 2.77, bat: 0.79, bell: 0.4, bird: 8.34, bleat: 0.77, boo: 0.1, boom: 0.36, branch: 1.88, burger: 0.63, buzz: 0.45, cake: 2.68, candle: 4.19, chips: 2.54, chirp: 0.29, choc: 2.49, click: 9.16, cocoa: 1.52, coffee: 0.56, coin: 0.41, coo: 1.04, creak: 3.53, crunch: 1.61, cupcake: 4.25, cutting: 1.99, deerN: 0.47, dog: 0.28, duck: 7.5, chick: 2.86, spider: 1, cricket: 9, egg: 3.1, ice: 5.7, wolf: 0.41, eagle: 0.38, fiddle: 2.36, find: 0.35, fire: 58.97, flag: 0.84, flutter: 33.59, frog: 1.89, gallop: 1.35, ghost: 0.32, ginger: 1.45, goat: 3.08, goose: 5.31, harp: 0.34, hat: 0.52, heartbeat: 1.1, hockey: 0.23, honey: 4.44, hoot: 1, kettle: 0.76, leaves: 1.88, lemon: 0.32, lolly: 1.81, magic: 0.6, melon: 2.2, meow: 25.76, milk: 2.32, mulled: 1.7, mush: 1, oven: 1.08, paper: 0.53, party: 0.47, penguin: 0.57, pile: 2.06, pop: 0.99, popcorn: 0.63, santa: 0.55, sausage: 2.48, shell: 0.95, snow: 1.55, sparkle: 0.6, squirrel: 0.42, star: 0.41, syrup: 0.38, teaS: 1.86, teaV: 1.21, teddy: 0.82, tree: 0.6, turkey: 0.27, twang: 1.11, snort: 0.44, rut: 1.67};
// з якої секунди грати запис (найвиразніший шматок не на початку)
const OFF = { rut: 2.4, chick: 10.8, cricket: 8, egg: 2.6, ice: 8.3 };
const BUF = {};
const RATE = { wolf: .68, dog: .68 }; const long = {};   // вовк і старий Сірко звучать нижче й повільніше
function playFile(k) {
  const c = ac(), url = (import.meta.env?.BASE_URL ?? '/') + 'snd/' + k + '.mp3?v=' + __SND__;
  (BUF[k] ||= fetch(url).then(r => r.arrayBuffer()).then(b => c.decodeAudioData(b))).then(buf => {
    const off = OFF[k] || 0, s = c.createBufferSource(), g = c.createGain(), t = c.currentTime, rate = RATE[k] || 1, len = Math.min((buf.duration - off) / rate, RATE[k] ? 4 : 2.6);
    s.buffer = buf; s.playbackRate.value = rate; if (RATE[k]) { try { long[k]?.stop(); } catch {} long[k] = s; }   // довге виття не накладається саме на себе
    const v = .45 * (LOUD[k] ?? 1);
    g.gain.setValueAtTime(v, t); g.gain.setValueAtTime(v, t + len - .3); g.gain.linearRampToValueAtTime(0, t + len);
    s.connect(g).connect(c.destination); s.start(t, off); s.stop(t + len + .02);
  }).catch(() => { delete BUF[k]; });
}
const play = k => { if (!cfg.sound || !k) return; try { if (FILES.has(k)) playFile(k); else SND[k]?.(); } catch {} };

/* ── «матеріали»: з чого розлітаються вибухи й кучки (схожі на справжні частинки, а не лише емодзі) ── */
const FLAKE = [0, 1, 2].map(v => {   // три види сніжинок
  let s = ''; for (let i = 0; i < 6; i++) s += `<g transform="rotate(${i * 60})"><path d="M0 0V-9"/>${v > 0 ? '<path d="M0-5l-2.6-2.4M0-5l2.6-2.4"/>' : ''}${v === 2 ? '<path d="M0-8l-1.5-1.3M0-8l1.5-1.3"/>' : ''}</g>`;
  return `<svg viewBox="-10 -10 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round">${s}${v === 2 ? '<circle r="2.2"/>' : ''}</svg>`;
});
const LEAF = ['M10 1l2 4 4-1-2 4 4 2-4 1 1 4-4-2-1 4-1-4-4 2 1-4-4-1 4-2-2-4 4 1z', 'M10 1C4 6 4 14 10 19 16 14 16 6 10 1z',
  'M10 2c3 1 2 3 4 4s2 3 1 4 1 3-1 4-1 3-4 4c-3-1-2-3-4-4s-2-3-1-4-1-3 1-4 2-3 4-4z', 'M10 3c6 2 7 10 0 15-7-5-6-13 0-15z'];
const LEAFC = ['#e07a2c', '#c8452c', '#e9b53a', '#9b5a2a', '#d65f3a', '#b8862f', '#8f9a3a'];
const leafSvg = (R, c) => `<svg viewBox="0 0 20 20" width="100%" height="100%"><path d="${pick(R, LEAF)}" fill="${c || pick(R, LEAFC)}"/><path d="M10 4v14" stroke="#0003" stroke-width=".8"/></svg>`;
// трилиста конюшина (День святого Патрика): три серця навколо центру + стебло
const CLOVER = R => { const c = pick(R, ['#4caf50', '#5fb56a', '#3f9a52', '#7cc576']), h = 'M10 10C7 7 3 7.5 3.5 4.5 4 2 7.5 2 10 5 12.5 2 16 2 16.5 4.5 17 7.5 13 7 10 10Z';
  return `<svg viewBox="0 0 20 20" width="100%" height="100%">${[0, 120, 240].map(a => `<path d="${h}" transform="rotate(${a} 10 10) translate(0 -1.5)" fill="${c}"/>`).join('')}<path d="M10 10q1 5 4 8" stroke="${c}" stroke-width="1.3" fill="none"/><circle cx="10" cy="10" r="1.2" fill="#0002"/></svg>`; };
const PETALC = ['#f8c8d6', '#f3a5bd', '#fbe0e8', '#f7b4c8', '#fff4f7', '#eea0b9'];
const dot = (d, bg, extra = '') => mkEl('i', '', `width:${d}px;height:${d}px;border-radius:50%;background:${bg};${extra}`);
const R0 = Math.random;
const MAT = {
  flake: () => { const e = mkEl('i', '', `width:${9 + R0() * 6}px;height:${9 + R0() * 6}px;color:var(--snow)`); e.innerHTML = pick(R0, FLAKE); return e; },
  snowball: () => dot(6 + R0() * 6, '#fff', 'box-shadow:inset -2px -2px 0 #dbe6f2,0 0 0 1px var(--snowEdge)'),
  petal: () => mkEl('i', '', `width:9px;height:6px;border-radius:80% 0 80% 0;background:${pick(R0, PETALC)}`),
  petalY: () => mkEl('i', '', 'width:8px;height:5px;border-radius:80% 0 80% 0;background:#f4c542'),
  petalR: () => mkEl('i', '', 'width:9px;height:6px;border-radius:80% 0 80% 0;background:#d6334f'),
  leaf: () => { const e = mkEl('i', '', `width:${12 + R0() * 6}px;height:${12 + R0() * 6}px`); e.innerHTML = leafSvg(R0); return e; },
  seed: () => mkEl('i', '', 'width:4px;height:7px;border-radius:50%;background:linear-gradient(90deg,#2b2018 40%,#d8cfc0 45% 55%,#2b2018 60%)'),
  ember: () => dot(4, '#ffb347', 'box-shadow:0 0 6px 2px #ff9a1a88'),
  firefly: () => dot(5, '#ffd86b', 'box-shadow:0 0 8px 3px #ffd86b88'),
  shard: () => mkEl('i', '', `width:${7 + R0() * 6}px;height:${8 + R0() * 7}px;background:linear-gradient(135deg,#f4fbff,#a9d8f5);clip-path:polygon(50% 0,100% 40%,70% 100%,0 70%);opacity:.9`),
  shell: () => mkEl('i', '', 'width:9px;height:7px;background:#fdf6e8;clip-path:polygon(0 30%,30% 0,60% 25%,100% 10%,80% 60%,100% 100%,40% 80%,0 100%);box-shadow:inset 0 0 0 1px #d9c9a8'),
  drop: () => mkEl('i', '', 'width:6px;height:8px;border-radius:50% 50% 50% 50%/60% 60% 40% 40%;background:#7cc4e8'),
  honey: () => mkEl('i', '', 'width:7px;height:9px;border-radius:50% 50% 50% 50%/60% 60% 40% 40%;background:#f0a92b'),
  wool: () => dot(9 + R0() * 6, '#fff', 'box-shadow:0 0 0 1px #0000001a;filter:blur(.3px)'),
  fluff: () => dot(5 + R0() * 4, '#f4efe8', 'box-shadow:0 0 0 1px #0000001a'),
  feather: () => { const e = mkEl('span', '', 'font-size:12px'); e.innerHTML = pic('🪶'); return e; },
  note: () => { const e = mkEl('span', '', 'font-size:14px;color:var(--acc);font-weight:700'); e.textContent = pick(R0, ['♪', '♫', '♬']); return e; },
  confetti: () => mkEl('i', '', `width:5px;height:9px;border-radius:1px;background:${pick(R0, ['#e5737f', '#7cc4e8', '#f4c542', '#9ad18b', '#c79be8'])}`),
  crumb: () => dot(3 + R0() * 3, '#c58a4a'), crumbC: () => dot(3 + R0() * 3, '#6b3a1e'), sand: () => dot(3, '#e2c084'),
  spore: () => dot(3, '#fff', 'opacity:.8;box-shadow:0 0 3px #fff'), mist: () => dot(16, '#fff8', 'filter:blur(3px)'),
  grain: () => mkEl('i', '', 'width:4px;height:7px;border-radius:50%;background:#e1b84a'),
  bauble: () => dot(9, pick(R0, ['#e5737f', '#f4c542', '#7cc4e8', '#c79be8']), 'box-shadow:inset 2px 2px 0 #fff8'),
  ribbonB: () => mkEl('i', '', 'width:5px;height:12px;border-radius:2px;background:#0057b7'), ribbonY: () => mkEl('i', '', 'width:5px;height:12px;border-radius:2px;background:#ffd500'),
  web: () => { const e = mkEl('span', '', 'font-size:16px;opacity:.7'); e.innerHTML = pic('🕸️'); return e; },
};
const bitOf = it => { if (MAT[it]) return MAT[it](); const e = mkEl('span', '', `font-size:${12 + R0() * 7}px`); e.innerHTML = pic(it); return e; };

/* ── частинки фону ── */
function spawn(t, R = Math.random, first) {   // одна частинка; first — розкидати по висоті одразу, щоб фон не починався порожнім
  const p = document.createElement('i'), s = .6 + R() * .7, delay = first ? `;animation-delay:-${R() * 16}s` : '';
  let css = `left:${R() * 96}%;--s:${s};--sw:${(R() - .5) * 80}px;--z:${(.03 + R() * .15).toFixed(2)};--rot:${(R() < .5 ? -1 : 1) * (300 + R() * 400)}deg`;
  if (t === 'flake') { p.className = 'p-flake'; p.innerHTML = FLAKE[Math.floor(R() * 3)]; css += `;--d:${9 + R() * 8}s`; }
  else if (t === 'dot') { p.className = 'p-dot'; css += `;--d:${7 + R() * 7}s`; }
  else if (t === 'petal') { p.className = 'p-petal'; css += `;--pc:${pick(R, DECO[decoKey()]?.pc || PETALC)};--d:${9 + R() * 8}s;border-radius:${R() < .5 ? '80% 0 80% 0' : '60% 10% 60% 50%'}`; }
  else if (t === 'clover') { p.className = 'p-leaf tap'; p.dataset.act = 'ptap'; p.innerHTML = CLOVER(R); css += `;--d:${9 + R() * 8}s`; }
  else if (t === 'leaf') { p.className = 'p-leaf tap'; p.dataset.act = 'ptap'; p.innerHTML = leafSvg(R); css += `;--d:${9 + R() * 8}s`; }
  else if (t === 'firefly') { p.className = 'p-firefly'; css += `;top:${20 + R() * 70}%;--d:${3 + R() * 4}s`; }
  else if (t === 'balloon') { p.className = 'p-rise p-balloon tap'; p.dataset.act = 'ptap'; css += `;--pc:${pick(R, ['#e5737f', '#7cc4e8', '#f4c542', '#9ad18b', '#c79be8', '#f39bc2'])};--d:${14 + R() * 8}s`; }
  else if (t === 'heart') { p.className = 'p-rise tap'; p.dataset.act = 'ptap'; p.innerHTML = pic(pick(R, ['💗', '💕', '❤️', '💖'])); css += `;--d:${13 + R() * 8}s`; }
  else if (t === 'ribbon') { p.className = 'p-ribbon'; css += `;--pc:${pick(R, DECO[decoKey()]?.rc || ['#0057b7', '#ffd500'])};--d:${9 + R() * 7}s`; }
  else if (t === 'bat') { p.className = 'p-bat tap'; p.dataset.act = 'ptap'; p.innerHTML = batHTML(); css += `;top:${10 + R() * 50}%;--d:${12 + R() * 6}s`; }
  p.style.cssText = css + delay; p.dataset.t = t; return p;
}
const FALL = { clover: [['clover', 20]], snow: [['flake', 20], ['dot', 26]], petal: [['petal', 22]], leaf: [['leaf', 22]], firefly: [['firefly', 16]], heart: [['heart', 8], ['petal', 8]],
  balloon: [['balloon', 7]], ribbon: [['ribbon', 18]], spooky: [['leaf', 12], ['bat', 3]] };
let decoNow;
export function applyDeco() {   // фонові частинки створюємо лише при зміні теми, а не при кожному перемальовуванні
  const k = decoKey(), L = $('decor'); if (!L || k === decoNow) return; decoNow = k;
  L.innerHTML = '';
  if (!k || calm()) return;
  for (const [t, n] of FALL[DECO[k].fall]) for (let i = 0; i < n; i++) L.append(spawn(t, Math.random, true));
}
// тап по листочку / кульці / сердечку / кажану: частинка реагує і на її місце прилітає нова
function ptap(p) {
  const t = p.dataset.t, m = getComputedStyle(p).transform; p.style.animation = 'none'; p.style.transform = m; p.classList.remove('tap');
  const pop = t === 'balloon' || t === 'heart'; play(pop ? 'pop' : t === 'bat' ? 'flutter' : 'crunch');
  if (pop) splash(p, t === 'balloon' ? ['confetti', 'confetti', '💥'] : ['💕', '💗'], 6, 30);
  const fx = pop ? [{ transform: m }, { transform: m + ' scale(1.5)', opacity: 0 }]
    : t === 'bat' ? [{ transform: m }, { transform: m + ' translate(40px,-40px)', offset: .3 }, { transform: m + ' translate(140px,-170px) scale(.6)', opacity: 0 }]
    : [{ transform: m }, { transform: m + ` translate(${(R0() - .5) * 120}px,-50px) rotate(900deg)`, opacity: 0 }];   // листочок закручується і відлітає
  p.animate(fx, { duration: pop ? 180 : t === 'bat' ? 1400 : 900, easing: 'ease-out' }).onfinish = () => { p.remove(); $('decor')?.append(spawn(t)); };
}

/* ── прикраси на картках ── */
// DS — сцена поточної вкладки й дня (фігурки, знахідка), GR — те, що лежить (гілки, кучки): від дня не залежить.
// Обидві памʼятаються до перезапуску, тож після повернення на вкладку все там само, де було.
const SCENES = {}, GROUND = {}; let DS = {}, GR = {};
// прикраса зі сталим іменем: якщо вже стоїть — лишаємо той самий елемент, і перемальовування не обриває рух
function put(p, key, make) { let e = [...p.children].find(c => c._k === key); if (!e) { e = make(); e._k = key; p.append(e); } e.keep = true; return e; }
function boxIn(el) { const a = $('app').getBoundingClientRect(), r = el.getBoundingClientRect(); return { x: r.left - a.left + r.width / 2, y: r.top - a.top + r.height / 2 }; }
// розлітання дрібничок з точки
function splash(el, items, n = 9, dist = 50, up = true) {
  const { x, y } = typeof el.x === 'number' ? el : boxIn(el);
  for (let i = 0; i < n; i++) {
    const p = bitOf(items[i % items.length]); p.classList.add('bit'); p.style.left = x - 5 + 'px'; p.style.top = y - 5 + 'px'; $('app').append(p);
    const a = up ? Math.PI * (1.05 + i / (n - 1 || 1) * .9) : R0() * Math.PI * 2, d = dist * (.6 + R0() * .6);
    p.animate([{ transform: 'translate(0,0) scale(.4)', opacity: 1 }, { transform: `translate(${Math.cos(a) * d}px,${Math.sin(a) * d}px) scale(1)`, opacity: 1, offset: .55 },
      { transform: `translate(${Math.cos(a) * d}px,${Math.sin(a) * d + 30}px) rotate(${(R0() - .5) * 200}deg)`, opacity: 0 }],
    { duration: 1000 + R0() * 300, easing: 'cubic-bezier(.2,.7,.3,1)' }).onfinish = () => p.remove();
  }
}
// осипання зверху вниз (з гілки, дерева): частинки падають від точки, як справжні
function shed(x, y, t, n) {
  for (let i = 0; i < n; i++) {
    const p = t === 'snow' ? MAT.flake() : t === 'leaf' ? MAT.leaf() : t === 'leafG' ? (() => { const e = mkEl('i', '', 'width:14px;height:14px'); e.innerHTML = leafSvg(R0, '#5aa86a'); return e; })() : MAT.petal();
    p.classList.add('bit'); p.style.left = x + (R0() - .5) * 70 + 'px'; p.style.top = y + (R0() - .5) * 16 + 'px'; $('app').append(p);
    const fall = 180 + R0() * 260, sw = (R0() - .5) * 90;
    p.animate([{ transform: 'translate(0,0) rotate(0)', opacity: 0 }, { opacity: 1, offset: .08 }, { transform: `translate(${sw * .5}px,${fall * .5}px) rotate(${R0() * 360}deg)`, offset: .5 },
      { transform: `translate(${sw}px,${fall}px) rotate(${R0() * 720}deg)`, opacity: 0 }], { duration: 2200 + R0() * 1600, delay: R0() * 500, easing: 'ease-in' }).onfinish = () => p.remove();
  }
}
// сніг, що лежить: контур верху елемента (заокруглені кути чи коло) + шар снігу, тонший до країв, з напливами донизу
// Правило снігу: форма залежить лише від місця (key) і від того, скільки разів сніг тут струсили (capVer), —
// не від вкладки, дати чи перемальовування. Якщо сніг уже лежить — лишаємо той самий елемент, тож анімації не обриваються.
const SNOWKEY = 'tracker-snow'; let capVer = {}; try { capVer = JSON.parse(localStorage.getItem(SNOWKEY)) || {}; } catch {}
function snowCap(el, thick, key) {
  const sig = [key, capVer[key] || 0, el.offsetWidth].join(), old = [...el.children].find(c => c.dataset?.sig === sig);
  if (old) { old.keep = true; return null; }
  const R = rng('snow' + key + '#' + (capVer[key] || 0));
  const w = el.offsetWidth, h = el.offsetHeight, r = Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, w / 2, h / 2);
  if (!w) return;
  const a0 = 200 * Math.PI / 180, a1 = 1.5 * Math.PI, arcL = r * (a1 - a0), lineL = Math.max(0, w - 2 * r), total = 2 * arcL + lineL, N = Math.max(20, Math.round(total / 5));
  const ph = [R() * 6, R() * 6, R() * 6], f = [2 + R() * 2, 5 + R() * 3, 11 + R() * 4].map(v => v * 2 * Math.PI / total);
  const drips = [...Array(1 + Math.floor(R() * 3))].map(() => [arcL + R() * lineL, 2.5 + R() * 3.5, 4 + R() * 6]);
  const pts = [];
  for (let j = 0; j <= N; j++) {
    const s = j / N * total; let x, y, nx, ny;
    if (s < arcL) { const a = a0 + s / (r || 1); x = r + r * Math.cos(a); y = r + r * Math.sin(a); nx = Math.cos(a); ny = Math.sin(a); }
    else if (s <= arcL + lineL) { x = r + s - arcL; y = 0; nx = 0; ny = -1; }
    else { const a = a1 + (s - arcL - lineL) / (r || 1); x = w - r + r * Math.cos(a); y = r + r * Math.sin(a); nx = Math.cos(a); ny = Math.sin(a); }
    const taper = Math.sin(Math.PI * s / total) ** .55;
    const t = thick * taper * (.72 + .2 * Math.sin(f[0] * s + ph[0]) + .1 * Math.sin(f[1] * s + ph[1]) + .06 * Math.sin(f[2] * s + ph[2]));
    const dr = drips.reduce((m, [c, dp, wd]) => m + dp * Math.exp(-(((s - c) / wd) ** 2)), 0) * taper;
    pts.push([x, y, nx, ny, t, dr, .5 + .5 * Math.sin(f[1] * s + ph[2])]);   // останнє — де сніг починає лягати пізніше
  }
  const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('class', 'cap dz'); svg.setAttribute('aria-hidden', 'true'); svg.dataset.sig = sig; svg.keep = true;
  const pad = thick + 4; svg.setAttribute('viewBox', `0 ${-pad} ${w} ${pad + r + 8}`); svg.style.cssText = `top:${-pad}px;width:${w}px;height:${pad + r + 8}px`;
  let sp = ''; for (let i = 0; i < 3 + R() * 3; i++) { const [x, y, nx, ny, t] = pts[Math.floor(R() * N)]; sp += `<path class="sp" style="animation-delay:-${(R() * 3).toFixed(1)}s" d="M${x + nx * t} ${y + ny * t + 2}l.7 1.6 1.6.7-1.6.7-.7 1.6-.7-1.6-1.6-.7 1.6-.7z"/>`; }
  svg.innerHTML = `<path fill="url(#snowG)" stroke="var(--snowEdge)" stroke-width=".7" stroke-linejoin="round"/><g>${sp}</g>`;
  // g від 0 до 1: шар росте від самої поверхні вгору, спершу латками, напливи донизу — наприкінці
  const P = a => a.map(([x, y]) => x.toFixed(1) + ' ' + y.toFixed(1)).join('L'), [body, stars] = svg.children;
  svg.paint = g => {
    const top = [], bot = [], late = Math.max(0, (g - .6) / .4);
    for (const [x, y, nx, ny, t, dr, d] of pts) {
      const k = Math.min(1, Math.max(0, g * 1.6 - d * .6)), q = k * (2 - k), b = Math.min(1, q * 2) + dr * late;
      top.push([x + nx * t * q, y + ny * t * q]); bot.push([x - nx * b, y - ny * b]);
    }
    body.setAttribute('d', `M${P(top)}L${P(bot.reverse())}Z`); body.style.strokeOpacity = Math.min(1, g * 3); stars.style.opacity = late;
  };
  // сніжинка, що падає точно на цю поверхню
  svg.flake = () => {
    const [x, y] = pts[Math.floor((.12 + R0() * .76) * N)], c = document.createElementNS(NS, 'circle'), sw = (R0() - .5) * 16;
    c.setAttribute('cx', x); c.setAttribute('cy', y); c.setAttribute('r', 1 + R0()); c.setAttribute('fill', '#fff'); c.setAttribute('stroke', 'var(--snowEdge)'); c.setAttribute('stroke-width', '.5'); svg.append(c);
    c.animate([{ transform: `translate(${sw}px,-34px)`, opacity: 0 }, { opacity: 1, offset: .25 }, { transform: `translate(${-sw / 3}px,-14px)`, offset: .6 }, { transform: 'none', opacity: 1 }], { duration: 1300, easing: 'linear' }).onfinish = () => c.remove();
  };
  svg.paint(1);
  el.append(svg); return svg;
}
function garland(card, R) {
  const w = card.offsetWidth - 36, n = Math.round(w / 70), g = document.createElement('div'); g.className = 'garland dz'; g.dataset.act = 'garland';
  let d = 'M0 0', L = '';
  for (let i = 0; i < n; i++) { const x0 = w * i / n, x1 = w * (i + 1) / n; d += ` Q${(x0 + x1) / 2} 14 ${x1} 0`; }
  const cols = ['#f4c542', '#e5737f', '#7cc4e8', '#9ad18b', '#c79be8'], m = Math.round(w / 20);
  for (let i = 1; i < m; i++) {
    const x = w * i / m, u = (x % (w / n)) / (w / n), y = 28 * u * (1 - u) + 2;
    const c = cols[i % 5]; L += `<i style="left:${x}px;top:${y}px;background:${c};color:${c};animation-delay:-${(R() * 1.8).toFixed(2)}s"></i>`;
  }
  // дзвоник на нитці — висить у провисі гірлянди ближче до середини картки (там зазвичай вільно від тексту)
  const mid = Math.min(n - 1, Math.max(0, Math.floor(n / 2) + (R() < .5 ? -1 : 0))), bx = w * (mid + .5) / n;
  const bell = `<span class="bell" data-act="bell" role="button" aria-label="Дзвоник — подзвонити" style="left:${bx}px;animation-delay:-${(R() * 3).toFixed(2)}s">${pic('🔔')}</span>`;
  // шкарпетки з подарунками (Різдво США) — висять у сусідніх провисах гірлянди, по боках від дзвоника
  const sock = DECO[decoKey()]?.stockings ? [mid - 1, mid + 1].filter(j => j >= 0 && j < n).map(j => `<span class="bell sock" data-act="sock" role="button" aria-label="Шкарпетка з подарунками" style="left:${w * (j + .5) / n}px;animation-delay:-${(R() * 3).toFixed(2)}s">${pic('🧦')}</span>`).join('') : '';
  g.innerHTML = `<svg viewBox="0 -2 ${w} 16" preserveAspectRatio="none"><path d="${d}" fill="none" stroke="var(--sub)" stroke-width="1" opacity=".6"/></svg>${L}${bell}${sock}`;
  return g;
}
/* гілки на кутку картки: лежать на краю, тап — трясуться й осипаються (чим частіше тиснеш, тим більше) */
function blossom(x, y, r, c) {
  let s = ''; for (let i = 0; i < 5; i++) { const a = i * 72 * Math.PI / 180, px = (x + Math.cos(a) * r * .55).toFixed(1), py = (y + Math.sin(a) * r * .55).toFixed(1); s += `<ellipse cx="${px}" cy="${py}" rx="${r * .5}" ry="${r * .38}" transform="rotate(${i * 72 + 90} ${px} ${py})" fill="${c}"/>`; }
  return s + `<circle cx="${x}" cy="${y}" r="${r * .22}" fill="#d65f7a"/>`;
}
// Гілка: справжнє стебло (товще біля основи, з корою й гілочками) + обʼємні листки/квіти Fluent;
// чого у Fluent немає (хвоя, пальмове листя, вербові котики) — промальовано тут.
const bez = (p, t) => { const u = 1 - t; return [0, 1].map(k => u * u * u * p[0][k] + 3 * u * u * t * p[1][k] + 3 * u * t * t * p[2][k] + t * t * t * p[3][k]); };
function limb(p, w0, w1, n = 14) {   // кубічна крива → залита фігура, що звужується від w0 до w1
  const pts = Array.from({ length: n + 1 }, (_, i) => bez(p, i / n)), top = [], bot = [];
  pts.forEach((q, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, w = (w0 + (w1 - w0) * i / n) / 2;
    top.push([q[0] - dy / l * w, q[1] + dx / l * w]); bot.push([q[0] + dy / l * w, q[1] - dx / l * w]); });
  return { pts, d: 'M' + [...top, ...bot.reverse()].map(q => q.map(v => v.toFixed(1)).join(' ')).join('L') + 'Z' };
}
const img = (e, x, y, s, r = 0) => { const u = picUrl(e); return u ? `<image href="${u}" x="${(x - s / 2).toFixed(1)}" y="${(y - s / 2).toFixed(1)}" width="${s.toFixed(1)}" height="${s.toFixed(1)}" transform="rotate(${r.toFixed(0)} ${x.toFixed(1)} ${y.toFixed(1)})"/>` : ''; };
function branchSvg(type, R, S = R) {   // S — окремий рандом для снігу: новий сніг не міняє саму гілку
  const j = () => (R() - .5) * 6;   // кожна гілка трохи інша
  const main = limb([[-4, 10], [30, 4 + j()], [70, -10 + j()], [126, -16 + j()]], type === 'palm' ? 3.4 : 6.5, 1.2);
  const P = t => main.pts[Math.round(t * 14)];
  const twigs = [[.28, -1], [.5, 1], [.72, -1], [.86, 1]].map(([t, s]) => { const [x, y] = P(t), L = 16 + R() * 12, a = -.55 * s - .35 + (R() - .5) * .4;
    return limb([[x, y], [x + L * .35, y + L * Math.sin(a) * .4], [x + L * .7, y + L * Math.sin(a) * .8], [x + L, y + L * Math.sin(a)]], 2.4, .6, 8); });
  const bark = type === 'bare' ? ['#4b3a33', '#2c211c'] : type === 'palm' ? ['#8a7a4e', '#5f5233'] : ['#86603f', '#4f3523'];
  const defs = `<defs><linearGradient id="bk-${type}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${bark[0]}"/><stop offset="1" stop-color="${bark[1]}"/></linearGradient></defs>`;
  const wood = [main, ...(type === 'palm' ? [] : twigs)].map(l => `<path d="${l.d}" fill="url(#bk-${type})"/>`).join('')
    + main.pts.filter((_, i) => i % 3 === 1).map(([x, y]) => `<path d="M${x - 2} ${y - .6}h3" stroke="#00000030" stroke-width=".7" stroke-linecap="round"/>`).join('');   // риски кори
  const tips = [...twigs.map(l => l.pts.at(-1)), ...twigs.map(l => l.pts[4]), P(.4), P(.62), P(.95)];
  let back = '', front = '';
  if (type === 'fir') {   // хвоя: густі короткі голки вперед по обидва боки кожної гілочки (як ялинова лапа), грудки снігу зверху
    const needles = (l, len, step) => { const q = l.pts; for (let i = 1; i < q.length; i++) { const [x0, y0] = q[i - 1], [x1, y1] = q[i], ang = Math.atan2(y1 - y0, x1 - x0), seg = Math.hypot(x1 - x0, y1 - y0);
      for (let d = 0; d < seg; d += step) { const x = x0 + Math.cos(ang) * d, y = y0 + Math.sin(ang) * d, L = len * (.75 + R() * .4) * (1 - .35 * i / q.length);
        for (const sd of [-1, 1]) { const a2 = ang + sd * (.75 + R() * .3); back += `<path d="M${x.toFixed(1)} ${y.toFixed(1)}l${(Math.cos(a2) * L).toFixed(1)} ${(Math.sin(a2) * L).toFixed(1)}" stroke="${pick(R, ['#24573c', '#2f6b4a', '#3d8a5c', '#4a9a68'])}" stroke-width="1.05" stroke-linecap="round"/>`; } } } };
    needles(main, 8, 1.6); twigs.forEach(l => needles(l, 6, 1.4));
    front = [P(.3), P(.6), P(.88)].map(([x, y]) => { let g = `<ellipse cx="${x.toFixed(1)}" cy="${(y - 2).toFixed(1)}" rx="9" ry="2.6"/>`; for (let k = 0; k < 3; k++) g += `<circle cx="${(x - 4.5 + k * 4.5 + (S() - .5) * 1.5).toFixed(1)}" cy="${(y - 3.4 - S()).toFixed(1)}" r="${(2.6 + S() * 1.8).toFixed(1)}"/>`;   // одна грудка
      return `<g class="bsn" fill="#fff">${g}</g>`; }).join('');
  }
  if (type === 'sakura') tips.forEach(([x, y], i) => { front += img('🌸', x + j() / 2, y + j() / 2, 10 + R() * 6, R() * 360); if (i % 2) front += `<ellipse cx="${x + 5}" cy="${y - 4}" rx="1.8" ry="2.6" fill="#f3a5bd"/>`; });
  if (type === 'maple') tips.forEach(([x, y], i) => { front += img(i % 2 ? '🍂' : '🍁', x, y - 3, 12 + R() * 7, (R() - .5) * 80); });
  if (type === 'palm') {   // пальмове листя: довгі загострені листочки, що звисають; найдовші посередині, коротші до кінчика
    main.pts.forEach(([x, y], i) => { if (i < 1) return; const k = i / 14, L = 9 + 16 * Math.sin(Math.PI * Math.min(1, k * 1.15)) + R() * 3;
      for (const sd of [-1, 1]) { const dx = 4 + L * .45, dy = sd * L * .55 + L * .35;   // вперед, убік і вниз (звисає)
        back += `<path d="${limb([[x, y], [x + dx * .4, y + sd * L * .5], [x + dx * .8, y + dy * .9], [x + dx, y + dy]], 2.3, .15, 6).d}" fill="${pick(R, ['#3f8f52', '#4c9c5c', '#5aad66', '#357f47'])}"/>`; } });
    const [hx, hy] = P(.5); front += img('🌺', hx, hy - 3, 13, -15) + img('🌺', P(.78)[0], P(.78)[1] - 2, 10, 20);
  }
  if (type === 'willow') tips.forEach(([x, y]) => { for (const d of [-4, 3]) front += `<ellipse cx="${x + d}" cy="${y - 4}" rx="2.6" ry="4.2" fill="url(#cat)" transform="rotate(${(d * 6).toFixed(0)} ${x + d} ${y})"/>`; });
  if (type === 'willow') back += `<radialGradient id="cat" cx=".4" cy=".35" r=".7"><stop offset="0" stop-color="#fffdf7"/><stop offset=".7" stop-color="#e9e3d6"/><stop offset="1" stop-color="#c7bda9"/></radialGradient>`;
  if (type === 'bare') { const [x, y] = P(.8); front += `<path d="M${x} ${y}v12" stroke="var(--sub)" stroke-width=".5"/>` + img('🕷️', x, y + 15, 10) + img('🕸️', P(.35)[0], P(.35)[1] - 6, 16, -10); }
  return `<svg viewBox="-4 -34 134 50">${defs}${back}${wood}${front}</svg>`;
}
const SHED = { sakura: 'petal', fir: 'snow', maple: 'leaf', palm: 'leafG', willow: 'petal', bare: 'leaf' };
function branch(card, key, side, type) {
  const b = put(card, 'br' + key + li(), () => {
    const e = mkEl('button', 'branch dz ' + side); e.dataset.act = 'branch'; e.dataset.t = type; e.dataset.gk = key; e.setAttribute('aria-label', t('d_branch'));
    e.snow = -1; return e;
  });
  // сніг на гілці: за тим самим правилом, що й на кнопках; гілка лишається тією самою
  const ver = capVer[key] || 0, grown = snowAge(key);
  if (b.snow === ver && !b.bare) return;
  if (b.snow !== ver && (grown >= 0 || !b.firstChild)) { b.innerHTML = branchSvg(type, rng(key), rng(key + '#' + ver)); b.snow = ver; }
  b.bare = grown < 0;
  b.querySelectorAll('.bsn').forEach(g => {
    g.style.visibility = b.bare ? 'hidden' : '';
    if (!b.bare && grown < GROW) g.animate([{ transform: 'scale(.3,0)' }, { transform: 'none' }], { duration: GROW, easing: 'ease-out' }).currentTime = grown;
  });
}
let brLog = [];
function branchTap(b) {
  const now = Date.now(); brLog = brLog.filter(x => now - x < 1500); brLog.push(now);
  b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake'); play('branch'); buzz();
  const { x, y } = boxIn(b), bsn = b.bare ? [] : [...b.querySelectorAll('.bsn')];
  if (!bsn.length) return shed(x, y, SHED[b.dataset.t], Math.min(40, 4 + brLog.length * 5));
  shaken(b.dataset.gk); b.bare = true;
  bsn.forEach(g => g.getAnimations().forEach(a => a.cancel())); snowBurst(bsn.flatMap(g => g.matches('g') ? [...g.children] : [g])); bsn.forEach(g => g.style.visibility = 'hidden');
}
// куди сісти: спершу картки, які зараз видно на екрані (або задана), потім будь-які; не ближче 24% до сусідів
function seat(R, cards, avoid = [], only, any) {   // only — сісти саме на цю картку; any — байдуже, що зараз на екрані
  const sc = $('scroll').getBoundingClientRect(), all = cards.map((c, i) => [c, i]), vis = all.filter(([c]) => { const r = c.getBoundingClientRect(); return r.top > sc.top + 20 && r.top < sc.bottom - 60; });
  let ci, x; for (let k = 0; k < 24; k++) { ci = only ?? pick(R, !any && k < 12 && vis.length ? vis : all)[1]; x = 12 + R() * 76; if (!avoid.some(a => a.card === ci && Math.abs(a.x - x) < 24)) break; }
  return { card: ci, x };
}
const JAR = `<svg viewBox="0 0 24 30" width="26" height="30"><rect x="6" y="1" width="12" height="4" rx="1.5" fill="#b08a5a"/><path d="M5 6h14q2 0 2 3v16q0 4-4 4H7q-4 0-4-4V9q0-3 2-3z" fill="#ffffff2e" stroke="var(--sub)" stroke-width="1"/>
  <g class="jf"><circle cx="9" cy="14" r="1.6"/><circle cx="15" cy="20" r="1.6"/><circle cx="12" cy="24" r="1.4"/><circle cx="16" cy="12" r="1.3"/></g></svg>`;
// Глінтвейн у скляному келиху з ручкою на короткій ніжці: гарячий червоний напій, апельсин на краю, кориця й аніс
// Санта на весь зріст (у Fluent лише голова): шуба, пояс, чоботи, борода, шапка з помпоном
const SANTA = `<svg class="fe" viewBox="0 0 40 50" width="34" height="42" aria-hidden="true"><defs>
  <radialGradient id="sr" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#ff6b6b"/><stop offset=".6" stop-color="#e23b3b"/><stop offset="1" stop-color="#a51f2a"/></radialGradient>
  <radialGradient id="sk" cx=".4" cy=".35" r=".7"><stop offset="0" stop-color="#ffe2cc"/><stop offset="1" stop-color="#f2b896"/></radialGradient>
  <linearGradient id="sw" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#dfe6ee"/></linearGradient></defs>
  <ellipse cx="20" cy="48.3" rx="11" ry="1.6" fill="#0002"/>
  <rect x="12.5" y="41" width="6.5" height="6.5" rx="2.5" fill="#2b2b33"/><rect x="21" y="41" width="6.5" height="6.5" rx="2.5" fill="#2b2b33"/>
  <path d="M9 25Q20 19 31 25L33 41Q20 44 7 41Z" fill="url(#sr)"/>
  <path d="M7 39.5Q20 43 33 39.5L33.4 43Q20 46.5 6.6 43Z" fill="url(#sw)"/><rect x="18.4" y="24" width="3.2" height="17" rx="1.5" fill="url(#sw)"/>
  <rect x="8.2" y="32" width="23.6" height="3.4" rx="1.2" fill="#2b2b33"/><rect x="17.4" y="31.4" width="5.2" height="4.6" rx="1" fill="none" stroke="#f4c542" stroke-width="1.3"/>
  <path d="M9.5 26Q4 30 5.5 36" stroke="url(#sr)" stroke-width="5" stroke-linecap="round" fill="none"/><path d="M30.5 26Q36 30 34.5 36" stroke="url(#sr)" stroke-width="5" stroke-linecap="round" fill="none"/>
  <circle cx="5.6" cy="37" r="2.6" fill="#2b2b33"/><circle cx="34.4" cy="37" r="2.6" fill="#2b2b33"/>
  <circle cx="20" cy="15" r="6.6" fill="url(#sk)"/>
  <path d="M12.6 15Q12 25 20 28.5 28 25 27.4 15Q25 19.5 20 18.8 15 19.5 12.6 15Z" fill="url(#sw)"/>
  <path d="M15.6 18.4Q18 16.3 20 17.6 22 16.3 24.4 18.4 22 19.6 20 18.6 18 19.6 15.6 18.4Z" fill="#fff" stroke="#d9e0e8" stroke-width=".4"/>
  <circle cx="20" cy="16.4" r="1.5" fill="#f0908a"/><circle cx="17.3" cy="13.6" r=".9" fill="#3a2a2a"/><circle cx="22.7" cy="13.6" r=".9" fill="#3a2a2a"/>
  <path d="M13 11Q14 2.5 21 3.4 27 4 30.5 9.5L27 10.6Q20 8.6 13 11Z" fill="url(#sr)"/><circle cx="31" cy="10.4" r="2.6" fill="url(#sw)"/>
  <rect x="12" y="9.8" width="16.4" height="3.6" rx="1.8" fill="url(#sw)"/></svg>`;
// жабка на весь зріст (у Fluent лише голова): сидить, великі очі, лапки
const FROG = `<svg class="fe" viewBox="0 0 44 40" width="36" height="33" aria-hidden="true"><defs>
  <radialGradient id="fg" cx=".38" cy=".3" r=".85"><stop offset="0" stop-color="#9be27f"/><stop offset=".55" stop-color="#5cbf4c"/><stop offset="1" stop-color="#2f8a3a"/></radialGradient>
  <radialGradient id="fb" cx=".5" cy=".3" r=".8"><stop offset="0" stop-color="#f4f9c8"/><stop offset="1" stop-color="#cfe39a"/></radialGradient></defs>
  <ellipse cx="22" cy="38.4" rx="15" ry="1.6" fill="#0002"/>
  <ellipse cx="9" cy="31" rx="7" ry="5.5" fill="url(#fg)"/><ellipse cx="35" cy="31" rx="7" ry="5.5" fill="url(#fg)"/>
  <ellipse cx="22" cy="25" rx="12.5" ry="11" fill="url(#fg)"/><ellipse cx="22" cy="28" rx="7.5" ry="7" fill="url(#fb)"/>
  <path d="M4 37.5q2-3 5-1.5 2-2 4 .5 2.5-1 3.5 1.5Z" fill="#4fae45"/><path d="M27.5 37.5q1-2.5 3.5-1.5 2-2.5 4-.5 3-1.5 5 2Z" fill="#4fae45"/>
  <path d="M15.5 36.6q1-3 2.6-2.4 1.6-1.6 2.6.6Z" fill="#62c457"/><path d="M23.4 36.8q1-2.2 2.6-.6 1.6-.6 2.6 2.4Z" fill="#62c457"/>
  <ellipse cx="22" cy="16" rx="13" ry="8.5" fill="url(#fg)"/>
  <circle cx="13.5" cy="10" r="5.2" fill="url(#fg)"/><circle cx="30.5" cy="10" r="5.2" fill="url(#fg)"/>
  <circle cx="13.5" cy="9.6" r="3.6" fill="#fff"/><circle cx="30.5" cy="9.6" r="3.6" fill="#fff"/>
  <circle cx="14.2" cy="10" r="2" fill="#1d2a1d"/><circle cx="29.8" cy="10" r="2" fill="#1d2a1d"/><circle cx="14.9" cy="9.2" r=".7" fill="#fff"/><circle cx="30.5" cy="9.2" r=".7" fill="#fff"/>
  <path d="M15.5 18.5Q22 23 28.5 18.5" stroke="#2c6b2f" stroke-width="1.2" fill="none" stroke-linecap="round"/>
  <ellipse cx="12.4" cy="17.6" rx="1.8" ry="1.1" fill="#f59c9c" opacity=".7"/><ellipse cx="31.6" cy="17.6" rx="1.8" ry="1.1" fill="#f59c9c" opacity=".7"/></svg>`;
const MULLED = `<svg viewBox="-4 0 44 44" width="37" height="37" aria-hidden="true"><defs>
<linearGradient id="mw" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b3263a"/><stop offset="1" stop-color="#5e0f1e"/></linearGradient>
<linearGradient id="gl" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset=".35" stop-color="#fff" stop-opacity=".08"/><stop offset="1" stop-color="#fff" stop-opacity=".3"/></linearGradient></defs>
<path d="M27 16c7 0 8 3 8 6s-2 6-8 6" fill="none" stroke="#c3d2dc" stroke-width="2.6"/>
<path d="M8 12h20l-1.6 17.5c-.3 3-2.7 5-5.7 5h-5.4c-3 0-5.4-2-5.7-5z" fill="url(#mw)"/>
<path d="M8.3 15.5c3 1.2 16.4 1.2 19.4 0" fill="none" stroke="#e0566a" stroke-width="1" opacity=".7"/>
<path d="M7 9h22l-1.9 20.6c-.3 3.4-3.1 5.9-6.5 5.9h-5.2c-3.4 0-6.2-2.5-6.5-5.9z" fill="url(#gl)" stroke="#b7c8d4" stroke-width="1.2"/>
<path d="M10.5 13l1.2 15" stroke="#fff" stroke-width="1.4" stroke-linecap="round" opacity=".6"/>
<rect x="16.2" y="35.4" width="3.6" height="4" fill="#c9d7e1"/><ellipse cx="18" cy="40.6" rx="8" ry="1.9" fill="#d5e1e9" stroke="#b0c2cf" stroke-width=".6"/>
<path d="M25 4.5l-5.5 13" stroke="#8a4b26" stroke-width="2.4" stroke-linecap="round"/><path d="M25.6 5l-5.4 12.6" stroke="#b36b3a" stroke-width=".8" stroke-linecap="round"/>
<g transform="translate(4 9.5) rotate(-25)"><circle r="6.2" fill="#f39a1e"/><circle r="5" fill="#ffd27a"/><path d="M0 0L0-5M0 0L4.3-2.5M0 0L4.3 2.5M0 0L0 5M0 0L-4.3 2.5M0 0L-4.3-2.5" stroke="#f6b443" stroke-width=".9"/><path d="M-6.2 0a6.2 6.2 0 0 1 12.4 0z" fill="none"/></g>
<g transform="translate(15 13.3) scale(.6)" fill="#6b3a1e"><path d="M0-5l1.2 3.6L5-1.5 1.9.8 3 4.5 0 2.3-3 4.5-1.9.8-5-1.5-1.2-1.4z"/></g>
</svg>`;
// кажан: дві половинки однієї картинки, кожна махає «крилом» навколо тіла — щоб не літав статичною фігурою
const batHTML = () => { const u = picUrl('🦇'); return u ? `<span class="batw"><img class="fl l" src="${u}" alt="" draggable="false"><img class="fl r" src="${u}" alt="" draggable="false"></span>` : '🦇'; };
// пара над гарячими напоями: мʼякий серпанок колишеться, а поверх нього по черзі «малюються» дві хвилясті стрічки
const STEAM = '<span class="steam"><i class="haze"></i><svg viewBox="0 0 44 70"><path d="M17 70C11 60 23 50 17 38S22 18 17 6"/><path d="M27 70C33 60 21 50 27 38S22 18 27 6"/></svg></span>';
// бенгальський вогник: дротинка з ручкою, на кінці жаринка, з якої постійно сиплються іскри (кожна блимає зі своєю затримкою)
const SPARKS = [-160, -125, -95, -70, -40, -15, 15, 45, 80, 115, 150, 185].map((a, i) => `<g transform="rotate(${a})"><line class="sk" x1="2.5" y1="0" x2="${7 + (i * 7) % 6}" y2="0" style="animation-delay:-${(i * .137 % .55).toFixed(2)}s"/></g>`).join('');
// салют: слід ракети і три кольорові спалахи, що по черзі розкриваються в небі
const RAYS = (n, r0, r1) => Array.from({ length: n }, (_, i) => { const a = i * 2 * Math.PI / n, c = Math.cos(a), s = Math.sin(a); return `<line x1="${(c * r0).toFixed(1)}" y1="${(s * r0).toFixed(1)}" x2="${(c * r1).toFixed(1)}" y2="${(s * r1).toFixed(1)}"/><circle cx="${(c * (r1 + 1.6)).toFixed(1)}" cy="${(s * (r1 + 1.6)).toFixed(1)}" r=".9"/>`; }).join('');
const FIREWORK = `<svg class="fe" viewBox="0 0 40 40" width="36" height="36" aria-hidden="true" stroke-linecap="round">
<path class="trail" d="M20 39Q19 30 21 22" stroke="#ffd98a" stroke-width="1.2" fill="none" stroke-dasharray="2 2.4"/>
<g transform="translate(20 15)"><g class="burst b1" stroke="#ff5fa8" fill="#ff5fa8" stroke-width="1.4">${RAYS(12, 3, 11)}</g></g>
<g transform="translate(11 10)"><g class="burst b2" stroke="#ffd447" fill="#ffd447" stroke-width="1.1">${RAYS(10, 2, 7)}</g></g>
<g transform="translate(30 9)"><g class="burst b3" stroke="#5fd8ff" fill="#5fd8ff" stroke-width="1.1">${RAYS(10, 2, 7)}</g></g></svg>`;
// яблуко в карамелі: на паличці, з блискучою бурштиновою глазурʼю, що стікає краплями
const TOFFEE = `<svg class="fe" viewBox="0 0 40 44" width="32" height="35" aria-hidden="true"><defs>
<radialGradient id="tfa" cx=".35" cy=".35" r=".75"><stop offset="0" stop-color="#ff6a5a"/><stop offset=".6" stop-color="#d81f2a"/><stop offset="1" stop-color="#8e0f19"/></radialGradient>
<linearGradient id="tfc" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e9a03a" stop-opacity=".2"/><stop offset=".55" stop-color="#c96a12" stop-opacity=".75"/><stop offset="1" stop-color="#8a4208" stop-opacity=".95"/></linearGradient></defs>
<path d="M20 1.5V15" stroke="#d8b483" stroke-width="2.6" stroke-linecap="round"/><path d="M20 1.5V15" stroke="#f3dcb5" stroke-width=".8" stroke-linecap="round"/>
<path d="M20 13c-3-3.5-9-3.5-12.5 0C3 17.5 3.4 27 8 33c3 3.8 6.5 4.5 9 3.4 1.8-.8 4.2-.8 6 0 2.5 1.1 6 .4 9-3.4 4.6-6 5-15.5.5-20-3.5-3.5-9.5-3.5-12.5 0z" fill="url(#tfa)"/>
<path d="M4.6 22c.3 4.5 1.4 8 3.4 11 3 3.8 6.5 4.5 9 3.4 1.8-.8 4.2-.8 6 0 2.5 1.1 6 .4 9-3.4 2-3 3.1-6.5 3.4-11-2.4 1.8-3 5-5 5.6-.8 3-2.4 3.2-3-.2-2.3 1-4.5 1.2-6.4 1.2s-4.1-.2-6.4-1.2c-.6 3.4-2.2 3.2-3 .2-2-.6-2.6-3.8-5-5.6z" fill="url(#tfc)"/>
<path class="drip" d="M12.6 27.2c-.2 2 .4 4 1.1 4.1.7.1.9-2 .5-4z" fill="#b65f10"/>
<ellipse class="glint" cx="12" cy="17.5" rx="3.4" ry="2" fill="#fff" opacity=".7" transform="rotate(-35 12 17.5)"/><circle cx="16.3" cy="15.2" r=".9" fill="#fff" opacity=".8"/></svg>`;
const SPARKLER = `<svg class="fe" viewBox="0 0 40 40" width="34" height="34" aria-hidden="true"><defs><radialGradient id="spg"><stop offset="0" stop-color="#fff"/><stop offset=".35" stop-color="#fff3b0"/><stop offset="1" stop-color="#ffb02e" stop-opacity="0"/></radialGradient></defs>
<path d="M6 38L13 29" stroke="#7a4a2a" stroke-width="3.4" stroke-linecap="round"/><path d="M13 29L25.5 14.5" stroke="#8d8d94" stroke-width="1.6" stroke-linecap="round"/><path d="M19 22L25.5 14.5" stroke="#3a3436" stroke-width="2.2" stroke-linecap="round"/>
<g transform="translate(26.5 13.3)" stroke-linecap="round"><g class="spk" stroke="#ffd54a" stroke-width="1.1">${SPARKS}</g><g class="spk s2" stroke="#fff" stroke-width=".8" transform="rotate(22)">${SPARKS}</g><circle class="core" r="5.5" fill="url(#spg)"/></g></svg>`;
const MILK = () => `<span class="fe duo">${pic('🥛')}<span class="duo2">${pic('🍪')}</span></span>`;   // молоко, а біля нього печиво
function figHTML(o) { const f = o.f; return (f.hot ? STEAM : '') + (f.k === 'jar' ? JAR : f.svg === 'mulled' ? MULLED : f.svg === 'santa' ? SANTA : f.svg === 'wolf' ? WOLF : f.svg === 'dog' ? DOG : f.svg === 'frog' ? FROG : f.svg === 'milk' ? MILK() : f.svg === 'sparkler' ? SPARKLER : f.svg === 'firework' ? FIREWORK : f.svg === 'toffee' ? TOFFEE : `<span class="fe">${f.e === '🦇' ? batHTML() : pic(f.k === 'hatch' ? ['🥚', '🐣', '🐥'][DS.hatch % 3] : f.e)}</span>`); }
// фігурки на всіх вкладках; на картці-підсумку їх немає
// картки й кнопки, що зʼявляються не завжди (вхід, порада тижня), рахуємо останніми — щоб через них сніг і фігурки не переїжджали на сусідні
const steady = q => { const a = [...$('scroll').querySelectorAll(q)], odd = e => !!e.closest('[data-sec=account],.ai-week'); return [...a.filter(e => !odd(e)), ...a.filter(odd)]; };
const cardsNow = () => steady('.card:not(.wrap)');
// сніг: мікрофон (однаковий на всіх вкладках), частина карток і кілька кнопок — завжди ті самі
function placeSnow() {
  const mic = document.querySelector('.tabs .mic'), on = (key, p) => rng('where' + key)() < p;
  if (mic) btnCap(mic, 9, 'mic');
  for (const [p, q] of [['a', '.add button'], ['h', 'header .icon-btn']]) steady(q).forEach((b, j) => { const key = cfg.tab + p + j; if (on(key, .6)) btnCap(b, 5, key); });
  cardsNow().forEach((c, i) => { const key = cfg.tab + 'c' + i; if (i === 0 || on(key, .5)) snowCap(c, 9 + rng(key)() * 5, key); });
}
export function placeDeco() {
  placeAll();
  // чого в сцені більше немає — прибираємо; репліка живе свої 1,7 с, якщо сцена та сама
  document.querySelectorAll('.dz').forEach(e => { if (!e.keep && !(e.bub && e.bub === DS.id)) e.remove(); e.keep = false; });
}
function placeAll() {
  const k = decoKey(); if (!k || !$('scroll')) { DS = {}; return; }
  if (DECO[k].caps) placeSnow();
  // місця свої для кожної вкладки; знахідка — одна на день і лише в сьогоднішньому, щоб не збирали гортанням
  const T = DECO[k], id = k + cfg.date + cfg.tab, gid = k + cfg.tab, R = rng(id);
  preload([T.find, '🏅', '🎉', '⭐', ...(t('ach_' + T.family).match(EMO) || []), '🐣', '🐥', '🪶', '🌸', '🍁', '🍂', '🌺', '🕷️', '🕸️', '💘', '💗', '💕', '💖', '❤️', '🦇', ...T.figs.flatMap(f => [f.e, ...(f.bits || []), ...(f.say.join(' ').match(EMO) || [])])]);   // і емодзі з реплік — щоб не зʼявлялись порожніми
  DS = SCENES[id] ??= { id, figs: null, gone: {}, hatch: 0 };
  GR = GROUND[gid] ??= { id: gid };
  const cards = cardsNow(); if (!cards.length) return;
  const calm = cfg.tab === 'week' || cfg.tab === 'year', L = li();   // на «Тижні» й «Році» спокійніше: там дивляться на цифри
  if (T.garland) cards.forEach((c, i) => { const G = rng(gid + 'g' + i); if (i === 0 || G() < .35) put(c, 'gar' + gid + i + L + c.offsetWidth, () => garland(c, G)); });
  if (!GR.piles) {   // гілки й кучки
    const G = rng(gid); GR.busy = []; GR.branches = [];
    if (T.branch) for (let j = 0; j < 2; j++) {
      const ci = Math.floor(G() * cards.length), side = G() < .5 ? 'l' : 'r';
      if (GR.branches.some(b => b.card === ci)) continue; GR.branches.push({ card: ci, side }); GR.busy.push({ card: ci, x: side === 'l' ? 12 : 88 }, { card: ci, x: side === 'l' ? 30 : 70 });
    }
    GR.piles = []; if (T.pile && !calm) for (const i of [0, 1]) GR.piles.push({ i, key: gid + 'p' + i, hits: 0, need: 1 + Math.floor(R0() * 5), ...seat(G, cards, [...GR.busy, ...GR.piles], undefined, true) });   // розкидаються з випадкового 1–5-го тапу
  }
  if (!DS.figs) {   // які фігурки сьогодні й де знахідка
    const pool = [...T.figs].sort(() => R() - .5), order = cards.map((_, i) => i).sort(() => R() - .5); DS.figs = [];
    // фігурки розкладаємо по різних картках, щоб були по всій сторінці, а не лише вгорі
    pool.slice(0, Math.min(calm ? 2 : 4, pool.length)).forEach((f, i) => DS.figs.push({ f, i, taps: 0, ...seat(R, cards, [...GR.busy, ...GR.piles, ...DS.figs], order[i % order.length]) }));
    DS.find = { card: Math.floor(R() * cards.length), side: R() < .5 ? 'l' : 'r', y: 25 + R() * 45 };
  }
  GR.branches.forEach(o => { const c = cards[o.card]; if (c) branch(c, gid + 'b' + o.card, o.side, T.branch); });
  const now = Date.now();
  DS.figs.forEach(o => {
    const c = cards[o.card]; if (!c) return; const f = o.f;
    const b = put(c, 'fig' + id + o.i + L, () => {
      const b = mkEl('button', 'fig dz' + (DS.gone['f' + o.i] > now ? ' gone' : '') + (f.hot ? ' hot' : '') + (f.candle ? ' candle' : '') + (f.lit ? ' lit' : '') + (f.k === 'jar' ? ' jar' : '') + (f.cls ? ' ' + f.cls : ''));
      b.dataset.act = 'fig'; b.dataset.i = o.i; b.style.left = o.x + '%'; if (o.face) b.style.scale = o.face; b.setAttribute('aria-label', t('d_fig', say(f.n)));
      b.innerHTML = figHTML(o); b.style.animationDelay = -(o.i * 1.3) + 's'; return b;
    });
    if (o.mv && !b.classList.contains('busy')) runMove(b, o);   // вкладку змінили посеред ходи — йде далі з того ж місця
    if (o.web) put(c, 'web' + id + o.web, () => mkEl('span', 'web dz', `left:${o.web}%`));
  });
  GR.piles.forEach(o => {
    const c = cards[o.card], age = snowAge(o.key, PILE_REGROW); if (!c || age < 0) return;
    const ver = capVer[o.key] || 0, S = rng(o.key + '#' + ver), w = .7 + S() * .6, h = .7 + S() * .5;
    put(c, 'pile' + o.key + ver + L, () => {
      const b = mkEl('button', 'pile dz'); b.dataset.act = 'pile'; b.dataset.i = o.i; b.style.left = o.x + '%'; b.setAttribute('aria-label', t('d_pile'));
      b.innerHTML = pileSvg(T.pile, S); b.style.width = 64 * w + 'px'; b.style.height = 24 * h + 'px'; b.firstChild.setAttribute('preserveAspectRatio', 'none');
      // виростає від поверхні картки: спершу тонкий шар, далі горбик
      if (age < GROW) b.animate([{ transform: 'scale(.35,0)' }, { transform: 'scale(.75,.35)', offset: .35 }, { transform: 'none' }], { duration: GROW, easing: 'ease-out' }).currentTime = age;
      return b;
    });
  });
  if (cfg.date === cfg.today && !cfg.st.findDays?.[cfg.date] && found !== cfg.date) {
    const c = cards[DS.find.card];
    if (c) put(c, 'find' + id + L, () => { const b = mkEl('button', 'find dz ' + DS.find.side); b.dataset.act = 'find'; b.style.top = DS.find.y + '%'; b.innerHTML = pic(T.find); b.setAttribute('aria-label', t('d_find')); return b; });
  }
}
// кучка: горбик із тінню, а на ньому — справжні листочки / пелюстки / сніг з блиском
function pileSvg(type, R) {
  const mound = 'M0 24C4 14 12 9 20 10 26 3 38 2 45 9 52 8 60 14 64 24Z';
  if (type === 'drift') {
    const a = R() * 6, b = R() * 6, sk = .75 + R() * .6, H = u => 17 * Math.sin(Math.PI * u ** sk) ** .75 * (.82 + .14 * Math.sin(u * 7 + a) + .06 * Math.sin(u * 15 + b));
    const hill = (k, m) => `M${m} 24` + [...Array(29)].map((_, i) => `L${(m + (64 - 2 * m) * i / 28).toFixed(1)} ${(24 - k * H(i / 28)).toFixed(1)}`).join('') + 'Z';
    return `<svg viewBox="0 0 64 24"><path d="${hill(1, 0)}" fill="url(#snowG)" stroke="var(--snowEdge)" stroke-width=".7" stroke-linejoin="round"/>
      <path d="${hill(.55, 9)}" fill="#dfe9f4" opacity=".7"/>${[18, 36, 48].map((x, i) => `<path class="sp" style="animation-delay:-${i}s" d="M${x} ${(26 - H(x / 64)).toFixed(1)}l.7 1.6 1.6.7-1.6.7-.7 1.6-.7-1.6-1.6-.7 1.6-.7z"/>`).join('')}</svg>`;
  }
  const top = x => 24 - 14 * Math.sin(Math.PI * x / 64) ** .8;   // висота горбика в точці x
  if (type === 'leaves') {
    let s = `<path d="${mound}" fill="#a8582a"/>`; for (let j = 0; j < 16; j++) { const x = 4 + R() * 56, y = top(x) + R() * (24 - top(x)) * .7; s += `<g transform="translate(${x - 6} ${y - 6}) rotate(${R() * 360} 6 6) scale(.6)">${leafSvg(R).replace(/<\/?svg[^>]*>/g, '')}</g>`; }
    return `<svg viewBox="0 0 64 24">${s}</svg>`;
  }
  if (type === 'petals') {
    let s = `<path d="${mound}" fill="#f6d3de"/>`; for (let j = 0; j < 22; j++) { const x = 4 + R() * 56, y = top(x) + R() * (24 - top(x)) * .75; s += `<ellipse cx="${x}" cy="${y}" rx="3.2" ry="2" transform="rotate(${R() * 180} ${x} ${y})" fill="${pick(R, PETALC)}" stroke="#e7a6bb" stroke-width=".3"/>`; }
    return `<svg viewBox="0 0 64 24">${s}</svg>`;
  }
  return `<svg viewBox="0 0 64 24"><path d="${mound}" fill="#e9cf98"/><path d="M8 24C14 18 24 16 32 18 40 15 52 17 58 24Z" fill="#dcbd80"/>
    <text x="10" y="20" font-size="10">🐚</text><text x="30" y="16" font-size="9">⭐</text><text x="44" y="22" font-size="9">🐚</text></svg>`;
}
const UP = { 'p-jump': 26, 'p-frog': 36, 'p-sip': 16, 'p-hop': 14, 'p-twirl': 21, 'p-squash': 19, 'p-flare': 17, 'p-float': 14, 'p-boom': 14 };   // хто стрибає — тому репліка вище
function bubble(b, txt) {
  if (!txt || !b.parentNode) return; b.parentNode.querySelectorAll('.bubble').forEach(e => e.remove());
  const s = mkEl('span', 'bubble dz'); s.bub = DS.id; s.innerHTML = picText(txt); s.style.left = b.classList.contains('find') ? '50%' : b.style.left;
  s.style.bottom = b.parentNode.clientHeight - b.offsetTop + (UP[DS.figs?.[b.dataset.i]?.f.a] || 10) + 'px';   // над верхівкою фігурки, щоб було видно і її, і слова
  b.parentNode.append(s); setTimeout(() => s.remove(), 1700);
  // довга репліка біля краю — зсуваємо всередину екрана; на ПК лівий край — після бічного меню, воно лежить поверх
  const A = $('app').getBoundingClientRect(), N = document.querySelector('nav.tabs')?.getBoundingClientRect(), left = (N && N.height > N.width ? N.right : A.left) + 6;
  s.style.maxWidth = A.right - 6 - left + 'px';
  const r = s.getBoundingClientRect(), dx = Math.max(0, left - r.left) - Math.max(0, r.right - A.right + 6);
  if (dx) s.style.marginLeft = dx + 'px';
  if (r.top < $('scroll').getBoundingClientRect().top + 4) { s.style.bottom = 'auto'; s.style.top = b.offsetTop + b.offsetHeight + 6 + 'px'; }   // угорі немає місця — під фігуркою
}
function anim(b, a) {
  if (a.startsWith('p-') && b.classList.contains(a)) return;   // ще грає — хай дограє, інакше фігурка смикається
  b.classList.remove(a); void b.offsetWidth; b.classList.add(a);
  // знімаємо клас лише коли скінчилась саме ця анімація (не анімація дочірнього елемента — інакше обривалась одразу)
  const end = e => { if (e.target === b && e.animationName !== 'idle') { b.classList.remove(a); b.style.animationDelay = '0s'; b.removeEventListener('animationend', end); } };
  b.addEventListener('animationend', end);
}
const quiet = f => !f.say.some(x => x[0]);   // квіти, яблуко, ліхтарик… — без реплік
// куди дивиться фігурка: емодзі зазвичай дивляться вліво, rt — вправо; рух вправо → віддзеркалити, щоб ішла передом
const faceTo = (f, right) => right !== !!f.rt ? '-1 1' : '';
function figTap(b) {
  const T = DECO[decoKey()], o = DS.figs?.[+b.dataset.i]; if (!T || !o || b.classList.contains('gone')) return;
  const f = o.f, now = Date.now(); buzz();
  const log = (o.log = (o.log || []).filter(x => now - x < 2500)); log.push(now);
  if (log.length >= 6) { o.log = []; return f.sway ? anim(b, 'p-swing') : explode(b, o); }   // часті тапи — вибух (неживе гойдається)
  if (b.classList.contains('busy')) return;   // ще йде — дотик лише рахуємо (часті розсипають і на ходу)
  o.taps++; play(f.snd);
  if (!quiet(f)) {
    if (log.length === 4) bubble(b, t('d_ouch'));
    else { let s; do s = pick(R0, f.say); while (f.say.length > 1 && s === o.last); o.last = s; bubble(b, say(s)); }
  }
  const mv = o.taps % 3 === 0;                                          // переходить чи перелітає лише кожен 3-й тап
  if (f.k === 'fly' && mv) return fly(b, o);
  if (f.k === 'walk' && mv) return walk(b, o);
  if (f.k === 'roll' && mv) return roll(b, o);
  if (f.k === 'spider' && mv) { o.web = o.x; return walk(b, o); }       // павучок лишає павутинку і переповзає
  if (f.k === 'hatch') { DS.hatch++; setTimeout(() => { const e = b.querySelector('.fe'); if (e) e.innerHTML = pic(['🥚', '🐣', '🐥'][DS.hatch % 3]); }, 300); }
  if (f.k === 'jar') splash(b, ['firefly', 'firefly'], 5, 60);
  if (f.k === 'basket') splash(b, ['🥚', '🥚', '🌷'], 5, 40);
  if (f.k === 'grave') splash(b, ['👻'], 1, 40);
  if (f.k === 'cupid') arrow(b);
  if (f.svg === 'wolf') splash(b, ['🎶', '🎵'], 4, 45);   // співає
  if (f.hot) splash(b, ['mist'], 2, 20);
  anim(b, f.a);
}
// Рух памʼятається в o.mv (час початку, тривалість): якщо фігурку перемалювали посеред дороги, вона йде далі, а не стрибає в кінець.
function runMove(b, o) {
  const m = o.mv, at = Date.now() - m.t0; if (at >= m.dur) { o.mv = null; return; }
  const cur = getComputedStyle(b).transform, k = m.k.map(x => ({ ...x }));
  if (at < 50 && cur !== 'none') k[0].transform += ' ' + cur;   // рушає з тієї пози, в якій була, без ривка
  b.classList.remove(...[...b.classList].filter(c => c.startsWith('p-')));
  b.classList.add('busy', ...m.cls);
  const a = b.animate(k, { duration: m.dur, easing: m.ease }); a.currentTime = at;
  a.onfinish = () => { if (o.mv === m) o.mv = null; b.style.animationDelay = '0s'; b.classList.remove('busy', ...m.cls); };
}
function move(b, o, k, dur, ease, cls = []) { o.mv = { k, dur, ease, cls, t0: Date.now() }; runMove(b, o); }
// політ: махає крильцями, летить хвилею, повертається обличчям у бік польоту
function fly(b, o) {
  const cards = cardsNow(), from = b.getBoundingClientRect();
  Object.assign(o, seat(Math.random, cards, DS.figs.filter(x => x !== o)));
  b.style.left = o.x + '%'; cards[o.card].append(b);
  const to = b.getBoundingClientRect(), dx = from.left - to.left, dy = from.top - to.top, dur = Math.min(3600, 1800 + Math.hypot(dx, dy) * 2.5);
  o.face = faceTo(o.f, dx < 0); b.style.scale = o.face;
  const sx = o.face ? -1 : 1;   // scale:-1 віддзеркалює й transform — зсув по X рахуємо з тим самим знаком
  const k = [0, .25, .5, .75, 1].map(x => ({ transform: `translate(${sx * dx * (1 - x)}px,${dy * (1 - x) - Math.sin(Math.PI * x) * 60 + Math.sin(x * Math.PI * 4) * 8}px)`, offset: x }));
  move(b, o, k, dur, 'ease-in-out', o.f.bf ? ['flying', 'bf'] : ['flying']);
}
// хода: по тому ж краю картки, з кроками-підстрибами; собачка переступає лапками (крок 0,42 с — як у CSS)
const STEP = 420;
function walk(b, o) {
  const w = b.parentNode.offsetWidth, others = DS.figs.filter(x => x !== o && x.card === o.card), dog = !!o.f.cls?.includes('pal');   // ходять лапками
  // нове місце: не ближче 20% до сусідів і без проходу крізь них; не знайшли — лишається на місці
  let nx = null; for (let k = 0; k < 16 && nx === null; k++) { const c = 12 + R0() * 76; if (Math.abs(c - o.x) > 18 && (!dog || Math.abs(c - o.x) * w < (o.f.svg === 'dog' ? 15000 : 30000)) && !others.some(a => Math.abs(a.x - c) < 20 || (a.x - o.x) * (a.x - c) < 0)) nx = c; }
  if (nx === null) return anim(b, o.f.a);
  const dx = (nx - o.x) / 100 * w, steps = 2 * Math.max(2, Math.round(Math.abs(dx) / 36));   // парне — останній крок закінчується на землі, а не в повітрі
  const dur = dog ? Math.max(2, Math.round(Math.abs(dx) / (o.f.svg === 'dog' ? 14 : 24))) * STEP : Math.min(3000, 500 + Math.abs(dx) * 14);   // лапки не ковзають: ~24 px за крок, старий Сірко дріботить по 14
  const face = faceTo(o.f, dx > 0); if (dog && face !== (o.face || '')) b.querySelector('.fe').animate([{ transform: 'scaleX(-1)' }, { transform: 'none' }], { duration: 260, easing: 'ease-in-out' });   // розвертається, а не перекидається миттєво
  o.face = face; b.style.scale = face;
  if (o.web) placeDeco();
  const sx = face ? -1 : 1;   // scale:-1 віддзеркалює й transform
  const k = []; for (let i = 0; i <= steps; i++) k.push({ transform: `translate(${sx * (dx * i / steps - dx)}px,${i % 2 && !dog ? -4 : 0}px)` });
  o.x = nx; b.style.left = nx + '%'; move(b, o, k, dur, 'linear', dog ? ['trot'] : []);
}
// їжачок скручується, котиться по прямій і лишається там
function roll(b, o) {
  const w = b.parentNode.offsetWidth, nx = o.x > 50 ? o.x - (22 + R0() * 25) : o.x + (22 + R0() * 25), dx = (nx - o.x) / 100 * w;
  o.x = nx; b.style.left = nx + '%';
  move(b, o, [{ transform: `translateX(${-dx}px)` }, { transform: `translateX(${-dx}px) scale(.78,.7)`, offset: .15 }, { transform: `translateX(0px) rotate(${dx > 0 ? 720 : -720}deg) scale(.78,.7)`, offset: .85 }, { transform: 'translateX(0px)' }], 1500, 'ease-in-out', ['rolling']);
}
// купідон стріляє: стріла летить до випадкової точки, там спалахують сердечка
function arrow(b) {
  const A = $('app').getBoundingClientRect(), { x, y } = boxIn(b), tx = A.width * (.15 + R0() * .7), ty = A.height * (.2 + R0() * .5);
  const a = mkEl('span', 'bit', 'font-size:18px'); a.innerHTML = pic('💘'); a.style.left = x - 9 + 'px'; a.style.top = y - 9 + 'px'; $('app').append(a);
  const ang = Math.atan2(ty - y, tx - x) * 180 / Math.PI + 45;
  a.animate([{ transform: `translate(0,0) rotate(${ang}deg)` }, { transform: `translate(${tx - x}px,${ty - y}px) rotate(${ang}deg)` }], { duration: 700, easing: 'cubic-bezier(.3,.6,.4,1)' }).onfinish = () => {
    a.remove(); splash({ x: tx, y: ty }, ['💗', '💕', '💖'], 8, 40, false); play('heartbeat');
  };
}
// вибух: шматочки розлітаються; торт, тістечко, гарбуз і мед «прилипають» і стікають, решта лежить і тане
function explode(b, o) {
  const app = $('app'), A = app.getBoundingClientRect(), { x, y } = boxIn(b), f = o.f, bits = f.bits || ['✨'];
  const ds = DS; if (o.mv) { b.getAnimations().forEach(a => a.cancel()); b.classList.remove('busy', ...o.mv.cls); o.mv = null; }
  b.classList.add('gone'); DS.gone['f' + o.i] = Date.now() + 5000; buzz();   // тихо, без трусіння екрана
  if (f.k === 'jar') jarRelease(x, y);
  const n = f.goo ? 14 : 16;
  for (let i = 0; i < n; i++) {
    const s = bitOf(bits[i % bits.length]); s.classList.add('bit'); s.style.left = x - 8 + 'px'; s.style.top = y - 8 + 'px'; app.append(s);
    if (!f.goo) {   // розлітаються дугою по всьому екрану і тануть
      const a = R0() * Math.PI * 2, d = 80 + R0() * Math.min(A.width, A.height) * .45, ex = Math.cos(a) * d, ey = Math.sin(a) * d;
      s.animate([{ transform: 'translate(0,0) scale(.3)', opacity: 1 }, { transform: `translate(${ex}px,${ey}px) rotate(${(R0() - .5) * 400}deg) scale(1.2)`, opacity: 1, offset: .2 },
        { transform: `translate(${ex}px,${ey + 6}px) rotate(${(R0() - .5) * 420}deg) scale(1)`, opacity: 1, offset: .7 },   // шматочки лежать — видно, на що розлетілось
        { transform: `translate(${ex}px,${ey + 10}px) rotate(${(R0() - .5) * 500}deg) scale(.2)`, opacity: 0 }], { duration: 3200 + R0() * 800, easing: 'cubic-bezier(.15,.7,.3,1)' }).onfinish = () => s.remove();
      continue;
    }
    const tx = A.width * (.08 + R0() * .84), ty = A.height * (.1 + R0() * .7), goo = mkEl('span', 'bit'), gs = 10 + R0() * 10;
    goo.style.cssText = `left:${tx - gs / 2}px;top:${ty - gs / 2 + 4}px;width:${gs}px;height:${gs}px;border-radius:50%;background:${f.goo};opacity:0;transform-origin:50% 0;box-shadow:0 0 0 1px #0000000f`;
    app.append(goo);
    const dx = tx - x, dy = ty - y, rot = (R0() - .5) * 360, fl = 500 + R0() * 250, stick = 900 + R0() * 900, drip = 30 + R0() * 50;
    s.animate([{ transform: 'translate(0,0) scale(.3)' }, { transform: `translate(${dx}px,${dy}px) rotate(${rot}deg) scale(1.25)`, offset: .28 },
      { transform: `translate(${dx}px,${dy}px) rotate(${rot}deg) scale(1)`, offset: .34 }, { transform: `translate(${dx}px,${dy}px) rotate(${rot}deg) scale(1)`, offset: .62 },
      { transform: `translate(${dx}px,${dy + drip}px) rotate(${rot}deg) scale(.8)`, opacity: 0 }], { duration: fl + stick + 1400, easing: 'ease-in-out' }).onfinish = () => s.remove();
    goo.animate([{ opacity: 0 }, { opacity: 0, offset: .28 }, { opacity: .85, transform: 'scale(1.3,.8)', offset: .34 }, { opacity: .85, transform: 'scale(1)', offset: .62 },
      { opacity: 0, transform: `scale(.6,${2 + drip / 12})` }], { duration: fl + stick + 1400, easing: 'ease-in' }).onfinish = () => goo.remove();
  }
  setTimeout(() => {
    delete ds.gone['f' + o.i]; if (DS !== ds) return; const nb = document.querySelector(`.fig[data-i="${o.i}"]`);
    if (nb) { nb.classList.remove('gone'); anim(nb, 'back'); if (!quiet(o.f)) bubble(nb, t('d_back')); }
  }, 5000);
}
// розбита баночка: світлячки вилітають і ~12 с їх на екрані більше
function jarRelease(x, y) {
  const L = $('decor');
  for (let i = 0; i < 18; i++) {
    const p = spawn('firefly'); p.classList.add('extra'); p.style.left = x + 'px'; p.style.top = y + 'px'; p.style.transition = 'left 1.6s ease-out,top 1.6s ease-out'; L.append(p);
    requestAnimationFrame(() => requestAnimationFrame(() => { p.style.left = R0() * 96 + '%'; p.style.top = 10 + R0() * 80 + '%'; }));
    setTimeout(() => { p.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 1500 }).onfinish = () => p.remove(); }, 11000 + R0() * 3000);
  }
}
// кучку розкидати тим самим, з чого вона складається (не з першого тапу); за 15 с виростає знову
function scatter(b) {
  const T = DECO[decoKey()], i = +b.dataset.i, o = GR.piles.find(p => p.i === i); buzz();
  if (++o.hits < o.need) return b.animate([{ transform: 'none' }, { transform: 'scale(1.08,.9)' }, { transform: 'none' }], { duration: 260 });   // ще тримається
  o.hits = 0; o.need = 1 + Math.floor(R0() * 5); play('pile');
  const mat = { drift: ['flake', 'snowball', 'flake'], leaves: ['leaf'], petals: ['petal'], shells: ['sand', 'sand', '🐚'] }[T.pile];
  splash(b, mat, 16, 60); shaken(o.key, PILE_REGROW); b.style.pointerEvents = 'none';
  b.animate([{ transform: 'none' }, { transform: 'scale(1.2,.2)', opacity: 0 }], { duration: 300, easing: 'ease-in' }).onfinish = () => b.remove();
}
// знахідки (дати зберігає App у settings.findDays): ачівка теми (findAward) й за кожен закритий прихований пункт цілей
function findTap(b) {
  const d = cfg.date, fam = findFam(cfg.st, d, DECO[decoKey()].family), n = findCount(cfg.st, fam) + 1; if (found === d) return; buzz(); play('find');
  found = d; b.style.animation = 'none';
  b.animate([{ transform: 'none' }, { transform: 'translateY(-14px) scale(1.6)', offset: .4 }, { transform: 'translateY(-20px) scale(1.4)', opacity: 0 }], { duration: 900, easing: 'ease-out' }).onfinish = () => b.remove();
  splash(b, ['✨', '⭐', '✨'], 8, 45, false); bubble(b, t('d_found', n));
  const got = findsClosed(cfg.st, d, fam).map(k => t('d_goal_' + k));
  if (findAward(cfg.st, d, fam)) got.unshift(t('d_ach', t('ach_' + fam), n));
  got.forEach((x, i) => setTimeout(() => achieve(x), 900 + i * 3300));   // кілька ачівок — по черзі
  setTimeout(() => cfg.onFind(fam, d), 1700);   // зберігаємо після підказки: перемальовування прибрало б її раніше
}
function achieve(txt) {
  const a = mkEl('div', 'ach'); a.innerHTML = picText(txt); $('app').append(a); play('ach'); setTimeout(() => a.remove(), 3200);
  splash({ x: $('app').offsetWidth / 2, y: 70 }, ['confetti', 'confetti', '⭐'], 14, 90, false);
}
// Сніг на кнопці осипається, коли натискають саму кнопку (не сніг); за 10 с наростає знову, вже іншої форми.
// Сніг на картках лежить завжди. capGone — поза DS, щоб пережити перемальовування й зміну дня.
const capGone = {}, REGROW = 10000, PILE_REGROW = 15000, GROW = 7000;
const snowAge = (key, wait = REGROW) => capGone[key] ? Math.min(GROW, Date.now() - capGone[key] - wait) : GROW;   // скільки мс наростає; < 0 — ще голо
function shaken(key, wait = REGROW) {   // струсили: нова форма — лише після дотику; за мить — наростає знову
  capGone[key] = Date.now(); capVer[key] = (capVer[key] || 0) + 1;
  try { localStorage.setItem(SNOWKEY, JSON.stringify(capVer)); } catch {}
  setTimeout(placeDeco, wait + 50);
}
function btnCap(el, thick, key) {
  const grown = snowAge(key); if (grown < 0) return;
  const n = snowCap(el, thick, key); if (!n) return;
  n.dataset.ck = key; if (grown >= GROW) return;
  // вкладку змінили посеред наростання — продовжуємо з того ж місця: час рахуємо від дотику
  let last = 0;
  (function step() {
    const g = snowAge(key) / GROW; if (g < 0) return; n.paint(g); if (g >= 1 || !n.isConnected) return;
    if (g < .8 && Date.now() - last > 280) { last = Date.now(); n.flake(); }
    requestAnimationFrame(step);
  })();
}
function capFall(svg, e) {
  shaken(svg.dataset.ck);   // без звуку
  snowBurst([svg.firstChild], e.detail ? e.clientX : null); svg.remove();   // з клавіатури точки дотику немає — поштовх із середини
}
// Струшений сніг: фігура розпадається на грудочки й пил там, де лежала. Поштовх іде від дотику, далі — вага й опір повітря.
// Canvas поза кнопкою, тож перемальовування після натискання його не зітре.
function snowBurst(shapes, px) {
  const app = $('app'), a = app.getBoundingClientRect(), G = [];
  for (const s of shapes) {
    const b = s.getBBox(), m = s.getScreenCTM(), q = s.ownerSVGElement.createSVGPoint(), k = Math.hypot(m.a, m.b) || 1;
    const st = Math.max(2.4 / k, Math.sqrt(b.width * b.height / 150));   // не більше ~150 грудочок на фігуру
    for (let y = b.y + st / 2; y < b.y + b.height; y += st) for (let x = b.x + st / 2; x < b.x + b.width; x += st) {
      q.x = x + (R0() - .5) * st * .7; q.y = y + (R0() - .5) * st * .5;
      if (!s.isPointInFill(q)) continue;
      const o = q.matrixTransform(m), dust = R0() < .55;
      G.push({ x: o.x - a.left, y: o.y - a.top, r: st * k * .64, r1: dust ? .5 + R0() * .7 : 1.2 + R0() * 1.6, dust, ph: R0() * 6 });
    }
  }
  if (!G.length) return;
  const xs = G.map(g => g.x), ys = G.map(g => g.y), x0 = Math.min(...xs), x1 = Math.max(...xs), mid = px == null ? (x0 + x1) / 2 : px - a.left, half = Math.max(20, (x1 - x0) / 2);
  for (const g of G) {
    const d = (g.x - mid) / half, f = g.dust ? 1.25 : 1;
    g.wait = Math.abs(d) * .07 + R0() * .04; g.vx = (d * 38 + (R0() - .5) * 60) * f; g.vy = -(5 + R0() * 50) * f; g.life = g.dust ? 1.3 + R0() * .9 : .9 + R0() * .6;
  }
  const L = Math.max(0, x0 - 80), T = Math.max(0, Math.min(...ys) - 45), W = Math.min(a.width, x1 + 80) - L, H = Math.min(a.height, Math.max(...ys) + 210) - T, dpr = Math.min(3, devicePixelRatio || 1);
  const c = mkEl('canvas', '', `position:absolute;left:${L}px;top:${T}px;width:${W}px;height:${H}px;pointer-events:none;z-index:5`); c.width = W * dpr; c.height = H * dpr; app.append(c);
  const x = c.getContext('2d'), edge = getComputedStyle(app).getPropertyValue('--snow').trim() || '#d4dfeb'; x.scale(dpr, dpr); x.translate(-L, -T);
  let last = performance.now(), t = 0;
  (function step(now) {
    const dt = Math.min(.034, Math.max(0, (now - last) / 1000)); last = now; t += dt; x.clearRect(L, T, W, H);
    const live = G.filter(g => {
      const s = g.s = t - g.wait; if (s <= 0) return true;
      const k = Math.exp(-(g.dust ? 3.4 : 1.1) * dt);   // пил гальмує об повітря, грудочки летять важче
      g.vx = g.vx * k + (g.dust ? Math.sin(g.ph + s * 5) * 60 * dt : 0); g.vy = g.vy * k + (g.dust ? 170 : 560) * dt; g.x += g.vx * dt; g.y += g.vy * dt;
      return s < g.life;
    });
    // спершу всі краї, потім усе біле — поки грудочки разом, це та сама суцільна шапка
    for (const white of [0, 1]) { x.fillStyle = white ? '#fff' : edge; for (const g of live) {
      const s = Math.max(0, g.s), whole = Math.max(0, 1 - s / .14), rad = g.r1 + (g.r - g.r1) * whole; if (white && g.dust && !whole) continue;   // пил — сама тінь, інакше на світлому це «бульбашки»
      x.globalAlpha = Math.min(1, (g.life - s) / (g.life * .45)); x.beginPath(); x.arc(g.x, g.y - (white ? .35 : 0), white ? rad : rad + .45, 0, 7); x.fill(); } }
    if (live.length) requestAnimationFrame(step); else c.remove();
  })(last);
}
function garTap(g) {
  [...g.querySelectorAll('i')].forEach((l, i) => l.animate([{ transform: 'none', filter: 'none' }, { transform: 'scale(1.8)', filter: 'brightness(1.6)' }, { transform: 'none' }], { duration: 400, delay: i * 45 }));
  buzz();   // гірлянда — без звуку (вибір користувача)
}
// порожні екрани: ілюстрація під сезон чи свято (без теми — звичайна, див. EmptyArt)
// сонце, що в темній темі плавно стає місяцем (серпик того ж розміру; CSS .sun / .moon)
export const sunMoon = (cx, cy, r, sun) => `<g class="sun">${sun}</g><path class="moon" d="M${cx + r / 2} ${(cy - r * .87).toFixed(1)}A${r} ${r} 0 1 0 ${cx + r / 2} ${(cy + r * .87).toFixed(1)}A${r} ${r} 0 0 1 ${cx + r / 2} ${(cy - r * .87).toFixed(1)}Z" fill="color-mix(in srgb,var(--sun) 35%,transparent)" stroke="var(--sun)" stroke-width="2"/>`;
const FIR = `<path d="M60 8 46 28h7L41 44h9L38 60h44L70 44h9L67 28h7Z" fill="color-mix(in srgb,var(--acc) 28%,transparent)" stroke="var(--acc)" stroke-width="2"/><path d="M56 60h8v7h-8z" fill="#9b6a3c"/>`;
// сакура для порожніх екранів: стовбур, гілки, крона з дрібних квіточок (один раз, однаково щоразу)
const SAKURA = (() => {
  const R = rng('sakura'); let s = `<path d="M56 70c2-8 1-14-3-20-3-5-8-8-14-10M55 56c4-7 10-11 18-13 5-1 9-4 12-8M54 48c-1-8 1-14 6-19M60 33c4-3 9-4 14-3M48 42c-6-2-12 0-16 4"
  stroke="#6b4a33" stroke-width="3.2" stroke-linecap="round" fill="none"/><path d="M53 70c3-9 3-14 0-20" stroke="#6b4a33" stroke-width="5" stroke-linecap="round"/>`;
  const C = [[38, 38, 10], [30, 46, 7], [64, 24, 11], [78, 30, 10], [88, 36, 8], [52, 28, 9], [70, 42, 7]];   // центри «хмаринок» цвіту
  s += C.map(([cx, cy, r]) => `<ellipse cx="${cx}" cy="${cy}" rx="${r * 1.15}" ry="${r * .85}" fill="#f7c3d3" opacity=".55"/>`).join('');   /* мʼякий обʼєм крони */
  C.forEach(([cx, cy, r]) => {
    for (let i = 0; i < 24; i++) {
      const a = R() * Math.PI * 2, d = Math.sqrt(R()) * r, x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d * .8;
      s += R() < .2 ? `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="1.4" fill="#fff"/>` : blossom(+x.toFixed(1), +y.toFixed(1), 3.2 + R() * 2, pick(R, ['#f8c8d6', '#f7b4c8', '#fbe0e8', '#f3a5bd', '#eea0b9']));
    }
  });
  return s + `<g class="ea-fall">${[[96, 50], [20, 58], [104, 30], [84, 60]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="2.3" ry="1.4" fill="#f3a5bd"/>`).join('')}</g><path d="M4 70h112" stroke="var(--acc)" stroke-width="2.5"/>`;
})();
// осіннє дерево: стовбур із корою й корінням, гілки, крона з окремих листків (світліша з боку сонця), ловець снів на гілці, листя на землі
const AUTUMN = (() => {
  const R = rng('autumn'), n = v => +v.toFixed(1);
  const leaf = (x, y, l, a, c) => {   // листок довжиною l під кутом a, загострений з обох кінців
    const X = Math.cos(a) * l / 2, Y = Math.sin(a) * l / 2, w = .62;
    return `<path d="M${n(x - X)} ${n(y - Y)}Q${n(x - Y * 2 * w)} ${n(y + X * 2 * w)} ${n(x + X)} ${n(y + Y)}Q${n(x + Y * 2 * w)} ${n(y - X * 2 * w)} ${n(x - X)} ${n(y - Y)}Z" fill="${c}"/>`;
  };
  const TONE = [['#f6cf5a', '#f2bb3c', '#f0a63a'], ['#eda02f', '#e58a2b', '#e07a2c'], ['#d9642a', '#cc4f2a', '#b8402a'], ['#9c3524', '#8a3a22', '#a5482a']];   // від світла до тіні
  const C = [[60, 15, 13], [43, 21, 12], [77, 22, 12], [32, 33, 10], [88, 34, 10], [60, 29, 14], [46, 37, 9], [75, 38, 9]];   // гілки, навколо яких росте листя
  const crown = (per, dark, size) => C.map(([cx, cy, r]) => Array.from({ length: per }, () => {
    const a = R() * Math.PI * 2, d = Math.sqrt(R()) * r, x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d * .82;
    const shade = (x - 60) / 45 + (y - 24) / 26 + Math.sin(a) * .5 + dark + (R() - .5) * .9;   // праворуч і нижче — темніше
    return leaf(x, y, size + R() * 1.6, R() * Math.PI, pick(R, TONE[clamp(Math.round(shade + 1), 0, 3)]));
  }).join('')).join('');
  const twig = 'stroke="#7a4f33" stroke-linecap="round"';
  return `<ellipse cx="62" cy="69" rx="34" ry="2.6" fill="#0002"/>${crown(16, 1.3, 4)}
    <path d="M50 70c4-1.5 5.5-5 5.8-11 .3-7-.8-12-3.3-17l2.3-1c2 3 3.2 6 3.9 9.5.5-5 .8-11 .3-17h2.4c.3 6 .2 11.5.3 16 1.5-4 4-7.5 7.3-10.5l1.7 1.600c-4.5 5-6.200 11-6 18 .2 6 2 10 6.3 11.4-3 .6-5.5 0-7.3-1.200-1 1-2.700 1.5-4.2 1.200-1.600.3-3 0-4-.9-1.400 1-3.3 1.400-5.5.9Z" fill="#7a4f33"/>
    <path d="M58 66c.8-5 .8-10 .2-15M61.5 67c-.6-5-.5-9 .2-14M59.8 60c.4-2 .4-4 .2-6" stroke="#55331f" stroke-width=".8"/><path d="M56.6 64c.6-4 .6-7 .2-11" stroke="#a67550" stroke-width=".8"/>
    <path d="M53.5 42c-4-5-9-7-16-8M54 41c-2-6-5-11-9-15M60 35c-.5-7 0-12 1-18M68 41c4-4 9-6 16-6M67 41c2-6 5-11 9-16" ${twig} stroke-width="1.7"/><path d="M43 36c-2-3-4-4-7-5M61 25c3-3 5-5 8-6M77 36c2-3 4-4 6-5M50 33c0-4-1-7-2-9" ${twig} stroke-width="1"/>
    <g class="ea-swing"><path d="M86 38v10" stroke="var(--sub)" stroke-width=".8"/><circle cx="86" cy="53" r="5" stroke="#b07a4a" stroke-width="1.5"/><path d="M86.0 48.0L87.2 50.1L89.5 49.5L88.9 51.8L91.0 53.0L88.9 54.2L89.5 56.5L87.2 55.9L86.0 58.0L84.8 55.9L82.5 56.5L83.1 54.2L81.0 53.0L83.1 51.8L82.5 49.5L84.8 50.1ZM87.2 50.1L87.1 51.9L88.9 51.8L87.5 53.0L88.9 54.2L87.1 54.1L87.2 55.9L86.0 54.5L84.8 55.9L84.9 54.1L83.1 54.2L84.5 53.0L83.1 51.8L84.9 51.9L84.8 50.1L86.0 51.5Z" stroke="var(--sub)" stroke-width=".4"/><circle cx="86" cy="53" r=".9" fill="#4bb3c4"/>
      <path d="M82.3 56.5v3.5M86 58v4M89.7 56.5v3.5" stroke="var(--sub)" stroke-width=".7"/><g fill="#4bb3c4"><circle cx="82.3" cy="59" r=".8"/><circle cx="86" cy="60.5" r=".8"/><circle cx="89.7" cy="59" r=".8"/></g>
      <path d="M82.3 59.8q-1.6 2.8 0 5.6 1.6-2.8 0-5.6ZM89.7 59.8q-1.6 2.8 0 5.6 1.6-2.8 0-5.6Z" fill="#e07a2c"/><path d="M86 61.3q-1.8 3 0 6 1.8-3 0-6Z" fill="#f2bb3c"/></g>
    ${crown(19, 0, 3.6)}
    ${Array.from({ length: 26 }, () => leaf(60 + (R() - .5) * 76 * Math.sqrt(R()), 68.8 - R() * 2, 3.4 + R() * 1.4, (R() - .5) * .9, pick(R, TONE[Math.floor(R() * 3)]))).join('')}
    <g class="ea-fall">${[[24, 46], [98, 44], [36, 54], [104, 54]].map(([x, y], i) => leaf(x, y, 4.4, i * 1.3 + .5, pick(R, TONE[i % 3]))).join('')}</g>
    <path d="M4 70h112" stroke="var(--acc)" stroke-width="2.5"/>`;
})();
// лінія ґрунту — не тонша за 2.5 і цілком у межах картинки (y до 72): тонка чи обрізана краєм блимає під час руху вгору-вниз
const SCENE = {
  winter: `${FIR}<path d="M45 28c3-2 6-1 8 0M40 44c4-2 7-1 10 0M70 44c3-2 7-2 10 0M67 28c3-2 5-2 7 0" stroke="#fff" stroke-width="3"/>
    ${sunMoon(98, 16, 8, '<circle cx="98" cy="16" r="8" fill="color-mix(in srgb,var(--sun) 35%,transparent)" stroke="var(--sun)" stroke-width="2"/>')}
    <path d="M0 66c16-8 30-8 46-2 20 7 44 6 74-4V70.7H0Z" fill="#fff" stroke="var(--snowEdge)" stroke-width="2.5"/>
    <g class="ea-fall" fill="var(--snow)"><circle cx="20" cy="10" r="1.8"/><circle cx="30" cy="30" r="1.4"/><circle cx="88" cy="36" r="1.6"/><circle cx="104" cy="44" r="1.3"/><circle cx="14" cy="40" r="1.5"/></g>`,
  fir: `${FIR}<path class="ea-tw" d="m60 1 2 4.5 5 .5-4 3 1.3 5L60 11.5 55.7 14 57 9l-4-3 5-.5Z" fill="#f4c542"/>
    <g class="ea-tw2"><circle cx="54" cy="36" r="2.4" fill="#e5737f"/><circle cx="66" cy="40" r="2.4" fill="#7cc4e8"/><circle cx="50" cy="52" r="2.4" fill="#f4c542"/><circle cx="70" cy="54" r="2.4" fill="#9ad18b"/><circle cx="60" cy="24" r="2" fill="#c79be8"/></g>
    <rect x="82" y="52" width="14" height="12" rx="2" fill="#e5737f"/><path d="M89 52v12M82 57h14M86 52c-3-4 3-4 3 0 0-4 6-4 3 0" stroke="#fff" stroke-width="1.5"/>
    <rect x="22" y="56" width="12" height="9" rx="2" fill="#7cc4e8"/><path d="M28 56v9M22 60h12" stroke="#fff" stroke-width="1.5"/>
    <path d="M0 66c20-5 40-5 60-2s40 3 60-2V70.7H0Z" fill="#fff" stroke="var(--snowEdge)" stroke-width="2.5"/>`,
  spring: SAKURA,
  summer: `${sunMoon(94, 18, 10, '<circle cx="94" cy="18" r="10" fill="color-mix(in srgb,var(--sun) 40%,transparent)" stroke="var(--sun)" stroke-width="2"/>')}
    <path d="M40 66c2-14 0-28-6-40" stroke="#9b6a3c" stroke-width="3"/>
    <path d="M34 26c-8-6-18-4-22 2M34 26c-2-8-10-14-18-12M34 26c6-7 16-8 22-3M34 26c8-2 16 2 18 9M34 26c-6 2-12 8-12 15" stroke="#5aa86a" stroke-width="3"/>
    <path class="ea-wave" d="M50 60c8-4 14-4 22 0s14 4 22 0 14-4 22 0" stroke="#7cc4e8" stroke-width="2.5"/>
    <path d="M0 68h120" stroke="#e9c98a" stroke-width="4"/><path d="M78 30l3 2 3-2M90 36l2 1.5 2-1.5" stroke="var(--sub)" stroke-width="1.5"/>`,
  autumn: AUTUMN,
  easter: `<path d="M4 66c10-6 14 0 22-4s14 2 22-2 16 2 24-2 18 2 26-2 12 2 18 0v12H4Z" fill="#9ad18b" stroke="#6aa85c" stroke-width="2.5"/>
    <ellipse cx="34" cy="56" rx="8" ry="11" fill="#f4c542"/><path d="M26 54l4-3 4 3 4-3 4 3" stroke="#e5737f" stroke-width="2"/>
    <ellipse cx="52" cy="58" rx="7" ry="9.5" fill="#7cc4e8"/><path d="M46 60h12M47 55h10" stroke="#fff" stroke-width="2"/>
    <g class="ea-hop"><ellipse cx="88" cy="56" rx="13" ry="10" fill="#fff" stroke="var(--sub)" stroke-width="1.5"/><circle cx="101" cy="62" r="3.5" fill="#fff" stroke="var(--sub)"/>
    <circle cx="76" cy="44" r="8" fill="#fff" stroke="var(--sub)" stroke-width="1.5"/>
    <g class="ea-ear"><path d="M73 37c-3-10-1-18 2-18s4 8 2 18M80 37c1-10 5-17 8-16s1 9-4 17" fill="#fff" stroke="var(--sub)" stroke-width="1.5"/><path d="M75 34c-1-6 0-10 1-11M82 33c1-5 3-8 5-9" stroke="#f3a5bd" stroke-width="1.5"/></g>
    <circle cx="73.5" cy="43" r="1.2" fill="var(--text)"/><path d="M69 46.5l1.6-.8 1.2 1" stroke="#e5737f" stroke-width="1.4"/><path d="M80 63h8" stroke="var(--sub)" stroke-width="1.5"/></g>`,
  cake: `<path d="M30 46h60v18H30z" fill="#fde7ef" stroke="#e5737f" stroke-width="2"/><path d="M38 32h44v14H38z" fill="#fff4f7" stroke="#e5737f" stroke-width="2"/>
    <path d="M30 52c5 4 10 4 15 0s10 4 15 0 10 4 15 0 10 4 15 0" stroke="#e5737f" stroke-width="2"/>
    <path d="M48 32v-8M60 32v-8M72 32v-8" stroke="#7cc4e8" stroke-width="2.5"/>
    <g class="ea-tw"><path d="M48 23c-2-2 0-5 0-6 0 1 2 4 0 6Z M60 23c-2-2 0-5 0-6 0 1 2 4 0 6Z M72 23c-2-2 0-5 0-6 0 1 2 4 0 6Z" fill="#f4c542" stroke="#e9a83a"/></g>
    <g class="ea-swing"><ellipse cx="102" cy="16" rx="7" ry="9" fill="#c79be8"/><path d="M102 25c-2 8 2 14 0 22" stroke="var(--sub)"/></g>
    <g class="ea-swing"><ellipse cx="16" cy="22" rx="7" ry="9" fill="#9ad18b"/><path d="M16 31c2 8-2 14 0 22" stroke="var(--sub)"/></g>`,
  halloween: `<circle cx="94" cy="18" r="10" fill="color-mix(in srgb,#f4c542 40%,transparent)" stroke="#e9b53a" stroke-width="2"/>
    <path d="M10 70V56a7 7 0 0 1 14 0v14" fill="color-mix(in srgb,var(--sub) 25%,transparent)" stroke="var(--sub)" stroke-width="1.5"/><path d="M17 58v6M14 61h6" stroke="var(--sub)" stroke-width="1.5"/>
    <path d="M100 70V52M94 57h12" stroke="var(--sub)" stroke-width="2.5"/>
    <path d="M44 34c-14 0-18 26 0 28 4 1 8-2 16-2s12 3 16 2c18-2 14-28 0-28-4 0-8 2-16 2s-12-2-16-2Z" fill="#ff8c1a" stroke="#c8641a" stroke-width="2"/>
    <path d="M60 36v-8c2-3 5-3 6-2" stroke="#5aa86a" stroke-width="2.5"/>
    <g class="ea-glow"><path d="M48 44l4 4h-6ZM72 44l-4 4h6ZM50 54c4 3 16 3 20 0l-3 2-3-2-4 3-4-3-3 2Z" fill="#ffd23f"/></g>
    <path class="ea-fly" d="M20 20c3-4 6-4 8 0 2-3 4-3 5 0 1-3 3-3 5 0 2-4 5-4 8 0-4-1-6 2-8 3-2-2-6-2-8 0-2-1-4-4-10-3Z" fill="var(--text)"/>
    <path d="M4 70h112" stroke="var(--acc)" stroke-width="2.5"/>`,
  hearts: `<g class="ea-tw"><path d="M60 62C34 46 32 28 46 24c7-2 12 3 14 8 2-5 7-10 14-8 14 4 12 22-14 38Z" fill="#f49ab0" stroke="#e5737f" stroke-width="2"/></g>
    <g class="ea-fall"><path d="M22 22c-8-5-8-11-4-12 2-1 4 1 4 3 0-2 2-4 4-3 4 1 4 7-4 12Z" fill="#f3a5bd"/><path d="M98 34c-8-5-8-11-4-12 2-1 4 1 4 3 0-2 2-4 4-3 4 1 4 7-4 12Z" fill="#e5737f"/></g>`,
  field: `<circle cx="94" cy="18" r="10" fill="color-mix(in srgb,#ffd500 45%,transparent)" stroke="#e9b500" stroke-width="2"/>
    <path d="M0 50h120v22H0Z" fill="color-mix(in srgb,#ffd500 30%,transparent)"/><path d="M0 50h120" stroke="#0057b7" stroke-width="2.5"/>
    <g class="ea-swing" stroke="#c8a03a" stroke-width="2"><path d="M30 70V40M30 44l-4-4M30 48l-4-4M30 52l-4-4M30 44l4-4M30 48l4-4M30 52l4-4"/>
    <path d="M44 70V36M44 40l-4-4M44 44l-4-4M44 48l-4-4M44 40l4-4M44 44l4-4M44 48l4-4"/><path d="M58 70V42M58 46l-4-4M58 50l-4-4M58 46l4-4M58 50l4-4"/></g>
    <path d="M82 30l3 2 3-2M70 24l2 1.5 2-1.5" stroke="var(--sub)" stroke-width="1.5"/>`,
};
// SVG-вміст ілюстрації порожнього екрана для поточної теми (null — звичайна)
export const sceneOf = () => { const k = decoKey(); return k ? SCENE[DECO[k].scene] : null; };
// один раз: градієнт снігу, обробники тапів, паралакс при прокрутці, перерахунок при зміні розміру; повертає «прибрати»
const bellTap = b => { anim(b, 'ring'); play('bell'); buzz(); };   // дзвоник: дзеленчить і сильно розгойдується
const sockTap = b => { anim(b, 'ring'); splash(b, ['🍬', '🎁', '✨'], 5, 40); buzz(); };   // шкарпетка: гойдається, з неї сиплються цукерки
const ACTS = { fig: figTap, pile: scatter, find: findTap, garland: garTap, ptap, branch: branchTap, bell: bellTap, sock: sockTap };
const TAPS = 'button,input,textarea,select,label,a,summary,.task,.dot,.short';   // усе, що натискається, важливіше за фігурки
export function initDecor() {
  const app = $('app'), sc = $('scroll');
  document.body.insertAdjacentHTML('beforeend', '<svg id="snowDefs" width="0" height="0" style="position:absolute" aria-hidden="true"><defs><linearGradient id="snowG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#e3ecf6"/></linearGradient></defs></svg>');
  const hitAt = e => { const free = sc.contains(e.target) && (!e.target.closest(TAPS) || e.target.closest('.dz'));
    return q => free && [...app.querySelectorAll(q)].find(p => { const r = p.getBoundingClientRect(); return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom; }); };
  const click = e => {
    const host = e.target.closest?.('button'), cap = host && [...host.children].find(c => c.dataset?.ck);
    if (cap) capFall(cap, e);   // кнопка працює як завжди, а сніг з неї осипається
    const at = hitAt(e);
    const b = at('.fig.pal:not(.gone)') || e.target.closest?.('[data-act]') || at('#decor>.tap');
    if (b && ACTS[b.dataset.act]) ACTS[b.dataset.act](b);   // тап по порожньому місцю нічого не робить
  };
  // вовк, Сірко й фон мишу пропускають крізь себе (щоб не заважати кнопкам), тож «руку» над ними показуємо самі
  const hover = e => { if (e.pointerType === 'mouse') sc.style.cursor = hitAt(e)('.fig.pal:not(.gone),#decor>.tap') ? 'pointer' : ''; };
  let stirT; const onScroll = () => {   // прокрутка: легкий паралакс фону, світлячки «збурюються»
    const L = $('decor'); if (!L) return; L.style.setProperty('--scr', sc.scrollTop); L.classList.add('stir'); clearTimeout(stirT); stirT = setTimeout(() => L.classList.remove('stir'), 350);
  };
  let rzT; const onResize = () => { clearTimeout(rzT); rzT = setTimeout(placeDeco, 200); };
  app.addEventListener('click', click); app.addEventListener('pointermove', hover); sc.addEventListener('scroll', onScroll, { passive: true }); addEventListener('resize', onResize);
  return () => { app.removeEventListener('click', click); app.removeEventListener('pointermove', hover); sc.removeEventListener('scroll', onScroll); removeEventListener('resize', onResize); $('snowDefs')?.remove(); };
}
