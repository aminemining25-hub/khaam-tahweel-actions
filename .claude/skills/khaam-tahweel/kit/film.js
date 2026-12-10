/* «تحويل خام» — the film: draws any frame of a build-up film from window.FILM (made by scripts/build.mjs).
 *   Film.mount(canvas)    once, after the fonts are ready (resolves the camera keys into framings)
 *   Film.renderAt(t)      draws the frame at film time t
 *   Film.boardEntry(e)    a still: {t, fit:{ids|"all", rect}, cam, captions, words, extras:[{id, t, dx, dy}]}
 * FILM: {fps, W, H, dur, scenes:[{place, t0, t1, tone, shift:{id:[dx,dy]}, hide:[ids]}], parts:{id: part},
 *        cams:[{t, dur, ids|all, pad, z, cut, ease}], cards:[{t0, t1, words:[{w, t0, t1, key}]}], hud:[...],
 *        title:{t0, t1, lines}, fact:{t0, t1, ...}, question:{t0, t1, lines}, shakes:[{t, amp}], sparks:[{t, at}],
 *        figure:{look, keys:[{t, x, y, pose, expr, dir}], scene}}
 * A part: {kind, x, y, z, ...look, in:{t, move, dur, from}, out:{t, move, dur}, moves:[{t, dur, to:[x, y]}],
 *          tracks:{prop:[{t, to, dur, ease}]}, init:{prop: value}}
 * Every frame is a function of t only: no wall clock, no unseeded random.
 */
