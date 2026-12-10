# The kit: parts, moves and the plan's shape («تحويل خام»)

Everything is drawn in code (`kit/parts.js`, `kit/places.js`, `kit/people.js`, `kit/film.js`) and timed by
`scripts/build.mjs` from one file, `مشاريع/{العنوان}/الخطة.json`. Units: the world is in pixels at zoom 1; the ground
line is `y = 0`, up is negative (a part 300 tall standing on the ground spans `y -300..0`). A part's `x, y` is the
middle of its bottom edge. Read `plan-example.json` (the sample film) next to this page.

## The look (fixed: do not change it per film)
- Outline `#1F1A17`, 5 px at 1080 wide (inner lines 2.5 px); flat fills with one lighter step per material; gradients
  only for the sky, glows and liquids; 3% paper grain.
- At most six materials in a film. Materials (`mat`): `steel`, `dark`, `copper`, `brass`, `red`, `blue`, `green`,
  `yellow`, `wood`, `white`, `black`, `glass` (containers), or a colour like `"#2E7D6B"`.
- The object stands in the frame's y 0.20-0.725; the ground band is the bottom 27.5%; captions sit on the ground at
  y 0.77; nothing but ground under y 0.82. The camera keeps the ground line in place and gives spare room to the sky.

## The plan
```json
{
 "title": "كيف الدلة تتحول إلى مكينة قهوة؟",
 "dialect": "سعودي", "length": "قصير", "voice": "designed", "music": true,
 "hook": [[{"t": "كيف الدلة تتحول"}], [{"t": "إلى"}, {"t": "مكينة قهوة؟", "y": true}]],
 "places": [{"id": "camp", "place": "desert"}, {"id": "majlis", "place": "majlis", "shift": {"dallah": [-680, 58]}, "hide": ["coals"]}],
 "parts": {"dallah": {"kind": "dallah", "x": 170, "y": -58, "w": 260, "z": 3, "flip": true, "state": {"open": 1, "level": 0.7}}},
 "stages": [{"name": "الدلة على الجمر", "place": "camp", "say": "…", "events": [ … ]}],
 "fact": {"say": "…", "card": {"lines": [[{"t": "تدري؟"}], [{"t": "٩ بار", "y": true}], [{"t": "…"}]], "value": 9, "from": 1, "max": 12, "unit": "بار"}, "text": "…", "sources": ["https://…", "https://…"]},
 "question": {"say": "وش تبينا نحوّل الجاي؟", "lines": [[{"t": "وش تبينا"}], [{"t": "نحول الجاي؟", "y": true}]]},
 "pinned": "…", "description": ["…", "…"],
 "cover": {"stage": 8, "u": 0.92, "words": [{"t": "من دلة"}, {"t": "لمكينة قهوة", "y": true}]},
 "figure": {"look": {"kind": "thobe"}, "scale": 1.15, "scene": "majlis", "keys": [{"stage": 9, "at": 0, "x": 935, "pose": "idle", "dir": -1}]}
}
```
- `hook`: the opening's title over frame 0 (the question, its key words `"y": true` in yellow); it leaves on the first
  stage's third word or at `hookUntil` seconds. Frame 0 is never a title card: the thing is already at work under it.
- `stages`: 6-8 for a short film, up to 9 for a longer one. Each has `name` (for the board), `place` (an id from
  `places`), `say` (the narrator's sentences in the dialect, no harakat), `events`, and optionally `gap` (seconds of
  silence before it), `hold` (seconds after it), `keys` (extra words to colour yellow in the captions), `frame0`
  (the first stage's opening framing: `{"ids": [...], "pad": 1.08, "rect": [x0, y0, x1, y1]}`).
- `fact`: the narrator's fact sentence (`say`), its card (lines; `value` the gauge on the card sweeps to, out of
  `max`, from `from`, with `unit`), `text` (for the description) and `sources` (two, for the work notes only).
