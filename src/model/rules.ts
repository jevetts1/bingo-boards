import type { Happening, Player, Room, Size } from './types.ts'

export const squares = (n: Size) => n * n
/** The free centre on odd boards, or -1. */
export const freeCell = (n: Size) => (n % 2 ? (n * n - 1) / 2 : -1)
export const toWrite = (n: Size) => n * n - (n % 2)
export const isOn = (ticks: number, i: number, n: Size) => i === freeCell(n) || (ticks & (1 << i)) !== 0
export const flip = (ticks: number, i: number) => ticks ^ (1 << i)

export function allLines(n: Size): number[][] {
  const a = [...Array(n).keys()]
  return [...a.map((r) => a.map((c) => r * n + c)), ...a.map((c) => a.map((r) => r * n + c)), a.map((i) => i * n + i), a.map((i) => i * n + n - 1 - i)]
}

export function score(ticks: number, n: Size) {
  const cells = [...Array(n * n).keys()]
  const lines = allLines(n).filter((l) => l.every((i) => isOn(ticks, i, n))).length
  const count = cells.filter((i) => i !== freeCell(n) && isOn(ticks, i, n)).length
  return { lines, count, full: count === toWrite(n) }
}

/** Lines, then squares ticked, then who got there first. Only finished boards are ranked. */
export function ranking(players: Player[], n: Size) {
  return players
    .filter((p) => p.ready)
    .map((p) => ({ ...p, ...score(p.ticks, n) }))
    .sort((a, b) => b.lines - a.lines || b.count - a.count || a.at - b.at)
}

/** The full house that burns everyone else's board. Later ones get a banner and confetti. */
export const firstFull = (events: Happening[]): Happening | undefined =>
  events.filter((e) => e.kind === 'full').sort((a, b) => (a.at === b.at ? (a.pid < b.pid ? -1 : 1) : a.at < b.at ? -1 : 1))[0]

export const roomTitle = (room: Room) => room.name || `Room ${room.code}`

const some = (n: number, thing: string): [string, string] => [`${n}`, n === 1 ? thing : `${thing}s`]
/** What someone finished with, in two parts so the podium can stack them. */
export const scoreWords = (s: { lines: number; count: number; full: boolean }): [string, string] => (s.full ? ['Full', 'house'] : s.lines ? some(s.lines, 'bingo') : some(s.count, 'square'))
