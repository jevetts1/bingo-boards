import { colorOf, CREAM, INK, mix } from '../model/colors.ts'
import { dice, hash } from '../model/random.ts'
import { freeCell, isOn, score, firstFull } from '../model/rules.ts'
import { S, spin, TAG } from '../model/seats.ts'
import type { Happening, Note, Player, Room } from '../model/types.ts'
import { Burn, upwards } from './burn.ts'
import { Camera, clamp, lerp, REDUCED } from './camera.ts'
import { Confetti } from './confetti.ts'
import { forgetFits, NOTE, FONT, paintBoard, pressStamp, print, stepPiece, still, type Dust, type NoteSprite, type Piece } from './pieces.ts'

export type TableData = { room: Room; meId: string; players: Player[]; boards: Record<string, string[] | null>; notes: Note[]; events: Happening[] }
export type Banner = { pid: string; text: string; long: boolean }
type Seen = { has(key: string): boolean; add(key: string): void }
export type Callbacks = {
  tick(cell: number): void
  moveNote(id: string, x: number, y: number, a: number): void
  removeNote(id: string): void
  focus(pid: string | null): void
  unseen(count: number): void
  banner(b: Banner | null): void
  show(on: boolean): void
}
type Show = { winner: Piece; key: string; t: number; next: number; script: [number, () => void][]; touched: boolean }
type Finger = { x: number; y: number; sx: number; sy: number }
const DARK = '#4a1710', BAR = 80

export class Table {
  readonly cam = new Camera()
  pieces: Piece[] = []
  private g: CanvasRenderingContext2D; private dpr = 1; private raf = 0; private last = 0; private dirty = true; private stop = new AbortController()
  private data: TableData | null = null; private known = new Set<string>(); private queue: Happening[] = []; private burns = new Map<Piece, Burn>()
  private dust: Dust[] = []; private confetti = new Confetti(); private show: Show | null = null; private dim = 0; private dimTo = 0; private marks: { p: Piece; x: number; y: number }[] = []
  private focused: string | null | undefined; private unseen = -1; private opening = 0; private held = false
  private canvas: HTMLCanvasElement; private on: Callbacks; private seenFull: Seen; private seenNote: Seen; private arrive: boolean

  /** `arrive`: drop the boards onto the table and look at all of them before going to yours. */
  constructor(canvas: HTMLCanvasElement, on: Callbacks, seenFull: Seen, seenNote: Seen, arrive: boolean) {
    this.canvas = canvas; this.on = on; this.seenFull = seenFull; this.seenNote = seenNote; this.arrive = arrive
    this.g = canvas.getContext('2d')!
    this.listen()
    document.fonts.load(`20px ${FONT}`).then(() => { forgetFits(); this.dirty = true }).catch(() => {})
    this.raf = requestAnimationFrame(this.frame)
  }
  destroy() { this.stop.abort(); cancelAnimationFrame(this.raf); this.raf = -1 }
  /** Still loading, or a full house is burning or waiting to. The podium comes after that. */
  get busy() { return !this.pieces.length || this.opening > 0 || !!this.show || this.queue.length > 0 }
  /** Waits with full houses while someone is writing a note. */
  hold(on: boolean) { this.held = on; this.dirty = true }
  goHome() { const p = this.me; if (p) this.cam.fly(this.cam.on(p)); this.touched() }
  goTo(pid: string) { const p = this.pieces.find((q) => q.id === pid); if (p) this.cam.fly(this.cam.on(p)); this.touched() }
  /** While a banner covers the top edge, the markers up there are left out. */
  covered = false
  cover(on: boolean) { this.covered = on; this.dirty = true }
  private touched() { this.opening = 0; this.dirty = true; if (this.show) this.show.touched = true }
  private get me() { return this.pieces.find((p) => p.id === this.data?.meId) }
  private get ordered() { return this.pieces.map((p) => p.color) }