- `question`: the last line, on screen over the whole machine. `pinned`: the comment to pin (default the question).
- `description`: two short lines; the build adds the fact.
- `cover`: which stage (counted from 1, as on the board: `"stage": 8` is the eighth) and how far into it (`u` 0..1)
  the cover is drawn, and 2-3 huge words (`"y": true` = yellow). A stage number out of range stops the build before it
  draws anything, with one Arabic line.
- Top-level switches: `"captions": false`, `"steam": 0.5` (all steam × 0.5), `"music": false` or a file's path,
  `"musicDb": 3`, `"fxDb": -4`, `"lead": 0.3` (silence before the first word), `"tail": 1.2` (after the last).

## Places
`places` lists the film's places: `{"id", "place", "tone", "shift", "hide", "keep", "opts"}`.
- `place`: `desert` (sky, sun, one dune line, sand), `street` (a far skyline of plain blocks), `sea` (the sea line and
  sand), `yard` (green-grey hills, packed earth), `majlis` (a warm wall with a window, floor cushions with a sadu band,
  a cornice, a sadu strip, a shelf of small dallahs and finjans, a carpet; `opts`: `windowX`, `windowY`, `windowW`,
  `windowH`, `cushions: [x0, x1]`, `carpet: [x0, x1]`, `carpetD` (its depth, 230; about 480 under a wide final shot),
  `shelf: [x0, x1, y]` or `false`), `kitchen` (tiles and a counter floor),
  `wall` (a plain wall; `opts.wall`, `opts.floor`).
- `tone`: `"night"` (dark sky, a moon), `"sunset"`, `"dusk"`; empty is day.
- A new place is a cut. `shift` moves parts when the film arrives there (`{"dallah": [dx, dy]}`); `hide` leaves
  parts out of that place; everything else carries over: the machine stays and grows.
- Desert and outdoor places: never a mosque, dome, minaret, flag, star or cross; no letters on anything.

## Parts
Every part: `kind`, `x`, `y` (bottom middle), `w`/`h` (size), `z` (drawing order, higher in front), `flip` (mirror),
`mat`, `state` (its starting state), `cam: false` (the camera ignores it), `sound` (its own landing sound or `false`).
State values animate with `set` events (below). The insides show through a hatched cut edge when `open` is 1.

