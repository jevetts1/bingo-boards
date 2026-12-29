import { collection, deleteDoc, doc, onSnapshot, runTransaction, serverTimestamp, setDoc, updateDoc, writeBatch, type DocumentData, type Transaction } from 'firebase/firestore'
import { useEffect, useState } from 'react'
import { nonce, pick } from '../model/random.ts'
import { score } from '../model/rules.ts'
import { nextSeat } from '../model/seats.ts'
import type { Happening, Note, Player, Room, RoomState, Size } from '../model/types.ts'
import { db, uid } from './firebase.ts'
import { WORDS } from './words.ts'

const at = (code: string, ...path: string[]) => doc(db, 'rooms', code, ...path)
const RUSH = { maxAttempts: 20 } // everyone scans the code at once, so joins collide and retry
const newId = () => 'p' + nonce().replaceAll('-', '').slice(0, 11)

function sitDown(tx: Transaction, code: string, size: Size, pid: string, name: string) {
  const key = nonce()
  tx.set(at(code, 'keys', pid), { key })
  tx.set(at(code, 'devices', uid), { pid, key })
  tx.set(at(code, 'players', pid), { name, color: null, stamp: '', ready: false, wrote: 0, ticks: 0, at: serverTimestamp() })
  tx.set(at(code, 'boards', pid), { texts: Array(size * size).fill('') }) // exists from the start, so a phone never records it as missing
}

export async function createRoom(name: string, size: Size): Promise<string> {
  for (let tries = 0; tries < 40; tries++) {
    const code = pick(WORDS)
    const made = await runTransaction(db, async (tx) => {
      if ((await tx.get(doc(db, 'rooms', code))).exists()) return false
      const pid = newId()
      tx.set(doc(db, 'rooms', code), { host: pid, size, state: 'lobby', seats: { [pid]: nextSeat([], pid) }, created: serverTimestamp() })
      sitDown(tx, code, size, pid, name)
      return true
    })
    if (made) return code
  }
  throw new Error('No free room codes')
}

export type JoinResult = 'ok' | 'missing' | 'full'
export const joinRoom = (code: string, name: string) =>
  runTransaction(db, async (tx): Promise<JoinResult> => {
    const room = await tx.get(doc(db, 'rooms', code))
    if (!room.exists()) return 'missing'
    if ((await tx.get(at(code, 'devices', uid))).exists()) return 'ok'
    const { seats, size } = room.data() as Room
    if (Object.keys(seats).length >= 12) return 'full'
    const pid = newId()
    tx.update(room.ref, { [`seats.${pid}`]: nextSeat(Object.values(seats), pid) })
    sitDown(tx, code, size, pid, name)
    return 'ok'
  }, RUSH)

/** Opens an existing player on another phone, using the link from "Play on another phone". */
export const takeOver = (code: string, pid: string, key: string) =>
  runTransaction(db, async (tx) => { tx.set(at(code, 'devices', uid), { pid, key }) }) // a transaction, so nothing is read before the server has accepted it

/** Swaps to a colour. False if someone else has it. */
export const claimColor = (code: string, me: Player, color: number) =>
  runTransaction(db, async (tx) => {
    const spot = await tx.get(at(code, 'colors', String(color)))
    const now = (await tx.get(at(code, 'players', me.id))).data()?.color as number | null
    if (spot.exists()) return spot.data().pid === me.id
    tx.set(spot.ref, { pid: me.id })
    if (now !== null) tx.delete(at(code, 'colors', String(now)))
    tx.update(at(code, 'players', me.id), { color })
    return true
  }, RUSH)
export const saveStamp = (code: string, pid: string, stamp: string) => updateDoc(at(code, 'players', pid), { stamp })
export function saveTexts(code: string, pid: string, texts: string[], wrote: number) {
  const b = writeBatch(db)
  b.set(at(code, 'boards', pid), { texts })
  b.update(at(code, 'players', pid), { wrote })
  return b.commit()
}
export const setReady = (code: string, pid: string, ready: boolean) => updateDoc(at(code, 'players', pid), { ready })
export const setState = (code: string, state: RoomState) => updateDoc(doc(db, 'rooms', code), { state })

