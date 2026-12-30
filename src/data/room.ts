import { collection, deleteDoc, deleteField, doc, onSnapshot, runTransaction, serverTimestamp, setDoc, updateDoc, writeBatch, type DocumentData, type DocumentSnapshot, type Transaction } from 'firebase/firestore'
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

export async function createRoom(name: string, size: Size, title: string): Promise<string> {
  for (let tries = 0; tries < 40; tries++) {
    const code = pick(WORDS)
    const made = await runTransaction(db, async (tx) => {
      if ((await tx.get(doc(db, 'rooms', code))).exists()) return false
      const pid = newId()
      tx.set(doc(db, 'rooms', code), { host: pid, name: title, size, state: 'lobby', seats: { [pid]: nextSeat([], pid) }, created: serverTimestamp() })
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
    const { seats, size } = room.data() as Room, was = (await tx.get(at(code, 'devices', uid))).data()
    if (was && was.pid in seats) return 'ok' // no seat means the host removed them, so they join as someone new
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
export const renameRoom = (code: string, name: string) => updateDoc(doc(db, 'rooms', code), { name })
/** Host only. Losing the seat is what removes them; the rest is tidying up and freeing their colour. */
export const removePlayer = (code: string, pid: string, notes: Note[]) =>
  runTransaction(db, async (tx) => {
    const color = (await tx.get(at(code, 'players', pid))).data()?.color as number | null | undefined
    tx.update(doc(db, 'rooms', code), { [`seats.${pid}`]: deleteField() })
    if (typeof color === 'number') tx.delete(at(code, 'colors', String(color)))
    for (const n of notes) if (n.on === pid || n.by === pid) tx.delete(at(code, 'notes', n.id))
    for (const kind of ['bingo', 'full']) tx.delete(at(code, 'events', `${pid}_${kind}`))
    for (const what of ['boards', 'keys', 'players']) tx.delete(at(code, what, pid))
  }, RUSH)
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
  status: 'loading' | 'missing' | 'stranger' | 'removed' | 'in'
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

const nothing = { players: [], boards: {}, notes: null, events: null }
/** Leaves out anyone without a seat, so a removed player disappears everywhere at the same moment. */
function seatedOnly(v: RoomView): RoomView {
  if (!v.room) return v
  const on = (pid: string) => pid in v.room!.seats
  return { ...v, players: v.players.filter((p) => on(p.id)), notes: v.notes && v.notes.filter((n) => on(n.on) && on(n.by)), events: v.events && v.events.filter((e) => on(e.pid)) }
}

export function useRoom(code: string): RoomView {
  const [view, setView] = useState(empty)
  useEffect(() => {
    let v = empty, over = false, missing = false, stranger = false, removed = false, following = '', wait = 0, checking = false
    const stops: (() => void)[] = [], lists: (() => void)[] = [], watching = new Map<string, () => void>()
    const seated = () => !!v.pid && !!v.room && v.pid in v.room.seats
    const set = (part: Partial<RoomView>) => {
      if (over) return
      v = { ...v, ...part }
      follow()
      v = { ...v, status: missing ? 'missing' : stranger ? 'stranger' : !v.pid || !v.room ? 'loading' : seated() ? 'in' : removed ? 'removed' : 'loading' }
      watchBoards(); setView(seatedOnly(v))
    }
    const list = <T,>(name: string, make: (id: string, d: DocumentData, saving: boolean) => T, put: (all: T[]) => Partial<RoomView>) =>
      lists.push(onSnapshot(collection(db, 'rooms', code, name), (s) => set(put(s.docs.map((d) => make(d.id, d.data({ serverTimestamps: 'estimate' }), d.metadata.hasPendingWrites)))), (e) => { console.warn(name, e.code); checkSeat() }))
    const unfollow = () => { lists.splice(0).forEach((s) => s()); watching.forEach((s) => s()); watching.clear() }

    /** Being refused usually means the host removed you. Reads the room in a transaction, because an ordinary read reuses the listener above, which can be left holding the update back. */
    function checkSeat(after = 100) {
      if (over || checking) return
      checking = true
      setTimeout(async () => {
        const s = await runTransaction(db, (tx) => tx.get(doc(db, 'rooms', code))).catch(() => null)
        checking = false
        if (over) return
        if (!s?.exists()) return checkSeat(3000)
        const room = { ...(s.data() as Room), code }
        if (v.pid in room.seats) setTimeout(() => { if (!over && seated()) { unfollow(); listen(); watchBoards() } }, 1500) // still in, so carry on listening
        set({ room })
      }, after)
    }
    function listen() {
      list('players', (id, d) => ({ id, ...d, at: d.at?.toMillis?.() ?? 0 }) as Player, (all) => ({ players: all }))
      list('notes', (id, d) => ({ id, ...d }) as Note, (notes) => ({ notes }))
      list('events', (id, d, saving) => ({ id, ...d, at: saving ? Infinity : d.at?.toMillis?.() ?? 0 }) as Happening, (events) => ({ events }))
    }
    /** Starts listening once you have a seat, and stops if the host takes it away. */
    function follow() {
      if (!v.pid || !v.room) return
      if (seated()) {
        clearTimeout(wait); wait = 0; removed = false
        if (following === v.pid) return
        unfollow(); following = v.pid; v = { ...v, ...nothing }; listen()
      } else if (following === v.pid) { unfollow(); removed = true }
      else if (!wait && !removed) wait = window.setTimeout(() => { removed = true; set({}) }, 2500) // just joined, and the seat is still on its way
    }
    // Boards are read one at a time, because each one opens up separately.
    function watchBoards() {
      if (!seated()) return
      for (const [id, stop] of watching) if (!(id in v.room!.seats)) { stop(); watching.delete(id) }
      for (const id of [v.pid, ...v.players.filter((p) => p.ready && p.id in v.room!.seats && v.room!.state !== 'lobby').map((p) => p.id)]) {
        if (watching.has(id)) continue
        watching.set(id, onSnapshot(at(code, 'boards', id), (s) => { if (s.exists()) set({ boards: { ...v.boards, [id]: s.data().texts as string[] } }) },
          () => { watching.delete(id); setTimeout(() => !over && watchBoards(), 1000) }))
      }
    }
    // Metadata changes too, or a remembered "not there" that the server agrees with is never confirmed and the page stays blank.
    const sure = { includeMetadataChanges: true }
    stops.push(onSnapshot(doc(db, 'rooms', code), sure, (s: DocumentSnapshot) => {
      if (!s.exists()) { if (!s.metadata.fromCache) { missing = true; set({ room: null }) } return }
      missing = false; set({ room: { ...(s.data() as Room), code } })
    }, () => { missing = true; set({}) }))
    stops.push(onSnapshot(at(code, 'devices', uid), sure, (s: DocumentSnapshot) => {
      if (!s.exists()) { if (!s.metadata.fromCache) { stranger = true; set({}) } return }
      stranger = false
      if (s.data().pid !== v.pid) { removed = false; clearTimeout(wait); wait = 0 }
      set({ pid: s.data().pid, secret: s.data().key })
    }))
    return () => { over = true; clearTimeout(wait); stops.forEach((s) => s()); unfollow() }
  }, [code])
  return view
}
