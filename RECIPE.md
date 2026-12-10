# Verified: «تحويل خام» on a GitHub runner

Measured on `ubuntu-24.04`, public repo, run `48547025489`:

| Step | Time |
|---|---|
| System deps (`apt-get` ffmpeg + Chromium libs) | 33 s |
| `install.mjs` check | 6 s |
| `hyperframes browser ensure` | 3 s (cached) |
| `build.mjs board` (8 stills) | 6 s |
| `build.mjs film --no-voice` (44 s film) | 111 s |
| **whole job** | **2 m 43 s** |

Output: 1080×1920, 30 fps, 43.78 s, 9.8 MB, H.264 + AAC.
Checks: `blank_frames 0`, `bare_edges 0`, `edge_band 0`, `lufs -14.4`, `cues 16`,
`cues_in_words 0`, `longest_without_cue_s 5.93`, `wps 2.51`.

## What had to change from the phone

| Problem | Fix |
|---|---|
| `HyperFrames requires Node.js >= 22` | `actions/setup-node` with `node-version: 22`. The skill's own check only asks for 18; the renderer does not. |
| Ubuntu 24.04 ships no `ffmpeg` | `apt-get install ffmpeg` (33 s here) |
| Chromium misses shared libs | `libnss3 libatk1.0-0 libatk-bridge2.0-0 libcups2 libdrm2 libxkbcommon0 libxcomposite1 libxdamage1 libxfixes3 libxrandr2 libgbm1 libpango-1.0-0 libcairo2 libasound2t64 libxshmfence1` |
| No ElevenLabs key | `build.mjs film … --no-voice` — silent film, but the picture, the code-drawn effects, the cover, the sheets and every check still run |

Nothing else was needed. No GPU, no fonts (the skill bundles Baloo Bhaijaan 2 and Lalezar), no X server
and no display: HyperFrames renders the page headless.

## Two kit details worth knowing before writing a plan

**`frame` is a ladder, not a box.** `kit/parts.js` draws two posts at `±w/2` from `y-h` to `y`, plus a
top bar and a mid bar. It reads as a chair or a shelf. To enclose something (a traffic-light body, any
housing) use **`shell`** instead, whose `rect` is in the part's *local* space:

```json
"housing": { "kind": "shell", "x": 0, "y": -460,
             "rect": [-110, -260, 110, 0], "mat": "dark", "accent": "dark",
             "badge": false, "z": 3 }
```

`rect` bottom is `0` = the part's own `y`; the body grows upward (`-260`). Set `badge: false` or it
hangs a brass oval on the body.

**`light` draws its bulb 1.7 × r above its anchor**, plus a socket box under it, so a light occupies
about `1.7r + r` of height above its `y`. For a 62-wide light that is 83 px: to put a bulb's centre at
`-645`, anchor it at `-592`.

## Plan mistakes that only showed up in the render

- `"word": "يضوي"` did not match, because the text says «**ويضوي**». Word matching is exact-or-prefix on
  the normalised token, **not** substring: a leading و/ف sticks to the word. `build.mjs time` prints a
  warning per unmatched word — read them, they are the cheap iteration.
- Red on top. In world coordinates up is negative, so the *smallest* |y| is the bottom of the pile. My
  first build had green on top; the board sheet caught it in one look.

## The loop that works

1. edit `الخطة.json`
2. `node …/build.mjs time "…"` — seconds + one warning per word that does not exist in the text
3. push → the job runs board + film → download the `film` artifact
4. look at `اللوحة.jpg` (all stages at once) and `فحص/ورقة كل ثانية.jpg`, read `فحص/تقرير.json`
5. repeat

A full loop costs under 3 minutes and nothing else. That is the part the phone could not do: there the
render browser was the blocker, so no loop at all.

## Adding the narrator

`ELEVENLABS_API_KEY` as a repo secret, then the skill's own steps inside the job:

```bash
node …/voice.mjs design --film "<العنوان>" --desc "…" --text-file preview.txt
node …/voice.mjs save --film "<العنوان>" --pick 1 --name "راوي تحويل خام"
node …/voice.mjs say  --film "<العنوان>" --text-file tts.txt
node …/build.mjs film "$PLAN"          # without --no-voice
```

The key must live in a **secret**, so keep that repo private (2 000 free minutes/month, and this film
cost 2.7 of them) or run it from a fork.
