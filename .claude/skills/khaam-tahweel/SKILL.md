---
name: khaam-tahweel
description: «تحويل خام» makes a «كيف X يتحول إلى Y؟» build film (a flat 2D drawing in code, 9:16, 60-90 s or about two minutes): an everyday thing (a dallah, a bicycle, a lantern) gains one part per stage, each part landing on the narrator's word with its sound, cut open to show what moves inside, until it is a bigger machine (an espresso machine, a motorbike, a traffic light); one real fact with a number at the end, a narrator in the user's dialect, 1-2 word captions, light music. Drawn and animated in code and rendered by HyperFrames on the user's computer, no video generator. Use it when the user types «ثبّت المهارة» with this skill's zip, «سوّ لي فيديو: كيف … يتحول إلى …؟», «أعطني عشر أفكار», or asks to change such a film in words («أبطأ شوي», «خلّ البخار أخف», «زد مرحلة قبل الأخيرة», «خلّ الخلفية ليل», «غيّر لون المكينة»).
---

# «تحويل خام»

The user is an Arab creator, often new to code. Talk short, one step at a time, in plain Gulf Arabic until the user
picks the film's dialect; from then on every line of the film (the title, the plan's stage lines, every `say`, the
captions, the cover words, the description) is in that dialect. Every message the user reads is Arabic. The messages
marked **send** are sent word for word: fill only the `{…}` parts, and fill them so the sentence reads right
(«بالسعودي», «قرابة ٥ دقايق», never «بلهجة سعودي» or «٥ دقيقة»). Do the work yourself (files, commands, checks); the
user only types the short replies shown here. Never show an English error, a file name in English or a command.

Paths: the skill lives in `.claude/skills/khaam-tahweel/` inside the user's folder (`$S` below). Run every script from
the user's folder. The user's folder holds `مشاريع/` (one folder per film: its plan `الخطة.json`, its board
`اللوحة.jpg`, the narrator voices to hear), `جاهز/` (finished films), and the hidden work folder `.tahweel/` (renders,
timings, sounds; never point the user at it).

## 0. Install («ثبّت المهارة»)
1. Find the zip: the file the user dropped (its path is in the message), else `khaam-tahweel.zip` in the folder or in
   Downloads.
2. Unzip it so that `.claude/skills/khaam-tahweel/SKILL.md` exists in the user's folder (Windows: PowerShell
   `$ProgressPreference = 'SilentlyContinue'; Expand-Archive -Force "<zip>" ".claude\skills"`, the first part stops a
   red progress error that means nothing; Mac: `unzip -o "<zip>" -d .claude/skills`). The zip holds one folder,
   `khaam-tahweel/`.
3. If `node -v` fails, **send** I-NODE, wait for «نعم», install Node (`winget install OpenJS.NodeJS.LTS` / `brew install node`).
4. Run `node $S/scripts/install.mjs`. It prints JSON: versions, `missing`, the folders it made, the free disk.
5. If `missing` is not empty, **send** I-ASK, wait for «نعم», run `node $S/scripts/install.mjs --fix ffmpeg` and/or
   `--fix browser`, then run the check again. When nothing is missing, **send** I-OK (add I-DISK under it when
   `disk.ok` is false).

I-NODE: «عشان أشتغل، أحتاج برنامج Node على جهازك، وهو مو موجود.
أنزّله لك الحين؟ اكتب: نعم»

I-ASK: «قبل نبدأ، ناقص عندك: {الناقص: ffmpeg (يركّب الصوت والفيديو) / متصفح الرسم (يرسم الفيديو)}.
أنزّله لك الحين؟ ياخذ دقايق، ومرة وحدة بس.
اكتب: نعم»

I-OK: «تم التثبيت ✅
جهازك جاهز:
• Node {نسخة Node}
• ffmpeg {نسخة ffmpeg}
• متصفح الرسم
سوّيت لك مجلدين:
• مشاريع: خطة كل فيديو ولوحته
• جاهز: الفيديوهات الجاهزة

ابدأ بوحدة من ثنتين:
• سوّ لي فيديو: كيف [شي] يتحول إلى [شي]؟
• أعطني عشر أفكار»

I-DISK: «ملاحظة: المساحة الفاضية في جهازك {كم} قيقا، والفيديو يحتاج وهو ينبني قرابة {كم} قيقا. فضّ شوي قبل نبني»

## 1. The idea, the dialect, the length
- «أعطني عشر أفكار» → write ten by `reference/ideas.md` (each one drawable with the kit, none from the topics it
  steers away from) and **send** D-TEN.
