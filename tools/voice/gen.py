# Озвучує фрази асистента моделлю Supertonic 3 → public/voice/<голос>/<мова>/<фраза>.mp3
# Модель і Python-середовище лежать на диску D (у git не йдуть): D:/Claude/tts
# Запуск із папки app:  D:/Claude/tts/venv/Scripts/python -X utf8 tools/voice/gen.py [фраза …]   (без фраз — усі)
import sys, os, copy, ctypes
import numpy as np, soundfile as sf
from supertonic import TTS

P = dict(   # фраза: [uk, ru, en, it] — як вимовляти (без смайликів); тексти на екрані — в src/i18n.js
  # Наголоси: знак U+0301 після голосної модель розуміє (перевірено вимірами 15.12.2026); без нього в uk/ru часто помиляється.
  # В it позначено слова, де легко помилитись; в en — без знаків: é там може змінити сам звук.
  hello=["Розкажи́, як мину́в день: сон, вода́, стрес, ене́ргія, на́стрій, самопочуття́, що вдало́ся зроби́ти, і ду́мка дня.", "Расскажи́, как прошёл день: сон, вода́, стресс, эне́ргия, настрое́ние, самочу́вствие, что удало́сь сде́лать, и мысль дня.",
         "Tell me about your day: sleep, water, stress, energy, mood, wellbeing, what you got done, and a thought of the day.", "Raccóntami la tua giornata: sonno, acqua, stress, energìa, umóre, benèssere, cosa hai fatto e il pensièro del giorno."],
  try_=["Приві́т! Я допоможу́ записа́ти твій день.", "Приве́т! Я помогу́ записа́ть твой день.", "Hi! I will help you write down your day.", "Ciao! Ti aiuterò a registrare la tua giornata."],
  saved=["Запи́сано. Якщо́ щось не так, скажи́ або́ нати́сни на рядо́к.", "Запи́сано. Е́сли что́-то не так, скажи́ или нажми́ на строку́.", "Saved. If something is wrong, tell me or tap the line.", "Salvato. Se qualcosa non va, dìmmelo o tocca la riga."],
  ok=["Запи́сано.", "Запи́сано.", "Saved.", "Salvato."],
  none=["Не вдало́ся зрозумі́ти, що записа́ти. Спро́буй сказа́ти іна́кше.", "Не удало́сь поня́ть, что записа́ть. Попро́буй сказа́ть ина́че.", "I didn't catch what to save. Try saying it another way.", "Non ho capito cosa salvare. Prova a dirlo in un altro modo."],
  missing=["Ще браку́є ось чого́:", "Ещё не хвата́ет:", "Still missing:", "Màncano ancóra:"],
  sleep=["сон,", "сон,", "sleep,", "sonno,"], water=["вода́,", "вода́,", "water,", "acqua,"], stress=["стрес,", "стресс,", "stress,", "stress,"],
  energy=["ене́ргія,", "эне́ргия,", "energy,", "energìa,"], mood=["на́стрій,", "настрое́ние,", "mood,", "umóre,"], well=["самопочуття́,", "самочу́вствие,", "wellbeing,", "benèssere,"],
  thought=["ду́мка дня.", "мысль дня.", "thought of the day.", "pensièro del giorno."],
  tell=["Скажи́ одни́м повідо́мленням, або́ скажи́: пропусти́.", "Скажи́ одни́м сообще́нием, или скажи́: пропусти́.", "Say it in one message, or just say: skip.", "Dìmmelo in un messaggio, oppure dì: salta."],
  all=["День запо́внено!", "День запо́лнен!", "The day is complete!", "Giornata completa!"],
  skip=["До́бре, бі́льше не пита́ю.", "Хорошо́, бо́льше не спра́шиваю.", "Okay, I won't ask again.", "Va bene, non chiedo più."],
  undone=["Скасо́вано, усе́ як було́.", "Отменено́, всё как бы́ло.", "Undone, back as it was.", "Annullato, tutto come prima."],
  confirm=["Зроби́ти ці змі́ни в тре́кері?", "Сде́лать э́ти измене́ния в тре́кере?", "Make these changes to the tracker?", "Àpplico queste modìfiche al tracker?"],
  done=["Зро́блено.", "Сде́лано.", "Done.", "Fatto."],
  no=["До́бре, нічо́го не змі́нюю.", "Хорошо́, ничего́ не меня́ю.", "Okay, nothing changed.", "Va bene, non cambio nulla."],
)
if os.name == 'nt': ctypes.windll.kernel32.SetPriorityClass(ctypes.windll.kernel32.GetCurrentProcess(), 0x8000)   # інакше Windows гальмує фоновий процес удесятеро
T = TTS(model_dir='D:/Claude/tts/model', auto_download=False)
st = {v: T.get_voice_style(voice_name=v) for v in ('F1', 'F2', 'F5')}

def mix(a, b, k):   # голос a з часткою k голосу b
    s = copy.copy(st[a])
    s.ttl = (st[a].ttl * (1 - k) + st[b].ttl * k).astype(np.float32)
    s.dp = (st[a].dp * (1 - k) + st[b].dp * k).astype(np.float32)
    return s

V = {'1': (st['F1'], 1.15), '2': (mix('F2', 'F1', .7), 1.08), '3': (mix('F5', 'F2', .45), 1.12)}   # обрані 15.12.2026: 1a, 2b, 5b (трохи швидше)
def take(text, s, lang, speed):
    w = np.asarray(T.synthesize(text, voice_style=s, lang=lang, total_steps=20, speed=speed, silence_duration=.2)[0]).squeeze()
    loud = np.where(np.abs(w) > .02 * np.abs(w).max())[0]; g = int(T.sample_rate * .06)   # обрізаємо тишу з країв — щоб слова стикувались
    return w[max(0, loud[0] - g):loud[-1] + g]

only = sys.argv[1:] or P
for v, (s, speed) in V.items():
    for i, lang in enumerate(('uk', 'ru', 'en', 'it')):
        out = f'public/voice/{v}/{lang}'; os.makedirs(out, exist_ok=True); tot = 0
        for k in only:
            # короткі слова модель інколи ковтає — робимо 3 спроби й беремо середню за тривалістю
            w = sorted((take(P[k][i], s, lang, speed) for _ in range(3 if len(P[k][i]) < 24 else 1)), key=len)
            w = w[len(w) // 2]
            w = w / np.sqrt(np.mean(w ** 2)) * .11; w = np.clip(w, -.95, .95)                       # однакова гучність усіх фраз
            sf.write(f'{out}/{k.strip("_")}.mp3', w, T.sample_rate, format='MP3', subtype='MPEG_LAYER_III', compression_level=.8, bitrate_mode='VARIABLE')
            tot += len(w) / T.sample_rate
            if len(w) / T.sample_rate < .25: print('!! коротко', v, lang, k)
        print(v, lang, f'{tot:.0f}s', flush=True)
