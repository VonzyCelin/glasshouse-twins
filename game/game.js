'use strict';
/* =====================================================================
   The Glasshouse Twins — a spot-the-difference conservatory.
   Ten hand-painted canvas houses, twelve deliberate differences in
   each (120 total). Every scene is a painter function paint(ctx, alt, R):
   `alt(i)` is true only on the twin panel for difference i, and the
   seeded RNG `R` is reset before every paint, so the two panels are
   pixel-identical except where a difference deliberately changes them.
   No assets, no network: everything is drawn, every sound is WebAudio.
   ===================================================================== */

const W = 800, H = 600;                 // logical panel size
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;

/* Seeded RNG (mulberry32) — reset per paint so twins match exactly. */
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hashString(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/* ---------------- small drawing helpers ---------------- */
function rr(c, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r);
  c.closePath();
}
function circ(c, x, y, r, fill) { c.beginPath(); c.arc(x, y, r, 0, 7); if (fill) { c.fillStyle = fill; c.fill(); } }
function ell(c, x, y, rx, ry, fill, rot) {
  c.beginPath(); c.ellipse(x, y, rx, ry, rot || 0, 0, 7);
  if (fill) { c.fillStyle = fill; c.fill(); }
}
function poly(c, pts, fill) {
  c.beginPath(); c.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
  c.closePath(); if (fill) { c.fillStyle = fill; c.fill(); }
}
function line(c, x1, y1, x2, y2, stroke, w) {
  c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2);
  c.strokeStyle = stroke; c.lineWidth = w || 2; c.lineCap = 'round'; c.stroke();
}
function curve(c, x1, y1, cx, cy, x2, y2, stroke, w) {
  c.beginPath(); c.moveTo(x1, y1); c.quadraticCurveTo(cx, cy, x2, y2);
  c.strokeStyle = stroke; c.lineWidth = w || 2; c.lineCap = 'round'; c.stroke();
}
function grad(c, x0, y0, x1, y1, stops) {
  const g = c.createLinearGradient(x0, y0, x1, y1);
  for (const [t, col] of stops) g.addColorStop(t, col);
  return g;
}
function shadow(c, x, y, rx, ry, a) { ell(c, x, y, rx, ry, `rgba(20,40,26,${a == null ? .22 : a})`); }

/* A single leaf: pointed oval along an angle, with a centre vein. */
function leaf(c, x, y, len, ang, col, vein) {
  c.save(); c.translate(x, y); c.rotate(ang);
  c.beginPath();
  c.moveTo(0, 0);
  c.quadraticCurveTo(len * .45, -len * .30, len, 0);
  c.quadraticCurveTo(len * .45, len * .30, 0, 0);
  c.fillStyle = col; c.fill();
  c.beginPath(); c.moveTo(2, 0); c.lineTo(len - 3, 0);
  c.strokeStyle = vein || 'rgba(255,255,255,.35)'; c.lineWidth = Math.max(1, len * .035); c.stroke();
  c.restore();
}
/* A spray of leaves fanning from one point. */
function spray(c, x, y, len, baseAng, spread, n, cols, R) {
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? .5 : i / (n - 1);
    const ang = baseAng + (t - .5) * spread + (R() - .5) * .12;
    leaf(c, x, y, len * (0.78 + R() * .4), ang, cols[i % cols.length]);
  }
}
/* Arching fern frond with pinnae. */
function frond(c, x, y, len, ang, col, R) {
  const ex = x + Math.cos(ang) * len, ey = y + Math.sin(ang) * len + len * .34;
  const mx = x + Math.cos(ang) * len * .55, my = y + Math.sin(ang) * len * .55 - len * .16;
  curve(c, x, y, mx, my, ex, ey, col, 3);
  for (let i = 1; i <= 9; i++) {
    const t = i / 10;
    const px = lerp(lerp(x, mx, t), lerp(mx, ex, t), t);
    const py = lerp(lerp(y, my, t), lerp(my, ey, t), t);
    const s = len * .20 * (1 - t * .65);
    leaf(c, px, py, s, ang - .85, col); leaf(c, px, py, s, ang + .85, col);
  }
}
/* Simple many-petal flower with a golden heart. */
function flower(c, x, y, r, petal, heart, petals, R) {
  petals = petals || 6;
  for (let i = 0; i < petals; i++) {
    const a = (i / petals) * Math.PI * 2 + (R ? R() * .2 : 0);
    ell(c, x + Math.cos(a) * r * .62, y + Math.sin(a) * r * .62, r * .58, r * .34, petal, a);
  }
  circ(c, x, y, r * .34, heart || '#f2c94c');
  circ(c, x - r * .1, y - r * .1, r * .12, 'rgba(255,255,255,.55)');
}
/* Moth orchid bloom: three broad petals, two sepals, a lip. */
function orchid(c, x, y, r, col, lip) {
  ell(c, x - r * .55, y - r * .3, r * .62, r * .4, col, -.7);
  ell(c, x + r * .55, y - r * .3, r * .62, r * .4, col, .7);
  ell(c, x, y - r * .72, r * .42, r * .55, col, 0);
  ell(c, x - r * .5, y + r * .42, r * .55, r * .34, col, .65);
  ell(c, x + r * .5, y + r * .42, r * .55, r * .34, col, -.65);
  circ(c, x, y + r * .08, r * .3, lip);
  circ(c, x, y - r * .05, r * .15, '#fff3d6');
}
/* Terracotta pot with rim and optional painted band. */
function pot(c, x, y, w, h, col, band) {
  shadow(c, x, y + h, w * .55, 7, .25);
  poly(c, [[x - w / 2, y], [x + w / 2, y], [x + w * .36, y + h], [x - w * .36, y + h]], col);
  rr(c, x - w / 2 - 4, y - 11, w + 8, 14, 4); c.fillStyle = col; c.fill();
  c.fillStyle = 'rgba(0,0,0,.16)'; c.fillRect(x - w / 2 - 4, y + 1, w + 8, 3);
  if (band) { c.fillStyle = band; c.fillRect(x - w * .44, y + h * .42, w * .88, h * .2); }
  ell(c, x, y - 9, w * .46, 6, '#4a3220');
}
/* Potted plant: pot + leafy spray (+ optional blooms). */
function pottedPlant(c, x, y, s, leafCols, bloomCol, R) {
  R = mulberry32((x * 131 + y * 17 + s * 997) | 0); // local stream: presence never shifts the scene RNG
  spray(c, x, y - 8 * s, 52 * s, -Math.PI / 2, 1.9, 7, leafCols, R);
  if (bloomCol) for (let i = 0; i < 3; i++)
    flower(c, x + (R() - .5) * 56 * s, y - (34 + R() * 26) * s, 10 * s, bloomCol, '#f2c94c', 6, R);
  pot(c, x, y, 52 * s, 44 * s, '#b56545');
}
/* Hanging planter on chains, trailing vines. */
function hanging(c, x, y, s, leafCols, R) {
  R = mulberry32((x * 149 + y * 23 + s * 613) | 0); // local stream, as above
  line(c, x, 0, x - 22 * s, y, 'rgba(60,50,30,.65)', 2);
  line(c, x, 0, x + 22 * s, y, 'rgba(60,50,30,.65)', 2);
  line(c, x, 0, x, y - 4, 'rgba(60,50,30,.65)', 2);
  for (let i = 0; i < 6; i++) {
    const vx = x + (i - 2.5) * 13 * s, drop = (46 + R() * 52) * s;
    curve(c, vx, y + 8 * s, vx + (R() - .5) * 18, y + drop * .6, vx + (R() - .5) * 22, y + drop, leafCols[1], 2.5);
    for (let j = 1; j <= 4; j++)
      leaf(c, vx + (R() - .5) * 12, y + drop * j / 4.4, 15 * s, R() * 6.28, leafCols[j % leafCols.length]);
  }
  spray(c, x, y, 40 * s, -Math.PI / 2, 2.1, 7, leafCols, R);
  poly(c, [[x - 30 * s, y], [x + 30 * s, y], [x + 19 * s, y + 30 * s], [x - 19 * s, y + 30 * s]], '#8a5a3b');
  rr(c, x - 33 * s, y - 7 * s, 66 * s, 11 * s, 4); c.fillStyle = '#a06a42'; c.fill();
}
/* Butterfly with patterned wings. */
function butterfly(c, x, y, s, colA, colB, flap) {
  const f = flap == null ? .55 : flap;
  c.save(); c.translate(x, y);
  for (const dir of [-1, 1]) {
    c.save(); c.scale(dir * f, 1);
    ell(c, 17 * s, -11 * s, 19 * s, 13 * s, colA, -.5);
    ell(c, 15 * s, 11 * s, 15 * s, 11 * s, colB, .55);
    circ(c, 21 * s, -13 * s, 4.6 * s, 'rgba(255,255,255,.85)');
    circ(c, 13 * s, 12 * s, 3.4 * s, 'rgba(255,255,255,.7)');
    c.restore();
  }
  ell(c, 0, 0, 3.4 * s, 15 * s, '#33241c');
  circ(c, 0, -15 * s, 4.4 * s, '#33241c');
  curve(c, 0, -18 * s, -8 * s, -27 * s, -13 * s, -28 * s, '#33241c', 1.6);
  curve(c, 0, -18 * s, 8 * s, -27 * s, 13 * s, -28 * s, '#33241c', 1.6);
  c.restore();
}
/* Small songbird perched, facing right. */
function bird(c, x, y, s, body, belly, wing) {
  poly(c, [[x - 8 * s, y + 6 * s], [x - 30 * s, y + 20 * s], [x - 24 * s, y + 26 * s], [x - 2 * s, y + 13 * s]], wing);
  ell(c, x, y, 19 * s, 14 * s, body, -.35);
  ell(c, x + 6 * s, y + 5 * s, 12 * s, 9 * s, belly, -.35);
  circ(c, x + 16 * s, y - 11 * s, 10 * s, body);
  ell(c, x - 3 * s, y - 3 * s, 13 * s, 8 * s, wing, -.5);
  poly(c, [[x + 24 * s, y - 13 * s], [x + 36 * s, y - 9 * s], [x + 24 * s, y - 6 * s]], '#e8a13a');
  circ(c, x + 19 * s, y - 13 * s, 2.4 * s, '#1c1c1c');
  line(c, x - 2 * s, y + 13 * s, x - 2 * s, y + 21 * s, '#6b4a2a', 2);
  line(c, x + 6 * s, y + 13 * s, x + 6 * s, y + 21 * s, '#6b4a2a', 2);
}
/* Frog sitting, big eyes. */
function frog(c, x, y, s, col) {
  ell(c, x, y, 24 * s, 16 * s, col);
  ell(c, x, y + 6 * s, 15 * s, 9 * s, 'rgba(255,255,240,.75)');
  circ(c, x - 13 * s, y - 14 * s, 8 * s, col); circ(c, x + 13 * s, y - 14 * s, 8 * s, col);
  circ(c, x - 13 * s, y - 15 * s, 4.6 * s, '#fff'); circ(c, x + 13 * s, y - 15 * s, 4.6 * s, '#fff');
  circ(c, x - 13 * s, y - 15 * s, 2.4 * s, '#16211a'); circ(c, x + 13 * s, y - 15 * s, 2.4 * s, '#16211a');
  c.beginPath(); c.arc(x, y - 2 * s, 11 * s, .25, Math.PI - .25);
  c.strokeStyle = 'rgba(20,50,30,.7)'; c.lineWidth = 2.2 * s; c.stroke();
  ell(c, x - 24 * s, y + 11 * s, 10 * s, 6 * s, col, .4);
  ell(c, x + 24 * s, y + 11 * s, 10 * s, 6 * s, col, -.4);
}
/* Snail with a spiral shell. */
function snail(c, x, y, s, shell) {
  ell(c, x, y, 24 * s, 8 * s, '#c9b18c');
  circ(c, x + 20 * s, y - 6 * s, 7 * s, '#c9b18c');
  line(c, x + 23 * s, y - 11 * s, x + 27 * s, y - 22 * s, '#c9b18c', 2.4 * s);
  line(c, x + 18 * s, y - 11 * s, x + 18 * s, y - 23 * s, '#c9b18c', 2.4 * s);
  circ(c, x + 27 * s, y - 23 * s, 2.6 * s, '#5a4632'); circ(c, x + 18 * s, y - 24 * s, 2.6 * s, '#5a4632');
  circ(c, x - 6 * s, y - 14 * s, 17 * s, shell);
  c.beginPath(); c.arc(x - 6 * s, y - 14 * s, 11 * s, 0, 7); c.strokeStyle = 'rgba(0,0,0,.28)'; c.lineWidth = 3 * s; c.stroke();
  c.beginPath(); c.arc(x - 6 * s, y - 14 * s, 5.5 * s, 0, 7); c.stroke();
}
/* Watering can. */
function wateringCan(c, x, y, s, col) {
  shadow(c, x, y + 26 * s, 34 * s, 6, .25);
  rr(c, x - 26 * s, y - 22 * s, 52 * s, 48 * s, 9 * s); c.fillStyle = col; c.fill();
  ell(c, x, y - 22 * s, 26 * s, 7 * s, col);
  ell(c, x, y - 23 * s, 15 * s, 4.5 * s, 'rgba(0,0,0,.3)');
  poly(c, [[x - 24 * s, y + 8 * s], [x - 52 * s, y - 16 * s], [x - 44 * s, y - 24 * s], [x - 18 * s, y - 6 * s]], col);
  ell(c, x - 49 * s, y - 21 * s, 9 * s, 6 * s, col, -.7);
  c.beginPath(); c.arc(x + 30 * s, y, 17 * s, -1.2, 1.2); c.strokeStyle = col; c.lineWidth = 6 * s; c.stroke();
  c.beginPath(); c.arc(x, y - 24 * s, 17 * s, Math.PI, 0); c.strokeStyle = col; c.lineWidth = 5 * s; c.stroke();
  c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(x - 20 * s, y - 16 * s, 8 * s, 36 * s);
}
/* Wooden sign on a post, with a painted glyph or arrow. */
function sign(c, x, y, s, board, glyph) {
  line(c, x, y + 8 * s, x, y + 62 * s, '#6b4a2a', 7 * s);
  rr(c, x - 42 * s, y - 26 * s, 84 * s, 40 * s, 6 * s); c.fillStyle = board; c.fill();
  c.strokeStyle = 'rgba(60,40,20,.55)'; c.lineWidth = 2.5; c.stroke();
  if (glyph === '▶' || glyph === '◀') {
    const dir = glyph === '▶' ? 1 : -1;
    poly(c, [[x - 14 * s * dir, y - 19 * s], [x - 14 * s * dir, y + 9 * s], [x + 18 * s * dir, y - 5 * s]], '#fff7e0');
    return;
  }
  c.fillStyle = '#fff7e0'; c.font = `700 ${26 * s}px Georgia, serif`;
  c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText(glyph, x, y - 5 * s);
}
/* Mushroom cluster. */
function mushroom(c, x, y, s, cap) {
  rr(c, x - 6 * s, y - 22 * s, 12 * s, 24 * s, 5 * s); c.fillStyle = '#f3e6cf'; c.fill();
  c.beginPath(); c.arc(x, y - 20 * s, 22 * s, Math.PI, 0); c.closePath();
  c.fillStyle = cap; c.fill();
  circ(c, x - 9 * s, y - 32 * s, 3.6 * s, 'rgba(255,255,255,.9)');
  circ(c, x + 8 * s, y - 37 * s, 2.8 * s, 'rgba(255,255,255,.9)');
  circ(c, x + 1 * s, y - 27 * s, 2.2 * s, 'rgba(255,255,255,.9)');
}
/* Bee with striped body and translucent wings. */
function bee(c, x, y, s) {
  ell(c, x - 4 * s, y - 11 * s, 11 * s, 6 * s, 'rgba(230,245,255,.75)', -.6);
  ell(c, x + 7 * s, y - 11 * s, 10 * s, 5.5 * s, 'rgba(230,245,255,.6)', .5);
  ell(c, x, y, 16 * s, 11 * s, '#f2c94c');
  c.save(); c.beginPath(); c.ellipse(x, y, 16 * s, 11 * s, 0, 0, 7); c.clip();
  c.fillStyle = '#33241c';
  c.fillRect(x - 9 * s, y - 12 * s, 6 * s, 24 * s);
  c.fillRect(x + 2 * s, y - 12 * s, 6 * s, 24 * s);
  c.restore();
  circ(c, x + 15 * s, y - 2 * s, 2.2 * s, '#33241c');
}
/* Glass orb hanging from the roof — the house's own lamps. */
function orb(c, x, y, r, col, lit) {
  line(c, x, 0, x, y - r, 'rgba(60,50,30,.6)', 2);
  if (lit) {
    const g = c.createRadialGradient(x, y, 2, x, y, r * 3.1);
    g.addColorStop(0, 'rgba(255,226,150,.75)'); g.addColorStop(1, 'rgba(255,226,150,0)');
    c.fillStyle = g; c.beginPath(); c.arc(x, y, r * 3.1, 0, 7); c.fill();
  }
  circ(c, x, y, r, col);
  circ(c, x - r * .35, y - r * .4, r * .3, 'rgba(255,255,255,.8)');
  rr(c, x - r * .4, y - r - 6, r * .8, 8, 3); c.fillStyle = '#8a6a3b'; c.fill();
}
/* Bench with a cushion. */
function bench(c, x, y, s, wood, cushion) {
  shadow(c, x, y + 34 * s, 86 * s, 9, .25);
  for (let i = 0; i < 3; i++) { rr(c, x - 82 * s, y - 52 * s + i * 15 * s, 164 * s, 10 * s, 4); c.fillStyle = wood; c.fill(); }
  rr(c, x - 86 * s, y - 8 * s, 172 * s, 13 * s, 5); c.fillStyle = wood; c.fill();
  rr(c, x - 72 * s, y - 24 * s, 144 * s, 17 * s, 8); c.fillStyle = cushion; c.fill();
  c.fillStyle = 'rgba(255,255,255,.25)';
  for (let i = 0; i < 5; i++) circ(c, x - 56 * s + i * 28 * s, y - 15 * s, 3 * s, 'rgba(0,0,0,.25)');
  line(c, x - 74 * s, y + 4 * s, x - 78 * s, y + 34 * s, '#4a3620', 7 * s);
  line(c, x + 74 * s, y + 4 * s, x + 78 * s, y + 34 * s, '#4a3620', 7 * s);
  line(c, x - 80 * s, y - 54 * s, x - 80 * s, y + 2 * s, '#4a3620', 7 * s);
  line(c, x + 80 * s, y - 54 * s, x + 80 * s, y + 2 * s, '#4a3620', 7 * s);
}
/* Koi fish, seen from above, swimming right. */
function koi(c, x, y, s, body, patch, ang) {
  c.save(); c.translate(x, y); c.rotate(ang || 0);
  poly(c, [[-34 * s, 0], [-56 * s, -17 * s], [-52 * s, 0], [-56 * s, 17 * s]], body);
  ell(c, 0, 0, 38 * s, 15 * s, body);
  ell(c, 8 * s, -4 * s, 15 * s, 9 * s, patch, .3);
  ell(c, -18 * s, 5 * s, 11 * s, 7 * s, patch, -.3);
  ell(c, 4 * s, -16 * s, 13 * s, 6 * s, body, -.7);
  ell(c, 4 * s, 16 * s, 13 * s, 6 * s, body, .7);
  circ(c, 29 * s, -6 * s, 2.6 * s, '#1c1c1c'); circ(c, 29 * s, 6 * s, 2.6 * s, '#1c1c1c');
  c.restore();
}
/* Lily pad with an optional lotus. */
function lily(c, x, y, r, col, bloom) {
  c.beginPath(); c.moveTo(x, y);
  c.arc(x, y, r, .5, Math.PI * 2 - .5); c.closePath();
  c.fillStyle = col; c.fill();
  c.strokeStyle = 'rgba(255,255,255,.3)'; c.lineWidth = 2;
  for (let i = 0; i < 5; i++) {
    const a = .8 + i * 1.05;
    line(c, x, y, x + Math.cos(a) * r * .88, y + Math.sin(a) * r * .88, 'rgba(255,255,255,.28)', 2);
  }
  if (bloom) flower(c, x + r * .3, y - r * .35, r * .42, bloom, '#f2c94c', 7);
}
/* Barrel cactus with ribs and a crown flower. */
function barrel(c, x, y, s, col, bloom) {
  ell(c, x, y, 34 * s, 40 * s, col);
  c.strokeStyle = 'rgba(0,0,0,.22)'; c.lineWidth = 3 * s;
  for (let i = -2; i <= 2; i++) {
    c.beginPath(); c.ellipse(x, y, Math.abs(i) * 13 * s + 2, 39 * s, 0, 0, 7); c.stroke();
  }
  for (let i = 0; i < 14; i++) {
    const a = i / 14 * 6.28, px = x + Math.cos(a) * 30 * s, py = y + Math.sin(a) * 36 * s;
    line(c, px, py, px + Math.cos(a) * 7 * s, py + Math.sin(a) * 7 * s, '#f3e6cf', 1.8);
  }
  if (bloom) flower(c, x, y - 42 * s, 13 * s, bloom, '#f2c94c', 8);
}
/* Columnar cactus with arms. */
function saguaro(c, x, y, s, col, arms) {
  c.fillStyle = col;
  rr(c, x - 17 * s, y - 150 * s, 34 * s, 152 * s, 16 * s); c.fill();
  if (arms > 0) { rr(c, x - 52 * s, y - 108 * s, 20 * s, 58 * s, 10 * s); c.fill(); rr(c, x - 52 * s, y - 66 * s, 38 * s, 18 * s, 9 * s); c.fill(); }
  if (arms > 1) { rr(c, x + 33 * s, y - 126 * s, 20 * s, 64 * s, 10 * s); c.fill(); rr(c, x + 14 * s, y - 80 * s, 39 * s, 18 * s, 9 * s); c.fill(); }
  c.strokeStyle = 'rgba(0,0,0,.2)'; c.lineWidth = 3 * s;
  for (const dx of [-9, 0, 9]) line(c, x + dx * s, y - 144 * s, x + dx * s, y - 6 * s, 'rgba(0,0,0,.18)', 3 * s);
  circ(c, x, y - 152 * s, 7 * s, '#f6efdc');
}
/* Palm trunk + frond crown; returns crown point. */
function palm(c, x, y, hgt, lean, cols, R, fronds) {
  R = mulberry32((x * 173 + hgt * 29) | 0); // local stream, as above
  const tx = x + lean, ty = y - hgt;
  c.beginPath(); c.moveTo(x - 13, y);
  c.quadraticCurveTo(x + lean * .4 - 9, y - hgt * .55, tx - 8, ty);
  c.lineTo(tx + 8, ty);
  c.quadraticCurveTo(x + lean * .4 + 11, y - hgt * .55, x + 13, y);
  c.closePath(); c.fillStyle = '#8a6a4a'; c.fill();
  c.strokeStyle = 'rgba(70,48,26,.55)'; c.lineWidth = 3;
  for (let i = 1; i < 7; i++) {
    const t = i / 7, px = lerp(x, tx, t), py = lerp(y, ty, t);
    c.beginPath(); c.arc(px, py, 12 - t * 3, .3, Math.PI - .3); c.stroke();
  }
  for (let i = 0; i < fronds; i++) {
    const a = -Math.PI / 2 + (i - (fronds - 1) / 2) * .37 + (R() - .5) * .08;
    frond(c, tx, ty, 118 + R() * 34, a, cols[i % cols.length], R);
  }
  return [tx, ty];
}

