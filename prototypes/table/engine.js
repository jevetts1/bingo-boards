'use strict';
// Shared by all three versions: fake game, camera, gestures, chrome.
const TAU = Math.PI * 2, S = 300; // S = board side in table units
const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const rnd = (a, b) => a + Math.random() * (b - a);
const turn = a => { a = (a + Math.PI) % TAU; return a < 0 ? a + Math.PI : a - Math.PI }; // shortest way round
const el = id => document.getElementById(id);
const variants = {};
const cv = el('table'), g = cv.getContext('2d');
const TOP = 40, BOT = 80;
let W = 0, H = 0, D = 1, V = null, N = 4, players = [], dirty = true;
const cam = { x: 0, y: 0, z: 1, r: 0 };

/* ---------- fake game ---------- */
const NAMES = ['You', 'Priya', 'Tom', 'Mei', 'Callum', 'Ada', 'Jonah', 'Bea'];
const SQUARES = ['Someone cries', 'Cork hits the ceiling', 'Tom asleep before midnight', 'Conga line', 'Ada mentions her marathon',
  'Wrong words to Auld Lang Syne', 'Countdown out of sync', 'Red wine on the carpet', 'Someone rings an ex', 'Taxi argument',
  'Group photo takes ten goes', 'Priya starts karaoke', 'Phone in the toilet', 'New gym membership', 'Shoes off by ten',
  'Jools Holland on the telly', 'See you next year joke', 'Bea leaves without a goodbye', 'Everyone in the kitchen', 'Neighbours complain',
  'Mei wins at cards', 'Jonah cooks at 2am', 'Speaker dies', 'Lost coat', 'Cheese board gone', 'Resolution already broken',
  'Two people in the same outfit', 'Smashed glass', 'Crisps for dinner', 'Secret cigarette', 'Dancing on furniture', 'Hiccups',
  'Nap on the sofa', 'Midnight kiss', 'Sparkler injury', 'Wrong year said out loud', 'Toast goes on too long', 'Callum in a hat',
  'Someone does the worm', 'Dog steals food'];
const dice = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 };
const readable = hex => { const [r, gg, b] = [1, 3, 5].map(i => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2); return .2126 * r + .7152 * gg + .0722 * b > .3 ? '#141414' : '#ffffff' };

function allLines() {
  const a = [...Array(N).keys()];
  return [...a.map(r => a.map(c => r * N + c)), ...a.map(c => a.map(r => r * N + c)), a.map(i => i * N + i), a.map(i => i * N + N - 1 - i)];
}
function score(p) {
  p.lines = allLines().filter(l => l.every(i => p.cells[i].on));
  p.count = p.cells.filter(c => c.on && !c.free).length;
}
const ranking = () => [...players].sort((a, b) => b.lines.length - a.lines.length || b.count - a.count || a.at - b.at);

function deal() {
  const rand = dice(11), free = N % 2 ? (N * N - 1) / 2 : -1;
  players = NAMES.map((name, id) => {
    const pool = SQUARES.filter(s => !s.startsWith(name)).map(s => [rand(), s]).sort((a, b) => a[0] - b[0]);
    const p = { id, name, color: V.palette[id], text: V.dark || readable(V.palette[id]), at: 0, shake: 0, lines: [], count: 0,
      cells: Array.from({ length: N * N }, (_, i) => ({ text: i === free ? 'Free' : pool[i][1], on: i === free, free: i === free })) };
    if (id === 0) [N, N + 1, N + 3, N + 4, 1].forEach(i => { if (i < N * 2 && i !== N + 2) p.cells[i].on = true }); // one tap from a line
    else {
      const f = .2 + rand() * .35, most = id === 2 || id === 5 ? 1 : 0;
      p.cells.forEach(c => { if (!c.free && rand() < f) { c.on = true; score(p); if (p.lines.length > most) c.on = false } });
      if (most) { score(p); if (!p.lines.length) for (let c = 0; c < N; c++) p.cells[(id % N) * N + c].on = true }
    }
    score(p); p.bingo = p.lines.length > 0;
    return p;
  });
  V.layout(players); players.forEach(p => V.init(p));
}