  /* ---------- the shared game arrives ---------- */
  sync(d: TableData) {
    const first = !this.pieces.length, n = d.room.size, was = this.me ? score(this.me.ticks, n) : null
    this.data = d
    const left = this.pieces.filter((p) => !d.players.some((q) => q.id === p.id)), lost = left.length > 0 && this.cam.near && left.includes(this.cam.nearest(this.pieces))
    if (left.length) this.clear(left)
    for (const pl of d.players) {
      const seat = d.room.seats[pl.id], texts = d.boards[pl.id]
      if (!pl.ready || !texts || !seat) continue
      let p = this.pieces.find((q) => q.id === pl.id)
      if (!p) {
        p = { id: pl.id, name: pl.name, color: colorOf(pl.color), stamp: pl.stamp, x: seat.x, y: seat.y, r: seat.r, ticks: pl.ticks, notes: [], shake: 0, h: 0, hv: 0, wait: 0, gone: false, busy: false, jolt: still(),
          cells: texts.map((text, i) => ({ text: i === freeCell(n) ? 'Free' : text, on: isOn(pl.ticks, i, n), free: i === freeCell(n), angle: dice(hash(`${pl.id}:${i}`))() * 0.44 - 0.22, h: 0, v: 0, squash: 0, sv: 0, out: 0, falling: false })) }
        this.pieces.push(p)
        if ((!first || this.arrive) && !REDUCED) { p.h = 1.6; p.wait = first ? 0.15 + (dice(hash(pl.id))() * d.players.length) * 0.13 : 0.001 }
      }
      p.name = pl.name; p.color = colorOf(pl.color); p.stamp = pl.stamp
      if (p.ticks !== pl.ticks) { p.ticks = pl.ticks; p.cells.forEach((c, i) => { if (c.on !== isOn(pl.ticks, i, n)) pressStamp(p, i, !c.on) }) }
    }
    this.cam.setBoards(this.pieces)
    if (lost && this.me && !this.show) this.cam.fly(this.cam.on(this.me)) // they were looking at a board that has gone
    this.syncNotes(d, first)
    if (first && this.pieces.length) { this.resize(); const m = this.me; if (this.arrive || !m) { this.cam.jump(this.cam.everything); this.opening = REDUCED ? 0.01 : 2.3 } else this.cam.jump(this.cam.on(m)) }
    this.syncEvents(d, first)
    const now = this.me && score(this.me.ticks, n) // an extra line after bingo: a little confetti, only for you
    if (was?.lines && now && now.lines > was.lines && !now.full && !REDUCED) setTimeout(() => { this.confetti.cannons(`${Math.random()}`, 60, this.cam.w, this.cam.h, this.me!.color, this.ordered); this.dirty = true }, 330)
    this.dirty = true
  }
  /** Takes removed players' boards off the table. */
  private clear(left: Piece[]) {
    this.pieces = this.pieces.filter((p) => !left.includes(p))
    left.forEach((p) => this.burns.delete(p))
    if (this.show && left.includes(this.show.winner)) { this.burns.clear(); this.pieces.forEach((p) => { p.gone = false }); this.endShow() }
  }
  private syncNotes(d: TableData, first: boolean) {
    for (const p of this.pieces) {
      const mine = d.notes.filter((n) => n.on === p.id)
      for (const s of p.notes) if (!s.gone && !mine.some((n) => n.made === s.made)) { const x = s.x - S / 2 || 1, y = s.y - S / 2 || 1, q = Math.hypot(x, y); Object.assign(s, { gone: 0.01, held: false, vx: (x / q) * 420, vy: (y / q) * 420 }) }
      for (const n of mine) {
        const s = p.notes.find((q) => q.made === n.made), by = d.players.find((q) => q.id === n.by)
        if (s) { if (!s.held && !s.gone) Object.assign(s, { tx: n.x, ty: n.y, ta: n.a }) }
        else p.notes.push({ id: n.id, made: n.made, text: n.text, bits: n.bits, by: n.by, color: colorOf(by?.color ?? null), stamp: by?.stamp ?? '', x: n.x, y: n.y, a: n.a, tx: n.x, ty: n.y, ta: n.a, lift: 0, h: first || REDUCED ? 0 : 1.4, hv: 0, held: false, gone: 0, vx: 0, vy: 0 })
      }
    }
  }
  private syncEvents(d: TableData, first: boolean) {
    this.queue = this.queue.filter((q) => d.events.some((e) => e.key === q.key))
    const burning = firstFull(d.events)
    for (const e of d.events) {
      if (this.known.has(e.key)) continue
      const p = this.pieces.find((q) => q.id === e.pid)
      if (!p) continue // their board is still loading
      this.known.add(e.key)
      if (e.kind === 'full') {
        if (this.seenFull.has(e.key)) continue
        if (e === burning && !this.seenFull.has(e.pid)) { this.queue.push(e); continue }
        this.saw(e) // not the first, or the first one again after unticking a square
      }
      if (first || document.hidden || (e.kind === 'bingo' && score(p.ticks, d.room.size).full)) continue
      setTimeout(() => this.cheer(e, p), REDUCED ? 0 : 330)
    }
  }
  private saw(e: Happening) { this.seenFull.add(e.key); this.seenFull.add(e.pid) }
  /** A banner and confetti, for a bingo or a later full house. */
  private cheer(e: Happening, p: Piece) {
    if (this.raf === -1) return
    if (this.show) { if (e.kind === 'full') setTimeout(() => this.cheer(e, p), 400); return }
    const mine = p === this.me
    this.on.banner({ pid: p.id, text: `${mine ? 'You' : p.name} got ${e.kind === 'full' ? 'a full house' : 'bingo'}`, long: false }); this.dirty = true
    if (REDUCED) return
    const c = this.cam.toScreen(p.x, p.y), { w, h } = this.cam
    if (mine) this.confetti.cannons(e.key, 170, w, h, p.color, this.ordered)
    else if (c.x > 0 && c.x < w && c.y > 0 && c.y < h) this.confetti.burst(e.key, 56, c.x, c.y, p.color, this.ordered)
    else this.confetti.rain(e.key, 56, w, p.color, this.ordered)
  }