/* Echeveria rosette: three rings of plump pointed leaves. */
function rosette(c, x, y, r, cols) {
  for (const [n, rr2, len] of [[9, .62, .62], [7, .36, .5], [5, .12, .36]])
    for (let i = 0; i < n; i++) {
      const a = i / n * 6.283 + rr2 * 2.1;
      leaf(c, x + Math.cos(a) * r * rr2 * .55, y + Math.sin(a) * r * rr2 * .4,
        r * len, a, cols[i % cols.length], 'rgba(255,255,255,.45)');
    }
  circ(c, x, y, r * .16, cols[cols.length - 1]);
  circ(c, x - r * .05, y - r * .06, r * .06, 'rgba(255,255,255,.7)');
}
/* Snowy alpine pine: tiered branches, trunk, snow dusting. */
function pine(c, x, y, s, col, snow) {
  line(c, x, y, x, y - 34 * s, '#5a4030', 9 * s);
  for (let i = 0; i < 4; i++) {
    const wdt = (86 - i * 17) * s, ty = y - (28 + i * 34) * s;
    poly(c, [[x - wdt / 2, ty], [x + wdt / 2, ty], [x, ty - 52 * s]], col);
    if (snow) poly(c, [[x - wdt * .3, ty - 30 * s], [x + wdt * .3, ty - 30 * s], [x, ty - 52 * s]], 'rgba(250,253,255,.92)');
  }
  circ(c, x, y - 168 * s, 5 * s, '#f6efdc');
}
/* String of festoon bulbs sagging between two points. */
function festoon(c, x1, y1, x2, y2, sag, cols, skip) {
  curve(c, x1, y1, (x1 + x2) / 2, Math.max(y1, y2) + sag * 2, x2, y2, 'rgba(70,48,30,.75)', 2.5);
  for (let i = 1; i < 9; i++) {
    if (i === skip) continue;
    const t = i / 9;
    const x = lerp(lerp(x1, (x1 + x2) / 2, t), lerp((x1 + x2) / 2, x2, t), t);
    const y = lerp(lerp(y1, Math.max(y1, y2) + sag * 2, t), lerp(Math.max(y1, y2) + sag * 2, y2, t), t);
    line(c, x, y, x, y + 9, 'rgba(70,48,30,.8)', 2);
    const g = c.createRadialGradient(x, y + 17, 1, x, y + 17, 20);
    g.addColorStop(0, 'rgba(255,226,150,.8)'); g.addColorStop(1, 'rgba(255,226,150,0)');
    c.fillStyle = g; c.beginPath(); c.arc(x, y + 17, 20, 0, 7); c.fill();
    circ(c, x, y + 17, 7.5, cols[i % cols.length]);
    circ(c, x - 2, y + 14, 2.2, 'rgba(255,255,255,.9)');
  }
}

/* ---------------- the glasshouse shell ----------------
   Sky, distant garden, arched iron ribs, pane glints, tiled floor.
   `pal` carries each house's light; opts tweak sun/moon/hills. */
function backdrop(c, pal, R, opts) {
  opts = opts || {};
  c.fillStyle = grad(c, 0, 0, 0, H, [[0, pal.sky[0]], [.55, pal.sky[1]], [1, pal.sky[2]]]);
  c.fillRect(0, 0, W, H);
  if (opts.sun) {
    const [sx, sy, sr] = opts.sun;
    const g = c.createRadialGradient(sx, sy, 4, sx, sy, sr * 3.4);
    g.addColorStop(0, 'rgba(255,240,190,.95)'); g.addColorStop(.35, 'rgba(255,226,150,.45)'); g.addColorStop(1, 'rgba(255,226,150,0)');
    c.fillStyle = g; c.beginPath(); c.arc(sx, sy, sr * 3.4, 0, 7); c.fill();
    circ(c, sx, sy, sr, '#fff3cf');
  }
  if (opts.clouds) for (let i = 0; i < 5; i++) {
    const cx = 70 + R() * 660, cy = 46 + R() * 110, s = .7 + R() * .9;
    c.fillStyle = 'rgba(255,255,255,.5)';
    ell(c, cx, cy, 52 * s, 17 * s, 'rgba(255,255,255,.5)');
    ell(c, cx - 30 * s, cy + 6 * s, 36 * s, 13 * s, 'rgba(255,255,255,.45)');
    ell(c, cx + 34 * s, cy + 5 * s, 40 * s, 14 * s, 'rgba(255,255,255,.45)');
  }
  /* distant garden silhouettes through the glass */
  c.fillStyle = pal.far;
  c.beginPath(); c.moveTo(0, 392);
  for (let x = 0; x <= W; x += 40) c.lineTo(x, 392 - 46 - Math.sin(x * .011 + pal.seed) * 30 - R() * 14);
  c.lineTo(W, 430); c.lineTo(0, 430); c.closePath(); c.fill();
  for (let i = 0; i < 26; i++) {
    const tx = R() * W, ty = 330 + R() * 66, tr = 20 + R() * 34;
    circ(c, tx, ty, tr, pal.far);
  }
  /* floor: perspective tiles */
  c.fillStyle = grad(c, 0, 428, 0, H, [[0, pal.floor[0]], [1, pal.floor[1]]]);
  c.fillRect(0, 428, W, H - 428);
  c.strokeStyle = 'rgba(60,44,26,.28)'; c.lineWidth = 2;
  for (let i = 0; i <= 10; i++) {
    const x = i * 80;
    line(c, 400 + (x - 400) * .72, 428, x + (x - 400) * .22, H, 'rgba(60,44,26,.25)', 2);
  }
  for (let i = 0; i < 5; i++) {
    const y = 428 + Math.pow(i / 4, 1.6) * 172;
    line(c, 0, y, W, y, 'rgba(60,44,26,.25)', 2);
  }
  /* arched iron ribs + mullions */
  c.strokeStyle = pal.iron; c.lineCap = 'round';
  for (const [x, wdt] of [[6, 9], [196, 6], [400, 7], [604, 6], [794, 9]]) {
    c.lineWidth = wdt;
    c.beginPath(); c.moveTo(x, H);
    c.quadraticCurveTo(x + (400 - x) * .16, 120, 400 + (x - 400) * .34, 8);
    c.stroke();
  }
  for (const [y, wdt] of [[428, 7], [300, 4], [188, 4], [92, 4]]) {
    c.lineWidth = wdt;
    c.beginPath(); c.moveTo(0, y);
    c.quadraticCurveTo(400, y - (428 - y) * .34, W, y);
    c.stroke();
  }
  /* pane glints */
  c.fillStyle = 'rgba(255,255,255,.10)';
  for (const [x, y, wdt] of [[70, 60, 90], [470, 40, 120], [640, 210, 80], [180, 250, 70]]) {
    poly(c, [[x, y + 130], [x + wdt, y], [x + wdt + 34, y], [x + 34, y + 130]], 'rgba(255,255,255,.09)');
  }
  /* light shafts */
  if (opts.shafts) for (let i = 0; i < 3; i++) {
    const x = 140 + i * 240 + R() * 60;
    poly(c, [[x, 0], [x + 90, 0], [x + 230, 470], [x + 60, 470]], 'rgba(255,244,200,.10)');
  }
}
/* Dense foliage framing the corners so no house feels empty. */
function foliageFrame(c, cols, R, density) {
  density = density || 1;
  for (const [cx, cy, base] of [[-6, 596, -0.9], [806, 596, Math.PI + 0.9], [-4, 430, -0.5], [804, 430, Math.PI + 0.5]])
    spray(c, cx, cy, 120 * density, base, 1.5, 8, cols, R);
  for (let i = 0; i < 7; i++) {
    const x = 40 + i * 118 + R() * 30, drop = 34 + R() * 58;
    curve(c, x, -4, x + (R() - .5) * 26, drop * .6, x + (R() - .5) * 34, drop, cols[1], 3);
    for (let j = 1; j <= 4; j++)
      leaf(c, x + (R() - .5) * 16, drop * j / 4.3, 21, R() * 6.28, cols[j % cols.length]);
  }
}
/* A planted bed: soil mound, leafy clumps, scattered blooms. */
function bed(c, x, y, wdt, cols, bloomCols, R) {
  R = mulberry32((x * 191 + y * 31 + wdt) | 0); // local stream, as above
  ell(c, x, y, wdt / 2, 26, '#5a4030');
  ell(c, x, y - 6, wdt / 2 - 8, 20, '#6b4c36');
  const n = Math.round(wdt / 34);
  for (let i = 0; i < n; i++) {
    const px = x - wdt / 2 + 24 + (i / Math.max(1, n - 1)) * (wdt - 48) + (R() - .5) * 14;
    spray(c, px, y - 12, 44 + R() * 22, -Math.PI / 2, 1.8, 6, cols, R);
    if (bloomCols && R() > .35)
      flower(c, px + (R() - .5) * 30, y - 40 - R() * 24, 10 + R() * 5, bloomCols[i % bloomCols.length], '#f2c94c', 6, R);
  }
}
/* Tiered shelf of small pots along a wall. */
function shelf(c, x, y, wdt, cols, bloomCols, R) {
  R = mulberry32((x * 211 + y * 37 + wdt) | 0); // local stream, as above
  for (let tier = 0; tier < 2; tier++) {
    const sy = y + tier * 74;
    rr(c, x - wdt / 2, sy, wdt, 9, 3); c.fillStyle = '#7a5636'; c.fill();
    const n = Math.floor(wdt / 58);
    for (let i = 0; i < n; i++)
      pottedPlant(c, x - wdt / 2 + 34 + i * 58 + (R() - .5) * 6, sy - 40, .72, cols,
        bloomCols && R() > .4 ? bloomCols[(i + tier) % bloomCols.length] : null, R);
  }
  line(c, x - wdt / 2 + 8, y - 6, x - wdt / 2 + 8, y + 118, '#5f4226', 6);
  line(c, x + wdt / 2 - 8, y - 6, x + wdt / 2 - 8, y + 118, '#5f4226', 6);
}
/* Drifting motes / petals in the light — seeded, so twins agree. */
function motes(c, R, n, col) {
  for (let i = 0; i < n; i++)
    circ(c, R() * W, R() * 480, 1.6 + R() * 2.6, col);
}

/* =====================================================================
   THE TEN HOUSES
   diffs[i] = {x, y, r, label}; paint(c, alt, R) draws the house, and
   alt(i) flips exactly the i-th difference on the twin panel.
   ===================================================================== */
