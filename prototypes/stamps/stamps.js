'use strict';
// Stamps are 16 by 16 pixel drawings: 256 on/off values, tiny to store and send.
const TAU = Math.PI * 2, G = 16, INK = '#17141f';
const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const el = id => document.getElementById(id);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.random() * a.length | 0];
const mix = (hex, to, k) => '#' + [1, 3, 5].map(i => Math.round(lerp(parseInt(hex.slice(i, i + 2), 16), parseInt(to.slice(i, i + 2), 16), k)).toString(16).padStart(2, '0')).join('');

function raster(paint) { // a drawing in 0..16 space, sampled down to pixels
  const k = 8, c = document.createElement('canvas'); c.width = c.height = G * k; const x = c.getContext('2d', { willReadFrequently: true }); x.scale(k, k); paint(x);
  const d = x.getImageData(0, 0, G * k, G * k).data, out = new Uint8Array(G * G);
  for (let i = 0; i < G * G; i++) { let n = 0; for (let y = 0; y < k; y++) for (let q = 0; q < k; q++) n += d[(((i / G | 0) * k + y) * G * k + i % G * k + q) * 4 + 3] > 127; out[i] = n > k * k * .48 ? 1 : 0 }
  return out;
}
const shape = (pts, cut) => raster(x => { x.beginPath(); pts.forEach(([a, b]) => x.lineTo(a, b)); x.fill(); if (cut) { x.globalCompositeOperation = 'destination-out'; cut(x) } });
const dot = (x, a, b, r) => { x.beginPath(); x.arc(a, b, r, 0, TAU); x.fill() };
const STAMPS = {
  heart: raster(x => { dot(x, 4.6, 5.4, 4); dot(x, 11.4, 5.4, 4); x.beginPath(); x.moveTo(.9, 7); x.lineTo(15.1, 7); x.lineTo(8, 15.2); x.fill(); x.fillRect(4, 5, 8, 4) }),
  star: shape(Array.from({ length: 10 }, (_, i) => { const r = i % 2 ? 3.7 : 8.6, a = i / 10 * TAU; return [8 + Math.sin(a) * r, 8.7 - Math.cos(a) * r] })),
  bolt: shape([[9.5, 0], [2, 9], [7, 9], [5, 16], [14, 6], [9, 6], [12, 0]]),
  crown: shape([[1, 14], [1, 3], [4.6, 8], [8, 2], [11.4, 8], [15, 3], [15, 14]], x => x.fillRect(3, 11, 10, 1)),
  ghost: raster(x => { dot(x, 8, 7, 6.1); x.fillRect(2, 7, 12, 7); x.fillRect(2, 14, 2, 2); x.fillRect(6, 14, 4, 2); x.fillRect(12, 14, 2, 2); x.clearRect(5, 5, 2, 3); x.clearRect(9, 5, 2, 3) }),
  cat: raster(x => { x.fillRect(2, 5, 12, 9); x.fillRect(4, 14, 8, 1); x.beginPath(); x.moveTo(2, 6); x.lineTo(2, 1); x.lineTo(7, 5.5); x.fill(); x.beginPath(); x.moveTo(14, 6); x.lineTo(14, 1); x.lineTo(9, 5.5); x.fill(); x.clearRect(4, 8, 2, 2); x.clearRect(10, 8, 2, 2); x.clearRect(7, 11, 2, 1) }),
  fish: raster(x => { x.beginPath(); x.ellipse(9.5, 8, 6.2, 4.6, 0, 0, TAU); x.fill(); x.beginPath(); x.moveTo(5, 8); x.lineTo(0, 3); x.lineTo(0, 13); x.fill(); x.clearRect(11, 6, 2, 2) }),
  mushroom: raster(x => { x.beginPath(); x.arc(8, 8, 7.2, Math.PI, TAU); x.fill(); x.fillRect(1, 7, 14, 2); x.fillRect(5, 9, 6, 6); x.clearRect(4, 4, 2, 2); x.clearRect(9, 3, 3, 2) }),
  smile: raster(x => { dot(x, 8, 8, 7.8); x.clearRect(4, 4, 2, 3); x.clearRect(10, 4, 2, 3); x.clearRect(4, 9, 1, 1); x.clearRect(11, 9, 1, 1); x.clearRect(5, 10, 6, 2) }),
  moon: raster(x => { dot(x, 8, 8, 7.8); x.globalCompositeOperation = 'destination-out'; dot(x, 11.5, 6, 6.2) })
};