function toggle(p, i, u, v) {
  const c = p.cells[i]; if (c.free) return;
  const had = new Set(p.lines.map(String));
  c.on = !c.on; p.at = performance.now(); score(p);
  V.tick(p, i, u, v, c.on);
  if (!p.id && c.on) try { navigator.vibrate?.(12) } catch { }
  if (!p.lines.length) p.bingo = false;
  const fresh = p.lines.filter(l => !had.has(String(l)));
  if (c.on && fresh.length) {
    const full = p.cells.every(c => c.on), first = !p.bingo; p.bingo = true;
    setTimeout(() => {
      if (!players.includes(p)) return;
      if (full || first) banner(p, `${p.name} got ${full ? 'a full house' : 'bingo'}`);
      if (!RM) V.celebrate(p, [...new Set(fresh.flat())], { me: !p.id, loud: full || first, full });
      dirty = true;
    }, V.wait);
  }
  dirty = true;
}
setInterval(() => { // the other players
  if (document.hidden || !V || el('sheet').classList.contains('in')) return;
  const live = players.filter(p => p.id && p.count < N * N * .75); if (!live.length) return;
  const p = live[Math.random() * live.length | 0], off = p.cells.map((c, i) => c.on ? -1 : i).filter(i => i >= 0);
  toggle(p, off[Math.random() * off.length | 0], rnd(.25, .75), rnd(.25, .75));
}, 4200);

/* ---------- camera ---------- */
const mid = () => ({ x: W / 2, y: (TOP + H - BOT) / 2 });
const spin = (x, y, a) => { const c = Math.cos(a), s = Math.sin(a); return { x: x * c - y * s, y: x * s + y * c } };
const toWorld = (x, y) => { const m = mid(), p = spin((x - m.x) / cam.z, (y - m.y) / cam.z, cam.r); return { x: p.x + cam.x, y: p.y + cam.y } };
const toScreen = (x, y) => { const m = mid(), p = spin(x - cam.x, y - cam.y, -cam.r); return { x: p.x * cam.z + m.x, y: p.y * cam.z + m.y } };
const cellWorld = (p, i, u = .5, v = .5) => { const s = S / N, q = spin((i % N + u) * s - S / 2, ((i / N | 0) + v) * s - S / 2, p.r); return { x: p.x + q.x, y: p.y + q.y } };
const zFocus = () => Math.min((W - 28) / S, (H - TOP - BOT - 30) / (S + 46), 1.9);
const zMax = () => zFocus() * 2.6;
function box() {
  const e = V.polar ? V.edge : V.reach; if (V.polar) return { x0: -e, x1: e, y0: -e, y1: e };
  const xs = players.map(p => p.x), ys = players.map(p => p.y);
  return { x0: Math.min(...xs) - e, x1: Math.max(...xs) + e, y0: Math.min(...ys) - e, y1: Math.max(...ys) + e + 50 };
}
const zMin = () => { const b = box(); return Math.min((W - 12) / (b.x1 - b.x0), (H - TOP - BOT) / (b.y1 - b.y0)) };
const near = () => cam.z > zFocus() * .5;
const focusOn = p => { const d = spin(0, 18, p.r); return { x: p.x + d.x, y: p.y + d.y, z: zFocus(), r: p.r } };
const overview = () => { const b = box(); return { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2, z: zMin(), r: V.polar ? cam.r : 0 } };
const closest = (x, y) => players.reduce((a, p) => Math.hypot(p.x - x, p.y - y) < Math.hypot(a.x - x, a.y - y) ? p : a);