  /* ---------- the first full house: everyone else's board burns ---------- */
  private startShow() {
    if (this.show || this.held || this.opening || !this.queue.length || this.pieces.some((p) => p.h > 0 || p.cells.some((c) => c.falling))) return
    const e = this.queue.shift()!, w = this.pieces.find((p) => p.id === e.pid)
    if (!w) return
    const m = this.me, won = w === m, { cam } = this, rest = this.pieces.filter((p) => p !== w).sort((a, b) => Math.hypot(a.x - w.x, a.y - w.y) - Math.hypot(b.x - w.x, b.y - w.y))
    const visiting = !won && !!m && cam.near && cam.nearest(this.pieces) !== m // looking at someone else's board, so go home first or the burn is off screen
    const from = won || visiting ? 1.0 : 0.5, burnt = from + (won ? 3 : 2.3), calm = () => !this.show!.touched
    this.on.banner({ pid: w.id, text: `${won ? 'You' : w.name} got a full house`, long: true }); this.on.show(true)
    const rain = (k: number): [number, () => void] => [burnt + 0.75 + k * 0.42, () => this.confetti.rain(e.key + k, 44, cam.w, w.color, this.ordered)]
    this.show = {
      winner: w, key: e.key, t: 0, next: 0, touched: false,
      script: REDUCED ? [[2.5, () => this.saw(e)], [2.6, () => this.endShow()]] : [
        [0, () => { if (won) cam.fly(cam.everything); else if (visiting) cam.fly(cam.on(m)) }],
        [from, () => { this.dimTo = 1; rest.forEach((p, i) => this.burns.set(p, new Burn(p, hash(e.key + p.id), p === m ? 0.01 : 0.15 + i * 0.16, cam.z, this.dpr))) }],
        [burnt, () => { this.saw(e); if (calm()) cam.fly(cam.on(w)) }],
        rain(0), rain(1), rain(2), rain(3), rain(4),
        [burnt + 4.4, () => { this.dimTo = 0; if (calm() && !won) cam.fly(cam.everything) }],
        [burnt + 4.7, () => rest.forEach((p, i) => { this.burns.delete(p); Object.assign(p, { gone: false, h: 1.6, hv: 0, wait: i * 0.1 + 0.001 }) })], // everyone gets their board back
        [burnt + 6.4, () => { if (calm() && m) cam.fly(cam.on(m)); this.endShow() }],
      ],
    }
  }
  private endShow() { this.show = null; this.dimTo = 0; this.on.banner(null); this.on.show(false) }