const SCENES = [

/* ---------- 1 · Orchid House ---------- */
{
  id: 'orchid', name: 'Orchid House', seed: 1101,
  sub: 'Dawn light, moth orchids, one very patient snail.',
  blurb: 'Moth orchids at dawn — a songbird, a snail, and a cushion that cannot decide its colour.',
  diffs: [
    { x: 150, y: 208, r: 44, label: 'the magenta orchid turned white' },
    { x: 648, y: 118, r: 40, label: 'a hanging glass orb vanished' },
    { x: 512, y: 172, r: 40, label: 'an extra butterfly arrived' },
    { x: 206, y: 502, r: 42, label: 'the big pot changed its stripe' },
    { x: 664, y: 500, r: 46, label: 'the watering can is gone' },
    { x: 402, y: 296, r: 42, label: 'one orchid bloom is missing' },
    { x: 92,  y: 372, r: 42, label: 'the monstera leaf lost its variegation' },
    { x: 404, y: 482, r: 44, label: 'the bench cushion changed colour' },
    { x: 296, y: 138, r: 42, label: 'the songbird flew away' },
    { x: 724, y: 272, r: 42, label: 'one pane turned rose-tinted' },
    { x: 404, y: 566, r: 44, label: 'the rug gained a diamond' },
    { x: 556, y: 462, r: 40, label: 'the snail changed its shell' },
  ],
  paint(c, alt, R) {
    const greens = ['#2e6b45', '#3f8a57', '#57a86b', '#25603c'];
    backdrop(c, { sky: ['#f7d9c4', '#f9e8cf', '#dcecc9'], far: 'rgba(94,140,102,.55)',
      floor: ['#d9c49a', '#b99c6e'], iron: 'rgba(74,84,66,.85)', seed: 2 }, R,
      { sun: [664, 96, 34], clouds: true, shafts: true });
    if (alt(9)) { rr(c, 676, 206, 96, 132, 6); c.fillStyle = 'rgba(232,120,150,.42)'; c.fill(); }
    /* back shelf of orchids */
    shelf(c, 150, 330, 236, greens, ['#e58bb1', '#c94f6d', '#f2d7e0'], R);
    shelf(c, 656, 330, 220, greens, ['#c94f6d', '#e58bb1', '#b565a7'], R);
    /* central orchid arch */
    curve(c, 268, 452, 300, 210, 402, 168, '#5a4632', 9);
    curve(c, 540, 452, 508, 210, 402, 168, '#5a4632', 9);
    spray(c, 272, 452, 74, -1.9, 1.7, 8, greens, R);
    spray(c, 536, 452, 74, -1.25, 1.7, 8, greens, R);
    for (let i = 0; i < 7; i++) {
      const t = i / 6, x = lerp(300, 508, t), y = 196 - Math.sin(t * Math.PI) * 34;
      orchid(c, x, y, 21, i % 2 ? '#e58bb1' : '#f2d7e0', '#a83a5c');
    }
    /* hanging orbs + planters */
    orb(c, 120, 108, 17, 'rgba(255,214,140,.9)', true);
    if (!alt(1)) orb(c, 648, 118, 19, 'rgba(255,214,140,.9)', true);
    orb(c, 402, 74, 14, 'rgba(255,226,170,.9)', true);
    hanging(c, 238, 128, .95, greens, R);
    hanging(c, 566, 140, .85, greens, R);
    /* hero orchid stems, left and centre */
    curve(c, 150, 300, 138, 248, 150, 208, '#3f7a4d', 5);
    spray(c, 150, 306, 56, -Math.PI / 2, 2.0, 7, greens, R);
    orchid(c, 150, 208, 34, alt(0) ? '#ffffff' : '#c22e7d', alt(0) ? '#e58bb1' : '#7d1450');
    orchid(c, 118, 240, 24, '#e58bb1', '#a83a5c');
    orchid(c, 184, 242, 24, '#e58bb1', '#a83a5c');
    curve(c, 402, 420, 396, 356, 402, 296, '#3f7a4d', 5);
    spray(c, 402, 424, 60, -Math.PI / 2, 2.0, 7, greens, R);
    orchid(c, 402, 262, 26, '#b565a7', '#6d2a63');
    if (!alt(5)) orchid(c, 402, 296, 30, '#d97bb5', '#8a2a63');
    orchid(c, 368, 330, 22, '#e58bb1', '#a83a5c');
    orchid(c, 438, 332, 22, '#e58bb1', '#a83a5c');
    /* bird on the arch, butterfly visitor */
    if (!alt(8)) bird(c, 296, 138, 1.05, '#4a90c2', '#eaf4fb', '#2f6690');
    butterfly(c, 300, 300, .8, '#f2a541', '#e2703a', .6);
    if (alt(2)) butterfly(c, 512, 172, 1.0, '#7a5fd0', '#4a90c2', .62);
    /* monstera, left */
    for (let i = 0; i < 5; i++) {
      const a = -2.4 + i * .55;
      leaf(c, 92, 452, 108, a, greens[i % 4]);
    }
    leaf(c, 92, 400, 86, -1.65, alt(6) ? '#2e6b45' : '#8fce7a', 'rgba(255,255,255,.6)');
    pot(c, 92, 452, 76, 62, '#9a5a40');
    /* bench + rug */
    ell(c, 404, 566, 150, 30, '#a34a5e');
    ell(c, 404, 566, 128, 23, '#c96a7d');
    if (alt(10)) poly(c, [[404, 544], [442, 566], [404, 588], [366, 566]], '#f6efdc');
    bench(c, 404, 492, .92, '#7a5636', alt(7) ? '#3f7a8a' : '#c94f6d');
    /* big striped pot, snail, watering can */
    spray(c, 206, 452, 66, -Math.PI / 2, 1.9, 8, greens, R);
    flower(c, 178, 408, 13, '#e58bb1', '#f2c94c', 6, R);
    flower(c, 234, 404, 13, '#c94f6d', '#f2c94c', 6, R);
    pot(c, 206, 466, 88, 72, '#b56545', alt(3) ? '#2e7a8a' : '#f2c94c');
    pottedPlant(c, 556, 486, 1.0, greens, '#e58bb1', R);
    snail(c, 556, 462, 1.0, alt(11) ? '#3f7a8a' : '#d98a4a');
    if (!alt(4)) wateringCan(c, 664, 500, 1.05, '#3f7a8a');
    pottedPlant(c, 716, 500, 1.05, greens, '#c94f6d', R);
    bed(c, 120, 556, 190, greens, ['#e58bb1', '#f2d7e0'], R);
    bed(c, 688, 556, 190, greens, ['#c94f6d', '#e58bb1'], R);
    foliageFrame(c, greens, R, 1);
    motes(c, R, 42, 'rgba(255,240,200,.65)');
  },
},

/* ---------- 2 · Fern Grotto ---------- */
{
  id: 'fern', name: 'Fern Grotto', seed: 2202,
  sub: 'A waterfall, a frog with opinions, mushrooms in the damp.',
  blurb: 'Cool green shade and falling water. Mind the frog — he notices everything.',
  diffs: [
    { x: 400, y: 250, r: 46, label: 'the waterfall narrowed' },
    { x: 238, y: 478, r: 42, label: 'the frog turned teal' },
    { x: 618, y: 492, r: 44, label: 'a third mushroom sprouted' },
    { x: 128, y: 250, r: 44, label: 'a fern frond is missing' },
    { x: 150, y: 170, r: 44, label: 'extra fireflies gathered' },
    { x: 400, y: 508, r: 44, label: 'the lotus bloom vanished' },
    { x: 664, y: 330, r: 42, label: 'the bridge plank changed colour' },
    { x: 150, y: 512, r: 40, label: 'the snail went home' },
    { x: 286, y: 128, r: 42, label: 'the hanging moss grew longer' },
    { x: 706, y: 452, r: 42, label: 'the crystal changed colour' },
    { x: 96,  y: 392, r: 42, label: 'the sign arrow flipped' },
    { x: 516, y: 402, r: 42, label: 'a dragonfly landed' },
  ],
  paint(c, alt, R) {
    const greens = ['#1f5c40', '#2e7a52', '#46a06b', '#17452f'];
    backdrop(c, { sky: ['#9fd8c9', '#c4ecd9', '#e2f2d8'], far: 'rgba(46,110,80,.6)',
      floor: ['#8fae8a', '#5f8264'], iron: 'rgba(40,70,58,.9)', seed: 5 }, R, { shafts: true });
    /* rock face + waterfall */
    poly(c, [[300, 428], [322, 150], [380, 96], [430, 96], [486, 150], [502, 428]], '#6d7d74');
    poly(c, [[322, 428], [340, 180], [384, 120], [420, 120], [462, 180], [478, 428]], '#7f9184');
    for (let i = 0; i < 16; i++) {
      const x = 322 + R() * 160, y = 130 + R() * 280;
      ell(c, x, y, 16 + R() * 22, 10 + R() * 12, R() > .5 ? 'rgba(0,0,0,.14)' : 'rgba(255,255,255,.13)');
    }
    spray(c, 352, 128, 62, -2.2, 1.6, 7, greens, R);
    spray(c, 456, 128, 62, -0.9, 1.6, 7, greens, R);
    const wfW = alt(0) ? 34 : 64;
    const wg = grad(c, 400 - wfW / 2, 0, 400 + wfW / 2, 0,
      [[0, 'rgba(140,210,235,.25)'], [.5, 'rgba(225,248,255,.95)'], [1, 'rgba(140,210,235,.25)']]);
    c.fillStyle = wg;
    c.beginPath(); c.moveTo(400 - wfW / 2, 118);
    c.quadraticCurveTo(400 - wfW / 2 - 6, 280, 400 - wfW / 2 - 14, 452);
    c.lineTo(400 + wfW / 2 + 14, 452);
    c.quadraticCurveTo(400 + wfW / 2 + 6, 280, 400 + wfW / 2, 118);
    c.closePath(); c.fill();
    for (let i = 0; i < 9; i++) {
      const x = 400 + (R() - .5) * wfW * .8;
      curve(c, x, 130 + R() * 60, x + (R() - .5) * 10, 300, x + (R() - .5) * 16, 448, 'rgba(255,255,255,.75)', 3);
    }
    for (let i = 0; i < 22; i++)
      circ(c, 400 + (R() - .5) * 130, 448 + R() * 26, 2 + R() * 4, 'rgba(240,252,255,.85)');
    /* pool */
    ell(c, 400, 508, 238, 62, '#3d8aa8');
    ell(c, 400, 500, 222, 54, '#55a8c4');
    for (let i = 0; i < 7; i++) {
      c.beginPath(); c.ellipse(400 + (R() - .5) * 330, 486 + R() * 44, 22 + R() * 30, 6 + R() * 5, 0, 0, 7);
      c.strokeStyle = 'rgba(255,255,255,.4)'; c.lineWidth = 2; c.stroke();
    }
    lily(c, 300, 516, 34, '#2e7a52', null);
    lily(c, 492, 524, 30, '#35915f', null);
    lily(c, 400, 508, 38, '#2e7a52', alt(5) ? null : '#f2a7c3');
    frog(c, 238, 478, 1.0, alt(1) ? '#1f9aa8' : '#57b04a');
    ell(c, 238, 502, 52, 14, '#7f9184');
    /* ferns everywhere */
    for (const [x, y, s] of [[120, 452, 1.15], [196, 470, .9], [604, 462, 1.05], [688, 446, .9], [96, 330, .8], [712, 320, .8]])
      for (let i = 0; i < 7; i++)
        frond(c, x, y, 96 * s, -Math.PI / 2 + (i - 3) * .42, greens[i % 4], R);
    if (!alt(3)) frond(c, 128, 300, 128, -1.15, '#46a06b', R);
    frond(c, 128, 300, 118, -1.95, '#2e7a52', R);
    frond(c, 128, 300, 104, -0.45, '#1f5c40', R);
    /* hanging moss */
    const mossLen = alt(8) ? 196 : 118;
    for (let i = 0; i < 7; i++) {
      const x = 252 + i * 12;
      curve(c, x, 0, x + (R() - .5) * 18, mossLen * .55, x + (R() - .5) * 24, mossLen * (0.8 + R() * .35), greens[i % 4], 4);
      for (let j = 1; j <= 5; j++)
        leaf(c, x + (R() - .5) * 14, mossLen * j / 5.6, 17, R() * 6.28, greens[j % 4]);
    }
    hanging(c, 660, 120, .9, greens, R);
    hanging(c, 120, 104, .8, greens, R);
    /* fireflies: two clusters, one is the difference */
    for (let i = 0; i < 12; i++) {
      const x = 540 + (R() - .5) * 110, y = 150 + (R() - .5) * 80;
      circ(c, x, y, 7, 'rgba(255,240,160,.35)'); circ(c, x, y, 3, '#fff3a0');
    }
    if (alt(4)) { const R2 = mulberry32(4242);
      for (let i = 0; i < 12; i++) {
        const x = 150 + (R2() - .5) * 110, y = 170 + (R2() - .5) * 80;
        circ(c, x, y, 7, 'rgba(255,240,160,.35)'); circ(c, x, y, 3, '#fff3a0');
      } }
    for (let i = 0; i < 8; i++) circ(c, 120 + R() * 560, 120 + R() * 300, 2.4, 'rgba(255,243,160,.8)');
    /* bridge over the pool's right arm */
    for (let i = 0; i < 5; i++) {
      const x = 584 + i * 40, y = 352 - Math.sin(i / 4 * Math.PI) * 26;
      rr(c, x, y, 36, 13, 4);
      c.fillStyle = (i === 2 && alt(6)) ? '#c94f6d' : '#8a6a42'; c.fill();
    }
    curve(c, 580, 330, 664, 296, 756, 330, '#6b4a2a', 6);
    for (let i = 0; i < 5; i++) line(c, 596 + i * 40, 344 - Math.sin(i / 4 * Math.PI) * 24, 596 + i * 40, 318 - Math.sin(i / 4 * Math.PI) * 22, '#6b4a2a', 5);
    /* mushrooms, crystal, sign, snail, dragonfly */
    mushroom(c, 592, 508, 1.15, '#c94f4f');
    mushroom(c, 644, 516, .85, '#e2703a');
    if (alt(2)) mushroom(c, 618, 492, .95, '#7a5fd0');
    poly(c, [[690, 492], [706, 420], [724, 492]], alt(9) ? '#e58bb1' : '#7ad0e8');
    poly(c, [[706, 492], [722, 446], [738, 492]], alt(9) ? '#c94f8a' : '#4aa8c4');
    circ(c, 706, 448, 5, 'rgba(255,255,255,.85)');
    if (!alt(7)) snail(c, 150, 512, 1.0, '#7a5fd0');
    if (alt(11)) {
      ell(c, 502, 392, 26, 7, 'rgba(190,235,255,.8)', -.5);
      ell(c, 530, 392, 26, 7, 'rgba(190,235,255,.8)', .5);
      ell(c, 516, 406, 5, 24, '#1f9aa8');
      circ(c, 516, 380, 7, '#1f9aa8');
    }
    bed(c, 150, 566, 220, greens, null, R);
    bed(c, 660, 566, 220, greens, null, R);
    foliageFrame(c, greens, R, 1.15);
    sign(c, 96, 392, 1.0, '#5a7a52', alt(10) ? '◀' : '▶');
    motes(c, R, 30, 'rgba(220,255,230,.55)');
  },
},

/* ---------- 3 · Cactus Dome ---------- */
{
  id: 'cactus', name: 'Cactus Dome', seed: 3303,
  sub: 'Desert noon under glass. Everything here has opinions and spines.',
  blurb: 'Sun-baked sand, barrel cacti in bloom, and a lizard sunbathing on the good rock.',
  diffs: [
    { x: 224, y: 320, r: 46, label: 'the tall cactus grew an arm' },
    { x: 330, y: 452, r: 42, label: 'the barrel cactus bloomed' },
    { x: 556, y: 500, r: 44, label: 'the pot pattern changed' },
    { x: 664, y: 452, r: 42, label: 'the lizard slipped away' },
    { x: 452, y: 470, r: 42, label: 'the agave turned blue' },
    { x: 640, y: 140, r: 44, label: 'the hanging planter vanished' },
    { x: 120, y: 140, r: 44, label: 'the shade sail changed colour' },
    { x: 262, y: 548, r: 44, label: 'the sand ripples rearranged' },
    { x: 724, y: 300, r: 42, label: 'an egg appeared in the nest' },
    { x: 96,  y: 478, r: 42, label: 'the little skull is gone' },
    { x: 478, y: 300, r: 44, label: 'the sign glyph changed' },
    { x: 380, y: 160, r: 42, label: 'a bird crossed the sun' },
  ],
  paint(c, alt, R) {
    const greens = ['#3a7a4a', '#4c9455', '#6aab6e', '#2e633c'];
    backdrop(c, { sky: ['#ffd9a0', '#ffecc4', '#fdf3d8'], far: 'rgba(196,130,80,.5)',
      floor: ['#e8c98f', '#cfa968'], iron: 'rgba(110,80,50,.85)', seed: 8 }, R,
      { sun: [380, 130, 42], clouds: true });
    /* dunes through the glass */
    c.fillStyle = 'rgba(222,170,105,.65)';
    c.beginPath(); c.moveTo(0, 428);
    c.quadraticCurveTo(200, 340, 420, 408); c.quadraticCurveTo(620, 462, 800, 392);
    c.lineTo(800, 428); c.closePath(); c.fill();
    /* shade sail */
    poly(c, [[26, 84], [216, 84], [196, 196], [46, 196]], alt(6) ? 'rgba(63,122,138,.75)' : 'rgba(240,220,180,.8)');
    c.strokeStyle = 'rgba(110,80,50,.6)'; c.lineWidth = 2;
    for (let i = 1; i < 5; i++) line(c, 26 + i * 38, 84, 46 + i * 30, 196, 'rgba(110,80,50,.45)', 2);
    if (alt(11)) bird(c, 380, 160, .95, '#5a4632', '#8a6a4a', '#3d2c1e');
    /* hero saguaro + friends */
    saguaro(c, 168, 452, 1.35, '#3a7a4a', alt(0) ? 2 : 1);
    saguaro(c, 716, 452, .95, '#4c9455', 2);
    saguaro(c, 262, 440, .62, '#6aab6e', 1);
    /* nest in the right saguaro */
    ell(c, 724, 306, 30, 13, '#8a6a42');
    ell(c, 724, 300, 26, 10, '#a37f50');
    circ(c, 714, 296, 8, '#bfe3ea'); circ(c, 732, 295, 8, '#bfe3ea');
    if (alt(8)) circ(c, 723, 288, 8, '#f2d7e0');
    /* barrels and agave */
    barrel(c, 330, 452, 1.1, '#3f8a52', alt(1) ? '#e2703a' : null);
    barrel(c, 600, 470, .8, '#4c9455', '#f2c94c');
    barrel(c, 120, 500, .66, '#3a7a4a', null);
    for (let i = 0; i < 11; i++) {
      const a = -Math.PI / 2 + (i - 5) * .3;
      leaf(c, 452, 492, 74, a, alt(4) ? '#5a9ab8' : '#6aab8e');
    }
    /* patterned pot with a prickly pear */
    for (const [x, y, r] of [[556, 430, 30], [528, 402, 24], [584, 400, 24], [556, 372, 22]]) {
      ell(c, x, y, r * .8, r, '#4c9455');
      for (let i = 0; i < 7; i++) circ(c, x + (R() - .5) * r, y + (R() - .5) * r * 1.3, 2.2, '#f3e6cf');
    }
    flower(c, 556, 346, 12, '#e2703a', '#f2c94c', 7, R);
    pot(c, 556, 462, 92, 76, '#c46a42', alt(2) ? '#2e7a8a' : '#f6efdc');
    c.fillStyle = alt(2) ? '#f6efdc' : '#2e7a8a';
    for (let i = 0; i < 5; i++) poly(c, [[516 + i * 20, 486], [526 + i * 20, 498], [516 + i * 20, 510], [506 + i * 20, 498]], c.fillStyle);
    if (!alt(5)) hanging(c, 640, 140, .9, greens, R);
    hanging(c, 120, 300, .7, greens, R);
    /* sign, skull, lizard rock */
    sign(c, 478, 300, 1.05, '#a37f50', alt(10) ? '☀' : '✿');
    if (!alt(9)) {
      ell(c, 96, 478, 30, 26, '#f3ead2');
      rr(c, 80, 496, 32, 16, 5); c.fillStyle = '#f3ead2'; c.fill();
      circ(c, 84, 476, 8, '#4a3a28'); circ(c, 110, 476, 8, '#4a3a28');
      poly(c, [[97, 484], [103, 496], [91, 496]], '#4a3a28');
      for (let i = 0; i < 4; i++) line(c, 84 + i * 8, 500, 84 + i * 8, 510, 'rgba(74,58,40,.6)', 2);
    }
    ell(c, 664, 486, 72, 30, '#b08a5e');
    ell(c, 664, 474, 58, 24, '#c49a6b');
    if (!alt(3)) {
      ell(c, 664, 452, 34, 11, '#c98a3a', -.12);
      poly(c, [[634, 456], [596, 472], [634, 464]], '#c98a3a');
      circ(c, 696, 444, 10, '#d99a45');
      circ(c, 699, 441, 2.6, '#2c1e10');
      for (const dx of [-18, 16]) { line(c, 664 + dx, 460, 664 + dx - 8, 474, '#c98a3a', 6); line(c, 664 + dx, 460, 664 + dx + 10, 474, '#c98a3a', 6); }
      for (let i = 0; i < 6; i++) circ(c, 646 + i * 9, 447, 3, '#8a5a20');
    }
    /* pebbles + dry tufts (ripples are drawn last, below) */
    for (let i = 0; i < 26; i++)
      ell(c, R() * W, 470 + R() * 118, 4 + R() * 9, 3 + R() * 5, R() > .5 ? '#c49a6b' : '#a37f50');
    for (let i = 0; i < 9; i++)
      spray(c, 40 + R() * 720, 520 + R() * 60, 30, -Math.PI / 2, 1.6, 5, ['#c9a85e', '#b8944a', '#d9bc7a'], R);
    pottedPlant(c, 380, 512, .95, greens, '#e2703a', R);
    bed(c, 150, 572, 200, ['#6aab6e', '#4c9455', '#8fce7a'], ['#e2703a'], R);
    bed(c, 668, 572, 200, ['#6aab6e', '#4c9455', '#8fce7a'], ['#f2c94c'], R);
    /* sand ripples, raked one way or the other */
    c.strokeStyle = 'rgba(146,96,48,.9)'; c.lineWidth = 7;
    const rippleY = alt(7) ? 514 : 550;
    for (let i = 0; i < 4; i++) {
      c.beginPath(); c.arc(262, rippleY + i * 12, 72 - i * 11, .25, Math.PI - .25); c.stroke();
    }
    foliageFrame(c, ['#4c9455', '#6aab6e', '#8fce7a', '#3a7a4a'], R, .8);
    motes(c, R, 26, 'rgba(255,240,200,.7)');
  },
},

/* ---------- 4 · Koi Conservatory ---------- */
{
  id: 'koi', name: 'Koi Conservatory', seed: 4404,
  sub: 'A still pond, an arched bridge, and fish with strong opinions.',
  blurb: 'Mirror water and slow koi. The turtle is judging your technique.',
  diffs: [
    { x: 300, y: 492, r: 48, label: 'the big koi changed colour' },
    { x: 540, y: 520, r: 46, label: 'a fourth koi joined' },
    { x: 168, y: 520, r: 42, label: 'the lily lost its bloom' },
    { x: 660, y: 478, r: 42, label: 'the frog hopped off' },
    { x: 400, y: 330, r: 44, label: 'the bridge orb changed colour' },
    { x: 120, y: 300, r: 44, label: 'the bamboo grew a shoot' },
    { x: 596, y: 300, r: 42, label: 'the dragonfly vanished' },
    { x: 452, y: 452, r: 44, label: 'the ripples spread wider' },
    { x: 724, y: 520, r: 42, label: 'the bucket tipped over' },
    { x: 238, y: 420, r: 42, label: 'the turtle surfaced' },
    { x: 680, y: 150, r: 42, label: 'a paper crane appeared' },
    { x: 96,  y: 150, r: 42, label: 'the hanging fern thinned' },
  ],
  paint(c, alt, R) {
    const greens = ['#2e6b45', '#3f8a57', '#57a86b', '#25603c'];
    backdrop(c, { sky: ['#bfe0ea', '#dff2ec', '#f2f6dc'], far: 'rgba(80,140,110,.55)',
      floor: ['#cbb98f', '#a8905e'], iron: 'rgba(60,80,74,.85)', seed: 11 }, R,
      { sun: [120, 92, 30], clouds: true, shafts: true });
    /* bamboo groves */
    for (const bx of [84, 116, 148, 668, 700, 732]) {
      const top = 120 + R() * 60;
      rr(c, bx - 7, top, 14, 440 - top, 6); c.fillStyle = '#5a9a5e'; c.fill();
      c.fillStyle = 'rgba(0,0,0,.18)';
      for (let y = top + 52; y < 430; y += 56) c.fillRect(bx - 7, y, 14, 5);
      spray(c, bx, top + 26, 58, -2.4, 1.5, 6, greens, R);
      spray(c, bx, top + 90, 48, -0.7, 1.5, 6, greens, R);
    }
    if (alt(5)) {
      rr(c, 113, 252, 11, 188, 5); c.fillStyle = '#7ab87a'; c.fill();
      spray(c, 118, 258, 44, -1.6, 1.6, 6, greens, mulberry32(515));
    }
    /* arched bridge */
    c.beginPath(); c.moveTo(238, 448);
    c.quadraticCurveTo(400, 330, 562, 448);
    c.lineTo(562, 472); c.quadraticCurveTo(400, 362, 238, 472); c.closePath();
    c.fillStyle = '#a84a3a'; c.fill();
    c.strokeStyle = 'rgba(0,0,0,.25)'; c.lineWidth = 2.5;
    for (let i = 0; i <= 8; i++) {
      const t = i / 8, x = lerp(252, 548, t), y = 448 - Math.sin(t * Math.PI) * 62;
      line(c, x, y - 4, x, y + 22, 'rgba(0,0,0,.25)', 2.5);
    }
    curve(c, 238, 410, 400, 292, 562, 410, '#7d3327', 8);
    for (let i = 0; i <= 6; i++) {
      const t = i / 6, x = lerp(248, 552, t), y = 440 - Math.sin(t * Math.PI) * 60;
      line(c, x, y, x, y - 34, '#7d3327', 7);
      circ(c, x, y - 38, 6, '#e8c98f');
    }
    orb(c, 400, 330, 15, alt(4) ? 'rgba(122,95,208,.95)' : 'rgba(255,214,140,.95)', true);
    /* pond */
    ell(c, 400, 516, 330, 76, '#2e7a9a');
    ell(c, 400, 508, 314, 68, '#3d96b8');
    ell(c, 400, 500, 280, 56, '#55b0cc');
    for (let i = 0; i < 12; i++) {
      c.beginPath(); c.ellipse(120 + R() * 560, 472 + R() * 76, 18 + R() * 36, 5 + R() * 5, 0, 0, 7);
      c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 2; c.stroke();
    }
    const rippleR = alt(7) ? 64 : 30;
    for (let i = 1; i <= 3; i++) {
      c.beginPath(); c.ellipse(452, 452, rippleR * i / 2.2, rippleR * i / 6.5, 0, 0, 7);
      c.strokeStyle = 'rgba(255,255,255,.65)'; c.lineWidth = 2.5; c.stroke();
    }
    /* koi */
    koi(c, 300, 492, 1.15, alt(0) ? '#3a6ad0' : '#f2f0e6', alt(0) ? '#bfe0ea' : '#e2543a', .18);
    koi(c, 486, 540, .95, '#e88a3a', '#f6efdc', -.3);
    koi(c, 196, 548, .85, '#f2f0e6', '#33241c', .5);
    if (alt(1)) koi(c, 540, 520, 1.0, '#c94f6d', '#f2f0e6', -.15);
    lily(c, 168, 520, 36, '#2e7a52', alt(2) ? null : '#f2a7c3');
    lily(c, 616, 548, 32, '#35915f', '#f6efdc');
    lily(c, 400, 556, 28, '#2e7a52', null);
    /* turtle, frog, dragonfly, crane */
    if (alt(9)) {
      ell(c, 238, 420, 40, 24, '#5a7a4a');
      ell(c, 238, 416, 30, 17, '#6a8a56');
      for (let i = 0; i < 5; i++) circ(c, 218 + i * 11, 412 + (i % 2) * 9, 6, 'rgba(0,0,0,.22)');
      circ(c, 282, 414, 11, '#7a9a62');
      circ(c, 286, 411, 2.4, '#16211a');
    }
    ell(c, 660, 502, 56, 16, '#8a9a8e');
    if (!alt(3)) frog(c, 660, 478, 1.0, '#57b04a');
    if (!alt(6)) {
      ell(c, 582, 286, 28, 7, 'rgba(190,235,255,.85)', -.5);
      ell(c, 610, 286, 28, 7, 'rgba(190,235,255,.85)', .5);
      ell(c, 596, 300, 5, 26, '#c94f6d');
      circ(c, 596, 272, 7, '#c94f6d');
    }
    if (alt(10)) {
      poly(c, [[680, 150], [716, 122], [700, 152]], '#ffffff');
      poly(c, [[680, 150], [648, 128], [664, 156]], '#f2e8dc');
      poly(c, [[664, 156], [700, 152], [682, 172]], '#ffffff');
      poly(c, [[700, 152], [726, 140], [704, 160]], '#f2e8dc');
      line(c, 680, 150, 680, 196, 'rgba(60,50,30,.5)', 1.6);
    }
    /* bucket, stones, reeds */
    c.save(); c.translate(724, 520); if (alt(8)) c.rotate(1.85);
    poly(c, [[-26, -26], [26, -26], [20, 28], [-20, 28]], '#8a6a42');
    c.fillStyle = 'rgba(0,0,0,.22)'; c.fillRect(-25, -8, 50, 6); c.fillRect(-22, 12, 44, 6);
    ell(c, 0, -26, 26, 7, '#6b4a2a');
    c.restore();
    for (let i = 0; i < 10; i++)
      ell(c, 60 + R() * 680, 448 + R() * 18, 16 + R() * 22, 9 + R() * 8, R() > .5 ? '#8a9a8e' : '#74857a');
    for (const rx of [96, 128, 672, 704])
      for (let i = 0; i < 6; i++)
        curve(c, rx, 500, rx + (i - 2.5) * 12, 440, rx + (i - 2.5) * 22, 398 + R() * 26, greens[i % 4], 4);
    hanging(c, 96, 150, alt(11) ? .55 : .95, greens, R);
    hanging(c, 560, 118, .8, greens, R);
    orb(c, 250, 104, 14, 'rgba(255,214,140,.9)', true);
    bed(c, 140, 574, 210, greens, ['#f2a7c3'], R);
    bed(c, 664, 574, 210, greens, ['#f2a7c3'], R);
    foliageFrame(c, greens, R, 1);
    motes(c, R, 34, 'rgba(255,255,240,.6)');
  },
},

/* ---------- 5 · Butterfly Wing ---------- */
{
  id: 'butterfly', name: 'Butterfly Wing', seed: 5505,
  sub: 'Warm air, nectar flowers, and wings everywhere you look.',
  blurb: 'A tropical wing full of wings. One of them is not like the others — several, actually.',
  diffs: [
    { x: 250, y: 210, r: 46, label: 'the monarch turned blue' },
    { x: 520, y: 160, r: 44, label: 'a butterfly left the branch' },
    { x: 140, y: 430, r: 42, label: 'the big flower changed colour' },
    { x: 660, y: 470, r: 44, label: 'the net is missing' },
    { x: 400, y: 300, r: 44, label: 'a chrysalis hatched' },
    { x: 96,  y: 200, r: 42, label: 'the jar gained a butterfly' },
    { x: 700, y: 260, r: 42, label: 'the leaf holes multiplied' },
    { x: 330, y: 500, r: 42, label: 'the bee flew off' },
    { x: 580, y: 360, r: 44, label: 'the sign glyph changed' },
    { x: 180, y: 120, r: 42, label: 'a cocoon appeared' },
    { x: 480, y: 520, r: 44, label: 'the puddle reflection changed' },
    { x: 716, y: 120, r: 42, label: 'the hummingbird arrived' },
  ],
  paint(c, alt, R) {
    const greens = ['#2e7a45', '#43a05c', '#63bc74', '#22603a'];
    backdrop(c, { sky: ['#cdeecb', '#eef7d2', '#fdf3d8'], far: 'rgba(70,150,90,.55)',
      floor: ['#d9c49a', '#b99c6e'], iron: 'rgba(60,90,64,.85)', seed: 14 }, R,
      { sun: [700, 84, 32], clouds: true, shafts: true });
    shelf(c, 150, 360, 230, greens, ['#e2703a', '#c94f6d', '#f2c94c'], R);
    shelf(c, 660, 360, 210, greens, ['#f2c94c', '#e58bb1', '#e2703a'], R);
    /* flowering shrubs */
    bed(c, 200, 512, 330, greens, ['#e2703a', '#c94f6d', '#f2c94c', '#e58bb1'], R);
    bed(c, 610, 512, 320, greens, ['#c94f6d', '#f2c94c', '#e2703a'], R);
    /* nectar tree centre */
    curve(c, 400, 512, 392, 400, 400, 300, '#6b4a2a', 15);
    curve(c, 400, 380, 330, 320, 268, 268, '#6b4a2a', 9);
    curve(c, 400, 360, 480, 300, 548, 252, '#6b4a2a', 9);
    for (const [x, y, r] of [[400, 238, 86], [318, 272, 62], [486, 266, 66], [400, 300, 70]]) {
      circ(c, x, y, r, 'rgba(67,160,92,.88)');
      circ(c, x - r * .3, y - r * .3, r * .62, 'rgba(99,188,116,.85)');
    }
    for (let i = 0; i < 26; i++) {
      const a = R() * 6.28, d = R() * 96;
      flower(c, 400 + Math.cos(a) * d, 262 + Math.sin(a) * d * .72, 9 + R() * 6,
        ['#e2703a', '#c94f6d', '#f2c94c', '#e58bb1'][i % 4], '#fff3d6', 6, R);
    }
    /* chrysalises under a branch */
    for (const dx of [-46, 0, 46]) {
      line(c, 400 + dx, 330, 400 + dx, 348, 'rgba(60,50,30,.6)', 2);
      ell(c, 400 + dx, 366, 13, 21, '#8fce7a');
      ell(c, 400 + dx - 4, 358, 5, 10, 'rgba(255,255,255,.5)');
    }
    if (alt(4)) {
      ell(c, 400, 366, 13, 21, '#c9b18c');
      poly(c, [[400, 348], [386, 388], [400, 382]], '#a8905e');
      poly(c, [[400, 348], [414, 388], [400, 382]], '#b89c6e');
      butterfly(c, 400, 300, .85, '#f2c94c', '#e2703a', .5);
    }
    /* the flock */
    butterfly(c, 250, 210, 1.5, alt(0) ? '#3a6ad0' : '#e2703a', alt(0) ? '#7ad0e8' : '#33241c', .58);
    if (!alt(1)) butterfly(c, 520, 160, 1.15, '#c94f6d', '#7a2a4a', .6);
    butterfly(c, 620, 220, .9, '#f2c94c', '#e8a13a', .55);
    butterfly(c, 330, 120, .85, '#7a5fd0', '#4a2a8a', .62);
    butterfly(c, 150, 300, .8, '#e58bb1', '#c94f8a', .5);
    butterfly(c, 560, 440, .95, '#43a05c', '#22603a', .58);
    butterfly(c, 250, 400, .75, '#f2a541', '#c96a2a', .52);
    /* giant flower, left */
    curve(c, 140, 512, 134, 472, 140, 430, '#2e7a45', 7);
    spray(c, 140, 512, 58, -Math.PI / 2, 2.0, 7, greens, R);
    flower(c, 140, 430, 40, alt(2) ? '#7a5fd0' : '#e2703a', '#7d3a14', 9, R);
    flower(c, 470, 452, 26, '#c94f6d', '#f2c94c', 8, R);
    /* specimen jar on a stand */
    line(c, 96, 262, 96, 330, '#6b4a2a', 8);
    rr(c, 62, 150, 68, 112, 16); c.fillStyle = 'rgba(210,240,245,.55)'; c.fill();
    c.strokeStyle = 'rgba(90,130,140,.8)'; c.lineWidth = 3; c.stroke();
    rr(c, 58, 138, 76, 16, 6); c.fillStyle = '#8a6a3b'; c.fill();
    spray(c, 96, 258, 34, -Math.PI / 2, 1.8, 5, greens, R);
    if (alt(5)) butterfly(c, 96, 200, .8, '#e2703a', '#33241c', .45);
    /* holed leaf, right */
    leaf(c, 648, 300, 118, -0.55, '#43a05c');
    circ(c, 706, 262, 11, '#eef7d2');
    circ(c, 684, 278, 8, '#eef7d2');
    if (alt(6)) { circ(c, 728, 246, 9, '#eef7d2'); circ(c, 716, 284, 7, '#eef7d2'); circ(c, 694, 252, 6, '#eef7d2'); }
    /* net, bee, sign, cocoon, puddle, hummingbird */
    if (!alt(3)) {
      line(c, 628, 540, 676, 448, '#8a6a42', 7);
      c.beginPath(); c.ellipse(660, 470, 40, 52, .5, 0, 7);
      c.fillStyle = 'rgba(240,248,255,.4)'; c.fill();
      c.strokeStyle = '#8a6a42'; c.lineWidth = 5; c.stroke();
      c.strokeStyle = 'rgba(140,160,170,.55)'; c.lineWidth = 1.6;
      for (let i = -2; i <= 2; i++) line(c, 660 + i * 16 - 14, 428, 660 + i * 16 + 14, 512, 'rgba(140,160,170,.5)', 1.6);
    }
    if (!alt(7)) bee(c, 330, 500, 1.05);
    sign(c, 580, 360, 1.0, '#7a4a63', alt(8) ? '✿' : '❀');
    if (alt(9)) {
      line(c, 180, 60, 180, 96, 'rgba(60,50,30,.6)', 2);
      ell(c, 180, 120, 17, 27, '#e8dcc0');
      c.strokeStyle = 'rgba(140,110,70,.6)'; c.lineWidth = 2.5;
      for (let i = -2; i <= 2; i++) { c.beginPath(); c.ellipse(180, 120 + i * 10, 16, 6, 0, 0, Math.PI); c.stroke(); }
    }
    ell(c, 480, 528, 86, 20, '#9fd0e0');
    ell(c, 480, 524, 74, 16, '#bfe3ea');
    butterfly(c, 480, 520, .8, alt(10) ? '#3a6ad0' : '#e2703a', alt(10) ? '#7ad0e8' : '#33241c', .9);
    if (alt(11)) {
      ell(c, 716, 120, 20, 11, '#1f9a7a', -.4);
      circ(c, 734, 110, 9, '#27b88f');
      poly(c, [[742, 108], [766, 102], [743, 114]], '#33241c');
      ell(c, 706, 100, 22, 7, 'rgba(120,200,180,.75)', -.9);
      poly(c, [[698, 128], [676, 146], [692, 118]], '#177a5e');
      circ(c, 736, 108, 2.2, '#16211a');
    }
    hanging(c, 300, 110, .8, greens, R);
    hanging(c, 640, 330, .7, greens, R);
    foliageFrame(c, greens, R, 1);
    motes(c, R, 36, 'rgba(255,244,200,.65)');
  },
},

/* ---------- 6 · Herb Spiral ---------- */
{
  id: 'herb', name: 'Herb Spiral', seed: 6606,
  sub: 'Basil, lavender, a sundial, and a cat who owns the warm stones.',
  blurb: 'A spiral of herbs around a sundial. The cat has claimed the best seat, as is law.',
  diffs: [
    { x: 400, y: 330, r: 46, label: 'the sundial shadow moved' },
    { x: 241, y: 420, r: 40, label: 'the herb label changed colour' },
    { x: 590, y: 470, r: 42, label: 'the lavender lost its spikes' },
    { x: 120, y: 300, r: 44, label: 'the beehive vanished' },
    { x: 688, y: 320, r: 42, label: 'a fence picket is missing' },
    { x: 300, y: 540, r: 44, label: 'the basket filled with herbs' },
    { x: 520, y: 540, r: 42, label: 'the cat changed colour' },
    { x: 150, y: 150, r: 42, label: 'the bunting gained a flag' },
    { x: 640, y: 150, r: 42, label: 'the watering can moved in' },
    { x: 400, y: 150, r: 44, label: 'the spiral stone turned mossy' },
    { x: 96,  y: 500, r: 42, label: 'the snail shell changed' },
    { x: 716, y: 500, r: 42, label: 'a sunflower opened' },
  ],
  paint(c, alt, R) {
    const greens = ['#3a7a45', '#4f9a58', '#6ab86e', '#2e6338'];
    backdrop(c, { sky: ['#a8dcf0', '#d8f0e2', '#fdf3d8'], far: 'rgba(90,150,100,.55)',
      floor: ['#d9c49a', '#b99c6e'], iron: 'rgba(70,90,70,.85)', seed: 17 }, R,
      { sun: [400, 80, 34], clouds: true, shafts: true });
    /* bunting across the roof */
    curve(c, 20, 96, 400, 176, 780, 96, 'rgba(90,70,40,.7)', 3);
    const flagCols = ['#e2703a', '#f2c94c', '#43a05c', '#c94f6d', '#3a8ab8'];
    for (let i = 0; i < 10; i++) {
      const t = (i + .5) / 10, x = lerp(36, 764, t);
      const y = 96 + Math.sin(t * Math.PI) * 62;
      poly(c, [[x - 15, y], [x + 15, y], [x, y + 34]], flagCols[i % 5]);
    }
    if (alt(7)) poly(c, [[135, 126], [165, 126], [150, 162]], '#7a5fd0');
    /* picket fence */
    for (let i = 0; i < 15; i++) {
      const x = 40 + i * 52;
      if (alt(4) && i === 12) continue;
      poly(c, [[x, 300], [x + 13, 282], [x + 26, 300], [x + 26, 392], [x, 392]], '#e8dcc0');
      c.strokeStyle = 'rgba(120,95,60,.5)'; c.lineWidth = 2; c.stroke();
    }
    rr(c, 24, 322, 752, 10, 4); c.fillStyle = '#d9c9a4'; c.fill();
    rr(c, 24, 362, 752, 10, 4); c.fillStyle = '#d9c9a4'; c.fill();
    /* the spiral: stone rings with herb clumps */
    for (let ring = 3; ring >= 1; ring--) {
      const rx = ring * 118, ry = ring * 40, cy = 452;
      ell(c, 400, cy, rx, ry + 26, '#6b4c36');
      ell(c, 400, cy - 8, rx - 14, ry + 16, '#7d5a40');
      const n = ring * 7;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + ring;
        const x = 400 + Math.cos(a) * (rx - 34), y = cy - 10 + Math.sin(a) * (ry - 2);
        if (y > cy + 16 && Math.abs(x - 400) < 120) continue;
        spray(c, x, y, 38 + R() * 16, -Math.PI / 2, 1.8, 6, greens, R);
        if (R() > .55) flower(c, x + (R() - .5) * 24, y - 30 - R() * 14, 8 + R() * 4,
          ['#b565a7', '#f2c94c', '#e58bb1'][i % 3], '#fff3d6', 6, R);
      }
      c.strokeStyle = '#9a8a74'; c.lineWidth = 13;
      c.beginPath(); c.ellipse(400, cy, rx, ry + 24, 0, .15, Math.PI - .15); c.stroke();
      for (let i = 0; i < ring * 6; i++) {
        const a = .2 + (i / (ring * 6)) * (Math.PI - .4);
        ell(c, 400 + Math.cos(a) * rx, cy + Math.sin(a) * (ry + 24), 15, 10, i % 2 ? '#a89a82' : '#8a7a62');
      }
    }
    /* sundial at the spiral's heart */
    ell(c, 400, 392, 54, 18, '#8a7a62');
    rr(c, 384, 330, 32, 58, 6); c.fillStyle = '#a89a82'; c.fill();
    ell(c, 400, 330, 58, 20, '#c9bda2');
    ell(c, 400, 327, 50, 16, '#e8dcc0');
    for (let i = 0; i < 9; i++) {
      const a = Math.PI + i / 8 * Math.PI;
      line(c, 400 + Math.cos(a) * 40, 327 + Math.sin(a) * 12, 400 + Math.cos(a) * 47, 327 + Math.sin(a) * 15, '#6b5a40', 2.5);
    }
    poly(c, [[400, 327], [400, 292], [416, 327]], '#8a6a3b');
    const shA = alt(0) ? -0.5 : 2.6;
    poly(c, [[400, 327], [400 + Math.cos(shA) * 46, 327 + Math.sin(shA) * 14], [408, 330]], 'rgba(60,50,30,.45)');
    /* labelled herb pots */
    for (const [x, labelCol, bloom] of [[210, alt(1) ? '#c94f6d' : '#3a8ab8', '#f2c94c'], [590, '#43a05c', null]]) {
      spray(c, x, 452, 58, -Math.PI / 2, 1.9, 8, greens, R);
      if (x === 590 && !alt(2)) for (let i = 0; i < 7; i++) {
        const lx = x - 36 + i * 12;
        curve(c, lx, 452, lx + (i - 3) * 4, 420, lx + (i - 3) * 7, 396, '#4f9a58', 3);
        ell(c, lx + (i - 3) * 7, 388, 7, 15, '#8a6ad0');
      }
      if (bloom) flower(c, x, 404, 13, bloom, '#e2703a', 7, R);
      pot(c, x, 466, 84, 70, '#b56545');
      line(c, x + 30, 466, x + 30, 428, '#6b4a2a', 4);
      rr(c, x + 8, 404, 46, 27, 5); c.fillStyle = labelCol; c.fill();
      c.fillStyle = '#fff7e0'; c.font = '700 15px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(x === 210 ? 'BASIL' : 'LAV.', x + 31, 418);
    }
    /* beehive */
    if (!alt(3)) {
      line(c, 120, 368, 120, 396, '#6b4a2a', 8);
      for (let i = 0; i < 4; i++) {
        ell(c, 120, 344 - i * 26, 46 - i * 7, 20, i % 2 ? '#e8b84a' : '#f2c94c');
      }
      ell(c, 120, 340, 12, 9, '#5a4020');
      bee(c, 176, 268, .9); bee(c, 74, 240, .8); bee(c, 150, 212, .75);
    }
    /* mossy stone on the path */
    ell(c, 400, 168, 44, 24, alt(9) ? '#5a8a52' : '#a89a82');
    ell(c, 386, 158, 24, 13, alt(9) ? '#6aa862' : '#bdb09a');
    if (alt(9)) spray(c, 400, 150, 30, -Math.PI / 2, 1.8, 6, greens, mulberry32(616));
    /* basket, cat, snail, sunflower, can */
    poly(c, [[262, 522], [338, 522], [324, 572], [276, 572]], '#b88a52');
    c.strokeStyle = 'rgba(110,78,40,.6)'; c.lineWidth = 3;
    for (let i = 0; i < 3; i++) line(c, 266, 536 + i * 13, 334, 536 + i * 13, 'rgba(110,78,40,.55)', 3);
    c.beginPath(); c.arc(300, 522, 34, Math.PI, 0); c.strokeStyle = '#8a6a3b'; c.lineWidth = 6; c.stroke();
    if (alt(5)) {
      spray(c, 300, 524, 44, -Math.PI / 2, 2.0, 8, greens, mulberry32(717));
      flower(c, 278, 492, 11, '#b565a7', '#f2c94c', 7);
      flower(c, 322, 490, 11, '#e58bb1', '#f2c94c', 7);
    }
    const catCol = alt(6) ? '#8a8f98' : '#e88a3a';
    ell(c, 520, 552, 52, 24, catCol);
    circ(c, 566, 534, 21, catCol);
    poly(c, [[552, 520], [548, 500], [564, 514]], catCol);
    poly(c, [[572, 516], [576, 496], [586, 514]], catCol);
    curve(c, 472, 556, 436, 540, 442, 512, catCol, 11);
    c.beginPath(); c.arc(560, 534, 6, .2, Math.PI - .6); c.strokeStyle = 'rgba(40,30,20,.7)'; c.lineWidth = 2.5; c.stroke();
    c.beginPath(); c.arc(578, 534, 6, .2, Math.PI - .6); c.stroke();
    circ(c, 569, 544, 3, '#c94f6d');
    for (let i = 0; i < 4; i++) line(c, 492 + i * 14, 534, 492 + i * 14, 548, 'rgba(0,0,0,.18)', 5);
    snail(c, 96, 500, 1.05, alt(10) ? '#3a8ab8' : '#e2703a');
    if (alt(11)) {
      curve(c, 716, 560, 710, 530, 716, 500, '#3a7a45', 7);
      spray(c, 716, 540, 40, -2.2, 1.4, 5, greens, mulberry32(818));
      flower(c, 716, 492, 34, '#f2c94c', '#6b4a2a', 12);
    } else {
      curve(c, 716, 560, 712, 536, 716, 516, '#3a7a45', 6);
      ell(c, 716, 504, 15, 21, '#6ab86e');
    }
    if (alt(8)) wateringCan(c, 640, 150, 1.0, '#c94f6d');
    else pottedPlant(c, 640, 168, .9, greens, '#b565a7', R);
    hanging(c, 250, 118, .75, greens, R);
    hanging(c, 548, 118, .75, greens, R);
    bed(c, 130, 574, 200, greens, ['#f2c94c', '#e58bb1'], R);
    bed(c, 676, 574, 200, greens, ['#b565a7', '#f2c94c'], R);
    foliageFrame(c, greens, R, .9);
    motes(c, R, 30, 'rgba(255,248,210,.65)');
  },
},