let fly = null, vel = { x: 0, y: 0, a: 0 }, gliding = false;
function flyTo(t, out) {
  vel = { x: 0, y: 0, a: 0 }; gliding = false; dirty = true;
  if (RM) return void Object.assign(cam, t);
  const d = Math.hypot(t.x - cam.x, t.y - cam.y) * Math.min(cam.z, t.z) / Math.min(W, H);
  const f = { ...cam, a: Math.atan2(cam.x, cam.y), q: Math.hypot(cam.x, cam.y) }, ta = Math.atan2(t.x, t.y), tq = Math.hypot(t.x, t.y);
  fly = { f, t, k: 0, out, ms: out ? 380 : clamp(420 + d * 150, 420, 950), dip: out ? 0 : clamp((d - 1.1) * .22, 0, .5),
    dr: turn(t.r - f.r), polar: V.polar && f.q > 150 && tq > 150, da: turn(ta - f.a), dq: tq - f.q };
}
function stepCam(dt) {
  if (fly) {
    const { f, t } = fly; fly.k = Math.min(1, fly.k + dt * 1000 / fly.ms);
    const k = fly.k, e = fly.out ? 1 - (1 - k) ** 3 : k < .5 ? 4 * k ** 3 : 1 - (2 - 2 * k) ** 3 / 2;
    if (fly.polar) { const a = f.a + fly.da * e, q = f.q + fly.dq * e; cam.x = Math.sin(a) * q; cam.y = Math.cos(a) * q }
    else { cam.x = lerp(f.x, t.x, e); cam.y = lerp(f.y, t.y, e) }
    cam.r = f.r + fly.dr * e;
    cam.z = Math.exp(lerp(Math.log(f.z), Math.log(t.z), e)) * (1 - fly.dip * Math.sin(Math.PI * e));
    if (k === 1) fly = null;
    return true;
  }
  if (gliding) {
    if (vel.a) turnTable(vel.a * dt); else pan(vel.x * dt, vel.y * dt);
    const b = box(), out = cam.x < b.x0 || cam.x > b.x1 || cam.y < b.y0 || cam.y > b.y1, k = Math.exp(-dt * (out ? 14 : vel.a ? 2 : 4));
    vel.x *= k; vel.y *= k; vel.a *= k;
    if (Math.hypot(vel.x, vel.y) < 14 && Math.abs(vel.a) < .05) { gliding = false; vel = { x: 0, y: 0, a: 0 }; settle() }
    return true;
  }
  return false;
}
function pan(dx, dy) {
  if (V.polar && near()) { // walk round the table: sideways follows the edge, up and down goes in and out
    const q = Math.hypot(cam.x, cam.y), da = -dx / (cam.z * Math.max(q, 200)), a = Math.atan2(cam.x, cam.y) + da, nq = clamp(q - dy / cam.z, 60, V.reach);
    cam.x = Math.sin(a) * nq; cam.y = Math.cos(a) * nq; cam.r -= da;
  } else { const d = spin(dx / cam.z, dy / cam.z, cam.r); cam.x -= d.x; cam.y -= d.y }
}
function turnTable(a) { cam.r -= a; const p = spin(cam.x, cam.y, -a); cam.x = p.x; cam.y = p.y }
function settle() {
  const zf = zFocus(), lo = zMin();
  if (cam.z < lo * 1.12) return flyTo(overview(), true);
  const p = closest(cam.x, cam.y);
  if (V.snap && cam.z > zf * .55 && cam.z < zf * 1.35) return flyTo(focusOn(p), true);
  const b = box(), t = { x: clamp(cam.x, b.x0 + 120, b.x1 - 120), y: clamp(cam.y, b.y0 + 120, b.y1 - 120), z: Math.min(cam.z, zMax()), r: near() ? p.r : V.polar ? cam.r : 0 };
  if (Math.abs(t.x - cam.x) + Math.abs(t.y - cam.y) > 1 || Math.abs(turn(t.r - cam.r)) > .003 || t.z !== cam.z) flyTo(t, true);
}
function release() {
  if (V.snap && near() && cam.z < zFocus() * 1.35) { // a swipe carries on to the next board
    const keep = { ...cam }; pan(vel.x * .24, vel.y * .24); const p = closest(cam.x, cam.y); Object.assign(cam, keep);
    return flyTo(focusOn(p), true);
  }
  if (Math.hypot(vel.x, vel.y) > 60 || Math.abs(vel.a) > .2) gliding = true; else settle();
}

