/* «تحويل خام» — core: maths, easing, a seeded random, the fixed palette, the 2D camera with parallax layers, outlined
 * shapes, the paper grain and Arabic text helpers. Everything is a pure function of what it is given: nothing reads the
 * wall clock, so any frame can be drawn at any time, in any order, by any worker.
 * The frame is 1080x1920 (9:16) for films; stills may be any size (the camera fits the frame it is given).
 */
(function () {
  "use strict";
  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  const lerp = (a, b, u) => a + (b - a) * u;
  const smooth = (u) => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };
  const smoother = (u) => { u = clamp(u, 0, 1); return u * u * u * (u * (u * 6 - 15) + 10); };
  const easeOut = (u) => { u = clamp(u, 0, 1); return 1 - Math.pow(1 - u, 3); };
  const easeOut5 = (u) => { u = clamp(u, 0, 1); return 1 - Math.pow(1 - u, 5); };
  const easeIn = (u) => { u = clamp(u, 0, 1); return u * u * u; };
  const easeIn2 = (u) => { u = clamp(u, 0, 1); return u * u; };
  const easeInOut = (u) => { u = clamp(u, 0, 1); return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2; };
  const backOut = (u, s) => { u = clamp(u, 0, 1); s = s == null ? 1.5 : s; const c = s + 1; return 1 + c * Math.pow(u - 1, 3) + s * Math.pow(u - 1, 2); };
  // a landing: falls with gravity for the first part, then one soft damped bounce (arrive fast, land soft)
  function dropY(u, h, split) {
    split = split || 0.62; u = clamp(u, 0, 1);
    if (u < split) { const a = u / split; return -h * (1 - a * a); }
    const b = (u - split) / (1 - split);
    return -h * 0.07 * Math.sin(Math.PI * b) * Math.exp(-2.2 * b);
  }
  // a squash at the moment of landing: 1 -> 0.9 -> 1 (y) over the bounce part of a drop
  function squashOf(u, split) { split = split || 0.62; if (u < split || u >= 1) return 0; const b = (u - split) / (1 - split); return Math.sin(Math.PI * Math.min(1, b * 2.2)) * Math.exp(-3 * b); }
  const D2R = Math.PI / 180;

  // a small seeded random (mulberry32) and a stable hash
  function rng(seed) { let a = (seed >>> 0) || 1; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function hash(...n) { let h = 2166136261 >>> 0; for (const v of n) { h ^= (Math.round(v * 1000) * 2654435761) >>> 0; h = Math.imul(h, 16777619) >>> 0; h ^= h >>> 13; } return (h >>> 0) / 4294967296; }
  // smooth value noise in 1D (for flames, shimmer, swirl): seeded, continuous
  function noise1(x, seed) { const i = Math.floor(x), f = x - i, a = hash(i, seed || 0), b = hash(i + 1, seed || 0), u = f * f * (3 - 2 * f); return a + (b - a) * u; }

  // ---------- colour ----------
  function rgb(hex) {
    let h = String(hex).replace("#", ""); if (h.length === 3) h = h.split("").map((c) => c + c).join("");
    const n = parseInt(h.slice(0, 6), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  const toHex = (r, g, b) => "#" + [r, g, b].map((v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, "0")).join("");
  function shade(hex, k) { const [r, g, b] = rgb(hex); return k >= 1 ? toHex(r + (255 - r) * (k - 1), g + (255 - g) * (k - 1), b + (255 - b) * (k - 1)) : toHex(r * k, g * k, b * k); }
  function mix(a, b, u) { const A = rgb(a), B = rgb(b); return toHex(lerp(A[0], B[0], u), lerp(A[1], B[1], u), lerp(A[2], B[2], u)); }
  // the time of day tints every fill a little (night, sunset); C(hex) is what every fill goes through
  const TONES = { night: ["#1B2448", 0.42], sunset: ["#E9844E", 0.14], dusk: ["#3A2E5E", 0.25] };
  const S = { tone: "", lw: 1, FZ: 0 };
  const cache = new Map();
  function C(hex) {
    if (!S.tone) return hex;
    const key = hex + S.tone; let v = cache.get(key);
    if (!v) { const t = TONES[S.tone]; v = t ? mix(hex, t[0], t[1]) : hex; cache.set(key, v); }
    return v;
  }
  function CA(hex, a) { const [r, g, b] = rgb(C(hex)); return `rgba(${r},${g},${b},${a})`; }
  const INK = "#1F1A17";                              // the warm near-black outline of everything
  // the fixed palette: one light step per material (a lighter face and a darker side)
  const PAL = {
    sky: ["#9FD0EE", "#DDF0FA"], sand: ["#E9C58E", "#D4A565"], steel: ["#A7B0B8", "#7B858E"], dark: ["#4D555C", "#3A4046"],
    copper: ["#CF7A3E", "#A85E2C"], brass: ["#DDAA3F", "#B8862A"], red: ["#D9493A", "#B23629"], water: "#4FA6DC",
    steam: "#F5F2EC", heat: ["#F2902A", "#FFD166"], coffee: "#5A3420", crema: "#C68A4E", wood: ["#B07A4A", "#8C5D35"],
    glass: "#CFE9F4", milk: "#F4EEE2", coal: ["#3B3330", "#2A2421"], white: ["#F4F1EA", "#D9D4CA"], black: ["#3A3633", "#2A2725"],
    green: ["#5DA463", "#457D4B"], blue: ["#3E7FC1", "#2F6399"], yellow: ["#F2C230", "#CF9F17"],
  };
  // a material by name -> [face, side]; a hex is taken as the face and its side made darker
  function mat(m) { if (!m) return PAL.steel; if (Array.isArray(m)) return m; if (PAL[m] && Array.isArray(PAL[m])) return PAL[m]; if (/^#/.test(m)) return [m, shade(m, 0.8)]; return PAL.steel; }

  // ---------- the camera ----------
  // cam = {x, y, z}: the world point (x, y) of the actors' plane (depth 1) sits at the frame's anchor (W/2, H*AY),
  // z pixels per world unit. A layer of depth d (0 sky ... 1 the machine ... 1.2 foreground) moves d times as much.
  const AY = 0.46;
  const zOf = (cam, d) => 1 + (cam.z - 1) * d;
  function layer(ctx, cam, d, view) {
    const z = cam.z * (d === 1 ? 1 : zOf(cam, d) / cam.z), sh = cam.shake || [0, 0];
    const ax = view.W / 2 + sh[0] * d, ay = view.H * AY + sh[1] * d;
    ctx.setTransform(z, 0, 0, z, ax - cam.x * d * z, ay - cam.y * d * z);
    // the world box this layer shows (for drawing only what is seen, and covering the frame's edges)
    return { d, z, x0: cam.x * d - ax / z, x1: cam.x * d + (view.W - ax) / z, y0: cam.y * d - ay / z, y1: cam.y * d + (view.H - ay) / z };
  }
  function toScreen(cam, view, wx, wy) { return [view.W / 2 + (wx - cam.x) * cam.z, view.H * AY + (wy - cam.y) * cam.z]; }
  function fromScreen(cam, view, sx, sy) { return [(sx - view.W / 2) / cam.z + cam.x, (sy - view.H * AY) / cam.z + cam.y]; }

  // ---------- drawing helpers (outline widths follow S.lw, set per frame so a push-in never turns lines into slabs) ----------
  const lw = (n) => n * S.lw;
  function path(ctx, pts, close) { ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]); if (close) ctx.closePath(); }
  function rrect(ctx, x, y, w, h, r) { r = Math.max(0, Math.min(r, w / 2, h / 2)); ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  function fillInk(ctx, fill, w) { if (fill) { ctx.fillStyle = C(fill); ctx.fill(); } if (w) { ctx.lineWidth = lw(w); ctx.strokeStyle = C(INK); ctx.lineJoin = "round"; ctx.lineCap = "round"; ctx.stroke(); } }
  function box(ctx, x, y, w, h, fill, lwid, r) { if (r) rrect(ctx, x, y, w, h, r); else { ctx.beginPath(); ctx.rect(x, y, w, h); } fillInk(ctx, fill, lwid); }
  function circle(ctx, x, y, r, fill, lwid) { ctx.beginPath(); ctx.arc(x, y, Math.max(0.1, r), 0, Math.PI * 2); fillInk(ctx, fill, lwid); }
  function ellipse(ctx, x, y, rx, ry, rot, fill, lwid) { ctx.beginPath(); ctx.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rot || 0, 0, Math.PI * 2); fillInk(ctx, fill, lwid); }
  function line(ctx, pts, w, col) { ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]); ctx.lineWidth = lw(w); ctx.strokeStyle = C(col || INK); ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.stroke(); }
  // a limb (used by the people): an outlined round-capped polyline
  function limb(ctx, pts, w, fill, lwid) {
    ctx.lineJoin = "round"; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.strokeStyle = C(INK); ctx.lineWidth = w + 2 * lw(lwid); ctx.stroke(); ctx.strokeStyle = C(fill); ctx.lineWidth = w; ctx.stroke();
  }
  // a thick tube along a path: ink, body, a light stripe on top (pipes, hoses, wands)
  function tube(ctx, pts, r, face, side, w) {
    ctx.lineJoin = "round"; ctx.lineCap = "round";
    const go = () => { ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]); };
    go(); ctx.strokeStyle = C(INK); ctx.lineWidth = 2 * r + 2 * lw(w == null ? 5 : w); ctx.stroke();
    go(); ctx.strokeStyle = C(side || face); ctx.lineWidth = 2 * r; ctx.stroke();
    go(); ctx.strokeStyle = C(face); ctx.lineWidth = 2 * r * 0.55; ctx.stroke();
  }
  // hatching inside the current path (a cut edge): diagonal lines, clipped
  function hatch(ctx, x0, y0, x1, y1, gap, col, wid) {
    ctx.save(); ctx.clip();
    ctx.beginPath(); for (let x = x0 - (y1 - y0); x < x1; x += gap) { ctx.moveTo(x, y1); ctx.lineTo(x + (y1 - y0), y0); }
    ctx.lineWidth = lw(wid || 2.5); ctx.strokeStyle = C(col || INK); ctx.stroke(); ctx.restore();
  }

  // ---------- paper grain: one seeded tile, laid over the frame at 3% ----------
  let grain = null;
  function grainTile() {
    if (grain) return grain;
    const c = document.createElement("canvas"); c.width = c.height = 256; const g = c.getContext("2d"), im = g.createImageData(256, 256), R = rng(77);
    for (let i = 0; i < 256 * 256; i++) { const v = 128 + (R() - 0.5) * 80 + (R() - 0.5) * 36; im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v; im.data[i * 4 + 3] = 255; }
    g.putImageData(im, 0, 0); grain = c; return c;
  }
  function paper(ctx, view, strength) {
    const g = grainTile(); ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = strength == null ? 0.03 : strength; ctx.globalCompositeOperation = "overlay";
    ctx.fillStyle = ctx.createPattern(g, "repeat"); ctx.fillRect(0, 0, view.W, view.H); ctx.restore();
  }

  // ---------- Arabic text ----------
  const AR_DIGITS = (s) => String(s).replace(/\d/g, (d) => "٠١٢٣٤٥٦٧٨٩"[d]);
  const HARAKAT = /[ً-ْٰ]/g;
  const screenText = (s, keepQ) => String(s || "").replace(/\[[^\]]*\]/g, "").replace(HARAKAT, "").replace(keepQ ? /[،؛.,:!…"«»]/g : /[،؛؟.,:!?…"«»]/g, "").replace(/\s+/g, " ").trim();
  // outlined heavy text (captions, cards, covers): a dark stroke under a fill, right to left
  function inkText(ctx, text, x, y, size, fill, opts) {
    opts = opts || {};
    ctx.save(); ctx.direction = "rtl"; ctx.textAlign = opts.align || "center"; ctx.textBaseline = "middle";
    ctx.font = `${opts.weight || ""} ${size}px ${opts.font || '"Lalezar"'}`.trim();
    ctx.lineJoin = "round"; ctx.miterLimit = 2;
    if (opts.shadow !== false) { ctx.fillStyle = "rgba(20,14,10,0.35)"; ctx.fillText(text, x + size * 0.03, y + size * 0.07); }
    ctx.strokeStyle = opts.stroke || INK; ctx.lineWidth = size * (opts.strokeK || 0.16); ctx.strokeText(text, x, y);
    ctx.fillStyle = fill; ctx.fillText(text, x, y); ctx.restore();
  }

  window.K = { clamp, lerp, smooth, smoother, easeOut, easeOut5, easeIn, easeIn2, easeInOut, backOut, dropY, squashOf, D2R, rng, hash, noise1,
    rgb, toHex, shade, mix, C, CA, S, INK, PAL, mat, AY, layer, toScreen, fromScreen, zOf, lw, path, rrect, fillInk, box, circle, ellipse,
    line, limb, tube, hatch, paper, AR_DIGITS, screenText, inkText, W: 1080, H: 1920 };
})();
/* English footer: core helpers of the free skill «تحويل خام» (2D canvas engine, 9:16): easing and drops with a soft
 * bounce, seeded random and noise, the fixed palette (one light step per material) with a time-of-day tint, the
 * parallax camera fitted to any frame, outlined shapes, tubes and hatching, a 3% paper grain, outlined Arabic text. */
