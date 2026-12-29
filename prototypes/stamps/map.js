'use strict';
// Camera and gestures. Boards lie at any angle; the closer you zoom, the more the table turns to face you.
const cv = el('table'), screenG = cv.getContext('2d'); let g = screenG;
const TOP = 40, BOT = 80;
let W = 0, H = 0, D = 1, dirty = true;
const cam = { x: 0, y: 0, z: 1, r: 0 };
const spin = (x, y, a) => { const c = Math.cos(a), s = Math.sin(a); return { x: x * c - y * s, y: x * s + y * c } };
const turn = a => { a = (a + Math.PI) % TAU; return a < 0 ? a + Math.PI : a - Math.PI };
const mid = () => ({ x: W / 2, y: (TOP + H - BOT) / 2 });
const toWorld = (x, y) => { const m = mid(), p = spin((x - m.x) / cam.z, (y - m.y) / cam.z, cam.r); return { x: p.x + cam.x, y: p.y + cam.y } };
const toScreen = (x, y) => { const m = mid(), p = spin(x - cam.x, y - cam.y, -cam.r); return { x: p.x * cam.z + m.x, y: p.y * cam.z + m.y } };
const toBoard = (p, w) => { const q = spin(w.x - p.x, w.y - p.y, -p.r); return { x: q.x + S / 2, y: q.y + S / 2 } };
const fromBoard = (p, x, y) => { const q = spin(x - S / 2, y - S / 2, p.r); return { x: q.x + p.x, y: q.y + p.y } };
const cellMid = (p, i) => fromBoard(p, (i % N + .5) * S / N, ((i / N | 0) + .5) * S / N);

/* Drop boards at random angles, then nudge them together until they nearly touch. */
const TAG = 54;
const corners = (p, m) => [[-m, -m], [S + m, -m], [S + m, S + TAG + m], [-m, S + TAG + m]].map(([x, y]) => fromBoard(p, x, y));
function touching(a, b) {
  if (Math.hypot(a.x - b.x, a.y - b.y) > 560) return false; const A = corners(a, 9), B = corners(b, 9);
  for (const r of [a.r, b.r]) for (const k of [0, Math.PI / 2]) { const ux = Math.cos(r + k), uy = Math.sin(r + k), pa = A.map(p => p.x * ux + p.y * uy), pb = B.map(p => p.x * ux + p.y * uy); if (Math.max(...pa) < Math.min(...pb) || Math.max(...pb) < Math.min(...pa)) return false }
  return true;
}
let area = { x0: 0, x1: 0, y0: 0, y1: 0 };
const bounds = () => { const c = players.flatMap(p => corners(p, 0)), xs = c.map(q => q.x), ys = c.map(q => q.y); return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) } };
function scatter() {
  const rows = Math.ceil(players.length / 2), spots = Array.from({ length: rows * 2 }, (_, i) => ({ x: (i % 2 - .5) * 540, y: ((i / 2 | 0) - (rows - 1) / 2) * 540 + (i % 2 ? 130 : -130) }));
  spots.sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y)); const rest = shuffle(spots.slice(1, players.length));
  players.forEach((p, i) => Object.assign(p, i ? rest[i - 1] : spots[0], { r: rnd(0, TAU) }));
  for (let t = 0; t < 260; t++) { const b = bounds(), wide = (b.x1 - b.x0) / (b.y1 - b.y0) > .62, step = t < 180 ? 12 : 4;
    for (const p of players) { const q = { x: p.x, y: p.y }; if (wide) p.x -= Math.sign(p.x) * Math.min(step, Math.abs(p.x)); else p.y -= Math.sign(p.y) * Math.min(step, Math.abs(p.y)); if (players.some(o => o !== p && touching(o, p))) Object.assign(p, q) } }
  const b = bounds(), cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2; for (const p of players) { p.x -= cx; p.y -= cy } area = bounds();
}