/* ---------- gestures ---------- */
const ptr = new Map(); let pinch = null, tapping = false, moved = false, last = 0, downAt = 0;
const pair = () => { const [a, b] = [...ptr.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) || 1, a: Math.atan2(b.y - a.y, b.x - a.x) } };
function zoomAt(world, x, y, z, r = cam.r) {
  cam.z = clamp(z, zMin() * .75, zMax()); cam.r = r;
  const m = mid(), o = spin((x - m.x) / cam.z, (y - m.y) / cam.z, r); cam.x = world.x - o.x; cam.y = world.y - o.y; dirty = true;
}
cv.addEventListener('pointerdown', e => {
  try { cv.setPointerCapture(e.pointerId) } catch { }
  ptr.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY });
  fly = null; gliding = false; vel = { x: 0, y: 0, a: 0 };
  if (ptr.size === 1) { tapping = true; moved = false; downAt = last = e.timeStamp }
  if (ptr.size === 2) { tapping = false; moved = true; const q = pair(); pinch = { ...q, w: toWorld(q.x, q.y), z: cam.z, r: cam.r } }
});
cv.addEventListener('pointermove', e => {
  const p = ptr.get(e.pointerId); if (!p) return;
  const ox = p.x, oy = p.y; p.x = e.clientX; p.y = e.clientY;
  V.touch?.(p.x, p.y, p.x - ox, p.y - oy);
  if (ptr.size === 2 && pinch) { const q = pair(); zoomAt(pinch.w, q.x, q.y, pinch.z * q.d / pinch.d, V.polar ? pinch.r - turn(q.a - pinch.a) : pinch.r); return }
  if (ptr.size !== 1) return;
  if (!moved && Math.hypot(p.x - p.sx, p.y - p.sy) > 8) moved = true;
  if (!moved) return;
  const dt = Math.max(.004, (e.timeStamp - last) / 1000); last = e.timeStamp;
  if (V.polar && !near()) {
    const c = toScreen(0, 0), a = turn(Math.atan2(p.y - c.y, p.x - c.x) - Math.atan2(oy - c.y, ox - c.x));
    if (Math.hypot(p.x - c.x, p.y - c.y) > 24) { turnTable(a); vel.a = lerp(vel.a, clamp(a / dt, -9, 9), .4) }
  } else { pan(p.x - ox, p.y - oy); vel.x = lerp(vel.x, (p.x - ox) / dt, .4); vel.y = lerp(vel.y, (p.y - oy) / dt, .4) }
  dirty = true;
});
function lift(e) {
  const p = ptr.get(e.pointerId); if (!p) return; ptr.delete(e.pointerId); pinch = null;
  if (ptr.size) { last = e.timeStamp; return }
  if (e.timeStamp - last > 90) vel = { x: 0, y: 0, a: 0 };
  if (tapping && !moved && e.type === 'pointerup' && e.timeStamp - downAt < 500 && tap(p.x, p.y)) return;
  release();
}
cv.addEventListener('pointerup', lift); cv.addEventListener('pointercancel', lift);
let wheelEnd = 0;
cv.addEventListener('wheel', e => {
  e.preventDefault(); fly = null; gliding = false;
  const notch = !e.ctrlKey && !e.deltaX && Math.abs(e.deltaY) >= 100;
  if (e.ctrlKey || notch) zoomAt(toWorld(e.clientX, e.clientY), e.clientX, e.clientY, cam.z * Math.exp(-e.deltaY * (notch ? .0022 : .011)));
  else { pan(-e.deltaX, -e.deltaY); dirty = true }
  clearTimeout(wheelEnd); wheelEnd = setTimeout(settle, 280);
}, { passive: false });
for (const t of ['gesturestart', 'gesturechange', 'dblclick']) document.addEventListener(t, e => e.preventDefault(), { passive: false });

function tap(x, y) {
  const mark = V.marks?.find(m => Math.hypot(m.x - x, m.y - y) < 26); if (mark) { flyTo(focusOn(mark.p)); return true }
  const w = toWorld(x, y);
  for (const p of players) {
    const q = spin(w.x - p.x, w.y - p.y, -p.r), lx = q.x + S / 2, ly = q.y + S / 2;
    if (lx < 0 || lx > S || ly < 0 || ly > S + 60) continue;
    if (!near() || (p !== closest(cam.x, cam.y) && p.id)) { flyTo(focusOn(p)); return true }
    if (p.id) { p.shake = 1; dirty = true; return false }
    if (ly >= S) return false;
    const s = S / N, c = Math.min(N - 1, lx / s | 0), r = Math.min(N - 1, ly / s | 0);
    toggle(p, r * N + c, lx / s - c, ly / s - r); return false;
  }
  if (V.polar && !near() && Math.hypot(w.x, w.y) < 340) { sheet(true); return true }
  return false;
}

