'use strict';
// Drawing boards, stamping, sticky notes.
const NOTE = 92; let dust = [], marks = [];
const FONT = '"Jersey 15"', LEAD = .9, fits = new Map();
function fit(text, w, h, base) {
  const key = [text, w | 0, h | 0].join('|'); if (fits.has(key)) return fits.get(key); let fs = base, lines; const words = text.split(' ');
  for (; ; fs *= .95) { g.font = `${fs}px ${FONT}`; lines = ['']; let wide = 0;
    for (const q of words) { const t = lines[lines.length - 1], j = t ? t + ' ' + q : q; if (t && g.measureText(j).width > w) lines.push(q); else lines[lines.length - 1] = j }
    for (const l of lines) wide = Math.max(wide, g.measureText(l).width); if ((wide <= w && lines.length * fs * LEAD <= h) || fs < 5) break }
  const out = { fs, lines }; fits.set(key, out); return out;
}
function words(text, cx, cy, w, h, base) { const f = fit(text, w, h, base); g.font = `${f.fs}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; f.lines.forEach((l, i) => g.fillText(l, cx, cy + (i - (f.lines.length - 1) / 2) * f.fs * LEAD)) }
const print = (bits, color, x, y, size, a) => { g.save(); g.translate(x, y); g.rotate(a); g.drawImage(stampImage(bits, color), -size / 2, -size / 2, size, size); g.restore() };

function stampMove(p, i) {
  const c = p.cells[i]; p.busy = true;
  if (RM) { c.h = 0; c.out = 0; return }
  if (c.on) Object.assign(c, { h: 1.7, v: -3.5, a: rnd(-.24, .24), drop: true, out: 0 }); else c.out = 1;
}
function thump(p, i) { // the whole board takes the hit
  const c = p.cells[i], j = p.j, dx = (i % N + .5) / N - .5, dy = ((i / N | 0) + .5) / N - .5; j.vs -= 1.5; j.va += dx * 1.5; j.vx += dx * 60; j.vy += dy * 60 + 40; c.sv -= 9;
  p.cells.forEach((o, k) => { if (k !== i && o.on && !o.h) { const d = Math.hypot(i % N - k % N, (i / N | 0) - (k / N | 0)); o.v = 2 / d; o.h = .001 } });
  const s = S / N * .4; for (let k = 0; k < 14; k++) { const a = k / 14 * TAU + rnd(-.2, .2), at = cellMid(p, i), v = rnd(170, 420); dust.push({ x: at.x + Math.cos(a) * s, y: at.y + Math.sin(a) * s, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: rnd(3, 8), t: 0, life: rnd(.25, .5), color: p.color }) }
}
function stepBoards(dt) {
  let live = false;
  for (const p of players) {
    if (p.shake > 0) { p.shake = Math.max(0, p.shake - dt * 2.6); live = true }
    if (p.wait > 0) { p.wait -= dt; live = true } else if (p.h > 0) { live = true; p.hv -= 13 * dt; p.h += p.hv * dt; if (p.h <= 0) { p.h = 0; const hit = -p.hv; p.hv = 0; p.j.vs -= hit * .5; p.j.va += rnd(-1, 1) * .8;
      for (let k = 0; k < 16; k++) { const at = fromBoard(p, rnd(0, S), k % 2 ? 0 : S); dust.push({ x: at.x, y: at.y, vx: (at.x - p.x) * rnd(.6, 1.6), vy: (at.y - p.y) * rnd(.6, 1.6), r: rnd(4, 9), t: 0, life: rnd(.25, .5), color: '#ffffff' }) } } }
    const j = p.j; let e = 0; for (const [q, v, k, c] of [['x', 'vx', 420, 19], ['y', 'vy', 420, 19], ['a', 'va', 380, 14], ['s', 'vs', 520, 17]]) { j[v] += (-k * j[q] - c * j[v]) * dt; j[q] += j[v] * dt; e += Math.abs(j[q]) + Math.abs(j[v]) * .03 } if (e > .02) live = true; else Object.assign(j, { x: 0, y: 0, a: 0, s: 0, vx: 0, vy: 0, va: 0, vs: 0 });
    if (p.busy) { live = true; let stir = 0; p.cells.forEach((c, i) => {
      if (c.out > 0) { c.out = Math.max(0, c.out - dt / .22); stir++ }
      if (c.h > 0 || c.v) { stir++; c.v -= 26 * dt; c.h += c.v * dt; if (c.h <= 0) { const hit = -c.v; c.h = 0; if (c.drop) { c.drop = false; c.v = 0; thump(p, i) } else { c.v = hit > 1.6 ? hit * .25 : 0; c.sv -= hit * .8 } } }
      c.sv += (-460 * c.sq - 17 * c.sv) * dt; c.sq += c.sv * dt; if (Math.abs(c.sq) + Math.abs(c.sv) * .05 > .004) stir++; else c.sq = c.sv = 0 }); if (!stir) p.busy = false }
    for (const n of p.notes) {
      if (n.h > 0) { live = true; n.hv -= 20 * dt; n.h += n.hv * dt; if (n.h <= 0) { n.h = 0; p.j.vs -= .5; p.j.va += (n.x / S - .5) * .8 } }
      const up = n.held ? 1 : 0; if (Math.abs(n.lift - up) > .01) { n.lift = lerp(n.lift, up, 1 - Math.exp(-dt * 18)); live = true }
      if (!n.held && (n.vx || n.vy)) { live = true; n.x += n.vx * dt; n.y += n.vy * dt; const k = Math.exp(-dt * (n.gone ? .6 : 5)); n.vx *= k; n.vy *= k; if (Math.hypot(n.vx, n.vy) < 12) n.vx = n.vy = 0 }
      if (!n.held && !n.gone && (n.x < -70 || n.x > S + 70 || n.y < -70 || n.y > S + 90)) n.gone = .01; // pushed clear of the board
      if (n.gone) { n.gone += dt * 1.9; n.a += dt * 3; live = true }
    }
    p.notes = p.notes.filter(n => n.gone < 1);
  }
  for (const d of dust) { d.t += dt; const k = Math.exp(-dt * 7); d.x += d.vx * dt; d.y += d.vy * dt; d.vx *= k; d.vy *= k; if (d.rise) d.vy -= d.rise * dt } if (dust.length) { live = true; dust = dust.filter(d => d.t < d.life) }
  return live;
}

const canMove = (p, n) => p === me || n.by === 0;
function noteAt(x, y) { const p = closest(), w = toBoard(p, toWorld(x, y)); for (const n of [...p.notes].reverse()) { const q = spin(w.x - n.x, w.y - n.y, -n.a); if (Math.max(Math.abs(q.x), Math.abs(q.y)) < NOTE / 2 && !n.gone && canMove(p, n)) { p.notes = [...p.notes.filter(o => o !== n), n]; return { p, note: n } } } return null }
function drawNote(n) {
  const by = players[n.by], k = (1 + n.lift * .12 + n.h * .8) * (1 - n.gone), s = NOTE; g.save(); g.translate(n.x, n.y); g.rotate(n.a); g.scale(k, k);
  g.fillStyle = by.color; g.fillRect(-s / 2, -s / 2, s, s); g.fillStyle = mix(by.color, INK, .16); g.fillRect(-s / 2, -s / 2, s, 13); g.fillStyle = INK;
  if (n.bits) g.drawImage(stampImage(n.bits, INK), -29, -27, 58, 58); else words(n.text, 0, -1, s - 12, s - 42, 23);
  g.drawImage(stampImage(by.stamp, INK), s / 2 - 21, s / 2 - 21, 16, 16); g.restore();
}
function paintBoard(p, alpha, tagSize) { // origin at the board's top left
  const s = S / N, gap = Math.max(4, 1.3 / cam.z), at = i => [(i % N + .5) * s, ((i / N | 0) + .5) * s], up = [];
  g.fillStyle = '#ffffff'; p.cells.forEach((c, i) => g.fillRect(i % N * s + gap / 2, (i / N | 0) * s + gap / 2, s - gap, s - gap));
  const one = (c, i) => { const [x, y] = at(i), k = c.on ? 1 + c.h * .95 : c.out; g.save(); g.translate(x, y - c.h * s * .3); g.scale(k * (1 - c.sq * .5), k * (1 + c.sq * .5)); print(p.stamp, p.color, 0, 0, s * .86, c.a + (c.on ? c.h * .25 : (1 - c.out) * 1.2)); g.restore() };
  p.cells.forEach((c, i) => { if (c.on || c.out) c.h > .35 ? up.push([c, i]) : one(c, i) });
  if (alpha) { g.globalAlpha = alpha; g.fillStyle = INK; p.cells.forEach((c, i) => words(c.text, ...at(i), s * .86, s * .84, 17.5 * s / 75)); g.globalAlpha = 1 }
  up.forEach(([c, i]) => one(c, i));
  const fs = tagSize, h = fs * 1.3, y = S + 8; g.font = `${fs}px ${FONT}`; g.textAlign = 'left'; g.textBaseline = 'middle'; const w = g.measureText(p.name).width, x = (S - w - h * 1.35) / 2;
  g.fillStyle = INK; g.fillRect(x, y, w + h * 1.5, h); print(p.stamp, p.color, x + h * .6, y + h / 2, h * .68, 0); g.fillStyle = '#ffffff'; g.fillText(p.name, x + h * 1.12, y + h * .5);
  p.notes.forEach(drawNote);
}
const wordsAlpha = () => clamp((S / N * cam.z - 34) / 18, 0, 1), tagSize = () => clamp(16 / cam.z, 23, 42);
function drawBoard(p) {
  if (p.gone || p.wait > 0) return; const c = toScreen(p.x, p.y), R = S * cam.z * (1 + p.h); if (c.x < -R || c.x > W + R || c.y < -R || c.y > H + R) return;
  const j = p.j, k = 1 + p.h * .8 + j.s; g.save(); g.translate(p.x, p.y); g.rotate(p.r + j.a + Math.sin(p.shake * 18) * p.shake * .03 + p.h * .5); g.translate(j.x, j.y); g.scale(k, k); g.translate(-S / 2, -S / 2);
  p.burn && p.burn.wait <= 0 ? drawBurn(p) : paintBoard(p, wordsAlpha(), tagSize()); g.restore();
}
function drawMarks() { // markers for the boards you can't see
  marks = []; if (!near() || show.on) return; const x0 = 24, x1 = W - 24, y0 = TOP + 26, y1 = H - BOT - 12, m = mid();
  for (const p of players) { const q = toScreen(p.x, p.y), R = S * cam.z * .55; if (p.gone || (q.x > -R + 50 && q.x < W + R - 50 && q.y > TOP - R + 60 && q.y < H - BOT + R - 60)) continue; const dx = q.x - m.x, dy = q.y - m.y, k = Math.abs(((dy > 0 ? y1 : y0) - m.y) / (dy || 1)); marks.push({ p, x: clamp(m.x + dx * k, x0, x1), y: dy > 0 ? y1 : y0 }) }
  for (let t = 0; t < 8; t++) for (const a of marks) for (const b of marks) if (a !== b && Math.hypot(a.x - b.x, a.y - b.y) < 38) { const s = a.x < b.x || (a.x === b.x && a.p.id < b.p.id) ? -1 : 1; a.x = clamp(a.x + s * 9, x0, x1); b.x = clamp(b.x - s * 9, x0, x1) }
  for (const q of marks) { g.fillStyle = INK; g.fillRect(q.x - 17, q.y - 17, 34, 34); print(q.p.stamp, q.p.color, q.x, q.y, 22, 0) }
}