(function () {
  "use strict";
  const K = window.K, { clamp, lerp, smooth, easeOut, easeOut5, easeInOut, easeIn2, backOut, dropY, squashOf, PAL, C, CA, INK, rng, hash, layer, inkText, AR_DIGITS, rrect, fillInk, circle, box, line } = K;
  let F = null, ctx = null, view = { W: 1080, H: 1920 }, CAMS = [];

  // ---------- part state at time t ----------
  const PRE = { drop: 0.34, slide: 0.36, screw: 0.62, draw: 0.7, weld: 0.18, pop: 0.16, swing: 0.5, rise: 0.4, fade: 0.3, lower: 0.5, none: 0 };
  const POST = { drop: 0.26, slide: 0.18, screw: 0.08, draw: 0.05, weld: 0.1, pop: 0.18, swing: 0.25, rise: 0.15, fade: 0.05, lower: 0.12, none: 0 };
  function present(p, t) { if (p.in && t < p.in.t - (p.in.pre != null ? p.in.pre : PRE[p.in.move || "drop"])) return false; if (p.out && t > p.out.t + (p.out.dur || 0.35)) return false; return true; }
  function sceneAt(t) { const s = F.scenes; for (let i = 0; i < s.length; i++) if (t < s[i].t1 || i === s.length - 1) return s[i]; return s[s.length - 1]; }
  function valueOf(p, prop, t, def) {
    let v = p.init && p.init[prop] != null ? p.init[prop] : def;
    const tr = p.tracks && p.tracks[prop]; if (!tr) return v;
    for (const seg of tr) {
      if (t <= seg.t) break;
      const u = seg.dur > 0 ? clamp((t - seg.t) / seg.dur, 0, 1) : 1, e = seg.ease === "linear" ? u : seg.ease === "out" ? easeOut(u) : seg.ease === "back" ? backOut(u, 1.2) : easeInOut(u);
      v = lerp(v, seg.to, e);
    }
    return v;
  }
  const PROPS = { level: null, heat: null, boil: 0, steam: 0, flow: 0, value: 0, spin: 0, run: null, open: null, pour: 0, froth: 0, press: 0, close: null, angle: null, hiss: 0, plug: 0, lidOff: 0, turn: 0, live: 0, wet: 0, on: 0, draw: null };
  function stateOf(p, t) {
    const s = { t };
    for (const k in PROPS) { const v = valueOf(p, k, t, PROPS[k]); if (v != null) s[k] = v; }
    // a screw cap turns while it goes down
    if (p.in && p.in.move === "screw") { const u = clamp((t - (p.in.t - PRE.screw)) / PRE.screw, 0, 1); s.turn = (s.turn || 0) + easeOut(u) * 3; }
    // a pipe draws itself along its path
    if (p.in && p.in.move === "draw" && s.draw == null) { const pre = p.in.pre != null ? p.in.pre : PRE.draw; s.draw = clamp((t - (p.in.t - pre)) / pre, 0, 1); s.draw = easeInOut(s.draw); }
    if (p.out && p.out.move === "undraw") { s.draw = Math.min(s.draw == null ? 1 : s.draw, 1 - clamp((t - p.out.t) / (p.out.dur || 0.5), 0, 1)); }
    return s;
  }
  // where the part is (its moves), plus the arrival or exit offset, alpha and squash
  function placeOf(p, t, sc) {
    let x = p.x || 0, y = p.y || 0;
    for (const m of p.moves || []) { if (t <= m.t) break; const u = clamp((t - m.t) / (m.dur || 0.6), 0, 1), e = m.ease === "drop" ? easeIn2(u) : m.ease === "out" ? easeOut(u) : easeInOut(u); x = lerp(x, m.to[0], e); y = lerp(y, m.to[1], e); }
    const sh = sc && sc.shift && (sc.shift[p.id] || sc.shift["*"]); if (sh && !(sc.keep || []).includes(p.id)) { x += sh[0]; y += sh[1]; }
    const o = { x, y, dx: 0, dy: 0, a: 1, sx: 1, sy: 1, rot: 0 };
    if (p.in) {
      const mv = p.in.move || "drop", pre = p.in.pre != null ? p.in.pre : PRE[mv], post = POST[mv], t0 = p.in.t - pre, u = (t - t0) / (pre + post), split = pre / (pre + post);
      if (u < 1) {
        if (mv === "drop") { o.dy = dropY(u, p.in.h || 760, split); const q = squashOf(u, split); o.sy = 1 - 0.1 * q; o.sx = 1 + 0.06 * q; }
        else if (mv === "slide") { const dir = p.in.from === "left" ? -1 : 1, d = p.in.d || 760; o.dx = u < split ? dir * d * (1 - easeOut(u / split)) : -dir * 12 * Math.sin(Math.PI * (u - split) / (1 - split)) * (1 - (u - split) / (1 - split)); }
        else if (mv === "screw") { o.dy = -110 * (1 - easeOut(clamp(u / split, 0, 1))); o.sx = 1 + 0.03 * Math.sin(u * 30) * (1 - u); }
        else if (mv === "lower") { o.dy = -(p.in.h || 300) * (1 - easeOut(clamp(u / split, 0, 1))); }
        else if (mv === "rise") { o.dy = (p.in.h || 300) * (1 - easeOut(clamp(u / split, 0, 1))); }
        else if (mv === "pop" || mv === "weld") { const k = backOut(clamp(u / Math.max(0.05, split), 0, 1), 2.2); o.sx = o.sy = Math.max(0.001, k); }
        else if (mv === "swing") { o.rot = (p.in.angle || -70) * (1 - backOut(clamp(u, 0, 1), 1.1)) * Math.PI / 180; }
        else if (mv === "fade") o.a = clamp(u / split, 0, 1);
      }
    }
    if (p.out && t > p.out.t) {
      const u = clamp((t - p.out.t) / (p.out.dur || 0.35), 0, 1), mv = p.out.move || "fade";
      if (mv === "lift") { o.dy -= 900 * easeIn2(u); } else if (mv === "slide") { o.dx += (p.out.to === "left" ? -1 : 1) * 1100 * easeIn2(u); } else if (mv === "undraw") { } else if (mv === "sink") { o.dy += 300 * easeIn2(u); o.a = 1 - u; } else o.a = 1 - u;
    }
    return o;
  }
  function boxAt(p, t, sc, final) {
    let b = Parts.box(p); if (p.flip) b = [-b[2], b[1], -b[0], b[3]];
    // a part still arriving is framed where it lands; a part leaving is not chased: the camera frames it where it is now
    const arriving = p.in && t < p.in.t + 0.5;
    const pl = placeOf(p, final && arriving ? t + 0.9 : t, sc);
    return [pl.x + b[0], pl.y + b[1], pl.x + b[2], pl.y + b[3]];
  }

  // ---------- the camera: keys framed on parts' boxes ----------
  function framing(ids, t, pad, zFix, rect, sc) {
    const P = F.parts; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, n = 0;
    const list = ids === "all" || !ids ? Object.keys(P).filter((id) => P[id].cam !== false && present(P[id], t) && !(sc.hide || []).includes(id)) : ids;
    for (const id of list) { const p = P[id]; if (!p) continue; const b = boxAt(p, t, sc, true);
      // a part moved off the stage (its middle beyond x ±1100) waits there: wide shots leave it out
      if ((ids === "all" || !ids) && Math.abs((b[0] + b[2]) / 2) > 1100) continue; x0 = Math.min(x0, b[0]); y0 = Math.min(y0, b[1]); x1 = Math.max(x1, b[2]); y1 = Math.max(y1, b[3]); n++; }
    // a wide shot keeps the figure in the frame when he stands in this place (about 440 units tall at scale 1)
    const G = F.figure; if ((ids === "all" || !ids) && G && (G.keys || []).length && (!G.scene || G.scene === sc.id)) { const xs = G.keys.map((k) => k.x), s = G.scale || 1; x0 = Math.min(x0, Math.min(...xs) - 120 * s); x1 = Math.max(x1, Math.max(...xs) + 120 * s); y0 = Math.min(y0, -440 * s); y1 = Math.max(y1, 0); n++; }
    if (!n) { x0 = -300; x1 = 300; y0 = -600; y1 = 0; }
    pad = pad == null ? 1.15 : pad;
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, bw = Math.max(300, (x1 - x0)) * pad, bh = Math.max(300, (y1 - y0)) * pad;   // a small part is framed with some room round it
    // the object's area: x 7-93 %, y 20-72.5 % of the frame; the ground band under it is the bottom 27.5 %
    // (captions sit on the ground at 77 %, the Shorts UI under 82 %)
    const r = rect || [0.07, 0.2, 0.93, 0.725], aw = (r[2] - r[0]) * view.W, ah = (r[3] - r[1]) * view.H;
    let z = zFix || Math.min(aw / bw, ah / bh); z = clamp(z, 0.25, 2.8);
    const sx = (r[0] + r[2]) / 2 * view.W, sy = (r[1] + r[3]) / 2 * view.H;
    // a shot that stands on the ground keeps the ground line at the area's bottom (spare room goes to the sky)
    if (y1 > -8) return { x: cx - (sx - view.W / 2) / z, y: Math.max(0, y1) - (r[3] * view.H - view.H * K.AY) / z, z };
    return { x: cx - (sx - view.W / 2) / z, y: cy - (sy - view.H * K.AY) / z, z };
  }
  function resolveCams() {
    // while a counter chip is on at the top, the framed parts start lower (y 25 %), so the chip never sits on them
    const hudOn = (a, b) => (F.hud || []).some((h) => h.t0 < b && h.t1 > a);
    // and a part that pokes up under the chip (a boiler over a close-up of its group head) joins the shot whole,
    // so the chip sits on the sky above it, never on its open window
    const underChip = (ids, f, sc, te) => {
      const P = F.parts, add = [];
      for (const id of Object.keys(P)) { const p = P[id]; if (ids.includes(id) || p.cam === false || !present(p, te) || (sc.hide || []).includes(id)) continue;
        const b = boxAt(p, te, sc, true); if (Math.abs((b[0] + b[2]) / 2) > 1100) continue;
        const sx0 = (b[0] - f.x) * f.z + view.W / 2, sx1 = (b[2] - f.x) * f.z + view.W / 2, sy0 = (b[1] - f.y) * f.z + view.H * K.AY, sy1 = (b[3] - f.y) * f.z + view.H * K.AY;
        if (sy0 < view.H * 0.115 && sy1 > view.H * 0.05 && sx1 > view.W * 0.4 && sx0 < view.W * 0.6) add.push(id); }
      return add;
    };
    CAMS = [...(F.cams || [])].sort((a, b) => a.t - b.t).map((k, i, all) => {
      const sc = sceneAt(k.t + 0.01); const nx = all[i + 1], hud = !k.rect && hudOn(k.t, nx ? nx.t : k.t + 3), rect = k.rect || (hud ? [0.07, 0.25, 0.93, 0.725] : null), te = k.t + (k.dur || 0.8);
      let f = k.x != null ? { x: k.x, y: k.y, z: k.z } : framing(k.ids || "all", te, k.pad, k.z, rect, sc);
      if (hud && k.x == null && !k.z && Array.isArray(k.ids)) { const add = underChip(k.ids, f, sc, te); if (add.length) f = framing(k.ids.concat(add), te, 1.0, null, [0.07, 0.12, 0.93, 0.725], sc); }
      return Object.assign({}, k, { f }); }).sort((a, b) => a.t - b.t);
    // a drift on top of a held key (nothing stands still): a slow push of 4% over the hold
  }
  function camAt(t) {
    if (!CAMS.length) return { x: 0, y: -400, z: 1 };
    let cur = CAMS[0].f, i = 0;
    for (i = 0; i < CAMS.length; i++) {
      const k = CAMS[i]; if (t < k.t) break;
      if (k.cut) { cur = k.f; continue; }
      const u = clamp((t - k.t) / (k.dur || 0.8), 0, 1), e = k.ease === "out" ? easeOut5(u) : easeInOut(u);
      // zoom eases geometrically; the ground line's place on screen (-y·z) eases linearly, so a push or a pull
      // between two shots that stand on the ground keeps the ground still
      const z = cur.z * Math.pow(k.f.z / cur.z, e), g = lerp(-cur.y * cur.z, -k.f.y * k.f.z, e);
      cur = { x: lerp(cur.x, k.f.x, e), y: -g / z, z };
    }
    // the slow drift since the last key's end (a slow push that keeps the ground line where it is)
    const last = CAMS[Math.max(0, i - 1)], since = t - (last.t + (last.dur || 0.8));
    if (since > 0 && !last.still) { const k = 1 + 0.035 * clamp(since / 3, 0, 1.4); cur = { x: cur.x + (last.driftX || 0) * since, y: cur.y / k, z: cur.z * k }; }
    // shakes: small, only on a real hit (6 px at most)
    let sx = 0, sy = 0;
    for (const s of F.shakes || []) { const d = t - s.t; if (d < 0 || d > 0.3) continue; const a = Math.min(6, s.amp || 4) * Math.exp(-d * 14); sx += a * Math.sin(d * 90); sy += a * Math.cos(d * 70); }
    return { x: cur.x, y: cur.y, z: cur.z, shake: [sx, sy] };
  }

  // ---------- drawing a frame ----------
  function drawWorld(c, cam, t, sc, opts) {
    opts = opts || {};
    K.S.tone = sc.tone || "";
    K.S.lw = Math.pow(1 / Math.max(0.3, cam.z), 0.55);
    Places.draw(c, cam, view, sc.place || "desert", t, sc.placeOpts);
    const L = layer(c, cam, 1, view);
    // ground shadows under parts standing on the ground
    const P = F.parts, ids = Object.keys(P).filter((id) => present(P[id], t) && !(sc.hide || []).includes(id) && !(opts.only && !opts.only.includes(id))).sort((a, b) => (P[a].z || 0) - (P[b].z || 0));
    for (const id of ids) { const p = P[id]; if (p.shadow === false || p.kind === "pipe" || p.kind === "hose") continue; const pl = placeOf(p, t, sc); if (Math.abs(pl.y) > 6) continue; const b = Parts.box(p), w = (b[2] - b[0]) * 0.42 * pl.sx, lift = Math.max(0, -pl.dy); c.beginPath(); c.ellipse(pl.x + pl.dx + (b[0] + b[2]) / 2 * 0.6, 4, Math.max(4, w * (1 - lift / 1600)), 14, 0, 0, Math.PI * 2); c.fillStyle = `rgba(60,40,25,${0.22 * clamp(1 - lift / 900, 0.2, 1) * pl.a})`; c.fill(); }
    for (const id of ids) drawPart(c, P[id], t, sc);
    for (const ex of opts.extras || []) { const p = P[ex.id]; if (!p) continue; drawPart(c, p, ex.t, sc, ex.dx || 0, ex.dy || 0); }
    // dust where a dropped part hit the ground, weld sparks
    for (const id of ids) { const p = P[id]; if (!p.in || p.in.move !== "drop") continue; const pl = placeOf(p, 1e9, sc); if (Math.abs(pl.y) > 6) continue; const d = t - p.in.t; if (d < 0 || d > 0.7) continue; const b = Parts.box(p); dust(c, pl.x + b[0] + 10, pl.x + b[2] - 10, d, sc.place); }
    for (const s of F.sparks || []) { const d = t - s.t; if (d < -0.02 || d > 0.55) continue; sparks(c, s.at[0], s.at[1], Math.max(0, d), s.seed || 1); }
    // the figure
    if (F.figure && (!F.figure.scene || F.figure.scene === sc.id) && window.People) drawFigure(c, t);
  }
  function drawPart(c, p, t, sc, dx, dy) {
    const pl = placeOf(p, t, sc), st = stateOf(p, t);
    if (pl.a <= 0.001) return;
    c.save(); c.translate(pl.x + pl.dx + (dx || 0), pl.y + pl.dy + (dy || 0));
    if (pl.rot) c.rotate(pl.rot);
    if (p.rot) c.rotate(p.rot * Math.PI / 180);
    if (pl.sx !== 1 || pl.sy !== 1) c.scale(pl.sx, pl.sy);
    if (p.flip) c.scale(-1, 1);
    if (pl.a < 1) c.globalAlpha = pl.a;
    Parts.draw(c, p, st);
    c.restore();
    // a stream from a part to another (p.pourTo: the cup) is drawn by the part itself
  }
  function dust(c, x0, x1, d, place) {
    const col = place === "majlis" || place === "kitchen" || place === "wall" ? "#D8C8B0" : "#F0DDB8";
    for (let i = 0; i < 8; i++) { const side = i % 2 ? 1 : -1, x = (side > 0 ? x1 : x0) + side * d * (60 + i * 16), y = -10 - d * (30 + i * 6) - i * 4, r = (14 + i * 3) * (0.5 + d); c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fillStyle = CA(col, 0.7 * (1 - d / 0.7)); c.fill(); }
  }
  function sparks(c, x, y, d, seed) {
    Parts.glow(c, x, y, 120, Math.max(0, 1 - d * 2.4), "#FFE9A0");
    for (let i = 0; i < 16; i++) { const a = -Math.PI / 2 + (hash(i, seed) - 0.5) * 2.6, v = 260 + 380 * hash(i, seed + 1), px = x + Math.cos(a) * v * d, py = y + Math.sin(a) * v * d + 600 * d * d, L = 18 * (1 - d / 0.55); if (L <= 0) continue; line(c, [[px, py], [px - Math.cos(a) * L, py - Math.sin(a) * L + 6]], 3.4, i % 3 ? PAL.heat[1] : "#FFFFFF"); }
  }
  function drawFigure(c, t) {
    const G = F.figure, ks = G.keys || []; if (!ks.length) return;
    let k = ks[0], prev = ks[0]; for (const q of ks) { if (t >= q.t) { prev = k; k = q; } }
    const u = clamp((t - k.t) / 0.35, 0, 1);
    const x = prev === k ? k.x : lerp(prev.x, k.x, easeInOut(u)), y = k.y || 0;
    const nod = k.nod && t - k.t < 1.2 ? Math.sin((t - k.t) * 10) * 0.5 * (1 - (t - k.t) / 1.2) : 0;
    const blink = ((t * 0.9 + 0.3) % 3.1) < 0.12 ? 1 : 0;
    People.draw(c, G.look || { kind: "thobe" }, { x, y, dir: k.dir || -1, turn: 1, pose: k.pose || "idle", prev: prev.pose || "idle", u, expr: k.expr || "calm", blink, scale: G.scale || 1, t, headNod: nod });
  }

  // ---------- the overlays: title, captions, counter chips, fact card, question ----------
  function capFont(size) { return `${size}px "Lalezar"`; }
  function fitSize(c, text, size, maxW) { c.font = capFont(size); const w = c.measureText(text).width; return w > maxW ? size * maxW / w : size; }
  function captions(c, t) {
    if (F.captions === false) return;
    const card = (F.cards || []).find((q) => t >= q.t0 && t < q.t1); if (!card) return;
    if (F.fact && t >= F.fact.t0 && t < F.fact.t1) return;
    c.setTransform(1, 0, 0, 1, 0, 0);
    const words = card.words, text = words.map((w) => w.w).join(" "), base = view.W * 0.118, size = fitSize(c, text, base, view.W * 0.84);
    const u = clamp((t - card.t0) / 0.12, 0, 1), sc = 0.86 + 0.14 * backOut(u, 2), y = view.H * 0.77;
    c.save(); c.translate(view.W / 2, y); c.scale(sc, sc);
    // words right to left, each in its colour (the key word yellow)
    c.font = capFont(size); const sp = c.measureText(" ").width, ws = words.map((w) => c.measureText(w.w).width), total = ws.reduce((a, b) => a + b, 0) + sp * (words.length - 1);
    let x = total / 2;
    words.forEach((w, i) => { const cx = x - ws[i] / 2; const on = t >= w.t0 - 0.04; inkText(c, w.w, cx, 0, size, w.key ? "#FFD166" : "#FFFFFF", { strokeK: 0.17, shadow: true }); if (!on) { } x -= ws[i] + sp; });
    c.restore();
  }
  function headline(c, lines, y, size, a, rise) {
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = a; c.translate(0, rise || 0);
    lines.forEach((ln, i) => { const segs = Array.isArray(ln) ? ln : [{ t: ln }], text = segs.map((s) => s.t).join(" "), s = fitSize(c, text, size, view.W * 0.88); c.font = capFont(s); const sp = c.measureText(" ").width, ws = segs.map((q) => c.measureText(q.t).width), total = ws.reduce((p, q) => p + q, 0) + sp * (segs.length - 1); let x = view.W / 2 + total / 2; segs.forEach((q, j) => { inkText(c, q.t, x - ws[j] / 2, y + i * size * 1.08, s, q.y ? "#FFD166" : "#FFFFFF", { strokeK: 0.17 }); x -= ws[j] + sp; }); });
    c.restore();
  }
  function title(c, t) {
    const T = F.title; if (!T || t < T.t0 || t >= T.t1) return;
    const a = clamp((T.t1 - t) / 0.35, 0, 1), rise = -40 * (1 - a);
    headline(c, T.lines, view.H * 0.115, view.W * 0.105, a, rise);
  }
  function question(c, t) {
    const Q = F.question; if (!Q || t < Q.t0 || t >= Q.t1) return;
    const u = clamp((t - Q.t0) / 0.3, 0, 1);
    headline(c, Q.lines, view.H * 0.12, view.W * 0.11, u, 30 * (1 - easeOut(u)));
  }
  // a counter chip at the top: an icon and the number counting, the unit in yellow
  function hud(c, t) {
    // one chip at a time: the newest one that is on
    const on = (F.hud || []).filter((h) => t >= h.t0 && t < h.t1).sort((a, b) => b.t0 - a.t0).slice(0, 1);
    for (const h of on) {
      if (F.fact && t >= F.fact.t0 && t < F.fact.t1) continue;
      const u = clamp((t - h.tFrom) / Math.max(0.01, h.tTo - h.tFrom), 0, 1), v = lerp(h.from, h.to, easeInOut(u));
      const ain = clamp((t - h.t0) / 0.25, 0, 1), aout = clamp((h.t1 - t) / 0.25, 0, 1), k = backOut(ain, 1.8) * aout;
      const y = view.H * 0.075, size = view.W * 0.085;
      c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = Math.min(ain, aout); c.translate(view.W / 2, y); c.scale(k, k);
      const num = Parts.numText(v, h.digits || 0), unit = h.unit || "";
      c.font = `800 ${size}px "Baloo Bhaijaan 2"`; const nw = c.measureText(num).width; c.font = `800 ${size * 0.5}px "Baloo Bhaijaan 2"`; const uw = unit ? c.measureText(unit).width + size * 0.2 : 0;
      const iw = size * 0.9, w = nw + uw + iw + size * 0.9, hgt = size * 1.25;
      rrect(c, -w / 2, -hgt / 2, w, hgt, hgt / 2); c.fillStyle = "rgba(31,26,23,0.86)"; c.fill(); c.lineWidth = 4; c.strokeStyle = "rgba(255,255,255,0.22)"; c.stroke();
      // icon on the right (Arabic reads right to left: icon, number, unit)
      const ix = w / 2 - size * 0.45 - iw / 2; icon(c, h.icon, ix, 0, iw * 0.42);
      c.direction = "rtl"; c.textAlign = "right"; c.textBaseline = "middle";
      c.font = `800 ${size}px "Baloo Bhaijaan 2"`; c.fillStyle = "#FFFFFF"; c.fillText(num, ix - iw / 2 - size * 0.12, size * 0.06);
      if (unit) { c.font = `800 ${size * 0.5}px "Baloo Bhaijaan 2"`; c.fillStyle = "#FFD166"; c.fillText(unit, ix - iw / 2 - size * 0.12 - nw - size * 0.16, size * 0.1); }
      c.restore();
    }
  }
  function icon(c, kind, x, y, r) {
    c.save(); c.translate(x, y); c.lineWidth = r * 0.16; c.strokeStyle = "#FFFFFF"; c.lineCap = "round";
    if (kind === "temp") { c.beginPath(); c.moveTo(0, -r); c.lineTo(0, r * 0.4); c.stroke(); c.beginPath(); c.arc(0, r * 0.62, r * 0.34, 0, Math.PI * 2); c.fillStyle = "#FF6B5A"; c.fill(); c.beginPath(); c.moveTo(0, -r * 0.2); c.lineTo(0, r * 0.5); c.strokeStyle = "#FF6B5A"; c.stroke(); }
    else if (kind === "time") { c.beginPath(); c.arc(0, r * 0.08, r * 0.86, 0, Math.PI * 2); c.stroke(); c.beginPath(); c.moveTo(0, r * 0.08); c.lineTo(0, -r * 0.5); c.moveTo(0, r * 0.08); c.lineTo(r * 0.4, r * 0.3); c.stroke(); c.beginPath(); c.moveTo(-r * 0.25, -r * 0.95); c.lineTo(r * 0.25, -r * 0.95); c.stroke(); }
    else { c.beginPath(); c.arc(0, 0, r * 0.9, Math.PI * 0.75, Math.PI * 2.25); c.stroke(); c.beginPath(); c.moveTo(0, 0); c.lineTo(r * 0.55, -r * 0.35); c.strokeStyle = "#FFD166"; c.stroke(); c.beginPath(); c.arc(0, 0, r * 0.14, 0, Math.PI * 2); c.fillStyle = "#FFFFFF"; c.fill(); }
    c.restore();
  }
  // the fact card: a cut to a calm card: «تدري؟», a big gauge sweeping to the number, the comparison in two lines
  function factCard(c, t) {
    const Fc = F.fact; if (!Fc || t < Fc.t0 || t >= Fc.t1) return false;
    const d = t - Fc.t0; K.S.tone = ""; K.S.lw = 1;
    c.setTransform(1, 0, 0, 1, 0, 0);
    const g = c.createLinearGradient(0, 0, 0, view.H); g.addColorStop(0, "#2E2A44"); g.addColorStop(1, "#1F1A17"); c.fillStyle = g; c.fillRect(0, 0, view.W, view.H);
    // soft rays behind the gauge, turning slowly
    c.save(); c.translate(view.W / 2, view.H * 0.42); c.rotate(d * 0.12); for (let i = 0; i < 12; i++) { c.rotate(Math.PI / 6); c.beginPath(); c.moveTo(0, 0); c.lineTo(-90, -view.H); c.lineTo(90, -view.H); c.closePath(); c.fillStyle = "rgba(255,209,102,0.05)"; c.fill(); } c.restore();
    const lines = Fc.lines || [];
    if (lines[0]) headline(c, [lines[0]], view.H * 0.13, view.W * 0.12, clamp(d / 0.25, 0, 1));
    // the gauge (any part can be the card's picture: Fc.part names one, drawn big at the centre)
    const gp = Object.assign({ kind: "gauge", w: 620, max: Fc.max || 12, stem: 0, unit: Fc.unit || "" }, Fc.part || {});
    const sv = Fc.value || 0, u = clamp((d - 0.3) / 1.4, 0, 1), val = Fc.from != null ? lerp(Fc.from, sv, easeOut(u)) : sv * easeOut(u);
    const k = backOut(clamp(d / 0.4, 0, 1), 1.4);
    c.save(); c.translate(view.W / 2, view.H * 0.42 + (gp.w || 620) / 2); c.scale(k, k); Parts.draw(c, gp, { t, value: val, live: u < 1 ? 1 : 0, level: 1, heat: 1 }); c.restore();
    if (lines[1]) headline(c, [lines[1]], view.H * 0.7, view.W * 0.11, clamp((d - 0.5) / 0.3, 0, 1));
    if (lines[2]) headline(c, [lines[2]], view.H * 0.78, view.W * 0.085, clamp((d - 0.8) / 0.3, 0, 1));
    K.paper(c, view, 0.03);
    return true;
  }

  // ---------- the frame ----------
  function frameAt(t, opts) {
    opts = opts || {};
    const c = ctx; c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = "source-over";
    if (!opts.noFact && factCard(c, t)) return;
    const sc = sceneAt(t), cam = opts.cam || camAt(t);
    drawWorld(c, cam, t, sc, opts);
    c.setTransform(1, 0, 0, 1, 0, 0);
    K.paper(c, view, 0.03);
    if (opts.captions !== false) { title(c, t); question(c, t); hud(c, t); captions(c, t); }
  }
  function renderAt(t) { frameAt(t); }
  // a still for the board, a cover or a thumbnail
  function boardEntry(e) {
    const sc = sceneAt(e.t);
    let cam = e.cam || null;
    if (!cam && e.fit) { const f = framing(e.fit.ids || "all", e.t, e.fit.pad, e.fit.z, e.fit.rect, sc); cam = { x: f.x, y: f.y, z: f.z, shake: [0, 0] }; }
    frameAt(e.t, { cam, captions: e.captions === true ? true : false, extras: e.extras, noFact: e.noFact });
    if (e.captions === "title") { title(ctx, e.t); }
    if (e.words && e.words.length) coverWords(e);
    if (e.label) { ctx.setTransform(1, 0, 0, 1, 0, 0); const s = view.W * 0.06; rrect(ctx, 24, 24, ctx.measureText ? Math.max(200, s * (e.label.length * 0.55 + 1.5)) : 300, s * 1.5, 18); ctx.fillStyle = "rgba(31,26,23,0.85)"; ctx.fill(); ctx.direction = "rtl"; ctx.textAlign = "right"; ctx.textBaseline = "middle"; ctx.font = `800 ${s}px "Baloo Bhaijaan 2"`; ctx.fillStyle = "#FFFFFF"; const w = ctx.measureText(e.label).width; ctx.clearRect(0, 0, 0, 0); rrect(ctx, 24, 24, w + s * 1.2, s * 1.5, 18); ctx.fillStyle = "rgba(31,26,23,0.85)"; ctx.fill(); ctx.fillStyle = "#FFFFFF"; ctx.fillText(e.label, 24 + w + s * 0.6, 24 + s * 0.78); }
  }
  // huge words for a cover: white or yellow, a heavy dark outline
  function coverWords(e) {
    const c = ctx; c.setTransform(1, 0, 0, 1, 0, 0);
    const lines = e.words, size = e.size || view.W * 0.17, y0 = (e.y != null ? e.y : 0.15) * view.H;
    lines.forEach((ln, i) => { const text = typeof ln === "object" ? ln.t : ln, col = typeof ln === "object" && ln.y ? "#FFD166" : "#FFFFFF", s = fitSize(c, text, (typeof ln === "object" && ln.size) || size, view.W * 0.9); inkText(c, text, view.W / 2, y0 + i * size * 1.05, s, col, { strokeK: 0.2 }); });
  }
  function mount(canvas) {
    ctx = canvas.getContext("2d"); F = window.FILM; view = { W: F.W || canvas.width, H: F.H || canvas.height };
    for (const id in F.parts) F.parts[id].id = id;
    resolveCams();
  }
  window.Film = { mount, renderAt, boardEntry, camAt, sceneAt, framing, present };
})();
/* English footer: the film engine of «تحويل خام»: each part's arrival (drop with a soft bounce, slide, screw, draw along
 * its path, weld, pop, swing), its moves and exit, its state tracks on the narrator's words (level, heat, boil, steam,
 * flow, value, spin, open, pour, froth, press, close...), a camera of eased keys framed on the parts' boxes with a slow
 * drift and small shakes on hits, dust and weld sparks, the figure, the title over frame 0, 1-2 word captions with the
 * key word in yellow, counter chips at the top, the fact card and the closing question. */