/* ---------- text ---------- */
const fits = new Map(), font = (px, w) => `${w || V.weight} ${px}px ${V.font}`;
function fit(text) {
  const key = V.id + N + text; if (fits.has(key)) return fits.get(key);
  const cell = S / N, max = cell * .86, words = text.split(' '); let fs = V.size * cell / 75, lines;
  for (; ; fs *= .95) {
    g.font = font(fs); lines = ['']; let wide = 0;
    for (const w of words) { const t = lines[lines.length - 1], j = t ? t + ' ' + w : w; if (t && g.measureText(j).width > max) lines.push(w); else lines[lines.length - 1] = j }
    for (const l of lines) wide = Math.max(wide, g.measureText(l).width);
    if ((wide <= max && lines.length * fs * V.lead <= cell * .84) || fs < 5) break;
  }
  const out = { fs, lines }; fits.set(key, out); return out;
}
function cellText(text, cx, cy, color) {
  const f = fit(text); g.font = font(f.fs); g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle';
  f.lines.forEach((l, i) => g.fillText(l, cx, cy + (i - (f.lines.length - 1) / 2) * f.fs * V.lead));
}
const textAlpha = () => clamp((S / N * cam.z - 34) / 18, 0, 1); // words fade in once a square is big enough to read

/* ---------- drawing ---------- */
const camera = () => { const m = mid(); g.translate(m.x, m.y); g.rotate(-cam.r); g.scale(cam.z, cam.z); g.translate(-cam.x, -cam.y) };
function drawPlayer(p) {
  const c = toScreen(p.x, p.y), R = S * cam.z; if (c.x < -R || c.x > W + R || c.y < -R || c.y > H + R) return;
  g.save(); g.translate(p.x, p.y); g.rotate(p.r + Math.sin(p.shake * 18) * p.shake * .03); g.translate(-S / 2, -S / 2);
  V.board(p, textAlpha()); V.tag(p, Math.max(17, 13 / cam.z)); g.restore();
}
function draw() {
  g.setTransform(D, 0, 0, D, 0, 0); g.globalAlpha = 1; g.fillStyle = V.ground; g.fillRect(0, 0, W, H);
  g.save(); camera(); V.under?.();
  for (const p of players) if (!V.front?.(p)) drawPlayer(p);
  V.middle?.();
  for (const p of players) if (V.front?.(p)) drawPlayer(p);
  V.above?.(); g.restore(); V.over?.();
}
let then = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(.034, (now - then) / 1000 || .016); then = now;
  let live = stepCam(dt);
  for (const p of players) if (p.shake > 0) { p.shake = Math.max(0, p.shake - dt * 2.6); live = true }
  if (V.step(dt)) live = true;
  if (live || dirty) { dirty = false; draw() }
}

/* ---------- chrome ---------- */
let hush = 0; const queue = [];
function banner(p, text) { // yours never waits behind someone else's
  queue[p.id ? 'push' : 'unshift']([p, text]); if (!p.id || !el('banner').classList.contains('in')) nextBanner();
}
function nextBanner() {
  const b = el('banner'), n = queue.shift(); if (!n) return;
  const [p, text] = n; b.firstElementChild.textContent = text; b.lastElementChild.hidden = !p.id;
  b.style.background = p.color; b.style.color = p.text; b.dataset.p = p.id; b.classList.add('in');
  clearTimeout(hush); hush = setTimeout(hideBanner, 4600);
}
function hideBanner() { el('banner').classList.remove('in'); clearTimeout(hush); hush = setTimeout(nextBanner, 450) }
const solids = () => [el('banner'), el('home'), el('ranks')].filter(e => e.id !== 'banner' || e.classList.contains('in')) // things falling bits land on
  .map(e => { const w = e.offsetWidth, h = e.offsetHeight, bar = e.id !== 'banner', o = bar ? el('bar') : null; return { x: bar ? o.offsetLeft + e.offsetLeft : e.offsetLeft, y: bar ? o.offsetTop + e.offsetTop : e.offsetTop, w, h } });
