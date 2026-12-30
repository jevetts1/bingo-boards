import qrcode from 'qrcode-generator'
import { useMemo, useState, type FormEvent } from 'react'
import type { Step } from '../App.tsx'
import { removePlayer, renameRoom, setReady, setState, type RoomView } from '../data/room.ts'
import { colorOf, INK } from '../model/colors.ts'
import { roomTitle, toWrite } from '../model/rules.ts'
import { stampUrl } from '../model/stamps.ts'
import type { Player, Room } from '../model/types.ts'

function Qr({ text }: { text: string }) {
  const [size, path] = useMemo(() => { const q = qrcode(0, 'M'); q.addData(text); q.make(); const n = q.getModuleCount(); let d = ''; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`; return [n, d] }, [text])
  return <svg className="qr" viewBox={`-2 -2 ${size + 4} ${size + 4}`} shapeRendering="crispEdges" role="img" aria-label="QR code for this room"><path fill={INK} d={path} /></svg>
}

export function Invite({ room, own }: { room: Room; own?: string }) {
  const [copied, setCopied] = useState('')
  const { code } = room, url = `${location.origin}/${code}`
  const copy = async (what: string, text: string) => { try { await navigator.clipboard.writeText(text); setCopied(what); setTimeout(() => setCopied(''), 2000) } catch { prompt('Copy this link', text) } }
  return <div className="invite"><Qr text={url} /><div>
    <strong>{code}</strong><span>{url.replace(/^https?:\/\//, '')}</span>
    <button className="btn" onClick={() => (navigator.share ? navigator.share({ title: roomTitle(room), url }).catch(() => {}) : copy('room', url))}>{copied === 'room' ? 'Copied' : 'Share link'}</button>
    {own && <button className="link" onClick={() => copy('own', own)}>{copied === 'own' ? 'Copied. Open it on your other phone.' : 'Play on another phone'}</button>}
  </div></div>
}
export const names = (list: string[]) => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`)

function Title({ room, canName, leave }: { room: Room; canName: boolean; leave(): void }) {
  const [draft, setDraft] = useState<string | null>(null)
  const save = (e: FormEvent) => { e.preventDefault(); renameRoom(room.code, draft!.trim()).catch(console.error); setDraft(null) }
  return <>
    <div className="top"><h1>{roomTitle(room)}</h1><button className="link" onClick={leave}>Main menu</button></div>
    {canName && (draft === null
      ? <button className="link name" onClick={() => setDraft(room.name ?? '')}>{room.name ? 'Rename room' : 'Name this room'}</button>
      : <form className="say" onSubmit={save}><input id="roomName" aria-label="Room name" placeholder="Room name" value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={24} autoComplete="off" enterKeyHint="done" autoFocus /><button className="btn go">Save</button></form>)}
  </>
}

/** Everyone in the room. The host can remove people here. */
export function People({ view, room, me }: { view: RoomView; room: Room; me: Player }) {
  const [asking, setAsking] = useState(''), [failed, setFailed] = useState(''), total = toWrite(room.size), host = room.host === me.id
  const all = [...view.players].sort((a, b) => (room.seats[a.id]?.n ?? 99) - (room.seats[b.id]?.n ?? 99))
  const remove = (p: Player) => { setAsking(''); setFailed(''); removePlayer(room.code, p.id, view.notes ?? []).catch((e) => { console.error(e); setFailed(p.name) }) }
  return <>
    <ul className="people">{all.map((p) => asking === p.id
      ? <li key={p.id} className="ask"><span>Remove {p.name}?</span><button onClick={() => setAsking('')}>Cancel</button><button className="yes" onClick={() => remove(p)}>Remove</button></li>
      : <li key={p.id}>{p.stamp ? <img alt="" src={stampUrl(p.stamp, colorOf(p.color))} /> : <i style={{ background: colorOf(p.color) }} />}<span>{p.name}</span><b>{p.ready ? 'Done' : `${p.wrote}/${total}`}</b>
        {host && p.id !== me.id && <button className="x" aria-label={`Remove ${p.name}`} onClick={() => setAsking(p.id)}><svg viewBox="0 0 7 7" shapeRendering="crispEdges"><path fill={INK} d="M0 0h1v1h1v1h1v1h1V2h1V1h1V0h1v1H6v1H5v1H4v1h1v1h1v1h1v1H6V6H5V5H4V4H3v1H2v1H1v1H0V6h1V5h1V4h1V3H2V2H1V1H0z" /></svg></button>}</li>)}</ul>
    {failed && <p role="alert">Couldn't remove {failed}. Try again.</p>}
  </>
}

export function Lobby({ view, room, me, go, leave }: { view: RoomView; room: Room; me: Player; go(s: Step): void; leave(): void }) {
  const host = view.players.find((p) => p.id === room.host), slow = view.players.filter((p) => !p.ready), waiting = room.state === 'lobby'
  return <main className="page">
    <Title room={room} canName={host?.id === me.id} leave={leave} />
    <Invite room={room} />
    <People view={view} room={room} me={me} />
    <div className="end tall">
      {waiting && host?.id === me.id && slow.length > 0 && <p>{slow.length === 1 && slow[0].id === me.id ? "You haven't finished your board." : `Not finished: ${names(slow.map((p) => (p.id === me.id ? 'you' : p.name)))}. They can join late.`}</p>}
      {waiting && host?.id !== me.id && me.ready && <p>Waiting for {host?.name} to start</p>}
      <div className="row"><button className="btn" onClick={() => { if (me.ready) setReady(room.code, me.id, false).catch(console.error); go(me.stamp ? 'squares' : 'stamp') }}>{me.ready ? 'Edit my board' : 'My board'}</button>
        {waiting && host?.id === me.id && <button className="btn go" id="start" onClick={() => setState(room.code, 'playing').catch(console.error)}>Start game</button>}</div>
    </div>
  </main>
}
