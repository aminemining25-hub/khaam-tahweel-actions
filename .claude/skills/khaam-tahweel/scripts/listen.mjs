#!/usr/bin/env node
/* «تحويل خام» — the user's own recording: times every word on the device with Whisper (HyperFrames' whisper.cpp),
 * so the build can put each part on its spoken word. Nothing leaves the computer.
 *   node listen.mjs "<recording>" --film "{العنوان}" [--model medium]   -> .tahweel/{العنوان}/voice/narration.<ext> + words.json
 *   node listen.mjs "<recording>" --film "{العنوان}" --transcript "<captions.srt|.vtt|.json>"   (captions he already has)
 * The first Whisper run downloads whisper.cpp and the model (medium is about 1.5 GB) once.
 * The build then matches these words to the plan's text, so a word Whisper hears a little wrong still lands right,
 * and it starts each word on the recording's own envelope, not on the transcript's guess.
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const HF = "hyperframes@0.8.225";
const args = process.argv.slice(2), src = args[0] && path.resolve(args[0]);
const opt = (k, d) => { const i = args.indexOf("--" + k); return i >= 0 && i + 1 < args.length ? args[i + 1] : d; };
// the same folder name the build uses: the title without characters a file name cannot hold (and without «؟»)
const safe = (s) => s.replace(/[\\/:*?"<>|؟?]/g, "").replace(/\s+/g, " ").trim();
const proj = path.resolve(opt("project", process.cwd())), WORK = path.join(proj, ".tahweel");
const say = (o) => console.log(JSON.stringify(o));
if (!opt("film")) { say({ ok: false, error: "give --film with the film's title" }); process.exit(1); }
if (!src || !fs.existsSync(src)) { say({ ok: false, error: "no recording: put it in the film's folder in مشاريع and pass its path" }); process.exit(1); }
const VD = path.join(WORK, safe(opt("film")), "voice");
fs.mkdirSync(VD, { recursive: true }); if (process.platform === "win32") spawnSync("attrib", ["+h", WORK]);
const ext = path.extname(src).toLowerCase() || ".wav", copy = path.join(VD, "narration" + ext);
if (path.resolve(src) !== copy) fs.copyFileSync(src, copy);
const tr = opt("transcript") && path.resolve(opt("transcript")), wav = path.join(VD, ".listen.wav");
if (!tr) spawnSync("ffmpeg", ["-v", "error", "-y", "-i", copy, "-ac", "1", "-ar", "16000", wav]);
const out = path.join(VD, "transcript.json"); try { fs.unlinkSync(out); } catch {}   // HyperFrames writes the words here
const win = process.platform === "win32", q = (s) => (win ? `"${s}"` : s);
const targs = ["--yes", HF, "transcribe", tr ? q(tr) : ".listen.wav", "--dir", q(VD), "--json",
  ...(tr ? [] : ["--engine", "whisper", "--model", opt("model", "medium"), "--language", "ar"])];
const eo = { cwd: VD, encoding: "utf8", maxBuffer: 1 << 28, timeout: 3600000, env: { ...process.env, HYPERFRAMES_NO_TELEMETRY: "1", HYPERFRAMES_SKIP_SKILLS: "1" } };
const r = win ? spawnSync(["npx", ...targs].join(" "), { ...eo, shell: true }) : spawnSync("npx", targs, eo);
if (r.status !== 0) { say({ ok: false, error: (r.stderr || r.stdout || "").slice(-500) }); process.exit(1); }
let S = null; for (const l of (r.stdout || "").split(/\r?\n/).reverse()) { const s = l.trim(); if (s.startsWith("{")) { try { S = JSON.parse(s); break; } catch {} } }
const tp = S && S.transcriptPath ? path.resolve(VD, S.transcriptPath) : out;
let J = null; try { J = JSON.parse(fs.readFileSync(tp, "utf8")); } catch { J = S; }
if (!J) { say({ ok: false, error: "could not read the transcript" }); process.exit(1); }
// accept the shapes a transcript can come in: a flat list of {text,start,end}, words[], or segments[].words[]
const flat = []; const walk = (o) => { if (Array.isArray(o)) o.forEach(walk); else if (o && typeof o === "object") { const w = o.word ?? o.text, a = o.start ?? o.t0 ?? o.from, b = o.end ?? o.t1 ?? o.to; if (typeof w === "string" && typeof a === "number" && typeof b === "number" && !o.words) flat.push({ w: w.trim(), t0: a, t1: b }); else Object.values(o).forEach(walk); } };
walk(J);
if (flat.length && Math.max(...flat.map((w) => w.t1)) > 7200) flat.forEach((w) => { w.t0 /= 1000; w.t1 /= 1000; });   // milliseconds
const words = flat.filter((w) => w.w).sort((a, b) => a.t0 - b.t0).map((w) => ({ w: w.w, t0: +w.t0.toFixed(3), t1: +w.t1.toFixed(3) }));
fs.writeFileSync(path.join(VD, "words.json"), JSON.stringify({ source: path.basename(copy), engine: tr ? "imported " + path.basename(tr) : "whisper.cpp " + opt("model", "medium"), words }, null, 1));
try { fs.unlinkSync(wav); } catch {}
say({ ok: words.length > 0, words: words.length, seconds: words.length ? words[words.length - 1].t1 : 0 });
/* English footer: the own-voice route of «تحويل خام»: copies the user's recording into the hidden work folder
 * (.tahweel/<title>/voice), transcribes it on the device with Whisper through HyperFrames (Arabic, medium model by
 * default) and writes the word timings the build matches to the plan's text. */