| kind | what | plan fields | state |
|---|---|---|---|
| `dallah` | the Arabic coffee pot | `w`, `mat` (brass), `liquid` (`water`/`coffee`), `open`, `noLid` | `level`, `boil`, `steam`, `heat`, `open`, `lidOff`, `plug` (the spout closed) |
| `pot`, `kettle` | a pot, a kettle | `w`, `h`, `mat`, `open` | `level`, `boil`, `steam`, `heat`, `open`, `lidOff` |
| `tank` | a tank (glass by default, or any `mat`) | `w`, `h`, `mat`, `open` | `level`, `flow`, `boil`, `open` |
| `boiler` | a boiler with a heater coil inside, optional legs | `w`, `h`, `legs`, `mat` (copper) | `open`, `level`, `heat` (the coil goes dark → red → orange), `boil`, `steam` |
| `coil` | a heater coil alone | `w`, `h` | `heat` |
| `cup`, `glass` | a small glass cup (with handle) / a tea glass | `w`, `h`, `liquid` (`coffee` has crema), `mat` | `level`, `steam` |
| `jug` | a steel milk jug | `w`, `h`, `open` | `level`, `spin` (a vortex), `froth` (foam rises), `open` |
| `coals` | a coal bed in a ring of stones, flames and embers | `w`, `noFlame` | `heat` |
| `flame` | a flame | `w`, `h` | `heat` |
| `gauge` | a round gauge on a stem; the needle and the number under it | `w`, `max`, `stem`, `unit`, `plain` | `value`, `live` (the needle trembles) |
| `thermo` | a thermometer with the number on a chip | `w`, `h`, `max`, `plain` | `value` |
| `switch`, `light`, `battery`, `panel` | a switch, a bulb, a battery, a control panel; a `light` has `color` (`red`, `yellow`, `green`, `blue`, `white` or `"#rrggbb"`) and keeps a dim tint of it when off, so three lights make a traffic light | `w`, `h`, `color` | `on`, `level` |
| `pipe`, `hose` | a pipe along `path` (world points), collars at bends | `path`, `r`, `mat` (copper), `liquid` | `draw` (it draws along its path), `flow` (stripes and arrows run) |
| `valve` | a valve; `"safety": true` is a spring safety valve | `w`, `safety` | `hiss` (steam out), `angle`, `spin` |
| `tap`, `nozzle` | a tap pouring to `to`; a nozzle (it points down; `"rot": -90` aims it right, `90` left) | `w`, `to`, `rot` | `pour`, `flow` |
| `jet` | water leaving a nozzle or a hose end: an arc from its `x`, `y` (put it at the tip) at `angle` degrees above level, out to `reach`, landing `drop` below the tip, with drops where it lands; `flip` sends it left | `angle` (30), `reach` (600), `drop` (0), `w` (22) | `flow` (0 off, 1 full: it grows out) |
| `wand` | a steam wand on a pivot | `h`, `angle` | `angle` (degrees from straight down), `steam` |
| `pump` | an electric pump: finned motor, lamp, brass head cut open on its impeller | `w`, `h` | `spin`, `run` |
| `motor`, `fan`, `gear`, `wheel`, `axle`, `belt`, `piston`, `spring`, `lever` | machines | `w`, `h`; `gear`: `teeth`, `dir`; `wheel`: `spokes`; `belt`: `from`, `to`, `r1`, `r2` (a belt or a chain between two wheels) | `spin`, `angle`, `press`, `pump` |
| `frame`, `shelf`, `door`, `lid`, `cap`, `filter`, `basket`, `handle`, `button`, `seat` | structure; `cap` is a screw cap with threads | `w`, `h`, `mat` | `open`, `turn`, `press` |
| `group`, `portafilter`, `tamper`, `tray` | an espresso group head, the handle with its basket (`to`: where its pour lands), a tamper, a drip tray | `w`, `h`, `handle`, `to`, `travel` | `flow`, `press`, `wet`, `pour`, `level` |
| `cab` | a vehicle's front: a body in `mat`, a sloped windscreen, a side window, a door, a bumper, a headlamp; it faces right (`flip`: left) and stands 30 above its `y` so the wheels show under it | `w` (320), `h` (300), `mat` (red) | `on` (the headlamp) |
| `shell` | the body that closes around the insides (give it a `z` above every part it closes over, belts and chains too, so nothing is drawn over the closed body): left panel in `accent`, right in `mat`, a top; `window` stays cut open | `rect: [x0, y0, x1, y1]`, `split`, `window: [x0, y0, x1, y1]`, `accent`, `mat`, `badgeAt` | `close` (0 open, 1 closed) |
| `badge` | a plain oval badge, or the user's own `word` | `w`, `word` | |