- The user picks a number, or types «سوّ لي فيديو: …» → **send** D-ASK (skip it when the message already names the
  dialect and the length). Then the plan.
- A thing that touches weapons or war machines, a religious place or sign, politics, a brand or a logo, or harm to
  people or animals: do not refuse and do not lecture. Keep the wish and move it quietly to a close safe machine
  (`ideas.md` § steer), and give the new title in the plan.

D-TEN: «عشر أفكار:

١. {كيف X يتحول إلى Y؟}
المراحل: {المراحل بسطر، مفصولة بفاصلة}
الحقيقة: {حقيقة فيها رقم، بسطر}

٢. …
(إلى ١٠)

اختر رقم، أو اكتب فكرتك أنت»

D-ASK: «قبل الخطة، سؤالين:
اللهجة:
١. سعودي أو خليجي
٢. مصري
٣. شامي
٤. مغربي
٥. فصحى
الطول:
١. قصير (دقيقة لين دقيقة ونص)
٢. أطول (حوالي دقيقتين)
اكتب رقمين، أو بكلامك، مثل: سعودي، قصير»

## 2. The plan: the board first, then ONE message
1. Read `reference/kit.md` (the parts, the moves, the plan's shape, the camera, the sound) and `reference/ideas.md`
   (the stages, the fact, the narrator in each dialect, respect). `reference/plan-example.json` is the sample film
   «كيف الدلة تتحول إلى مكينة قهوة؟» exactly as it was built; `reference/plan-example-bike.json` is a film with no
   liquid («كيف السيكل يتحول إلى دباب؟»).
2. Short (the default): 6-8 stages, 150-210 words, 60-90 seconds. Longer (only when asked): 8-9 stages, 240-280
   words, about two minutes. Each stage adds one or two parts and says the problem it solves.
3. The fact: one real fact with a number that fits the machine («تدري إن…»), checked in two sources you can name. Write
   the sources in the plan's `fact.sources` (the user never reads them). No source you can name → a different fact.
4. Write `مشاريع/{العنوان}/الخطة.json`. In every folder name {العنوان} is the title without «؟» (the scripts use the same
   name, so the plan, the voices and the film share one folder). Stage numbers in the plan (`cover.stage`, the
   figure's keys) count from 1, as on the board. Each stage's `say` is the narrator's text in the chosen dialect, no harakat
   (harakat go only in the voice's text, § 3). Each part that arrives lands on the word that names it.
5. Run `node $S/scripts/build.mjs time "مشاريع/{العنوان}/الخطة.json"` (no render): it prints the length in seconds.
6. Run `node $S/scripts/build.mjs board "مشاريع/{العنوان}/الخطة.json"` (about a minute). Open the sheet it writes
   (`مشاريع/{العنوان}/اللوحة.jpg`: one picture per stage, numbered, and the fact card) and look at it yourself: a part
   cut by the frame, a caption over the part being added, a part floating or overlapping another, an empty frame,
   Arabic broken or left to right → fix the plan and run it again.
7. **Send** P (one message), then open the sheet for the user (PowerShell `Invoke-Item "مشاريع\{العنوان}\اللوحة.jpg"`,
   Mac `open "مشاريع/{العنوان}/اللوحة.jpg"`).
8. «موافق» → § 3 with the sound P names. A change in words («خلّ الحقيقة عن الحرارة», «شيل مرحلة الحليب») → edit
   the plan, run `time` and the board again if a picture changed, and **send** P again with only what changed under
   «الخطة بعد التعديل». The voice or the music named in words («صوتي» / «بدون موسيقى») changes only that line.

P: «الخطة: {العنوان}
اللهجة: {اللهجة} · الطول: قرابة {كم} ثانية

المراحل ({العدد}):
١. {اسم المرحلة}: {القطعة اللي تنضاف}، عشان {المشكلة اللي تحلها}
الراوي: {جملة الراوي كاملة}
٢. …

الحقيقة بالنهاية: {الحقيقة كما يقولها الراوي}
السؤال الأخير: {السؤال}

اللوحة: في مجلد المشروع، فتحتها لك (صورة لكل مرحلة، بنفس رسمة الفيديو)
الراوي: راوي أصممه لك {بالسعودي / بالمصري / بالشامي / بالمغربي / بالفصحى} (أو اكتب: صوتي، وتسجّل النص بنفسك)
الموسيقى: خفيفة ورا الصوت (أو اكتب: بدون موسيقى)

اكتب «موافق»، أو غيّر أي شي بكلامك، مثل: خلّ الحقيقة عن {موضوع ثاني يناسب الفيديو}»

## 3. The sound: the narrator and the music
The narrator is part of the film. Effects are never asked about: every part that lands, locks, drops or pours has its
own sound, and the build places each one in the pause next to its word (§ 4).
- **The designed narrator (the default):**
  1. `node $S/scripts/voice.mjs key`. If the key is missing it makes `مفتاح الصوت.txt` in the user's folder →
     **send** V-KEY and wait for «تم». Never ask for the key in the chat, never print it.
  2. A narrator saved for an earlier film (`voice.mjs` remembers it) is used again; skip to step 4.
  3. Design: write a preview text (150-300 characters of this film's own lines, in its dialect) to `.tahweel/{العنوان}/preview.txt` (the title without «؟») and
     run `node $S/scripts/voice.mjs design --film "{العنوان}" --desc "{English: a young {dialect} Arabic male narrator,
     warm and quick, close microphone, explaining how a machine is built, natural pace, ...}" --text-file ".tahweel/{العنوان}/preview.txt"`.
     It saves three voices the user can hear in `مشاريع/{العنوان}/أصوات الراوي/` (صوت ١، ٢، ٣), measures each one's
     pitch and pace, and names one (`suggest`: a male pitch, a pace near 2.5 words a second). Save that one:
     `voice.mjs save --film "{العنوان}" --pick {suggest} --name "راوي تحويل خام"`. The user changes it later in words
     («غيّر الراوي» → § 5); this costs no extra stop now.
  4. The voice's text: every stage's `say`, then the fact's, then the question's, each on its own line, with harakat
     only on words the voice could misread (`ideas.md` § the voice: past verbs ending in ت, homographs, numbers), at
     most one feeling tag in the whole film, and never «…». Never a word the plan does not have. Write it to `.tahweel/{العنوان}/tts.txt`, then
     `voice.mjs say --film "{العنوان}" --text-file ".tahweel/{العنوان}/tts.txt"` (Eleven v4 with word timings). Read the `wps` it
     prints: 2.4-2.7 is right; slower → `voice.mjs tighten --film "{العنوان}"` (shorter pauses inside silence only;
     the voice keeps its speed, it is never stretched).
- **The user's own voice («صوتي»):** **send** V-OWN; when the file is in the film's folder, run
  `node $S/scripts/listen.mjs "مشاريع/{العنوان}/{الملف}" --film "{العنوان}"` (Whisper on the device). The first Whisper
  run downloads whisper.cpp and its model (about 1.5 GB) once: before it, **send** V-MODEL and wait for «نعم».
- **Light music (the default), once the voice is done:**
  1. The film's length: `node $S/scripts/build.mjs time "مشاريع/{العنوان}/الخطة.json"` (with the voice: its real length).
  2. With a key: `node $S/scripts/voice.mjs music --film "{العنوان}" --seconds {الطول + 2} --prompt "{English: light,
     curious, a mood that fits the machine, instruments and a tempo; never an artist, a song or lyrics; no heavy
     drums}"`. One request on the user's account: never send it again by yourself. Its cost goes into the record.
  3. No key, or the answer has `plan: true` (ElevenLabs Music needs a paid plan) → **send** M-FILE. «تم» →
     `"music": "<the file's path from the plan's folder>"` in the plan; «بدون» → `"music": false`.
- **No music («بدون موسيقى»):** `"music": false`.
Then go straight to the build (no extra question).

V-KEY: «سوّيت لك ملف «مفتاح الصوت.txt» في مجلدك.
افتحه، والصق فيه مفتاح ElevenLabs، واحفظه، واكتب: تم
(لا تكتب المفتاح هنا في المحادثة)»

V-OWN: «سجّل نص الراوي اللي في الخطة بصوتك، بهدوء وبدون موسيقى، وحط الملف في مجلد «مشاريع/{العنوان}» (mp3 أو m4a أو wav)، واكتب: تم»

V-MODEL: «عشان أسمع تسجيلك وأوقّت كل كلمة على جهازك، أحتاج أنزّل Whisper مرة وحدة (قرابة 1.5 قيقا، ودقايق).
أنزّله الحين؟ اكتب: نعم»

M-FILE: «الموسيقى تحتاج اشتراك مدفوع في ElevenLabs، أو ملف عندك.
حط ملف موسيقى خفيفة في مجلد «مشاريع/{العنوان}» (مثل من مكتبة يوتيوب الصوتية، مجانية)، واكتب: تم
أو اكتب: بدون»

## 4. Build and deliver
1. **Send** B-START, then run `node $S/scripts/build.mjs film "مشاريع/{العنوان}/الخطة.json"` in the background. It
   times every word on the voice's own envelope, puts each part on its word (a hit about 70 ms before the word, a
   slide or a pipe starting on it), places every sound in the nearest pause (never inside a word; when a pause is too
   far, the picture moves a few frames instead), renders 1080×1920 at 30 fps with HyperFrames on one worker, lays the
   music about 15 dB under the voice without dropping out, mixes to −14 LUFS, and writes `جاهز/{العنوان}/`: the MP4,
   `الغلاف.jpg` (the finished machine with 2-3 huge words), `العنوان.txt`, `الوصف.txt` (two short lines and the fact),
   `سؤال التعليقات.txt` (the question to pin), and `فحص/` (the check sheet and report).
   Build time, measured on the test PC (one worker, other renders beside it): about 2-2.5 seconds of render for each second of film, plus about a minute for the sound, the cover and the checks: a 90-second film in about 4-5 minutes (a slower computer takes up to twice that). Run it in the background and say about how long it takes. Before it renders it checks the free disk (about
   2 MB a second of film with one worker, plus 0.6 GB); `--workers 2` keeps every frame on disk (about 35 MB a second)
   and is rarely faster.
   A build that stops prints `ok: false` and an `error`. Fix what you can yourself (a plan mistake, a word that is not
   in the text) and build again. `disk_full`, no internet, or a missing key needs the user: **send** B-FAIL.
2. Self-check before you answer: open `جاهز/{العنوان}/فحص/ورقة كل ثانية.jpg` and look at every frame (no blank frame,
   every part whole and inside the frame when it lands, captions on the ground under the machine and never over the
   part being added, Arabic joined and right to left); read `فحص/تقرير.json` (`blank_frames` 0, `bare_edges` 0,
   `edge_band` 0, `lufs` about −14, `cues_in_words` 0, `cues` 30 or more in 90 s, `longest_without_cue_s` 8 or less;
   a longer quiet stretch gets a sound on a word in it: a part's change there, or `{"word": "…", "sound": "chime"}`).
   Fix and build again if something is off. A few moments fast: `build.mjs stills "…الخطة.json" --times 12.5,40`
   (full-size pictures in `جاهز/{العنوان}/صور/`). A piece only: `build.mjs film "…الخطة.json" --from 30 --to 45`.
3. **Send** B-DONE. Its change examples are three the film can take: «خلّ البخار أخف» only when something steams,
   «غيّر لون {اسم الشي، مثل: المكينة، العربية}» only when the plan has a `shell`, «خلّ الخلفية ليل» only when a place is outdoors; «أبطأ شوي»
   and «زد مرحلة قبل الأخيرة» always fit.

B-START: «بديت أبني الفيديو ⏳ ياخذ قرابة {المدة، مثل: ٥ دقايق}، وأعلمك أول ما يخلص»

B-FAIL: «وقف البناء ⚠️ {السبب بسطر، مثل: المساحة في جهازك ما تكفي، الفيديو يحتاج قرابة {كم} قيقا فاضية وعندك {كم}}
{وش يسوي بسطر، مثل: فضّ مساحة (الملفات الكبيرة اللي ما تحتاجها، وسلة المحذوفات)} واكتب: كمّل»

B-DONE: «جاهز ✅ «{العنوان}»
• الفيديو: جاهز/{العنوان}/{العنوان}.mp4 ({الطول بالثواني} ثانية، طولي 9:16)
• الغلاف: جاهز/{العنوان}/الغلاف.jpg
• العنوان والوصف: العنوان.txt والوصف.txt (فيه الحقيقة)
• سؤال تثبّته في التعليقات: سؤال التعليقات.txt
الراوي: {صوت كذا} من ثلاث صممتها لك، تسمعها في مشاريع/{العنوان}/أصوات الراوي
البناء خلص في {المدة، مثل: ٥ دقايق}
تبي تغيّر شي؟ قله بكلامك، مثل: {ثلاث أمثلة تناسب الفيديو، مفصولة بفاصلة}»

## 5. Changes in words
Edit `الخطة.json`, build again with the same voice (a new voice only when the words changed), and **send** B-DONE again
with one line on what changed above it.
- «أبطأ شوي» → `"hold": 0.5` on the stages with a big moment (a part that locks, a shot that pours, the reveal); a
  second time → `"hold": 0.5` on every stage. Silence is added between sentences; the voice is never slowed down.
  «أسرع» → holds back toward 0, then `voice.mjs tighten --film "{العنوان}" --faster`.
- «خلّ البخار أخف» → `"steam": 0.5` at the plan's top (1 is the default, 1.6 more); «أكثر» → 1.6.
- «خلّ الخلفية ليل» → `"tone": "night"` on each outdoor place in `places` (a dark sky and a moon; «غروب» → `"sunset"`).
- «غيّر لون المكينة» / «خلّها زرقا» → the shell's `"accent"`: `"red"`, `"blue"`, `"green"`, `"yellow"`, `"copper"`,
  `"brass"`, `"dark"` or a colour like `"#2E7D6B"`; the body itself → `"mat"`.
- «زد مرحلة قبل الأخيرة» (or «زد مرحلة عن …») → write the stage (its part, the problem it solves, its `say` in the same
  dialect, its events) before the last one, voice the whole text again (`voice.mjs say`, the same narrator), and
  build. «شيل مرحلة …» → remove it, voice again, build.
- «خلّ الحقيقة عن …» → a new fact with a number on that subject, two sources in `fact.sources`, the card's lines and
  value; voice again.
- «خلّ الصوت أخف» → `"fxDb": -4` (the effects 4 dB lower; again → -8). «الموسيقى أعلى» / «أوطى» → `"musicDb": 3` / `-3`;
  «شيل الموسيقى» → `"music": false`. «شيل الكلام اللي تحت» → `"captions": false`.
- «غيّر الراوي» → `voice.mjs save` with another of the three (or a new design round), voice again, build.
- A place («خلها في المطبخ»), a part's colour or material → the place's `place`, the part's `mat` (`kit.md`).

## Rules for every film
- One machine grows from the everyday thing: it stays on screen and grows; nothing is swapped without being said.
- Each part lands on the word that names it, with its own sound, 0.25-0.5 s, fast arrival and a soft landing. No sound
  starts inside a spoken word. No whoosh on every cut, no ticking under speech.
- Frame 0 is alive and readable (the thing at work and the question's key word), never a title card.
- The camera per shot: a continuous pull back or push in, a cut only for the fact card or a new place; eased, never
  out and back, never a speed ramp; every layer covers the frame.
- Respect (`ideas.md` § respect): no brand, logo or letters on a machine (a plain badge, or the user's own word), no
  weapon or war machine, no mosque or religious sign, no flag, nothing that harms. The optional figure is a plain man
  in a thobe and ghutra without an igal, or a woman in an abaya and headscarf, with a simple face.
- On-screen text has no harakat and no punctuation except a question's «؟» (the title, «تدري؟», the closing question). A counter never shows a lone «٠» (it shows
  «صفر» or starts at ١). Never write «خذ» anywhere the user or a viewer reads.
- Heavy work runs one job at a time; the render uses one worker (two only when the user asks and the disk has room).

## Not in this version yet (work around them; never promise them)
- A wide, low machine (a vehicle, a cart) fills about a quarter of the frame's height in a wide shot, with sky above
  it: keep its wide shots short and push in on its parts (`cam` pads 1.2-1.4); a middle layer for outdoor places
  (trees, lamp posts, a nearer skyline) is planned.
- `with` frames parts together and does not make them arrive: two parts that land together get two arrivals on the
  same word (`kit.md`).
- The body does not hide what it closes over by itself: give the `shell` a `z` above the belts, chains and pipes.

## Measured
Test renders on the build PC (2026-12-02, one worker, the PC shared with other renders): 9 seconds of film (270 frames)
rendered in 26-40 seconds; the sample film «كيف الدلة تتحول إلى مكينة قهوة؟» (77 seconds, about 2,300 frames)
rendered in 143-167 seconds, the whole build (voice timing, render, sound, cover, checks) in 2.8-3.1 minutes.

*English footer: instructions for Claude for the free skill «تحويل خام» (1.2): install check, ten «كيف X يتحول إلى Y؟»
ideas drawable with the kit, the dialect and the length, the board rendered first and then a one-message plan (stages
with the part each adds and the problem it solves, the narrator's full text in the user's dialect, one sourced fact,
the length in seconds, the voice and the music), the sound (a designed ElevenLabs narrator on Eleven v4 or the user's
own voice through Whisper; light music from ElevenLabs Music or the user's file, or none), the build into جاهز with a
cover, title, description and pinned question, and changes in words; the Arabic messages are sent word for word.*