/* ---------- 7 · Palm Court ---------- */
{
  id: 'palm', name: 'Palm Court', seed: 7707,
  sub: 'Tall palms, a fountain, and a parrot who repeats everything.',
  blurb: 'A courtyard of palms and splashing water. The parrot saw who moved things. He is not telling.',
  diffs: [
    { x: 200, y: 170, r: 48, label: 'the palm lost a frond' },
    { x: 612, y: 190, r: 44, label: 'a coconut dropped' },
    { x: 400, y: 250, r: 44, label: 'the parrot changed colour' },
    { x: 400, y: 412, r: 46, label: 'the fountain jet doubled' },
    { x: 150, y: 470, r: 44, label: 'the hammock stripes changed' },
    { x: 660, y: 480, r: 42, label: 'the pineapple vanished' },
    { x: 96,  y: 330, r: 42, label: 'the bench cushion changed' },
    { x: 716, y: 340, r: 42, label: 'a monkey appeared' },
    { x: 300, y: 556, r: 44, label: 'the tile diamond flipped colour' },
    { x: 540, y: 120, r: 42, label: 'the hanging fern vanished' },
    { x: 260, y: 330, r: 42, label: 'the orchid lei changed colour' },
    { x: 500, y: 340, r: 42, label: 'a butterfly landed' },
  ],
  paint(c, alt, R) {
    const greens = ['#2e7a45', '#43a05c', '#63bc74', '#22603a'];
    backdrop(c, { sky: ['#ffe3b8', '#fdf0d0', '#e8f4d2'], far: 'rgba(90,150,100,.5)',
      floor: ['#e6d3a8', '#c4a878'], iron: 'rgba(90,80,56,.85)', seed: 21 }, R,
      { sun: [96, 80, 34], clouds: true, shafts: true });
    /* courtyard tiles */
    for (let i = 0; i < 8; i++) for (let j = 0; j < 3; j++) {
      const x = 50 + i * 100, y = 470 + j * 44;
      poly(c, [[x, y], [x + 46, y + 20], [x, y + 40], [x - 46, y + 20]],
        (i + j) % 2 ? 'rgba(180,140,90,.35)' : 'rgba(255,248,225,.4)');
    }
    poly(c, [[300, 526], [336, 556], [300, 586], [264, 556]], alt(8) ? '#3a8ab8' : '#c94f6d');
    /* palms */
    const [lx, ly] = palm(c, 150, 500, 320, 52, greens, R, alt(0) ? 7 : 9);
    const [rx, ry] = palm(c, 664, 500, 300, -52, greens, R, 9);
    palm(c, 330, 470, 210, 26, greens, R, 7);
    palm(c, 486, 470, 196, -22, greens, R, 7);
    for (const [x, y] of [[lx - 16, ly + 18], [lx + 14, ly + 22], [rx - 14, ry + 20]])
      circ(c, x, y, 13, '#6b4a2a');
    if (!alt(1)) circ(c, 612, 190, 14, '#7d5a36');
    else { circ(c, 612, 520, 14, '#7d5a36'); ell(c, 612, 538, 20, 6, 'rgba(60,44,26,.3)'); }
    /* parrot on a perch between palms */
    line(c, 300, 292, 500, 292, '#8a6a42', 8);
    const parrot = alt(2) ? ['#3a6ad0', '#f2c94c', '#274a94'] : ['#d03a3a', '#f2c94c', '#2e7a45'];
    ell(c, 400, 250, 24, 34, parrot[0], .25);
    ell(c, 408, 258, 15, 24, parrot[1], .25);
    circ(c, 416, 214, 17, parrot[0]);
    poly(c, [[430, 206], [450, 216], [429, 226]], '#f3ead2');
    poly(c, [[430, 222], [444, 228], [428, 234]], '#d9c9a4');
    circ(c, 421, 210, 3.4, '#16211a');
    ell(c, 388, 252, 14, 30, parrot[2], .35);
    poly(c, [[386, 282], [372, 348], [392, 350], [398, 286]], parrot[2]);
    line(c, 398, 284, 398, 294, '#6b4a2a', 5);
    line(c, 412, 284, 412, 294, '#6b4a2a', 5);
    /* orchid lei on the perch post */
    for (let i = 0; i < 7; i++) {
      const a = .3 + i / 6 * (Math.PI - .6);
      orchid(c, 260 + Math.cos(a) * 30, 306 + Math.sin(a) * 34, 13,
        alt(10) ? '#f2c94c' : '#e58bb1', alt(10) ? '#e2703a' : '#a83a5c');
    }
    line(c, 260, 300, 260, 392, '#6b4a2a', 8);
    if (alt(11)) butterfly(c, 500, 340, 1.0, '#f2a541', '#33241c', .6);
    /* fountain */
    ell(c, 400, 540, 128, 34, '#8a9a9e');
    ell(c, 400, 530, 116, 29, '#a8bcbe');
    ell(c, 400, 528, 102, 24, '#55b0cc');
    rr(c, 386, 452, 28, 74, 8); c.fillStyle = '#9ab0b2'; c.fill();
    ell(c, 400, 452, 52, 15, '#a8bcbe');
    ell(c, 400, 448, 42, 11, '#7ac4dc');
    circ(c, 400, 430, 13, '#9ab0b2');
    const jets = alt(3) ? [-52, -26, 0, 26, 52] : [-34, 0, 34];
    for (const dx of jets) {
      curve(c, 400, 424, 400 + dx, 372, 400 + dx * 1.7, 446, 'rgba(190,235,250,.9)', 4);
      curve(c, 400, 424, 400 + dx * .8, 384, 400 + dx * 1.45, 446, 'rgba(255,255,255,.8)', 2.5);
    }
    for (let i = 0; i < 16; i++)
      circ(c, 400 + (R() - .5) * 150, 520 + R() * 20, 2 + R() * 3.4, 'rgba(240,252,255,.85)');
    /* hammock */
    curve(c, 62, 420, 150, 500, 238, 420, 'rgba(90,70,40,.8)', 4);
    for (let i = 0; i < 6; i++) {
      const t0 = i / 6, t1 = (i + 1) / 6;
      const x0 = lerp(66, 234, t0), x1 = lerp(66, 234, t1);
      const y0 = 424 + Math.sin(t0 * Math.PI) * 52, y1 = 424 + Math.sin(t1 * Math.PI) * 52;
      poly(c, [[x0, y0], [x1, y1], [x1, y1 + 26], [x0, y0 + 26]],
        i % 2 ? (alt(4) ? '#3a8ab8' : '#e2703a') : '#f6efdc');
    }
    line(c, 62, 420, 40, 396, 'rgba(90,70,40,.8)', 3);
    line(c, 238, 420, 262, 396, 'rgba(90,70,40,.8)', 3);
    /* bench, pineapple, monkey, hanging fern */
    bench(c, 96, 356, .72, '#7a5636', alt(6) ? '#c94f6d' : '#3a8ab8');
    if (!alt(5)) {
      ell(c, 660, 486, 27, 36, '#e8b84a');
      c.strokeStyle = 'rgba(140,95,30,.65)'; c.lineWidth = 2.5;
      for (let i = -2; i <= 2; i++) {
        line(c, 660 + i * 12 - 14, 458, 660 + i * 12 + 14, 514, 'rgba(140,95,30,.55)', 2.5);
        line(c, 660 + i * 12 + 14, 458, 660 + i * 12 - 14, 514, 'rgba(140,95,30,.55)', 2.5);
      }
      spray(c, 660, 452, 40, -Math.PI / 2, 1.7, 7, greens, mulberry32(919));
      shadow(c, 660, 524, 34, 7, .25);
    }
    if (alt(7)) {
      ell(c, 716, 348, 24, 30, '#8a6a4a');
      circ(c, 716, 312, 19, '#8a6a4a');
      ell(c, 716, 318, 13, 11, '#e8d0b0');
      circ(c, 698, 310, 8, '#8a6a4a'); circ(c, 734, 310, 8, '#8a6a4a');
      circ(c, 709, 308, 2.8, '#16211a'); circ(c, 723, 308, 2.8, '#16211a');
      curve(c, 738, 362, 776, 340, 762, 300, '#8a6a4a', 8);
      line(c, 696, 336, 668, 306, '#8a6a4a', 10);
      line(c, 736, 336, 758, 312, '#8a6a4a', 10);
    }
    if (!alt(9)) hanging(c, 540, 120, .9, greens, R);
    hanging(c, 120, 130, .8, greens, R);
    orb(c, 400, 96, 15, 'rgba(255,214,140,.9)', true);
    pottedPlant(c, 556, 512, 1.0, greens, '#e2703a', R);
    pottedPlant(c, 244, 520, .95, greens, '#c94f6d', R);
    bed(c, 120, 574, 200, greens, ['#e2703a', '#f2c94c'], R);
    bed(c, 684, 574, 200, greens, ['#c94f6d', '#e2703a'], R);
    foliageFrame(c, greens, R, 1);
    motes(c, R, 32, 'rgba(255,244,200,.65)');
  },
},