const zFocus = () => Math.min((W - 28) / S, (H - TOP - BOT - 34) / (S + 50), 1.9), zMax = () => zFocus() * 2.6;
const zMin = () => Math.min((W - 16) / (area.x1 - area.x0), (H - TOP - BOT - 12) / (area.y1 - area.y0));
const near = () => cam.z > zFocus() * .55;
const focusOn = p => { const d = spin(0, 20, p.r); return { x: p.x + d.x, y: p.y + d.y, z: zFocus(), r: p.r } };
const overview = () => ({ x: 0, y: 0, z: zMin(), r: 0 });
const closest = (x = cam.x, y = cam.y) => players.reduce((a, p) => Math.hypot(p.x - x, p.y - y) < Math.hypot(a.x - x, a.y - y) ? p : a);
const facing = (z, p) => { const zf = zFocus(), lo = zMin() * 1.15 / zf, k = clamp((z / zf - lo) / (.85 - lo), 0, 1); return turn(p.r) * k * k * (3 - 2 * k) };

let fly = null, vel = { x: 0, y: 0 }, gliding = false;
function flyTo(t, out) {
  vel = { x: 0, y: 0 }; gliding = false; dirty = true; if (RM) return void Object.assign(cam, t);
  const d = Math.hypot(t.x - cam.x, t.y - cam.y) * Math.min(cam.z, t.z) / Math.min(W, H), dr = turn(t.r - cam.r);
  fly = { f: { ...cam }, t, dr, k: 0, out, ms: out ? 400 + Math.abs(dr) * 60 : clamp(420 + d * 150 + Math.abs(dr) * 70, 420, 1050), dip: out ? 0 : clamp((d - 1.1) * .2, 0, .45) };
}
function stepCam(dt) {
  if (fly) { const { f, t } = fly, k = fly.k = Math.min(1, fly.k + dt * 1000 / fly.ms), e = fly.out ? 1 - (1 - k) ** 3 : k < .5 ? 4 * k ** 3 : 1 - (2 - 2 * k) ** 3 / 2;
    cam.x = lerp(f.x, t.x, e); cam.y = lerp(f.y, t.y, e); cam.r = f.r + fly.dr * e; cam.z = Math.exp(lerp(Math.log(f.z), Math.log(t.z), e)) * (1 - fly.dip * Math.sin(Math.PI * e)); if (k === 1) fly = null; return true }
  if (gliding) { pan(vel.x * dt, vel.y * dt); const out = cam.x < area.x0 || cam.x > area.x1 || cam.y < area.y0 || cam.y > area.y1, k = Math.exp(-dt * (out ? 14 : 4)); vel.x *= k; vel.y *= k; if (Math.hypot(vel.x, vel.y) < 14) { gliding = false; settle() } return true }
  return false;
}
function pan(dx, dy) { const d = spin(dx / cam.z, dy / cam.z, cam.r); cam.x -= d.x; cam.y -= d.y; dirty = true }
function settle() {
  const zf = zFocus(); if (cam.z < zMin() * 1.15) return flyTo(overview(), true);
  const p = closest(); if (near() && cam.z < zf * 1.35) return flyTo(focusOn(p), true);
  const t = { x: clamp(cam.x, area.x0 + 100, area.x1 - 100), y: clamp(cam.y, area.y0 + 100, area.y1 - 100), z: Math.min(cam.z, zMax()), r: near() ? p.r : cam.r };
  if (Math.abs(t.x - cam.x) + Math.abs(t.y - cam.y) > 1 || Math.abs(turn(t.r - cam.r)) > .003 || t.z !== cam.z) flyTo(t, true);
}
function release() {
  const v = Math.hypot(vel.x, vel.y);
  if (near() && cam.z < zFocus() * 1.35) { // a swipe carries on to the board it was aimed at
    const from = near.from || closest(); let best = closest();
    if (v > 260) { const d = spin(-vel.x / v, -vel.y / v, cam.r); let top = 1e9; for (const p of players) { if (p === from) continue; const x = p.x - from.x, y = p.y - from.y, q = Math.hypot(x, y), c = (x * d.x + y * d.y) / q; if (c > .35 && q * (2.2 - c) < top) { top = q * (2.2 - c); best = p } } }
    return flyTo(focusOn(best), true);
  }
  if (v > 60) gliding = true; else settle();
}

