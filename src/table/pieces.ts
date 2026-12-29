import { INK, mix } from '../model/colors.ts'
import { fromBoard, S } from '../model/seats.ts'
import { stampImage } from '../model/stamps.ts'
import { clamp, lerp, REDUCED, TAU } from './camera.ts'

export type G2 = CanvasRenderingContext2D
export const FONT = '"Jersey 15"'
export const NOTE = 92

export type Cell = { text: string; on: boolean; free: boolean; angle: number; h: number; v: number; squash: number; sv: number; out: number; falling: boolean }
export type NoteSprite = {
  id: string; made: string; text: string; bits: string; color: string; stamp: string; by: string
  x: number; y: number; a: number; tx: number; ty: number; ta: number // where it is, and where everyone agreed it goes
  lift: number; h: number; hv: number; held: boolean; gone: number; vx: number; vy: number
}
export type Piece = {
  id: string; name: string; color: string; stamp: string; x: number; y: number; r: number; ticks: number
  cells: Cell[]; notes: NoteSprite[]; shake: number; h: number; hv: number; wait: number; gone: boolean; busy: boolean
  jolt: { x: number; y: number; a: number; s: number; vx: number; vy: number; va: number; vs: number }
}
export type Dust = { x: number; y: number; vx: number; vy: number; r: number; t: number; life: number; color: string }
export const still = () => ({ x: 0, y: 0, a: 0, s: 0, vx: 0, vy: 0, va: 0, vs: 0 })
const rnd = (a: number, b: number) => a + Math.random() * (b - a)

