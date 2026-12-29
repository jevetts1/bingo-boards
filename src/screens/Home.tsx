import { useState, type FormEvent } from 'react'
import { createRoom, joinRoom } from '../data/room.ts'
import type { Size } from '../model/types.ts'

const remembered = () => { try { return localStorage.getItem('bingo:name') ?? '' } catch { return '' } }
const remember = (name: string) => { try { localStorage.setItem('bingo:name', name) } catch { /* private browsing */ } }

/** So the main menu can take you back to the room you left. */
export const lastRoom = {
  get: () => { try { return localStorage.getItem('bingo:last') ?? '' } catch { return '' } },
  set: (code: string) => { try { localStorage.setItem('bingo:last', code) } catch { /* private browsing */ } },
}

export function Message({ title, button, onClick }: { title: string; button: string; onClick(): void }) {
  return <main className="page"><h1>{title}</h1><button className="btn" onClick={onClick}>{button}</button></main>
}

export function Home({ go }: { go(code: string): void }) {
  const [mode, setMode] = useState<'start' | 'join' | null>(null)
  const [name, setName] = useState(remembered), [size, setSize] = useState<Size>(4), [code, setCode] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState(''), last = lastRoom.get()
  const start = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setError(''); remember(name.trim())
    try { go(await createRoom(name.trim(), size)) } catch (err) { console.error(err); setError("Couldn't start a room. Try again."); setBusy(false) }
  }
  return <main className="page">
    <h1 className="big">Bingo Boards</h1>
    {mode === null && <div className="stack">{last && <button className="btn go" onClick={() => go(last)}>Back to room {last}</button>}<button className={last ? 'btn' : 'btn go'} onClick={() => setMode('start')}>Start a room</button><button className="btn" onClick={() => setMode('join')}>Join a room</button></div>}
    {mode === 'start' && <form className="stack" onSubmit={start}>
      <label>Your name<input id="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={14} autoComplete="given-name" autoFocus /></label>
      <fieldset><legend>Board size</legend><div className="three">{([3, 4, 5] as Size[]).map((n) => <button type="button" key={n} aria-pressed={size === n} onClick={() => setSize(n)}>{n}x{n}</button>)}</div></fieldset>
      <button className="btn go" disabled={!name.trim() || busy}>Start room</button>
      <button type="button" className="link" onClick={() => setMode(null)}>Back</button>
    </form>}
    {mode === 'join' && <form className="stack" onSubmit={(e) => { e.preventDefault(); go(code.trim().toLowerCase()) }}>
      <label>Room code<input id="code" value={code} onChange={(e) => setCode(e.target.value.replace(/[^a-z]/gi, ''))} maxLength={4} autoCapitalize="none" autoCorrect="off" autoComplete="off" autoFocus /></label>
      <button className="btn go" disabled={code.length !== 4}>Next</button>
      <button type="button" className="link" onClick={() => setMode(null)}>Back</button>
    </form>}
    {error && <p role="alert">{error}</p>}
  </main>
}

export function Join({ code, leave }: { code: string; leave(): void }) {
  const [name, setName] = useState(remembered), [busy, setBusy] = useState(false), [error, setError] = useState('')
  const join = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setError(''); remember(name.trim())
    try { if ((await joinRoom(code, name.trim())) === 'full') { setError('This room is full.'); setBusy(false) } } catch (err) { console.error(err); setError("Couldn't join. Try again."); setBusy(false) }
  }
  return <main className="page"><h1>Room {code}</h1><form className="stack" onSubmit={join}>
    <label>Your name<input id="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={14} autoComplete="given-name" autoFocus /></label>
    <button className="btn go" disabled={!name.trim() || busy}>Join</button>
    <button type="button" className="link" onClick={leave}>Main menu</button>
    {error && <p role="alert">{error}</p>}
  </form></main>
}
