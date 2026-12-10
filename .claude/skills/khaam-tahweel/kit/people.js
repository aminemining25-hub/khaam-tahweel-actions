/* «تحويل خام» — the people (one optional flat figure for scale: a man in a thobe and a plain ghutra, or a woman in an abaya and headscarf). A cut-out rig drawn in Canvas 2D: pelvis, torso, head, upper arm, forearm, hand, thigh,
 * shin, foot; eased poses, procedural walk and run cycles with weight, blinks, eyes and brows for the feelings, the
 * hoodie strings on a spring. Front view with a 3/4 turn toward where the person faces.
 *
 *   People.draw(ctx, look, st)      st = People.state(...) from film.js: {x, y, dir, turn, pose, prev, u, phase, gait,
 *                                   expr, blink, vx, t, rot, scale}
 *   People.hands(look, st)          -> {F:[x,y], B:[x,y]} the hands in world units (for props and the clap point)
 *   People.POSES / People.EXPR      the names the plan can use
 * Units: feet on the ground at (0,0), up is -y, a grown man about 425 tall at scale 1. Facing right is dir 1.
 */
(function () {
  "use strict";
  const { C, INK, shade, clamp, lerp, D2R, backOut, ellipse, circle, limb, rrect, fillInk, path } = window.K;
  const LW = 5;                                        // the outline: 5 px at the film's framing
  const UP = 72, FORE = 64, THIGH = 84, SHIN = 84, PELVIS = -170, NECK = -122, SH_Y = -110;

  // ---------- looks ----------
  const HERO = { kind: "hero", skin: "#D9A07A", hair: "#2A1C17", hoodie: "#D8413A", pants: "#2F4566", shoes: "#F3EFE7",
    hood: "down", glasses: false, cap: false, capColor: "#2F6FB5", scale: 1 };
  const KINDS = {
    hero: HERO,
    man: { kind: "man", skin: "#C98B62", hair: "#231915", top: "shirt", topColor: "#6E9BC7", pants: "#5B4A3E", shoes: "#4A3A30", beard: "short", scale: 1 },
    thobe: { kind: "thobe", skin: "#C48A5E", hair: "#231915", robe: "#F2EEE6", head: "ghutra", cloth: "#F6F4EE", shoes: "#5A4636", beard: "short", scale: 1 },
    elder: { kind: "thobe", skin: "#B98058", hair: "#D9D5CC", robe: "#EFEAE0", head: "ghutra", cloth: "#C8353B", checks: true, shoes: "#5A4636", beard: "grey", age: 1, scale: 0.97 },
    abaya: { kind: "abaya", skin: "#C78C66", robe: "#24212B", scarf: "#2E2A36", shoes: "#2A2420", scale: 0.95 },
    kid: { kind: "kid", skin: "#D49B73", hair: "#2A1C17", top: "tshirt", topColor: "#F2B632", pants: "#3D6FB0", shoes: "#F3EFE7", scale: 0.62 },
    girl: { kind: "kid", skin: "#D49B73", hair: "#2A1C17", top: "tshirt", topColor: "#E66FA0", pants: "#6A4FA0", shoes: "#F3EFE7", hairLong: true, scale: 0.6 },
    woman: { kind: "abaya", skin: "#C78C66", robe: "#3A3046", scarf: "#6B5B8A", shoes: "#2A2420", scale: 0.95 },
  };
  function lookOf(l) { const base = KINDS[(l && l.kind) || "man"] || KINDS.man, o = Object.assign({}, base, l || {}); if (base.kind) o.kind = base.kind; return o; }

  // ---------- poses: lean, head tilt, bob (down), arms [shoulder, elbow] or hand targets (ik), legs [hip, knee] ----------
  // angles in degrees for a person facing right: shoulder 0 hangs down, + swings forward; elbow + bends forward;
  // hip + swings the thigh forward; knee + bends the shin back. ik: {F:[x,y], B:[x,y]} hand targets from the pelvis.
  const POSES = {
    idle:    { lean: 2, head: 0, bob: 0, aF: [6, 12], aB: [-5, 10], lF: [5, 3], lB: [-4, 3] },
    stand:   { lean: 0, head: 0, bob: 0, aF: [3, 6], aB: [-3, 6], lF: [3, 2], lB: [-3, 2] },
    walk:    { gait: "walk", lean: 4, head: 0, bob: 0, aF: [0, 12], aB: [0, 12], lF: [0, 0], lB: [0, 0] },
    run:     { gait: "run", lean: 12, head: -4, bob: 0, aF: [0, 80], aB: [0, 80], lF: [0, 0], lB: [0, 0] },
    clap:    { lean: 3, head: -2, bob: 0, ik: { F: [74, -232], B: [70, -226] }, lF: [6, 4], lB: [-5, 3], hands: "flat" },
    clapOpen:{ lean: 1, head: -2, bob: 0, ik: { F: [96, -246], B: [36, -238] }, lF: [6, 4], lB: [-5, 3], hands: "flat" },
    clapHigh:{ lean: 4, head: -6, bob: 0, ik: { F: [78, -318], B: [74, -312] }, lF: [6, 4], lB: [-5, 3], hands: "flat" },
    clapHighOpen: { lean: 1, head: -6, bob: 0, ik: { F: [104, -340], B: [30, -330] }, lF: [6, 4], lB: [-5, 3], hands: "flat" },
    sleepClap: { lean: 0, head: 0, bob: 0, ik: { F: [96, -262], B: [92, -256] }, lF: [6, 4], lB: [-2, 4], rot: -90, hands: "flat" },
    sleepClapOpen: { lean: 0, head: 0, bob: 0, ik: { F: [120, -280], B: [70, -236] }, lF: [6, 4], lB: [-2, 4], rot: -90, hands: "flat" },
    catch:   { lean: 6, head: -6, bob: 4, ik: { F: [98, -270], B: [80, -262] }, lF: [12, 10], lB: [-10, 6], hands: "open" },
    reach:   { lean: 2, head: -16, bob: -6, aF: [168, 4], aB: [20, 30], lF: [4, 2], lB: [-6, 4], hands: "open" },
    reachHigh: { lean: -2, head: -22, bob: -18, aF: [176, 2], aB: [150, 10], lF: [2, 0], lB: [-4, 0], hands: "open" },
    point:   { lean: 2, head: -3, bob: 0, aF: [86, 4], aB: [-4, 10], lF: [5, 3], lB: [-4, 3], hands: "point" },
    // the finger reaches forward to the drop (straight up, a raised index finger reads as a gesture)
    tap:     { lean: 4, head: -6, bob: 0, ik: { F: [134, -302] }, aB: [-6, 12], lF: [8, 4], lB: [-6, 3], hands: "point" },
    carry:   { lean: -2, head: 0, bob: 2, ik: { F: [72, -214], B: [58, -210] }, lF: [6, 6], lB: [-6, 6], hands: "open" },
    hold:    { lean: 2, head: 4, bob: 0, ik: { F: [70, -230] }, aB: [-4, 10], lF: [5, 3], lB: [-4, 3], hands: "fist" },
    give:    { lean: 8, head: 0, bob: 0, aF: [78, 14], aB: [-6, 10], lF: [10, 4], lB: [-6, 3], hands: "open" },
    pour:    { lean: 3, head: 10, bob: 0, ik: { F: [74, -300], B: [56, -170] }, lF: [4, 3], lB: [-4, 3], hands: "fist" },
    sit:     { lean: -2, head: 0, bob: 74, aF: [24, 46], aB: [16, 40], lF: [88, 92], lB: [84, 88], seat: true },
    sleep:   { lean: 0, head: 6, bob: 0, aF: [40, -10], aB: [10, 20], lF: [6, 4], lB: [-2, 4], rot: -90, eyes: "closed" },
    laugh:   { lean: -8, head: -14, bob: 2, ik: { F: [40, -180], B: [26, -176] }, lF: [6, 3], lB: [-6, 3], shake: 1, expr: "laugh" },
    shocked: { lean: -8, head: -6, bob: -4, ik: { F: [70, -330], B: [40, -326] }, lF: [6, 2], lB: [-8, 2], hands: "open", expr: "shocked" },
    think:   { lean: 2, head: 8, bob: 0, ik: { F: [52, -290] }, aB: [10, 70], lF: [5, 3], lB: [-4, 3], expr: "curious" },
    wave:    { lean: 0, head: -4, bob: 0, aF: [150, 30], aB: [-4, 10], lF: [5, 3], lB: [-4, 3], hands: "open", cyc: "wave", expr: "happy" },
    jump:    { lean: 4, head: -8, bob: 0, aF: [150, 20], aB: [140, 26], lF: [56, 88], lB: [40, 96], hands: "open", air: 1 },
    stumble: { lean: 22, head: -10, bob: 6, aF: [70, 20], aB: [100, 10], lF: [30, 30], lB: [-30, 10], hands: "open", expr: "shocked" },
    lookUp:  { lean: -4, head: -24, bob: 0, aF: [8, 14], aB: [-4, 10], lF: [5, 3], lB: [-4, 3] },
    shrug:   { lean: 0, head: 6, bob: -2, ik: { F: [70, -250], B: [-40, -250] }, lF: [5, 3], lB: [-4, 3], hands: "open" },
    // (a hand on the hair read as a hair bun at phone size: looking up at it reads better, so it is the same as lookUp)
    touchHair: { lean: -4, head: -24, bob: 0, aF: [8, 14], aB: [-4, 10], lF: [5, 3], lB: [-4, 3] },
    dash:    { gait: "dash", lean: 26, head: -6, bob: 6, aF: [0, 80], aB: [0, 80], lF: [0, 0], lB: [0, 0] },
  };
  const KEEP_ARMS = new Set(["hold", "carry", "reachHigh"]);
  const EXPR = {
    calm:      { eyes: "dot", brow: [0, 0], mouth: "smile1" },
    happy:     { eyes: "dot", brow: [4, 4], mouth: "smile" },
    delighted: { eyes: "arc", brow: [6, 6], mouth: "laugh" },
    laugh:     { eyes: "arc", brow: [8, 6], mouth: "laugh" },
    shocked:   { eyes: "wide", brow: [14, 14], mouth: "o" },
    surprised: { eyes: "wide", brow: [10, 10], mouth: "small" },
    worried:   { eyes: "dot", brow: [10, -4], mouth: "wavy" },
    sad:       { eyes: "dot", brow: [12, -6], mouth: "frown" },
    sly:       { eyes: "half", brow: [-2, 8], mouth: "smirk" },
    sleepy:    { eyes: "closed", brow: [0, -2], mouth: "flat" },
    asleep:    { eyes: "closed", brow: [0, -2], mouth: "small" },
    determined:{ eyes: "dot", brow: [-8, 2], mouth: "flat" },
    curious:   { eyes: "dot", brow: [2, 10], mouth: "small" },
    smile:     { eyes: "arc", brow: [4, 4], mouth: "smile" },
    warm:      { eyes: "arc", brow: [3, 3], mouth: "smile1" },
  };

  // ---------- kinematics ----------
  const sin = (a) => Math.sin(a * D2R), cos = (a) => Math.cos(a * D2R);
  function ik2(S, T, a, b) {                          // 2-bone IK, elbow bent down/back: -> [shoulder, elbow] degrees
    let dx = T[0] - S[0], dy = T[1] - S[1], d = Math.hypot(dx, dy); d = clamp(d, Math.abs(a - b) + 1, a + b - 0.5);
    const th = Math.atan2(dx, dy) / D2R, al = Math.acos(clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1)) / D2R;
    const s = th - al, E = [S[0] + a * sin(s), S[1] + a * cos(s)], f = Math.atan2(T[0] - E[0], T[1] - E[1]) / D2R;
    let e = f - s; while (e > 180) e -= 360; while (e < -180) e += 360; return [s, e];
  }
  // the skeleton for pose p (already blended): joints in person units (pelvis origin moved to its height)
  function skeleton(look, p) {
    const kid = look.kind === "kid", hs = kid ? 1.28 : 1;
    const pel = [0, PELVIS + (p.bob || 0)], L = (p.lean || 0);
    const rot = (x, y) => [pel[0] + x * cos(L) - y * sin(L), pel[1] + x * sin(L) + y * cos(L)];
    const shF = rot(16, SH_Y), shB = rot(-16, SH_Y), neck = rot(5, NECK);
    const arm = (sh, a) => { const s = a[0] + L, e = a[1]; const el = [sh[0] + UP * sin(s), sh[1] + UP * cos(s)]; const ha = [el[0] + FORE * sin(s + e), el[1] + FORE * cos(s + e)]; return [sh, el, ha]; };
    let aF = p.aF, aB = p.aB;
    if (p.ikF) aF = ik2(shF, [pel[0] + p.ikF[0], pel[1] - PELVIS + p.ikF[1] - (p.bob || 0)], UP, FORE).map((v, i) => (i === 0 ? v - L : v));
    if (p.ikB) aB = ik2(shB, [pel[0] + p.ikB[0], pel[1] - PELVIS + p.ikB[1] - (p.bob || 0)], UP, FORE).map((v, i) => (i === 0 ? v - L : v));
    const leg = (hx, l) => { const h0 = [pel[0] + hx, pel[1] + 4], kn = [h0[0] + THIGH * sin(l[0]), h0[1] + THIGH * cos(l[0])], an = [kn[0] + SHIN * sin(l[0] - l[1]), kn[1] + SHIN * cos(l[0] - l[1])]; return [h0, kn, an, l[0] - l[1]]; };
    return { pel, L, neck, head: (p.head || 0), hs, armF: arm(shF, aF), armB: arm(shB, aB), legF: leg(9, p.lF), legB: leg(-9, p.lB) };
  }

  // blend two poses (prev -> cur by u, eased with a small overshoot), then the gait on top
  function poseAt(st) {
    const A = POSES[st.prev] || POSES.idle, B = POSES[st.pose] || POSES.idle, u = backOut(clamp(st.u == null ? 1 : st.u, 0, 1));
    const lv = (k, d) => lerp(A[k] == null ? d : A[k], B[k] == null ? d : B[k], u);
    const out = { lean: lv("lean", 0), head: lv("head", 0), bob: lv("bob", 0), rot: lerp(A.rot || 0, B.rot || 0, clamp(st.u == null ? 1 : st.u, 0, 1)), hands: u > 0.5 ? B.hands : A.hands };
    const pair = (k) => [lerp((A[k] || [0, 0])[0], (B[k] || [0, 0])[0], u), lerp((A[k] || [0, 0])[1], (B[k] || [0, 0])[1], u)];
    out.lF = pair("lF"); out.lB = pair("lB"); out.aF = pair("aF"); out.aB = pair("aB");
    // hand targets: an ik pose blends in target space against the previous pose's hand positions (no elbow flips)
    const ikA = A.ik || {}, ikB = B.ik || {};
    if (ikA.F || ikB.F) out.ikF = blendHand(ikA.F, ikB.F, A.aF, B.aF, u, 16);
    if (ikA.B || ikB.B) out.ikB = blendHand(ikA.B, ikB.B, A.aB, B.aB, u, -16);
    // the gait: walk, run or dash cycles by distance (phase), with weight (bob at contact) and counter-swinging arms
    const gw = st.gait ? clamp(st.gw == null ? 1 : st.gw, 0, 1) : 0;
    if (gw > 0) {
      const ph = st.phase || 0, s1 = Math.sin(ph), c1 = Math.cos(ph), run = st.gait !== "walk";
      const A1 = run ? 34 : 20, K1 = run ? 70 : 34;
      const g = {
        lF: [A1 * s1 + (run ? 10 : 2), (run ? 18 : 6) + K1 * Math.pow(Math.max(0, c1), 1.4)],
        lB: [-A1 * s1 + (run ? 10 : 2), (run ? 18 : 6) + K1 * Math.pow(Math.max(0, -c1), 1.4)],
        aF: [-(run ? 40 : 18) * s1 + (run ? 10 : 0), run ? 86 : 14 + 10 * Math.max(0, s1)],
        aB: [(run ? 40 : 18) * s1 + (run ? 10 : 0), run ? 86 : 14 + 10 * Math.max(0, -s1)],
        bob: (run ? 10 : 7) * Math.abs(s1) - (run ? 12 : 3), lean: run ? (st.gait === "dash" ? 24 : 12) : 5,
      };
      // a pose that holds something up or in front (hold, carry, reachHigh) keeps its arms while the legs walk
      const keep = KEEP_ARMS.has(st.pose);
      for (const k of keep ? ["lF", "lB"] : ["lF", "lB", "aF", "aB"]) out[k] = [lerp(out[k][0], g[k][0], gw), lerp(out[k][1], g[k][1], gw)];
      out.bob = lerp(out.bob, g.bob, gw); out.lean = lerp(out.lean, keep ? Math.min(g.lean, 8) : g.lean, gw);
      if (gw > 0.5 && !keep) { out.ikF = null; out.ikB = null; }
    }
    if (B.cyc === "wave" && u >= 1) out.aF = [out.aF[0], 30 + 22 * Math.sin((st.t || 0) * 9)];
    if (B.shake && u >= 0.6) { out.bob += 3 * Math.sin((st.t || 0) * 22); out.head += 3 * Math.sin((st.t || 0) * 11); }
    // a jump lifts the whole body: upright, along the body; lying down (a sleeper), straight up in the world
    if (st.air) { if (Math.abs(out.rot) > 45) out.airY = st.air; else out.bob -= st.air; }
    if (st.holdF && !(B.ik && B.ik.F)) out.ikF = [66, -246];   // an umbrella or a balloon stays up while he walks
    return out;
  }
  function blendHand(ta, tb, aa, ab, u, shx) {
    // a pose without a target: its hand from its angles (lean 0)
    const fk = (a) => { const S = [shx, SH_Y]; const el = [S[0] + UP * sin(a[0]), S[1] + UP * cos(a[0])]; return [el[0] + FORE * sin(a[0] + a[1]), el[1] + FORE * cos(a[0] + a[1]) - PELVIS + PELVIS]; };
    const A = ta ? [ta[0], ta[1] - PELVIS] : fk(aa || [0, 0]), B = tb ? [tb[0], tb[1] - PELVIS] : fk(ab || [0, 0]);
    // targets are from the feet in POSES (y about -230); fk gives pelvis-relative: bring both to pelvis-relative
    const a2 = ta ? [ta[0], ta[1] - PELVIS] : A, b2 = tb ? [tb[0], tb[1] - PELVIS] : B;
    return [lerp(a2[0], b2[0], u), lerp(a2[1], b2[1], u) + PELVIS];
  }

  // ---------- drawing ----------
  function hand(ctx, at, r, look, kind, dir) {
    circle(ctx, at[0], at[1], r, look.skin, LW * 0.8);
    if (kind === "point") { ctx.save(); ctx.translate(at[0], at[1]); ctx.rotate(dir || 0); ctx.beginPath(); ctx.ellipse(r * 1.15, 0, r * 0.75, r * 0.32, 0, 0, Math.PI * 2); fillInk(ctx, look.skin, LW * 0.6); ctx.restore(); }
  }
  function shoe(ctx, an, ang, look, r) {
    ctx.save(); ctx.translate(an[0], an[1] + 2); ctx.rotate(clamp(ang * 0.35, -25, 30) * D2R);
    ctx.beginPath(); ctx.moveTo(-14, -10); ctx.quadraticCurveTo(-18, 8, -10, 9); ctx.lineTo(r * 1.55, 9); ctx.quadraticCurveTo(r * 1.75, -2, r * 0.9, -9); ctx.closePath();
    fillInk(ctx, look.shoes, LW * 0.8);
    if (look.kind === "hero" || look.kind === "kid") { ctx.beginPath(); ctx.moveTo(-12, 5); ctx.lineTo(r * 1.5, 5); ctx.lineWidth = 3; ctx.strokeStyle = C(shade(look.shoes, 0.82)); ctx.stroke(); }
    ctx.restore();
  }
  function leg(ctx, L, look, back, w) {
    const pants = look.pants || "#333", col = back ? shade(pants, 0.86) : pants;
    limb(ctx, [L[0], L[1], L[2]], w, col, LW);
    shoe(ctx, L[2], L[3], look, 16);
  }
  function arm(ctx, A, look, back, sleeve, w, hk) {
    const col = back ? shade(sleeve, 0.86) : sleeve;
    limb(ctx, [A[0], A[1], A[2]], w, col, LW);
    // the cuff, then the hand
    const dx = A[2][0] - A[1][0], dy = A[2][1] - A[1][1], n = Math.hypot(dx, dy) || 1, cuff = [A[2][0] - dx / n * 8, A[2][1] - dy / n * 8];
    if (look.kind === "hero") { ctx.beginPath(); ctx.moveTo(cuff[0] - dy / n * w * 0.55, cuff[1] + dx / n * w * 0.55); ctx.lineTo(cuff[0] + dy / n * w * 0.55, cuff[1] - dx / n * w * 0.55); ctx.lineWidth = 4; ctx.strokeStyle = C(shade(col, 0.75)); ctx.stroke(); }
    hand(ctx, A[2], look.kind === "kid" ? 11 : 14, look, hk, Math.atan2(dy, dx));
  }
  // the hoodie, shirt, t-shirt or robe body, in torso coordinates (pelvis origin, rotated by the lean)
  function torso(ctx, look, st, sk, sway) {
    ctx.save(); ctx.translate(sk.pel[0], sk.pel[1]); ctx.rotate(sk.L * D2R);
    const k = look.kind;
    if (k === "thobe" || k === "abaya") {
      const robe = look.robe, hemY = -PELVIS - 14 - (sk.pel[1] - PELVIS) , sw = sway || 0;
      ctx.beginPath(); ctx.moveTo(-26, NECK - 2);
      ctx.quadraticCurveTo(-56, NECK + 6, -54, SH_Y + 26);
      ctx.lineTo(-60 + sw * 0.4, hemY); ctx.quadraticCurveTo(4, hemY + 10, 64 + sw, hemY - 2);
      ctx.lineTo(56, SH_Y + 26); ctx.quadraticCurveTo(58, NECK + 6, 28, NECK - 2); ctx.closePath();
      fillInk(ctx, robe, LW);
      ctx.beginPath(); ctx.moveTo(8, NECK + 8); ctx.lineTo(10, -30); ctx.lineWidth = 3; ctx.strokeStyle = C(shade(robe, 0.8)); ctx.stroke();
      if (k === "thobe") for (const y of [NECK + 26, NECK + 50]) circle(ctx, 14, y, 3, shade(robe, 0.7), 0);
      ctx.restore(); return;
    }
    const top = k === "hero" ? look.hoodie : look.topColor, dk = shade(top, 0.8);
    ctx.beginPath(); ctx.moveTo(-26, NECK);
    ctx.quadraticCurveTo(-58, NECK + 4, -56, SH_Y + 24);
    ctx.quadraticCurveTo(-54, -30, -52, 10); ctx.quadraticCurveTo(2, 20, 56, 10); ctx.quadraticCurveTo(58, -30, 58, SH_Y + 24);
    ctx.quadraticCurveTo(58, NECK + 4, 28, NECK); ctx.closePath();
    fillInk(ctx, top, LW);
    if (k === "hero") {
      // the hem band, the kangaroo pocket and the hood resting on the shoulders (hood down)
      ctx.beginPath(); ctx.moveTo(-50, -4); ctx.quadraticCurveTo(2, 6, 54, -4); ctx.lineWidth = 4; ctx.strokeStyle = C(dk); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-26, -58); ctx.lineTo(36, -58); ctx.lineTo(44, -14); ctx.quadraticCurveTo(6, -8, -32, -14); ctx.closePath(); ctx.fillStyle = C(dk); ctx.fill(); ctx.lineWidth = 3.5; ctx.strokeStyle = C(shade(top, 0.62)); ctx.stroke();
    } else if (look.top === "shirt") {
      ctx.beginPath(); ctx.moveTo(6, NECK + 4); ctx.lineTo(8, 8); ctx.lineWidth = 3; ctx.strokeStyle = C(dk); ctx.stroke();
      for (const y of [NECK + 30, NECK + 62, NECK + 94]) circle(ctx, 14, y, 3, "#F4F1EA", 0);
      ctx.beginPath(); ctx.moveTo(-16, NECK - 2); ctx.lineTo(4, NECK + 18); ctx.lineTo(24, NECK - 2); ctx.lineWidth = 4; ctx.strokeStyle = C(dk); ctx.stroke();
    } else {
      ctx.beginPath(); ctx.moveTo(-14, NECK); ctx.quadraticCurveTo(5, NECK + 14, 24, NECK); ctx.lineWidth = 4; ctx.strokeStyle = C(dk); ctx.stroke();
    }
    ctx.restore();
  }
  function hoodBack(ctx, look, sk) {                   // the lowered hood, bunched behind the neck
    if (look.kind !== "hero" || look.hood === "up") return;
    const n = sk.neck; ctx.save(); ctx.translate(n[0], n[1]); ctx.rotate(sk.L * D2R);
    ctx.beginPath(); ctx.moveTo(-50, 14); ctx.quadraticCurveTo(-60, -26, -20, -30); ctx.quadraticCurveTo(26, -32, 34, 8); ctx.quadraticCurveTo(-6, 22, -50, 14); ctx.closePath();
    fillInk(ctx, shade(look.hoodie, 0.84), LW); ctx.restore();
  }
  function strings(ctx, look, sk, sw) {
    if (look.kind !== "hero") return;
    ctx.save(); ctx.translate(sk.pel[0], sk.pel[1]); ctx.rotate(sk.L * D2R);
    for (const [x, ph] of [[2, 0], [18, 0.6]]) {
      const a = (sw + ph * sw * 0.3) * D2R, x0 = x, y0 = NECK + 10, L = 44;
      const x1 = x0 + L * Math.sin(a), y1 = y0 + L * Math.cos(a);
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(x0 + L * 0.3 * Math.sin(a * 0.5), y0 + L * 0.55, x1, y1);
      ctx.lineWidth = 4; ctx.strokeStyle = C("#F3EFE7"); ctx.lineCap = "round"; ctx.stroke();
      circle(ctx, x1, y1 + 3, 3.6, "#F3EFE7", 2);
    }
    ctx.restore();
  }

  // ---------- the head ----------
  function eyes(ctx, look, ex, st, fx, small) {
    const e = EXPR[st.expr] || EXPR.calm, blink = st.blink, kid = look.kind === "kid";
    const mode = blink ? "closed" : (st.eyes || e.eyes);
    const pts = [[fx - 20, 0], [fx + 10, 1]];          // the far eye, then the near eye (3/4: the far one a bit narrower)
    const s = small ? 0.78 : 1;
    pts.forEach(([x, y], i) => {
      const rx = (i ? 7.5 : 6.5) * s, ry = 10.5 * s;
      ctx.save(); ctx.translate(x, y);
      if (mode === "closed") { ctx.beginPath(); ctx.moveTo(-rx - 1, 1); ctx.quadraticCurveTo(0, 5, rx + 1, 1); ctx.lineWidth = 4; ctx.strokeStyle = C(INK); ctx.lineCap = "round"; ctx.stroke(); }
      else if (mode === "arc") { ctx.beginPath(); ctx.moveTo(-rx - 1, 3); ctx.quadraticCurveTo(0, -9, rx + 1, 3); ctx.lineWidth = 4.5; ctx.strokeStyle = C(INK); ctx.lineCap = "round"; ctx.stroke(); }
      else if (mode === "wide") { ellipse(ctx, 0, -1, rx + 5, ry + 4, 0, "#FFFFFF", 3.5); circle(ctx, 1.5, 0, 4.2 * s, INK, 0); }
      else {
        ellipse(ctx, 0, 0, rx, ry, 0, INK, 0);
        circle(ctx, 2.2, -3.6, 2.6 * s, "#FFFFFF", 0);
        if (mode === "half") { ctx.beginPath(); ctx.rect(-rx - 2, -ry - 2, 2 * rx + 4, ry * 0.9); ctx.fillStyle = C(look.skin); ctx.fill(); ctx.beginPath(); ctx.moveTo(-rx - 1, -ry * 0.1); ctx.lineTo(rx + 1, -ry * 0.1); ctx.lineWidth = 3.5; ctx.strokeStyle = C(INK); ctx.stroke(); }
      }
      ctx.restore();
    });
    // brows: [inner raise, outer raise]
    const b = e.brow, bc = look.browColor || (look.beard === "grey" ? "#CFC8BC" : look.hair || INK);
    pts.forEach(([x], i) => {
      const y = -19 - (kid ? 1 : 0), inner = i ? x - 8 : x + 8, outer = i ? x + 9 : x - 8;
      ctx.beginPath(); ctx.moveTo(outer, y - b[1] * 0.6); ctx.lineTo(inner, y - b[0] * 0.6);
      ctx.lineWidth = look.age ? 5 : 5.5; ctx.strokeStyle = C(bc); ctx.lineCap = "round"; ctx.stroke();
    });
  }
  function mouth(ctx, look, st, x, y) {
    const e = EXPR[st.expr] || EXPR.calm, m = st.mouth || e.mouth;
    ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.strokeStyle = C(INK); ctx.lineWidth = 4;
    ctx.beginPath();
    if (m === "smile1") { ctx.moveTo(x - 9, y); ctx.quadraticCurveTo(x, y + 6, x + 9, y - 1); ctx.stroke(); }
    else if (m === "smile") { ctx.moveTo(x - 13, y - 2); ctx.quadraticCurveTo(x, y + 11, x + 13, y - 3); ctx.stroke(); }
    else if (m === "laugh") { ctx.moveTo(x - 14, y - 3); ctx.quadraticCurveTo(x, y - 1, x + 14, y - 4); ctx.quadraticCurveTo(x + 10, y + 18, x - 1, y + 17); ctx.quadraticCurveTo(x - 12, y + 14, x - 14, y - 3); ctx.closePath(); ctx.fillStyle = C("#7A2E2A"); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(x, y + 11, 6, 3.5, 0, 0, Math.PI * 2); ctx.fillStyle = C("#E0706A"); ctx.fill(); }
    else if (m === "o") { ctx.ellipse(x, y + 4, 6.5, 8.5, 0, 0, Math.PI * 2); ctx.fillStyle = C("#7A2E2A"); ctx.fill(); ctx.stroke(); }
    else if (m === "small") { ctx.ellipse(x, y + 2, 4, 3.5, 0, 0, Math.PI * 2); ctx.fillStyle = C("#7A2E2A"); ctx.fill(); ctx.stroke(); }
    else if (m === "flat") { ctx.moveTo(x - 9, y + 2); ctx.lineTo(x + 9, y + 1); ctx.stroke(); }
    else if (m === "frown") { ctx.moveTo(x - 10, y + 5); ctx.quadraticCurveTo(x, y - 3, x + 10, y + 5); ctx.stroke(); }
    else if (m === "wavy") { ctx.moveTo(x - 11, y + 3); ctx.quadraticCurveTo(x - 5, y - 2, x, y + 2); ctx.quadraticCurveTo(x + 5, y + 6, x + 11, y + 1); ctx.stroke(); }
    else if (m === "smirk") { ctx.moveTo(x - 9, y + 2); ctx.quadraticCurveTo(x + 2, y + 5, x + 12, y - 4); ctx.stroke(); }
  }
  function head(ctx, look, st, sk) {
    const k = look.kind, n = sk.neck, kid = k === "kid", R = kid ? 66 : 58, hs = 1;
    ctx.save(); ctx.translate(n[0], n[1]); ctx.rotate((sk.L * 0.5 + sk.head) * D2R);
    // the neck
    ctx.beginPath(); ctx.rect(-12, -20, 26, 30); fillInk(ctx, shade(look.skin, 0.88), LW * 0.8);
    const cy = kid ? -70 : -62, fx = 14;           // head centre; the face turns toward the front by fx
    ctx.translate(2, cy);
    if (k === "hero" && look.hood === "up") {
      // (a) the hood up: the face a soft shadow inside it, white oval eyes and brows, no mouth
      ctx.beginPath(); ctx.moveTo(-60, 52); ctx.quadraticCurveTo(-76, -40, -14, -72); ctx.quadraticCurveTo(52, -86, 70, -16); ctx.quadraticCurveTo(80, 40, 50, 62); ctx.quadraticCurveTo(-4, 76, -60, 52); ctx.closePath();
      fillInk(ctx, look.hoodie, LW);
      ellipse(ctx, fx + 4, 6, 44, 48, 0, shade(look.hoodie, 0.32), 0);
      ellipse(ctx, fx + 4, 14, 38, 38, 0, "#2A1A18", 0);
      const e = EXPR[st.expr] || EXPR.calm, mode = st.blink ? "closed" : e.eyes;
      [[fx - 14, 4, 8.5], [fx + 18, 5, 9.5]].forEach(([x, y, rx], i) => {
        if (mode === "closed" || mode === "arc") { ctx.beginPath(); ctx.moveTo(x - rx, y + 2); ctx.quadraticCurveTo(x, mode === "arc" ? y - 10 : y + 6, x + rx, y + 2); ctx.lineWidth = 5; ctx.strokeStyle = C("#FFFFFF"); ctx.lineCap = "round"; ctx.stroke(); }
        else ellipse(ctx, x, y, mode === "wide" ? rx + 3 : rx, mode === "wide" ? 17 : 13, 0, "#FFFFFF", 0);
        const b = e.brow; ctx.beginPath(); ctx.moveTo(x - 9, y - 20 - (i ? b[0] : b[1]) * 0.6); ctx.lineTo(x + 9, y - 20 - (i ? b[1] : b[0]) * 0.6); ctx.lineWidth = 5; ctx.strokeStyle = C("#E9E2D8"); ctx.stroke();
      });
      ctx.restore(); return;
    }
    if (k === "abaya") {
      // the headscarf: a soft oval around the face, falling to the shoulders
      ctx.beginPath(); ctx.moveTo(-58, 70); ctx.quadraticCurveTo(-74, -50, 6, -70); ctx.quadraticCurveTo(76, -66, 70, 10); ctx.quadraticCurveTo(70, 56, 48, 78); ctx.closePath(); fillInk(ctx, look.scarf, LW);
      ellipse(ctx, fx + 4, 8, 40, 48, 0, look.skin, LW * 0.8);
      ctx.save(); ctx.translate(fx - 6, 4); eyes(ctx, look, null, st, 10, true); mouth(ctx, look, st, 14, 30); ctx.restore();
      ctx.beginPath(); ctx.moveTo(-34, -34); ctx.quadraticCurveTo(8, -58, 52, -30); ctx.lineWidth = 4; ctx.strokeStyle = C(shade(look.scarf, 0.75)); ctx.stroke();
      ctx.restore(); return;
    }
    // the open face: skin, ear, hair (or a ghutra), eyes, brows, nose, mouth
    const thobe = k === "thobe";
    if (thobe && look.head === "ghutra") {
      ctx.beginPath(); ctx.moveTo(-64, 92); ctx.quadraticCurveTo(-78, -40, -6, -72); ctx.quadraticCurveTo(66, -78, 72, -10); ctx.quadraticCurveTo(82, 52, 62, 96); ctx.closePath(); fillInk(ctx, look.cloth, LW);
      if (look.checks) { ctx.save(); ctx.clip(); ctx.strokeStyle = C(shade(look.cloth, 1.35)); ctx.lineWidth = 2; for (let i = -100; i < 100; i += 14) { ctx.beginPath(); ctx.moveTo(i, -90); ctx.lineTo(i + 60, 100); ctx.stroke(); ctx.beginPath(); ctx.moveTo(i + 60, -90); ctx.lineTo(i, 100); ctx.stroke(); } ctx.restore(); ctx.beginPath(); ctx.moveTo(-64, 92); ctx.quadraticCurveTo(-78, -40, -6, -72); ctx.quadraticCurveTo(66, -78, 72, -10); ctx.quadraticCurveTo(82, 52, 62, 96); ctx.lineWidth = LW; ctx.strokeStyle = C(INK); ctx.stroke(); }
    }
    if (!thobe) { ellipse(ctx, -40, 8, 11, 14, 0, shade(look.skin, 0.94), LW * 0.8); }
    ellipse(ctx, 0, 0, R - 4, R + 2, 0, look.skin, LW);
    if (thobe && look.head === "ghutra") {
      // the cloth's front edge over the forehead
      ctx.beginPath(); ctx.moveTo(-50, -14); ctx.quadraticCurveTo(-30, -60, 18, -60); ctx.quadraticCurveTo(58, -56, 62, -14); ctx.quadraticCurveTo(48, -40, 10, -42); ctx.quadraticCurveTo(-28, -40, -50, -14); ctx.closePath(); fillInk(ctx, look.cloth, LW * 0.8);
    } else if (look.hair) {
      ctx.beginPath(); ctx.moveTo(-56, 14); ctx.quadraticCurveTo(-66, -50, -6, -64); ctx.quadraticCurveTo(46, -70, 60, -24);
      ctx.quadraticCurveTo(50, -36, 34, -30); ctx.quadraticCurveTo(26, -42, 12, -34); ctx.quadraticCurveTo(-10, -40, -24, -22); ctx.quadraticCurveTo(-40, -10, -42, 16); ctx.closePath();
      fillInk(ctx, look.hair, LW * 0.9);
      if (look.hairLong) { ctx.beginPath(); ctx.moveTo(-50, 0); ctx.quadraticCurveTo(-70, 50, -46, 80); ctx.quadraticCurveTo(-30, 50, -38, 10); ctx.closePath(); fillInk(ctx, look.hair, LW * 0.9); }
      if (st.whiteHair) { const u = clamp(st.whiteHair, 0, 1); ctx.lineCap = "round"; for (const [a, b2, c2, d2] of [[2, -60, 16, -44], [8, -58, 26, -40]]) { ctx.beginPath(); ctx.moveTo(a, b2); ctx.quadraticCurveTo((a + c2) / 2 + 2, (b2 + d2) / 2 - 4, c2, d2); ctx.lineWidth = 6; ctx.strokeStyle = `rgba(43,29,22,${u})`; ctx.stroke(); ctx.lineWidth = 3.6; ctx.strokeStyle = `rgba(250,249,244,${u})`; ctx.stroke(); }
        // and one that stands up out of the hair, so it reads at phone size
        ctx.beginPath(); ctx.moveTo(4, -64); ctx.bezierCurveTo(2, -82, 18, -88, 14, -100 * u - 64 * (1 - u)); ctx.lineWidth = 7.5; ctx.strokeStyle = `rgba(43,29,22,${u})`; ctx.stroke(); ctx.lineWidth = 4.2; ctx.strokeStyle = `rgba(252,251,247,${u})`; ctx.stroke(); }
    }
    if (look.cap && k === "hero") {
      ctx.beginPath(); ctx.moveTo(-54, -18); ctx.quadraticCurveTo(-50, -70, 4, -70); ctx.quadraticCurveTo(54, -70, 56, -22); ctx.closePath(); fillInk(ctx, look.capColor, LW);
      ctx.beginPath(); ctx.moveTo(30, -26); ctx.quadraticCurveTo(70, -30, 92, -18); ctx.quadraticCurveTo(70, -12, 30, -18); ctx.closePath(); fillInk(ctx, shade(look.capColor, 0.8), LW * 0.8);
    }
    if (look.beard === "short" || look.beard === "grey") {
      const bc = look.beard === "grey" ? "#E4DED3" : look.hair;
      ctx.beginPath(); ctx.moveTo(-38, 14); ctx.quadraticCurveTo(-34, 58, 12, 62); ctx.quadraticCurveTo(52, 60, 56, 16); ctx.quadraticCurveTo(48, 36, 32, 34); ctx.quadraticCurveTo(14, 26, -4, 34); ctx.quadraticCurveTo(-24, 36, -38, 14); ctx.closePath(); fillInk(ctx, bc, LW * 0.8);
    }
    eyes(ctx, look, null, st, fx, false);
    // the nose: a soft little bump between the eyes, toward the front
    ctx.beginPath(); ctx.moveTo(fx - 2, 14); ctx.quadraticCurveTo(fx + 5, 22, fx + 12, 16); ctx.lineWidth = 3.5; ctx.strokeStyle = C(shade(look.skin, 0.7)); ctx.lineCap = "round"; ctx.stroke();
    if ((!look.beard || look.beard === "none") && look.kind !== "abaya") { ellipse(ctx, fx + 26, 22, 8, 4.5, 0, "#E58C78", 0); }
    if (look.age) { ctx.beginPath(); ctx.moveTo(fx - 32, 10); ctx.quadraticCurveTo(fx - 30, 16, fx - 26, 16); ctx.moveTo(fx + 22, -6); ctx.quadraticCurveTo(fx + 26, 0, fx + 30, -2); ctx.lineWidth = 2.5; ctx.strokeStyle = C(shade(look.skin, 0.7)); ctx.stroke(); }
    mouth(ctx, look, st, fx + 2, 36);
    if (look.glasses) { ctx.lineWidth = 4; ctx.strokeStyle = C(INK); for (const x of [fx - 20, fx + 10]) { ctx.beginPath(); ctx.ellipse(x, 1, 13, 12, 0, 0, Math.PI * 2); ctx.stroke(); } ctx.beginPath(); ctx.moveTo(fx - 7, 0); ctx.lineTo(fx - 3, 0); ctx.stroke(); }
    ctx.restore();
  }

  // ---------- one person ----------
  function draw(ctx, lookIn, st) {
    const look = lookOf(lookIn), p = poseAt(st), sk = skeleton(look, p), sc = (st.scale || look.scale || 1);
    ctx.save();
    ctx.translate(st.x, (st.y || 0) - (p.airY || 0) * sc);
    if (p.rot) ctx.rotate(p.rot * D2R);
    const flip = (st.dir || 1) * (st.turn == null ? 1 : st.turn);
    ctx.scale(sc * flip, sc);
    // the shadow on the ground (not when lying or high in the air)
    if (!p.rot) { const a = clamp(0.2 - (st.air || 0) / 900, 0.04, 0.2); ctx.save(); ctx.scale(1, 1); ctx.beginPath(); ctx.ellipse(6, 2, 70 - (st.air || 0) * 0.05, 11, 0, 0, Math.PI * 2); ctx.fillStyle = `rgba(20,14,30,${a})`; ctx.fill(); ctx.restore(); }
    const longRobe = look.kind === "thobe" || look.kind === "abaya";
    const sleeve = look.kind === "hero" ? look.hoodie : longRobe ? look.robe : look.topColor;
    const aw = look.kind === "kid" ? 26 : 32;
    // swing of the hoodie strings and the robe's hem: from the body's speed (a spring that trails it)
    const sw = clamp(-(st.vx || 0) * 0.035 * (st.dir || 1), -28, 28) + 6 * Math.sin((st.phase || 0) + 1.2) * (st.gait ? 1 : 0) + (st.kick || 0);
    arm(ctx, sk.armB, look, true, sleeve, aw, p.hands);
    if (longRobe) {
      // under a robe only the shins and shoes show
      for (const [L, back] of [[sk.legB, true], [sk.legF, false]]) { const pants = look.robe; limb(ctx, [L[1], L[2]], 20, back ? shade(look.skin, 0.9) : look.skin, LW); shoe(ctx, L[2], L[3], look, 14); }
    } else {
      leg(ctx, sk.legB, look, true, look.kind === "kid" ? 30 : 38);
      leg(ctx, sk.legF, look, false, look.kind === "kid" ? 30 : 38);
    }
    hoodBack(ctx, look, sk);
    torso(ctx, look, st, sk, longRobe ? clamp((sk.legF[2][0] - sk.legB[2][0]) * 0.12, -14, 14) : 0);
    if (st.blanket) {
      // a blanket over a sleeper (drawn in his own frame, so it lies along him), the front arm stays over it
      // a soft lump over the body (its front faces up when he lies down), a lighter folded hem at the chest, one crease
      ctx.beginPath(); ctx.moveTo(-70, 30); ctx.bezierCurveTo(-84, -60, -86, -190, -76, -256); ctx.quadraticCurveTo(8, -290, 96, -258);
      ctx.bezierCurveTo(126, -170, 120, -40, 96, 28); ctx.quadraticCurveTo(14, 46, -70, 30); ctx.closePath(); fillInk(ctx, st.blanket, LW);
      ctx.beginPath(); ctx.moveTo(-76, -256); ctx.quadraticCurveTo(8, -290, 96, -258); ctx.lineTo(104, -222); ctx.quadraticCurveTo(10, -250, -79, -222); ctx.closePath(); fillInk(ctx, shade(st.blanket, 1.22), LW * 0.8);
      ctx.beginPath(); ctx.moveTo(30, -160); ctx.quadraticCurveTo(76, -112, 110, -118); ctx.lineWidth = 3.5; ctx.lineCap = "round"; ctx.strokeStyle = C(shade(st.blanket, 0.8)); ctx.stroke();
    }
    head(ctx, look, Object.assign({}, st, { expr: st.expr || (POSES[st.pose] || {}).expr || "calm", eyes: st.pose === "sleep" ? "closed" : st.eyes }), sk);
    strings(ctx, look, sk, sw);
    arm(ctx, sk.armF, look, false, sleeve, aw, p.hands);
    ctx.restore();
  }
  // the hands in world units (same transform as draw)
  function hands(lookIn, st) {
    const look = lookOf(lookIn), p = poseAt(st), sk = skeleton(look, p), sc = (st.scale || look.scale || 1), flip = (st.dir || 1) * (st.turn == null ? 1 : st.turn);
    const r = (p.rot || 0) * D2R, tr = (q) => { const x = q[0] * sc * flip, y = q[1] * sc; return [st.x + x * Math.cos(r) - y * Math.sin(r), (st.y || 0) - (p.airY || 0) * sc + x * Math.sin(r) + y * Math.cos(r)]; };
    return { F: tr(sk.armF[2]), B: tr(sk.armB[2]), head: tr([sk.neck[0] + 4, sk.neck[1] - 62]), chest: tr([sk.neck[0] + 10, sk.neck[1] + 40]) };
  }
  window.People = { draw, hands, lookOf, POSES, EXPR, KINDS, HERO, LW };
})();
/* English footer: the cut-out rig of «تحويل خام» (copied from «ماذا لو خام» and changed): a flat outlined person (the hero in a hoodie with an open face or
 * the hood up; men in a shirt or a thobe and ghutra; women in an abaya and headscarf; kids), poses eased with a small
 * overshoot, two-bone IK for claps and catches, walk, run and dash cycles by distance, blinks, feelings in the eyes,
 * brows and mouth, and the hoodie strings trailing the body's speed. */
