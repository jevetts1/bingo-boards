import qrcode from 'qrcode-generator'
import { useMemo, useState } from 'react'
import type { Step } from '../App.tsx'
import { setReady, setState, type RoomView } from '../data/room.ts'
import { colorOf, INK } from '../model/colors.ts'
import { toWrite } from '../model/rules.ts'
import { stampUrl } from '../model/stamps.ts'
import type { Player, Room } from '../model/types.ts'

function Qr({ text }: { text: string }) {
  const [size, path] = useMemo(() => { const q = qrcode(0, 'M'); q.addData(text); q.make(); const n = q.getModuleCount(); let d = ''; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`; return [n, d] }, [text])
  return <svg className="qr" viewBox={`-2 -2 ${size + 4} ${size + 4}`} shapeRendering="crispEdges" role="img" aria-label="QR code for this room"><path fill={INK} d={path} /></svg>
}

export function Invite({ code, own }: { code: string; own?: string }) {
  const [copied, setCopied] = useState('')
  const url = `${location.origin}/${code}`
  const copy = async (what: string, text: string) => { try { await navigator.clipboard.writeText(text); setCopied(what); setTimeout(() => setCopied(''), 2000) } catch { prompt('Copy this link', text) } }
  return <div className="invite"><Qr text={url} /><div>
    <strong>{code}</strong><span>{url.replace(/^https?:\/\//, '')}</span>
    <button className="btn" onClick={() => (navigator.share ? navigator.share({ url }).catch(() => {}) : copy('room', url))}>{copied === 'room' ? 'Copied' : 'Share link'}</button>
    {own && <button className="link" onClick={() => copy('own', own)}>{copied === 'own' ? 'Copied. Open it on your other phone.' : 'Play on another phone'}</button>}
  </div></div>
}
export const names = (list: string[]) => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`)

export function Lobby({ view, room, me, go, leave }: { view: RoomView; room: Room; me: Player; go(s: Step): void; leave(): void }) {
  const total = toWrite(room.size), host = view.players.find((p) => p.id === room.host), slow = view.players.filter((p) => !p.ready), waiting = room.state === 'lobby'
  const all = [...view.players].sort((a, b) => (room.seats[a.id]?.n ?? 99) - (room.seats[b.id]?.n ?? 99))
  return <main className="page">
    <div className="top"><h1>Room {room.code}</h1><button className="link" onClick={leave}>Main menu</button></div>
    <Invite code={room.code} />
    <ul className="people">{all.map((p) => <li key={p.id}>{p.stamp ? <img alt="" src={stampUrl(p.stamp, colorOf(p.color))} /> : <i style={{ background: colorOf(p.color) }} />}<span>{p.name}</span><b>{p.ready ? 'Done' : `${p.wrote}/${total}`}</b></li>)}</ul>
    <div className="end tall">
      {waiting && host?.id === me.id && slow.length > 0 && <p>{slow.length === 1 && slow[0].id === me.id ? "You haven't finished your board." : `Not finished: ${names(slow.map((p) => (p.id === me.id ? 'you' : p.name)))}. They can join late.`}</p>}
      {waiting && host?.id !== me.id && me.ready && <p>Waiting for {host?.name} to start</p>}
      <div className="row"><button className="btn" onClick={() => { if (me.ready) setReady(room.code, me.id, false).catch(console.error); go(me.stamp ? 'squares' : 'stamp') }}>{me.ready ? 'Edit my board' : 'My board'}</button>
        {waiting && host?.id === me.id && <button className="btn go" id="start" onClick={() => setState(room.code, 'playing').catch(console.error)}>Start game</button>}</div>
    </div>
  </main>
}
