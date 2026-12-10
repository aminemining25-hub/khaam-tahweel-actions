/* «تحويل خام» — the parts. Every part is drawn in code from a few parameters (size, material, open or closed cutaway)
 * and a state that changes on the narrator's words (level, heat, boil, steam, flow, value, spin, open, pour, froth...).
 *   Parts.draw(ctx, part, st)   part = the plan's part (kind, x, y, w, h, mat...), st = its state at this frame
 *   Parts.box(part)             -> [x0, y0, x1, y1] around the part's anchor (bottom centre), for the camera
 *   Parts.KINDS                 the kinds a plan can use (listed in reference/kit.md)
 * Units: the anchor is the part's bottom centre on what it stands on, up is -y. A dallah is about 260 wide.
 * Look: warm near-black outline 5 px at the film's framing, inner lines 2.5 px, flat fills with one light step per
 * material, gradients only in glows, liquids and steam.
 */
(function () {
  "use strict";
  const { C, CA, INK, PAL, mat, shade, mix, clamp, lerp, smooth, easeOut, backOut, rng, hash, noise1, lw, path, rrect, fillInk,
    box, circle, ellipse, line, tube, hatch, AR_DIGITS } = window.K;
  const LW = 5, IN = 2.5, TAU = Math.PI * 2;

  // ---------- shared painters ----------
  // a solid piece: the face, a darker side on the right (a curved edge, so round things read round), a soft highlight
  // on the left, the outline last
  function solid(ctx, build, face, side, bb, o) {
    o = o || {}; const [x0, y0, x1, y1] = bb, w = x1 - x0, h = y1 - y0;
    build(); ctx.fillStyle = C(face); ctx.fill();
    ctx.save(); build(); ctx.clip();
    if (side) {
      const xs = x0 + w * (o.split == null ? 0.66 : o.split), bulge = o.flat ? 0 : w * 0.12;
      ctx.beginPath(); ctx.moveTo(xs, y0 - 20); ctx.quadraticCurveTo(xs - bulge, (y0 + y1) / 2, xs, y1 + 20); ctx.lineTo(x1 + 20, y1 + 20); ctx.lineTo(x1 + 20, y0 - 20); ctx.closePath();
      ctx.fillStyle = C(side); ctx.fill();
    }
    if (o.hi !== false) { rrect(ctx, x0 + w * 0.13, y0 + h * (o.hiTop || 0.16), Math.max(4, w * 0.065), h * (o.hiLen || 0.5), w * 0.04); ctx.fillStyle = "rgba(255,255,255,0.32)"; ctx.fill(); }
    ctx.restore();
    build(); ctx.lineWidth = lw(o.lw || LW); ctx.strokeStyle = C(INK); ctx.lineJoin = "round"; ctx.stroke();
  }
  // a hatch pattern (the cut edge of a wall): diagonal ink lines over the material's side colour
  const hatchCache = new Map();
  function hatchFill(ctx, colour) {
    const key = colour + "|" + window.K.S.tone; let p = hatchCache.get(key);
    if (!p) {
      const c = document.createElement("canvas"); c.width = c.height = 16; const g = c.getContext("2d");
      g.fillStyle = C(colour); g.fillRect(0, 0, 16, 16); g.strokeStyle = C(INK); g.lineWidth = 2.2;
      g.beginPath(); for (let k = -16; k <= 32; k += 8) { g.moveTo(k, 16); g.lineTo(k + 16, 0); } g.stroke();
      p = ctx.createPattern(c, "repeat"); hatchCache.set(key, p);
    }
    return p;
  }
  // a cutaway: inside the body, the window region shows the inside; the wall around it and the cut edge are hatched
  //   body(): the body's path; win(): the window's path; wall: the wall's thickness; inside(): draws the insides
  function cutaway(ctx, body, win, wall, side, inside, amount) {
    if (amount != null && amount <= 0.001) return;
    ctx.save();
    if (amount != null && amount < 1) ctx.globalAlpha = amount;
    body(); ctx.clip(); win(); ctx.clip();
    win(); ctx.fillStyle = C("#2C2420"); ctx.fill();
    inside();
    const pat = hatchFill(ctx, side);
    body(); ctx.lineWidth = 2 * wall + lw(IN) * 2; ctx.strokeStyle = C(INK); ctx.stroke();
    body(); ctx.lineWidth = 2 * wall; ctx.strokeStyle = pat; ctx.stroke();
    win(); ctx.lineWidth = 2 * wall + lw(IN) * 2; ctx.strokeStyle = C(INK); ctx.stroke();
    win(); ctx.lineWidth = 2 * wall; ctx.strokeStyle = pat; ctx.stroke();
    ctx.restore();
  }
  // a liquid inside the current clip: a surface with a moving wave, a lighter top band, bubbles when it boils
  function liquid(ctx, x0, x1, yBottom, yTop, level, t, o) {
    o = o || {}; if (level <= 0.001) return;
    const col = o.colour || PAL.water, y = lerp(yBottom, yTop, clamp(level, 0, 1)), amp = (o.amp == null ? 3 : o.amp) + 7 * (o.boil || 0), sp = 2.2 + 3 * (o.boil || 0);
    const wave = (x) => y + amp * Math.sin(x * 0.045 + t * sp) + amp * 0.5 * Math.sin(x * 0.11 - t * sp * 1.4 + 1.3);
    ctx.beginPath(); ctx.moveTo(x0 - 10, yBottom + 40); ctx.lineTo(x0 - 10, wave(x0 - 10));
    for (let x = x0 - 10; x <= x1 + 10; x += 8) ctx.lineTo(x, wave(x));
    ctx.lineTo(x1 + 10, yBottom + 40); ctx.closePath(); ctx.fillStyle = C(col); ctx.fill();
    // the darker deep and the lighter skin
    ctx.save(); ctx.clip();
    ctx.fillStyle = CA(shade(col, 0.82), 1); ctx.fillRect(x0 - 10, lerp(y, yBottom, 0.55), x1 - x0 + 20, yBottom - y + 50);
    ctx.beginPath(); ctx.moveTo(x0 - 10, wave(x0 - 10)); for (let x = x0 - 10; x <= x1 + 10; x += 8) ctx.lineTo(x, wave(x));
    ctx.lineWidth = lw(9); ctx.strokeStyle = CA(shade(col, 1.35), 0.9); ctx.stroke();
    // bubbles: rising from the bottom, faster and more when it boils
    const nb = Math.round((o.bubbles != null ? o.bubbles : 0) + 30 * (o.boil || 0)), bx0 = o.bx0 != null ? o.bx0 : x0, bx1 = o.bx1 != null ? o.bx1 : x1;
    for (let i = 0; i < nb; i++) {
      const sd = (o.seed || 1) * 31 + i, life = 0.8 + hash(sd, 2) * 1.1, ph = ((t + hash(sd, 1) * 7) % life) / life;
      const bx = lerp(bx0 + 12, bx1 - 12, hash(sd, 3)) + 6 * Math.sin(t * 5 + i), by = lerp(yBottom - 6, y + 6, ph), r = (2.5 + 5 * hash(sd, 4)) * (0.6 + 0.6 * ph) * (o.bubbleK || 1);
      if (by < y + 4) continue;
      ctx.beginPath(); ctx.arc(bx, by, r, 0, TAU); ctx.fillStyle = CA("#FFFFFF", 0.55); ctx.fill(); ctx.lineWidth = lw(1.6); ctx.strokeStyle = CA(shade(col, 0.6), 0.6); ctx.stroke();
    }
    ctx.restore();
    // the surface line
    ctx.beginPath(); ctx.moveTo(x0 - 10, wave(x0 - 10)); for (let x = x0 - 10; x <= x1 + 10; x += 8) ctx.lineTo(x, wave(x));
    ctx.lineWidth = lw(IN); ctx.strokeStyle = C(INK); ctx.stroke();
  }
  // steam: soft puffs from a mouth (x, y), drifting along dir (radians, -PI/2 is up), curling, growing and fading
  function steam(ctx, x, y, amount, t, o) {
    o = o || {}; amount *= (window.FILM && window.FILM.steamK != null ? window.FILM.steamK : 1); if (amount <= 0.01) return;
    const n = Math.round((o.n || 24) * clamp(amount, 0, 1.5)), dir = o.dir == null ? -Math.PI / 2 : o.dir, reach = o.reach || 260, size = o.size || 26, life = o.life || 1.6;
    for (let i = 0; i < n; i++) {
      const sd = (o.seed || 3) * 17 + i, ph = ((t * (o.speed || 1) + hash(sd, 1) * life) % life) / life;
      const d = reach * Math.pow(ph, 0.8), curl = (o.curl == null ? 40 : o.curl) * Math.sin(ph * 5 + hash(sd, 2) * 6 + t * 1.5) * ph;
      const px = x + Math.cos(dir) * d - Math.sin(dir) * curl, py = y + Math.sin(dir) * d + Math.cos(dir) * curl;
      const r = size * (0.35 + 1.1 * ph) * (0.7 + 0.5 * hash(sd, 3));
      const a = 0.92 * Math.min(1, ph * 7) * Math.pow(1 - ph, 0.8) * clamp(amount, 0, 1);
      ctx.beginPath(); ctx.arc(px, py, r, 0, TAU); ctx.fillStyle = CA(PAL.steam, a); ctx.fill();
      ctx.lineWidth = lw(2); ctx.strokeStyle = CA("#C9C2B6", a * 0.55); ctx.stroke();
    }
  }
  // a glow: additive warm light
  function glow(ctx, x, y, r, a, col) {
    if (a <= 0.01) return;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r); const [R, G, B] = window.K.rgb(col || PAL.heat[1]);
    g.addColorStop(0, `rgba(${R},${G},${B},${0.75 * a})`); g.addColorStop(0.45, `rgba(${R},${G},${B},${0.3 * a})`); g.addColorStop(1, `rgba(${R},${G},${B},0)`);
    ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.fillStyle = g; ctx.fillRect(x - r, y - r, 2 * r, 2 * r); ctx.restore();
  }
  // heat shimmer: wavy light lines rising
  function shimmer(ctx, x0, x1, y, h, a, t) {
    if (a <= 0.01) return;
    for (let k = 0; k < 4; k++) {
      const x = lerp(x0, x1, (k + 0.5) / 4), ph = (t * 0.9 + k * 0.27) % 1;
      ctx.beginPath(); for (let s = 0; s <= 1; s += 0.1) { const yy = y - h * (ph * 0.6 + s * 0.4), xx = x + 7 * Math.sin(s * 9 + t * 6 + k); s ? ctx.lineTo(xx, yy) : ctx.moveTo(xx, yy); }
      ctx.lineWidth = lw(3); ctx.lineCap = "round"; ctx.strokeStyle = CA("#FFE6A8", 0.5 * a * Math.sin(Math.PI * ph)); ctx.stroke();
    }
  }
  // a bolt head (hex), a rivet
  function bolt(ctx, x, y, r, rot) { ctx.beginPath(); for (let i = 0; i < 6; i++) { const a = (rot || 0) + i * TAU / 6; ctx[i ? "lineTo" : "moveTo"](x + r * Math.cos(a), y + r * Math.sin(a)); } ctx.closePath(); fillInk(ctx, PAL.steel[0], IN); circle(ctx, x, y, r * 0.35, PAL.dark[0], 0); }
  function rivet(ctx, x, y, r, col) { circle(ctx, x, y, r, col || PAL.dark[0], 0); circle(ctx, x - r * 0.3, y - r * 0.3, r * 0.35, "#FFFFFF", 0); }
  // numbers on instruments and chips: Arabic digits, no lone zero (it reads as a dot): «صفر» instead
  function numText(v, digits) { const r = Math.round(v * Math.pow(10, digits || 0)) / Math.pow(10, digits || 0); return r === 0 ? "صفر" : AR_DIGITS(r.toFixed(digits || 0)); }
  function label(ctx, text, x, y, size, col, bg) {
    ctx.save(); ctx.direction = "rtl"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.font = `800 ${size}px "Baloo Bhaijaan 2"`;
    if (bg) { const w = ctx.measureText(text).width + size * 0.8; rrect(ctx, x - w / 2, y - size * 0.62, w, size * 1.24, size * 0.35); fillInk(ctx, bg, IN); }
    ctx.fillStyle = C(col || INK); ctx.fillText(text, x, y + size * 0.06); ctx.restore();
  }

  // =====================================================================================================================
  // CONTAINERS: dallah, pot, kettle, tank, boiler, jug, cup, glass
  // =====================================================================================================================
  function dallah(ctx, p, s) {
    const k = (p.w || 260) / 260, M = mat(p.mat || "brass"), t = s.t;
    ctx.save(); ctx.scale(k, k);
    const foot = () => { ctx.beginPath(); ctx.moveTo(-66, 0); ctx.lineTo(66, 0); ctx.lineTo(56, -20); ctx.lineTo(-56, -20); ctx.closePath(); };
    const bowl = () => { ctx.beginPath(); ctx.moveTo(-58, -18); ctx.bezierCurveTo(-128, -24, -146, -130, -46, -198); ctx.lineTo(46, -198); ctx.bezierCurveTo(146, -130, 128, -24, 58, -18); ctx.closePath(); };
    const neck = () => { ctx.beginPath(); ctx.moveTo(-46, -196); ctx.quadraticCurveTo(-50, -252, -78, -298); ctx.lineTo(78, -298); ctx.quadraticCurveTo(50, -252, 46, -196); ctx.closePath(); };
    const spout = () => { ctx.beginPath(); ctx.moveTo(-100, -96); ctx.bezierCurveTo(-176, -124, -208, -236, -226, -326); ctx.lineTo(-206, -318); ctx.bezierCurveTo(-190, -246, -150, -180, -72, -166); ctx.closePath(); };
    const handle = () => { ctx.beginPath(); ctx.moveTo(52, -266); ctx.bezierCurveTo(156, -276, 168, -150, 108, -94); ctx.lineTo(94, -108); ctx.bezierCurveTo(140, -156, 130, -244, 50, -240); ctx.closePath(); };
    // the spout and the handle behind the body
    solid(ctx, spout, M[0], M[1], [-226, -326, -72, -96], { split: 0.55, hi: false });
    // the spout's open tip (or its stopper)
    if (!(s.plug > 0.5)) { ellipse(ctx, -216, -322, 12, 6, -0.5, "#2C2420", IN); }
    solid(ctx, handle, M[1], shade(M[1], 0.85), [50, -276, 168, -94], { hi: false });
    solid(ctx, foot, M[1], shade(M[1], 0.85), [-66, -20, 66, 0], { hi: false });
    solid(ctx, bowl, M[0], M[1], [-146, -198, 146, -18], { hiTop: 0.2, hiLen: 0.45 });
    solid(ctx, neck, M[0], M[1], [-78, -298, 78, -196], { hiTop: 0.15, hiLen: 0.6 });
    // the cutaway of the bowl: the water inside, boiling on the coals
    const open = s.open == null ? (p.open ? 1 : 0) : s.open;
    if (open > 0.01) {
      const win = () => { ctx.beginPath(); ctx.rect(lerp(150, -6, easeOut(open)), -192, 200, 172); };
      cutaway(ctx, bowl, win, 8, M[1], () => {
        if (s.heat > 0.01) { const g = ctx.createLinearGradient(0, -18, 0, -80); g.addColorStop(0, CA(PAL.heat[0], 0.55 * s.heat)); g.addColorStop(1, CA(PAL.heat[0], 0)); ctx.fillStyle = g; ctx.fillRect(-150, -90, 300, 72); }
        liquid(ctx, -140, 140, -20, -190, s.level == null ? 0.72 : s.level, t, { boil: s.boil || 0, colour: p.liquid === "coffee" ? PAL.coffee : PAL.water, seed: 5, bx0: -4, bx1: 132, bubbleK: 1.3 });
      });
    }
    // the waist band and the rim
    box(ctx, -54, -208, 108, 20, M[1], LW, 6);
    box(ctx, -84, -308, 168, 16, M[1], LW, 6);
    // decorative rings on the bowl (inner lines)
    ctx.beginPath(); ctx.moveTo(-118, -70); ctx.quadraticCurveTo(0, -56, 118, -70); ctx.lineWidth = lw(IN); ctx.strokeStyle = C(shade(M[1], 0.8)); if (open < 0.5) ctx.stroke();
    // the lid with its crest, unless it flew off (lidOff 0..1) or a screw cap sits there
    const off = s.lidOff || 0;
    if (off < 0.999 && !p.noLid) {
      ctx.save(); const a = clamp(1 - off * 1.4, 0, 1); ctx.globalAlpha *= a;
      ctx.translate(-160 * off, -420 * off + 300 * off * off); ctx.rotate(-1.6 * off);
      ctx.beginPath(); ctx.moveTo(-72, -308); ctx.bezierCurveTo(-68, -346, 68, -346, 72, -308); ctx.closePath(); fillInk(ctx, M[0], LW);
      ctx.save(); ctx.beginPath(); ctx.moveTo(-72, -308); ctx.bezierCurveTo(-68, -346, 68, -346, 72, -308); ctx.closePath(); ctx.clip(); ctx.fillStyle = C(M[1]); ctx.fillRect(30, -360, 60, 60); ctx.restore();
      ctx.beginPath(); ctx.moveTo(-72, -308); ctx.bezierCurveTo(-68, -346, 68, -346, 72, -308); ctx.lineWidth = lw(LW); ctx.strokeStyle = C(INK); ctx.stroke();
      ellipse(ctx, 0, -340, 20, 7, 0, M[1], IN);
      ctx.beginPath(); ctx.moveTo(-13, -342); ctx.quadraticCurveTo(-4, -372, 0, -394); ctx.quadraticCurveTo(4, -372, 13, -342); ctx.closePath(); fillInk(ctx, M[0], IN + 1);
      circle(ctx, 0, -400, 9, M[0], IN + 1);
      ctx.restore();
    }
    // a stopper on the spout's tip
    if (s.plug > 0.001) { ctx.save(); ctx.translate(-217, -323 - 60 * (1 - easeOut(clamp(s.plug, 0, 1)))); ctx.rotate(-0.5); box(ctx, -15, -16, 30, 22, PAL.dark[0], LW, 5); ctx.restore(); }
    ctx.restore();
    // steam out of the open spout's tip (in part units scaled)
    if ((s.steam || 0) > 0.01 && !(s.plug > 0.5)) steam(ctx, -218 * k, -330 * k, s.steam, t, { dir: -Math.PI / 2 - 0.12, reach: 340 * k, size: 34 * k, seed: 11, curl: 46 });
  }
  dallah.box = (p) => { const k = (p.w || 260) / 260; return [-230 * k, -405 * k, 170 * k, 0]; };
  dallah.mouth = (p) => { const k = (p.w || 260) / 260; return [[-218 * k, -330 * k], [0, -300 * k]]; };

  // a cooking pot (with lid) or a kettle: a rounded body, two handles or a spout and a top handle
  function pot(ctx, p, s) {
    const w = p.w || 300, h = p.h || w * 0.62, M = mat(p.mat || "steel"), t = s.t, kettle = p.kind === "kettle";
    const body = () => { rrect(ctx, -w / 2, -h, w, h, kettle ? w * 0.3 : 22); };
    if (kettle) { tube(ctx, [[w * 0.32, -h * 0.4], [w * 0.62, -h * 0.75], [w * 0.7, -h * 0.98]], 12, M[0], M[1]); }
    else { box(ctx, -w / 2 - 34, -h * 0.82, 40, 22, M[1], LW, 8); box(ctx, w / 2 - 6, -h * 0.82, 40, 22, M[1], LW, 8); }
    solid(ctx, body, M[0], M[1], [-w / 2, -h, w / 2, 0], { hiTop: 0.2 });
    const open = s.open == null ? (p.open ? 1 : 0) : s.open;
    if (open > 0.01) cutaway(ctx, body, () => { ctx.beginPath(); ctx.rect(lerp(w, -w * 0.05, easeOut(open)), -h + 14, w, h - 26); }, 8, M[1], () => {
      if (s.heat > 0.01) glow(ctx, 0, 0, w * 0.6, s.heat * 0.6, PAL.heat[0]);
      liquid(ctx, -w / 2, w / 2, -12, -h + 18, s.level == null ? 0.6 : s.level, t, { boil: s.boil || 0, colour: liquidColour(p), seed: 7 });
    });
    // the lid
    if (!(s.lidOff >= 0.999)) {
      ctx.save(); const off = s.lidOff || 0; ctx.globalAlpha *= clamp(1 - off * 1.4, 0, 1); ctx.translate(-120 * off, -260 * off); ctx.rotate(-1.2 * off);
      if (kettle) { ctx.beginPath(); ctx.moveTo(-w * 0.28, -h + 6); ctx.quadraticCurveTo(0, -h - 36, w * 0.28, -h + 6); ctx.closePath(); fillInk(ctx, M[1], LW); circle(ctx, 0, -h - 26, 12, PAL.dark[0], LW); ctx.beginPath(); ctx.moveTo(-w * 0.3, -h + 10); ctx.bezierCurveTo(-w * 0.3, -h - 110, w * 0.3, -h - 110, w * 0.3, -h + 10); ctx.lineWidth = lw(14); ctx.strokeStyle = C(INK); ctx.stroke(); ctx.lineWidth = lw(7); ctx.strokeStyle = C(PAL.dark[0]); ctx.stroke(); }
      else { box(ctx, -w / 2 - 8, -h - 18, w + 16, 22, M[1], LW, 10); box(ctx, -26, -h - 40, 52, 22, PAL.dark[0], LW, 8); }
      ctx.restore();
    }
    if ((s.steam || 0) > 0.01) steam(ctx, kettle ? w * 0.7 : 0, kettle ? -h * 0.98 : -h - 30, s.steam, t, { reach: 280, size: 26, seed: 13 });
  }
  pot.box = (p) => { const w = p.w || 300, h = p.h || w * 0.62; return [-w / 2 - 40, -h - 60, w / 2 + 40 + (p.kind === "kettle" ? w * 0.25 : 0), 0]; };
  pot.mouth = (p) => { const w = p.w || 300, h = p.h || w * 0.62; return [[p.kind === "kettle" ? w * 0.7 : 0, p.kind === "kettle" ? -h * 0.98 : -h - 30]]; };
  function liquidColour(p) { return p.liquid === "coffee" ? PAL.coffee : p.liquid === "milk" ? PAL.milk : p.liquid === "oil" ? "#E3B84A" : p.liquid === "juice" ? "#F29A3A" : PAL.water; }

  // a glass tank (water you can see), steel top and base; outlet at the bottom right
  function tank(ctx, p, s) {
    const w = p.w || 190, h = p.h || 420, t = s.t, glass = (p.mat || "glass") === "glass", M = mat(glass ? "steel" : p.mat);
    const body = () => { rrect(ctx, -w / 2, -h, w, h, 18); };
    if (glass) {
      body(); ctx.fillStyle = CA(PAL.glass, 0.45); ctx.fill();
      ctx.save(); body(); ctx.clip(); liquid(ctx, -w / 2, w / 2, -26, -h + 30, s.level == null ? 0.7 : s.level, t, { colour: liquidColour(p), seed: 21, bubbles: (s.flow || 0) * 6, boil: (s.boil || 0) });
      // highlights on the glass
      ctx.fillStyle = "rgba(255,255,255,0.55)"; rrect(ctx, -w / 2 + 14, -h + 40, 12, h - 90, 6); ctx.fill(); rrect(ctx, -w / 2 + 34, -h + 40, 5, h * 0.4, 3); ctx.fill();
      ctx.restore(); body(); ctx.lineWidth = lw(LW); ctx.strokeStyle = C(INK); ctx.stroke();
    } else {
      solid(ctx, body, M[0], M[1], [-w / 2, -h, w / 2, 0]);
      const open = s.open == null ? (p.open ? 1 : 0) : s.open;
      if (open > 0.01) cutaway(ctx, body, () => { ctx.beginPath(); ctx.rect(lerp(w, -w * 0.1, easeOut(open)), -h + 20, w, h - 40); }, 8, M[1], () => liquid(ctx, -w / 2, w / 2, -10, -h + 20, s.level == null ? 0.7 : s.level, t, { colour: liquidColour(p), seed: 22, boil: s.boil || 0 }));
    }
    // steel bands top and bottom, with bolts
    box(ctx, -w / 2 - 8, -h - 10, w + 16, 30, PAL.steel[1], LW, 8); box(ctx, -w / 2 - 8, -24, w + 16, 24, PAL.steel[1], LW, 6);
    for (const x of [-w / 2 + 10, w / 2 - 10]) { rivet(ctx, x, -h + 5, 5); rivet(ctx, x, -12, 5); }
    // a level scale on the glass
    if (glass) for (let i = 1; i <= 4; i++) line(ctx, [[w / 2 - 26, -h * (i / 5)], [w / 2 - 12, -h * (i / 5)]], IN);
  }
  tank.box = (p) => [-(p.w || 190) / 2 - 10, -(p.h || 420) - 12, (p.w || 190) / 2 + 10, 0];

  // the boiler: a copper cylinder on two steel legs; cutaway on the front shows the water and the heating coil
  function boiler(ctx, p, s) {
    const w = p.w || 260, h = p.h || 360, legs = p.legs == null ? 0 : p.legs, M = mat(p.mat || "copper"), t = s.t, heat = s.heat || 0;
    ctx.save(); ctx.translate(0, -legs);
    if (legs > 0) for (const x of [-w / 2 + 26, w / 2 - 26]) { box(ctx, x - 11, -6, 22, legs + 6, PAL.dark[0], LW, 4); box(ctx, x - 22, legs - 12, 44, 14, PAL.dark[1], LW, 4); }
    const body = () => { rrect(ctx, -w / 2, -h, w, h, w * 0.16); };
    solid(ctx, body, M[0], M[1], [-w / 2, -h, w / 2, 0], { hiTop: 0.14, hiLen: 0.62 });
    const open = s.open == null ? (p.open ? 1 : 0) : s.open;
    const wx0 = -w * 0.28, wy0 = -h + 34, wh = h - 70;
    if (open > 0.01) cutaway(ctx, body, () => { ctx.beginPath(); ctx.rect(lerp(w, wx0, easeOut(open)), wy0, w, wh); }, 10, M[1], () => {
      // the heat at the bottom, the water, the coil
      liquid(ctx, -w / 2, w / 2, wy0 + wh, wy0, s.level == null ? 0.82 : s.level, t, { boil: s.boil || 0, bubbles: heat * 16, bubbleK: 0.75, colour: PAL.water, seed: 31, amp: 2, bx0: wx0, bx1: w / 2 });
      coilShape(ctx, wx0 + 22, w / 2 - 10, wy0 + wh - 20, wy0 + wh * 0.66, heat, t);
    });
    // bands with rivets, the end caps' lines
    for (const y of [-h + 26, -28]) { line(ctx, [[-w / 2 + 6, y], [w / 2 - 6, y]], IN, shade(M[1], 0.7)); for (let i = 0; i < 7; i++) { const x = lerp(-w / 2 + 18, w / 2 - 18, i / 6); if (open > 0.5 && x > wx0 - 8 && y > wy0 - 8 && y < wy0 + wh + 8) continue; rivet(ctx, x, y + 0.5, 4, shade(M[1], 0.75)); } }
    // the inlet on the left, the outlet under it (to the group head)
    box(ctx, -w / 2 - 22, -h * 0.62, 26, 34, PAL.brass[1], LW, 5);
    box(ctx, -20, -6, 40, 20, PAL.brass[1], LW, 4);
    if (heat > 0.01) glow(ctx, w * 0.12, -h * 0.25, w * 0.75, heat * 0.55, PAL.heat[0]);
    if ((s.steam || 0) > 0.01) steam(ctx, w * 0.3, -h - 6, s.steam, t, { reach: 220, size: 22, seed: 37 });
    ctx.restore();
  }
  boiler.box = (p) => { const w = p.w || 260, h = p.h || 360, legs = p.legs || 0; return [-w / 2 - 24, -h - legs - 8, w / 2 + 8, 0]; };
  // a heating coil: a zigzag of loops between two terminals; heat 0..1 turns it from dark steel to orange to yellow
  function coilShape(ctx, x0, x1, yb, yt, heat, t) {
    // a helix on a level axis seen from the side: the back half of each turn darker and behind, the front half on top
    const n = 5, pitch = (x1 - x0) / n, R = (yb - yt) * 0.46, cy = lerp(yb, yt, 0.5), pts = [];
    for (let i = 0; i <= n * 24; i++) { const u = i / (n * 24), a = u * n * TAU; pts.push([lerp(x0 + pitch * 0.3, x1 - pitch * 0.3, u) + pitch * 0.42 * Math.sin(a), cy + R * Math.cos(a), Math.sin(a)]); }
    const hot = heat < 0.5 ? mix(PAL.dark[0], PAL.red[0], heat / 0.5) : mix(PAL.red[0], PAL.heat[0], (heat - 0.5) / 0.5 * 0.6);
    const runs = (front) => { const out = []; let cur = null; for (const q of pts) { if ((q[2] >= 0) === front) { if (!cur) { cur = []; out.push(cur); } cur.push([q[0], q[1]]); } else cur = null; } return out.filter((r) => r.length > 1); };
    if (heat > 0.05) { ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.lineJoin = "round"; ctx.lineCap = "round"; for (const r of runs(true)) { path(ctx, r); ctx.lineWidth = lw(24); ctx.strokeStyle = CA(PAL.heat[0], 0.22 * heat * (0.85 + 0.15 * Math.sin(t * 7))); ctx.stroke(); } ctx.restore(); }
    for (const r of runs(false)) tube(ctx, r, 5, shade(hot, 0.62), shade(hot, 0.5), 2.5);
    for (const r of runs(true)) tube(ctx, r, 6, hot, shade(hot, 0.8), 3);
    // the two terminals
    box(ctx, x0 - 14, yb - 36, 18, 40, PAL.dark[0], IN + 1, 3); box(ctx, x1 - 4, yb - 36, 18, 40, PAL.dark[0], IN + 1, 3);
  }
  function coil(ctx, p, s) { const w = p.w || 200, h = p.h || 80; coilShape(ctx, -w / 2, w / 2, 0, -h, s.heat || 0, s.t); if ((s.heat || 0) > 0.01) glow(ctx, 0, -h / 2, w * 0.7, s.heat * 0.6, PAL.heat[0]); }
  coil.box = (p) => [-(p.w || 200) / 2 - 16, -(p.h || 80) - 10, (p.w || 200) / 2 + 16, 4];

  // a small glass cup (espresso) or a tea glass; coffee rises with its crema
  function cup(ctx, p, s) {
    const w = p.w || 90, h = p.h || 84, t = s.t, glassy = p.kind === "glass" || (p.mat || "glass") === "glass";
    const body = () => { ctx.beginPath(); ctx.moveTo(-w / 2, -h); ctx.lineTo(w / 2, -h); ctx.lineTo(w * 0.4, -10); ctx.quadraticCurveTo(w * 0.38, 0, w * 0.3, 0); ctx.lineTo(-w * 0.3, 0); ctx.quadraticCurveTo(-w * 0.38, 0, -w * 0.4, -10); ctx.closePath(); };
    if (p.kind !== "glass") { ctx.beginPath(); ctx.arc(w * 0.5, -h * 0.55, h * 0.24, -Math.PI / 2, Math.PI / 2); ctx.lineWidth = lw(16); ctx.strokeStyle = C(INK); ctx.stroke(); ctx.lineWidth = lw(7); ctx.strokeStyle = CA(glassy ? "#E9F5FA" : PAL.white[0], 1); ctx.stroke(); }
    if (glassy) { body(); ctx.fillStyle = CA(PAL.glass, 0.5); ctx.fill(); }
    else solid(ctx, body, PAL.white[0], PAL.white[1], [-w / 2, -h, w / 2, 0]);
    const lv = s.level || 0;
    if (lv > 0.001) {
      ctx.save(); body(); ctx.clip();
      const top = lerp(-8, -h + 10, lv), col = liquidColour(Object.assign({ liquid: "coffee" }, p));
      ctx.fillStyle = C(col); ctx.fillRect(-w, top, 2 * w, h);
      if ((p.liquid || "coffee") === "coffee") { const cr = Math.min(14, 4 + lv * 14); ctx.fillStyle = C(PAL.crema); ctx.fillRect(-w, top, 2 * w, cr); const R = rng(9); for (let i = 0; i < 10; i++) circle(ctx, lerp(-w / 2, w / 2, R()), top + R() * cr, 2 + R() * 2, shade(PAL.crema, 1.25), 0); }
      ctx.restore();
    }
    if (glassy) { ctx.save(); body(); ctx.clip(); ctx.fillStyle = "rgba(255,255,255,0.6)"; rrect(ctx, -w / 2 + 12, -h + 12, 8, h - 30, 4); ctx.fill(); ctx.restore(); }
    body(); ctx.lineWidth = lw(LW); ctx.strokeStyle = C(INK); ctx.stroke();
    if ((s.steam || 0) > 0.01) steam(ctx, 0, -h - 6, s.steam, t, { reach: 160, size: 14, seed: 43, curl: 22 });
  }
  cup.box = (p) => [-(p.w || 90) / 2 - 4, -(p.h || 84) - 4, (p.w || 90) / 2 + 26, 0];

  // a steel milk jug: the milk spins (a vortex) and froths (the foam rises)
  function jug(ctx, p, s) {
    const w = p.w || 150, h = p.h || 180, t = s.t, M = mat(p.mat || "steel");
    const body = () => { ctx.beginPath(); ctx.moveTo(-w * 0.42, -h); ctx.lineTo(w * 0.36, -h); ctx.lineTo(w * 0.52, -h - 16); ctx.lineTo(w * 0.5, -h + 14); ctx.quadraticCurveTo(w * 0.5, -h * 0.4, w * 0.5, -12); ctx.quadraticCurveTo(w * 0.5, 0, w * 0.38, 0); ctx.lineTo(-w * 0.38, 0); ctx.quadraticCurveTo(-w * 0.5, 0, -w * 0.5, -12); ctx.quadraticCurveTo(-w * 0.5, -h * 0.4, -w * 0.42, -h); ctx.closePath(); };
    ctx.beginPath(); ctx.moveTo(-w * 0.46, -h * 0.82); ctx.bezierCurveTo(-w * 0.86, -h * 0.82, -w * 0.86, -h * 0.25, -w * 0.48, -h * 0.25); ctx.lineWidth = lw(20); ctx.strokeStyle = C(INK); ctx.stroke(); ctx.lineWidth = lw(10); ctx.strokeStyle = C(M[1]); ctx.stroke();
    solid(ctx, body, M[0], M[1], [-w / 2, -h, w / 2, 0]);
    const open = s.open == null ? (p.open ? 1 : 0) : s.open;
    if (open > 0.01) cutaway(ctx, body, () => { ctx.beginPath(); ctx.rect(lerp(w, -w * 0.32, easeOut(open)), -h + 16, w, h - 28); }, 7, M[1], () => {
      const fr = s.froth || 0, lv = (s.level == null ? 0.55 : s.level) + 0.25 * fr;
      liquid(ctx, -w / 2, w / 2, -10, -h + 16, lv, t, { colour: PAL.milk, seed: 51, amp: 2 + 4 * (s.spin || 0) });
      // the vortex
      if ((s.spin || 0) > 0.01) { const cy = lerp(-10, -h + 16, lv * 0.55); for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.ellipse(w * 0.08, cy + i * 14 - 20, w * (0.28 - i * 0.05), 9 - i, 0, t * 9 * s.spin + i, t * 9 * s.spin + i + 3.6); ctx.lineWidth = lw(3); ctx.strokeStyle = CA("#C9BFAE", 0.8 * s.spin); ctx.stroke(); } }
      // the foam on top
      if (fr > 0.01) { const top = lerp(-10, -h + 16, lv); ctx.fillStyle = C("#FFFDF8"); ctx.fillRect(-w, top - 2, 2 * w, 26 * fr + 6); const R = rng(53); for (let i = 0; i < 18; i++) circle(ctx, lerp(-w / 2, w / 2, R()), top + R() * (24 * fr + 4), 2 + R() * 3, "#EDE6DA", 0); }
    });
  }
  jug.box = (p) => [-(p.w || 150) * 0.86, -(p.h || 180) - 18, (p.w || 150) * 0.54, 0];

  // =====================================================================================================================
  // HEAT: coal bed, flame, heater coil (above)
  // =====================================================================================================================
  function coals(ctx, p, s) {
    const w = p.w || 320, t = s.t, heat = s.heat == null ? 1 : s.heat, R = rng(p.seed || 4);
    // the glow on the ground under the coals
    glow(ctx, 0, -30, w * 0.9, 0.85 * heat, PAL.heat[0]);
    // a ring of stones at the back
    for (let i = 0; i < 6; i++) { const x = lerp(-w * 0.46, w * 0.46, i / 5), r = 26 + R() * 8; ellipse(ctx, x, -34 - R() * 6, r * 1.1, r * 0.8, 0, i % 2 ? "#B8A182" : "#A68E70", LW); }
    // the coals: lumps with glowing cracks
    const lumps = [];
    for (let i = 0; i < 16; i++) { const u = (i + 0.5) / 16, x = lerp(-w * 0.42, w * 0.42, u) + (R() - 0.5) * 20, y = -12 - 26 * Math.sin(Math.PI * u) - R() * 14, r = 22 + R() * 14; lumps.push([x, y, r, R(), R()]); }
    lumps.sort((a, b) => a[1] - b[1]);
    for (const [x, y, r, a, b] of lumps) {
      const n = 6, pts = []; for (let k = 0; k < n; k++) { const ang = k * TAU / n + a, rr = r * (0.78 + 0.3 * hash(x, k)); pts.push([x + rr * Math.cos(ang), y + rr * 0.72 * Math.sin(ang)]); }
      const hot = heat * (0.45 + 0.55 * noise1(t * 1.3 + a * 10, 3));
      path(ctx, pts, true); ctx.fillStyle = C(b > 0.62 ? mix(PAL.coal[0], PAL.heat[0], hot * 0.85) : PAL.coal[0]); ctx.fill();
      // glowing cracks
      ctx.save(); path(ctx, pts, true); ctx.clip();
      ctx.beginPath(); ctx.moveTo(x - r * 0.6, y + r * 0.1); ctx.lineTo(x - r * 0.1, y - r * 0.15); ctx.lineTo(x + r * 0.2, y + r * 0.2); ctx.lineTo(x + r * 0.7, y - r * 0.1);
      ctx.lineWidth = lw(4); ctx.strokeStyle = CA(hot > 0.6 ? PAL.heat[1] : PAL.heat[0], clamp(hot * 1.2, 0, 1)); ctx.stroke(); ctx.restore();
      path(ctx, pts, true); ctx.lineWidth = lw(IN + 1); ctx.strokeStyle = C(INK); ctx.stroke();
    }
    // small flames licking between the coals
    if (heat > 0.25 && !p.noFlame) for (let i = 0; i < 5; i++) { const x = lerp(-w * 0.3, w * 0.3, i / 4) + 8 * Math.sin(t * 3 + i), hh = (36 + 30 * noise1(t * 4 + i * 3, 9)) * heat; flameShape(ctx, x, -34 - 12 * Math.sin(Math.PI * (i / 4)), 16, hh, t + i); }
    // embers rising
    for (let i = 0; i < Math.round(12 * heat); i++) { const ph = ((t * 0.7 + hash(i, 7)) % 1), x = lerp(-w * 0.35, w * 0.35, hash(i, 8)) + 18 * Math.sin(ph * 6 + i), y = -40 - ph * 260; circle(ctx, x, y, 3.5 * (1 - ph) + 1, ph < 0.6 ? PAL.heat[1] : PAL.heat[0], 0); }
    // stones in front
    for (let i = 0; i < 5; i++) { const x = lerp(-w * 0.44, w * 0.44, i / 4) + (R() - 0.5) * 10, r = 24 + R() * 8; ellipse(ctx, x, -6, r * 1.15, r * 0.62, 0, i % 2 ? "#C2AC8C" : "#AD9576", LW); line(ctx, [[x - r * 0.5, -10], [x + r * 0.1, -16]], IN, "#8E7A60"); }
  }
  coals.box = (p) => [-(p.w || 320) / 2 - 20, -110, (p.w || 320) / 2 + 20, 4];
  function flameShape(ctx, x, y, w, h, t) {
    const sway = 6 * Math.sin(t * 7.3);
    const f = (k) => { ctx.beginPath(); ctx.moveTo(x - w * k, y); ctx.bezierCurveTo(x - w * k * 1.1, y - h * 0.45 * k, x + sway - w * 0.2, y - h * 0.8 * k, x + sway, y - h * k); ctx.bezierCurveTo(x + sway + w * 0.2, y - h * 0.8 * k, x + w * k * 1.1, y - h * 0.45 * k, x + w * k, y); ctx.quadraticCurveTo(x, y + w * 0.5 * k, x - w * k, y); ctx.closePath(); };
    f(1); fillInk(ctx, PAL.heat[0], IN + 0.5); f(0.55); fillInk(ctx, PAL.heat[1], 0);
  }
  function flame(ctx, p, s) { const h = (p.h || 120) * (s.heat == null ? 1 : s.heat) * (0.85 + 0.15 * noise1(s.t * 5, 2)); if (h < 2) return; glow(ctx, 0, -h * 0.4, h * 1.2, (s.heat == null ? 1 : s.heat) * 0.6); flameShape(ctx, 0, 0, (p.w || 50) / 2, h, s.t); flameShape(ctx, -(p.w || 50) * 0.35, 0, (p.w || 50) * 0.3, h * 0.6, s.t + 1.3); flameShape(ctx, (p.w || 50) * 0.35, 0, (p.w || 50) * 0.3, h * 0.65, s.t + 2.1); }
  flame.box = (p) => [-(p.w || 50), -(p.h || 120) - 10, (p.w || 50), 0];

  // =====================================================================================================================
  // READINGS AND CONTROLS: gauge, thermometer, switch, light, wire, battery, panel
  // =====================================================================================================================
  // a round pressure gauge on a short stem: the needle sweeps to `value` of `max`, the number under it
  function gauge(ctx, p, s) {
    const r = (p.w || 130) / 2, max = p.max || 12, v = clamp(s.value || 0, 0, max * 1.05), stem = p.stem == null ? 30 : p.stem, t = s.t;
    if (stem > 0) { box(ctx, -12, -stem - 4, 24, stem + 4, PAL.brass[1], LW, 3); bolt(ctx, 0, -6, 13, 0.3); }
    const cy = -stem - r;
    circle(ctx, 0, cy, r, PAL.steel[1], LW); circle(ctx, 0, cy, r * 0.84, "#FBF8F1", IN);
    // the dial: 270 degrees, a red zone at the end
    const a0 = Math.PI * 0.75, a1 = Math.PI * 2.25, ang = (x) => a0 + (a1 - a0) * x / max;
    ctx.beginPath(); ctx.arc(0, cy, r * 0.68, ang(max * 0.78), a1); ctx.lineWidth = lw(r * 0.12); ctx.strokeStyle = C(PAL.red[0]); ctx.stroke();
    // ticks: one a unit up to 15 (a big one every 3, labelled); a larger scale gets about 12 ticks on a round step
    const nice = (x) => { const e = Math.pow(10, Math.floor(Math.log10(x))), f = x / e; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * e; };
    const step = max <= 15 ? 1 : nice(max / 12), bigStep = step * 3, isBig = (x) => Math.abs(x / bigStep - Math.round(x / bigStep)) < 1e-6;
    for (let x = 0; x <= max + 1e-9; x += step) { const a = ang(x), big = isBig(x); line(ctx, [[r * (big ? 0.56 : 0.62) * Math.cos(a), cy + r * (big ? 0.56 : 0.62) * Math.sin(a)], [r * 0.74 * Math.cos(a), cy + r * 0.74 * Math.sin(a)]], big ? 3 : 1.8); }
    if (r >= 40 && !p.plain) for (const i of [1, 2, 3, 4].map((k) => k * bigStep).filter((x) => x <= max + 1e-9)) { const a = ang(i); label(ctx, AR_DIGITS(Math.round(i)), r * 0.4 * Math.cos(a), cy + r * 0.4 * Math.sin(a), r * (i >= 1000 ? 0.12 : 0.17), INK); }
    // the needle with a little life when it moves
    const jit = (s.live ? 0.012 * Math.sin(t * 31) : 0), a = ang(v) + jit;
    ctx.beginPath(); ctx.moveTo(-r * 0.08 * Math.sin(a), cy + r * 0.08 * Math.cos(a)); ctx.lineTo(r * 0.7 * Math.cos(a), cy + r * 0.7 * Math.sin(a)); ctx.lineTo(r * 0.08 * Math.sin(a), cy - r * 0.08 * Math.cos(a)); ctx.closePath(); fillInk(ctx, PAL.red[0], IN);
    circle(ctx, 0, cy, r * 0.1, PAL.dark[0], IN);
    if (!p.plain && r >= 40) label(ctx, numText(v, 0) + (p.unit ? " " + p.unit : ""), 0, cy + r * 0.48, r * 0.2, INK);
    // the glass shine
    ctx.beginPath(); ctx.arc(0, cy, r * 0.8, Math.PI * 1.1, Math.PI * 1.45); ctx.lineWidth = lw(5); ctx.strokeStyle = "rgba(255,255,255,0.7)"; ctx.stroke();
  }
  gauge.box = (p) => { const r = (p.w || 130) / 2, stem = p.stem == null ? 30 : p.stem; return [-r - 4, -stem - 2 * r - 4, r + 4, 0]; };
  // a thermometer: glass column on a plate, the red column climbs to `value` of `max`, the number on a chip on top
  function thermo(ctx, p, s) {
    const w = p.w || 64, h = p.h || 330, max = p.max || 120, v = clamp(s.value || 0, 0, max);
    box(ctx, -w / 2, -h, w, h, "#FBF8F1", LW, w * 0.45);
    const tx = -w * 0.08, tw = w * 0.28, top = -h + 24, bot = -46;
    box(ctx, tx - tw / 2, top, tw, bot - top + 6, "#E7E2D6", IN, tw / 2);
    const lev = lerp(bot, top + 6, v / max);
    box(ctx, tx - tw * 0.3, lev, tw * 0.6, bot - lev + 8, PAL.red[0], 0, tw * 0.3);
    circle(ctx, tx, -30, w * 0.26, PAL.red[0], LW);
    circle(ctx, tx - w * 0.08, -36, w * 0.07, "#FF9A8A", 0);
    for (let i = 1; i < 10; i++) { const y = lerp(bot, top + 6, i / 10); line(ctx, [[tx + tw * 0.7, y], [tx + tw * 0.7 + (i % 5 === 0 ? 16 : 9), y]], 2); }
    // the number alone on its chip (a degree ring next to Arabic digits reads as «٥»; the unit is said and on the counter)
    if (!p.plain) { const fs = Math.max(26, w * 0.5); label(ctx, numText(v, 0), 0, -h - 30, fs, INK, "#FFFFFF"); }
  }
  thermo.box = (p) => [-(p.w || 64) / 2 - 30, -(p.h || 330) - 64, (p.w || 64) / 2 + 30, 0];
  // a switch on a plate, a light (bulb), a battery, a wire (along a path), a control panel with lamps
  function switchPart(ctx, p, s) { const w = p.w || 70; box(ctx, -w / 2, -w * 1.4, w, w * 1.4, PAL.white[0], LW, 8); const on = (s.on || 0) > 0.5; box(ctx, -w * 0.18, -w * 1.05, w * 0.36, w * 0.7, PAL.dark[0], IN, 6); box(ctx, -w * 0.14, on ? -w * 1.02 : -w * 0.68, w * 0.28, w * 0.32, on ? PAL.green[0] : PAL.red[0], IN, 4); }
  switchPart.box = (p) => [-(p.w || 70) / 2, -(p.w || 70) * 1.4, (p.w || 70) / 2, 0];
  // a bulb on a socket; `color` red, yellow, green, blue, white or "#rrggbb" (default warm yellow); off it keeps a dim
  // tint of its colour, so three lamps read as red, yellow and green before they light
  const LAMP = { red: ["#FF5A4A", "#FFB3A8"], yellow: ["#FFD23F", "#FFE9A0"], green: ["#45C96A", "#B9F2C6"], blue: ["#4DA3F0", "#BFE0FF"], white: ["#FFF6D8", "#FFFFFF"] };
  function light(ctx, p, s) { const r = (p.w || 70) / 2, on = clamp(s.on || 0, 0, 1), lc = LAMP[p.color] || (/^#/.test(p.color || "") ? [p.color, p.color] : null), lit = lc ? lc[0] : "#FFE27A", halo = lc ? lc[1] : "#FFE9A0", off = lc ? mix("#E6E0D2", lc[0], 0.3) : "#EFE9DA"; box(ctx, -r * 0.55, -r * 0.7, r * 1.1, r * 0.7, PAL.dark[0], LW, 4); if (on > 0.01) glow(ctx, 0, -r * 1.7, r * 4, on, halo); circle(ctx, 0, -r * 1.7, r, mix(off, lit, on), LW); line(ctx, [[-r * 0.3, -r * 1.4], [0, -r * 1.9], [r * 0.3, -r * 1.4]], IN); }
  light.box = (p) => { const r = (p.w || 70) / 2; return [-r - 4, -r * 2.8, r + 4, 0]; };
  function battery(ctx, p, s) { const w = p.w || 90, h = p.h || 160, lv = s.level == null ? 1 : s.level; box(ctx, -w * 0.18, -h - 14, w * 0.36, 18, PAL.steel[1], LW, 4); solid(ctx, () => rrect(ctx, -w / 2, -h, w, h, 12), PAL.dark[0], PAL.dark[1], [-w / 2, -h, w / 2, 0]); box(ctx, -w / 2 + 12, -h + 16 + (h - 32) * (1 - lv), w - 24, (h - 32) * lv, lv > 0.3 ? PAL.green[0] : PAL.red[0], IN, 6); label(ctx, "+", 0, -h + 30, 26, "#FFFFFF"); }
  battery.box = (p) => [-(p.w || 90) / 2, -(p.h || 160) - 16, (p.w || 90) / 2, 0];
  function panel(ctx, p, s) { const w = p.w || 220, h = p.h || 160; solid(ctx, () => rrect(ctx, -w / 2, -h, w, h, 14), PAL.steel[0], PAL.steel[1], [-w / 2, -h, w / 2, 0], { split: 0.8 }); box(ctx, -w / 2 + 16, -h + 16, w - 32, h * 0.34, "#22312B", IN, 6); label(ctx, numText(s.value || 0, 0), 0, -h + 16 + h * 0.17, h * 0.2, "#7CF0A2"); for (let i = 0; i < 3; i++) { const on = (s.on || 0) > i / 3; circle(ctx, lerp(-w * 0.3, w * 0.3, i / 2), -h * 0.32, 13, on ? [PAL.green[0], PAL.yellow[0], PAL.red[0]][i] : "#6B6F72", IN); } }
  panel.box = (p) => [-(p.w || 220) / 2, -(p.h || 160), (p.w || 220) / 2, 0];

  // =====================================================================================================================
  // FLOW: pipe (any path: straight, bends, T), hose, valve, tap, nozzle, wand
  // =====================================================================================================================
  // a pipe along p.path (world points relative to the anchor); s.draw 0..1 draws it along its path; s.flow 0..1 shows
  // the water inside (a cut-open stripe) and arrows marching along it
  function pipe(ctx, p, s) {
    const pts = p.path || [[0, 0], [200, 0]], r = p.r || 14, M = mat(p.mat || "copper"), d = s.draw == null ? 1 : s.draw, t = s.t;
    const L = [0]; for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const total = L[L.length - 1], upto = total * clamp(d, 0, 1);
    if (upto < 1) return;
    const at = (q) => { for (let i = 1; i < pts.length; i++) if (q <= L[i] || i === pts.length - 1) { const u = (q - L[i - 1]) / Math.max(1e-6, L[i] - L[i - 1]); return [lerp(pts[i - 1][0], pts[i][0], u), lerp(pts[i - 1][1], pts[i][1], u), Math.atan2(pts[i][1] - pts[i - 1][1], pts[i][0] - pts[i - 1][0])]; } return [pts[0][0], pts[0][1], 0]; };
    const shown = [pts[0]]; for (let i = 1; i < pts.length; i++) { if (L[i] <= upto) shown.push(pts[i]); else { const q = at(upto); shown.push([q[0], q[1]]); break; } }
    if (p.kind === "hose") tube(ctx, shown, r, PAL.dark[0], PAL.dark[1]); else tube(ctx, shown, r, M[0], M[1]);
    // the flow: a water stripe inside, white arrows marching (the pipe reads as cut open along its middle)
    const f = clamp(s.flow || 0, 0, 1);
    if (f > 0.01) {
      ctx.save(); ctx.globalAlpha *= clamp(f * 2, 0, 1);
      path(ctx, shown); ctx.lineJoin = "round"; ctx.lineCap = "round"; ctx.lineWidth = r * 0.95; ctx.strokeStyle = C(p.liquid === "coffee" ? PAL.coffee : p.liquid === "steam" ? "#E8E4DC" : p.liquid === "air" ? "#DCEFF8" : p.liquid === "fuel" ? "#E2A12E" : PAL.water); ctx.stroke();
      const gap = Math.max(40, r * 4), off = (t * (90 + 200 * f)) % gap;
      for (let q = off; q < upto - r; q += gap) { const [x, y, a] = at(q); ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.beginPath(); ctx.moveTo(-r * 0.42, -r * 0.38); ctx.lineTo(r * 0.28, 0); ctx.lineTo(-r * 0.42, r * 0.38); ctx.lineWidth = lw(3.2); ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.strokeStyle = "#FFFFFF"; ctx.stroke(); ctx.restore(); }
      ctx.restore();
    }
    // collars at the joints and the ends
    // smoke or steam out of the open end (an exhaust): s.steam
    if ((s.steam || 0) > 0.01 && d >= 0.999) { const n = pts.length, a = Math.atan2(pts[n - 1][1] - pts[n - 2][1], pts[n - 1][0] - pts[n - 2][0]); steam(ctx, pts[n - 1][0], pts[n - 1][1], s.steam, t, { dir: a - 0.25, reach: 240, size: 20, seed: 61, curl: 26 }); }
    if (p.collars !== false) for (let i = 0; i < shown.length; i++) { if (i > 0 && i < shown.length - 1 || i === 0 || (i === shown.length - 1 && d >= 0.999)) { const a = i < shown.length - 1 ? Math.atan2(shown[i + 1][1] - shown[i][1], shown[i + 1][0] - shown[i][0]) : Math.atan2(shown[i][1] - shown[i - 1][1], shown[i][0] - shown[i - 1][0]); ctx.save(); ctx.translate(shown[i][0], shown[i][1]); ctx.rotate(a + (i > 0 && i < shown.length - 1 ? Math.PI / 4 : 0)); box(ctx, -r * 0.45, -r * 1.3, r * 0.9, r * 2.6, M[1], IN + 1, 3); ctx.restore(); } }
    // the pipe's growing tip: a bright ring while it draws
    if (d < 0.999 && d > 0) { const q = at(upto); circle(ctx, q[0], q[1], r * 1.05, shade(M[0], 1.3), IN + 1); }
  }
  pipe.box = (p) => { const pts = p.path || [[0, 0], [200, 0]], r = (p.r || 14) + 8; return [Math.min(...pts.map((q) => q[0])) - r, Math.min(...pts.map((q) => q[1])) - r, Math.max(...pts.map((q) => q[0])) + r, Math.max(...pts.map((q) => q[1])) + r]; };
  // a valve (a wheel on a body), a safety valve that hisses, a tap, a nozzle
  function valve(ctx, p, s) {
    const w = p.w || 70, t = s.t;
    if (p.safety) {
      box(ctx, -w * 0.3, -w * 0.9, w * 0.6, w * 0.9, PAL.brass[0], LW, 6); box(ctx, -w * 0.42, -w * 1.06, w * 0.84, w * 0.2, PAL.brass[1], LW, 4);
      const lift = (s.hiss || 0) * 6 * (0.6 + 0.4 * Math.sin(t * 40));
      ctx.beginPath(); for (let i = 0; i <= 8; i++) { const y = -w * 1.06 - i * 5 - lift * i / 8; ctx[i ? "lineTo" : "moveTo"](i % 2 ? w * 0.16 : -w * 0.16, y); } ctx.lineWidth = lw(3); ctx.strokeStyle = C(INK); ctx.stroke();
      box(ctx, -w * 0.3, -w * 1.06 - 46 - lift, w * 0.6, 12, PAL.red[0], IN + 1, 4);
      if ((s.hiss || 0) > 0.01) steam(ctx, w * 0.3, -w * 0.8, s.hiss, t, { dir: -0.35, reach: 240, size: 16, speed: 2.4, life: 0.7, n: 18, curl: 14, seed: 61 });
      return;
    }
    box(ctx, -w / 2, -w * 0.6, w, w * 0.6, PAL.brass[0], LW, 8); box(ctx, -w * 0.1, -w * 1.0, w * 0.2, w * 0.42, PAL.dark[0], LW, 3);
    ctx.save(); ctx.translate(0, -w * 1.02); ctx.rotate((s.spin || 0) * t * 6 + (s.angle || 0)); ellipse(ctx, 0, 0, w * 0.46, w * 0.13, 0, PAL.red[0], LW); for (let i = 0; i < 3; i++) line(ctx, [[0, 0], [w * 0.4 * Math.cos(i * 2.1), w * 0.1 * Math.sin(i * 2.1)]], 3); ctx.restore();
  }
  valve.box = (p) => [-(p.w || 70) / 2 - 10, -(p.w || 70) * 1.1 - 60, (p.w || 70) / 2 + 60, 0];
  function tap(ctx, p, s) { const w = p.w || 120; tube(ctx, [[0, 0], [0, -w * 0.4], [w * 0.7, -w * 0.4], [w * 0.7, -w * 0.15]], 12, PAL.steel[0], PAL.steel[1]); box(ctx, w * 0.12, -w * 0.72, w * 0.22, w * 0.26, PAL.red[0], LW, 6); if ((s.pour || 0) > 0.01) stream(ctx, w * 0.7, -w * 0.15, w * 0.7, (p.to || 200), 9 * s.pour, PAL.water, s.t); }
  tap.box = (p) => [-16, -(p.w || 120) * 0.75, (p.w || 120) * 0.8, 0];
  function nozzle(ctx, p, s) { const w = p.w || 60; ctx.beginPath(); ctx.moveTo(-w / 2, 0); ctx.lineTo(w / 2, 0); ctx.lineTo(w * 0.16, w * 0.9); ctx.lineTo(-w * 0.16, w * 0.9); ctx.closePath(); fillInk(ctx, PAL.brass[0], LW); if ((s.flow || 0) > 0.01) steam(ctx, 0, w, s.flow, s.t, { dir: Math.PI / 2, reach: 200, size: 18, speed: 2, life: 0.8, seed: 63, curl: 10 }); }
  nozzle.box = (p) => [-(p.w || 60) / 2, -4, (p.w || 60) / 2, (p.w || 60)];
  // a water jet leaving a nozzle or a hose end: an arc from its origin (put it at the tip), `angle` degrees above level
  // (30), out to `reach` (600) where it lands `drop` below the tip (0), `w` thick (22); to the right (flip: left);
  // state `flow` 0..1 grows it out and thickens it; drops splash where it lands
  function jet(ctx, p, s) {
    const f = clamp(s.flow || 0, 0, 1.5); if (f <= 0.01) return;
    const t = s.t, R = (p.reach || 600) * Math.min(1, f), T = Math.tan((p.angle == null ? 30 : p.angle) * Math.PI / 180), wid = (p.w || 22) * (0.55 + 0.45 * Math.min(1, f)), drop = (p.drop || 0) * Math.min(1, f);
    const k = drop + T * R, at = (u) => [R * u, -T * R * u + k * u * u + 1.4 * Math.sin(t * 17 + u * 11) * u];
    const path = () => { ctx.beginPath(); for (let i = 0; i <= 28; i++) { const q = at(i / 28); i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]); } };
    ctx.save(); ctx.lineCap = "round"; ctx.lineJoin = "round";
    path(); ctx.lineWidth = lw(wid + 6); ctx.strokeStyle = C(INK); ctx.stroke();
    path(); ctx.lineWidth = lw(wid); ctx.strokeStyle = C(PAL.water); ctx.stroke();
    path(); ctx.setLineDash([wid * 1.1, wid * 1.9]); ctx.lineDashOffset = -t * 260; ctx.lineWidth = lw(Math.max(2, wid * 0.28)); ctx.strokeStyle = CA("#FFFFFF", 0.7); ctx.stroke(); ctx.setLineDash([]);
    const e = at(1);
    for (let i = 0; i < 7; i++) { const ph = (t * 1.7 + i / 7) % 1, ang = Math.PI * (0.15 + 0.7 * ((i * 0.37) % 1)), d = 18 + 46 * ph; circle(ctx, e[0] + Math.cos(ang) * d * 0.9, e[1] - Math.sin(ang) * d * (1 - ph) * 1.4 + 20 * ph * ph, Math.max(2, wid * 0.32 * (1 - ph)), PAL.water, 2); }
    ctx.restore();
  }
  jet.box = (p) => { const R = p.reach || 600, T = Math.tan((p.angle == null ? 30 : p.angle) * Math.PI / 180), drop = p.drop || 0, k = drop + T * R, w = p.w || 22; const u = k > 0 ? clamp(T * R / (2 * k), 0, 1) : 1, top = Math.min(0, -T * R * u + k * u * u); return [-w, top - w, R + 60, Math.max(0, drop) + w + 20]; };
  // a falling stream (water, coffee), from (x, y) down to y1, wobbling
  function stream(ctx, x, y, x1, y1, wid, col, t) {
    if (wid <= 0.2) return;
    ctx.beginPath(); const n = 16;
    for (let i = 0; i <= n; i++) { const u = i / n, yy = lerp(y, y1, u), xx = lerp(x, x1, u * u) + 1.6 * Math.sin(t * 20 + u * 12) * u, ww = wid * (1 - 0.35 * u); i ? ctx.lineTo(xx - ww / 2, yy) : ctx.moveTo(xx - ww / 2, yy); }
    for (let i = n; i >= 0; i--) { const u = i / n, yy = lerp(y, y1, u), xx = lerp(x, x1, u * u) + 1.6 * Math.sin(t * 20 + u * 12) * u, ww = wid * (1 - 0.35 * u); ctx.lineTo(xx + ww / 2, yy); }
    ctx.closePath(); ctx.fillStyle = C(col); ctx.fill(); ctx.lineWidth = lw(2); ctx.strokeStyle = C(INK); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x - wid * 0.15, y + 6); ctx.lineTo(lerp(x, x1, 0.5) - wid * 0.1, lerp(y, y1, 0.6)); ctx.lineWidth = lw(Math.max(1.2, wid * 0.18)); ctx.strokeStyle = CA("#FFFFFF", 0.45); ctx.stroke();
  }
  // a steam wand: a pivot ball on the machine, a steel tube that swings (s.angle, degrees from straight down), a tip
  function wand(ctx, p, s) {
    const L = p.h || 300, t = s.t, a = (s.angle == null ? (p.angle || 0) : s.angle) * Math.PI / 180;
    circle(ctx, 0, 0, 20, PAL.steel[1], LW);
    const ex = Math.sin(a) * L, ey = Math.cos(a) * L, mx = Math.sin(a) * L * 0.18, my = Math.cos(a) * L * 0.18;
    tube(ctx, [[0, 0], [mx, my], [ex, ey]], 9, PAL.steel[0], PAL.steel[1]);
    box(ctx, -24, -46, 48, 26, PAL.dark[0], LW, 6);
    ctx.save(); ctx.translate(ex, ey); ctx.rotate(-a); box(ctx, -10, -6, 20, 26, PAL.dark[0], LW, 4); ctx.restore();
    if ((s.steam || 0) > 0.01 && p.free) steam(ctx, ex, ey + 20, s.steam, t, { dir: Math.PI / 2, reach: 120, size: 16, speed: 2, life: 0.8, seed: 71 });
  }
  wand.box = (p) => { const L = p.h || 300; return [-30, -50, L * 0.75, L + 30]; };
  wand.tip = (p, s) => { const L = p.h || 300, a = (s && s.angle != null ? s.angle : (p.angle || 0)) * Math.PI / 180; return [Math.sin(a) * L, Math.cos(a) * L + 24]; };

  // =====================================================================================================================
  // MACHINES: pump, motor, fan, gear, belt, wheel, axle, piston, spring, lever
  // =====================================================================================================================
  // an electric pump: a finned motor on a base, a brass pump head whose front is cut open to show the impeller
  function pump(ctx, p, s) {
    const w = p.w || 240, h = p.h || 170, t = s.t, sp = s.spin || 0, run = s.run == null ? sp : s.run;
    const jx = run > 0.01 ? 1.6 * Math.sin(t * 61) * run : 0, jy = run > 0.01 ? 1.2 * Math.sin(t * 47) * run : 0;
    box(ctx, -w / 2 - 10, -22, w + 20, 22, PAL.dark[0], LW, 5); for (const x of [-w / 2 + 6, w / 2 - 6]) bolt(ctx, x, -11, 8, 0.2);
    ctx.save(); ctx.translate(jx, jy);
    // the motor
    const mw = w * 0.58, mx0 = -w / 2, my0 = -h + 10;
    const motor = () => rrect(ctx, mx0, my0, mw, h - 34, 26);
    solid(ctx, motor, PAL.steel[0], PAL.steel[1], [mx0, my0, mx0 + mw, -24], { split: 0.7, flat: true });
    for (let i = 1; i < 7; i++) line(ctx, [[mx0 + mw * i / 7, my0 + 14], [mx0 + mw * i / 7, -38]], 2.4, shade(PAL.steel[1], 0.75));
    box(ctx, mx0 - 14, my0 + 18, 18, h - 70, PAL.steel[1], LW, 6);
    // a lamp: green when it runs
    circle(ctx, mx0 + mw * 0.5, my0 - 4, 10, run > 0.3 ? PAL.green[0] : "#8A8E90", IN + 1);
    if (run > 0.3) glow(ctx, mx0 + mw * 0.5, my0 - 4, 40, run * 0.7, "#9CF5A8");
    // the coupling and the pump head
    box(ctx, mx0 + mw - 4, -h * 0.55, 26, 30, PAL.dark[0], IN + 1, 4);
    const hx = mx0 + mw + 22 + (w - mw - 22) / 2, hy = -h * 0.5, hr = Math.min((w - mw - 22) / 2, h * 0.42);
    circle(ctx, hx, hy, hr, PAL.brass[0], LW);
    ctx.save(); ctx.beginPath(); ctx.arc(hx, hy, hr, 0, TAU); ctx.clip(); ctx.beginPath(); ctx.arc(hx + hr * 0.55, hy + hr * 0.2, hr * 1.1, 0, TAU); ctx.fillStyle = C(PAL.brass[1]); ctx.fill(); ctx.restore();
    // the cut-open window with the impeller
    const ir = hr * 0.66;
    ctx.save(); ctx.beginPath(); ctx.arc(hx, hy, ir, 0, TAU); ctx.clip(); ctx.fillStyle = C(sp > 0.05 ? PAL.water : "#2C2420"); ctx.fillRect(hx - ir, hy - ir, 2 * ir, 2 * ir);
    const rot = t * 14 * sp + (p.seed || 0);
    for (let i = 0; i < 6; i++) { const a = rot + i * TAU / 6; ctx.beginPath(); ctx.moveTo(hx, hy); ctx.quadraticCurveTo(hx + ir * 0.7 * Math.cos(a + 0.5), hy + ir * 0.7 * Math.sin(a + 0.5), hx + ir * 0.95 * Math.cos(a + 0.9), hy + ir * 0.95 * Math.sin(a + 0.9)); ctx.lineWidth = lw(6); ctx.strokeStyle = C(PAL.steel[0]); ctx.lineCap = "round"; ctx.stroke(); ctx.lineWidth = lw(2); ctx.strokeStyle = C(INK); ctx.stroke(); }
    if (sp > 0.3) for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(hx, hy, ir * (0.45 + i * 0.18), rot * 0.9 + i, rot * 0.9 + i + 1.4); ctx.lineWidth = lw(2.5); ctx.strokeStyle = CA("#FFFFFF", 0.55); ctx.stroke(); }
    ctx.restore();
    const pat = hatchFill(ctx, PAL.brass[1]); ctx.beginPath(); ctx.arc(hx, hy, ir + 4, 0, TAU); ctx.lineWidth = 10; ctx.strokeStyle = pat; ctx.stroke(); ctx.beginPath(); ctx.arc(hx, hy, ir, 0, TAU); ctx.lineWidth = lw(IN); ctx.strokeStyle = C(INK); ctx.stroke();
    circle(ctx, hx, hy, ir * 0.18, PAL.dark[0], IN);
    // the inlet (left low) and the outlet (top)
    box(ctx, hx - 16, hy - hr - 30, 32, 34, PAL.brass[1], LW, 4);
    ctx.restore();
  }
  pump.box = (p) => { const w = p.w || 240, h = p.h || 170; return [-w / 2 - 26, -h - 30, w / 2 + 14, 0]; };
  pump.ports = (p) => { const w = p.w || 240, h = p.h || 170, mw = w * 0.58, hx = -w / 2 + mw + 22 + (w - mw - 22) / 2, hr = Math.min((w - mw - 22) / 2, h * 0.42); return { out: [hx, -h * 0.5 - hr - 30], in: [hx + hr, -h * 0.5] }; };
  function motor(ctx, p, s) { const w = p.w || 200, h = p.h || 130, sp = s.spin || 0, t = s.t; solid(ctx, () => rrect(ctx, -w / 2, -h, w * 0.8, h - 16, 22), PAL.steel[0], PAL.steel[1], [-w / 2, -h, w * 0.3, -16], { flat: true }); for (let i = 1; i < 6; i++) line(ctx, [[-w / 2 + w * 0.8 * i / 6, -h + 12], [-w / 2 + w * 0.8 * i / 6, -28]], 2.4, PAL.steel[1]); box(ctx, w * 0.3 - 4, -h * 0.6, w * 0.2, 22, PAL.dark[0], LW, 4); ctx.save(); ctx.translate(w * 0.5, -h * 0.6 + 11); ctx.rotate(t * 20 * sp); box(ctx, -6, -20, 12, 40, PAL.red[0], IN, 3); ctx.restore(); box(ctx, -w / 2 - 6, -18, w * 0.8 + 12, 18, PAL.dark[0], LW, 4); }
  motor.box = (p) => [-(p.w || 200) / 2 - 8, -(p.h || 130) - 6, (p.w || 200) / 2 + 26, 0];
  function fan(ctx, p, s) { const r = (p.w || 220) / 2, t = s.t, sp = s.spin || 0; box(ctx, -12, -r - 10, 24, r + 10, PAL.dark[0], LW, 4); box(ctx, -r * 0.5, -16, r, 16, PAL.dark[0], LW, 5); const cy = -r - 24; circle(ctx, 0, cy, r, CA(PAL.steel[0], 0.25), LW); ctx.save(); ctx.translate(0, cy); ctx.rotate(t * 16 * sp); for (let i = 0; i < 4; i++) { ctx.save(); ctx.rotate(i * TAU / 4); ctx.beginPath(); ctx.ellipse(0, -r * 0.48, r * 0.2, r * 0.42, 0.3, 0, TAU); fillInk(ctx, PAL.blue[0], IN + 1); ctx.restore(); } ctx.restore(); circle(ctx, 0, cy, r * 0.14, PAL.dark[0], IN + 1); for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.arc(0, cy, r * (0.35 + i * 0.12), 0, TAU); ctx.lineWidth = lw(1.5); ctx.strokeStyle = CA(INK, 0.4); ctx.stroke(); } }
  fan.box = (p) => { const r = (p.w || 220) / 2; return [-r - 4, -2 * r - 30, r + 4, 0]; };
  function gearShape(ctx, r, teeth, rot, face) { ctx.beginPath(); const n = teeth * 2; for (let i = 0; i <= n * 3; i++) { const a = rot + i * TAU / (n * 3), k = Math.floor(i / 3) % 2 ? 0.82 : 1; ctx[i ? "lineTo" : "moveTo"](r * k * Math.cos(a), r * k * Math.sin(a)); } ctx.closePath(); fillInk(ctx, face, LW); circle(ctx, 0, 0, r * 0.5, shade(face, 0.85), IN); circle(ctx, 0, 0, r * 0.16, PAL.dark[0], IN); }
  function gear(ctx, p, s) { const r = (p.w || 160) / 2; ctx.save(); ctx.translate(0, -r); gearShape(ctx, r, p.teeth || 12, (s.spin || 0) * s.t * (p.dir || 1) * 3 + (p.phase || 0), mat(p.mat || "steel")[0]); ctx.restore(); }
  gear.box = (p) => { const r = (p.w || 160) / 2; return [-r, -2 * r, r, 0]; };
  function wheel(ctx, p, s) { const r = (p.w || 180) / 2, rot = (s.spin || 0) * s.t * 4 + (s.angle || 0); ctx.save(); ctx.translate(0, -r); circle(ctx, 0, 0, r, PAL.black[0], LW); circle(ctx, 0, 0, r * 0.68, PAL.steel[0], IN + 1); ctx.rotate(rot); for (let i = 0; i < (p.spokes || 6); i++) { const a = i * TAU / (p.spokes || 6); line(ctx, [[0, 0], [r * 0.66 * Math.cos(a), r * 0.66 * Math.sin(a)]], p.spokes > 10 ? 2 : 5); } ctx.restore(); circle(ctx, 0, -r, r * 0.14, PAL.dark[0], IN + 1); }
  wheel.box = (p) => { const r = (p.w || 180) / 2; return [-r, -2 * r, r, 0]; };
  function axle(ctx, p, s) { const w = p.w || 300; box(ctx, -w / 2, -14, w, 28, PAL.dark[0], LW, 10); }
  axle.box = (p) => [-(p.w || 300) / 2, -16, (p.w || 300) / 2, 16];
  function belt(ctx, p, s) { const a = p.from || [0, 0], b = p.to || [200, 0], r1 = p.r1 || 40, r2 = p.r2 || 60, t = s.t, sp = s.spin || 0; ctx.beginPath(); ctx.moveTo(a[0], a[1] - r1); ctx.lineTo(b[0], b[1] - r2); ctx.arc(b[0], b[1], r2, -Math.PI / 2, Math.PI / 2); ctx.lineTo(a[0], a[1] + r1); ctx.arc(a[0], a[1], r1, Math.PI / 2, Math.PI * 1.5); ctx.lineWidth = lw(16); ctx.strokeStyle = C(INK); ctx.stroke(); ctx.lineWidth = lw(9); ctx.strokeStyle = C(PAL.black[0]); ctx.setLineDash([14, 10]); ctx.lineDashOffset = -t * 120 * sp; ctx.stroke(); ctx.setLineDash([]); }
  belt.box = (p) => { const a = p.from || [0, 0], b = p.to || [200, 0], r = Math.max(p.r1 || 40, p.r2 || 60) + 10; return [Math.min(a[0], b[0]) - r, Math.min(a[1], b[1]) - r, Math.max(a[0], b[0]) + r, Math.max(a[1], b[1]) + r]; };
  function piston(ctx, p, s) { const w = p.w || 110, h = p.h || 260, u = s.pump != null ? 0.5 + 0.5 * Math.sin(s.t * 10 * s.pump) : (s.press || 0); const cyl = () => rrect(ctx, -w / 2, -h, w, h * 0.7, 10); solid(ctx, cyl, PAL.steel[0], PAL.steel[1], [-w / 2, -h, w / 2, -h * 0.3]); const py = -h + 12 + u * h * 0.4; ctx.save(); cyl(); ctx.clip(); ctx.fillStyle = C("#2C2420"); ctx.fillRect(-w / 2 + 12, -h + 8, w - 24, h * 0.7 - 16); box(ctx, -w / 2 + 12, py, w - 24, 40, PAL.dark[0], IN, 4); ctx.restore(); box(ctx, -12, py + 40, 24, h * 0.3 + h - (py + 40) - h * 0.0 + 0 - (h - (-py)) * 0, PAL.steel[1], LW, 4); box(ctx, -w * 0.6, -18, w * 1.2, 18, PAL.dark[0], LW, 4); }
  piston.box = (p) => [-(p.w || 110) * 0.6, -(p.h || 260), (p.w || 110) * 0.6, 0];
  function spring(ctx, p, s) { const w = p.w || 60, h = (p.h || 160) * (1 - 0.4 * (s.press || 0)); ctx.beginPath(); for (let i = 0; i <= 16; i++) { const y = -h * i / 16; ctx[i ? "lineTo" : "moveTo"](i % 2 ? w / 2 : -w / 2, y); } ctx.lineWidth = lw(12); ctx.strokeStyle = C(INK); ctx.lineJoin = "round"; ctx.stroke(); ctx.lineWidth = lw(6); ctx.strokeStyle = C(PAL.steel[0]); ctx.stroke(); }
  spring.box = (p) => [-(p.w || 60) / 2 - 6, -(p.h || 160), (p.w || 60) / 2 + 6, 0];
  function lever(ctx, p, s) { const L = p.w || 220, a = (s.angle || 0) * Math.PI / 180; box(ctx, -22, -40, 44, 40, PAL.dark[0], LW, 6); ctx.save(); ctx.translate(0, -30); ctx.rotate(-a); box(ctx, -10, -L, 20, L, PAL.steel[0], LW, 8); circle(ctx, 0, -L, 22, PAL.red[0], LW); ctx.restore(); circle(ctx, 0, -30, 10, PAL.steel[1], IN); }
  lever.box = (p) => [-(p.w || 220) * 0.8, -(p.w || 220) - 60, (p.w || 220) * 0.8, 0];

  // =====================================================================================================================
  // STRUCTURE: frame, shelf, door, lid, screw cap, filter, basket, handle, button; the coffee parts; the body shell
  // =====================================================================================================================
  function frame(ctx, p, s) { const w = p.w || 400, h = p.h || 300, M = mat(p.mat || "dark"); for (const x of [-w / 2, w / 2 - 22]) box(ctx, x, -h, 22, h, M[0], LW, 4); box(ctx, -w / 2 - 6, -h - 4, w + 12, 24, M[0], LW, 4); box(ctx, -w / 2, -h * 0.45, w, 18, M[1], LW, 3); for (const x of [-w / 2 + 11, w / 2 - 11]) { rivet(ctx, x, -h + 8, 5); rivet(ctx, x, -h * 0.45 + 9, 5); } }
  frame.box = (p) => [-(p.w || 400) / 2 - 8, -(p.h || 300) - 6, (p.w || 400) / 2 + 8, 0];
  function shelf(ctx, p, s) { const w = p.w || 360; box(ctx, -w / 2, -24, w, 24, mat(p.mat || "wood")[0], LW, 4); box(ctx, -w / 2 + 20, 0, 18, 40, mat(p.mat || "wood")[1], LW, 3); box(ctx, w / 2 - 38, 0, 18, 40, mat(p.mat || "wood")[1], LW, 3); }
  shelf.box = (p) => [-(p.w || 360) / 2, -26, (p.w || 360) / 2, 40];
  function door(ctx, p, s) { const w = p.w || 160, h = p.h || 260, a = clamp(s.open == null ? 0 : s.open, 0, 1), ww = w * (1 - 0.8 * a); box(ctx, -w / 2, -h, w, h, "#2C2420", LW, 6); solid(ctx, () => rrect(ctx, -w / 2, -h, ww, h, 6), mat(p.mat || "steel")[0], mat(p.mat || "steel")[1], [-w / 2, -h, -w / 2 + ww, 0], { split: 0.8 }); circle(ctx, -w / 2 + ww - 18, -h / 2, 9, PAL.dark[0], IN); }
  door.box = (p) => [-(p.w || 160) / 2, -(p.h || 260), (p.w || 160) / 2, 0];
  function lid(ctx, p, s) { const w = p.w || 200; box(ctx, -w / 2, -22, w, 22, mat(p.mat || "steel")[0], LW, 8); box(ctx, -w * 0.12, -42, w * 0.24, 22, PAL.dark[0], LW, 6); }
  lid.box = (p) => [-(p.w || 200) / 2, -44, (p.w || 200) / 2, 0];
  // a screw cap: threads that turn while it goes down (s.turn), a knurled top
  function cap(ctx, p, s) {
    const w = p.w || 170, h = p.h || 70, M = mat(p.mat || "steel"), ph = (s.turn || 0) * 9;
    const b = () => rrect(ctx, -w / 2, -h, w, h, 10); solid(ctx, b, M[0], M[1], [-w / 2, -h, w / 2, 0], { flat: true, split: 0.72, hi: false });
    ctx.save(); b(); ctx.clip(); for (let i = -1; i < 8; i++) { const x = -w / 2 + ((i * w / 7 + ph * w / 7) % (w * 8 / 7)); line(ctx, [[x, -h + 4], [x + 8, -4]], 2, shade(M[1], 0.7)); } ctx.restore();
    b(); ctx.lineWidth = lw(LW); ctx.strokeStyle = C(INK); ctx.stroke();
    box(ctx, -w / 2 - 8, -10, w + 16, 14, M[1], LW, 4);
    box(ctx, -w * 0.3, -h - 16, w * 0.6, 18, PAL.dark[0], LW, 6);
  }
  cap.box = (p) => [-(p.w || 170) / 2 - 10, -(p.h || 70) - 20, (p.w || 170) / 2 + 10, 4];
  function filter(ctx, p, s) { const w = p.w || 160, h = p.h || 40; box(ctx, -w / 2, -h, w, h, PAL.steel[0], LW, 8); ctx.save(); rrect(ctx, -w / 2, -h, w, h, 8); ctx.clip(); for (let x = -w / 2; x < w / 2; x += 12) line(ctx, [[x, -h], [x, 0]], 1.6, PAL.steel[1]); for (let y = -h; y < 0; y += 10) line(ctx, [[-w / 2, y], [w / 2, y]], 1.6, PAL.steel[1]); ctx.restore(); rrect(ctx, -w / 2, -h, w, h, 8); ctx.lineWidth = lw(LW); ctx.strokeStyle = C(INK); ctx.stroke(); }
  filter.box = (p) => [-(p.w || 160) / 2, -(p.h || 40), (p.w || 160) / 2, 0];
  function basket(ctx, p, s) { const w = p.w || 200, h = p.h || 120; ctx.beginPath(); ctx.moveTo(-w / 2, -h); ctx.lineTo(w / 2, -h); ctx.lineTo(w * 0.4, 0); ctx.lineTo(-w * 0.4, 0); ctx.closePath(); fillInk(ctx, mat(p.mat || "wood")[0], LW); ctx.save(); ctx.clip(); for (let i = -6; i < 10; i++) line(ctx, [[-w / 2 + i * 26, -h], [-w / 2 + i * 26 + 60, 0]], 2, mat(p.mat || "wood")[1]); ctx.restore(); box(ctx, -w / 2 - 8, -h - 10, w + 16, 16, mat(p.mat || "wood")[1], LW, 6); }
  basket.box = (p) => [-(p.w || 200) / 2 - 10, -(p.h || 120) - 12, (p.w || 200) / 2 + 10, 0];
  function handle(ctx, p, s) { const w = p.w || 140; ctx.beginPath(); ctx.moveTo(-w / 2, 0); ctx.bezierCurveTo(-w / 2, -w * 0.6, w / 2, -w * 0.6, w / 2, 0); ctx.lineWidth = lw(26); ctx.strokeStyle = C(INK); ctx.stroke(); ctx.lineWidth = lw(16); ctx.strokeStyle = C(PAL.black[0]); ctx.stroke(); }
  handle.box = (p) => [-(p.w || 140) / 2 - 14, -(p.w || 140) * 0.5, (p.w || 140) / 2 + 14, 8];
  function button(ctx, p, s) { const r = (p.w || 50) / 2, d = (s.press || 0) * 6; box(ctx, -r * 1.3, -r * 0.7, r * 2.6, r * 0.7, PAL.dark[0], LW, 4); ellipse(ctx, 0, -r * 0.7 - r * 0.5 + d, r, r * 0.55, 0, mat(p.mat || "red")[0], LW); }
  button.box = (p) => [-(p.w || 50) * 0.7, -(p.w || 50), (p.w || 50) * 0.7, 0];

  // the group head: a chrome block under the boiler, with its locking collar
  function group(ctx, p, s) {
    const w = p.w || 150, h = p.h || 96, M = mat(p.mat || "steel");
    const b = () => { ctx.beginPath(); ctx.moveTo(-w * 0.42, -h); ctx.lineTo(w * 0.42, -h); ctx.lineTo(w * 0.5, -h * 0.42); ctx.lineTo(w * 0.5, -h * 0.18); ctx.lineTo(-w * 0.5, -h * 0.18); ctx.lineTo(-w * 0.5, -h * 0.42); ctx.closePath(); };
    solid(ctx, b, M[0], M[1], [-w / 2, -h, w / 2, -h * 0.18], { split: 0.7 });
    box(ctx, -w * 0.56, -h * 0.22, w * 1.12, h * 0.22, PAL.dark[0], LW, 6);
    for (const x of [-w * 0.3, w * 0.3]) rivet(ctx, x, -h * 0.66, 5);
    // a shower of water under it while the shot runs
    if ((s.flow || 0) > 0.01) { ctx.save(); ctx.globalAlpha *= clamp(s.flow * 2, 0, 1); for (let i = 0; i < 7; i++) { const x = lerp(-w * 0.36, w * 0.36, i / 6), ph = (s.t * 3 + i * 0.37) % 1; line(ctx, [[x, 4 + ph * 10], [x, 12 + ph * 10]], 2.4, PAL.water); } ctx.restore(); }
  }
  group.box = (p) => [-(p.w || 150) * 0.58, -(p.h || 96), (p.w || 150) * 0.58, 2];
  // the portafilter: a steel basket with ground coffee (cut open), a black handle out to the right, two spouts under
  function portafilter(ctx, p, s) {
    const w = p.w || 140, h = p.h || 56, t = s.t, hl = p.handle || 190;
    // the handle
    ctx.beginPath(); ctx.moveTo(w * 0.44, -h * 0.62); ctx.lineTo(w * 0.44 + hl, -h * 0.62 + hl * 0.1); ctx.lineWidth = lw(34); ctx.lineCap = "round"; ctx.strokeStyle = C(INK); ctx.stroke(); ctx.lineWidth = lw(24); ctx.strokeStyle = C(PAL.black[0]); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(w * 0.44 + 30, -h * 0.62 + 1); ctx.lineTo(w * 0.44 + hl - 10, -h * 0.62 + hl * 0.1 - 6); ctx.lineWidth = lw(5); ctx.strokeStyle = CA("#FFFFFF", 0.3); ctx.stroke();
    const b = () => { ctx.beginPath(); ctx.moveTo(-w / 2, -h); ctx.lineTo(w / 2, -h); ctx.lineTo(w * 0.38, 0); ctx.lineTo(-w * 0.38, 0); ctx.closePath(); };
    solid(ctx, b, PAL.steel[0], PAL.steel[1], [-w / 2, -h, w / 2, 0], { split: 0.72, hi: false });
    // the coffee inside, seen through the cut: a mound before the tamp, flat after it; wet and darker while the shot runs
    const tamp = clamp(s.press || 0, 0, 1), dose = s.level == null ? 1 : s.level;
    if (dose > 0.01) {
      ctx.save(); b(); ctx.clip(); const top = -h + 10 + 10 * tamp, mound = 20 * (1 - tamp) * dose;
      ctx.beginPath(); ctx.moveTo(-w, 0); ctx.lineTo(-w, top + 4); ctx.quadraticCurveTo(0, top - mound * 2, w, top + 4); ctx.lineTo(w, 0); ctx.closePath();
      ctx.fillStyle = C(mix("#6B4A30", PAL.coffee, clamp(s.wet || 0, 0, 1))); ctx.fill();
      const R = rng(81); for (let i = 0; i < 40; i++) circle(ctx, lerp(-w * 0.45, w * 0.45, R()), lerp(top, -6, R()), 1.6 + R() * 1.6, R() > 0.5 ? "#8A6240" : "#4A3020", 0);
      ctx.restore(); b(); ctx.lineWidth = lw(LW); ctx.strokeStyle = C(INK); ctx.stroke();
    }
    box(ctx, -w * 0.56, -h - 8, w * 1.12, 14, PAL.steel[1], LW, 5);
    // the two spouts
    for (const x of [-w * 0.16, w * 0.16]) { ctx.beginPath(); ctx.moveTo(x - 10, 0); ctx.lineTo(x + 10, 0); ctx.lineTo(x + 5, 24); ctx.lineTo(x - 5, 24); ctx.closePath(); fillInk(ctx, PAL.steel[1], IN + 1); }
    box(ctx, -w * 0.24, -4, w * 0.48, 12, PAL.steel[1], IN + 1, 4);
    // the pour: two thin streams down to p.to (the cup's rim, in the part's units)
    const pr = s.pour || 0;
    if (pr > 0.01) for (const x of [-w * 0.16, w * 0.16]) stream(ctx, x, 24, x * 0.35, (p.to || 160), 7 * pr, PAL.coffee, t + x);
  }
  portafilter.box = (p) => [-(p.w || 140) * 0.56, -(p.h || 56) - 10, (p.w || 140) * 0.44 + (p.handle || 190) + 16, 28];
  // the tamper: a steel disc with a wooden knob; s.press 0..1 pushes it down by p.travel
  function tamper(ctx, p, s) {
    const w = p.w || 110, d = (s.press || 0) * (p.travel || 0);
    ctx.save(); ctx.translate(0, d);
    box(ctx, -w / 2, -26, w, 26, PAL.steel[0], LW, 6); box(ctx, -w * 0.12, -74, w * 0.24, 50, PAL.steel[1], LW, 4);
    ctx.beginPath(); ctx.ellipse(0, -110, w * 0.3, 42, 0, 0, TAU); fillInk(ctx, PAL.wood[0], LW); ctx.save(); ctx.beginPath(); ctx.ellipse(0, -110, w * 0.3, 42, 0, 0, TAU); ctx.clip(); ctx.fillStyle = C(PAL.wood[1]); ctx.fillRect(w * 0.08, -160, 60, 100); ctx.restore(); ctx.beginPath(); ctx.ellipse(0, -110, w * 0.3, 42, 0, 0, TAU); ctx.lineWidth = lw(LW); ctx.strokeStyle = C(INK); ctx.stroke();
    ctx.restore();
  }
  tamper.box = (p) => [-(p.w || 110) / 2, -154, (p.w || 110) / 2, 0];
  // the drip tray
  function tray(ctx, p, s) { const w = p.w || 260; box(ctx, -w / 2, -34, w, 34, PAL.steel[1], LW, 6); ctx.save(); rrect(ctx, -w / 2 + 10, -30, w - 20, 12, 4); ctx.clip(); ctx.fillStyle = C(PAL.dark[0]); ctx.fillRect(-w, -40, 2 * w, 40); for (let x = -w / 2 + 16; x < w / 2 - 10; x += 16) box(ctx, x, -30, 8, 12, PAL.steel[0], 0); ctx.restore(); }
  tray.box = (p) => [-(p.w || 260) / 2, -36, (p.w || 260) / 2, 0];
  // the body shell: panels that close around the insides (s.close 0..1): the left and right panels slide in from the
  // sides, the top drops; a window stays cut open over p.window [x0, y0, x1, y1] (hatched edge); a plain badge, no letters
  function shell(ctx, p, s) {
    const [x0, y0, x1, y1] = p.rect || [-420, -820, 420, 0], wn = p.window, c = clamp(s.close == null ? 1 : s.close, 0, 1), M = mat(p.mat || "steel"), A = mat(p.accent || "red");
    if (c <= 0.001) return;
    const u = (k) => easeOut(clamp(c * 1.6 - k, 0, 1));
    const gapL = (1 - u(0)) * -700, gapR = (1 - u(0.2)) * 700, gapT = (1 - u(0.45)) * -600;
    const hole = (cx) => { if (!wn) return; ctx.moveTo(wn[0], wn[1]); ctx.lineTo(wn[0], wn[3]); ctx.lineTo(wn[2], wn[3]); ctx.lineTo(wn[2], wn[1]); ctx.closePath(); };
    const mid = p.split != null ? p.split : (x0 + x1) / 2;
    // left panel (red accent body), right panel (steel), the top (steel), each with the window cut through it
    const panelL = () => { ctx.beginPath(); rrectPath(ctx, x0, y0 + 40, mid - x0, y1 - y0 - 40, 26); hole(); };
    const panelR = () => { ctx.beginPath(); rrectPath(ctx, mid, y0 + 40, x1 - mid, y1 - y0 - 40, 26); hole(); };
    ctx.save(); ctx.translate(gapL, 0); ctx.save(); panelL(); ctx.clip("evenodd"); ctx.fillStyle = C(A[0]); ctx.fillRect(x0 - 10, y0, mid - x0 + 20, y1 - y0 + 10); ctx.fillStyle = C(A[1]); ctx.fillRect(x0 - 10, y0, 40, y1 - y0 + 10); ctx.fillStyle = "rgba(255,255,255,0.22)"; ctx.fillRect(x0 + 40, y0 + 70, 12, (y1 - y0) * 0.6); ctx.restore(); panelL(); ctx.lineWidth = lw(LW); ctx.strokeStyle = C(INK); ctx.stroke(); for (const yy of [y0 + 70, y1 - 40]) { rivet(ctx, x0 + 22, yy, 5); rivet(ctx, mid - 18, yy, 5); } ctx.restore();
    ctx.save(); ctx.translate(gapR, 0); ctx.save(); panelR(); ctx.clip("evenodd"); ctx.fillStyle = C(M[0]); ctx.fillRect(mid - 10, y0, x1 - mid + 20, y1 - y0 + 10); ctx.fillStyle = C(M[1]); ctx.fillRect(x1 - 50, y0, 60, y1 - y0 + 10); ctx.restore(); panelR(); ctx.lineWidth = lw(LW); ctx.strokeStyle = C(INK); ctx.stroke(); for (const yy of [y0 + 70, y1 - 40]) { rivet(ctx, mid + 18, yy, 5); rivet(ctx, x1 - 22, yy, 5); } ctx.restore();
    // the hatched cut edge around the window (only once the panels are in)
    if (wn && c > 0.6) { ctx.save(); ctx.globalAlpha *= clamp((c - 0.6) / 0.3, 0, 1); const pat = hatchFill(ctx, A[1]); rrectPath(ctx, wn[0] - 14, wn[1] - 14, wn[2] - wn[0] + 28, wn[3] - wn[1] + 28, 12); ctx.moveTo(wn[0], wn[1]); ctx.lineTo(wn[0], wn[3]); ctx.lineTo(wn[2], wn[3]); ctx.lineTo(wn[2], wn[1]); ctx.closePath(); ctx.fillStyle = pat; ctx.fill("evenodd"); ctx.lineWidth = lw(IN); ctx.strokeStyle = C(INK); ctx.stroke(); ctx.restore(); }
    // the top
    ctx.save(); ctx.translate(0, gapT); box(ctx, x0 - 16, y0, x1 - x0 + 32, 52, M[1], LW, 14); box(ctx, x0 + 30, y0 - 22, x1 - x0 - 60, 26, M[0], LW, 8);
    // cups warming on top (two small ones) and a plain badge
    ctx.restore();
    if (c > 0.85 && p.badge !== false) { const bx = p.badgeAt ? p.badgeAt[0] : (x0 + mid) / 2, by = p.badgeAt ? p.badgeAt[1] : y0 + 130; ellipse(ctx, bx, by, 64, 30, 0, PAL.brass[0], LW); ellipse(ctx, bx, by, 48, 18, 0, PAL.brass[1], IN); }
  }
  function rrectPath(ctx, x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  shell.box = (p) => { const r = p.rect || [-420, -820, 420, 0]; return [r[0] - 16, r[1] - 24, r[2] + 16, r[3]]; };
  // a plain badge (no letters) or the user's own word
  function badge(ctx, p, s) { const w = p.w || 130; ellipse(ctx, 0, -w * 0.25, w / 2, w * 0.25, 0, PAL.brass[0], LW); if (p.word) label(ctx, p.word, 0, -w * 0.25, w * 0.18, INK); else ellipse(ctx, 0, -w * 0.25, w * 0.36, w * 0.14, 0, PAL.brass[1], IN); }
  badge.box = (p) => [-(p.w || 130) / 2, -(p.w || 130) * 0.5, (p.w || 130) / 2, 0];

  // a saddle seat on a short post (a bicycle's, a motorbike's)
  function seat(ctx, p, s) {
    const w = p.w || 150, M = mat(p.mat || "black");
    box(ctx, -8, -46, 16, 46, PAL.steel[1], LW, 3);
    ctx.beginPath(); ctx.moveTo(-w / 2, -56); ctx.quadraticCurveTo(-w / 2, -84, -w * 0.2, -82); ctx.lineTo(w / 2, -70); ctx.quadraticCurveTo(w / 2 + 8, -56, w / 2 - 10, -50); ctx.lineTo(-w / 2 + 10, -46); ctx.closePath(); fillInk(ctx, M[0], LW);
    line(ctx, [[-w * 0.3, -74], [w * 0.3, -66]], IN, shade(M[0], 1.6));
  }
  seat.box = (p) => [-(p.w || 150) / 2 - 4, -88, (p.w || 150) / 2 + 12, 0];

  // a vehicle's cab, facing right (flip: left): a body in `mat` (red), a sloped windscreen, a side window, a door, a
  // bumper and a headlamp (state `on`); its bottom edge sits 30 above y so the wheels show under it; no letters
  function cab(ctx, p, s) {
    const w = p.w || 320, h = p.h || 300, M = mat(p.mat || "red"), on = clamp(s.on || 0, 0, 1), GL = "#BFE3F4";
    ctx.beginPath(); ctx.moveTo(-w / 2, -30); ctx.lineTo(-w / 2, -h + 18); ctx.quadraticCurveTo(-w / 2, -h, -w / 2 + 18, -h); ctx.lineTo(w * 0.1, -h); ctx.lineTo(w * 0.4, -h * 0.56); ctx.lineTo(w / 2, -h * 0.52); ctx.lineTo(w / 2, -30); ctx.closePath(); fillInk(ctx, M[0], LW);
    ctx.fillStyle = C(M[1]); ctx.fillRect(-w / 2 + 6, -h * 0.32, w - 12, 16);
    ctx.beginPath(); ctx.moveTo(-w * 0.04, -h + 24); ctx.lineTo(w * 0.08, -h + 24); ctx.lineTo(w * 0.34, -h * 0.6); ctx.lineTo(-w * 0.04, -h * 0.6); ctx.closePath(); fillInk(ctx, GL, IN);
    ctx.save(); ctx.globalAlpha *= 0.75; line(ctx, [[w * 0.02, -h + 40], [w * 0.12, -h * 0.66]], 4, "#FFFFFF"); ctx.restore();
    box(ctx, -w * 0.42, -h + 24, w * 0.3, h * 0.34, GL, IN, 8);
    line(ctx, [[-w * 0.08, -h * 0.6], [-w * 0.08, -36]], IN); box(ctx, -w * 0.2, -h * 0.5, 34, 10, PAL.steel[1], IN, 4);
    box(ctx, w * 0.3, -62, w * 0.24, 30, PAL.steel[0], LW, 8);
    if (on > 0.01) glow(ctx, w / 2, -h * 0.4, 130, on, "#FFE9A0");
    circle(ctx, w * 0.45, -h * 0.4, 15, mix("#EFE9DA", "#FFE27A", on), LW);
  }
  cab.box = (p) => { const w = p.w || 320, h = p.h || 300; return [-w / 2 - 4, -h - 4, w / 2 + w * 0.04 + 6, 0]; };

  const KINDS = { dallah, pot, kettle: pot, tank, boiler, jug, cup, glass: cup, coals, flame, coil, gauge, thermo, switch: switchPart, light, battery, panel, seat,
    pipe, hose: pipe, valve, tap, nozzle, jet, cab, wand, pump, motor, fan, gear, belt, wheel, axle, piston, spring, lever,
    frame, shelf, door, lid, cap, filter, basket, handle, button, group, portafilter, tamper, tray, shell, badge };
  function draw(ctx, p, st) { const f = KINDS[p.kind]; if (f) f(ctx, p, st); }
  function bx(p) { const f = KINDS[p.kind]; return f && f.box ? f.box(p) : [-100, -100, 100, 0]; }
  window.Parts = { draw, box: bx, KINDS, steam, glow, stream, liquid, numText, label, flameShape, coilShape, solid, cutaway, wandTip: wand.tip, mouth: (p) => (KINDS[p.kind] && KINDS[p.kind].mouth ? KINDS[p.kind].mouth(p) : null), ports: (p) => (KINDS[p.kind] && KINDS[p.kind].ports ? KINDS[p.kind].ports(p) : null) };
})();
/* English footer: the parts library of «تحويل خام»: containers (dallah, pot, kettle, tank, boiler, jug, cup, glass), heat
 * (coal bed, flame, heater coil), readings and controls (gauge, thermometer, switch, light, battery, panel), flow (pipe,
 * hose, valve, safety valve, tap, nozzle, steam wand), machines (pump, motor, fan, gear, belt, wheel, axle, piston,
 * spring, lever), structure (frame, shelf, door, lid, screw cap, filter, basket, handle, button, group head,
 * portafilter, tamper, drip tray, body shell, plain badge), each drawn flat with a warm outline, one light step per
 * material and a hatched cutaway that shows liquids, bubbles, glow, steam and flow arrows. */
