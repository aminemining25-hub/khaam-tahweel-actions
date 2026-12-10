# «تحويل خام» على GitHub Actions

Running the free Claude skill **khaam-tahweel** («تحويل خام» — «كيف X يتحول إلى Y؟» build films,
flat 2D drawn in code, 9:16) on a GitHub runner instead of a phone.

The skill draws every frame in code and renders them with **HyperFrames** in a Chromium page, then
mixes the sound with **ffmpeg**. Nothing here needs a GPU, an API key, or a video generator.

## Test film

**كيف الفانوس يتحول إلى إشارة مرور؟** — a street lantern grows into a traffic light, 7 stages,
~44 s, 1080×1920, 30 fps.

Plan: `مشاريع/كيف الفانوس يتحول إلى إشارة مرور/الخطة.json`

**Built and verified on the runner** — 1080×1920, 30 fps, 43.78 s, 9.8 MB, whole job 2 m 43 s,
`blank_frames 0`, `lufs -14.4`, `cues_in_words 0`. Numbers and the gotchas: [RECIPE.md](RECIPE.md).

| Stage | The part it adds | The problem it solves |
|---|---|---|
| 1 الفانوس | — | one oil lantern, one colour, no system |
| 2 البطارية | battery | no more oil |
| 3 المفتاح | switch + panel | turn it on and off |
| 4 صندوق التحكم | control box | one colour is not enough |
| 5 الهيكل | metal housing | the lantern grows into a frame |
| 6 الليتات الثلاثة | red / amber / green | stop, warn, go |
| 7 الإشارة كاملة | night | it runs day and night |

## What the workflow does

`.github/workflows/film.yml`, on push or manual run:

1. `apt-get install ffmpeg` + the Chromium shared libs
2. `install.mjs` — the skill's own environment check (JSON report)
3. `npx hyperframes@0.8.225 browser ensure` — the render browser
4. `build.mjs time` — the length, no render
5. `build.mjs board` — `اللوحة.jpg`, one still per stage
6. `build.mjs film … --no-voice` — render, sound mix, `-14 LUFS`, cover, checks
7. upload `جاهز/` (MP4 + `الغلاف.jpg` + `العنوان.txt` + `الوصف.txt` + `فحص/`) as the `film` artifact

`--no-voice` is deliberate: the designed narrator needs an ElevenLabs key on a paid plan. The picture,
the code-drawn sound effects, the cover, the sheets and every check still run. Drop the flag and add
`ELEVENLABS_API_KEY` as a repo secret to get the narration.

## Why a runner instead of a phone

The skill's render step asks HyperFrames for a **desktop x86_64 Chrome**. On an Android phone under
proot that binary cannot start, which is where the local attempt stopped. That is the whole reason
this repo exists.

## Layout

```
.claude/skills/khaam-tahweel/   the skill, unmodified (kit, fonts, scripts, reference)
مشاريع/<العنوان>/الخطة.json      the film's plan
جاهز/<العنوان>/                 built films (artifact, not committed)
RECIPE.md                       what worked, what broke, timings, kit pitfalls
```

The skill is the author's work, licensed as in `.claude/skills/khaam-tahweel/LICENSE.md`.
