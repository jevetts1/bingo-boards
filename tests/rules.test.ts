import { readFileSync } from 'node:fs'
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing'
import { deleteDoc, deleteField, doc, getDoc, serverTimestamp, setDoc, updateDoc, writeBatch, type Firestore } from 'firebase/firestore'
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest'

let env: RulesTestEnvironment
const room = 'plum', key = (p: string) => `secret-key-for-${p}-0123456789`
const as = (uid: string) => env.authenticatedContext(uid).firestore() as unknown as Firestore
const at = (db: Firestore, ...p: string[]) => doc(db, 'rooms', room, ...p)
const texts = Array(9).fill('x'), stamp = 'f'.repeat(64)
const player = { name: 'Sam', color: null, stamp: '', ready: false, wrote: 0, ticks: 0, at: serverTimestamp() }
const seat = (n: number) => ({ n, x: n * 400, y: 0, r: 1 })

function join(uid: string, pid: string, n: number, host = false) {
  const db = as(uid), b = writeBatch(db)
  if (host) b.set(doc(db, 'rooms', room), { host: pid, size: 3, state: 'lobby', seats: { [pid]: seat(n) }, created: serverTimestamp() })
  else b.update(doc(db, 'rooms', room), { [`seats.${pid}`]: seat(n) })
  b.set(at(db, 'keys', pid), { key: key(pid) }); b.set(at(db, 'devices', uid), { pid, key: key(pid) }); b.set(at(db, 'players', pid), player); b.set(at(db, 'boards', pid), { texts: Array(9).fill('') })
  return b.commit()
}
const finish = async (uid: string, pid: string) => { const db = as(uid); await setDoc(at(db, 'boards', pid), { texts }); await updateDoc(at(db, 'players', pid), { ready: true, stamp }) }
const start = () => updateDoc(doc(as('u1'), 'rooms', room), { state: 'playing' })
const note = { on: 'p1', by: 'p2', text: 'cheat', bits: '', x: 10, y: 10, a: 0, made: 'm1' }

beforeAll(async () => { env = await initializeTestEnvironment({ projectId: 'demo-rules', firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 } }) })
afterAll(() => env.cleanup())
beforeEach(async () => { await env.clearFirestore(); await assertSucceeds(join('u1', 'p1', 0, true)); await assertSucceeds(join('u2', 'p2', 1)) })