/** Ticks and the bingo or full house they cause are saved together. Unticking takes the event back. */
export function saveTicks(room: Room, me: Player, ticks: number) {
  const was = score(me.ticks, room.size), now = score(ticks, room.size), b = writeBatch(db)
  b.update(at(room.code, 'players', me.id), { ticks, at: serverTimestamp() })
  const event = (kind: Happening['kind'], before: boolean, after: boolean) => {
    const ref = at(room.code, 'events', `${me.id}_${kind}`)
    if (after && !before) b.set(ref, { pid: me.id, kind, key: nonce(), at: serverTimestamp() })
    if (before && !after) b.delete(ref)
  }
  event('bingo', was.lines > 0, now.lines > 0)
  event('full', was.full, now.full)
  return b.commit()
}

export const leaveNote = (code: string, n: Omit<Note, 'id' | 'made'>) => setDoc(at(code, 'notes', `${n.on}_${n.by}`), { ...n, made: nonce() })
export const moveNote = (code: string, id: string, x: number, y: number, a: number) => updateDoc(at(code, 'notes', id), { x, y, a })
export const removeNote = (code: string, id: string) => deleteDoc(at(code, 'notes', id))

/* ---------- everything a phone knows about its room, kept live ---------- */
export type RoomView = {
  status: 'loading' | 'missing' | 'stranger' | 'in'
  room: Room | null
  pid: string
  secret: string
  players: Player[]
  /** Missing until loaded. */
  boards: Record<string, string[]>
  notes: Note[] | null
  events: Happening[] | null
}
const empty: RoomView = { status: 'loading', room: null, pid: '', secret: '', players: [], boards: {}, notes: null, events: null }

export function useRoom(code: string): RoomView {
  const [view, setView] = useState(empty)
  useEffect(() => {
    let v = empty, over = false
    const stops: (() => void)[] = [], watching = new Map<string, () => void>()
    const set = (part: Partial<RoomView>) => { if (over) return; v = { ...v, ...part }; watchBoards(); setView(v) }
    const list = <T,>(name: string, make: (id: string, d: DocumentData, saving: boolean) => T, put: (all: T[]) => Partial<RoomView>) =>
      stops.push(onSnapshot(collection(db, 'rooms', code, name), (s) => set(put(s.docs.map((d) => make(d.id, d.data({ serverTimestamps: 'estimate' }), d.metadata.hasPendingWrites)))), (e) => console.error(name, e)))

    // Boards are read one at a time, because each one opens up separately.
    function watchBoards() {
      if (!v.pid || !v.room) return
      for (const id of [v.pid, ...v.players.filter((p) => p.ready && v.room!.state !== 'lobby').map((p) => p.id)]) {
        if (watching.has(id)) continue
        watching.set(id, onSnapshot(at(code, 'boards', id), (s) => { if (s.exists()) set({ boards: { ...v.boards, [id]: s.data().texts as string[] } }) },
          () => { watching.delete(id); setTimeout(() => !over && watchBoards(), 1000) }))
      }
    }
    stops.push(onSnapshot(doc(db, 'rooms', code), (s) => {
      if (!s.exists()) { if (!s.metadata.fromCache) set({ status: 'missing', room: null }); return }
      set({ room: { ...(s.data() as Room), code }, status: v.pid ? 'in' : v.status })
    }, () => set({ status: 'missing' })))
    stops.push(onSnapshot(at(code, 'devices', uid), (s) => {
      if (!s.exists()) { if (!s.metadata.fromCache && v.status !== 'missing') set({ status: 'stranger' }); return }
      const first = !v.pid
      set({ pid: s.data().pid, secret: s.data().key, status: v.room ? 'in' : 'loading' })
      if (!first) return
      list('players', (id, d) => ({ id, ...d, at: d.at?.toMillis?.() ?? 0 }) as Player, (all) => ({ players: all }))
      list('notes', (id, d) => ({ id, ...d }) as Note, (notes) => ({ notes }))
      list('events', (id, d, saving) => ({ id, ...d, at: saving ? Infinity : d.at?.toMillis?.() ?? 0 }) as Happening, (events) => ({ events }))
    }))
    return () => { over = true; stops.forEach((s) => s()); watching.forEach((s) => s()) }
  }, [code])
  return view
}
