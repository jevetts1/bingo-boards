// Seeded randomness, so every phone draws the same angles, burns and confetti from the same shared data.
export function hash(text: string): number {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  return h >>> 0
}

export type Dice = () => number
export function dice(seed: number): Dice {
  let s = seed | 0
  return () => {
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export const between = (roll: Dice, a: number, b: number) => a + roll() * (b - a)
export const pick = <T>(list: readonly T[], roll: Dice = Math.random): T => list[Math.floor(roll() * list.length)]
export const nonce = () => crypto.randomUUID()
