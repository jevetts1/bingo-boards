import { CREAM, INK } from '../model/colors.ts'
import { dice, hash } from '../model/random.ts'
import { stampBox, stampImage } from '../model/stamps.ts'
import { REDUCED } from './camera.ts'
import { Confetti } from './confetti.ts'
import { FONT, type Dust, type G2 } from './pieces.ts'

export type Finisher = { id: string; name: string; color: string; stamp: string; score: [string, string] }
type Step = Finisher & { place: number; rise: number; land: number; hop: number; x: number; w: number; h: number; rows: number; size: number; top: number }
const CROWN = '0000000000000180418263c677ee77ee7ffe7ffe7ffe60067ffe7ffe00000000', YELLOW = '#ffd531', PLATE = 32
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v)), rnd = (a: number, b: number) => a + Math.random() * (b - a)

/** The end of the game: towers of bingo squares for the top three, third place first. The rest are listed underneath by the page. */
export class Podium {
  private g: G2; private stop = new AbortController(); private raf = 0; private last = 0; private start = performance.now() - (REDUCED ? 60000 : 0)
  private steps: Step[]; private confetti = new Confetti(); private dust: Dust[] = []; private done = new Set<string>(); private w = 0; private h = 0; private floor = 0
  private canvas: HTMLCanvasElement; private colors: string[]; private seed: string; private floorAt: () => number; private won: () => void

  /** `floorAt`: where the page wants the towers to stand. `won`: the winner has landed. */
  constructor(canvas: HTMLCanvasElement, people: Finisher[], seed: string, floorAt: () => number, won: () => void) {
    this.canvas = canvas; this.g = canvas.getContext('2d')!; this.seed = seed; this.floorAt = floorAt; this.won = won; this.colors = people.map((p) => p.color)
    const up = Math.min(3, people.length)
    this.steps = people.slice(0, up).map((p, place) => {
      const rise = 0.5 + (up - 1 - place) * 1.55 + (place === 0 && up > 1 ? 0.75 : 0) // a pause before the winner
      return { ...p, place, rise, land: rise + 1.05, hop: -9, x: 0, w: 0, h: 0, rows: 0, size: 0, top: 0 }
    })
    document.fonts.load(`20px ${FONT}`).catch(() => {})
    canvas.addEventListener('pointerdown', this.tap, { signal: this.stop.signal })
    const ro = new ResizeObserver(this.resize); ro.observe(canvas); this.stop.signal.addEventListener('abort', () => ro.disconnect())
    this.resize(); this.raf = requestAnimationFrame(this.frame)
  }
  destroy() { this.stop.abort(); cancelAnimationFrame(this.raf); this.raf = -1 }

  private resize = () => {
    const c = this.canvas, dpr = Math.min(3, devicePixelRatio || 1), n = this.steps.length
    this.w = c.clientWidth; this.h = c.clientHeight; c.width = this.w * dpr; c.height = this.h * dpr
    this.floor = this.floorAt() - 4
    const safe = parseFloat(getComputedStyle(c).getPropertyValue('--safe-top')) || 0
    const wide = clamp((this.w - 36) / 3, 80, 128), tile = wide / 3, art = clamp(this.floor * 0.2, 56, 98)
    const first = clamp(Math.round((this.floor - 100 - safe - art * 1.41) / tile), 4, 8), third = Math.max(2, Math.round(first * 0.5)), rows = [first, clamp(Math.round(first * 0.72), third + 1, first - 1), third]
    this.steps.forEach((p, i) => Object.assign(p, { x: this.w / 2 + (n === 1 ? 0 : n === 2 ? [-0.5, 0.5][i] : [0, -1, 1][i]) * wide, w: wide, rows: rows[i], h: rows[i] * tile, top: this.floor - rows[i] * tile, size: art * [1.12, 0.96, 0.88][i] }))
  }
  private tap = (e: PointerEvent) => {
    const r = this.canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, t = (performance.now() - this.start) / 1000
    const p = this.steps.find((q) => t > q.land + 0.4 && Math.abs(x - q.x) < q.w / 2 && y > q.top - q.size - 30 && y < this.floor)
    if (p && !REDUCED) { p.hop = t; this.puff(x, y, p.color, 16, 260) }
  }
  private puff(x: number, y: number, color: string, n: number, v: number) { for (let i = 0; i < n; i++) this.dust.push({ x: x + rnd(-40, 40), y, vx: rnd(-v, v), vy: rnd(-v, -20), r: rnd(4, 9), t: 0, life: rnd(0.35, 0.7), color }) }
  private once(key: string, at: number, t: number, run: () => void) { if (t >= at && !this.done.has(key)) { this.done.add(key); run() } }

