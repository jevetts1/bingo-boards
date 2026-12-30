export type Size = 3 | 4 | 5
export type RoomState = 'lobby' | 'playing' | 'ended'
export type Seat = { n: number; x: number; y: number; r: number }
export type Room = { code: string; name?: string; host: string; size: Size; state: RoomState; seats: Record<string, Seat> }
export type Player = { id: string; name: string; color: number | null; stamp: string; ready: boolean; wrote: number; ticks: number; at: number }
export type Note = { id: string; on: string; by: string; text: string; bits: string; x: number; y: number; a: number; made: string }
/** A bingo or full house. `key` is unique to that one time it happened. */
/** `at` is the server's time, or Infinity until the server has it. */
export type Happening = { id: string; pid: string; kind: 'bingo' | 'full'; key: string; at: number }
