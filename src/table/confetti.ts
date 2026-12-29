import { INK, mix } from '../model/colors.ts'
import { between, dice, hash, pick, type Dice } from '../model/random.ts'
import type { G2 } from './pieces.ts'

type Scrap = { x: number; y: number; vx: number; vy: number; w: number; h: number; a: number; va: number; f: number; vf: number; sway: number; color: string; back: string }

export class Confetti {
  private bits: Scrap[] = []
  get busy() { return this.bits.length > 0 }
  private add(roll: Dice, x: number, y: number, vx: number, vy: number, main: string, all: string[]) {
    const color = roll() < 0.5 ? main : roll() < 0.3 ? '#ffffff' : pick(all, roll)
    this.bits.push({ x, y, vx, vy, w: between(roll, 7, 13), h: between(roll, 10, 20), a: roll() * 6.28, va: between(roll, -5, 5), f: roll() * 6.28, vf: between(roll, 5, 13), sway: between(roll, 20, 70), color, back: mix(color, INK, 0.25) })
  }
  /** Two cannons, from the bottom corners. */
  cannons(seed: string, n: number, w: number, h: number, main: string, all: string[]) {
    const roll = dice(hash(seed)), top = Math.min(h * 2.9, 2600)
    for (let i = 0; i < n; i++) { const left = i % 2 === 0, a = between(roll, 0.95, 1.45), v = between(roll, 0.55, 1) * top; this.add(roll, left ? -10 : w + 10, h * 0.92, Math.cos(a) * v * (left ? 1 : -1), -Math.sin(a) * v, main, all) }
  }
  burst(seed: string, n: number, x: number, y: number, main: string, all: string[]) {
    const roll = dice(hash(seed))
    for (let i = 0; i < n; i++) { const a = roll() * 6.28, v = between(roll, 200, 900); this.add(roll, x, y, Math.cos(a) * v, Math.sin(a) * v - 400, main, all) }
  }
  rain(seed: string, n: number, w: number, main: string, all: string[]) {
    const roll = dice(hash(seed))
    for (let i = 0; i < n; i++) this.add(roll, roll() * w, -between(roll, 0, 140), between(roll, -80, 80), between(roll, 80, 420), main, all)
  }
  step(dt: number, floor: number) {
    for (const b of this.bits) { b.vy += 1150 * dt; const k = Math.exp(-dt * 2.3); b.vx *= k; b.vy *= k; b.f += b.vf * dt; b.a += b.va * dt; b.x += (b.vx + Math.sin(b.f * 0.5) * b.sway) * dt; b.y += b.vy * dt }
    if (this.bits.length) this.bits = this.bits.filter((b) => b.y < floor + 30)
    return this.busy
  }
  paint(g: G2) {
    for (const b of this.bits) { const c = Math.cos(b.f); g.save(); g.translate(b.x, b.y); g.rotate(b.a); g.scale(1, Math.max(0.08, Math.abs(c))); g.fillStyle = c > 0 ? b.color : b.back; g.fillRect(-b.w / 2, -b.h / 2, b.w, b.h); g.restore() }
  }
}