function sheet(open) {
  const s = el('sheet'); if (open) { el('list').innerHTML = V.list(ranking()); s.scrollTop = 0 }
  s.classList.toggle('in', open); el('veil').classList.toggle('in', open); s.inert = !open;
  if (open) el('shut').focus({ preventScroll: true });
}
el('home').onclick = () => flyTo(focusOn(players[0]));
el('ranks').onclick = () => sheet(true);
el('shut').onclick = el('veil').onclick = () => sheet(false);
el('banner').onclick = () => { flyTo(focusOn(players[+el('banner').dataset.p])); hideBanner() };
el('list').onclick = e => { const b = e.target.closest('[data-p]'); if (b) { sheet(false); flyTo(focusOn(players[+b.dataset.p])) } };

function use(id, n = N) {
  V = variants[id]; N = n; fits.clear(); queue.length = 0; el('banner').classList.remove('in'); sheet(false); fly = null; gliding = false;
  const s = document.documentElement.style; for (const [k, v] of Object.entries(V.css)) s.setProperty('--' + k, v);
  s.setProperty('--ground', V.ground); s.setProperty('--font', V.font + ',system-ui,sans-serif'); s.setProperty('--bold', V.bold); s.setProperty('--me', V.palette[0]);
  document.body.style.colorScheme = V.scheme;
  V.reset?.(); deal(); s.setProperty('--me-text', players[0].text);
  for (const b of document.querySelectorAll('#vs button')) b.setAttribute('aria-pressed', b.dataset.v === id);
  for (const b of document.querySelectorAll('#ns button')) b.setAttribute('aria-pressed', +b.dataset.n === N);
  cam.r = 0; Object.assign(cam, overview()); dirty = true;
  clearTimeout(use.t); use.t = setTimeout(() => { if (!ptr.size && !fly && Math.abs(cam.z - zMin()) < .01) flyTo(focusOn(players[0])) }, 1300); // show the table, then drop to your board
  Promise.all([V.weight, V.bold].map(w => document.fonts.load(`${w} 20px ${V.font}`))).then(() => { fits.clear(); dirty = true }).catch(() => { });
}
function size() {
  W = innerWidth; H = innerHeight; D = Math.min(3, devicePixelRatio || 1); cv.width = W * D; cv.height = H * D; dirty = true;
  if (V) { V.reset?.(); V.layout(players); if (cam.z < zMin() * 1.1) Object.assign(cam, overview()); else flyTo(focusOn(closest(cam.x, cam.y)), true) }
}
// Seats for the flat layouts: you get the one nearest the middle
function seats(ps, spots) { spots.sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y)); ps.forEach((p, i) => Object.assign(p, { r: 0 }, spots[i])) }

function boot() {
  el('vs').innerHTML = Object.values(variants).map(v => `<button data-v="${v.id}">${v.name}</button>`).join('');
  el('ns').innerHTML = [3, 4, 5].map(n => `<button data-n="${n}" aria-label="${n} by ${n}">${n}x${n}</button>`).join('');
  el('vs').onclick = e => { const v = e.target.dataset.v; if (v) { location.hash = v; if (V.id !== v) use(v) } };
  el('ns').onclick = e => { const n = +e.target.dataset.n; if (n) use(V.id, n) };
  addEventListener('hashchange', () => { const v = location.hash.slice(1); if (variants[v] && V.id !== v) use(v) });
  addEventListener('keydown', e => {
    if (e.key === 'Escape') return sheet(false);
    const k = Object.keys(variants), d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (d) location.hash = k[(k.indexOf(V.id) + d + k.length) % k.length];
  });
  size(); addEventListener('resize', size);
  use(variants[location.hash.slice(1)] ? location.hash.slice(1) : 'ink');
  requestAnimationFrame(frame);
}
