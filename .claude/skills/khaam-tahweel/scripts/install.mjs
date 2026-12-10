#!/usr/bin/env node
/* «تحويل خام» — install check. Runs in the user's project folder (Windows or Mac).
 *   node install.mjs                 -> checks Node, ffmpeg, the render browser and the free disk, makes the folders,
 *                                       prints one JSON report (the skill turns it into Arabic for the user)
 *   node install.mjs --fix ffmpeg    -> installs ffmpeg (winget on Windows, Homebrew on Mac) — only after the user said yes
 *   node install.mjs --fix browser   -> downloads the render browser (HyperFrames' Chrome) — only after the user said yes
 * Folders: مشاريع (one folder per film: its plan, its board, the voices to hear), جاهز (finished videos), and the
 * hidden work folder .tahweel (renders, timings, sounds; hidden on Windows so the user never sees English names).
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const HF = "hyperframes@0.8.225";
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf("--" + k); return i >= 0 && i + 1 < args.length ? args[i + 1] : d; };
const proj = path.resolve(opt("project", process.cwd()));
const win = process.platform === "win32", mac = process.platform === "darwin";
const env = { ...process.env, HYPERFRAMES_NO_TELEMETRY: "1", HYPERFRAMES_SKIP_SKILLS: "1" };
// on Windows npx/winget are .cmd shims: run them as one command line (our arguments never hold spaces)
const sh = (cmd, a, o = {}) => win
  ? spawnSync([cmd, ...a].join(" "), { encoding: "utf8", shell: true, env, timeout: o.timeout || 600000, stdio: o.inherit ? "inherit" : "pipe" })
  : spawnSync(cmd, a, { encoding: "utf8", env, timeout: o.timeout || 600000, stdio: o.inherit ? "inherit" : "pipe" });
const has = (cmd) => { const r = sh(cmd, ["-version"]); return r.status === 0 ? (r.stdout || "").split(/\r?\n/)[0] : null; };

function checkBrowser() {
  const r = sh("npx", ["--yes", HF, "browser", "path"], { timeout: 300000 });
  const p = (r.stdout || "").trim().split(/\r?\n/).pop();
  return p && fs.existsSync(p) ? p : null;
}
function fix(what) {
  if (what === "browser") { const r = sh("npx", ["--yes", HF, "browser", "ensure"], { inherit: true, timeout: 900000 }); return r.status === 0; }
  if (what === "ffmpeg") {
    if (win) return sh("winget", ["install", "--id", "Gyan.FFmpeg", "-e", "--accept-source-agreements", "--accept-package-agreements"], { inherit: true, timeout: 900000 }).status === 0;
    if (mac) return sh("brew", ["install", "ffmpeg"], { inherit: true, timeout: 1800000 }).status === 0;
  }
  return false;
}
function freeGB(p) { try { const s = fs.statfsSync(p); return +(s.bavail * s.bsize / 1e9).toFixed(1); } catch { return null; } }

const fixArg = opt("fix");
if (fixArg) { const ok = fix(fixArg); console.log(JSON.stringify({ fixed: fixArg, ok, note: fixArg === "ffmpeg" && win ? "close and reopen the app (or the terminal) so the new ffmpeg is on PATH" : null })); process.exit(ok ? 0 : 1); }

const node = { ok: Number(process.versions.node.split(".")[0]) >= 18, version: process.versions.node };
const ff = has("ffmpeg"), fp = has("ffprobe");
const browser = checkBrowser();
const folders = ["مشاريع", "جاهز"];
const made = [];
for (const f of folders) { const p = path.join(proj, f); if (!fs.existsSync(p)) { fs.mkdirSync(p, { recursive: true }); made.push(f); } }
const work = path.join(proj, ".tahweel"); fs.mkdirSync(work, { recursive: true }); if (win) spawnSync("attrib", ["+h", work]);
const missing = [];
if (!node.ok) missing.push("node");
if (!ff || !fp) missing.push("ffmpeg");
if (!browser) missing.push("browser");
const howto = {
  node: win ? "winget install OpenJS.NodeJS.LTS" : mac ? "brew install node" : "https://nodejs.org",
  ffmpeg: win ? "winget install --id Gyan.FFmpeg -e" : mac ? "brew install ffmpeg" : "your package manager",
  browser: `npx --yes ${HF} browser ensure`,
};
// a short film (90 s) needs about 35 MB a second of free space while it renders, plus 1 GB
const free = freeGB(proj), need90 = +((2 * 90 + 600) / 1000).toFixed(1);   // one worker: about 2 MB a second of film plus 0.6 GB
console.log(JSON.stringify({
  platform: process.platform, project: proj,
  node, ffmpeg: { ok: !!(ff && fp), version: ff ? (ff.replace(/^ffmpeg version\s*/, "").split(" ")[0].match(/^n?(\d+(?:\.\d+)*)/) || [, ff.replace(/^ffmpeg version\s*/, "").split(" ")[0]])[1] : null },
  browser: { ok: !!browser }, folders, made, missing, fix: Object.fromEntries(missing.map((m) => [m, howto[m]])),
  disk: { free_gb: free, need_gb_for_90s: need90, ok: free == null ? null : free >= need90 },
}, null, 1));
/* English footer: the install check of «تحويل خام» — checks Node 18+, ffmpeg/ffprobe, the Chrome that HyperFrames
 * renders with and the free disk, installs a missing program only when asked (--fix, after the user agreed), and makes
 * the folders مشاريع (one folder per film) and جاهز (finished videos) plus the hidden work folder .tahweel. */
