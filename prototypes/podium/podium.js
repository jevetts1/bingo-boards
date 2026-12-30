'use strict';
{
const $ = id => document.getElementById(id), CREAM = '#c9c3b8', DARK = '#4a1710', YELLOW = '#ffd531', TILE = 13;
const VERSIONS = ['Tiles', 'Stage', 'Crowd'], COUNTS = [2, 3, 6, 10];
const NAMES = ['Priya', 'Sam', 'Tom', 'Bea', 'Maximilianous', 'Jo', 'Ade', 'Kit', 'Noor', 'Lou'];
const COLOR = ['#ffd531', '#ec78f2', '#22c9b7', '#ff5f45', '#7d9dff', '#b9e02f', '#ff9c33', '#5cc4ff', '#ff93bb', '#3ecb72'];
const ART = ['ghost', 'star', 'cat', 'moon', 'heart', 'fish', 'smile', 'bolt', 'mushroom', 'crown'];
const SCORES = [['full', 3, 1, 1, '9', '8', '6', '5', '3', '1'], ['full', 'full', 5, 4, 2, 2, 1, '7', '6', '4'], [2, 1, '9', '8', '8', '7', '5', '4', '2', '0']]; // numbers are bingos, text is squares
const label = s => s === 'full' ? ['Full', 'house'] : typeof s === 'number' ? [`${s}`, s === 1 ? 'bingo' : 'bingos'] : [s, s === '1' ? 'square' : 'squares'];
let version = Math.max(0, VERSIONS.findIndex(v => '#' + v.toLowerCase() === location.hash)), count = 10, scores = 0;
let people = [], start = 0, last = 0, W = 0, H = 0, bits = [], fired = new Set(), hops = new Map();
const canvas = $('c'), g = canvas.getContext('2d'), dpr = Math.min(3, devicePixelRatio || 1);

const out = p => 1 - (1 - clamp(p, 0, 1)) ** 3, back = p => { p = clamp(p, 0, 1) - 1; return 1 + 2.6 * p ** 3 + 1.6 * p ** 2 };
const seed = n => { let a = n * 9301 + 49297; return () => (a = (a * 1664525 + 1013904223) >>> 0) / 4294967296 };
const say = (t, x, y, size, max, color, mid = true) => { g.font = `${size}px "Jersey 15"`; const w = g.measureText(t).width; if (w > max) g.font = `${size * max / w}px "Jersey 15"`; g.fillStyle = color; g.textAlign = mid ? 'center' : 'left'; g.textBaseline = 'middle'; g.fillText(t, x, y) };

/* ---------- who goes where, and when ---------- */
function reset() {
  people = NAMES.slice(0, count).map((name, i) => ({ name, color: COLOR[i], art: STAMPS[ART[i]], score: SCORES[scores][i], place: i, r: seed(i + 3) }));
  const up = Math.min(3, count); // third first, then second, then a pause before the winner
  people.slice(0, up).forEach((p, i) => { const turn = up - 1 - i; p.rise = 0.5 + turn * 1.55 + (i === 0 && up > 1 ? 0.75 : 0); p.land = p.rise + 1.05 });
  bits = []; fired.clear(); hops.clear(); start = performance.now() - (RM ? 60000 : 0);
  document.documentElement.style.setProperty('--me', COLOR[1]); document.documentElement.style.setProperty('--text', version === 1 ? '#fff' : INK);
  document.body.style.background = version === 1 ? DARK : CREAM; document.body.classList.remove('away'); document.body.classList.toggle('dark', version > 0); $('boards').textContent = 'See the boards';
  const rest = version === 2 ? [] : people.slice(3); $('rest').className = ''; $('rest').hidden = !rest.length; $('rest').style.display = rest.length ? '' : 'none';
  $('rest').innerHTML = rest.map((p, i) => `<li style="transition-delay:${i * 70}ms"><img alt="" src="${stampImage(p.art, p.color).toDataURL()}"><span>${p.name}</span><b>${label(p.score).join(' ')}</b></li>`).join('');
  $('said').textContent = people.slice(0, up).map((p, i) => `${['First', 'Second', 'Third'][i]}: ${p.name}, ${label(p.score).join(' ')}`).join('. ');
  $('proto').innerHTML = VERSIONS.map((v, i) => `<button data-v="${i}" aria-pressed="${i === version}">${v}</button>`).join('') + `<button data-n>${count} players</button><button data-s>Scores ${scores + 1}</button>`;
  size();
}
function size() {
  W = canvas.clientWidth; H = canvas.clientHeight; canvas.width = W * dpr; canvas.height = H * dpr;
  const foot = $('foot').offsetHeight, crowd = version === 2 ? Math.ceil(Math.max(0, count - 3) / 5) * 82 : 0, wide = clamp((W - 36) / 3, 90, 128), floor = H - foot - crowd - 4;
  const art = clamp(floor * 0.2, 62, 98), tall = clamp(floor - 66 - art - 66, 120, 292), hs = [1, 0.72, 0.5];
  people.forEach((p, i) => { if (i > 2) return; p.w = wide - (version ? 6 : 0); p.x = W / 2 + (count === 2 ? [-0.5, 0.5][i] : [0, -1, 1][i]) * wide; p.h = Math.max(92, tall * hs[i]); p.floor = floor; p.size = art * [1.12, 0.96, 0.88][i] });
  const row = people.slice(3); row.forEach((p, i) => { const line = Math.floor(i / 5), n = Math.min(5, row.length - line * 5), step = Math.min(86, (Math.min(W, 460) - 20) / n); p.x = W / 2 + (i % 5 - (n - 1) / 2) * step; p.y = floor + 42 + line * 82; p.step = step });
}

/* ---------- confetti and dust ---------- */
const colors = () => people.map(p => p.color).concat('#ffffff');
function cannons(n) { for (let i = 0; i < n; i++) { const s = i % 2 ? 1 : -1; bits.push({ x: s < 0 ? -10 : W + 10, y: H * 0.72, vx: -s * rnd(120, 620), vy: rnd(-1150, -480), a: rnd(0, TAU), va: rnd(-9, 9), t: rnd(0, TAU), w: rnd(6, 13), h: rnd(5, 9), c: pick(colors()), drag: rnd(0.985, 0.993) }) } }
function puff(x, y, c, n, v) { for (let i = 0; i < n; i++) bits.push({ x: x + rnd(-40, 40), y, vx: rnd(-v, v), vy: rnd(-v, -20), a: 0, va: 0, t: 0, w: rnd(4, 9), h: 0, c, drag: 0.96, dust: rnd(0.35, 0.7) }) }
function moveBits(dt) {
  for (const b of bits) { b.vy += (b.dust ? 500 : 820) * dt; b.vx *= b.drag; b.vy *= b.drag; b.x += b.vx * dt; b.y += b.vy * dt; b.a += b.va * dt; b.t += 7 * dt; if (b.dust) b.dust -= dt }
  bits = bits.filter(b => b.y < H + 30 && !(b.dust <= 0) && !(b.dust === undefined && b.y < -900));
}
function drawBits(dust) { for (const b of bits) { if (!!b.h === dust) continue; g.save(); g.translate(b.x, b.y); g.rotate(b.a); g.fillStyle = Math.cos(b.t) < 0 && b.h ? mix(b.c, INK, 0.22) : b.c; const h = b.h ? b.h * Math.max(0.15, Math.abs(Math.cos(b.t))) : b.w; g.fillRect(-b.w / 2, -h / 2, b.w, h); g.restore() } }
const once = (key, when, t, run) => { if (t >= when && !fired.has(key)) { fired.add(key); if (!RM) run() } };

/* ---------- pieces ---------- */
function person(p, x, feet, size, t, landed) { // a stamp standing on something, squashing when it lands
  const since = t - landed; if (since < -0.34) return;
  let y = 0, s = 0, tilt = 0;
  if (since < 0) { const q = 1 + since / 0.34; y = -(1 - q * q) * (feet + size); s = -0.14; tilt = (1 - q) * 0.3 }
  else {
    s = Math.exp(-6.5 * since) * Math.cos(24 * since) * 0.34;
    const hop = hops.get(p) ?? -9, own = t - hop, beat = p.place === 0 ? 1.15 : version === 2 && p.place > 2 ? 0.55 + (p.place % 3) * 0.09 : 0, k = own < 0.5 ? own / 0.5 : !RM && beat && since > 1 ? ((since - 1 + p.place * 0.21) % beat) / Math.min(beat, 0.5) : 1;
    if (k < 1) { y = -Math.sin(k * Math.PI) * size * (own < 0.5 ? 0.6 : 0.26); s += k < 0.12 ? 0.1 : k > 0.88 ? 0.12 : -0.05; if (own < 0.5) tilt = k * TAU }
  }
  g.save(); g.translate(x, feet + y - size / 2); g.rotate(tilt); g.translate(0, size / 2); g.scale(1 + s * 0.7, 1 - s); g.drawImage(stampImage(p.art, version === 2 && p.place === 0 && since > 0 ? INK : p.color), -size / 2, -size, size, size); g.restore(); // black on your own colour, like the banners
  return y;
}
function crown(x, y, size) { const at = (c, dx, dy) => g.drawImage(stampImage(STAMPS.crown, c), x - size / 2 + dx, y - size + dy, size, size); for (const [a, b] of [[-2, 0], [2, 0], [0, -2], [0, 2], [-2, -2], [2, 2], [2, -2], [-2, 2]]) at(INK, a, b); at(YELLOW, 0, 0) }
function plate(p, x, top, h, t, face) { // name on a dark strip, score underneath
  const since = t - p.land; if (since < 0) return;
  g.save(); g.beginPath(); g.rect(x - p.w / 2, top, p.w, h); g.clip();
  g.fillStyle = INK; g.fillRect(x - p.w / 2, top, p.w, 32); say(p.name, x, top + 17, 25, p.w - 14, '#fff');
  const q = clamp((since - 0.22) / 0.16, 0, 1); if (q > 0) { const [a, b] = label(p.score), full = p.score === 'full', room = h - 32, big = Math.min(full ? 42 : 62, room * 0.5), small = Math.min(full ? 42 : 28, room * 0.36), k = 1.7 - 0.7 * q; g.translate(x, top + 32 + Math.min(room / 2, 58)); g.scale(k, k); g.globalAlpha = q; say(a, 0, -small * 0.52, big, p.w - 14, face); say(b, 0, big * 0.42, small, p.w - 14, face) }
  g.restore();
}

/* ---------- three ways to stand on something ---------- */
function tiles(p, t) { // a tower of bingo squares, dropped one at a time, that takes your colour when you land on it
  const n = 3, u = p.w / n, rows = Math.max(3, Math.round(p.h / u)), all = rows * n, h = rows * u, top = p.floor - h, since = t - p.land, roll = seed(p.place + 11);
  for (let i = 0; i < all; i++) {
    const r = Math.floor(i / n), c = i % n, at = p.rise + (i / all) * 0.62 + roll() * 0.05, q = (t - at) / 0.2; if (q <= 0) continue;
    const y = p.floor - (r + 1) * u - (q < 1 ? (1 - q * q) * 260 : Math.abs(Math.sin(clamp((q - 1) * 2.2, 0, 1) * Math.PI)) * 5), hit = since * 900 > (rows - 1 - r) * u + Math.abs(c - 1) * u * 0.6;
    g.fillStyle = since > 0 && hit ? p.color : '#ffffff'; g.fillRect(p.x - p.w / 2 + c * u + 1.5, y + 1.5, u - 3, u - 3);
  }
  plate(p, p.x, top + 1.5, h, t, INK); return top;
}
function block(p, t) { // rises out of the floor
  const k = back((t - p.rise) / 0.62), h = p.h * k; if (t < p.rise) return p.floor;
  const since = t - p.land, dip = since > 0 ? Math.exp(-8 * since) * Math.sin(26 * since) * 7 : 0, top = p.floor - h + dip;
  g.save(); g.beginPath(); g.rect(0, 0, W, p.floor); g.clip(); g.fillStyle = version === 2 ? '#ffffff' : p.color; g.fillRect(p.x - p.w / 2, top, p.w, h + 20); plate(p, p.x, top, h, t, INK); g.restore(); return top;
}
function lights(t) {
  const up = people.slice(0, 3), who = [...up].reverse().find(p => t < p.land + 0.55) ?? up[0], prev = up[who.place + 1], k = out((t - who.rise + 0.35) / 0.5), won = t > up[0].land;
  const sweep = Math.sin(t * 1.9) * W * 0.36, from = prev ? prev.x - W / 2 : sweep, tx = W / 2 + lerp(from, who.x - W / 2, k), floor = up[0].floor;
  const suspense = who.place === 0 && t < who.land - 0.3 && k > 0.9 ? Math.sin(t * 13) * 16 : 0;
  g.fillStyle = won ? '#8a3a22' : '#6d2817';
  for (const s of [-1, 1]) { const top = W / 2 + s * W * 0.42, at = tx + suspense * s, wide = won ? 86 : 62; g.beginPath(); g.moveTo(top - 9, 0); g.lineTo(top + 9, 0); g.lineTo(at + wide, floor); g.lineTo(at - wide, floor); g.fill() }
  g.fillStyle = '#2c0d09'; g.fillRect(0, floor, W, H - floor);
  const roll = seed(77); for (let i = 0; i < 26; i++) { const x = roll() * W, v = 24 + roll() * 46, y = floor - ((t * v + roll() * floor) % floor), s = 2 + roll() * 4; g.fillStyle = roll() < 0.5 ? '#ff7a2b' : '#ffc533'; g.fillRect(x + Math.sin(t * 2 + i) * 6, y, s, s) }
}
function flood(t) { // the winner's colour spreads through the room in squares
  const p = people[0], r = (t - p.land) * 1150; if (r <= 0) return;
  const u = 26, cx = p.x, cy = p.floor - p.h; g.fillStyle = mix(p.color, '#ffffff', 0.25); if (r > Math.hypot(W, H) + 60) return g.fillRect(0, 0, W, H);
  for (let y = 0; y < H; y += u) for (let x = 0; x < W; x += u) if (Math.hypot(x + u / 2 - cx, y + u / 2 - cy) + ((x * 7 + y * 13) % 29) < r) g.fillRect(x, y, u + 0.5, u + 0.5);
}

/* ---------- every frame ---------- */
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.034, (now - last) / 1000 || 0.016), t = (now - start) / 1000, up = people.slice(0, 3); last = now;
  if (document.body.classList.contains('away')) return;
  moveBits(dt);
  const hit = RM ? 0 : up.reduce((s, p) => { const q = t - p.land; return q > 0 && q < 1 ? s + Math.exp(-9 * q) * Math.sin(46 * q) * (p.place ? 5 : 13) : s }, 0);
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = version === 1 ? DARK : CREAM; g.fillRect(0, 0, W, H);
  if (version === 1) lights(t); if (version === 2) flood(t);
  g.translate(0, hit);
  if (version === 2) { g.fillStyle = INK; g.fillRect(0, up[0].floor, W, H) }
  drawBits(true);
  for (const p of [...up].reverse()) {
    const top = version ? block(p, t) : tiles(p, t), y = person(p, p.x, top, p.size, t, p.land); p.top = top;
    if (p.place === 0 && t > p.land + 0.55) { const q = clamp((t - p.land - 0.55) / 0.22, 0, 1); crown(p.x, top - p.size - 1 + (y || 0) - (1 - q * q) * 190, 38) }
    once('l' + p.place, p.land, t, () => { puff(p.x, top, version === 1 ? '#d9b08c' : '#ffffff', p.place ? 14 : 30, p.place ? 210 : 330); navigator.vibrate?.(p.place ? 15 : 45) });
  }
  if (version === 2) for (const p of people.slice(3)) { const at = up[0].land + 0.5 + (p.place - 3) * 0.08, since = t - at; if (since < 0) continue; person(p, p.x, p.y, 40, t, at); say(p.name, p.x, p.y + 11, 17, p.step - 6, '#fff'); say(label(p.score).join(' '), p.x, p.y + 27, 15, p.step - 6, '#b9b4c6') }
  drawBits(false);
  const win = up[0].land; once('c1', win, t, () => cannons(170)); once('c2', win + 0.9, t, () => cannons(90)); once('rest', win + 0.8, t, () => {}); if (t > win + 0.8) $('rest').className = 'in';
  if (!RM && t > win + 2 && t < win + 14 && Math.random() < dt * 14) bits.push({ x: rnd(0, W), y: -10, vx: rnd(-30, 30), vy: rnd(20, 90), a: 0, va: rnd(-4, 4), t: rnd(0, 6), w: rnd(6, 11), h: rnd(5, 8), c: pick(colors()), drag: 0.975 });
}
$('proto').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.v) { version = +b.dataset.v; history.replaceState(null, '', '#' + VERSIONS[version].toLowerCase()) } else if ('n' in b.dataset) count = COUNTS[(COUNTS.indexOf(count) + 1) % COUNTS.length]; else scores = (scores + 1) % SCORES.length; reset() };
$('again').onclick = reset;
$('boards').onclick = () => { const away = document.body.classList.toggle('away'); $('boards').textContent = away ? 'Final leaderboard' : 'See the boards' };
canvas.onpointerdown = e => { const r = canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, t = (performance.now() - start) / 1000; const p = people.find(p => p.place < 3 ? t > p.land + 0.4 && Math.abs(x - p.x) < p.w / 2 && y > p.top - p.size - 30 && y < p.floor : version === 2 && Math.abs(x - p.x) < 34 && y > p.y - 46 && y < p.y + 34); if (p && !RM) { hops.set(p, t); puff(x, y, p.color, 16, 260) } };
new ResizeObserver(size).observe(canvas);
window.podium = { at: s => { start = performance.now() - s * 1000 } };
reset(); requestAnimationFrame(frame);
}
