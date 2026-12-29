import { corners, S, spin, TAG } from '../model/seats.ts'

export const TAU = Math.PI * 2
export const REDUCED = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v)
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
/** The shortest way round to an angle. */
export const turn = (a: number) => { a = (a + Math.PI) % TAU; return a < 0 ? a + Math.PI : a - Math.PI }

type Spot = { x: number; y: number; r: number }
export type View = Spot & { z: number }
type Flight = { from: View; to: View; dr: number; k: number; ms: number; dip: number; settling: boolean }

/** Looks down on the table. Boards lie at any angle, and the closer you zoom the more the table turns to face you. */
export class Camera {
  x = 0; y = 0; z = 1; r = 0
  w = 0; h = 0; top = 0; bottom = 0
  area = { x0: -S / 2, x1: S / 2, y0: -S / 2, y1: S / 2 + TAG }
  vel = { x: 0, y: 0 }
  gliding = false
  flight: Flight | null = null
  boards: Spot[] = []

  setBoards(boards: Spot[]) {
    this.boards = boards
    if (!boards.length) return
    const c = boards.flatMap((b) => corners(b)), xs = c.map((q) => q.x), ys = c.map((q) => q.y)
    this.area = { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }
  }
  get mid() { return { x: this.w / 2, y: (this.top + this.h - this.bottom) / 2 } }
  toWorld(x: number, y: number) { const m = this.mid, p = spin((x - m.x) / this.z, (y - m.y) / this.z, this.r); return { x: p.x + this.x, y: p.y + this.y } }
  toScreen(x: number, y: number) { const m = this.mid, p = spin(x - this.x, y - this.y, -this.r); return { x: p.x * this.z + m.x, y: p.y * this.z + m.y } }
  /** Zoom at which one board fills the screen. */
  get close() { return Math.min((this.w - 28) / S, (this.h - this.top - this.bottom - 34) / (S + 50), 1.9) }
  get far() { const a = this.area; return Math.min((this.w - 16) / (a.x1 - a.x0), (this.h - this.top - this.bottom - 12) / (a.y1 - a.y0), this.close * 0.5) }
  get near() { return this.z > this.close * 0.55 }
  on(p: Spot): View { const d = spin(0, 20, p.r); return { x: p.x + d.x, y: p.y + d.y, z: this.close, r: p.r } }
  get everything(): View { const a = this.area; return { x: (a.x0 + a.x1) / 2, y: (a.y0 + a.y1) / 2, z: this.far, r: 0 } }
  nearest<T extends Spot>(boards: T[], x = this.x, y = this.y): T { return boards.reduce((a, p) => (Math.hypot(p.x - x, p.y - y) < Math.hypot(a.x - x, a.y - y) ? p : a)) }

  stop() { this.flight = null; this.gliding = false; this.vel = { x: 0, y: 0 } }
  jump(to: View) { this.stop(); Object.assign(this, to) }
  fly(to: View, settling = false) {
    if (REDUCED) return this.jump(to)
    this.stop()
    const from = { x: this.x, y: this.y, z: this.z, r: this.r }, dr = turn(to.r - this.r), d = (Math.hypot(to.x - this.x, to.y - this.y) * Math.min(this.z, to.z)) / Math.min(this.w, this.h)
    this.flight = { from, to, dr, k: 0, settling, ms: settling ? 400 + Math.abs(dr) * 60 : clamp(420 + d * 150 + Math.abs(dr) * 70, 420, 1050), dip: settling ? 0 : clamp((d - 1.1) * 0.2, 0, 0.45) }
  }
  pan(dx: number, dy: number) { const d = spin(dx / this.z, dy / this.z, this.r); this.x -= d.x; this.y -= d.y }
  /** Zooms while keeping one point of the table under your fingers, turning towards `board` on the way in. */
  zoomAt(world: { x: number; y: number }, x: number, y: number, z: number, board: Spot) {
    this.z = clamp(z, this.far * 0.75, this.close * 2.6)
    const lo = (this.far * 1.15) / this.close, k = clamp((this.z / this.close - lo) / (0.85 - lo), 0, 1)
    this.r = turn(board.r) * k * k * (3 - 2 * k)
    const m = this.mid, o = spin((x - m.x) / this.z, (y - m.y) / this.z, this.r)
    this.x = world.x - o.x; this.y = world.y - o.y
  }
  step(dt: number): boolean {
    const f = this.flight
    if (f) {
      const k = (f.k = Math.min(1, f.k + (dt * 1000) / f.ms)), e = f.settling ? 1 - (1 - k) ** 3 : k < 0.5 ? 4 * k ** 3 : 1 - (2 - 2 * k) ** 3 / 2
      this.x = lerp(f.from.x, f.to.x, e); this.y = lerp(f.from.y, f.to.y, e); this.r = f.from.r + f.dr * e
      this.z = Math.exp(lerp(Math.log(f.from.z), Math.log(f.to.z), e)) * (1 - f.dip * Math.sin(Math.PI * e))
      if (k === 1) this.flight = null
      return true
    }
    if (!this.gliding) return false
    const v = this.vel, a = this.area
    this.pan(v.x * dt, v.y * dt)
    const k = Math.exp(-dt * (this.x < a.x0 || this.x > a.x1 || this.y < a.y0 || this.y > a.y1 ? 14 : 4))
    v.x *= k; v.y *= k
    if (Math.hypot(v.x, v.y) < 14) { this.gliding = false; this.settle() }
    return true
  }
  settle() {
    if (!this.boards.length) return
    if (this.z < this.far * 1.15) return this.fly(this.everything, true)
    const p = this.nearest(this.boards)
    if (this.near && this.z < this.close * 1.35) return this.fly(this.on(p), true)
    const a = this.area, to = { x: clamp(this.x, a.x0 + 100, a.x1 - 100), y: clamp(this.y, a.y0 + 100, a.y1 - 100), z: Math.min(this.z, this.close * 2.6), r: this.near ? p.r : this.r }
    if (Math.abs(to.x - this.x) + Math.abs(to.y - this.y) > 1 || Math.abs(turn(to.r - this.r)) > 0.003 || to.z !== this.z) this.fly(to, true)
  }
  /** Letting go of a swipe. Up close it carries on to the board it was aimed at. */
  release(from: Spot | null) {
    const v = Math.hypot(this.vel.x, this.vel.y)
    if (this.near && this.z < this.close * 1.35 && this.boards.length) {
      let best = this.nearest(this.boards)
      if (v > 260 && from) {
        const d = spin(-this.vel.x / v, -this.vel.y / v, this.r)
        let top = Infinity
        for (const p of this.boards) {
          if (p === from) continue
          const x = p.x - from.x, y = p.y - from.y, q = Math.hypot(x, y), c = (x * d.x + y * d.y) / q
          if (c > 0.35 && q * (2.2 - c) < top) { top = q * (2.2 - c); best = p }
        }
      }
      return this.fly(this.on(best), true)
    }
    if (v > 60) this.gliding = true
    else this.settle()
  }
}
