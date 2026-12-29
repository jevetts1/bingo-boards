'use strict';
// Confetti for bingo. For a full house, everyone else's boards burn away.
let paper = [], ground = '#2456a6', dim = 0, dimTo = 0; const show = { on: false, hands: false, id: 0 };
const CHAR = '#4a1710';
function scrap(x, y, vx, vy, color) { paper.push({ x, y, vx, vy, w: rnd(7, 13), h: rnd(10, 20), a: rnd(0, TAU), va: rnd(-5, 5), f: rnd(0, TAU), vf: rnd(5, 13), sway: rnd(20, 70), color, back: mix(color, INK, .25) }) }
const hues = p => Math.random() < .5 ? p.color : Math.random() < .3 ? '#ffffff' : pick(players).color;
function confetti(p, big) {
  if (RM) return;
  if (p === me) for (let i = 0; i < (big ? 170 : 60); i++) { const left = i % 2, a = rnd(.95, 1.45), v = rnd(.55, 1) * Math.min(H * 2.9, 2600); scrap(left ? -10 : W + 10, H * .92, Math.cos(a) * v * (left ? 1 : -1), -Math.sin(a) * v, hues(p)) }
  else { const c = toScreen(p.x, p.y), seen = c.x > 0 && c.x < W && c.y > TOP && c.y < H; for (let i = 0; i < 56; i++) { const a = rnd(0, TAU), v = rnd(200, 900); seen ? scrap(c.x, c.y, Math.cos(a) * v, Math.sin(a) * v - 400, hues(p)) : scrap(rnd(0, W), TOP - rnd(0, 160), rnd(-60, 60), rnd(60, 260), hues(p)) } }
}
function stepShow(dt) {
  let live = false;
  if (paper.length) { live = true; for (const b of paper) { b.vy += 1150 * dt; const k = Math.exp(-dt * 2.3); b.vx *= k; b.vy *= k; b.f += b.vf * dt; b.a += b.va * dt; b.x += (b.vx + Math.sin(b.f * .5) * b.sway) * dt; b.y += b.vy * dt } paper = paper.filter(b => b.y < H + 30) }
  if (Math.abs(dim - dimTo) > .004) { dim = lerp(dim, dimTo, 1 - Math.exp(-dt * 5)); live = true }
  for (const p of players) if (p.burn) { live = true; const b = p.burn; if (b.wait > 0) { b.wait -= dt; if (b.wait <= 0) light(p); continue } b.t += dt / 1.75; embers(p); if (b.t >= 1) { p.burn = null; p.gone = true } }
  return live;
}
function drawPaper() { for (const b of paper) { const c = Math.cos(b.f); g.save(); g.translate(b.x, b.y); g.rotate(b.a); g.scale(1, Math.max(.08, Math.abs(c))); g.fillStyle = c > 0 ? b.color : b.back; g.fillRect(-b.w / 2, -b.h / 2, b.w, b.h); g.restore() } }