const tinted = new Map(); // drawing + colour -> canvas, cropped so any drawing fills the stamp
function stampImage(bits, color) {
  const key = color + bits.join(''); let c = tinted.get(key); if (c) return c;
  if (tinted.size > 300) tinted.clear();
  let x0 = G, y0 = G, x1 = -1, y1 = -1; bits.forEach((b, i) => { if (b) { const x = i % G, y = i / G | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y) } });
  c = document.createElement('canvas'); c.width = c.height = 256; tinted.set(key, c); if (x1 < 0) return c;
  const span = Math.max(x1 - x0 + 1, y1 - y0 + 1, 7), u = 256 / span, ox = (256 - (x1 - x0 + 1) * u) / 2, oy = (256 - (y1 - y0 + 1) * u) / 2, x = c.getContext('2d'); x.fillStyle = color;
  bits.forEach((b, i) => { if (b) { const a = Math.round(ox + (i % G - x0) * u), d = Math.round(oy + ((i / G | 0) - y0) * u); x.fillRect(a, d, Math.round(ox + (i % G - x0 + 1) * u) - a, Math.round(oy + ((i / G | 0) - y0 + 1) * u) - d) } });
  return c;
}
const stampUrl = (bits, color) => stampImage(bits, color).toDataURL();

// Finger drawing. First touch decides: an empty pixel starts drawing, a filled one starts erasing.
function makePad(cv, o) {
  const pad = { bits: new Uint8Array(G * G), mirror: false, fill: false, past: [] }, x = cv.getContext('2d'); let on = 1, at = null;
  cv.width = cv.height = G * 40;
  pad.draw = () => {
    const u = 40; x.fillStyle = o.paper(); x.fillRect(0, 0, cv.width, cv.height);
    x.fillStyle = o.lines(); for (let i = 1; i < G; i++) { const w = i === G / 2 && pad.mirror ? 7 : 2; x.fillRect(i * u - w / 2, 0, w, cv.height); x.fillRect(0, i * u - 1, cv.width, 2) }
    x.fillStyle = o.color(); pad.bits.forEach((b, i) => { if (b) x.fillRect(i % G * u, (i / G | 0) * u, u, u) });
  };
  const cell = e => { const r = cv.getBoundingClientRect(); return [clamp((e.clientX - r.left) / r.width * G | 0, 0, G - 1), clamp((e.clientY - r.top) / r.height * G | 0, 0, G - 1)] };
  const put = (a, b) => { pad.bits[b * G + a] = on; if (pad.mirror) pad.bits[b * G + G - 1 - a] = on };
  const flood = (a, b) => { const was = pad.bits[b * G + a], q = [[a, b]]; if (pad.mirror) q.push([G - 1 - a, b]); while (q.length) { const [x, y] = q.pop(); if (x < 0 || y < 0 || x >= G || y >= G || pad.bits[y * G + x] !== was) continue; pad.bits[y * G + x] = on; q.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]) } };
  cv.addEventListener('pointerdown', e => { e.preventDefault(); try { cv.setPointerCapture(e.pointerId) } catch { } pad.past.push(pad.bits.slice()); at = cell(e); on = pad.bits[at[1] * G + at[0]] ? 0 : 1; if (pad.fill) { flood(at[0], at[1]); at = null; pad.draw(); return o.change?.() } put(...at); pad.draw() });
  cv.addEventListener('pointermove', e => { if (!at) return; for (const q of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) { const to = cell(q), n = Math.max(Math.abs(to[0] - at[0]), Math.abs(to[1] - at[1])); for (let i = 1; i <= n; i++) put(Math.round(lerp(at[0], to[0], i / n)), Math.round(lerp(at[1], to[1], i / n))); at = to } pad.draw() });
  const stop = () => { if (at) { at = null; o.change?.() } }; cv.addEventListener('pointerup', stop); cv.addEventListener('pointercancel', stop);
  pad.set = b => { pad.past.push(pad.bits.slice()); pad.bits = b.slice(); pad.draw(); o.change?.() };
  pad.undo = () => { if (pad.past.length) { pad.bits = pad.past.pop(); pad.draw(); o.change?.() } };
  pad.empty = () => !pad.bits.includes(1);
  return pad;
}