/* ---------- 8 · Night Bloom House ---------- */
{
  id: 'night', name: 'Night Bloom House', seed: 8808,
  sub: 'Moonlight, moths, and flowers that only open after dark.',
  blurb: 'The house after hours: glowing blooms, an owl on duty, and fireflies doing rounds.',
  diffs: [
    { x: 640, y: 120, r: 46, label: 'the moon changed phase' },
    { x: 200, y: 140, r: 42, label: 'a star cluster appeared' },
    { x: 400, y: 300, r: 46, label: 'the moonflower turned violet' },
    { x: 130, y: 340, r: 42, label: 'the owl opened its eyes' },
    { x: 680, y: 360, r: 42, label: 'a bat crossed the glass' },
    { x: 300, y: 500, r: 42, label: 'the candle jar went out' },
    { x: 520, y: 500, r: 42, label: 'the mushrooms started glowing' },
    { x: 96,  y: 500, r: 42, label: 'the moth changed colour' },
    { x: 716, y: 510, r: 42, label: 'the telescope tilted' },
    { x: 480, y: 150, r: 42, label: 'more fireflies gathered' },
    { x: 240, y: 420, r: 42, label: 'a night bloom opened' },
    { x: 580, y: 300, r: 42, label: 'the sign glyph changed' },
  ],
  paint(c, alt, R) {
    const greens = ['#1c4632', '#265c40', '#33754f', '#143626'];
    backdrop(c, { sky: ['#16264e', '#27406e', '#3a5a7a'], far: 'rgba(16,34,40,.75)',
      floor: ['#4a5a66', '#33424e'], iron: 'rgba(190,210,225,.55)', seed: 26 }, R, {});
    /* stars */
    for (let i = 0; i < 90; i++) {
      const x = R() * W, y = R() * 330, r = .8 + R() * 1.9;
      circ(c, x, y, r, `rgba(255,250,225,${.45 + R() * .55})`);
    }
    if (alt(1)) { const R2 = mulberry32(3131); for (let i = 0; i < 9; i++) {
      const x = 200 + (R2() - .5) * 96, y = 140 + (R2() - .5) * 76;
      circ(c, x, y, 3.4, '#fff6d8');
      line(c, x - 8, y, x + 8, y, 'rgba(255,246,216,.7)', 1.6);
      line(c, x, y - 8, x, y + 8, 'rgba(255,246,216,.7)', 1.6);
    } }
    /* moon: full vs crescent */
    const mg = c.createRadialGradient(640, 120, 6, 640, 120, 120);
    mg.addColorStop(0, 'rgba(240,244,210,.8)'); mg.addColorStop(1, 'rgba(240,244,210,0)');
    c.fillStyle = mg; c.beginPath(); c.arc(640, 120, 120, 0, 7); c.fill();
    circ(c, 640, 120, 42, '#f6f0d2');
    circ(c, 624, 106, 8, 'rgba(190,185,150,.6)');
    circ(c, 656, 136, 6, 'rgba(190,185,150,.55)');
    circ(c, 648, 102, 5, 'rgba(190,185,150,.5)');
    if (alt(0)) circ(c, 668, 108, 38, '#1d3060');
    /* glowing moonflower arch */
    curve(c, 300, 500, 322, 300, 400, 238, '#2a4a38', 10);
    curve(c, 500, 500, 478, 300, 400, 238, '#2a4a38', 10);
    spray(c, 304, 500, 76, -1.9, 1.7, 8, greens, R);
    spray(c, 496, 500, 76, -1.25, 1.7, 8, greens, R);
    for (let i = 0; i < 9; i++) {
      const t = i / 8, x = lerp(322, 478, t), y = 268 - Math.sin(t * Math.PI) * 40;
      const g = c.createRadialGradient(x, y, 2, x, y, 34);
      g.addColorStop(0, 'rgba(255,250,220,.85)'); g.addColorStop(1, 'rgba(255,250,220,0)');
      c.fillStyle = g; c.beginPath(); c.arc(x, y, 34, 0, 7); c.fill();
      flower(c, x, y, 17, '#fdf6e0', '#f2c94c', 7, R);
    }
    const heroCol = alt(2) ? '#b565e8' : '#fdf6e0';
    const hg = c.createRadialGradient(400, 300, 4, 400, 300, 86);
    hg.addColorStop(0, alt(2) ? 'rgba(200,140,255,.8)' : 'rgba(255,250,220,.85)');
    hg.addColorStop(1, 'rgba(255,250,220,0)');
    c.fillStyle = hg; c.beginPath(); c.arc(400, 300, 86, 0, 7); c.fill();
    flower(c, 400, 300, 46, heroCol, '#f2c94c', 8, R);
    /* owl on a branch */
    curve(c, 40, 392, 130, 372, 224, 388, '#3d2c1e', 11);
    ell(c, 130, 340, 30, 40, '#7a5a3e');
    ell(c, 130, 352, 20, 28, '#d9c4a4');
    circ(c, 130, 306, 25, '#8a6a48');
    poly(c, [[110, 290], [104, 266], [124, 284]], '#7a5a3e');
    poly(c, [[150, 290], [156, 266], [136, 284]], '#7a5a3e');
    circ(c, 119, 306, 11, '#f6efdc'); circ(c, 141, 306, 11, '#f6efdc');
    if (alt(3)) {
      circ(c, 119, 306, 6, '#f2a541'); circ(c, 141, 306, 6, '#f2a541');
      circ(c, 119, 306, 3, '#16211a'); circ(c, 141, 306, 3, '#16211a');
    } else {
      c.beginPath(); c.arc(119, 303, 7, .3, Math.PI - .3); c.strokeStyle = '#4a3620'; c.lineWidth = 3; c.stroke();
      c.beginPath(); c.arc(141, 303, 7, .3, Math.PI - .3); c.stroke();
    }
    poly(c, [[130, 314], [124, 322], [136, 322]], '#e8a13a');
    ell(c, 104, 344, 12, 28, '#6b4c32', .3);
    ell(c, 156, 344, 12, 28, '#6b4c32', -.3);
    /* bat, fireflies, sign */
    if (alt(4)) {
      ell(c, 680, 360, 13, 17, '#2c2440');
      circ(c, 680, 342, 9, '#2c2440');
      poly(c, [[672, 336], [666, 322], [678, 332]], '#2c2440');
      poly(c, [[688, 336], [694, 322], [682, 332]], '#2c2440');
      poly(c, [[668, 352], [618, 326], [634, 356], [612, 352], [640, 378], [668, 368]], '#3a3054');
      poly(c, [[692, 352], [742, 326], [726, 356], [748, 352], [720, 378], [692, 368]], '#3a3054');
      circ(c, 676, 341, 2, '#ffd94d'); circ(c, 684, 341, 2, '#ffd94d');
    }
    for (let i = 0; i < 14; i++) {
      const x = 250 + (R() - .5) * 130, y = 220 + (R() - .5) * 90;
      circ(c, x, y, 8, 'rgba(255,240,160,.3)'); circ(c, x, y, 3.2, '#fff3a0');
    }
    if (alt(9)) { const R2 = mulberry32(777);
      for (let i = 0; i < 14; i++) {
        const x = 480 + (R2() - .5) * 130, y = 150 + (R2() - .5) * 90;
        circ(c, x, y, 8, 'rgba(255,240,160,.3)'); circ(c, x, y, 3.2, '#fff3a0');
      } }
    for (let i = 0; i < 10; i++) circ(c, 80 + R() * 640, 160 + R() * 320, 2.4, 'rgba(255,243,160,.75)');
    sign(c, 580, 300, 1.0, '#33475e', alt(11) ? '☾' : '★');
    /* candle jars */
    for (const [x, lit] of [[300, !alt(5)], [452, true], [612, true]]) {
      if (lit) {
        const g = c.createRadialGradient(x, 492, 3, x, 492, 62);
        g.addColorStop(0, 'rgba(255,205,120,.85)'); g.addColorStop(1, 'rgba(255,205,120,0)');
        c.fillStyle = g; c.beginPath(); c.arc(x, 492, 62, 0, 7); c.fill();
      }
      rr(c, x - 17, 472, 34, 44, 8); c.fillStyle = 'rgba(215,235,245,.4)'; c.fill();
      c.strokeStyle = 'rgba(200,220,235,.75)'; c.lineWidth = 2.5; c.stroke();
      rr(c, x - 10, 492, 20, 22, 4); c.fillStyle = '#f3ead2'; c.fill();
      if (lit) { ell(c, x, 484, 6, 11, '#ffb84d'); ell(c, x, 487, 3, 6, '#fff3c4'); }
    }
    /* mushrooms, moth, telescope, night bloom */
    mushroom(c, 500, 528, 1.1, alt(6) ? '#5ad0c8' : '#7a5a8a');
    mushroom(c, 544, 536, .85, alt(6) ? '#7ae8dc' : '#8a6a9a');
    if (alt(6)) for (const [x, y] of [[500, 500], [544, 514]]) {
      const g = c.createRadialGradient(x, y, 2, x, y, 52);
      g.addColorStop(0, 'rgba(120,240,225,.7)'); g.addColorStop(1, 'rgba(120,240,225,0)');
      c.fillStyle = g; c.beginPath(); c.arc(x, y, 52, 0, 7); c.fill();
    }
    butterfly(c, 96, 500, 1.1, alt(7) ? '#e8a13a' : '#b8a8d8', alt(7) ? '#c94f6d' : '#8a7ab8', .85);
    c.save(); c.translate(716, 500); c.rotate(alt(8) ? -.95 : -.45);
    rr(c, -58, -13, 116, 26, 12); c.fillStyle = '#c49a3f'; c.fill();
    rr(c, 40, -16, 22, 32, 8); c.fillStyle = '#8a6a3b'; c.fill();
    ell(c, 62, 0, 6, 13, '#bfe3ea');
    rr(c, -74, -7, 18, 14, 6); c.fillStyle = '#6b521f'; c.fill();
    c.restore();
    line(c, 716, 512, 684, 572, '#5a4632', 7);
    line(c, 716, 512, 716, 574, '#5a4632', 7);
    line(c, 716, 512, 748, 572, '#5a4632', 7);
    curve(c, 240, 500, 234, 462, 240, 420, '#265c40', 6);
    spray(c, 240, 500, 52, -Math.PI / 2, 2.0, 7, greens, R);
    if (alt(10)) {
      const g = c.createRadialGradient(240, 420, 3, 240, 420, 58);
      g.addColorStop(0, 'rgba(255,190,220,.85)'); g.addColorStop(1, 'rgba(255,190,220,0)');
      c.fillStyle = g; c.beginPath(); c.arc(240, 420, 58, 0, 7); c.fill();
      flower(c, 240, 420, 30, '#f2a7c3', '#f2c94c', 8);
    } else {
      ell(c, 240, 420, 15, 24, '#7ab87a');
      curve(c, 240, 398, 232, 420, 240, 444, 'rgba(255,255,255,.5)', 2.5);
    }
    hanging(c, 330, 118, .8, greens, R);
    orb(c, 120, 104, 14, 'rgba(255,220,160,.95)', true);
    orb(c, 560, 84, 12, 'rgba(255,220,160,.95)', true);
    bed(c, 150, 574, 220, greens, ['#fdf6e0', '#b8a8d8'], R);
    bed(c, 400, 582, 240, greens, ['#f2a7c3', '#fdf6e0'], R);
    foliageFrame(c, greens, R, 1);
    motes(c, R, 24, 'rgba(220,235,255,.55)');
  },
},