/* ---------- touch ---------- */
const ptr = new Map(); let pinch = null, tapping = false, moved = false, last = 0, downAt = 0, held = null;
const pair = () => { const [a, b] = [...ptr.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) || 1 } };
function zoomAt(world, x, y, z, p) {
  cam.z = clamp(z, zMin() * .75, zMax()); if (p) cam.r = facing(cam.z, p);
  const m = mid(), o = spin((x - m.x) / cam.z, (y - m.y) / cam.z, cam.r); cam.x = world.x - o.x; cam.y = world.y - o.y; dirty = true;
}
const aimed = w => near() ? closest() : closest(w.x, w.y);
cv.addEventListener('pointerdown', e => {
  try { cv.setPointerCapture(e.pointerId) } catch { }
  ptr.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY }); fly = null; gliding = false; vel = { x: 0, y: 0 }; show.hands = true; el('menu').hidden = true;
  if (ptr.size === 1) { tapping = true; moved = false; downAt = last = e.timeStamp; near.from = closest(); held = near() ? noteAt(e.clientX, e.clientY) : null; if (held) held.note.held = true }
  if (ptr.size === 2) { if (held) { held.note.held = false; held = null } tapping = false; moved = true; const q = pair(), w = toWorld(q.x, q.y); pinch = { ...q, w, z: cam.z, p: aimed(w) } }
});
cv.addEventListener('pointermove', e => {
  const p = ptr.get(e.pointerId); if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; dirty = true;
  if (ptr.size === 2 && pinch) { const q = pair(); return zoomAt(pinch.w, q.x, q.y, pinch.z * q.d / pinch.d, pinch.p) }
  if (ptr.size !== 1) return; if (!moved && Math.hypot(p.x - p.sx, p.y - p.sy) > 8) moved = true; if (!moved && !held) return;
  const dt = Math.max(.004, (e.timeStamp - last) / 1000); last = e.timeStamp; vel.x = lerp(vel.x, dx / dt, .4); vel.y = lerp(vel.y, dy / dt, .4);
  if (held) { const d = spin(dx / cam.z, dy / cam.z, cam.r - held.p.r); held.note.x += d.x; held.note.y += d.y; held.note.a = clamp(held.note.a + d.x * .006, -.6, .6) } else pan(dx, dy);
});
function lift(e) {
  const p = ptr.get(e.pointerId); if (!p) return; ptr.delete(e.pointerId); pinch = null; dirty = true;
  if (ptr.size) { last = e.timeStamp; return } if (e.timeStamp - last > 90) vel = { x: 0, y: 0 };
  if (held) { const v = spin(vel.x / cam.z, vel.y / cam.z, cam.r - held.p.r); Object.assign(held.note, { held: false, vx: v.x, vy: v.y }); held = null; return settle() }
  if (tapping && !moved && e.type === 'pointerup' && e.timeStamp - downAt < 500 && tap(p.x, p.y)) return; release();
}
cv.addEventListener('pointerup', lift); cv.addEventListener('pointercancel', lift);
let wheelEnd = 0;
cv.addEventListener('wheel', e => { e.preventDefault(); fly = null; gliding = false; const notch = !e.ctrlKey && !e.deltaX && Math.abs(e.deltaY) >= 100, w = toWorld(e.clientX, e.clientY);
  if (e.ctrlKey || notch) zoomAt(w, e.clientX, e.clientY, cam.z * Math.exp(-e.deltaY * (notch ? .0022 : .011)), aimed(w)); else pan(-e.deltaX, -e.deltaY); clearTimeout(wheelEnd); wheelEnd = setTimeout(settle, 280) }, { passive: false });
for (const t of ['gesturestart', 'gesturechange', 'dblclick']) document.addEventListener(t, e => e.preventDefault(), { passive: false });
function tap(x, y) {
  const mark = marks.find(m => Math.hypot(m.x - x, m.y - y) < 26); if (mark) { flyTo(focusOn(mark.p)); return true }
  const w = toWorld(x, y);
  for (const p of players) { if (p.gone || p.burn) continue; const q = toBoard(p, w); if (q.x < 0 || q.x > S || q.y < 0 || q.y > S + TAG) continue;
    if (!near() || p !== closest()) { flyTo(focusOn(p)); return true }
    if (p !== me) { p.shake = 1; return false } if (q.y >= S) return false;
    toggle(p, Math.min(N - 1, q.y / S * N | 0) * N + Math.min(N - 1, q.x / S * N | 0)); return false }
  return false;
}