  /* ---------- every frame ---------- */
  private frame = (now: number) => {
    if (this.raf === -1) return
    this.raf = requestAnimationFrame(this.frame)
    const dt = Math.min(0.034, (now - this.last) / 1000 || 0.016)
    this.last = now
    let live = this.cam.step(dt)
    if (this.opening > 0) { live = true; this.opening = Math.max(0, this.opening - dt); if (!this.opening && this.me) this.cam.fly(this.cam.on(this.me)) }
    this.startShow()
    if (this.show) { live = true; const s = this.show; s.t += dt; while (this.show === s && s.next < s.script.length && s.t >= s.script[s.next][0]) s.script[s.next++][1]() }
    for (const [p, b] of this.burns) {
      live = true
      if (b.wait > 0) { b.wait -= dt; if (b.wait <= 0) b.light(this.cam.z); continue }
      if (b.step(dt, upwards(this.cam.r), this.dust)) { this.burns.delete(p); p.gone = true }
    }
    for (const p of this.pieces) if (stepPiece(p, dt, this.dust)) live = true
    for (const d of this.dust) { d.t += dt; const k = Math.exp(-dt * 7); d.x += d.vx * dt; d.y += d.vy * dt; d.vx *= k; d.vy *= k }
    if (this.dust.length) { live = true; this.dust = this.dust.filter((d) => d.t < d.life) }
    if (this.confetti.step(dt, this.cam.h)) live = true
    if (Math.abs(this.dim - this.dimTo) > 0.004) { this.dim = lerp(this.dim, this.dimTo, 1 - Math.exp(-dt * 5)); live = true }
    if (live || this.dirty) { this.dirty = false; this.draw(); this.report() }
  }
  private report() {
    const { cam } = this, f = cam.near && !this.show && this.pieces.length ? cam.nearest(this.pieces) : null, m = this.me
    if (f && f === m && !document.hidden) for (const n of m.notes) this.seenNote.add(n.made)
    if ((f?.id ?? null) !== this.focused) this.on.focus((this.focused = f?.id ?? null))
    const fresh = m ? m.notes.filter((n) => !n.gone && !this.seenNote.has(n.made)).length : 0
    if (fresh !== this.unseen) this.on.unseen((this.unseen = fresh))
  }
  private draw() {
    const { g, cam } = this, m = cam.mid
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); g.globalAlpha = 1; g.fillStyle = mix(CREAM, DARK, this.dim); g.fillRect(0, 0, cam.w, cam.h)
    if (!this.pieces.length) return
    g.save(); g.translate(m.x, m.y); g.rotate(-cam.r); g.scale(cam.z, cam.z); g.translate(-cam.x, -cam.y)
    const top = cam.near ? cam.nearest(this.pieces) : null
    for (const p of [...this.pieces].sort((a, b) => a.h - b.h || Number(a === top) - Number(b === top))) this.drawPiece(p)
    for (const d of this.dust) { const s = d.r * Math.min(1, (1 - d.t / d.life) * 1.8); g.save(); g.translate(d.x, d.y); g.rotate(cam.r); g.fillStyle = d.color; g.fillRect(-s / 2, -s / 2, s, s); g.restore() }
    g.restore(); this.drawMarks(); this.confetti.paint(g)
  }
  private drawPiece(p: Piece) {
    const { g, cam } = this
    if (p.gone || p.wait > 0) return
    const c = cam.toScreen(p.x, p.y), R = S * cam.z * (1 + p.h)
    if (c.x < -R || c.x > cam.w + R || c.y < -R || c.y > cam.h + R) return
    const j = p.jolt, k = 1 + p.h * 0.8 + j.s, b = this.burns.get(p)
    g.save(); g.translate(p.x, p.y); g.rotate(p.r + j.a + Math.sin(p.shake * 18) * p.shake * 0.03 + p.h * 0.5); g.translate(j.x, j.y); g.scale(k, k); g.translate(-S / 2, -S / 2)
    if (b && b.wait <= 0) b.paint(g)
    else paintBoard(g, p, cam.z)
    g.restore()
  }
  private drawMarks() { // a marker at the top or bottom for every board you can't see
    const { g, cam } = this, x0 = 24, x1 = cam.w - 24, y0 = cam.top + 24, y1 = cam.h - cam.bottom - 12, m = cam.mid
    this.marks = []
    if (!cam.near || this.show) return
    for (const p of this.pieces) {
      const q = cam.toScreen(p.x, p.y), R = S * cam.z * 0.55
      if (p.gone || (q.x > -R + 50 && q.x < cam.w + R - 50 && q.y > cam.top - R + 60 && q.y < cam.h - cam.bottom + R - 60)) continue
      if (this.covered && q.y <= m.y) continue
      const dx = q.x - m.x, dy = q.y - m.y, k = Math.abs(((dy > 0 ? y1 : y0) - m.y) / (dy || 1))
      this.marks.push({ p, x: clamp(m.x + dx * k, x0, x1), y: dy > 0 ? y1 : y0 })
    }
    for (let t = 0; t < 8; t++) for (const a of this.marks) for (const b of this.marks) if (a !== b && Math.hypot(a.x - b.x, a.y - b.y) < 38) { const s = a.x < b.x || (a.x === b.x && a.p.id < b.p.id) ? -1 : 1; a.x = clamp(a.x + s * 9, x0, x1); b.x = clamp(b.x - s * 9, x0, x1) }
    for (const q of this.marks) { g.fillStyle = INK; g.fillRect(q.x - 17, q.y - 17, 34, 34); print(g, q.p.stamp, q.p.color, q.x, q.y, 22) }
  }
  private resize = () => {
    const { cam, canvas } = this, w = canvas.clientWidth, h = canvas.clientHeight
    if (!w || !h) return
    const close = cam.near && this.pieces.length ? cam.nearest(this.pieces) : null, css = getComputedStyle(document.documentElement)
    this.dpr = Math.min(3, devicePixelRatio || 1); canvas.width = Math.round(w * this.dpr); canvas.height = Math.round(h * this.dpr)
    Object.assign(cam, { w, h, top: parseFloat(css.getPropertyValue('--safe-top')) || 0, bottom: BAR + (parseFloat(css.getPropertyValue('--safe-bottom')) || 0) })
    if (this.pieces.length && !cam.flight) cam.jump(close ? cam.on(close) : cam.everything)
    this.dirty = true
  }

  /* ---------- fingers ---------- */
  private listen() {
    const { canvas: c, cam } = this, opt = { signal: this.stop.signal }, fingers = new Map<number, Finger>()
    let pinch: { d: number; w: { x: number; y: number }; z: number; p: Piece } | null = null, from: Piece | null = null, moved = false, tapping = false, last = 0, down = 0, grab: { p: Piece; n: NoteSprite } | null = null, wheel = 0
    const pair = () => { const [a, b] = [...fingers.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) || 1 } }
    const at = (e: PointerEvent | WheelEvent) => { const r = c.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top } }
    const aimed = (w: { x: number; y: number }) => (cam.near ? cam.nearest(this.pieces) : cam.nearest(this.pieces, w.x, w.y))
    const ro = new ResizeObserver(this.resize); ro.observe(c); this.stop.signal.addEventListener('abort', () => ro.disconnect())
    c.addEventListener('pointerdown', (e) => {
      if (!this.pieces.length) return
      try { c.setPointerCapture(e.pointerId) } catch { /* already gone */ }
      const q = at(e)
      fingers.set(e.pointerId, { ...q, sx: q.x, sy: q.y }); cam.stop(); this.touched()
      if (fingers.size === 1) { tapping = true; moved = false; down = last = e.timeStamp; from = cam.nearest(this.pieces); grab = cam.near ? this.noteAt(q.x, q.y) : null; if (grab) grab.n.held = true }
      if (fingers.size === 2) { if (grab) { grab.n.held = false; grab = null } tapping = false; moved = true; const t = pair(), w = cam.toWorld(t.x, t.y); pinch = { d: t.d, w, z: cam.z, p: aimed(w) } }
    }, opt)
    c.addEventListener('pointermove', (e) => {
      const f = fingers.get(e.pointerId)
      if (!f) return
      const q = at(e), dx = q.x - f.x, dy = q.y - f.y
      f.x = q.x; f.y = q.y; this.dirty = true
      if (fingers.size === 2 && pinch) { const t = pair(); return cam.zoomAt(pinch.w, t.x, t.y, (pinch.z * t.d) / pinch.d, pinch.p) }
      if (fingers.size !== 1) return
      if (!moved && Math.hypot(f.x - f.sx, f.y - f.sy) > 8) moved = true
      if (!moved && !grab) return
      const dt = Math.max(0.004, (e.timeStamp - last) / 1000)
      last = e.timeStamp; cam.vel.x = lerp(cam.vel.x, dx / dt, 0.4); cam.vel.y = lerp(cam.vel.y, dy / dt, 0.4)
      if (!grab) return cam.pan(dx, dy)
      const d = spin(dx / cam.z, dy / cam.z, cam.r - grab.p.r)
      grab.n.x += d.x; grab.n.y += d.y; grab.n.a = clamp(grab.n.a + d.x * 0.006, -0.6, 0.6)
    }, opt)
    const lift = (e: PointerEvent) => {
      const f = fingers.get(e.pointerId)
      if (!f) return
      fingers.delete(e.pointerId); pinch = null; this.dirty = true
      if (fingers.size) { last = e.timeStamp; return }
      if (e.timeStamp - last > 90) cam.vel = { x: 0, y: 0 }
      if (grab) { if (moved) this.letGo(grab.p, grab.n); else grab.n.held = false; grab = null; cam.vel = { x: 0, y: 0 }; return cam.settle() }
      if (tapping && !moved && e.type === 'pointerup' && e.timeStamp - down < 500 && this.tap(f.x, f.y)) return
      cam.release(from)
    }
    c.addEventListener('pointerup', lift, opt); c.addEventListener('pointercancel', lift, opt)
    c.addEventListener('wheel', (e) => {
      e.preventDefault()
      if (!this.pieces.length) return
      const q = at(e), notch = !e.ctrlKey && !e.deltaX && Math.abs(e.deltaY) >= 100, w = cam.toWorld(q.x, q.y)
      cam.stop(); this.touched()
      if (e.ctrlKey || notch) cam.zoomAt(w, q.x, q.y, cam.z * Math.exp(-e.deltaY * (notch ? 0.0022 : 0.011)), aimed(w))
      else cam.pan(-e.deltaX, -e.deltaY)
      clearTimeout(wheel); wheel = window.setTimeout(() => cam.settle(), 280)
    }, { ...opt, passive: false })
  }
  private inBoard(p: Piece, w: { x: number; y: number }) { const q = spin(w.x - p.x, w.y - p.y, -p.r); return { x: q.x + S / 2, y: q.y + S / 2 } }
  /** The top note under your finger that you're allowed to move: any on your board, or your own on someone else's. */
  private noteAt(x: number, y: number) {
    const p = this.cam.nearest(this.pieces), w = this.inBoard(p, this.cam.toWorld(x, y)), me = this.data!.meId
    if (p.gone || this.burns.has(p)) return null
    const n = p.notes.findLast((n) => { const q = spin(w.x - n.x, w.y - n.y, -n.a); return !n.gone && Math.max(Math.abs(q.x), Math.abs(q.y)) < NOTE / 2 && (p.id === me || n.by === me) })
    return n ? { p, n } : null
  }
  private letGo(p: Piece, n: NoteSprite) { // where it will come to rest is worked out now, so everyone gets the same spot
    const v = spin(this.cam.vel.x / this.cam.z, this.cam.vel.y / this.cam.z, this.cam.r - p.r), tx = n.x + v.x / 5, ty = n.y + v.y / 5
    n.held = false
    if (tx < -70 || tx > S + 70 || ty < -70 || ty > S + 90) { Object.assign(n, { gone: 0.01, vx: v.x, vy: v.y }); return this.on.removeNote(n.id) }
    Object.assign(n, { tx: Math.round(tx * 10) / 10, ty: Math.round(ty * 10) / 10, ta: Math.round(n.a * 1000) / 1000 })
    this.on.moveNote(n.id, n.tx, n.ty, n.ta)
  }
  private tap(x: number, y: number): boolean {
    const { cam } = this, mark = this.marks.find((m) => Math.hypot(m.x - x, m.y - y) < 26)
    if (mark) { cam.fly(cam.on(mark.p)); return true }
    const w = cam.toWorld(x, y)
    for (const p of this.pieces) {
      const q = this.inBoard(p, w)
      if (p.gone || this.burns.has(p) || q.x < 0 || q.x > S || q.y < 0 || q.y > S + TAG) continue
      if (!cam.near || p !== cam.nearest(this.pieces)) { cam.fly(cam.on(p)); return true }
      if (q.y >= S) return false
      const n = this.data!.room.size, i = Math.min(n - 1, Math.floor((q.y / S) * n)) * n + Math.min(n - 1, Math.floor((q.x / S) * n))
      if (p !== this.me || this.data!.room.state !== 'playing') p.shake = 1
      else if (!p.cells[i].free && !p.notes.some((o) => { const a = spin(q.x - o.x, q.y - o.y, -o.a); return !o.gone && Math.max(Math.abs(a.x), Math.abs(a.y)) < NOTE / 2 })) this.on.tick(i)
      return false
    }
    return false
  }
}