/* ---------- 9 · Sunset Succulent Dome ---------- */
{
  id: 'sunset', name: 'Sunset Succulent Dome', seed: 9909,
  sub: 'Last light over the mesas, rosettes blushing pink.',
  blurb: 'A desert sunset in rose and amber — echeveria rosettes, festoon lights, and a tortoise in no hurry.',
  diffs: [
    { x: 400, y: 168, r: 48, label: 'the setting sun turned deep orange' },
    { x: 140, y: 140, r: 44, label: 'a festoon bulb went out' },
    { x: 660, y: 140, r: 44, label: 'the hanging lantern vanished' },
    { x: 150, y: 312, r: 46, label: 'the big rosette blushed pink' },
    { x: 400, y: 330, r: 46, label: 'the agave flower opened' },
    { x: 650, y: 312, r: 44, label: 'a hummingbird arrived' },
    { x: 140, y: 478, r: 44, label: 'the terracotta pot changed its stripe' },
    { x: 322, y: 488, r: 44, label: 'the tortoise shell changed pattern' },
    { x: 502, y: 478, r: 44, label: 'the watering can is gone' },
    { x: 680, y: 478, r: 44, label: 'the barrel cactus bloomed' },
    { x: 252, y: 562, r: 44, label: 'the rug gained a sun diamond' },
    { x: 562, y: 562, r: 44, label: 'the sign glyph changed' },
  ],
  paint(c, alt, R) {
    const greens = ['#4a7a52', '#5f9463', '#7ab87a', '#38603f'];
    const succ = ['#6ab8a8', '#8fd0b8', '#4a9a8a', '#b8e0c8'];
    backdrop(c, { sky: ['#e86a7a', '#f7a56b', '#fbd9a0'], far: 'rgba(150,80,90,.55)',
      floor: ['#d98a5e', '#b56545'], iron: 'rgba(110,60,50,.85)', seed: 31 }, R, { clouds: true });
    /* mesas through the glass */
    poly(c, [[0, 428], [0, 330], [90, 330], [130, 372], [240, 372], [280, 428]], 'rgba(166,90,80,.75)');
    poly(c, [[800, 428], [800, 318], [700, 318], [656, 366], [548, 366], [512, 428]], 'rgba(150,76,78,.75)');
    poly(c, [[0, 356], [90, 356], [112, 380], [0, 380]], 'rgba(240,170,130,.55)');
    poly(c, [[800, 346], [700, 346], [676, 372], [800, 372]], 'rgba(240,170,130,.5)');
    /* low sun, with an optional halo ring on the twin */
    const sg = c.createRadialGradient(400, 168, 6, 400, 168, 150);
    sg.addColorStop(0, 'rgba(255,236,180,.95)'); sg.addColorStop(.4, 'rgba(255,190,120,.5)'); sg.addColorStop(1, 'rgba(255,170,110,0)');
    c.fillStyle = sg; c.beginPath(); c.arc(400, 168, 150, 0, 7); c.fill();
    circ(c, 400, 168, 52, alt(0) ? '#ff7a4d' : '#ffe9b0');
    circ(c, 400, 168, 44, alt(0) ? '#ff9a5e' : '#fff3cf');
    if (alt(0)) {
      c.beginPath(); c.arc(400, 168, 66, 0, 7);
      c.strokeStyle = '#ff8a5e'; c.lineWidth = 11; c.stroke();
      c.beginPath(); c.arc(400, 168, 82, 0, 7);
      c.strokeStyle = 'rgba(255,150,100,.65)'; c.lineWidth = 6; c.stroke();
    }
    /* festoon lights; one bulb out on the twin (diff 1, near x=140) */
    festoon(c, 24, 66, 392, 84, 34, ['#ffd94d', '#ff9a7a', '#ffe9b0'], alt(1) ? 2 : -1);
    festoon(c, 408, 84, 776, 66, 34, ['#ffe9b0', '#ffd94d', '#ff9a7a'], -1);
    if (!alt(2)) orb(c, 660, 140, 20, 'rgba(255,214,140,.95)', true);
    orb(c, 252, 108, 13, 'rgba(255,226,170,.9)', true);
    hanging(c, 556, 150, .8, greens, R);
    /* shelves of little rosettes */
    shelf(c, 140, 392, 216, succ, ['#f2a7c3', '#e2703a'], R);
    shelf(c, 664, 392, 216, succ, ['#e2703a', '#f2c94c'], R);
    /* hero rosette, left — teal, or blushing pink on the twin */
    spray(c, 150, 384, 58, -Math.PI / 2, 1.9, 7, greens, R);
    rosette(c, 150, 312, 58, alt(3) ? ['#e58bb1', '#f2a7c3', '#c94f8a', '#ffd9e8'] : succ);
    pot(c, 150, 384, 84, 58, '#a85a40', '#f2c94c');
    /* central agave fountain; its flower opens on the twin */
    ell(c, 400, 446, 118, 26, '#8a5a48');
    ell(c, 400, 438, 104, 21, '#a87058');
    for (let i = 0; i < 11; i++) {
      const a = -Math.PI / 2 + (i - 5) * .27;
      leaf(c, 400, 438, 104 - Math.abs(i - 5) * 7, a, i % 2 ? '#5f9a8a' : '#4a8a7a', 'rgba(255,255,255,.5)');
    }
    curve(c, 400, 420, 396, 372, 400, 330, '#4a7a52', 6);
    if (alt(4)) flower(c, 400, 322, 34, '#e2703a', '#f2c94c', 9);
    else { ell(c, 400, 330, 15, 25, '#7ab87a'); curve(c, 400, 308, 392, 330, 400, 354, 'rgba(255,255,255,.55)', 2.5); }
    rosette(c, 316, 428, 30, succ); rosette(c, 486, 428, 30, ['#e58bb1', '#f2a7c3', '#c94f8a', '#ffd9e8']);
    /* hummingbird visitor, right */
    rosette(c, 650, 372, 40, succ);
    pot(c, 650, 408, 72, 52, '#a85a40', '#2e7a8a');
    flower(c, 612, 330, 15, '#c94f6d', '#f2c94c', 7);
    flower(c, 692, 338, 14, '#e2703a', '#f2c94c', 7);
    if (alt(5)) {
      ell(c, 650, 312, 22, 13, '#1f9aa8', -.35);
      ell(c, 658, 318, 13, 8, '#b8f0e0', -.35);
      circ(c, 670, 300, 10, '#2eb8a8');
      poly(c, [[678, 298], [706, 306], [678, 306]], '#33241c');
      ell(c, 640, 292, 26, 8, 'rgba(200,240,255,.8)', -.8);
      ell(c, 634, 322, 18, 7, '#177a8a', .7);
      circ(c, 673, 298, 2.6, '#16211a');
    }
    /* foreground: striped pot, tortoise, can, barrel, rug, sign */
    spray(c, 140, 478, 54, -Math.PI / 2, 1.9, 7, greens, R);
    rosette(c, 140, 448, 30, succ);
    pot(c, 140, 486, 86, 66, '#b56545', alt(6) ? '#2e7a8a' : '#f2c94c');
    shadow(c, 322, 516, 58, 10, .25);
    ell(c, 322, 488, 52, 34, alt(7) ? '#7a5fd0' : '#8a7a4a');
    ell(c, 322, 482, 42, 26, alt(7) ? '#9a86e8' : '#a8945e');
    for (const [dx, dy] of [[-24, -8], [0, -16], [24, -8], [-12, 8], [14, 8]])
      circ(c, 322 + dx, 486 + dy, 9, alt(7) ? '#5a3fa8' : '#6b5a34');
    circ(c, 378, 496, 13, '#a8945e'); circ(c, 382, 492, 2.6, '#33241c');
    ell(c, 292, 516, 14, 8, '#a8945e'); ell(c, 352, 516, 14, 8, '#a8945e');
    if (!alt(8)) wateringCan(c, 502, 478, 1.05, '#c94f6d');
    barrel(c, 680, 478, 1.05, '#4c9455', alt(9) ? '#f2c94c' : null);
    barrel(c, 612, 506, .68, '#5f9a63', '#e58bb1');
    ell(c, 252, 562, 132, 27, '#a34a5e');
    ell(c, 252, 562, 110, 20, '#c96a7d');
    if (alt(10)) poly(c, [[252, 540], [292, 562], [252, 584], [212, 562]], '#ffe9b0');
    sign(c, 562, 540, 1.0, '#8a4a3a', alt(11) ? '☀' : '✿');
    bed(c, 104, 574, 180, greens, ['#f2a7c3', '#e2703a'], R);
    bed(c, 700, 574, 180, greens, ['#e2703a', '#f2c94c'], R);
    foliageFrame(c, greens, R, .9);
    motes(c, R, 36, 'rgba(255,226,170,.7)');
  },
},

