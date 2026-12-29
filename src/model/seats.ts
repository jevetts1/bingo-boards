import { dice, hash } from './random.ts'
import type { Seat } from './types.ts'

export const S = 300 // board side in table units
export const TAG = 54 // room for the name tag under it
const GAP = 9
const SHAPE = 0.62 // width over height, to suit a phone held upright

type Spot = { x: number; y: number; r: number }
export const spin = (x: number, y: number, a: number) => ({ x: x * Math.cos(a) - y * Math.sin(a), y: x * Math.sin(a) + y * Math.cos(a) })
export const fromBoard = (p: Spot, x: number, y: number) => {
  const q = spin(x - S / 2, y - S / 2, p.r)
  return { x: q.x + p.x, y: q.y + p.y }
}
export const corners = (p: Spot, m = 0) => [fromBoard(p, -m, -m), fromBoard(p, S + m, -m), fromBoard(p, S + m, S + TAG + m), fromBoard(p, -m, S + TAG + m)]

export function touching(a: Spot, b: Spot): boolean {
  if (Math.hypot(a.x - b.x, a.y - b.y) > 560) return false
  const A = corners(a, GAP)
  const B = corners(b, GAP)
  for (const r of [a.r, b.r])
    for (const k of [0, Math.PI / 2]) {
      const ux = Math.cos(r + k)
      const uy = Math.sin(r + k)
      const pa = A.map((p) => p.x * ux + p.y * uy)
      const pb = B.map((p) => p.x * ux + p.y * uy)
      if (Math.max(...pa) < Math.min(...pb) || Math.max(...pb) < Math.min(...pa)) return false
    }
  return true
}

/**
 * Where the next board lands: a random angle, as close to the middle as it fits.
 * Worked out once by whoever joins and stored, so nobody's board moves when someone else arrives.
 */
export function nextSeat(taken: Seat[], pid: string): Seat {
  const roll = dice(hash(pid))
  const r = Math.round(roll() * Math.PI * 2 * 1000) / 1000
  const n = taken.reduce((m, s) => Math.max(m, s.n + 1), 0)
  if (!taken.length) return { n, x: 0, y: 0, r }
  const spots: { x: number; y: number; cost: number }[] = []
  for (let x = -900; x <= 900; x += 20) for (let y = -1500; y <= 1500; y += 20) spots.push({ x, y, cost: Math.max(Math.abs(x) / SHAPE, Math.abs(y)) + Math.hypot(x, y) * 0.2 + roll() * 30 })
  spots.sort((a, b) => a.cost - b.cost)
  const spot = spots.find((s) => !taken.some((t) => touching({ ...s, r }, t)))!
  return { n, x: spot.x, y: spot.y, r }
}
