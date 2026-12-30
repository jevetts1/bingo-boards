import { describe, expect, it } from 'vitest'
import { WORDS } from '../data/words.ts'
import { burnMap } from '../table/burn.ts'
import { firstFull, ranking, score, scoreWords } from './rules.ts'
import { nextSeat, touching } from './seats.ts'
import { pack, stampBox, unpack } from './stamps.ts'
import type { Player, Seat } from './types.ts'

const ticks = (...cells: number[]) => cells.reduce((t, i) => t | (1 << i), 0)
describe('scoring', () => {
  it('counts rows, columns and diagonals', () => {
    expect(score(ticks(0, 1, 2, 3), 4)).toEqual({ lines: 1, count: 4, full: false })
    expect(score(ticks(0, 5, 10, 15, 1, 2, 3), 4).lines).toBe(2)
    expect(score(ticks(3, 6, 9, 12), 4).lines).toBe(1)
  })
  it('uses the free centre for lines but not as a ticked square', () => {
    expect(score(0, 3)).toEqual({ lines: 0, count: 0, full: false })
    expect(score(ticks(3, 5), 3)).toEqual({ lines: 1, count: 2, full: false })
    expect(score(ticks(0, 1, 2, 3, 5, 6, 7, 8), 3)).toEqual({ lines: 8, count: 8, full: true })
    expect(score(2 ** 25 - 1, 5).full).toBe(true)
  })
  it('ranks by lines, then squares, then who got there first, and leaves out unfinished boards', () => {
    const p = (id: string, t: number, at: number, ready = true) => ({ id, ticks: t, at, ready }) as Player
    const all = [p('slow', ticks(0, 1, 2, 3), 9), p('quick', ticks(4, 5, 6, 7), 5), p('many', ticks(0, 1, 2, 4, 5, 6), 1), p('more', ticks(0, 1, 2, 3, 8), 20), p('late', ticks(0, 1, 2, 3, 8, 9), 1, false)]
    expect(ranking(all, 4).map((x) => x.id)).toEqual(['more', 'quick', 'slow', 'many'])
  })
})
it('burns boards for the first full house only', () => {
  const e = (pid: string, at: number, kind: 'full' | 'bingo' = 'full') => ({ id: `${pid}_${kind}`, pid, kind, key: pid, at })
  expect(firstFull([e('z', 1, 'bingo')])).toBeUndefined()
  expect(firstFull([e('b', 20), e('a', 30), e('z', 1, 'bingo')])?.pid).toBe('b')
  expect(firstFull([e('mine', Infinity), e('theirs', 900)])?.pid).toBe('theirs') // not saved yet, so not first
  expect(firstFull([e('b', 5), e('a', 5)])?.pid).toBe('a')
})
describe('shared randomness', () => {
  it('seats twelve boards without overlap, in a shape that suits a phone', () => {
    for (const game of ['a', 'b', 'c']) {
      const seats: Seat[] = []
      for (let i = 0; i < 12; i++) seats.push(nextSeat(seats, `${game}${i}`))
      for (const a of seats) for (const b of seats) if (a !== b) expect(touching(a, b)).toBe(false)
      const wide = Math.max(...seats.map((s) => s.x)) - Math.min(...seats.map((s) => s.x)), tall = Math.max(...seats.map((s) => s.y)) - Math.min(...seats.map((s) => s.y))
      expect(wide).toBeLessThan(tall)
      expect(new Set(seats.map((s) => s.n)).size).toBe(12)
    }
  })
  it('burns the same way for the same event', () => { expect(burnMap(42)).toEqual(burnMap(42)); expect(burnMap(42)).not.toEqual(burnMap(43)) })
})
it('says what someone finished with', () => {
  const words = (...cells: number[]) => scoreWords(score(ticks(...cells), 3)).join(' ')
  expect([words(), words(0), words(0, 1), words(0, 1, 2), words(0, 1, 2, 6, 7, 8), words(0, 1, 2, 3, 5, 6, 7, 8)]).toEqual(['0 squares', '1 square', '2 squares', '1 bingo', '5 bingos', 'Full house'])
})
it('knows the gap under a short, wide stamp', () => {
  const bar = new Uint8Array(256); bar.fill(1, 7 * 16, 9 * 16) // two rows, full width
  expect(stampBox(pack(bar))).toEqual({ h: 2 / 16, gap: 7 / 16 }); expect(stampBox('f'.repeat(64))).toEqual({ h: 1, gap: 0 })
})
it('packs a drawing into 64 characters and back', () => {
  const bits = Uint8Array.from({ length: 256 }, (_, i) => (i * 7) % 3 === 0 ? 1 : 0)
  expect(pack(bits)).toMatch(/^[0-9a-f]{64}$/)
  expect(unpack(pack(bits))).toEqual(bits)
})
it('has plenty of four letter room codes, none repeated', () => { expect(WORDS.length).toBeGreaterThan(120); expect(new Set(WORDS).size).toBe(WORDS.length) })