/* Burning: a noise map, a rising threshold, and bands of flat colour along the edge of the hole. */
const PAD = 44, U = 5, GW = Math.ceil((S + PAD * 2) / U), GH = Math.ceil((S + PAD * 2 + 20) / U);
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.ceil(w); c.height = Math.ceil(h); return c };
function noise() {
  const layer = f => { const w = Math.ceil(GW / f) + 2, l = Array.from({ length: w * (Math.ceil(GH / f) + 2) }, Math.random), s = t => t * t * (3 - 2 * t); return (x, y) => { const a = x / f, b = y / f, i = a | 0, j = b | 0, u = s(a - i), v = s(b - j); return lerp(lerp(l[j * w + i], l[j * w + i + 1], u), lerp(l[(j + 1) * w + i], l[(j + 1) * w + i + 1], u), v) } };
  const a = layer(16), b = layer(7), c = layer(3), ox = Math.random() < .5 ? 0 : GW, oy = rnd(GH * .5, GH), out = new Float32Array(GW * GH); let lo = 9, hi = -9;
  for (let i = 0; i < out.length; i++) { const x = i % GW, y = i / GW | 0; out[i] = a(x, y) * .55 + b(x, y) * .33 + c(x, y) * .14 + Math.hypot(x - ox, y - oy) / GW * .42; lo = Math.min(lo, out[i]); hi = Math.max(hi, out[i]) }
  return out.map(v => (v - lo) / (hi - lo));
}
const BANDS = [[.022, [255, 244, 190]], [.05, [255, 196, 46]], [.085, [255, 108, 36]], [.12, [176, 38, 30]], [.17, [42, 22, 24]]];
function light(p) { // photograph the board, then burn the photograph
  const b = p.burn, q = clamp(cam.z * D, .7, 3.2); b.q = q; b.t = 0; b.map = noise(); b.snap = canvas((S + PAD * 2) * q, (S + PAD * 2 + 20) * q); b.out = canvas(b.snap.width, b.snap.height); b.hole = canvas(GW, GH); b.edge = canvas(GW, GH);
  g = b.snap.getContext('2d'); g.scale(q, q); g.translate(PAD, PAD); paintBoard(p, wordsAlpha(), tagSize()); g = screenG;
}
function drawBurn(p) {
  const b = p.burn, t = b.t * 1.18 - .17, hx = b.hole.getContext('2d'), ex = b.edge.getContext('2d'), hi = hx.createImageData(GW, GH), ei = ex.createImageData(GW, GH);
  for (let i = 0; i < b.map.length; i++) { const d = b.map[i] - t; if (d <= 0) { hi.data[i * 4 + 3] = 255; continue } for (const [w, c] of BANDS) if (d < w) { ei.data[i * 4] = c[0]; ei.data[i * 4 + 1] = c[1]; ei.data[i * 4 + 2] = c[2]; ei.data[i * 4 + 3] = 255; break } }
  hx.putImageData(hi, 0, 0); ex.putImageData(ei, 0, 0);
  const o = b.out, x = o.getContext('2d'), w = GW * U * b.q, h = GH * U * b.q; x.globalCompositeOperation = 'copy'; x.drawImage(b.snap, 0, 0); x.imageSmoothingEnabled = false;
  x.globalCompositeOperation = 'source-atop'; x.drawImage(b.edge, 0, 0, w, h); x.globalCompositeOperation = 'destination-out'; x.drawImage(b.hole, 0, 0, w, h);
  g.drawImage(o, -PAD, -PAD, o.width / b.q, o.height / b.q);
}
function embers(p) {
  const b = p.burn, t = b.t * 1.18 - .17; if (dust.length > 420) return; const up = spin(0, -1, cam.r);
  for (let k = 0; k < 40; k++) { const i = Math.random() * b.map.length | 0, d = b.map[i] - t; if (d < 0 || d > .06) continue; const x = i % GW * U - PAD, y = (i / GW | 0) * U - PAD; if (x < 0 || x > S || y < 0 || y > S) continue; const at = fromBoard(p, x, y), v = rnd(180, 620); dust.push({ x: at.x, y: at.y, vx: up.x * v + rnd(-90, 90), vy: up.y * v + rnd(-90, 90), r: rnd(3, 8), t: 0, life: rnd(.5, 1.2), color: pick(['#ffc42e', '#ff6c24', '#fff4be']) }) }
}
const pause = ms => new Promise(r => setTimeout(r, ms));
async function fullHouse(w) {
  if (show.on) return; const run = ++show.id, off = () => run !== show.id || !playing; show.on = true; show.hands = false; for (const n of ['scores', 'noteBox', 'veil']) el(n).hidden = true;
  const rest = players.filter(p => p !== w).sort((a, b) => Math.hypot(a.x - w.x, a.y - w.y) - Math.hypot(b.x - w.x, b.y - w.y));
  banner(w, `${w.name} got a full house`, 9000);
  if (RM) { await pause(2500); show.on = false; return }
  if (w === me) { flyTo(overview()); await pause(1000) } else await pause(500); if (off()) return;
  dimTo = 1; rest.forEach((p, i) => p.burn = { wait: p === me && w !== me ? .01 : .15 + i * .16, t: 0 }); dirty = true;
  await pause(w === me ? 3000 : 2300); if (off()) return;
  if (!show.hands) flyTo(focusOn(w)); await pause(750); if (off()) return;
  for (let k = 0; k < 5; k++) { for (let i = 0; i < 44; i++) scrap(rnd(0, W), TOP - rnd(0, 120), rnd(-80, 80), rnd(80, 420), hues(w)); dirty = true; await pause(420); if (off()) return }
  await pause(1500); if (off()) return; dimTo = 0; if (!show.hands && w !== me) flyTo(overview()); await pause(300); if (off()) return; // everyone gets their board back
  rest.forEach((p, i) => drop(p, i * .1)); await pause(1700); if (off()) return; if (!show.hands) flyTo(focusOn(me)); show.on = false;
}
function drop(p, wait) { Object.assign(p, { gone: false, burn: null, wait: wait + .001, h: RM ? 0 : 1.6, hv: 0 }); dirty = true }
function stopShow() { show.id++; show.on = false; dimTo = dim = 0; paper = []; dust = []; for (const p of players) Object.assign(p, { gone: false, burn: null, h: 0, wait: 0 }) }