/* ---------- words ---------- */
const fits = new Map<string, { fs: number; lines: string[] }>()
export const forgetFits = () => fits.clear()
export function fit(g: G2, text: string, w: number, h: number, base: number) {
  const key = [text, w | 0, h | 0].join('|'), hit = fits.get(key)
  if (hit) return hit
  const words = text.split(' ')
  let fs = base, lines: string[] = []
  for (; ; fs *= 0.95) {
    g.font = `${fs}px ${FONT}`; lines = ['']
    for (const q of words) { const t = lines[lines.length - 1], j = t ? `${t} ${q}` : q; if (t && g.measureText(j).width > w) lines.push(q); else lines[lines.length - 1] = j }
    if ((Math.max(...lines.map((l) => g.measureText(l).width)) <= w && lines.length * fs * 0.9 <= h) || fs < 5) break
  }
  const out = { fs, lines }
  fits.set(key, out)
  return out
}
function words(g: G2, text: string, x: number, y: number, w: number, h: number, base: number) {
  const f = fit(g, text, w, h, base)
  g.font = `${f.fs}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'
  f.lines.forEach((l, i) => g.fillText(l, x, y + (i - (f.lines.length - 1) / 2) * f.fs * 0.9))
}
export function print(g: G2, stamp: string, color: string, x: number, y: number, size: number, a = 0) {
  g.save(); g.translate(x, y); g.rotate(a); g.drawImage(stampImage(stamp, color), -size / 2, -size / 2, size, size); g.restore()
}

/* ---------- drawing ---------- */
export function paintNote(g: G2, n: NoteSprite) {
  const k = (1 + n.lift * 0.12 + n.h * 0.8) * (1 - n.gone), s = NOTE
  g.save(); g.translate(n.x, n.y); g.rotate(n.a); g.scale(k, k)
  g.fillStyle = n.color; g.fillRect(-s / 2, -s / 2, s, s)
  g.fillStyle = mix(n.color, INK, 0.16); g.fillRect(-s / 2, -s / 2, s, 13)
  g.fillStyle = INK
  if (n.bits) g.drawImage(stampImage(n.bits, INK), -29, -27, 58, 58)
  else words(g, n.text, 0, -1, s - 12, s - 42, 23)
  g.drawImage(stampImage(n.stamp, INK), s / 2 - 21, s / 2 - 21, 16, 16)
  g.restore()
}
/** Origin at the board's top left corner. */
export function paintBoard(g: G2, p: Piece, zoom: number) {
  const n = Math.sqrt(p.cells.length), s = S / n, gap = Math.max(4, 1.3 / zoom), up: number[] = []
  const at = (i: number) => [((i % n) + 0.5) * s, (Math.floor(i / n) + 0.5) * s] as const
  g.fillStyle = '#ffffff'
  p.cells.forEach((_, i) => g.fillRect((i % n) * s + gap / 2, Math.floor(i / n) * s + gap / 2, s - gap, s - gap))
  const one = (i: number) => {
    const c = p.cells[i], [x, y] = at(i), k = c.on ? 1 + c.h * 0.95 : c.out
    g.save(); g.translate(x, y - c.h * s * 0.3); g.scale(k * (1 - c.squash * 0.5), k * (1 + c.squash * 0.5))
    print(g, p.stamp, p.color, 0, 0, s * 0.86, c.angle + (c.on ? c.h * 0.25 : (1 - c.out) * 1.2)); g.restore()
  }
  p.cells.forEach((c, i) => { if (c.on || c.out) { if (c.h > 0.35) up.push(i); else one(i) } })
  const alpha = clamp((s * zoom - 34) / 18, 0, 1) // words fade in once a square is big enough to read
  if (alpha) { g.globalAlpha = alpha; g.fillStyle = INK; p.cells.forEach((c, i) => words(g, c.text, ...at(i), s * 0.86, s * 0.84, (17.5 * s) / 75)); g.globalAlpha = 1 }
  up.forEach(one)
  const fs = clamp(16 / zoom, 23, 42), h = fs * 1.3, y = S + 8
  g.font = `${fs}px ${FONT}`; g.textAlign = 'left'; g.textBaseline = 'middle'
  const w = g.measureText(p.name).width, x = (S - w - h * 1.35) / 2
  g.fillStyle = INK; g.fillRect(x, y, w + h * 1.5, h)
  print(g, p.stamp, p.color, x + h * 0.6, y + h / 2, h * 0.68)
  g.fillStyle = '#ffffff'; g.fillText(p.name, x + h * 1.12, y + h * 0.5)
  p.notes.forEach((q) => paintNote(g, q))
}

/* ---------- movement ---------- */
export function pressStamp(p: Piece, i: number, on: boolean) {
  const c = p.cells[i]
  c.on = on; p.busy = true
  if (REDUCED) { c.h = c.out = 0; return }
  if (on) Object.assign(c, { h: 1.7, v: -3.5, falling: true, out: 0 })
  else Object.assign(c, { h: 0, v: 0, falling: false, out: 1 })
}
function thump(p: Piece, i: number, dust: Dust[]) { // the whole board takes the hit
  const n = Math.sqrt(p.cells.length), j = p.jolt, cx = (i % n) + 0.5, cy = Math.floor(i / n) + 0.5, dx = cx / n - 0.5, dy = cy / n - 0.5
  j.vs -= 1.5; j.va += dx * 1.5; j.vx += dx * 60; j.vy += dy * 60 + 40; p.cells[i].sv -= 9
  p.cells.forEach((o, k) => { if (k !== i && o.on && !o.h) { o.v = 2 / Math.hypot((i % n) - (k % n), Math.floor(i / n) - Math.floor(k / n)); o.h = 0.001 } })
  const at = fromBoard(p, (cx * S) / n, (cy * S) / n), s = (S / n) * 0.4
  for (let k = 0; k < 14; k++) { const a = (k / 14) * TAU + rnd(-0.2, 0.2), v = rnd(170, 420); dust.push({ x: at.x + Math.cos(a) * s, y: at.y + Math.sin(a) * s, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: rnd(3, 8), t: 0, life: rnd(0.25, 0.5), color: p.color }) }
}
export function stepPiece(p: Piece, dt: number, dust: Dust[]): boolean {
  let live = false
  if (p.shake > 0) { p.shake = Math.max(0, p.shake - dt * 2.6); live = true }
  if (p.wait > 0) { p.wait -= dt; live = true }
  else if (p.h > 0) { // landing on the table
    live = true; p.hv -= 13 * dt; p.h += p.hv * dt
    if (p.h <= 0) {
      p.jolt.vs += p.hv * 0.5; p.jolt.va += rnd(-0.8, 0.8); p.h = p.hv = 0
      for (let k = 0; k < 16; k++) { const at = fromBoard(p, rnd(0, S), k % 2 ? 0 : S); dust.push({ x: at.x, y: at.y, vx: (at.x - p.x) * rnd(0.6, 1.6), vy: (at.y - p.y) * rnd(0.6, 1.6), r: rnd(4, 9), t: 0, life: rnd(0.25, 0.5), color: '#ffffff' }) }
    }
  }
  const j = p.jolt
  let e = 0
  const spring = (q: 'x' | 'y' | 'a' | 's', v: 'vx' | 'vy' | 'va' | 'vs', k: number, c: number) => { j[v] += (-k * j[q] - c * j[v]) * dt; j[q] += j[v] * dt; e += Math.abs(j[q]) + Math.abs(j[v]) * 0.03 }
  spring('x', 'vx', 420, 19); spring('y', 'vy', 420, 19); spring('a', 'va', 380, 14); spring('s', 'vs', 520, 17)
  if (e > 0.02) live = true
  else p.jolt = still()
  if (p.busy) {
    live = true
    let stir = 0
    p.cells.forEach((c, i) => {
      if (c.out > 0) { c.out = Math.max(0, c.out - dt / 0.22); stir++ }
      if (c.h > 0 || c.v) {
        stir++; c.v -= 26 * dt; c.h += c.v * dt
        if (c.h <= 0) { const hit = -c.v; c.h = 0; if (c.falling) { c.falling = false; c.v = 0; thump(p, i, dust) } else { c.v = hit > 1.6 ? hit * 0.25 : 0; c.sv -= hit * 0.8 } }
      }
      c.sv += (-460 * c.squash - 17 * c.sv) * dt; c.squash += c.sv * dt
      if (Math.abs(c.squash) + Math.abs(c.sv) * 0.05 > 0.004) stir++
      else c.squash = c.sv = 0
    })
    if (!stir) p.busy = false
  }
  for (const n of p.notes) {
    if (n.h > 0) { live = true; n.hv -= 20 * dt; n.h += n.hv * dt; if (n.h <= 0) { n.h = 0; p.jolt.vs -= 0.5; p.jolt.va += (n.x / S - 0.5) * 0.8 } }
    const up = n.held ? 1 : 0
    if (Math.abs(n.lift - up) > 0.01) { n.lift = lerp(n.lift, up, 1 - Math.exp(-dt * 18)); live = true }
    if (n.gone) { live = true; n.gone = Math.min(1, n.gone + dt * 1.9); n.a += dt * 3; n.x += n.vx * dt; n.y += n.vy * dt }
    else if (!n.held && Math.abs(n.tx - n.x) + Math.abs(n.ty - n.y) + Math.abs(n.ta - n.a) * 50 > 0.05) { live = true; const k = 1 - Math.exp(-dt * 5); n.x = lerp(n.x, n.tx, k); n.y = lerp(n.y, n.ty, k); n.a = lerp(n.a, n.ta, k) }
  }
  p.notes = p.notes.filter((n) => n.gone < 1)
  return live
}