Size guide at zoom 1: a dallah 260 wide is about 400 tall; a cup 84; a tank 170×500; a boiler 250×340; a wheel 300.
Place parts so they touch where they join (a pipe's path ends on the part it feeds) and do not overlap other parts.

## Events: what happens on which word
Each stage's `events` list, in order. `word` is a word of that stage's `say` (without harakat; `"تسعة#2"` = its second
time); `at` is seconds from the stage's start instead; `after` adds seconds.
- **Arrive**: `{"word": "ومضخة", "part": "pump", "in": "drop", "h": 900, "shake": 3}`. Moves (`in`): `drop` (falls from
  `h` above with an eased bounce), `slide` (`"from": "left"|"right"`), `screw` (turns down into place), `lower` (comes
  down slowly), `rise` (comes up from below), `pop` (grows from nothing), `weld` (sparks, then it is there), `draw` (a
  pipe draws its path; `pre` starts it that many seconds before the word), `swing` (a wand or lever swings to
  `angle`), `fade`. The part lands on its word: a hit about 70 ms before the word, a slide or a drawn pipe starts on it.
  `with: [ids]` frames the arrival with parts already standing there (the camera holds them all); it does not make
  them arrive: a part with no `in` of its own stands from frame 0, so two parts that land together get two arrival
  events on the same word. `shake` (1-6 px) only for a real heavy hit. `rot` (degrees) turns a part (a nozzle aimed
  sideways: `"rot": -90`).
- **Change**: `{"word": "تدز", "part": "pump", "set": {"spin": 1}, "dur": 0.5}`: any state value, over `dur` seconds
  (`"ease": "linear"` for a steady fill).
- **Move**: `{"word": "فنبدل", "part": "dallah", "to": [1300, -58], "dur": 0.7}`. A part moved beyond x ±1100 is off
  the stage: it waits there and wide shots leave it out, and a later place can bring it back with `shift`.
- **Leave**: `{"word": "فنبدل", "part": "coals", "out": "fade"}`; outs: `fade`, `lift`, `slide` (`"to": "left"`), `sink`,
  `undraw` (a pipe).
- **Counter**: `"hud": {"icon": "gauge"|"temp"|"time", "from": 3, "to": 9, "unit": "بار"}` on any event: a chip at the
  top counts while the part's value moves. Units in words (`درجة`, `بار`, `ثانية`), never a symbol; a counter never
  shows a lone «٠» (start at ١ or write «صفر»).
- **Camera**: an event's `cam` pushes to parts: `{"ids": ["gauge", "cap"], "pad": 1.5, "lead": 0.2}` (pad: 1.1 wide,
  1.5 close). Arrivals push to their part by themselves; `"noCam": true` keeps the camera where it is. Each stage
  starts wide on what is there; a new place or the fact card is a cut. The camera never goes out and back.
- **Sound**: `"sound": "clank"` overrides; `null` silences that event. Kinds: hits `clank`, `heavy`, `click`, `knock`,
  `glass`, `thud`, `slide`, `pipe`, `weld`, `pop`, `tamp`, `chime`, `panel`; beds (they run while a state is on)
  `boil`, `fire`, `steam`, `hiss`, `flow`, `pump`, `heat`, `pour`, `froth`. Every arrival and every state that boils,
  steams, flows, spins, pours or froths sounds by itself; you add `sound` only to change it. A sound on a word with
  nothing else: `{"word": "المكينة", "sound": "chime"}` (no part). `fact.events` and `question.events` take the same
  events as a stage (a pop lands on each card by itself). Aim for no stretch over 8 s without a cue: a quiet stretch
  gets a sound on a word in it.
- `"key": false` on an arrival keeps its word white in the captions (a verb like «نحط»).

## The figure (optional)
`figure`: `look` (`{"kind": "thobe"}` a man in a thobe and ghutra, no igal; `{"kind": "abaya"}` a woman in an abaya and
headscarf), `scale`, `scene` (the place id he stands in), `keys` (`stage`, counted from 1 like the board, + `word` or `at`, or `"block": "q"` for the
question; `x`, `pose`: `idle`, `point`, `shrug`, `wave`; `expr`: `calm`, `happy`, `warm`, `curious`; `dir` -1 faces
left; `"nod": true`). Wide shots keep him in the frame. Never another channel's character, never a stickman.

## The sound and the timing
- The build times every word on the voice and inserts a short breath (0.15 s) before each word something sounds on, so
  every effect starts in silence. A cue with no pause in reach moves its picture up to 0.5 s to the nearest pause.
- Light music sits about 15 dB under the voice and never drops out; the mix is −14 LUFS, true peak under −1 dBTP.
- About one sounding cue a second: a 90 s film carries 30 or more. No whoosh on every cut, no ticking under speech.

## Checks the build writes (`جاهز/{العنوان}/فحص/تقرير.json`)
`blank_frames`, `bare_edges`, `edge_band` (all 0), `lufs`, `peak_dbfs`, `wps` (2.4-2.7), `cues`, `cues_in_words` (0),
`longest_without_cue_s`, `render_seconds`, `build_minutes`.

*English footer: the plan format and the parts library of «تحويل خام»: the fixed flat look, the plan's fields (hook,
stages with words and events, the fact card with sources, the question, cover, figure), places and their tones, the
parts with their fields and states, arrival moves on spoken words, state changes, counters, camera pushes, sounds
placed in pauses, and the checks the build reports.*