  private frame = (now: number) => {
    if (this.raf === -1) return
    this.raf = requestAnimationFrame(this.frame)
    const { g, w, h, steps, canvas } = this, dt = Math.min(0.034, (now - this.last) / 1000 || 0.016), t = (now - this.start) / 1000, first = steps[0], k = canvas.width / (w || 1)
    this.last = now
    for (const d of this.dust) { d.t += dt; d.vy += 500 * dt; d.vx *= 0.96; d.vy *= 0.96; d.x += d.vx * dt; d.y += d.vy * dt }
    this.dust = this.dust.filter((d) => d.t < d.life); this.confetti.step(dt, h)

    g.setTransform(k, 0, 0, k, 0, 0); g.fillStyle = CREAM; g.fillRect(0, 0, w, h)
    g.translate(0, REDUCED ? 0 : steps.reduce((s, p) => { const q = t - p.land; return q > 0 && q < 1 ? s + Math.exp(-9 * q) * Math.sin(46 * q) * (p.place ? 5 : 13) : s }, 0)) // the room shakes on each landing
    for (const d of this.dust) { g.fillStyle = d.color; g.fillRect(d.x - d.r / 2, d.y - d.r / 2, d.r, d.r) }
    for (const p of [...steps].reverse()) {
      this.tower(p, t); const head = this.stamp(p, t)
      if (p === first && t > p.land + 0.55) { const q = clamp((t - p.land - 0.55) / 0.22, 0, 1); this.crown(p.x, head - 1 - (1 - q * q) * 190) }
      this.once(p.id, p.land, t, () => { if (REDUCED) return; this.puff(p.x, p.top, '#ffffff', p.place ? 14 : 30, p.place ? 210 : 330); navigator.vibrate?.(p.place ? 15 : 45) })
    }
    this.confetti.paint(g)
    this.once('cannons', first.land, t, () => { if (!REDUCED) this.confetti.cannons(this.seed, 170, w, h, first.color, this.colors) })
    this.once('won', first.land + 0.8, t, this.won)
    if (!REDUCED) for (let i = 0; i < 8; i++) this.once(`rain${i}`, first.land + 1.6 + i * 1.5, t, () => this.confetti.rain(`${this.seed}${i}`, 22, w, first.color, this.colors))
  }

  /** Bingo squares dropped one at a time. They take the player's colour when their stamp lands. */
  private tower(p: Step, t: number) {
    const { g } = this, u = p.w / 3, all = p.rows * 3, since = t - p.land, roll = dice(hash(p.id))
    for (let i = 0; i < all; i++) {
      const row = Math.floor(i / 3), col = i % 3, q = (t - (p.rise + (i / all) * 0.62 + roll() * 0.05)) / 0.2
      if (q <= 0) continue
      const y = this.floor - (row + 1) * u - (q < 1 ? (1 - q * q) * 260 : Math.sin(clamp((q - 1) * 2.2, 0, 1) * Math.PI) * 5), hit = since > 0 && since * 900 > (p.rows - 1 - row) * u + Math.abs(col - 1) * u * 0.6
      g.fillStyle = hit ? p.color : '#ffffff'; g.fillRect(p.x - p.w / 2 + col * u + 1.5, y + 1.5, u - 3, u - 3)
    }
    if (since < 0) return
    g.fillStyle = INK; g.fillRect(p.x - p.w / 2, p.top + 1.5, p.w, PLATE); this.say(p.name, p.x, p.top + 18.5, 25, p.w - 14, '#ffffff')
    const q = clamp((since - 0.22) / 0.16, 0, 1), room = p.h - PLATE, k = 1.7 - 0.7 * q, words = p.score[0].length > 2 // "Full house" gets two even lines, "3 bingos" a big number
    if (!q) return
    const big = Math.min(words ? 42 : 62, room * 0.5), small = Math.min(words ? 42 : 28, room * 0.36)
    g.save(); g.translate(p.x, p.top + PLATE + Math.min(room / 2, 58)); g.scale(k, k); g.globalAlpha = q
    this.say(p.score[0], 0, -small * 0.52, big, p.w - 14, INK); this.say(p.score[1], 0, big * 0.42, small, p.w - 14, INK); g.restore()
  }
  /** Drops in, squashes, and stands on the tower. Returns where the top of its head is. */
  private stamp(p: Step, t: number): number {
    const { g } = this, since = t - p.land, box = stampBox(p.stamp), tall = p.size * box.h
    if (since < -0.34) return 0
    let y = 0, squash = 0, tilt = 0
    if (since < 0) { const q = 1 + since / 0.34; y = -(1 - q * q) * (p.top + p.size); squash = -0.14; tilt = (1 - q) * 0.3 }
    else if (!REDUCED) {
      const tapped = t - p.hop, own = tapped < 0.5, k = own ? tapped / 0.5 : p.place === 0 && since > 1 ? ((since - 1) % 1.15) / 0.5 : 1
      squash = Math.exp(-6.5 * since) * Math.cos(24 * since) * 0.34
      if (k < 1) { y = -Math.sin(k * Math.PI) * p.size * (own ? 0.6 : 0.26); squash += k < 0.12 ? 0.1 : k > 0.88 ? 0.12 : -0.05; if (own) tilt = k * Math.PI * 2 }
    }
    g.save(); g.translate(p.x, p.top + 1.5 + y - tall / 2); g.rotate(tilt); g.translate(0, tall / 2); g.scale(1 + squash * 0.7, 1 - squash)
    g.drawImage(stampImage(p.stamp, p.color), -p.size / 2, -p.size + p.size * box.gap, p.size, p.size); g.restore()
    return p.top + y - tall * (1 - squash)
  }
  private crown(x: number, y: number) {
    const at = (color: string, dx: number, dy: number) => this.g.drawImage(stampImage(CROWN, color), x - 19 + dx, y - 34 + dy, 38, 38)
    for (let dx = -2; dx <= 2; dx += 2) for (let dy = -2; dy <= 2; dy += 2) at(INK, dx, dy)
    at(YELLOW, 0, 0)
  }
  private say(text: string, x: number, y: number, size: number, max: number, color: string) {
    const { g } = this; g.font = `${size}px ${FONT}`; const wide = g.measureText(text).width
    if (wide > max) g.font = `${(size * max) / wide}px ${FONT}`
    g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, x, y)
  }
}