/* ---------- 10 · Alpine Rockery ---------- */
{
  id: 'alpine', name: 'Alpine Rockery', seed: 10101,
  sub: 'Snow peaks through the glass, edelweiss, one robin.',
  blurb: 'A bright alpine house: snowy pines, a frozen pond, icicles, and edelweiss in the rockery.',
  diffs: [
    { x: 400, y: 118, r: 48, label: 'a flag appeared on the peak' },
    { x: 140, y: 140, r: 44, label: 'the icicle cluster melted away' },
    { x: 660, y: 150, r: 44, label: 'the robin flew away' },
    { x: 150, y: 322, r: 46, label: 'the pine gained red baubles' },
    { x: 400, y: 330, r: 46, label: 'the edelweiss turned pink' },
    { x: 650, y: 322, r: 44, label: 'the hanging lantern vanished' },
    { x: 140, y: 478, r: 44, label: 'the stone pot changed its stripe' },
    { x: 322, y: 492, r: 44, label: 'an ice flower bloomed on the pond' },
    { x: 502, y: 478, r: 44, label: 'the watering can is gone' },
    { x: 680, y: 478, r: 44, label: 'the crystal changed colour' },
    { x: 252, y: 562, r: 44, label: 'the rug gained a snow diamond' },
    { x: 562, y: 562, r: 44, label: 'the sign glyph changed' },
  ],
  paint(c, alt, R) {
    const greens = ['#1f5c40', '#2e7a52', '#46a06b', '#17452f'];
    backdrop(c, { sky: ['#a8d4f0', '#d4ecfa', '#f2f9ff'], far: 'rgba(120,160,190,.55)',
      floor: ['#e8eef2', '#c4d4de'], iron: 'rgba(70,100,120,.85)', seed: 41 },
      R, { sun: [120, 84, 30], clouds: true, shafts: true });
    /* snow peaks through the glass */
    poly(c, [[150, 428], [400, 108], [650, 428]], '#8fb4cc');
    poly(c, [[400, 108], [462, 196], [428, 182], [400, 210], [372, 182], [338, 196]], '#ffffff');
    poly(c, [[400, 108], [650, 428], [520, 428]], 'rgba(90,130,160,.45)');
    poly(c, [[-20, 428], [150, 238], [320, 428]], '#a8c4d8');
    poly(c, [[150, 238], [192, 292], [166, 282], [150, 302], [134, 282], [108, 292]], '#ffffff');
    poly(c, [[490, 428], [664, 252], [820, 428]], '#a8c4d8');
    poly(c, [[664, 252], [704, 304], [678, 294], [664, 314], [650, 294], [624, 304]], '#ffffff');
    if (alt(0)) {
      line(c, 400, 108, 400, 62, '#5a4632', 5);
      poly(c, [[400, 62], [452, 76], [400, 94]], '#c94f6d');
      circ(c, 400, 60, 6, '#f2c94c');
    }
    /* icicles along the top-left rib */
    if (!alt(1)) for (let i = 0; i < 6; i++) {
      const x = 96 + i * 18, len = 44 + (i % 3) * 22;
      poly(c, [[x - 8, 92], [x + 8, 92], [x, 92 + len]], 'rgba(200,235,250,.92)');
      line(c, x - 2, 98, x, 92 + len - 8, 'rgba(255,255,255,.9)', 2.5);
    }
    /* robin on a snowy branch, right */
    curve(c, 574, 196, 660, 176, 752, 192, '#4a3620', 10);
    curve(c, 574, 188, 660, 168, 752, 184, 'rgba(255,255,255,.9)', 5);
    if (!alt(2)) bird(c, 660, 150, 1.15, '#6b5a4a', '#e2703a', '#4a3a2c');
    orb(c, 252, 108, 13, 'rgba(255,226,170,.9)', true);
    hanging(c, 300, 140, .8, greens, R);
    /* snowy pines; the left one gains baubles on the twin */
    pine(c, 150, 452, 1.0, '#1f5c40', true);
    pine(c, 92, 470, .72, '#2e7a52', true);
    pine(c, 712, 458, .92, '#1f5c40', true);
    if (alt(3)) for (const [dx, dy] of [[-30, -66], [26, -84], [-16, -112], [20, -134], [0, -152], [-34, -40], [34, -46]]) {
      circ(c, 150 + dx, 452 + dy, 9, '#c94f4f');
      circ(c, 150 + dx - 3, 449 + dy, 2.8, 'rgba(255,255,255,.9)');
    }
    /* rockery + hero edelweiss, centre */
    for (const [x, y, rx, ry] of [[300, 446, 74, 34], [400, 456, 92, 38], [502, 446, 74, 34], [352, 424, 54, 28], [452, 424, 54, 28]]) {
      ell(c, x, y, rx, ry, '#8a9aa6');
      ell(c, x - rx * .25, y - ry * .45, rx * .62, ry * .5, '#aebfcc');
      ell(c, x, y - ry * .72, rx * .55, ry * .34, 'rgba(255,255,255,.92)');
    }
    spray(c, 400, 424, 62, -Math.PI / 2, 1.9, 8, greens, R);
    curve(c, 400, 420, 396, 374, 400, 330, '#2e7a52', 6);
    flower(c, 400, 322, 40, alt(4) ? '#f2a7c3' : '#ffffff', '#f2c94c', 9);
    flower(c, 348, 366, 20, '#ffffff', '#f2c94c', 8);
    flower(c, 454, 368, 20, '#dbeafe', '#f2c94c', 8);
    flower(c, 316, 412, 15, '#f2a7c3', '#f2c94c', 7);
    flower(c, 488, 412, 15, '#ffffff', '#f2c94c', 7);
    /* hanging lantern, right of centre */
    if (!alt(5)) orb(c, 650, 322, 21, 'rgba(255,214,140,.95)', true);
    hanging(c, 556, 150, .78, greens, R);
    shelf(c, 664, 420, 200, greens, ['#ffffff', '#f2a7c3'], R);
    /* foreground: stone pot, frozen pond, can, crystal, rug, sign */
    spray(c, 140, 478, 54, -Math.PI / 2, 1.9, 7, greens, R);
    flower(c, 116, 436, 14, '#ffffff', '#f2c94c', 8);
    flower(c, 166, 440, 13, '#dbeafe', '#f2c94c', 8);
    pot(c, 140, 486, 86, 66, '#7a8a96', alt(6) ? '#c94f6d' : '#3f7a8a');
    ell(c, 322, 500, 104, 40, '#bfe3f2');
    ell(c, 322, 494, 90, 32, '#dff3fc');
    for (let i = 0; i < 5; i++)
      curve(c, 252 + i * 34, 486 + (i % 2) * 16, 268 + i * 34, 478 + (i % 2) * 16, 286 + i * 34, 488 + (i % 2) * 14, 'rgba(140,190,220,.8)', 2.5);
    if (alt(7)) flower(c, 322, 488, 30, '#7ad0e8', '#ffffff', 9);
    if (!alt(8)) wateringCan(c, 502, 478, 1.05, '#3f7a8a');
    poly(c, [[660, 528], [680, 438], [702, 528]], alt(9) ? '#e58bb1' : '#7ad0e8');
    poly(c, [[680, 528], [700, 468], [722, 528]], alt(9) ? '#c94f8a' : '#4aa8c4');
    circ(c, 680, 468, 6, 'rgba(255,255,255,.9)');
    ell(c, 252, 562, 132, 27, '#3f6a8a');
    ell(c, 252, 562, 110, 20, '#5a8ab0');
    if (alt(10)) poly(c, [[252, 540], [292, 562], [252, 584], [212, 562]], '#ffffff');
    sign(c, 562, 540, 1.0, '#4a6a7a', alt(11) ? '❄' : '▲');
    bed(c, 104, 574, 180, greens, ['#ffffff', '#dbeafe'], R);
    bed(c, 700, 574, 180, greens, ['#f2a7c3', '#ffffff'], R);
    foliageFrame(c, greens, R, .9);
    for (let i = 0; i < 44; i++) circ(c, R() * W, R() * 500, 1.8 + R() * 2.6, 'rgba(255,255,255,.85)');
  },
},
];

/* Paint one panel of a scene. variant 0 = original, 1 = twin.
   `active` = Set of difference indices in play (daily seed uses 8). */
function paintScene(c, scene, variant, active) {
  const R = mulberry32(scene.seed);
  const alt = i => variant === 1 && active.has(i);
  c.save();
  c.clearRect(0, 0, W, H);
  scene.paint(c, alt, R);
  c.restore();
}
const ALL12 = new Set([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);

/* =====================================================================
   GAME ENGINE
   Modes: relaxed (no clock, 5 hints) · timed (3:00) · expert (no
   hints, tight hit-zones, heavy misclick penalty) · daily seed
   (date-seeded house, 8 of its 12 differences in play).
   ===================================================================== */
const MODES = {
  relaxed: { name: 'Relaxed', hints: 5, clock: 0,   hitScale: 1,    miss: 25,  hintCost: 50 },
  timed:   { name: 'Timed',   hints: 3, clock: 180, hitScale: 1,    miss: 25,  hintCost: 50 },
  expert:  { name: 'Expert',  hints: 0, clock: 0,   hitScale: 0.62, miss: 120, hintCost: 0 },
  daily:   { name: 'Daily Seed', hints: 3, clock: 0, hitScale: 1,   miss: 25,  hintCost: 50 },
};
const state = {
  view: 'wall', mode: 'relaxed', sceneIdx: 0, active: new Set(ALL12),
  found: new Set(), score: 0, combo: 1, lastFindAt: 0, hintsLeft: 5,
  clock: 0, startedAt: 0, elapsed: 0, playing: false, frozen: false,
  blink: false, lens: false, sound: true, dailyKey: '',
  ledger: { base: 0, comboBonus: 0, hints: 0, misses: 0, timeBonus: 0 },
  misses: 0, hintsUsed: 0, crosshair: { x: 400, y: 300, on: false },
};
const params = new URLSearchParams(location.search);

/* ---------- journal (localStorage) ---------- */
const JOURNAL_KEY = 'glasshouse-twins-journal-v1';
function loadJournal() {
  try { return JSON.parse(localStorage.getItem(JOURNAL_KEY)) || {}; }
  catch (e) { return {}; }
}
function saveJournal(j) {
  try { localStorage.setItem(JOURNAL_KEY, JSON.stringify(j)); } catch (e) { /* private mode */ }
}
function recordResult(scene, mode, score, stars) {
  const j = loadJournal();
  const rec = j[scene.id] || { best: 0, stars: 0, plays: 0, modes: {} };
  rec.plays++; rec.best = Math.max(rec.best, score); rec.stars = Math.max(rec.stars, stars);
  rec.modes[mode] = Math.max(rec.modes[mode] || 0, score);
  j[scene.id] = rec;
  if (mode === 'daily') j.daily = { key: state.dailyKey, scene: scene.id, score, stars };
  saveJournal(j);
  return j;
}

/* ---------- daily seed ---------- */
function dailySetup(dateStr) {
  const key = dateStr || new Date().toISOString().slice(0, 10);
  const R = mulberry32(hashString('glasshouse-' + key));
  const sceneIdx = Math.floor(R() * SCENES.length);
  const order = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(R() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return { key, sceneIdx, active: new Set(order.slice(0, 8)) };
}

/* ---------- audio: tiny WebAudio chimes, no assets ---------- */
let audioCtx = null;
function tone(freq, t0, dur, type, gain) {
  if (!state.sound) return;
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.type = type || 'sine'; o.frequency.value = freq;
    g.gain.setValueAtTime(gain || .12, audioCtx.currentTime + t0);
    g.gain.exponentialRampToValueAtTime(.0001, audioCtx.currentTime + t0 + dur);
    o.connect(g).connect(audioCtx.destination);
    o.start(audioCtx.currentTime + t0); o.stop(audioCtx.currentTime + t0 + dur + .02);
  } catch (e) { /* no audio in this browser */ }
}
const sfx = {
  find(combo) { const base = 523 * Math.pow(1.122, Math.min(combo - 1, 6)); tone(base, 0, .35); tone(base * 1.5, .07, .4); },
  miss() { tone(146, 0, .22, 'triangle', .14); tone(110, .05, .26, 'triangle', .1); },
  hint() { tone(880, 0, .3, 'sine', .08); tone(1174, .1, .35, 'sine', .08); },
  win() { [523, 659, 784, 1046].forEach((f, i) => tone(f, i * .13, .55, 'sine', .13)); },
  lose() { [392, 330, 262].forEach((f, i) => tone(f, i * .16, .45, 'triangle', .11)); },
  click() { tone(660, 0, .08, 'sine', .05); },
};

/* ---------- HUD ---------- */
function fmtClock(sec) {
  sec = Math.max(0, Math.ceil(sec));
  return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');
}
function updateHUD() {
  const total = state.active.size, found = state.found.size;
  $('remaining').textContent = total - found;
  $('found-count').textContent = found + ' / ' + total;
  $('stat-score').textContent = state.score;
  $('stat-combo').textContent = '×' + state.combo;
  $('stat-hints').textContent = MODES[state.mode].hints === 0 ? '—' : state.hintsLeft;
  const clockEl = $('stat-clock');
  if (MODES[state.mode].clock) {
    clockEl.textContent = fmtClock(state.clock);
    clockEl.parentElement.classList.toggle('low-time', state.clock <= 30 && state.playing);
  } else {
    clockEl.textContent = state.view === 'play' ? fmtClock(state.elapsed) : '—';
    clockEl.parentElement.classList.remove('low-time');
  }
  const L = state.ledger;
  $('ledger').innerHTML =
    `Ledger&nbsp; base <b>${L.base}</b> · combo <b>+${L.comboBonus}</b> · hints <b>−${L.hints}</b> · misclicks <b>−${L.misses}</b>` +
    (L.timeBonus ? ` · time <b>+${L.timeBonus}</b>` : '');
  const dots = $('progress-dots');
  dots.innerHTML = '';
  for (let i = 0; i < total; i++) {
    const d = document.createElement('i');
    if (i < found) d.className = 'on';
    dots.appendChild(d);
  }
  $('btn-hint').disabled = !state.playing || state.hintsLeft <= 0;
  $('btn-hint').textContent = MODES[state.mode].hints === 0
    ? 'No hints in Expert' : `Hint (${state.hintsLeft}) · −${MODES[state.mode].hintCost}`;
}
let toastTimer = 0;
function toast(msg, bad) {
  const t = $('toast');
  t.textContent = msg; t.className = bad ? 'bad' : ''; t.style.opacity = 1;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.style.opacity = 0; }, 3400);
}

/* ---------- scene wall ---------- */
function buildWall() {
  const j = loadJournal();
  const grid = $('scene-grid');
  grid.innerHTML = '';
  SCENES.forEach((scene, idx) => {
    const rec = j[scene.id];
    const stars = rec ? rec.stars : 0;
    const card = document.createElement('button');
    card.className = 'scene-card';
    card.setAttribute('aria-label', 'Play ' + scene.name);
    const cv = document.createElement('canvas');
    cv.width = 400; cv.height = 230;
    const ctx = cv.getContext('2d');
    ctx.scale(.5, .5); ctx.translate(0, -82);   // crop to the house's heart
    paintScene(ctx, scene, 0, ALL12);
    card.appendChild(cv);
    const body = document.createElement('div');
    body.className = 'card-body';
    body.innerHTML =
      `<div class="card-top"><h3>${scene.name}</h3>` +
      `<span class="card-stars">${'★'.repeat(stars)}<span class="off">${'★'.repeat(3 - stars)}</span></span></div>` +
      `<p>${scene.blurb}</p>` +
      `<div class="card-meta"><span>12 differences</span><span>${rec ? 'best ' + rec.best : 'unvisited'}</span></div>`;
    card.appendChild(body);
    card.addEventListener('click', () => {
      sfx.click();
      if (state.mode === 'daily') startDaily();
      else startGame(idx, state.mode);
    });
    grid.appendChild(card);
  });
  const daily = dailySetup();
  $('daily-sub').textContent = `today: ${SCENES[daily.sceneIdx].name} · 8 in play`;
  const done = SCENES.filter(s => j[s.id] && j[s.id].stars > 0).length;
  const starTotal = SCENES.reduce((n, s) => n + (j[s.id] ? j[s.id].stars : 0), 0);
  $('journal-line').textContent = done === 0
    ? "Keeper's journal: no houses completed yet — the twins are winning."
    : `Keeper's journal: ${done} of 10 houses completed · ${starTotal} of 30 stars` +
      (j.daily && j.daily.key === daily.key ? ` · today's daily done (${j.daily.score} pts)` : '');
}
function showWall() {
  state.view = 'wall'; state.playing = false;
  $('wall').classList.remove('hidden');
  $('play').classList.add('hidden');
  $('overlay').classList.add('hidden');
  buildWall(); updateHUD();
}

/* ---------- starting a house ---------- */
function startDaily() {
  const d = dailySetup();
  state.dailyKey = d.key;
  startGame(d.sceneIdx, 'daily', d.active);
}
function startGame(sceneIdx, mode, active) {
  state.sceneIdx = sceneIdx; state.mode = mode;
  state.active = active ? new Set(active) : new Set(ALL12);
  state.found = new Set(); state.score = 0; state.combo = 1;
  state.lastFindAt = 0; state.misses = 0; state.hintsUsed = 0;
  state.hintsLeft = MODES[mode].hints;
  state.clock = MODES[mode].clock; state.elapsed = 0;
  state.ledger = { base: 0, comboBonus: 0, hints: 0, misses: 0, timeBonus: 0 };
  state.playing = true; state.view = 'play'; state.blink = false;
  const scene = SCENES[sceneIdx];
  $('scene-title').textContent = scene.name;
  $('scene-sub').textContent = mode === 'daily'
    ? `Daily seed ${state.dailyKey} — 8 of the 12 changes are in play today.`
    : scene.sub;
  $('mode-badge').textContent = MODES[mode].name.toUpperCase() +
    (mode === 'expert' ? ' · TIGHT ZONES' : mode === 'timed' ? ' · 3:00' : '');
  $('wall').classList.add('hidden');
  $('play').classList.remove('hidden');
  $('overlay').classList.add('hidden');
  renderPanels(); renderMarkers(); updateHUD();
  toast(`${state.active.size} differences hide in the twin. Good hunting.`);
}
function renderPanels() {
  const scene = SCENES[state.sceneIdx];
  paintScene($('panel-a').getContext('2d'), scene, 0, state.active);
  paintScene($('panel-b').getContext('2d'), scene, state.blink ? 0 : 1, state.active);
  $('blink-chip').classList.toggle('hidden', !state.blink);
}
function renderMarkers() {
  const scene = SCENES[state.sceneIdx];
  for (const id of ['markers-a', 'markers-b']) {
    const box = $(id); box.innerHTML = '';
    let n = 0;
    for (const i of [...state.found].sort((a, b) => a - b)) {
      n++;
      const d = scene.diffs[i];
      const m = document.createElement('div');
      m.className = 'marker';
      m.style.left = (d.x / W * 100) + '%';
      m.style.top = (d.y / H * 100) + '%';
      m.style.width = (d.r * 2 / W * 100) + '%';
      m.style.aspectRatio = '1';
      m.innerHTML = `<b>${n}</b>`;
      box.appendChild(m);
    }
  }
}

