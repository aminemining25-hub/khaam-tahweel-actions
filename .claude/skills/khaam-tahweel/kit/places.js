/* «تحويل خام» — the places: a flat backdrop behind the build and the ground it stands on.
 *   Places.draw(ctx, cam, view, place, t, opts)   place: desert | street | sea | yard | majlis | kitchen | wall
 * Outdoors: a soft sky (the only gradient), a sun disc, one far silhouette in a single flat tone, the ground band.
 * Indoors: a plain wall with one quiet detail, the floor. Every layer covers the whole frame at any camera.
 * No mosque, dome, minaret, flag, star or cross anywhere; no letters on anything.
 */
(function () {
  "use strict";
  const { C, CA, INK, PAL, shade, mix, clamp, lerp, rng, hash, layer, box, circle, ellipse, line, fillInk, path, lw } = window.K;
  const LW = 5;

  // the plan's "tone": "night" turns the sky dark blue and the sun into a moon (no stars: dots read as a symbol)
  const night = () => window.K.S.tone === "night";
  function sky(ctx, view, top, bottom) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (night()) { top = "#16204A"; bottom = "#34477E"; }
    const raw = (h) => (night() ? h : C(h));
    const g = ctx.createLinearGradient(0, 0, 0, view.H); g.addColorStop(0, raw(top || PAL.sky[0])); g.addColorStop(0.75, raw(bottom || PAL.sky[1])); g.addColorStop(1, raw(bottom || PAL.sky[1]));
    ctx.fillStyle = g; ctx.fillRect(0, 0, view.W, view.H);
  }
  function sun(ctx, cam, view, x, y, r) {
    if (night()) { layer(ctx, cam, 0.04, view); const g = ctx.createRadialGradient(x, y, r * 0.6, x, y, r * 2.2); g.addColorStop(0, "rgba(230,236,255,0.35)"); g.addColorStop(1, "rgba(230,236,255,0)"); ctx.fillStyle = g; ctx.fillRect(x - r * 3, y - r * 3, r * 6, r * 6); circle(ctx, x, y, r * 0.75, "#F3EFD8", 0); return; }
    const L = layer(ctx, cam, 0.04, view);
    const g = ctx.createRadialGradient(x, y, r * 0.8, x, y, r * 2.6); g.addColorStop(0, "rgba(255,246,214,0.75)"); g.addColorStop(1, "rgba(255,246,214,0)");
    ctx.fillStyle = g; ctx.fillRect(x - r * 3, y - r * 3, r * 6, r * 6);
    circle(ctx, x, y, r, "#FFF4CC", 0);
  }
  // the ground: a band from y 0 down, covering the layer's whole width; a lighter lip, a few marks
  function ground(ctx, cam, view, face, side, seed, marks) {
    const L = layer(ctx, cam, 1, view), x0 = L.x0 - 40, x1 = L.x1 + 40, y1 = Math.max(L.y1 + 40, 60);
    if (L.y1 < -2) return;
    ctx.fillStyle = C(face); ctx.fillRect(x0, 0, x1 - x0, y1);
    ctx.fillStyle = C(shade(face, 1.08)); ctx.fillRect(x0, 0, x1 - x0, 14);
    line(ctx, [[x0, 0], [x1, 0]], LW);
    if (marks !== false) {
      const R = rng(seed || 5);
      for (let i = 0; i < 46; i++) { const x = lerp(-2600, 2600, R()), y = 50 + R() * 900; if (x < x0 - 100 || x > x1 + 100 || y > y1) continue; const w = 50 + R() * 140; line(ctx, [[x, y], [x + w, y]], 3, side); }
      for (let i = 0; i < 9; i++) { const x = lerp(-2600, 2600, R()), y = 80 + R() * 600; if (x < x0 - 60 || x > x1 + 60 || y > y1) continue; const r = 12 + R() * 10; ctx.beginPath(); ctx.moveTo(x - r, y); ctx.quadraticCurveTo(x, y - r * 0.9, x + r, y); ctx.closePath(); fillInk(ctx, shade(face, 0.9), 2.5); }
    }
  }
  // a dune line far away: one flat tone
  function dunes(ctx, cam, view, tone, seed, d, base) {
    const L = layer(ctx, cam, d, view), R = rng(seed || 3);
    const y0 = base == null ? -40 : base, pts = [];
    for (let x = Math.floor(L.x0 / 200) * 200 - 400; x <= L.x1 + 400; x += 40) { const h = 90 + 70 * Math.sin(x * 0.0021 + 1.3) + 40 * Math.sin(x * 0.0057 + 0.4); pts.push([x, y0 - h]); }
    ctx.beginPath(); ctx.moveTo(pts[0][0], 4000); for (const q of pts) ctx.lineTo(q[0], q[1]); ctx.lineTo(pts[pts.length - 1][0], 4000); ctx.closePath(); ctx.fillStyle = C(tone); ctx.fill();
  }
  // a far skyline: plain blocks, flat roofs, a water tower, a crane; one flat tone
  function skyline(ctx, cam, view, tone, seed, d) {
    const L = layer(ctx, cam, d, view), R = rng(seed || 9);
    ctx.fillStyle = C(tone); ctx.beginPath();
    let x = -3000; while (x < 3000) { const w = 90 + R() * 160, h = 120 + R() * 320; if (x + w > L.x0 - 200 && x < L.x1 + 200) ctx.rect(x, -h - 30, w, h + 4000); x += w + R() * 30; }
    ctx.fill();
    // a water tower
    const tx = -680; ctx.beginPath(); ctx.rect(tx - 10, -380, 20, 400); ctx.fill(); ctx.beginPath(); ctx.ellipse(tx, -420, 70, 52, 0, 0, Math.PI * 2); ctx.fill();
  }
  function sea(ctx, cam, view, d) {
    const L = layer(ctx, cam, d, view);
    ctx.fillStyle = C("#5BB3E0"); ctx.fillRect(L.x0 - 100, -60, L.x1 - L.x0 + 200, 4000);
    for (let i = 0; i < 6; i++) line(ctx, [[L.x0 + (i * 397) % (L.x1 - L.x0), -30 + i * 9], [L.x0 + (i * 397) % (L.x1 - L.x0) + 90, -30 + i * 9]], 3, "#BFE3F4");
  }

  // ---------- indoors ----------
  function wall(ctx, cam, view, face, d) {
    const L = layer(ctx, cam, d, view);
    ctx.fillStyle = C(face); ctx.fillRect(L.x0 - 50, L.y0 - 50, L.x1 - L.x0 + 100, (L.y1 - L.y0) + 4000);
    return L;
  }
  // a majlis corner: a warm wall with a woven band, a window with plain bars, floor cushions along the wall, a carpet
  function majlis(ctx, cam, view, t, o) {
    o = o || {};
    const L = wall(ctx, cam, view, "#EAD3AE", 0.92);
    // a darker skirting band low on the wall and a woven band (zigzags) at cushion height
    ctx.fillStyle = C("#D9BC90"); ctx.fillRect(L.x0 - 50, -560, L.x1 - L.x0 + 100, 12);
    // high on the wall: a wooden cornice and a sadu strip (red, black and cream zigzags) along the whole wall
    ctx.fillStyle = C("#C9A877"); ctx.fillRect(L.x0 - 50, -2140, L.x1 - L.x0 + 100, 70); line(ctx, [[L.x0 - 50, -2070], [L.x1 + 50, -2070]], LW);
    ctx.save(); ctx.beginPath(); ctx.rect(L.x0 - 50, -1640, L.x1 - L.x0 + 100, 84); ctx.clip(); ctx.fillStyle = C("#8E2F2A"); ctx.fillRect(L.x0 - 50, -1640, L.x1 - L.x0 + 100, 84);
    ctx.fillStyle = C("#2C2420"); ctx.fillRect(L.x0 - 50, -1612, L.x1 - L.x0 + 100, 28); zigzag(ctx, L.x0 - 40, L.x1 + 40, -1598, 22, "#F1E4C8"); zigzag(ctx, L.x0 - 40, L.x1 + 40, -1628, 12, "#E2B04A"); zigzag(ctx, L.x0 - 40, L.x1 + 40, -1568, 12, "#E2B04A"); ctx.restore();
    line(ctx, [[L.x0 - 50, -1640], [L.x1 + 50, -1640]], 3); line(ctx, [[L.x0 - 50, -1556], [L.x1 + 50, -1556]], 3);
    const wx = o.windowX == null ? -520 : o.windowX, wy = o.windowY == null ? -1470 : o.windowY, ww = o.windowW || 330, wh = o.windowH || 500;
    // a window with plain bars and the sky behind it
    box(ctx, wx - ww / 2, wy, ww, wh, "#BFE3F4", LW, 10);
    ctx.save(); ctx.beginPath(); ctx.rect(wx - ww / 2, wy, ww, wh); ctx.clip(); ctx.fillStyle = C("#E9F6FC"); ctx.fillRect(wx - ww / 2, wy + wh * 0.62, ww, wh * 0.38); ctx.restore();
    for (const xx of [wx - ww / 6, wx + ww / 6]) line(ctx, [[xx, wy], [xx, wy + wh]], 4);
    line(ctx, [[wx - ww / 2, wy + wh * 0.45], [wx + ww / 2, wy + wh * 0.45]], 4);
    box(ctx, wx - ww / 2 - 20, wy + wh - 10, ww + 40, 26, "#B07A4A", LW, 4);
    // a wall shelf with small dallahs and finjans (o.shelf: [x0, x1, y]; false for none)
    if (o.shelf !== false) {
      const [s0, s1, sy] = o.shelf || [-420, 380, -1130];
      box(ctx, s0 + 30, sy, 20, 60, "#9C6A3E", LW, 3); box(ctx, s1 - 50, sy, 20, 60, "#9C6A3E", LW, 3);
      box(ctx, s0, sy - 4, s1 - s0, 26, "#B07A4A", LW, 4);
      const n = Math.max(2, Math.round((s1 - s0) / 260));
      for (let i = 0; i < n; i++) {
        const cx = lerp(s0 + 110, s1 - 110, n > 1 ? i / (n - 1) : 0.5);
        if (window.Parts) { ctx.save(); ctx.translate(cx, sy - 4); if (i % 2) ctx.scale(-1, 1); window.Parts.draw(ctx, { kind: "dallah", w: 92 + (i % 2) * 14, mat: "brass" }, { t, open: 0, level: 0 }); ctx.restore(); }
        if (i < n - 1) for (let j = 0; j < 2; j++) finjan(ctx, lerp(cx, lerp(s0 + 110, s1 - 110, (i + 1) / (n - 1)), 0.38 + j * 0.24), sy - 4);
      }
    }
    // floor
    const F = layer(ctx, cam, 1, view);
    ctx.fillStyle = C("#B07A4A"); ctx.fillRect(F.x0 - 40, 0, F.x1 - F.x0 + 80, Math.max(F.y1 + 40, 80));
    ctx.fillStyle = C("#9C6A3E"); for (let i = 0; i < 12; i++) ctx.fillRect(F.x0 - 40, 40 + i * 70, F.x1 - F.x0 + 80, 6);
    // the carpet: a red field with a cream border and a zigzag band
    // (o.carpetD: how deep it runs toward the camera; a deeper carpet leaves less bare floor under a wide shot)
    const cx0 = o.carpet ? o.carpet[0] : -760, cx1 = o.carpet ? o.carpet[1] : 760, cd = o.carpetD || 230;
    box(ctx, cx0, 12, cx1 - cx0, cd, "#B23A33", LW, 6); box(ctx, cx0 + 18, 26, cx1 - cx0 - 36, cd - 28, "#C94A3F", 2.5, 4);
    zigzag(ctx, cx0 + 30, cx1 - 30, 12 + cd * 0.5, 20, "#F1E4C8");
    if (cd > 360) { zigzag(ctx, cx0 + 30, cx1 - 30, 12 + cd * 0.2, 12, "#E2B04A"); zigzag(ctx, cx0 + 30, cx1 - 30, 12 + cd * 0.8, 12, "#E2B04A"); }
    // floor cushions along the back wall (left of the corner), sadu weave on their fronts
    const c0 = o.cushions ? o.cushions[0] : -1500, c1 = o.cushions ? o.cushions[1] : -330;
    if (c1 > c0) {
      const B = layer(ctx, cam, 0.96, view);
      box(ctx, c0, -300, c1 - c0, 150, "#8E2F2A", LW, 18);               // the back cushions
      box(ctx, c0, -160, c1 - c0, 160, "#A8352F", LW, 14);               // the seat
      ctx.save(); ctx.beginPath(); ctx.rect(c0 + 6, -120, c1 - c0 - 12, 70); ctx.clip(); ctx.fillStyle = C("#2C2420"); ctx.fillRect(c0, -120, c1 - c0, 70); zigzag(ctx, c0 + 10, c1 - 10, -96, 18, "#F1E4C8"); zigzag(ctx, c0 + 10, c1 - 10, -70, 14, "#D9493A"); ctx.restore();
      line(ctx, [[c0 + 6, -120], [c1 - 6, -120]], 2.5); line(ctx, [[c0 + 6, -50], [c1 - 6, -50]], 2.5);
      for (let x = c0 + 120; x < c1 - 40; x += 240) box(ctx, x, -330, 160, 120, "#C9A15A", LW, 40);   // arm cushions
    }
  }
  // a finjan: a small handleless cup, cream with a brass band
  function finjan(ctx, x, y) {
    ctx.beginPath(); ctx.moveTo(x - 22, y - 34); ctx.lineTo(x + 22, y - 34); ctx.lineTo(x + 15, y); ctx.lineTo(x - 15, y); ctx.closePath(); fillInk(ctx, "#F4EFE6", 3.5);
    line(ctx, [[x - 20, y - 26], [x + 20, y - 26]], 3, "#C9962E");
  }
  function zigzag(ctx, x0, x1, y, h, col) { ctx.beginPath(); let up = true; ctx.moveTo(x0, y); for (let x = x0; x <= x1; x += h) { ctx.lineTo(x, y + (up ? -h / 2 : h / 2)); up = !up; } ctx.lineWidth = lw(4); ctx.strokeStyle = C(col); ctx.lineJoin = "miter"; ctx.stroke(); }
  function kitchen(ctx, cam, view, t) {
    const L = wall(ctx, cam, view, "#E8E1D3", 0.92);
    ctx.save(); ctx.beginPath(); ctx.rect(L.x0 - 50, -900, L.x1 - L.x0 + 100, 600); ctx.clip();
    for (let y = -900; y < -300; y += 60) for (let x = Math.floor((L.x0 - 60) / 60) * 60; x < L.x1 + 60; x += 60) box(ctx, x, y, 60, 60, (x / 60 + y / 60) % 2 ? "#D7E6EA" : "#E3EEF1", 1.6);
    ctx.restore();
    const F = layer(ctx, cam, 1, view); ctx.fillStyle = C("#C9B79A"); ctx.fillRect(F.x0 - 40, 0, F.x1 - F.x0 + 80, Math.max(F.y1 + 40, 80)); line(ctx, [[F.x0 - 40, 0], [F.x1 + 40, 0]], LW);
  }

  function draw(ctx, cam, view, place, t, o) {
    o = o || {};
    switch (place) {
      case "majlis": majlis(ctx, cam, view, t, o); break;
      case "kitchen": kitchen(ctx, cam, view, t); break;
      case "wall": { wall(ctx, cam, view, o.wall || "#EAD3AE", 0.92); ground(ctx, cam, view, o.floor || "#B07A4A", "#9C6A3E", 7, false); break; }
      case "street": sky(ctx, view); sun(ctx, cam, view, 330, -620, 78); skyline(ctx, cam, view, "#B9CFDC", 9, 0.3); ground(ctx, cam, view, "#B9B4AC", "#9E9890", 11); break;
      case "sea": sky(ctx, view); sun(ctx, cam, view, -330, -620, 78); sea(ctx, cam, view, 0.35); ground(ctx, cam, view, PAL.sand[0], PAL.sand[1], 13); break;
      case "yard": sky(ctx, view); sun(ctx, cam, view, 330, -620, 78); dunes(ctx, cam, view, "#C9DCC0", 4, 0.3); ground(ctx, cam, view, "#CDBB97", "#B5A27C", 15); break;
      default: sky(ctx, view); sun(ctx, cam, view, o.sunX == null ? 330 : o.sunX, o.sunY == null ? -620 : o.sunY, 78); dunes(ctx, cam, view, "#EFD3A4", 3, 0.3); ground(ctx, cam, view, PAL.sand[0], PAL.sand[1], 5); break;
    }
  }
  const NAMES = { desert: "البر", street: "الشارع", sea: "البحر", yard: "الحوش", majlis: "المجلس", kitchen: "المطبخ", wall: "الغرفة" };
  window.Places = { draw, NAMES, zigzag };
})();
/* English footer: the backdrops of «تحويل خام»: desert (sky, sun disc, one dune silhouette, sand), street (a plain flat
 * skyline), sea, yard, and indoors a majlis corner (warm wall, a window with plain bars, cushions with a woven band, a
 * carpet), a kitchen and a plain wall; every layer covers the frame at any camera, no religious or national sign. */
