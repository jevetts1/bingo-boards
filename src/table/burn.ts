import { between, dice, pick } from '../model/random.ts'
import { fromBoard, S, spin } from '../model/seats.ts'
import { clamp, lerp } from './camera.ts'
import { paintBoard, type Dust, type G2, type Piece } from './pieces.ts'

// A noise map, a rising threshold, and bands of flat colour along the edge of the hole.
const PAD = 44, U = 5, GW = Math.ceil((S + PAD * 2) / U), GH = Math.ceil((S + PAD * 2 + 20) / U)
const BANDS: [number, number[]][] = [[0.022, [255, 244, 190]], [0.05, [255, 196, 46]], [0.085, [255, 108, 36]], [0.12, [176, 38, 30]], [0.17, [42, 22, 24]]]
export const BURN_TIME = 1.75

function canvas(w: number, h: number) { const c = document.createElement('canvas'); c.width = Math.ceil(w); c.height = Math.ceil(h); return c }
/** Same seed, same burn, on every phone. */
export function burnMap(seed: number): Float32Array {
  const roll = dice(seed)
  const layer = (f: number) => {
    const w = Math.ceil(GW / f) + 2, l = Array.from({ length: w * (Math.ceil(GH / f) + 2) }, roll), s = (t: number) => t * t * (3 - 2 * t)
    return (x: number, y: number) => { const i = Math.floor(x / f), j = Math.floor(y / f), u = s(x / f - i), v = s(y / f - j); return lerp(lerp(l[j * w + i], l[j * w + i + 1], u), lerp(l[(j + 1) * w + i], l[(j + 1) * w + i + 1], u), v) }
  }
  const a = layer(16), b = layer(7), c = layer(3), ox = roll() < 0.5 ? 0 : GW, oy = between(roll, GH * 0.5, GH), out = new Float32Array(GW * GH)
  let lo = 9, hi = -9
  for (let i = 0; i < out.length; i++) { const x = i % GW, y = Math.floor(i / GW), v = a(x, y) * 0.55 + b(x, y) * 0.33 + c(x, y) * 0.14 + (Math.hypot(x - ox, y - oy) / GW) * 0.42; out[i] = v; lo = Math.min(lo, v); hi = Math.max(hi, v) }
  return out.map((v) => (v - lo) / (hi - lo))
}

export class Burn {
  t = 0
  private map: Float32Array; private q: number; private snap: HTMLCanvasElement; private out: HTMLCanvasElement; private hole = canvas(GW, GH); private edge = canvas(GW, GH)
  private p: Piece
  wait: number
  constructor(p: Piece, seed: number, wait: number, zoom: number, dpr: number) {
    this.p = p; this.wait = wait; this.map = burnMap(seed)
    this.q = clamp(zoom * dpr, 0.7, 3.2)
    this.snap = canvas((S + PAD * 2) * this.q, (S + PAD * 2 + 20) * this.q)
    this.out = canvas(this.snap.width, this.snap.height)
  }
  private get edgeAt() { return this.t * 1.18 - 0.17 }
  /** Photographs the board, so the photograph can burn. */
  light(zoom: number) { const g = this.snap.getContext('2d')!; g.scale(this.q, this.q); g.translate(PAD, PAD); paintBoard(g, this.p, zoom) }
  step(dt: number, up: { x: number; y: number }, dust: Dust[]) {
    this.t += dt / BURN_TIME
    for (let k = 0; k < 40 && dust.length < 420; k++) {
      const i = Math.floor(Math.random() * this.map.length), d = this.map[i] - this.edgeAt, x = (i % GW) * U - PAD, y = Math.floor(i / GW) * U - PAD
      if (d < 0 || d > 0.06 || x < 0 || x > S || y < 0 || y > S) continue
      const at = fromBoard(this.p, x, y), v = between(Math.random, 180, 620)
      dust.push({ x: at.x, y: at.y, vx: up.x * v + between(Math.random, -90, 90), vy: up.y * v + between(Math.random, -90, 90), r: between(Math.random, 3, 8), t: 0, life: between(Math.random, 0.5, 1.2), color: pick(['#ffc42e', '#ff6c24', '#fff4be']) })
    }
    return this.t >= 1
  }
  paint(g: G2) {
    const t = this.edgeAt, hx = this.hole.getContext('2d')!, ex = this.edge.getContext('2d')!, hi = hx.createImageData(GW, GH), ei = ex.createImageData(GW, GH)
    for (let i = 0; i < this.map.length; i++) {
      const d = this.map[i] - t
      if (d <= 0) { hi.data[i * 4 + 3] = 255; continue }
      const band = BANDS.find(([w]) => d < w)
      if (band) ei.data.set([...band[1], 255], i * 4)
    }
    hx.putImageData(hi, 0, 0); ex.putImageData(ei, 0, 0)
    const x = this.out.getContext('2d')!, w = GW * U * this.q, h = GH * U * this.q
    x.globalCompositeOperation = 'copy'; x.drawImage(this.snap, 0, 0); x.imageSmoothingEnabled = false
    x.globalCompositeOperation = 'source-atop'; x.drawImage(this.edge, 0, 0, w, h)
    x.globalCompositeOperation = 'destination-out'; x.drawImage(this.hole, 0, 0, w, h)
    g.drawImage(this.out, -PAD, -PAD, this.out.width / this.q, this.out.height / this.q)
  }
}
export const upwards = (cameraAngle: number) => spin(0, -1, cameraAngle)