/* ---------- spotting ---------- */
function panelPoint(evt, canvas) {
  const r = canvas.getBoundingClientRect();
  return {
    x: (evt.clientX - r.left) / r.width * W,
    y: (evt.clientY - r.top) / r.height * H,
    rect: r,
  };
}
function spotAt(x, y) {
  if (!state.playing || state.blink) return;
  const scene = SCENES[state.sceneIdx];
  const hitScale = MODES[state.mode].hitScale;
  let best = -1, bestDist = 1e9;
  for (const i of state.active) {
    if (state.found.has(i)) continue;
    const d = scene.diffs[i];
    const dist = Math.hypot(x - d.x, y - d.y);
    if (dist <= d.r * hitScale && dist < bestDist) { best = i; bestDist = dist; }
  }
  if (best >= 0) {
    const now = performance.now();
    state.combo = (now - state.lastFindAt < 8000 && state.lastFindAt > 0)
      ? Math.min(4, state.combo + 1) : 1;
    state.lastFindAt = now;
    state.found.add(best);
    const base = 100, bonus = base * (state.combo - 1);
    state.ledger.base += base; state.ledger.comboBonus += bonus;
    state.score += base + bonus;
    sfx.find(state.combo);
    renderMarkers(); updateHUD();
    const left = state.active.size - state.found.size;
    toast(left === 0 ? 'That was the last one!' :
      `Found: ${scene.diffs[best].label}. ${left} to go${state.combo > 1 ? ' · combo ×' + state.combo : ''}.`);
    if (left === 0) finishHouse(true);
  } else {
    /* clicking an already-found difference is not a misclick */
    for (const i of state.found) {
      const d = scene.diffs[i];
      if (Math.hypot(x - d.x, y - d.y) <= d.r) { toast('Already in the journal.'); return; }
    }
    state.misses++; state.combo = 1; state.lastFindAt = 0;
    const pen = MODES[state.mode].miss;
    state.ledger.misses += pen; state.score -= pen;
    if (state.mode === 'timed') state.clock = Math.max(0, state.clock - 5);
    sfx.miss();
    const wrap = $('wrap-b');
    wrap.classList.remove('shake'); void wrap.offsetWidth; wrap.classList.add('shake');
    const miss = document.createElement('div');
    miss.className = 'miss-x'; miss.textContent = '✕';
    miss.style.left = (x / W * 100) + '%'; miss.style.top = (y / H * 100) + '%';
    $('markers-b').appendChild(miss);
    setTimeout(() => miss.remove(), 850);
    toast(state.mode === 'expert' ? `Not there. Expert penalty −${pen}.` :
      state.mode === 'timed' ? `Not there. −${pen} and −5 seconds.` : `Not there. −${pen}.`, true);
    updateHUD();
  }
}
function useHint() {
  if (!state.playing || state.hintsLeft <= 0) return;
  const scene = SCENES[state.sceneIdx];
  const unfound = [...state.active].filter(i => !state.found.has(i));
  if (!unfound.length) return;
  const i = unfound[Math.floor(Math.random() * unfound.length)];
  const d = scene.diffs[i];
  state.hintsLeft--; state.hintsUsed++;
  state.ledger.hints += MODES[state.mode].hintCost;
  state.score -= MODES[state.mode].hintCost;
  state.combo = 1; state.lastFindAt = 0;
  sfx.hint();
  const ring = document.createElement('div');
  ring.className = 'hint-ring';
  ring.style.left = (d.x / W * 100) + '%'; ring.style.top = (d.y / H * 100) + '%';
  ring.style.width = (d.r * 2.3 / W * 100) + '%'; ring.style.aspectRatio = '1';
  $('markers-b').appendChild(ring);
  setTimeout(() => ring.remove(), 2600);
  toast('The keeper taps the glass, just there…');
  updateHUD();
}
function starsFor(foundRatio, score, maxScore) {
  if (foundRatio < 1) return foundRatio >= .66 ? 1 : 0;
  if (score >= maxScore * .92) return 3;
  if (score >= maxScore * .68) return 2;
  return 1;
}
function finishHouse(won) {
  state.playing = false;
  const scene = SCENES[state.sceneIdx];
  const total = state.active.size, found = state.found.size;
  if (won && state.mode === 'timed') {
    state.ledger.timeBonus = Math.round(state.clock) * 2;
    state.score += state.ledger.timeBonus;
  }
  if (won && state.mode === 'expert') {
    state.ledger.timeBonus = 300; state.score += 300;
  }
  const maxScore = total * 100 + (state.mode === 'timed' ? 360 : state.mode === 'expert' ? 300 : 0);
  const stars = starsFor(found / total, state.score, maxScore);
  recordResult(scene, state.mode, state.score, stars);
  if (won) sfx.win(); else sfx.lose();
  $('overlay-kicker').textContent = (MODES[state.mode].name + ' · ' + scene.name).toUpperCase();
  $('overlay-title').textContent = won
    ? (stars === 3 ? 'A flawless round of the house' : 'Every change found')
    : 'The clock beat you this time';
  $('overlay-stars').innerHTML = '★'.repeat(stars) + `<span class="off">${'★'.repeat(3 - stars)}</span>`;
  const L = state.ledger;
  const rows = [
    [`Differences found (${found} of ${total})`, L.base],
    ['Combo bonuses', '+' + L.comboBonus],
    [`Hints used (${state.hintsUsed})`, '−' + L.hints],
    [`Misclicks (${state.misses})`, '−' + L.misses],
  ];
  if (L.timeBonus) rows.push([state.mode === 'expert' ? 'Expert completion bonus' : 'Time remaining bonus', '+' + L.timeBonus]);
  rows.push([`Time in the house`, fmtClock(state.elapsed)]);
  $('breakdown').innerHTML =
    rows.map(([k, v]) => `<tr><td>${k}</td><td>${v}</td></tr>`).join('') +
    `<tr class="total"><td>Final score</td><td>${state.score}</td></tr>`;
  $('found-list').innerHTML = [...state.found].sort((a, b) => a - b)
    .map(i => `<li>✓ ${scene.diffs[i].label}</li>`).join('');
  $('btn-next').textContent = state.mode === 'daily' ? 'Back to the wall' : 'Next house →';
  $('overlay').classList.remove('hidden');
  updateHUD();
}

/* ---------- blink-compare + magnifier + crosshair ---------- */
function setBlink(on) {
  if (state.view !== 'play' || state.blink === on) return;
  state.blink = on; renderPanels();
}
function moveLens(evt) {
  const lens = $('lens');
  if (!state.lens || state.view !== 'play') { lens.classList.add('hidden'); return; }
  const panels = $('panels').getBoundingClientRect();
  for (const id of ['panel-a', 'panel-b']) {
    const canvas = $(id), r = canvas.getBoundingClientRect();
    if (evt.clientX >= r.left && evt.clientX <= r.right && evt.clientY >= r.top && evt.clientY <= r.bottom) {
      const p = panelPoint(evt, canvas);
      const src = 86;                       // logical px shown in the lens (196px => ~2.3x)
      const lc = $('lens-canvas').getContext('2d');
      lc.imageSmoothingEnabled = true;
      lc.clearRect(0, 0, 196, 196);
      lc.drawImage(canvas, p.x - src / 2, p.y - src / 2, src, src, 0, 0, 196, 196);
      lc.strokeStyle = 'rgba(201,79,109,.85)'; lc.lineWidth = 2;
      lc.beginPath(); lc.moveTo(98, 78); lc.lineTo(98, 118); lc.moveTo(78, 98); lc.lineTo(118, 98); lc.stroke();
      lens.style.left = (evt.clientX - panels.left) + 'px';
      lens.style.top = (evt.clientY - panels.top) + 'px';
      lens.classList.remove('hidden');
      return;
    }
  }
  lens.classList.add('hidden');
}
function placeLensAt(canvasId, lx, ly) {   // deterministic lens for screenshots
  const canvas = $(canvasId), r = canvas.getBoundingClientRect();
  const panels = $('panels').getBoundingClientRect();
  moveLens({ clientX: r.left + lx / W * r.width, clientY: r.top + ly / H * r.height });
  const lens = $('lens');
  lens.style.left = (r.left + lx / W * r.width - panels.left) + 'px';
  lens.style.top = (r.top + ly / H * r.height - panels.top) + 'px';
}
function drawCrosshair() {
  const ch = $('crosshair');
  if (!state.crosshair.on || state.view !== 'play') { ch.classList.add('hidden'); return; }
  const r = $('panel-b').getBoundingClientRect();
  const panels = $('panels').getBoundingClientRect();
  ch.style.left = (r.left + state.crosshair.x / W * r.width - panels.left) + 'px';
  ch.style.top = (r.top + state.crosshair.y / H * r.height - panels.top) + 'px';
  ch.classList.remove('hidden');
}

/* ---------- clock ---------- */
let lastTick = performance.now();
setInterval(() => {
  const now = performance.now(), dt = (now - lastTick) / 1000;
  lastTick = now;
  if (!state.playing || state.frozen) return;
  state.elapsed += dt;
  if (MODES[state.mode].clock) {
    state.clock -= dt;
    if (state.clock <= 0) { state.clock = 0; updateHUD(); finishHouse(false); return; }
  }
  if (state.combo > 1 && now - state.lastFindAt > 8000) state.combo = 1;
  updateHUD();
}, 200);

/* ---------- wiring ---------- */
function wire() {
  document.querySelectorAll('.mode-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      state.mode = btn.dataset.mode;
      document.querySelectorAll('.mode-btn').forEach(b =>
        b.setAttribute('aria-checked', String(b === btn)));
      sfx.click(); updateHUD();
      if (state.mode === 'daily') toast('Daily Seed: one house, 8 changes, same for everyone today.');
    });
  });
  for (const id of ['panel-a', 'panel-b']) {
    $(id).addEventListener('click', evt => {
      const p = panelPoint(evt, $(id));
      spotAt(p.x, p.y);
    });
  }
  $('panels').addEventListener('mousemove', moveLens);
  $('panels').addEventListener('mouseleave', () => $('lens').classList.add('hidden'));
  $('btn-hint').addEventListener('click', useHint);
  $('btn-wall').addEventListener('click', showWall);
  $('btn-overlay-wall').addEventListener('click', showWall);
  $('btn-replay').addEventListener('click', () => {
    if (state.mode === 'daily') startDaily();
    else startGame(state.sceneIdx, state.mode);
  });
  $('btn-next').addEventListener('click', () => {
    if (state.mode === 'daily') showWall();
    else startGame((state.sceneIdx + 1) % SCENES.length, state.mode);
  });
  $('btn-restart').addEventListener('click', () => {
    if (state.mode === 'daily') startDaily();
    else startGame(state.sceneIdx, state.mode);
  });
  $('btn-sound').addEventListener('click', () => {
    state.sound = !state.sound;
    $('btn-sound').textContent = state.sound ? 'Sound on' : 'Sound off';
    $('btn-sound').setAttribute('aria-pressed', String(state.sound));
    if (state.sound) sfx.click();
  });
  $('btn-lens').addEventListener('click', () => setLens(!state.lens));
  const blinkBtn = $('btn-blink');
  blinkBtn.addEventListener('pointerdown', e => { e.preventDefault(); setBlink(true); });
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel'])
    blinkBtn.addEventListener(ev, () => setBlink(false));
  document.addEventListener('keydown', e => {
    if (e.repeat && e.code !== 'ArrowLeft' && e.code !== 'ArrowRight' &&
        e.code !== 'ArrowUp' && e.code !== 'ArrowDown') return;
    const k = e.key.toLowerCase();
    if (k === 'b') setBlink(true);
    else if (k === 'm') setLens(!state.lens);
    else if (k === 'h') useHint();
    else if (k === 'escape') { setBlink(false); if (state.view === 'play') showWall(); }
    else if (e.key.startsWith('Arrow') && state.view === 'play') {
      e.preventDefault();
      state.crosshair.on = true;
      const step = e.shiftKey ? 6 : 22;
      if (e.key === 'ArrowLeft') state.crosshair.x -= step;
      if (e.key === 'ArrowRight') state.crosshair.x += step;
      if (e.key === 'ArrowUp') state.crosshair.y -= step;
      if (e.key === 'ArrowDown') state.crosshair.y += step;
      state.crosshair.x = clamp(state.crosshair.x, 8, W - 8);
      state.crosshair.y = clamp(state.crosshair.y, 8, H - 8);
      drawCrosshair();
    } else if (e.key === 'Enter' && state.view === 'play' && state.crosshair.on) {
      spotAt(state.crosshair.x, state.crosshair.y);
    }
  });
  document.addEventListener('keyup', e => { if (e.key.toLowerCase() === 'b') setBlink(false); });
  window.addEventListener('resize', drawCrosshair);
}
function setLens(on) {
  state.lens = on;
  $('btn-lens').setAttribute('aria-pressed', String(on));
  if (!on) $('lens').classList.add('hidden');
  else toast('Magnifier on — hover either panel. Click still spots.');
}

/* =====================================================================
   SELF-VERIFY  (?verify=1)
   Paints every house both ways and pixel-diffs them: each of the 120
   differences must change real pixels inside its hit circle, be in
   bounds, and sit clear of its neighbours. Also reports how many
   changed pixels fall outside every circle (wide effects like the
   waterfall legitimately spill; a huge number would mean the twins
   drifted apart).
   ===================================================================== */
function runVerify() {
  $('wall').classList.add('hidden'); $('play').classList.add('hidden');
  const box = $('verify'); box.classList.remove('hidden');
  const mk = () => { const cv = document.createElement('canvas'); cv.width = W; cv.height = H; return cv; };
  let pass = 0, fail = 0;
  const lines = [];
  for (const scene of SCENES) {
    const a = mk(), b = mk();
    paintScene(a.getContext('2d'), scene, 0, ALL12);
    paintScene(b.getContext('2d'), scene, 1, ALL12);
    const da = a.getContext('2d').getImageData(0, 0, W, H).data;
    const db = b.getContext('2d').getImageData(0, 0, W, H).data;
    const changed = new Uint8Array(W * H);
    let totalChanged = 0;
    for (let i = 0; i < W * H; i++) {
      const o = i * 4;
      if (Math.abs(da[o] - db[o]) + Math.abs(da[o + 1] - db[o + 1]) + Math.abs(da[o + 2] - db[o + 2]) > 36) {
        changed[i] = 1; totalChanged++;
      }
    }
    let outside = 0;
    for (let i = 0; i < W * H; i++) {
      if (!changed[i]) continue;
      const x = i % W, y = (i / W) | 0;
      let inside = false;
      for (const d of scene.diffs) {
        const dx = x - d.x, dy = y - d.y, rr2 = (d.r + 14) * (d.r + 14);
        if (dx * dx + dy * dy <= rr2) { inside = true; break; }
      }
      if (!inside) outside++;
    }
    lines.push(`\n${scene.name} — ${totalChanged} changed px, ${outside} outside all hit circles`);
    scene.diffs.forEach((d, i) => {
      let n = 0;
      const x0 = Math.max(0, d.x - d.r), x1 = Math.min(W - 1, d.x + d.r);
      const y0 = Math.max(0, d.y - d.r), y1 = Math.min(H - 1, d.y + d.r);
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++)
        if (Math.hypot(x - d.x, y - d.y) <= d.r && changed[y * W + x]) n++;
      const inBounds = d.x - d.r * .5 > 0 && d.x + d.r * .5 < W && d.y - d.r * .5 > 0 && d.y + d.r * .5 < H;
      let nearest = 1e9;
      scene.diffs.forEach((o, j) => { if (j !== i) nearest = Math.min(nearest, Math.hypot(d.x - o.x, d.y - o.y)); });
      const ok = n >= 120 && inBounds && nearest >= 74;
      if (ok) pass++; else fail++;
      lines.push(`  ${ok ? 'PASS' : 'FAIL'}  #${i + 1} ${d.label} — ${n} changed px in circle, nearest neighbour ${Math.round(nearest)}px${inBounds ? '' : ', OUT OF BOUNDS'}`);
    });
  }
  const summary = `VERIFY ${fail === 0 ? 'PASS' : 'FAIL'} ${pass}/120 differences change pixels, in bounds, well separated`;
  document.title = summary;
  box.innerHTML = `<h2>The Glasshouse Twins — self-verify</h2>` +
    `<span class="${fail === 0 ? 'pass' : 'fail'}">${summary}</span>\n` +
    lines.join('\n');
  window.__GT_VERIFY = { pass, fail, summary };
  return summary;
}

/* =====================================================================
   SCREENSHOT STATES  (?shot=1..4) — deterministic mid-game scenes.
   ===================================================================== */
function shotState(n) {
  state.frozen = true; state.sound = false;
  if (n === 1) {           // hero: Orchid House, relaxed, 5 found / 7 remaining
    startGame(0, 'relaxed');
    state.found = new Set([0, 3, 7, 8, 11]);
    state.score = 740; state.combo = 3; state.elapsed = 96; state.hintsLeft = 4;
    state.ledger = { base: 500, comboBonus: 290, hints: 50, misses: 0, timeBonus: 0 };
    state.hintsUsed = 1;
    renderMarkers(); updateHUD();
    toast('Found: the bench cushion changed colour. 7 to go · combo ×3.');
  } else if (n === 2) {    // expert + magnifier over Butterfly Wing
    startGame(4, 'expert');
    state.found = new Set([0, 2, 5, 8]);
    state.score = 520; state.combo = 2; state.elapsed = 141;
    state.ledger = { base: 400, comboBonus: 240, hints: 0, misses: 120, timeBonus: 0 };
    state.misses = 1;
    renderMarkers(); updateHUD();
    setLens(true);
    requestAnimationFrame(() => placeLensAt('panel-b', 400, 300));
    toast('Expert: no hints, tight zones. 8 to go.');
  } else if (n === 3) {    // new house: Sunset Succulent Dome, timed, 5 found / 7 remaining
    startGame(8, 'timed');
    state.found = new Set([0, 3, 5, 7, 10]);
    state.score = 780; state.combo = 3; state.elapsed = 84; state.hintsLeft = 2;
    state.clock = 96;
    state.ledger = { base: 500, comboBonus: 330, hints: 50, misses: 0, timeBonus: 0 };
    state.hintsUsed = 1;
    renderMarkers(); updateHUD();
    toast('Found: the big rosette blushed pink. 7 to go · combo ×3.');
  } else if (n === 4) {    // daily seed mid-game, Night Bloom, 5 of 8 found
    const d = dailySetup('2026-12-16');
    state.dailyKey = d.key;
    /* force the Night Bloom house for the shot, keep the date-seeded subset shape */
    startGame(7, 'daily', new Set([0, 2, 3, 5, 6, 7, 9, 10]));
    state.found = new Set([0, 2, 5, 7, 10]);
    state.score = 690; state.combo = 2; state.elapsed = 118; state.hintsLeft = 2;
    state.ledger = { base: 500, comboBonus: 240, hints: 50, misses: 0, timeBonus: 0 };
    state.hintsUsed = 1;
    renderMarkers(); updateHUD();
    toast('Daily Seed: 5 of 8 found. The owl is watching.');
  }
}

/* ---------- boot ---------- */
wire();
if (params.has('verify')) runVerify();
else if (params.has('shot')) shotState(parseInt(params.get('shot'), 10) || 1);
else { showWall(); }
window.__GT = { SCENES, state, startGame, startDaily, spotAt, runVerify, dailySetup, paintScene, ALL12 };