it('keeps boards private until the game starts and that board is finished', async () => {
  await finish('u1', 'p1'); await setDoc(at(as('u2'), 'boards', 'p2'), { texts })
  await assertFails(getDoc(at(as('u2'), 'boards', 'p1')))
  await assertSucceeds(getDoc(at(as('u1'), 'boards', 'p1')))
  await start()
  await assertSucceeds(getDoc(at(as('u2'), 'boards', 'p1')))
  await assertFails(getDoc(at(as('u1'), 'boards', 'p2'))) // still being written
})
it('lets nobody write on a board that is not theirs', async () => {
  await assertFails(setDoc(at(as('u2'), 'boards', 'p1'), { texts })); await assertFails(setDoc(at(as('u2'), 'boards', 'p9'), { texts })); await assertFails(setDoc(at(as('u1'), 'boards', 'p1'), { texts: ['x'] }))
})
it('locks a finished board once the game has started', async () => {
  await finish('u1', 'p1'); await assertSucceeds(updateDoc(at(as('u1'), 'players', 'p1'), { ready: false })); await assertSucceeds(finish('u1', 'p1')); await start()
  await assertFails(setDoc(at(as('u1'), 'boards', 'p1'), { texts: Array(9).fill('changed') }))
  await assertFails(updateDoc(at(as('u1'), 'players', 'p1'), { ready: false }))
  await assertSucceeds(finish('u2', 'p2')) // late, but allowed to finish
})
it('lets you tick only your own board, and only while playing', async () => {
  await finish('u1', 'p1'); await finish('u2', 'p2')
  await assertFails(updateDoc(at(as('u1'), 'players', 'p1'), { ticks: 1 })); await start()
  await assertSucceeds(updateDoc(at(as('u1'), 'players', 'p1'), { ticks: 1 }))
  await assertFails(updateDoc(at(as('u2'), 'players', 'p1'), { ticks: 3 }))
  await updateDoc(doc(as('u1'), 'rooms', room), { state: 'ended' })
  await assertFails(updateDoc(at(as('u1'), 'players', 'p1'), { ticks: 3 }))
})
it('gives each colour to one person', async () => {
  const claim = (uid: string, pid: string, c: number) => { const db = as(uid), b = writeBatch(db); b.set(at(db, 'colors', String(c)), { pid }); b.update(at(db, 'players', pid), { color: c }); return b.commit() }
  await assertSucceeds(claim('u1', 'p1', 4)); await assertFails(claim('u2', 'p2', 4)); await assertSucceeds(claim('u2', 'p2', 5))
  await assertFails(updateDoc(at(as('u2'), 'players', 'p2'), { color: 4 }))
  await assertFails(deleteDoc(at(as('u2'), 'colors', '4')))
})
it('lets only the host start, end and reopen', async () => {
  await assertFails(updateDoc(doc(as('u2'), 'rooms', room), { state: 'playing' })); await assertSucceeds(start())
  await assertFails(updateDoc(doc(as('u2'), 'rooms', room), { state: 'ended' }))
  await assertSucceeds(updateDoc(doc(as('u1'), 'rooms', room), { state: 'ended' })); await assertSucceeds(start())
  await assertFails(updateDoc(doc(as('u1'), 'rooms', room), { state: 'lobby' }))
})
it('lets people add their own seat and no other', async () => {
  await assertFails(updateDoc(doc(as('u2'), 'rooms', room), { 'seats.p1': seat(9) }))
  await assertFails(updateDoc(doc(as('u3'), 'rooms', room), { 'seats.p9': seat(9) }))
  await assertSucceeds(join('u3', 'p3', 2))
})
it('lets notes be written by their author and moved or removed by the board owner', async () => {
  await finish('u1', 'p1'); await finish('u2', 'p2'); await start(); await join('u3', 'p3', 2)
  await assertFails(setDoc(at(as('u3'), 'notes', 'p1_p2'), note)); await assertSucceeds(setDoc(at(as('u2'), 'notes', 'p1_p2'), note))
  await assertFails(setDoc(at(as('u1'), 'notes', 'p1_p1'), { ...note, by: 'p1' }))
  await assertSucceeds(updateDoc(at(as('u1'), 'notes', 'p1_p2'), { x: 50, y: 60, a: 0.1 })); await assertFails(updateDoc(at(as('u1'), 'notes', 'p1_p2'), { text: 'I am great' }))
  await assertFails(updateDoc(at(as('u3'), 'notes', 'p1_p2'), { x: 0 })); await assertFails(deleteDoc(at(as('u3'), 'notes', 'p1_p2'))); await assertSucceeds(deleteDoc(at(as('u1'), 'notes', 'p1_p2')))
})
it("stops anyone announcing someone else's bingo", async () => {
  await start(); const e = (pid: string) => ({ pid, kind: 'full', key: 'k', at: serverTimestamp() })
  await assertFails(setDoc(at(as('u2'), 'events', 'p1_full'), e('p1'))); await assertSucceeds(setDoc(at(as('u2'), 'events', 'p2_full'), e('p2'))); await assertFails(deleteDoc(at(as('u1'), 'events', 'p2_full')))
  await assertFails(setDoc(at(as('u1'), 'events', 'p1_full'), { ...e('p1'), at: new Date(0) })) // pretending to be first
  await assertSucceeds(deleteDoc(at(as('u2'), 'events', 'p2_bingo'))) // unticking when there was nothing to take back
})
it('moves a player to another phone only with their key', async () => {
  await assertFails(setDoc(at(as('u9'), 'devices', 'u9'), { pid: 'p1', key: key('p2') })); await assertFails(getDoc(at(as('u2'), 'keys', 'p1')))
  await assertSucceeds(setDoc(at(as('u9'), 'devices', 'u9'), { pid: 'p1', key: key('p1') })); await assertSucceeds(updateDoc(at(as('u9'), 'players', 'p1'), { stamp }))
})
it('lets the host remove a player, who is then shut out until they join again', async () => {
  await finish('u1', 'p1'); await finish('u2', 'p2'); await start(); await assertSucceeds(join('u3', 'p3', 2)); await finish('u3', 'p3'); await setDoc(at(as('u2'), 'notes', 'p1_p2'), note); await setDoc(at(as('u2'), 'notes', 'p3_p2'), { ...note, on: 'p3' })
  await assertFails(deleteDoc(at(as('u1'), 'notes', 'p3_p2'))); await assertFails(deleteDoc(at(as('u1'), 'boards', 'p2'))) // only as part of a removal
  const remove = (uid: string, pid: string) => { const db = as(uid), b = writeBatch(db); b.update(doc(db, 'rooms', room), { [`seats.${pid}`]: deleteField() }); for (const n of ['notes/p1_p2', 'notes/p3_p2', `events/${pid}_bingo`, `events/${pid}_full`, `boards/${pid}`, `keys/${pid}`, `players/${pid}`]) b.delete(at(db, ...n.split('/'))); return b.commit() }
  await assertFails(remove('u2', 'p3')); await assertFails(remove('u1', 'p1')); await assertFails(updateDoc(doc(as('u1'), 'rooms', room), { seats: {} }))
  await assertFails(updateDoc(doc(as('u1'), 'rooms', room), { 'seats.p2': deleteField(), 'seats.p1': seat(7) }))
  await assertSucceeds(remove('u1', 'p2'))
  await assertFails(getDoc(at(as('u2'), 'players', 'p1'))); await assertFails(getDoc(at(as('u2'), 'boards', 'p1'))); await assertFails(setDoc(at(as('u2'), 'notes', 'p1_p2'), note)); await assertFails(setDoc(at(as('u2'), 'players', 'p2'), player))
  await assertSucceeds(join('u2', 'p4', 3)); await assertSucceeds(getDoc(at(as('u2'), 'players', 'p1')))
})
it('lets only the host name the room', async () => {
  const name = (uid: string, n: unknown) => updateDoc(doc(as(uid), 'rooms', room), { name: n })
  await assertSucceeds(name('u1', 'New Year')); await assertSucceeds(name('u1', '')); await assertFails(name('u2', 'Mine now')); await assertFails(name('u1', 'x'.repeat(25))); await assertFails(name('u1', 5))
})
it('shows strangers nothing but the room itself', async () => {
  await assertSucceeds(getDoc(doc(as('u9'), 'rooms', room))); await assertFails(getDoc(at(as('u9'), 'players', 'p1')))
  const out = env.unauthenticatedContext().firestore() as unknown as Firestore
  await assertFails(getDoc(doc(out, 'rooms', room))); expect(true).toBe(true)
})
