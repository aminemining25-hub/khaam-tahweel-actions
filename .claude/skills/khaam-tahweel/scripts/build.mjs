#!/usr/bin/env node
/* «تحويل خام» — the build. Turns a plan (مشاريع/<العنوان>/الخطة.json) into a board, a film, a cover and a delivery.
 *   node build.mjs time   <plan>                          -> the film's length and each stage's time, no render
 *   node build.mjs board  <plan>                          -> اللوحة.jpg: one still per stage, numbered (and the fact card)
 *   node build.mjs film   <plan> [--from s --to s] [--no-voice] [--workers 2]
 *        the voice's words timed on the voice's own envelope; a short breath before every word that a part lands on;
 *        every part sound placed in a pause (never inside a word, never dropped); 1080x1920 at 30 fps (HyperFrames,
 *        one worker); light music about 15 dB under the voice; -14 LUFS; then جاهز/<العنوان>/: the MP4, الغلاف.jpg,
 *        العنوان.txt, الوصف.txt, سؤال التعليقات.txt and فحص/ (a sheet of every second and a report)
 *   node build.mjs cover  <plan>                          -> the cover only
 *   node build.mjs stills <plan> --times 1.5,8.2 [--size 1080x1920] [--out dir] [--names a,b] [--captions]
 *   node build.mjs compile "<film 1>.mp4" "<film 2>.mp4" ... [--out "<file>.mp4"]   -> a 16:9 film that joins them
 * Run it from the user's folder (the one with مشاريع and جاهز). Prints one JSON line per step.
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import os from "node:os";
import { fileURLToPath } from "node:url";

const SKILL = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const HF = "hyperframes@0.8.225";
const args = process.argv.slice(2), cmd = args[0];
const opt = (k, d) => { const i = args.indexOf("--" + k); return i >= 0 && i + 1 < args.length ? args[i + 1] : d; };
const flag = (k) => args.includes("--" + k);
const proj = path.resolve(opt("project", process.cwd()));
const win = process.platform === "win32";
const say = (o) => console.log(JSON.stringify(o));
const die = (m, code) => { say({ ok: false, error: m, ...(code ? { code } : {}) }); process.exit(1); };
// anything unexpected still ends in one JSON line with an Arabic error, never a bare stack trace
const crash = (e) => { say({ ok: false, error: "وقف البناء بخطأ غير متوقع في المهارة. الفيديو اللي انرسم محفوظ، وإعادة البناء تكمل من بعده.", detail: String((e && e.stack) || e).slice(0, 700), code: "crash" }); process.exit(1); };
process.on("uncaughtException", crash); process.on("unhandledRejection", crash);
if (!["board", "film", "cover", "stills", "time", "compile"].includes(cmd)) die("usage: build.mjs board|film|cover|stills|time <plan> | compile <films...>");
const safe = (s) => String(s).replace(/[\\/:*?"<>|؟?]/g, "").replace(/\s+/g, " ").trim();
// the hidden work folder (hidden on Windows too): nothing in it is for the user
const WORK = path.join(proj, ".tahweel");
function hideWork() { fs.mkdirSync(WORK, { recursive: true }); if (win) spawnSync("attrib", ["+h", WORK], { shell: false }); }
function rmrf(p) {
  let st; try { st = fs.lstatSync(p); } catch { return; }
  if (st.isDirectory()) { for (const n of fs.readdirSync(p)) rmrf(path.join(p, n)); for (let i = 0; i < 5; i++) { try { fs.rmdirSync(p); return; } catch { const t = Date.now() + 200; while (Date.now() < t); } } }
  else for (let i = 0; i < 5; i++) { try { fs.unlinkSync(p); return; } catch { const t = Date.now() + 200; while (Date.now() < t); } }
}
const run = (exe, a, o = {}) => {
  const eo = { cwd: o.cwd || proj, encoding: "utf8", env: { ...process.env, HYPERFRAMES_NO_TELEMETRY: "1", HYPERFRAMES_SKIP_SKILLS: "1", ...(o.env || {}) }, maxBuffer: 1 << 28, timeout: o.timeout || 7200000 };
  const r = o.shell ? spawnSync([exe, ...a].join(" "), { ...eo, shell: true }) : spawnSync(exe, a, eo);
  if (r.status !== 0 && !o.soft) die(`${exe} failed: ${(r.stderr || r.stdout || "").slice(-800)}`);
  return r;
};

if (cmd === "compile") { compile(); process.exit(0); }
const planFile = args[1] && path.resolve(args[1]);
if (!planFile || !fs.existsSync(planFile)) die("no plan: give the plan's path (مشاريع/<العنوان>/الخطة.json)");
const P = JSON.parse(fs.readFileSync(planFile, "utf8"));
const title = (P.title || path.basename(path.dirname(planFile))).trim();
const work = path.join(WORK, safe(title));
hideWork(); fs.mkdirSync(work, { recursive: true });
const voiceDir = path.join(work, "voice");
// stage numbers in the plan (cover.stage, figure.keys[].stage) count from 1, as the board does; a wrong one stops
// here, before anything is drawn, with one Arabic line
const NST = (P.stages || []).length;
const stageNo = (n, where) => { const k = Number(n); if (!Number.isInteger(k) || k < 1 || k > NST) die(`رقم المرحلة في ${where} غلط (${n}): المراحل من 1 إلى ${NST}. صحّحه في الخطة وابنِ من جديد.`, "bad_stage"); return k - 1; };
if (P.cover && P.cover.stage != null) P.cover.stage = stageNo(P.cover.stage, "الغلاف (cover.stage)");
if (P.figure) for (const q of P.figure.keys || []) if (q.stage != null) q.stage = stageNo(q.stage, "الشخص (figure.keys)");

// ---------- words ----------
const HARAKAT = /[\u064B-\u0652\u0670\u0640]/g;
const strip = (s) => String(s || "").replace(/\[[^\]]*\]/g, " ").replace(HARAKAT, "").replace(/[،؛؟.,:;!?"«»()\[\]…\-–—]/g, "").trim();
const norm = (s) => strip(s).replace(/[إأآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/ؤ/g, "و").replace(/ئ/g, "ي").replace(/\s+/g, "");
const toks = (s) => String(s || "").replace(/\[[^\]]*\]/g, " ").split(/\s+/).map((w) => ({ w: strip(w), n: norm(w), end: /[.!؟?…]$/.test(w), comma: /[،,؛:]$/.test(w) })).filter((x) => x.n);
function dice(a, b) { if (a === b) return 1; if (a.length < 2 || b.length < 2) return 0; const g = (s) => { const m = new Map(); for (let i = 0; i < s.length - 1; i++) { const k = s.slice(i, i + 2); m.set(k, (m.get(k) || 0) + 1); } return m; }; const A = g(a), B = g(b); let x = 0; for (const [k, v] of A) x += Math.min(v, B.get(k) || 0); return (2 * x) / (a.length + b.length - 2); }
function align(S, V) {
  const n = S.length, m = V.length, G = 0.8, D = Array.from({ length: n + 1 }, () => new Float64Array(m + 1)), B = Array.from({ length: n + 1 }, () => new Uint8Array(m + 1));
  for (let i = 1; i <= n; i++) { D[i][0] = i * G; B[i][0] = 1; } for (let j = 1; j <= m; j++) { D[0][j] = j * G; B[0][j] = 2; }
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) {
    const s = S[i - 1].n === V[j - 1].n ? 1 : (S[i - 1].n.includes(V[j - 1].n) || V[j - 1].n.includes(S[i - 1].n)) ? 0.75 : dice(S[i - 1].n, V[j - 1].n);
    const a = D[i - 1][j - 1] + (1 - s), b = D[i - 1][j] + G, c = D[i][j - 1] + G;
    if (a <= b && a <= c) { D[i][j] = a; B[i][j] = 0; } else if (b <= c) { D[i][j] = b; B[i][j] = 1; } else { D[i][j] = c; B[i][j] = 2; }
  }
  const pair = new Array(n).fill(-1); let i = n, j = m;
  while (i > 0 || j > 0) { const b = B[i][j]; if (i > 0 && j > 0 && b === 0) { pair[i - 1] = j - 1; i--; j--; } else if (i > 0 && (j === 0 || b === 1)) i--; else j--; }
  return pair;
}
function timeWords(S, V) {
  const pair = align(S, V), out = S.map((s, i) => (pair[i] >= 0 ? { t0: V[pair[i]].t0, t1: V[pair[i]].t1 } : null));
  for (let i = 0; i < out.length; i++) if (!out[i]) {
    let a = i - 1; while (a >= 0 && !out[a]) a--; let b = i + 1; while (b < out.length && !out[b]) b++;
    const ta = a >= 0 ? out[a].t1 : 0, tb = b < out.length ? out[b].t0 : ta + 0.4 * (b - a), slot = Math.max(0.05, (tb - ta) / (b - a - 1));
    out[i] = { t0: ta + slot * (i - a - 1), t1: ta + slot * (i - a - 1) + slot * 0.9, filled: true };
  }
  return out;
}
// the narrator's text, in order: each stage's words, then the fact, then the question (a "block" per piece)
function blocks() {
  const B = [];
  (P.stages || []).forEach((st, k) => B.push({ id: "s" + k, stage: k, say: st.say || "" }));
  if (P.fact && P.fact.say) B.push({ id: "fact", say: P.fact.say });
  if (P.question && P.question.say) B.push({ id: "q", say: P.question.say });
  return B;
}
function tokensAll() { const S = [], first = {}; for (const b of blocks()) { first[b.id] = S.length; for (const t of toks(b.say)) S.push({ ...t, block: b.id }); } return { S, first }; }
function estimateWords(S) {
  let t = 0.25; return S.map((s, i) => { const d = 0.13 + 0.04 * s.n.length, o = { t0: t, t1: t + d }; t += d + 0.05 + (s.end ? 0.22 : s.comma ? 0.1 : 0) + (i + 1 < S.length && S[i + 1].block !== s.block ? 0.12 : 0); return o; });
}

// ---------- the voice: PCM, envelope, speech runs ----------
const SR = 44100;
function pcmOf(file) { const r = spawnSync("ffmpeg", ["-v", "error", "-i", file, "-ac", "1", "-ar", String(SR), "-f", "s16le", "-"], { maxBuffer: 1 << 30 }); if (r.status !== 0) die("could not read " + file); const b = r.stdout, n = b.length >> 1, x = new Float32Array(n); for (let i = 0; i < n; i++) x[i] = b.readInt16LE(i * 2) / 32768; return x; }
function envelope(x) { const hop = Math.round(SR * 0.005), win = Math.round(SR * 0.01), e = []; for (let s = 0; s + win < x.length; s += hop) { let a = 0; for (let i = 0; i < win; i++) a += x[s + i] * x[s + i]; e.push(10 * Math.log10(a / win + 1e-12)); } return { e, hop: hop / SR }; }
function runsOf(env, on, bridge) {
  const R = []; let s = -1;
  for (let i = 0; i < env.e.length; i++) { const v = env.e[i] > on; if (v && s < 0) s = i; if (!v && s >= 0) { let j = i; while (j < env.e.length && env.e[j] <= on && (j - i) * env.hop < bridge) j++; if (j < env.e.length && env.e[j] > on && (j - i) * env.hop < bridge) { i = j; continue; } R.push([s * env.hop, i * env.hop]); s = -1; } }
  if (s >= 0) R.push([s * env.hop, env.e.length * env.hop]); return R;
}
function biquad(x, type, f0, q) {
  const y = new Float32Array(x.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const f = typeof f0 === "function" ? f0(i / SR) : f0, w = 2 * Math.PI * Math.min(f, SR * 0.45) / SR, al = Math.sin(w) / (2 * q), cw = Math.cos(w);
    let b0, b1, b2; if (type === "lp") { b0 = (1 - cw) / 2; b1 = 1 - cw; b2 = (1 - cw) / 2; } else if (type === "hp") { b0 = (1 + cw) / 2; b1 = -(1 + cw); b2 = (1 + cw) / 2; } else { b0 = al; b1 = 0; b2 = -al; }
    const a0 = 1 + al, a1 = -2 * cw, a2 = 1 - al, v = (b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0;
    x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v;
  }
  return y;
}
function writeWav(file, x, sr) {
  sr = sr || SR; const b = Buffer.alloc(44 + x.length * 2); b.write("RIFF", 0); b.writeUInt32LE(36 + x.length * 2, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(x.length * 2, 40);
  for (let i = 0; i < x.length; i++) b.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(x[i] * 32767))), 44 + i * 2);
  fs.writeFileSync(file, b);
}
function loudness(file) { const r = run("ffmpeg", ["-hide_banner", "-nostats", "-i", file, "-af", "ebur128=peak=true", "-f", "null", "-"], { soft: true }); const s = r.stderr || ""; const I = s.match(/I:\s+(-?[\d.]+) LUFS/g); const P2 = s.match(/Peak:\s+(-?[\d.]+) dBFS/g); return { I: I ? parseFloat(I[I.length - 1].split(/\s+/)[1]) : null, peak: P2 ? parseFloat(P2[P2.length - 1].split(/\s+/)[1]) : null }; }
function voiceFiles() {
  const wf = path.join(voiceDir, "words.json");
  if (!fs.existsSync(wf)) return null;
  const W = JSON.parse(fs.readFileSync(wf, "utf8"));
  return { V: W.words.map((w) => ({ ...w, n: norm(w.w) })).filter((w) => w.n), audio: path.join(voiceDir, W.source) };
}
// the words that something sounds on: each gets a breath before it (a pause of at least BREATH seconds)
const BREATH = 0.15;
function voiceTrack(vt, S, soundWords) {
  let x = pcmOf(vt.audio);
  // tame the voice's own peaks first (plosives), so the final limiter barely works
  writeWav(path.join(work, "voice-raw.wav"), x);
  const L0 = loudness(path.join(work, "voice-raw.wav")).I, ceil = L0 == null ? 1 : Math.min(1, Math.max(0.0625, Math.pow(10, (L0 + 11.5) / 20)));
  run("ffmpeg", ["-v", "error", "-y", "-i", "voice-raw.wav", "-af", `alimiter=limit=${ceil.toFixed(4)}:attack=2:release=50:level=0`, "-ar", String(SR), "voice-comp.wav"], { cwd: work });
  x = pcmOf(path.join(work, "voice-comp.wav"));
  const Lraw = loudness(path.join(work, "voice-comp.wav")).I, lift = Lraw == null ? 0 : -14 - Lraw;
  // the ear of the in-word check: 100 Hz-8 kHz, over -52 dBFS at the mix's level (2 dB more careful than the check)
  const benv = envelope(biquad(biquad(x, "hp", 100, 0.707), "lp", 8000, 0.707));
  let sruns = runsOf(benv, -52 - lift, 0.03);
  let T = timeWords(S, vt.V).map((o) => ({ ...o }));
  // snap word starts onto the speech runs (the envelope wins over the aligner within 0.15 s)
  for (const w of T) { let best = null; for (const [a] of sruns) { const d = Math.abs(a - w.t0); if (d < 0.15 && (!best || d < best.d)) best = { a, d }; } if (best) w.t0 = +best.a.toFixed(3); }
  // breaths: before each sounding word, the silence before its speech run must be BREATH long; else a pause goes in at
  // the quietest point just before the word
  const inserts = [];
  for (const i of [...soundWords].sort((a, b) => a - b)) {
    if (i <= 0 || !T[i]) continue;
    const w = T[i], r = sruns.filter(([a]) => a >= w.t0 - 0.2 && a <= w.t0 + 0.15).sort((p, q) => Math.abs(p[0] - w.t0) - Math.abs(q[0] - w.t0))[0];
    const prevEnd = r ? Math.max(0, ...sruns.filter(([, b]) => b <= r[0] + 1e-6).map(([, b]) => b)) : null;
    const room = r && prevEnd != null ? r[0] - prevEnd : 0;
    if (room >= BREATH) continue;
    let at;
    if (r && room > 0.01) at = (prevEnd + r[0]) / 2;
    else { let best = Infinity; const hop = benv.hop; for (let s = Math.max(T[i - 1].t0 + 0.06, w.t0 - 0.2); s <= w.t0 + 0.12; s += hop) { const v = benv.e[Math.round(s / hop)] ?? 0; if (v < best) { best = v; at = s; } } if (at == null) at = w.t0 - 0.02; }
    inserts.push([+at.toFixed(4), +(BREATH + 0.02 - Math.max(0, room)).toFixed(3), i]);
    if (w.t0 < at) w.t0 = +(at + 0.001).toFixed(4);
  }
  // the plan's own pauses (a stage's "gap" before it, "hold" after it) and the lead before the first word
  const { first } = tokensAll();
  (P.stages || []).forEach((st, k) => { const i = first["s" + k]; if (st.gap && i > 0 && T[i]) inserts.push([(T[i - 1].t1 + T[i].t0) / 2, st.gap, -1]); if (st.hold) { const j = first["s" + (k + 1)] ?? first.fact ?? first.q; if (j != null && T[j]) inserts.push([(T[j - 1].t1 + T[j].t0) / 2, st.hold, -1]); } });
  if (P.fact && P.fact.gap && first.fact != null && T[first.fact]) inserts.push([(T[first.fact - 1].t1 + T[first.fact].t0) / 2, P.fact.gap, -1]);
  if (P.question && P.question.gap && first.q != null && T[first.q]) inserts.push([(T[first.q - 1].t1 + T[first.q].t0) / 2, P.question.gap, -1]);
  if (P.lead) inserts.push([0, P.lead, -1]);
  inserts.sort((a, b) => a[0] - b[0]);
  if (inserts.length) {
    const F4 = Math.round(0.004 * SR), parts = []; let last = 0;
    for (const [at, g] of inserts) { const s = Math.round(at * SR), seg = Float32Array.from(x.subarray(Math.round(last * SR), s)); for (let i = 0; i < Math.min(F4, seg.length); i++) seg[seg.length - 1 - i] *= i / F4; parts.push(seg, new Float32Array(Math.round(g * SR))); last = at; }
    parts.push(Float32Array.from(x.subarray(Math.round(last * SR)))); const n = parts.reduce((s, p) => s + p.length, 0), y = new Float32Array(n); let o = 0;
    parts.forEach((p, k) => { y.set(p, o); if (k > 0 && k % 2 === 0) for (let i = 0; i < Math.min(F4, p.length); i++) y[o + i] *= i / F4; o += p.length; }); x = y;
    const shift = (t) => { let s = 0; for (const [at, g] of inserts) if (t >= at) s += g; return t + s; };
    T = T.map((o) => ({ ...o, t0: shift(o.t0), t1: shift(o.t1) }));
  }
  // the runs again on the final voice (the in-word check reads the same)
  const env2 = envelope(biquad(biquad(x, "hp", 100, 0.707), "lp", 8000, 0.707));
  sruns = runsOf(env2, -52 - lift, 0.03);
  // a sounding word starts where its speech starts
  for (const i of soundWords) { const w = T[i]; if (!w) continue; let best = null; for (const [a] of sruns) { const d = a - w.t0; if (Math.abs(d) < 0.16 && (best == null || Math.abs(d) < Math.abs(best))) best = d; } if (best != null && w.t0 + best < w.t1 - 0.05) w.t0 = +(w.t0 + best).toFixed(3); }
  for (let i = 0; i + 1 < T.length; i++) if (T[i].t1 > T[i + 1].t0 - 0.01) T[i].t1 = +Math.max(T[i].t0 + 0.05, T[i + 1].t0 - 0.01).toFixed(3);
  return { x, T, runs: sruns, inserted: inserts.length, insertedSec: +inserts.reduce((s, q) => s + q[1], 0).toFixed(2) };
}

// ---------- the plan -> the film data ----------
const DIG = (s) => String(s).replace(/\d/g, (d) => "٠١٢٣٤٥٦٧٨٩"[d]);
// which events make a sound, and which sound: arrivals by move and part kind, state changes by property
const ARRIVE = { drop: "clank", slide: "slide", screw: "click", draw: "pipe", weld: "weld", pop: "pop", swing: "click", lower: "clank", rise: "pop", fade: null };
const HEAVY = new Set(["boiler", "tank", "pump", "motor", "frame", "shell", "coals", "wheel", "axle"]);
const SOFT = new Set(["cup", "glass", "jug", "tamper", "thermo", "light", "switch", "badge", "button"]);
function arriveSound(p, mv) {
  if (p.sound === false) return null; if (p.sound) return p.sound;
  if (mv === "drop" || mv === "lower") return p.kind === "coals" ? "thud" : HEAVY.has(p.kind) ? "heavy" : SOFT.has(p.kind) ? (p.kind === "cup" || p.kind === "glass" ? "glass" : "knock") : "clank";
  return ARRIVE[mv] || null;
}
const BEDS = { boil: "boil", steam: "steam", flow: "flow", spin: "pump", run: "pump", heat: "heat", pour: "pour", froth: "froth", hiss: "hiss" };
function buildFilm(timer) {
  const { S, first } = tokensAll();
  const T = timer(S);
  const words = S.map((s, i) => ({ w: s.w, n: s.n, t0: +T[i].t0.toFixed(3), t1: +T[i].t1.toFixed(3), end: s.end, comma: s.comma, block: s.block }));
  const lastEnd = words.length ? words[words.length - 1].t1 : 1, dur = +(lastEnd + (P.tail != null ? P.tail : 0.9)).toFixed(3);
  const wordAt = (block, spec) => {
    if (spec == null) return null; let [w, nth] = String(spec).split("#"); nth = +(nth || 1); const n = norm(w); let c = 0;
    for (let i = first[block]; i < S.length && S[i].block === block; i++) if (S[i].n === n || S[i].n.startsWith(n) || (n.startsWith(S[i].n) && S[i].n.length > 2)) { c++; if (c === nth) return i; }
    return null;
  };
  const F = { fps: 30, W: 1080, H: 1920, dur, captions: P.captions !== false, steamK: P.steam != null ? P.steam : 1, parts: {}, scenes: [], cams: [], cards: [], hud: [], shakes: [], sparks: [], cues: [] };
  for (const [id, p0] of Object.entries(P.parts || {})) { const p = JSON.parse(JSON.stringify(p0)); p.tracks = {}; if (p.state) { p.init = p.state; delete p.state; } F.parts[id] = p; }
  // stage times: a stage starts just before its first word (the first at 0); the fact and the question after
  const stageT = (P.stages || []).map((st, k) => { const i = first["s" + k]; return k === 0 ? 0 : +Math.max(0, (words[i] ? words[i].t0 : 0) - 0.15 - (st.gap || 0) * 0.5).toFixed(3); });
  const factT0 = P.fact && first.fact != null && words[first.fact] ? +(words[first.fact].t0 - 0.2).toFixed(3) : null;
  const qT0 = P.question && first.q != null && words[first.q] ? +(words[first.q].t0 - 0.2).toFixed(3) : null;
  const factT1 = factT0 != null ? (qT0 != null ? qT0 : dur) : null;
  const stageEnd = (k) => (k + 1 < stageT.length ? stageT[k + 1] : factT0 != null ? factT0 : qT0 != null ? qT0 : dur);
  const soundWords = new Set(), events = [];
  const tOf = (blk, e, k) => {
    if (e.word != null) { const i = wordAt(blk, e.word); if (i == null) { say({ ok: true, warn: `stage ${k + 1}: the word «${e.word}» is not in its text; the event goes to the stage's start` }); return { t: stageT[k] || 0, i: null }; } return { t: (e.end ? words[i].t1 : words[i].t0) + (e.after || 0), i }; }
    if (e.at != null) return { t: (blk === "fact" ? factT0 : blk === "q" ? qT0 : stageT[k]) + e.at, i: null };
    return { t: stageT[k] || 0, i: null };
  };
  const addEvent = (blk, k, e) => {
    const { t, i } = tOf(blk, e, k), HIT = 0.07;
    const p = e.part ? F.parts[e.part] : null;
    if (e.part && !p) { say({ ok: true, warn: `stage ${k + 1}: no part «${e.part}» in the plan` }); return; }
    let sound = null, hitT = t - HIT;
    if (e.in) { const mv = e.in; p.in = { t: +(hitT).toFixed(3), move: mv, from: e.from, h: e.h, d: e.d, angle: e.angle, pre: e.pre }; sound = e.sound !== undefined ? e.sound : arriveSound(p, mv); if (mv === "draw" || mv === "fade") { p.in.pre = e.pre || (mv === "draw" ? 0.7 : 0.3); p.in.t = +(t - HIT + p.in.pre).toFixed(3); } }
    if (e.out) { p.out = { t: +(hitT).toFixed(3), move: e.out, dur: e.dur, to: e.to }; sound = e.sound !== undefined ? e.sound : null; }
    if (e.to && !e.out) { (p.moves = p.moves || []).push({ t: +(hitT).toFixed(3), dur: e.dur || 0.7, to: e.to, ease: e.ease }); p.moves.sort((a, b) => a.t - b.t); sound = e.sound !== undefined ? e.sound : null; }
    if (e.set) for (const [prop, v] of Object.entries(e.set)) {
      (p.tracks[prop] = p.tracks[prop] || []).push({ t: +(hitT).toFixed(3), to: v, dur: e.dur != null ? e.dur : 0.8, ease: e.ease });
      p.tracks[prop].sort((a, b) => a.t - b.t);
      if (sound == null && e.sound !== null && BEDS[prop] && v > 0 && !(p.kind === "gauge" || p.kind === "thermo")) sound = e.sound || BEDS[prop];
    }
    if (e.sound && sound == null) sound = e.sound;
    if (e.shake) F.shakes.push({ t: +(hitT + 0.0).toFixed(3), amp: Math.min(6, e.shake) });
    if (e.spark) F.sparks.push({ t: +(hitT).toFixed(3), at: e.spark, seed: events.length + 3 });
    if (e.hud) { const h = e.hud; F.hud.push({ icon: h.icon || "gauge", unit: h.unit || "", from: h.from == null ? 1 : h.from, to: h.to, digits: h.digits || 0, t0: +(hitT - 0.1).toFixed(3), tFrom: +(hitT).toFixed(3), tTo: +(hitT + (e.dur || 2)).toFixed(3), t1: +(h.until != null ? Math.min(stageEnd(k), hitT + h.until) : Math.max(stageEnd(k), hitT + (e.dur || 2) + 0.9)).toFixed(3) }); }
    const bed = sound && /^(boil|steam|flow|pump|heat|pour|froth|hiss|fire)$/.test(sound);
    if (sound) { F.cues.push({ t: +(hitT).toFixed(3), type: sound, bed, part: e.part || null, prop: e.set ? Object.keys(e.set)[0] : null, g: e.gain || 1, word: i != null ? words[i].w : null, block: blk }); if (i != null) soundWords.add(i); }
    if (e.cam) { const c = e.cam === "wide" ? { ids: "all" } : typeof e.cam === "string" ? { ids: [e.cam] } : Array.isArray(e.cam) ? { ids: e.cam } : e.cam; F.cams.push(Object.assign({ t: +(t - (c.lead != null ? c.lead : 0.3)).toFixed(3), dur: c.dur || 0.75, pad: c.pad || (c.ids === "all" ? 1.12 : 1.7) }, c, { lead: undefined })); }
    events.push({ blk, k, t, i, e });
  };
  (P.stages || []).forEach((st, k) => { for (const e of st.events || []) addEvent("s" + k, k, e); });
  if (P.fact) for (const e of P.fact.events || []) addEvent("fact", (P.stages || []).length, e);
  if (P.question) for (const e of P.question.events || []) addEvent("q", (P.stages || []).length, e);
  // scenes: contiguous stages in the same place; the question keeps the last stage's place
  const placeOf = (k) => { const st = P.stages[k]; return st.place || (P.places && P.places[0] && P.places[0].id) || "main"; };
  const placeDef = (id) => (P.places || []).find((q) => q.id === id) || { id, place: id };
  (P.stages || []).forEach((st, k) => { const id = placeOf(k), last = F.scenes[F.scenes.length - 1]; if (last && last.id === id) last.t1 = stageEnd(k); else { const d = placeDef(id); F.scenes.push({ id, place: d.place || "desert", tone: d.tone || "", shift: d.shift || null, hide: d.hide || [], keep: d.keep || [], placeOpts: d.opts || null, t0: stageT[k], t1: stageEnd(k) }); } });
  const lastSc = F.scenes[F.scenes.length - 1]; if (lastSc) lastSc.t1 = dur;
  // the camera: the plan's keys, then the automatic ones: wide at each stage's start, a push on each arrival and on
  // each change the sentence is about, back out when nothing else happens for a while, a slow drift between
  const auto = [];
  F.scenes.forEach((sc, j) => auto.push({ t: sc.t0, dur: 0.01, cut: j > 0 || true, ids: (P.places && placeDef(sc.id).frame) || "all", pad: placeDef(sc.id).pad || 1.12, z: placeDef(sc.id).z, auto: 1 }));
  (P.stages || []).forEach((st, k) => { if (k === 0) { if (st.frame0) auto.push(Object.assign({ t: 0, dur: 0.01, cut: true }, st.frame0)); return; } if (st.wide !== false) auto.push({ t: stageT[k] - 0.1, dur: 0.9, ids: "all", pad: 1.12, auto: 2 }); });
  for (const ev of events) {
    const e = ev.e; if (e.cam !== undefined || !e.part || e.noCam || ev.blk === "fact" || ev.blk === "q") continue;
    const p = F.parts[e.part]; if (!p || p.cam === false) continue;
    const isIn = !!e.in, isSet = e.set && Object.keys(e.set).some((q) => q !== "value" || p.kind === "gauge" || p.kind === "thermo");
    if (!isIn && !isSet) continue;
    const ids = [e.part, ...(e.with || [])];
    // an arrival alone gets room round it (1.9); an arrival framed with what it lands on is already wide (1.25)
    auto.push({ t: +(ev.t - (isIn ? 0.55 : 0.35)).toFixed(3), dur: 0.7, ids, pad: e.pad || (p.kind === "pipe" ? 1.25 : isIn ? ((e.with || []).length ? 1.25 : 1.9) : 1.6), auto: 3 });
  }
  // merge: the plan's keys win; automatic keys closer than 1.3 s to a kept one go
  const keys = [...F.cams.map((c) => ({ ...c, plan: 1 })), ...auto].sort((a, b) => a.t - b.t || (b.plan || 0) - (a.plan || 0));
  const kept = [];
  for (const k of keys) { const prev = kept[kept.length - 1]; if (prev && k.auto && !k.cut && k.t - prev.t < 1.3) continue; if (prev && prev.auto && !prev.cut && k.plan && k.t - prev.t < 0.6) kept.pop(); kept.push(k); }
  // after a push, back out to the whole build when the next key is more than 3 s away
  const out = [];
  for (let j = 0; j < kept.length; j++) { out.push(kept[j]); const k = kept[j], nx = kept[j + 1], tEnd = nx ? nx.t : dur; if (k.ids !== "all" && !k.hold && tEnd - k.t > 3.3) out.push({ t: +(k.t + 2.1).toFixed(3), dur: 1.0, ids: "all", pad: 1.15, auto: 4 }); }
  F.cams = out.filter((k) => k.t < dur);
  // the title over frame 0, the fact card, the question
  const hook = P.hook || [[{ t: strip(title).split(" ").slice(0, 2).join(" ") }], [{ t: strip(title).split(" ").slice(2).join(" ") + "؟", y: true }]];
  F.title = { t0: 0, t1: P.hookUntil != null ? P.hookUntil : Math.min(3.2, (words.find((w) => w.end) || { t1: 2.5 }).t1 + 0.4), lines: hook };
  if (P.fact && factT0 != null) F.fact = Object.assign({}, P.fact.card || {}, { t0: factT0, t1: factT1, lines: (P.fact.card && P.fact.card.lines) || P.fact.lines || [] });
  if (P.question && qT0 != null) F.question = { t0: qT0, t1: dur + 1, lines: P.question.lines || [[{ t: strip(P.question.say) + "؟" }]] };
  if (F.question) F.cams.push({ t: qT0, dur: 0.01, cut: true, ids: P.question.frame || "all", pad: P.question.pad || 1.1, rect: P.question.rect || [0.06, 0.26, 0.94, 0.7] });
  // the fact card and the question card each land with a soft pop, so the film's end is never silent ("sound": null turns it off)
  if (F.fact && P.fact.sound !== null) F.cues.push({ t: +(F.fact.t0 + 0.05).toFixed(3), type: P.fact.sound || "pop", bed: false, part: null, prop: null, g: 1, word: null, block: "fact" });
  if (F.question && P.question.sound !== null) F.cues.push({ t: +(F.question.t0 + 0.05).toFixed(3), type: P.question.sound || "pop", bed: false, part: null, prop: null, g: 1, word: null, block: "q" });
  if (P.figure) F.figure = { look: P.figure.look || { kind: "thobe" }, scale: P.figure.scale || 1, scene: P.figure.scene || null, keys: (P.figure.keys || []).map((q) => { const blk = q.stage != null ? "s" + q.stage : q.block || "q"; const kk = q.stage != null ? q.stage : 0; const tt = q.word != null || q.at != null ? tOf(blk, q, kk).t : 0; return Object.assign({}, q, { t: +tt.toFixed(3) }); }).sort((a, b) => a.t - b.t) };
  // captions: 1-2 words a card, each on its spoken word; a card breaks at a sentence end, a comma, a long word or a
  // key word (a word a part lands on, or one the plan marks); the key word is yellow
  // the key word (yellow): the word a part arrives on, a number that a counter shows, or a word the plan marks
  const keyIdx = new Set(); for (const ev of events) if (ev.i != null && (ev.e.in || ev.e.hud || ev.e.key) && ev.e.key !== false) keyIdx.add(ev.i);
  for (const st of P.stages || []) for (const kw of st.keys || []) { const k = P.stages.indexOf(st); const i = wordAt("s" + k, kw); if (i != null) keyIdx.add(i); }
  const cards = []; let cur = [];
  const push = () => { if (cur.length) { cards.push(cur); cur = []; } };
  words.forEach((w, i) => {
    if (w.block === "fact" || w.block === "q") return;
    const long = w.n.length >= 7, key = keyIdx.has(i);
    if (cur.length && (key || long)) push();
    cur.push({ ...w, key, i });
    const next = words[i + 1];
    if (cur.length >= 2 || w.end || w.comma || key || long || !next || next.block !== w.block || next.t0 - w.t1 > 0.35) push();
  });
  push();
  F.cards = cards.map((c, j) => { const nx = cards[j + 1], last = c[c.length - 1]; const t0 = c[0].t0 - 0.04, t1 = nx ? Math.min(nx[0].t0 - 0.04, last.t1 + 0.5) : last.t1 + 0.5; return { t0: +t0.toFixed(3), t1: +Math.max(t0 + 0.25, t1).toFixed(3), words: c.map((w) => ({ w: w.w, t0: w.t0, t1: w.t1, key: w.key })) }; });
  F.stages = (P.stages || []).map((st, k) => ({ name: st.name, t0: stageT[k], t1: stageEnd(k) }));
  return { F, S, words, soundWords, first, stageT };
}

// ---------- the project page ----------
function project(dir, F, size) {
  fs.mkdirSync(path.join(dir, "assets", "kit"), { recursive: true }); fs.mkdirSync(path.join(dir, "assets", "fonts"), { recursive: true });
  for (const f of fs.readdirSync(path.join(SKILL, "kit"))) if (f.endsWith(".js")) fs.copyFileSync(path.join(SKILL, "kit", f), path.join(dir, "assets", "kit", f));
  for (const f of ["BalooBhaijaan2.ttf", "Lalezar-Regular.ttf"]) fs.copyFileSync(path.join(SKILL, "fonts", f), path.join(dir, "assets", "fonts", f));
  const [W, H] = size || [1080, 1920]; F.W = W; F.H = H;
  fs.writeFileSync(path.join(dir, "assets", "film-data.js"), "window.FILM = " + JSON.stringify(F) + ";\n");
  const dur = F.board ? F.board.length / (F.fps || 30) : F.dur;
  fs.writeFileSync(path.join(dir, "index.html"), fs.readFileSync(path.join(SKILL, "kit", "index.html"), "utf8").replace(/__W__/g, String(W)).replace(/__H__/g, String(H)).replace("__DURATION__", dur.toFixed(3)));
  fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify({ name: "khaam-tahweel-film", private: true, type: "module" }));
  fs.writeFileSync(path.join(dir, "hyperframes.json"), JSON.stringify({ entry: "index.html" }));
  fs.writeFileSync(path.join(dir, "meta.json"), JSON.stringify({ id: "khaam-tahweel-film", name: "khaam-tahweel-film" }));
}
// HyperFrames 0.8.225 sometimes captures a page a few pixels low: a strip of the sentinel colour (#ff00fe) on top
function topBand(file, times, W, H) {
  let k = 99;
  for (const t of times) {
    const g = spawnSync("ffmpeg", ["-v", "error", "-ss", Number(t).toFixed(2), "-i", file, "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], { maxBuffer: 1 << 28 });
    const b = g.stdout; if (!b || b.length < W * H * 3) return 0;
    let n = 0;
    for (let y = 0; y < 40; y++) { let mag = 0; for (let x = 0; x < W; x += 4) { const o = (y * W + x) * 3; if (b[o] > 200 && b[o + 1] < 60 && b[o + 2] > 200) mag++; } if (mag > W / 4 * 0.9) n = y + 1; else break; }
    k = Math.min(k, n);
  }
  return k === 99 ? 0 : k;
}
const unband = (k, W, H) => (k > 0 ? `crop=${W}:${H - k}:0:${k},scale=${W}:${H}:flags=lanczos,setsar=1` : "null");
function freeGB(p) { try { const s = fs.statfsSync(p); return s.bavail * s.bsize / 1e9; } catch { return null; } }
function render(dir, out, workers, sec) {
  const t = Date.now();
  rmrf(path.join(dir, out));
  // one worker by default: it streams the frames into the encoder (almost no disk) and was as fast as two
  let n = Math.min(2, +(workers || opt("workers", "1")));
  const tmp = path.join(work, "tmp"); fs.mkdirSync(tmp, { recursive: true });
  if (sec) {
    // the disk first: two workers keep every frame (about 35 MB a second of film); one needs little
    const free = freeGB(work), two = (35 * sec + 1000) / 1000, one = (2 * sec + 600) / 1000;
    if (free != null && n > 1 && free < two) { say({ ok: true, warn: `only ${free.toFixed(1)} GB free: one worker` }); n = 1; }
    if (free != null && free < one) die(`disk_full: ${free.toFixed(1)} GB free, the film needs about ${one.toFixed(1)} GB`, "disk_full");
  }
  const go = (w, soft) => { const r = run("npx", ["--yes", HF, "render", "--workers", String(w), "--output", out], { cwd: dir, shell: win, soft, env: { TMP: tmp, TEMP: tmp, TMPDIR: tmp } }); rmrf(tmp); fs.mkdirSync(tmp, { recursive: true }); return r; };
  const r = go(n, n > 1);
  if (r.status !== 0) { say({ ok: true, warn: "two workers failed: rendering again with one" }); rmrf(path.join(dir, out)); go(1, false); }
  if (!fs.existsSync(path.join(dir, out))) die("render made no file");
  return (Date.now() - t) / 1000;
}
function stillsOf(F, entries, size, outDir, names) {
  const G = JSON.parse(JSON.stringify(F)); G.board = entries;
  const dir = path.join(work, "stills-" + process.pid + "-" + Date.now()); project(dir, G, size);
  const sec = render(dir, "stills.mp4", 1);
  fs.mkdirSync(outDir, { recursive: true });
  const [W, H] = size; const k = topBand(path.join(dir, "stills.mp4"), [0], W, H);
  const files = [];
  entries.forEach((e, i) => {
    const f = path.join(outDir, (names && names[i] ? names[i] : `صورة ${DIG(i + 1)}`) + ".png");
    run("ffmpeg", ["-v", "error", "-y", "-i", "stills.mp4", "-vf", `select=eq(n\\,${i}),${unband(k, W, H)}`, "-vsync", "0", "-frames:v", "1", f], { cwd: dir });
    files.push(f);
  });
  rmrf(dir);
  return { files, seconds: sec };
}

// ---------- the sounds: made here, in code ----------
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
const noise = (n, R) => Float32Array.from({ length: n }, () => R() * 2 - 1);
const env = (t, a, d) => Math.min(1, t / a) * Math.exp(-t / d);
// hits: short, each with its own character; beds: smooth (no clicks or ticks inside), faded in from a pause
function sfx(type, seed, len) {
  const R = rng(seed || 1), N = (s) => Math.round(s * SR), out = (s) => new Float32Array(N(s));
  const metal = (f0s, dec, lowF, lowG, nz) => { const y = out(Math.max(...dec) * 5 + 0.1), n = biquad(noise(y.length, R), "bp", 3200, 1.2); for (let i = 0; i < y.length; i++) { const t = i / SR; let v = 0; f0s.forEach((f, k) => { v += Math.sin(2 * Math.PI * f * t + k) * Math.exp(-t / dec[k % dec.length]) / f0s.length; }); v += Math.sin(2 * Math.PI * (lowF - 20 * t) * t) * lowG * Math.exp(-t / 0.06); v += n[i] * (nz || 0.4) * Math.exp(-t / 0.012); y[i] = v * Math.min(1, t / 0.0015); } return y; };
  switch (type) {
    case "clank": return metal([523, 1170, 1890, 2710, 3530], [0.16, 0.1, 0.07], 120, 0.9, 0.5);
    case "heavy": { const y = metal([310, 740, 1290, 2080], [0.22, 0.14, 0.09], 70, 1.4, 0.35); const n = biquad(noise(y.length, R), "lp", 300, 0.8); for (let i = 0; i < y.length; i++) y[i] += n[i] * 1.2 * env(i / SR, 0.002, 0.09); return y; }
    case "click": { const y = out(0.18), n = biquad(noise(y.length, R), "hp", 2500, 0.8); for (let i = 0; i < y.length; i++) { const t = i / SR; y[i] = (n[i] * 0.9 * Math.exp(-t / 0.004) + Math.sin(2 * Math.PI * 1850 * t) * 0.35 * Math.exp(-t / 0.03) + Math.sin(2 * Math.PI * 3600 * t) * 0.2 * Math.exp(-t / 0.02)) * Math.min(1, t / 0.0005); } const y2 = out(0.18); const off = N(0.055); for (let i = 0; i + off < y.length; i++) y2[i + off] = y[i] * 0.55; for (let i = 0; i < y.length; i++) y[i] += y2[i]; return y; }
    case "knock": { const y = out(0.22), n = biquad(noise(y.length, R), "bp", 900, 1.4); for (let i = 0; i < y.length; i++) { const t = i / SR; y[i] = (n[i] * 1.2 + Math.sin(2 * Math.PI * 240 * t) * 0.6) * env(t, 0.001, 0.035); } return y; }
    case "glass": { const y = metal([2210, 3350, 4720], [0.35, 0.22], 400, 0.2, 0.3); for (let i = 0; i < y.length; i++) y[i] *= 0.7; return y; }
    case "thud": { const y = out(0.45), n = biquad(noise(y.length, R), "lp", 420, 0.8); for (let i = 0; i < y.length; i++) { const t = i / SR; y[i] = (Math.sin(2 * Math.PI * (82 - 30 * t) * t) * 0.9 + n[i] * 1.5) * env(t, 0.002, 0.08); } return y; }
    case "slide": { const y = out(0.4), n = biquad(noise(y.length, R), "bp", (t) => 1400 - 900 * t, 2.5); for (let i = 0; i < y.length; i++) { const t = i / SR; y[i] = n[i] * 0.8 * Math.min(1, t / 0.03) * Math.exp(-t / 0.12); } const c = sfx("click", seed + 1); for (let i = 0; i < c.length && i < y.length; i++) y[i] += c[i] * 0.8; return y; }
    case "pipe": { const y = out(0.75), n = biquad(noise(y.length, R), "bp", (t) => 600 + 1600 * t, 3); for (let i = 0; i < y.length; i++) { const t = i / SR; y[i] = (n[i] * 0.7 + Math.sin(2 * Math.PI * (300 + 500 * t) * t) * 0.12) * Math.min(1, t / 0.06) * Math.min(1, (0.75 - t) / 0.25); } return y; }
    case "weld": { const y = out(0.5), n = biquad(noise(y.length, R), "hp", 2000, 0.7), m = biquad(noise(y.length, R), "lp", 30, 0.7); for (let i = 0; i < y.length; i++) { const t = i / SR; y[i] = n[i] * (0.5 + 0.5 * Math.abs(m[i]) * 30) * 0.5 * Math.min(1, t / 0.008) * Math.exp(-t / 0.16); } return y; }
    case "pop": { const y = out(0.14); for (let i = 0; i < y.length; i++) { const t = i / SR, f = 520 + 1100 * Math.min(1, t / 0.05); y[i] = Math.sin(2 * Math.PI * f * t) * Math.exp(-t / 0.035) * 0.7 * Math.min(1, t / 0.001); } return y; }
    case "tamp": { const y = sfx("thud", seed); const n = biquad(noise(y.length, R), "bp", 1600, 4); for (let i = 0; i < y.length; i++) { const t = i / SR; y[i] = y[i] * 0.8 + n[i] * 0.35 * Math.exp(-Math.pow((t - 0.1) / 0.05, 2)); } return y; }
    case "chime": { const y = out(1.6); for (let i = 0; i < y.length; i++) { const t = i / SR; y[i] = (Math.sin(2 * Math.PI * 1318.5 * t) + 0.5 * Math.sin(2 * Math.PI * 1975.5 * t) + 0.3 * Math.sin(2 * Math.PI * 2637 * t)) * 0.3 * Math.min(1, t / 0.004) * Math.exp(-t / 0.45); } return y; }
    case "panel": return metal([196, 470, 820, 1330, 2010], [0.3, 0.18, 0.1], 60, 1.6, 0.4);
    // ---- beds: len seconds, smooth ----
    case "boil": { const y = out(len), n = biquad(biquad(noise(y.length, R), "lp", 1100, 0.7), "hp", 180, 0.7), m = biquad(noise(y.length, R), "lp", 6, 0.7); for (let i = 0; i < y.length; i++) y[i] = n[i] * (0.85 + 2.2 * Math.abs(m[i])) * 0.55; return y; }
    case "fire": { const y = out(len), n = biquad(biquad(noise(y.length, R), "lp", 500, 0.7), "hp", 60, 0.7); for (let i = 0; i < y.length; i++) y[i] = n[i] * 0.9; return y; }
    case "steam": { const y = out(len), n = biquad(biquad(noise(y.length, R), "hp", 2200, 0.7), "lp", 7000, 0.7); for (let i = 0; i < y.length; i++) y[i] = n[i] * 0.45; return y; }
    case "hiss": { const y = out(len), n = biquad(biquad(noise(y.length, R), "hp", 3000, 0.9), "lp", 9000, 0.7); for (let i = 0; i < y.length; i++) y[i] = n[i] * 0.7; return y; }
    case "flow": { const y = out(len), n = biquad(biquad(noise(y.length, R), "lp", 900, 0.7), "hp", 120, 0.7), m = biquad(noise(y.length, R), "lp", 3, 0.7); for (let i = 0; i < y.length; i++) y[i] = n[i] * (0.8 + 3 * Math.abs(m[i])) * 0.5; return y; }
    case "pump": { const y = out(len); for (let i = 0; i < y.length; i++) { const t = i / SR, f = 98 * Math.min(1, 0.55 + t / 0.5 * 0.45); let v = 0; for (let h = 1; h <= 6; h++) v += Math.sin(2 * Math.PI * f * h * t) / h; y[i] = v * 0.32 * (1 + 0.12 * Math.sin(2 * Math.PI * 9.8 * t)) + Math.sin(2 * Math.PI * 1180 * Math.min(1, 0.6 + t) * t) * 0.025; } return y; }
    case "heat": { const y = out(len), n = biquad(biquad(noise(y.length, R), "lp", 400, 0.7), "hp", 50, 0.7); for (let i = 0; i < y.length; i++) { const t = i / SR; y[i] = (n[i] * 0.8 + Math.sin(2 * Math.PI * 120 * t) * 0.06) * Math.min(1, t / 1.2); } return y; }
    case "pour": { const y = out(len), n = biquad(noise(y.length, R), "bp", (t) => 700 + 250 * Math.sin(t * 1.3), 2.2), m = biquad(noise(y.length, R), "lp", 8, 0.7); for (let i = 0; i < y.length; i++) y[i] = n[i] * (0.6 + 2 * Math.abs(m[i])) * 0.6; return y; }
    case "froth": { const y = out(len), n = biquad(biquad(noise(y.length, R), "hp", 1500, 0.8), "lp", 6500, 0.7), m = biquad(noise(y.length, R), "lp", 5, 0.7); for (let i = 0; i < y.length; i++) { const t = i / SR; y[i] = n[i] * (0.6 + 2.4 * Math.abs(m[i])) * 0.42 + Math.sin(2 * Math.PI * (900 + 300 * Math.sin(t * 2)) * t) * 0.015; } return y; }
  }
  return out(0.01);
}
// a bed lasts while its property stays on (or until the part leaves, or the scene changes)
function bedSpan(F, c) {
  const p = c.part && F.parts[c.part], sceneEnd = (F.scenes.find((s) => c.t >= s.t0 && c.t < s.t1) || { t1: F.dur }).t1, factT = F.fact ? F.fact.t0 : F.dur;
  let end = Math.min(sceneEnd, factT, F.dur);
  if (p) { if (p.out) end = Math.min(end, p.out.t + 0.3); const tr = c.prop && p.tracks[c.prop]; if (tr) { const off = tr.find((s) => s.t > c.t + 0.05 && s.to <= 0.05); if (off) end = Math.min(end, off.t + (off.dur || 0.5)); } }
  if (c.type === "hiss") end = Math.min(end, c.t + (c.len || 1.6));
  return Math.max(0.6, end - c.t);
}
// level of each cue against the others (before the effects' bus gain)
const GAIN = { clank: 0.75, heavy: 0.9, click: 0.6, knock: 0.6, glass: 0.5, thud: 0.85, slide: 0.55, pipe: 0.45, weld: 0.45, pop: 0.45, tamp: 0.7, chime: 0.35, panel: 0.85,
  boil: 0.16, fire: 0.18, steam: 0.1, hiss: 0.16, flow: 0.14, pump: 0.16, heat: 0.12, pour: 0.17, froth: 0.13 };
// placing cues: an onset lands in a pause of the voice (never inside a word); a hit about 70 ms before its word, a bed
// at the start of the nearest pause; the picture mark moves with it. Nothing is dropped.
function placeCues(F, runs) {
  const inRun = (t, pre, post) => runs.some(([a, b]) => t > a - (pre || 0.03) && t < b + (post || 0.012));
  const pauses = []; let last = 0; for (const [a, b] of runs) { if (a - last > 0.06) pauses.push([last, a]); last = b; } pauses.push([last, F.dur + 5]);
  const placed = [], moved = [];
  for (const c of F.cues) {
    let t = c.t;
    if (inRun(t)) {
      // the nearest moment in a pause with 30 ms before the next speech and 12 ms after the last
      let best = null;
      for (const [a, b] of pauses) { const lo = a + 0.012, hi = b - 0.03; if (hi < lo) continue; const q = Math.min(hi, Math.max(lo, t)); const d = Math.abs(q - t); if (!best || d < best.d) best = { q, d }; }
      if (best) { moved.push({ type: c.type, from: c.t, to: +best.q.toFixed(3) }); t = best.q; }
    }
    placed.push({ ...c, t: +t.toFixed(3), from: c.t });
  }
  // the picture follows its sound: an arrival's landing, a state change's start (a few frames at most)
  for (const c of placed) if (Math.abs(c.t - c.from) > 0.005 && c.part) { const p = F.parts[c.part]; const d = c.t - c.from; if (Math.abs(d) > 0.5) continue; if (p.in && Math.abs(p.in.t - c.from) < 0.01) p.in.t = +(p.in.t + d).toFixed(3); if (c.prop && p.tracks[c.prop]) for (const s of p.tracks[c.prop]) if (Math.abs(s.t - c.from) < 0.01) s.t = +(s.t + d).toFixed(3); }
  return { placed, moved };
}
function makeSound(F, vx, runs) {
  const len = Math.ceil(F.dur * SR), fx = new Float32Array(len);
  const { placed, moved } = placeCues(F, runs);
  const list = [];
  placed.forEach((c, n) => {
    let x;
    if (c.bed) { const L = bedSpan(F, c); x = sfx(c.type, 101 + n, L + 0.5); const fi = Math.round(0.12 * SR), fo = Math.round(0.45 * SR), end = Math.round(L * SR); for (let i = 0; i < x.length; i++) { const k = Math.min(1, i / fi) * (i > end ? Math.max(0, 1 - (i - end) / fo) : 1); x[i] *= k; } }
    else x = sfx(c.type, 11 + n);
    const g = (GAIN[c.type] || 0.5) * (c.g || 1), s0 = Math.round(c.t * SR);
    for (let i = 0; i < x.length && s0 + i < len; i++) if (s0 + i >= 0) fx[s0 + i] += x[i] * g;
    list.push({ t: c.t, type: c.type, bed: !!c.bed, word: c.word, part: c.part, moved: Math.abs(c.t - c.from) > 0.005 ? +(c.t - c.from).toFixed(3) : 0 });
  });
  return { fx, list, moved };
}
// the music: the user's file, ElevenLabs' track, or none; never dropping out, about 15 dB under the voice
function musicTrack(F) {
  if (P.music === false) return { m: null, from: "none" };
  const cands = [typeof P.music === "string" ? path.resolve(path.dirname(planFile), P.music) : null, path.join(voiceDir, "music.mp3")].filter(Boolean);
  const mf = cands.find((f) => fs.existsSync(f)); if (!mf) return { m: null, from: "none" };
  const len = Math.ceil(F.dur * SR), raw = pcmOf(mf), m = new Float32Array(len);
  // a track shorter than the film loops with a 2 s crossfade, so it never drops out
  const xf = Math.round(2 * SR); let o = 0;
  while (o < len) { for (let i = 0; i < raw.length && o + i < len; i++) { const w = o > 0 && i < xf ? i / xf : 1; m[o + i] = m[o + i] * (1 - w) + raw[i] * w; } o += Math.max(SR, raw.length - xf); }
  for (let i = 0; i < len; i++) { const t = i / SR; m[i] *= Math.min(1, t / 0.8, (F.dur - t) / 1.6); }
  return { m, from: path.basename(mf) };
}

// ---------- the board, the cover, the stills ----------
function stagePeak(F, k, u) { const s = F.stages[k]; return s.t0 + (s.t1 - s.t0) * (u == null ? 0.82 : u); }
function makeBoard() {
  const { F } = buildFilm(estimateWords);
  const entries = F.stages.map((s, k) => ({ t: (P.stages[k].board != null ? stagePeak(F, k, P.stages[k].board) : stagePeak(F, k)), label: DIG(k + 1) + "  " + s.name, captions: false, fit: { ids: "all", pad: 1.1 } }));
  if (F.fact) entries.push({ t: F.fact.t0 + 1.8, label: DIG(entries.length + 1) + "  " + "المعلومة", captions: false });
  const { files, seconds } = stillsOf(F, entries, [1080, 1920], path.join(work, "board"), null);
  const cols = Math.min(5, files.length), rows = Math.ceil(files.length / cols), sheet = path.join(path.dirname(planFile), "اللوحة.jpg");
  const inputs = files.flatMap((f) => ["-i", f]), lay = files.map((_, i) => `${(i % cols) * 360 + 14 * (i % cols + 1)}_${Math.floor(i / cols) * 640 + 14 * (Math.floor(i / cols) + 1)}`).join("|");
  const fc = files.map((_, i) => `[${i}]scale=360:640[s${i}]`).join(";") + ";" + files.map((_, i) => `[s${i}]`).join("") + `xstack=inputs=${files.length}:layout=${lay}:fill=0x1F1A17[o]`;
  run("ffmpeg", ["-v", "error", "-y", ...inputs, "-filter_complex", fc, "-map", "[o]", "-q:v", "3", sheet]);
  say({ ok: true, step: "board", stills: files.length, sheet: path.relative(proj, sheet), seconds: Math.round(seconds) });
}
function coverEntry(F, cv) {
  const t = cv.t != null ? cv.t : cv.stage != null ? stagePeak(F, cv.stage, cv.u) : (F.fact ? F.fact.t0 - 0.4 : F.dur - 0.5);
  return { t, fit: cv.fit || { ids: cv.ids || "all", pad: cv.pad || 1.05, rect: cv.rect || [0.06, 0.3, 0.94, 0.86] }, words: cv.words || [], y: cv.y != null ? cv.y : 0.12, size: cv.size, captions: false, extras: cv.extras };
}
function makeCover(F, outFile) {
  const cv = P.cover || { words: [{ t: strip(title).split(" ").slice(0, 2).join(" ") }, { t: strip(title).split(" ").slice(-2).join(" "), y: true }] };
  const { files } = stillsOf(F, [coverEntry(F, cv)], [1080, 1920], path.join(work, "cover"), ["cover"]);
  run("ffmpeg", ["-v", "error", "-y", "-i", files[0], "-q:v", "2", outFile]);
  return files[0];
}

// ---------- the film ----------
function makeFilm() {
  const T0 = Date.now();
  const vt = flag("no-voice") ? null : voiceFiles();
  if (!vt && !flag("no-voice")) die("no words yet: make the voice first (voice.mjs say, or listen.mjs for your own recording)", "no_voice");
  // pass 1 (estimated) finds the words that sound; pass 2 times them on the voice with a breath before each
  let built = buildFilm(estimateWords), vx = null, runs = [], vinfo = {};
  if (vt) {
    const r = voiceTrack(vt, built.S, built.soundWords); vx = r.x; runs = r.runs; vinfo = { inserted: r.inserted, inserted_s: r.insertedSec };
    built = buildFilm(() => r.T);
  } else {
    // no voice: speech runs are the estimated words (for the cue placement of a silent test)
    runs = built.words.map((w) => [w.t0, w.t1]);
  }
  const { F, words } = built;
  const snd = makeSound(F, vx, runs);
  F.cues = [];
  const from = +opt("from", "0"), to = opt("to") ? Math.min(F.dur, +opt("to")) : F.dur;
  fs.writeFileSync(path.join(work, "film.json"), JSON.stringify(F, null, 1));
  say({ ok: true, step: "timed", words: words.length, stages: F.stages.length, cards: F.cards.length, cues: snd.list.length, seconds: F.dur, ...vinfo });
  // the picture (the same picture as the last build is not rendered again)
  const G = JSON.parse(JSON.stringify(F)); if (from > 0 || to < F.dur) { G.board = []; for (let t = from; t < to - 1e-6; t += 1 / 30) G.board.push({ t: +t.toFixed(4), plain: true }); }
  const dir = path.join(work, "film");
  const key = createHash("sha1").update(JSON.stringify(G)).update(fs.readdirSync(path.join(SKILL, "kit")).sort().map((f) => fs.readFileSync(path.join(SKILL, "kit", f), "utf8")).join("\n")).digest("hex");
  let rsec = 0;
  if (fs.existsSync(path.join(dir, "video.mp4")) && fs.existsSync(path.join(dir, "render.key")) && fs.readFileSync(path.join(dir, "render.key"), "utf8") === key && !flag("render")) say({ ok: true, step: "picture unchanged, render skipped" });
  else { rmrf(dir); project(dir, G, [1080, 1920]); rsec = render(dir, "video.mp4", null, to - from); fs.writeFileSync(path.join(dir, "render.key"), key); }
  say({ ok: true, step: "rendered", seconds: Math.round(rsec), frames: Math.round((to - from) * 30) });
  // the sound: effects, music, voice -> one mix at -14 LUFS, true peak under -1 dBTP
  const len = Math.ceil(F.dur * SR);
  writeWav(path.join(work, "stem-fx.wav"), snd.fx);
  const voice = new Float32Array(len); if (vx) voice.set(vx.subarray(0, Math.min(len, vx.length)));
  writeWav(path.join(work, "stem-voice.wav"), voice);
  const mus = musicTrack(F); if (mus.m) writeWav(path.join(work, "stem-music.wav"), mus.m);
  const Lv = vx ? loudness(path.join(work, "stem-voice.wav")).I : -20, Lm = mus.m ? loudness(path.join(work, "stem-music.wav")).I : null;
  const musicDb = mus.m && Lm != null ? (Lv - 15 + (P.musicDb || 0)) - Lm : 0, fxDb = (P.fxDb != null ? P.fxDb : -5) + (vx ? 0 : -6);
  const inputs = ["-i", "stem-voice.wav", "-i", "stem-fx.wav"].concat(mus.m ? ["-i", "stem-music.wav"] : []);
  const graph = `[0]anull[v];[1]volume=${fxDb}dB[s]` + (mus.m ? `;[2]volume=${musicDb.toFixed(2)}dB[m];[v][s][m]amix=inputs=3:normalize=0:duration=longest[o]` : `;[v][s]amix=inputs=2:normalize=0:duration=longest[o]`);
  run("ffmpeg", ["-v", "error", "-y", ...inputs, "-filter_complex", graph, "-map", "[o]", "-t", String(F.dur), "-ar", String(SR), "mix.wav"], { cwd: work });
  const L1 = loudness(path.join(work, "mix.wav")); let gain = -14 - (L1.I || -20), L2 = null;
  for (const lim of [0.84, 0.79, 0.74]) {
    for (let pass = 0; pass < 6; pass++) {
      run("ffmpeg", ["-v", "error", "-y", "-i", "mix.wav", "-af", `aresample=192000,volume=${gain.toFixed(2)}dB,alimiter=limit=${lim}:attack=4:release=60:level=0,aresample=48000`, "final.wav"], { cwd: work });
      L2 = loudness(path.join(work, "final.wav")); if (L2.I == null || Math.abs(L2.I + 14) <= 0.25) break; gain += -14 - L2.I;
    }
    if (L2.peak == null || L2.peak <= -1) break;
  }
  // stems at the final levels, for the in-word check, and the timeline it reads
  run("ffmpeg", ["-v", "error", "-y", "-i", "stem-fx.wav", "-af", `volume=${(fxDb + gain).toFixed(2)}dB`, "stem-fx-mix.wav"], { cwd: work });
  run("ffmpeg", ["-v", "error", "-y", "-i", "stem-voice.wav", "-af", `volume=${gain.toFixed(2)}dB`, "stem-voice-mix.wav"], { cwd: work });
  fs.writeFileSync(path.join(work, "timeline.json"), JSON.stringify({ words: { film: words.map((w) => ({ s: w.t0, e: w.t1, w: w.w })) } }));
  // deliver
  const out = path.join(proj, "جاهز", safe(title)); fs.mkdirSync(path.join(out, "فحص"), { recursive: true });
  const partial = from > 0 || to < F.dur, mp4 = path.join(out, safe(title) + (partial ? ` (تجربة ${DIG(Math.round(from))} إلى ${DIG(Math.round(to))})` : "") + ".mp4");
  const vk = topBand(path.join(dir, "video.mp4"), [Math.min(1, (to - from) * 0.2), (to - from) * 0.5, (to - from) * 0.8], 1080, 1920);
  const vcodec = vk > 0 ? ["-vf", unband(vk, 1080, 1920), "-c:v", "libx264", "-preset", "medium", "-crf", "16", "-pix_fmt", "yuv420p", "-r", "30"] : ["-c:v", "copy"];
  const aIn = partial ? ["-ss", String(from), "-t", String(to - from), "-i", path.join(work, "final.wav")] : ["-i", path.join(work, "final.wav")];
  run("ffmpeg", ["-v", "error", "-y", "-i", path.join(dir, "video.mp4"), ...aIn, "-map", "0:v", "-map", "1:a", ...vcodec, "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", "-shortest", mp4]);
  let cover = null;
  if (!partial && !flag("no-cover")) { const cf = path.join(out, "الغلاف.jpg"); makeCover(F, cf); cover = path.relative(proj, cf); }
  if (!partial) {
    fs.writeFileSync(path.join(out, "العنوان.txt"), title + "\n");
    const desc = (P.description || [title]).concat(P.fact && P.fact.text ? ["", P.fact.text] : []);
    fs.writeFileSync(path.join(out, "الوصف.txt"), desc.join("\n").trim() + "\n");
    fs.writeFileSync(path.join(out, "سؤال التعليقات.txt"), (P.pinned || (P.question && P.question.say) || "") + "\n");
  }
  // checks: a 1-fps sheet, blank frames, the frame's edges, loudness, the cues against the words
  const n = Math.ceil(to - from), cols = 10, rows = Math.ceil(n / cols), sheet = path.join(out, "فحص", partial ? "ورقة التجربة.jpg" : "ورقة كل ثانية.jpg");
  run("ffmpeg", ["-v", "error", "-y", "-i", mp4, "-vf", `fps=1,scale=216:384,tile=${cols}x${rows}:padding=6:margin=6:color=0x222222`, "-frames:v", "1", "-q:v", "3", sheet]);
  const bd = run("ffmpeg", ["-hide_banner", "-nostats", "-i", mp4, "-vf", "blackdetect=d=0.05:pix_th=0.06", "-an", "-f", "null", "-"], { soft: true });
  const blanks = ((bd.stderr || "").match(/black_start:[\d.]+/g) || []).length;
  const edges = edgeCheck(mp4, to - from);
  const pr = run("ffprobe", ["-v", "error", "-show_entries", "format=duration:stream=width,height,r_frame_rate", "-of", "json", mp4]); const info = JSON.parse(pr.stdout);
  const v = info.streams.find((s) => s.width);
  const onsets = snd.list.filter((c) => c.t >= from && c.t < to).map((c) => c.t).sort((a, b) => a - b);
  let longest = 0, prevT = from; for (const t of onsets.concat([to])) { longest = Math.max(longest, t - prevT); prevT = t; }
  const inWord = snd.list.filter((c) => runs.some(([a, b]) => c.t > a + 0.005 && c.t < b - 0.005)).length;
  const report = { title, seconds: +(+info.format.duration).toFixed(2), size: `${v.width}x${v.height}`, fps: v.r_frame_rate, blank_frames: blanks, edge_band: vk, bare_edges: edges, lufs: L2.I, peak_dbfs: L2.peak,
    words: words.length, wps: words.length ? +(words.length / Math.max(0.1, words[words.length - 1].t1 - words[0].t0)).toFixed(2) : 0, stages: F.stages.length, cards: F.cards.length, music: mus.from,
    cues: snd.list.length, cues_moved: snd.moved.length, cues_in_words: inWord, longest_without_cue_s: +longest.toFixed(2), render_seconds: Math.round(rsec), build_minutes: +((Date.now() - T0) / 60000).toFixed(1), ...vinfo };
  fs.writeFileSync(path.join(out, "فحص", "تقرير.json"), JSON.stringify(report, null, 1));
  fs.writeFileSync(path.join(work, "cues.json"), JSON.stringify({ cues: snd.list, moved: snd.moved, runs: runs.map(([a, b]) => [+a.toFixed(3), +b.toFixed(3)]), stages: F.stages, words: words.map((w) => ({ w: w.w, t0: w.t0, t1: w.t1 })) }, null, 1));
  say({ ok: true, step: "delivered", folder: path.relative(proj, out), cover, ...report });
}
function edgeCheck(mp4, dur) {
  let bad = 0;
  for (const t of [0.2, dur * 0.25, dur * 0.5, dur * 0.75, Math.max(0, dur - 0.3)]) {
    const g = spawnSync("ffmpeg", ["-v", "error", "-ss", t.toFixed(2), "-i", mp4, "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], { maxBuffer: 1 << 28 });
    const b = g.stdout; if (!b || b.length < 1080 * 1920 * 3) continue;
    const px = (x, y) => { const o = (y * 1080 + x) * 3; return b[o] > 200 && b[o + 1] < 70 && b[o + 2] > 200; };
    for (let x = 0; x < 1080; x += 8) { if (px(x, 2)) bad++; if (px(x, 1917)) bad++; } for (let y = 0; y < 1920; y += 8) { if (px(2, y)) bad++; if (px(1077, y)) bad++; }
  }
  return bad;
}
// a 16:9 film that joins several 9:16 films: each in the middle, its own picture blurred behind it
function compile() {
  const films = args.slice(1).filter((a) => !a.startsWith("--") && /\.mp4$/i.test(a)).map((f) => path.resolve(f));
  if (films.length < 1) die("give the films to join");
  const outF = path.resolve(opt("out", path.join(proj, "جاهز", "تجميعة.mp4")));
  const inputs = films.flatMap((f) => ["-i", f]);
  const fc = films.map((_, i) => `[${i}:v]split[a${i}][b${i}];[a${i}]scale=1920:1080:force_original_aspect_ratio=increase,crop=1920:1080,boxblur=28:2,eq=brightness=-0.12[bg${i}];[b${i}]scale=-2:1080[fg${i}];[bg${i}][fg${i}]overlay=(W-w)/2:0,setsar=1,fps=30[v${i}]`).join(";") + ";" + films.map((_, i) => `[v${i}][${i}:a]`).join("") + `concat=n=${films.length}:v=1:a=1[v][a]`;
  run("ffmpeg", ["-v", "error", "-y", ...inputs, "-filter_complex", fc, "-map", "[v]", "-map", "[a]", "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", outF]);
  say({ ok: true, step: "compiled", file: path.relative(proj, outF), films: films.length });
}

if (cmd === "board") makeBoard();
else if (cmd === "film") makeFilm();
else if (cmd === "time") {
  const vt = voiceFiles(); let b = buildFilm(estimateWords);
  if (vt && !flag("estimate")) { const r = voiceTrack(vt, b.S, b.soundWords); b = buildFilm(() => r.T); }
  fs.writeFileSync(path.join(work, "film-plan.json"), JSON.stringify(b.F, null, 1));
  say({ ok: true, seconds: b.F.dur, voice: !!vt, words: b.words.length, stages: b.F.stages.map((s, k) => ({ k: k + 1, name: s.name, t0: +s.t0.toFixed(2), t1: +s.t1.toFixed(2) })), cues: b.F.cues.length, cards: b.F.cards.length });
}
else {
  const f = path.join(work, "film.json"), F = fs.existsSync(f) && !flag("plan") ? JSON.parse(fs.readFileSync(f, "utf8")) : buildFilm(estimateWords).F;
  if (cmd === "cover") { const out = path.join(proj, "جاهز", safe(title)); fs.mkdirSync(out, { recursive: true }); makeCover(F, path.join(out, "الغلاف.jpg")); say({ ok: true, step: "cover", file: path.relative(proj, path.join(out, "الغلاف.jpg")) }); }
  else if (cmd === "stills") {
    const size = (opt("size", "1080x1920")).split("x").map(Number), names = opt("names") ? opt("names").split(",") : null;
    const extra = opt("entries") ? JSON.parse(fs.readFileSync(path.resolve(opt("entries")), "utf8")) : null;
    const entries = extra || opt("times").split(",").map((x) => ({ t: +x, captions: flag("captions") }));
    const r = stillsOf(F, entries, size, path.resolve(opt("out", path.join(proj, "جاهز", safe(title), "صور"))), names);
    say({ ok: true, step: "stills", files: r.files.map((f2) => path.relative(proj, f2)), seconds: Math.round(r.seconds) });
  }
}
/* English footer: the build of «تحويل خام» — board (one still per stage and the fact card), film (the narrator's words
 * timed on the voice's own envelope, a breath before every word a part lands on, every part sound made in code and
 * placed in a pause with its picture, 1080x1920 30 fps HyperFrames with one worker, light music 15 dB under the voice
 * that never drops out, -14 LUFS), the cover with two or three huge outlined words, title, description, pinned
 * question, checks (sheet, blank frames, edges, loudness, cue count and the longest stretch without one), stills, and
 * a 16:9 compilation of several films. */
