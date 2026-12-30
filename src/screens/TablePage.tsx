import { useEffect, useRef, useState } from 'react'
import { leaveNote, moveNote, removeNote, saveTicks, setState, type RoomView } from '../data/room.ts'
import { seenList } from '../data/seen.ts'
import { colorOf, INK, mix } from '../model/colors.ts'
import { flip, ranking } from '../model/rules.ts'
import { S } from '../model/seats.ts'
import { blank, isBlank, pack, stampUrl } from '../model/stamps.ts'
import type { Player, Room } from '../model/types.ts'
import { Table, type Banner } from '../table/table.ts'
import { Invite, People } from './Lobby.tsx'
import { Pad } from './Pad.tsx'
import { PodiumScreen } from './Podium.tsx'

type Props = { view: RoomView; room: Room; me: Player }
const firstVisit = (code: string) => { try { const k = `bingo:${code}:arrived`, was = localStorage.getItem(k); localStorage.setItem(k, '1'); return !was } catch { return true } }

export function TablePage({ view, room, me, leave }: Props & { leave(): void }) {
  const canvas = useRef<HTMLCanvasElement>(null), table = useRef<Table | null>(null), now = useRef({ view, room, me }), ticks = useRef(me.ticks), saving = useRef(0), hush = useRef(0)
  const [focus, setFocus] = useState<string | null>(null), [unseen, setUnseen] = useState(0), [banner, setBanner] = useState<Banner | null>(null), [show, setShow] = useState(false)
  const [open, setOpen] = useState<'ranks' | 'note' | 'podium' | null>(null), [late, setLate] = useState(false), [saved, setSaved] = useState(0)
  now.current = { view, room, me }
  // While a tap is being saved, updates can still carry the ticks from before it. Taking those would lose the tap.
  useEffect(() => { if (!saving.current) ticks.current = me.ticks }, [me.ticks, saved])

  useEffect(() => {
    const code = room.code, fail = (e: unknown) => console.error(e)
    const t = new Table(canvas.current!, {
      tick(i) { const { room, me } = now.current, was = ticks.current, next = flip(was, i); ticks.current = next; if (next > was) navigator.vibrate?.(18); saving.current++; saveTicks(room, { ...me, ticks: was }, next).catch(fail).finally(() => { if (!--saving.current) setSaved((n) => n + 1) }) },
      moveNote: (id, x, y, a) => { moveNote(code, id, x, y, a).catch(fail) },
      removeNote: (id) => { removeNote(code, id).catch(fail) },
      focus: setFocus, unseen: setUnseen,
      show(on) { setShow(on); if (on) setOpen(null) },
      banner(b) {
        setBanner((was) => (b && was && was.pid === now.current.me.id && b.pid !== was.pid && !b.long ? was : b))
        clearTimeout(hush.current)
        if (b && !b.long) hush.current = window.setTimeout(() => setBanner(null), 4600)
      },
    }, seenList(code, 'full'), seenList(code, 'note'), firstVisit(code))
    table.current = t
    if (import.meta.env.DEV) Object.assign(window, { table: t })
    const wait = setTimeout(() => setLate(true), 3000)
    return () => { clearTimeout(wait); clearTimeout(hush.current); t.destroy() }
  }, [room.code])

  // Put every board down together, rather than one at a time as they load.
  const loaded = view.notes && view.events && view.boards[me.id] && (late || view.players.every((p) => !p.ready || view.boards[p.id] !== undefined))
  useEffect(() => { if (loaded) table.current!.sync({ room, meId: me.id, players: view.players, boards: view.boards, notes: view.notes!, events: view.events! }) }, [view, loaded]) // eslint-disable-line
  useEffect(() => { table.current!.hold(open === 'note' || open === 'podium') }, [open])
  useEffect(() => { table.current!.cover(!!banner) }, [banner])
  useEffect(() => {
    if (room.state !== 'ended') return setOpen((o) => (o === 'podium' ? null : o))
    const wait = setInterval(() => { if (table.current!.busy) return; clearInterval(wait); setOpen('podium') }, 200)
    return () => clearInterval(wait)
  }, [room.state])

  const target = view.players.find((p) => p.id === focus)
  useEffect(() => { if (open === 'note' && !target) setOpen(null) }, [open, target]) // they were removed while you were writing
  const shown = banner && view.players.find((p) => p.id === banner.pid)
  return <div className="tablepage">
    <canvas ref={canvas} id="table" role="application" aria-label="Table of bingo boards. Pinch to zoom, swipe to move." />
    {shown && <button className="banner" style={{ background: colorOf(shown.color) }} onClick={() => { if (!show) { table.current!.goTo(shown.id); setBanner(null) } }}><img alt="" src={stampUrl(shown.stamp, INK)} /><span role="status">{banner.text}</span>{shown.id !== me.id && !show && <small>See board</small>}</button>}
    <nav className="bar">
      <button className="btn go" id="home" onClick={() => table.current!.goHome()}>My board{unseen > 0 && <b aria-label={`${unseen} new notes`}>{unseen}</b>}</button>
      {target && target.id !== me.id && <button className="btn" id="addNote" onClick={() => setOpen('note')}>Add note</button>}
      <button className="btn" id="ranks" onClick={() => setOpen('ranks')}>Leaderboard</button>
    </nav>
    {open === 'podium' && <PodiumScreen view={view} room={room} close={() => setOpen(null)} leave={leave} />}
    {(open === 'ranks' || open === 'note') && <div className="veil" onClick={() => setOpen(null)} />}
    {open === 'ranks' && <Leaderboard view={view} room={room} me={me} leave={leave} podium={() => setOpen('podium')} close={() => setOpen(null)} visit={(id) => { setOpen(null); table.current!.goTo(id) }} />}
    {open === 'note' && target && <NoteBox to={target} me={me} close={() => setOpen(null)} stick={(body) => { setOpen(null); leaveNote(room.code, { on: target.id, by: me.id, ...body, x: 70 + Math.random() * (S - 140), y: 70 + Math.random() * (S - 140), a: Math.random() * 0.4 - 0.2 }).catch(console.error) }} />}
  </div>
}

function Leaderboard({ view, room, me, close, visit, leave, podium }: Props & { leave(): void; podium(): void; close(): void; visit(id: string): void }) {
  const [more, setMore] = useState<'invite' | 'end' | 'players' | null>(null), over = room.state === 'ended', host = room.host === me.id
  return <section className="panel low" aria-label="Leaderboard">
    <header><h1>{more === 'players' ? 'Players' : over ? 'Final leaderboard' : 'Leaderboard'}</h1><button className="link" onClick={close}>Close</button></header>
    {more === 'players' ? <People view={view} room={room} me={me} /> : <ol className="ranks">{ranking(view.players, room.size).map((p) => <li key={p.id}><button data-player={p.name} onClick={() => visit(p.id)}><span>{p.name}</span><span className="n">{p.lines} {p.lines === 1 ? 'bingo' : 'bingos'}</span><span className="c">{Array.from({ length: p.count }, (_, i) => <img key={i} alt="" src={stampUrl(p.stamp, colorOf(p.color))} />)}</span></button></li>)}</ol>}
    {more === 'invite' && <Invite room={room} own={`${location.origin}/${room.code}#me=${me.id}.${view.secret}`} />}
    {more === 'end' && <div className="sure"><p>End the game for everyone?</p><div className="row"><button className="btn light" onClick={() => setMore(null)}>Cancel</button><button className="btn go" id="endNow" onClick={() => { setMore(null); setState(room.code, 'ended').catch(console.error) }}>End game</button></div></div>}
    {more === 'players' && <div className="row menu"><button className="btn light" onClick={() => setMore(null)}>Back</button></div>}
    {more !== 'end' && more !== 'players' && <div className="row menu">{over && <button className="btn light" onClick={podium}>Podium</button>}<button className="btn light" onClick={() => setMore(more ? null : 'invite')}>Invite</button><button className="btn light" onClick={leave}>Main menu</button>{host && <button className="btn light" id="players" onClick={() => setMore('players')}>Players</button>}{host && (over ? <button className="btn light" id="reopen" onClick={() => { setState(room.code, 'playing').catch(console.error); close() }}>Reopen game</button> : <button className="btn light" id="end" onClick={() => setMore('end')}>End game</button>)}</div>}
  </section>
}

function NoteBox({ to, me, close, stick }: { to: Player; me: Player; close(): void; stick(body: { text: string; bits: string }): void }) {
  const [drawing, setDrawing] = useState(false), [text, setText] = useState(''), [bits, setBits] = useState(blank)
  const color = colorOf(me.color), empty = drawing ? isBlank(bits) : !text.trim()
  return <section className="panel high" aria-label={`Note for ${to.name}`}>
    <header><h1>Note for {to.name}</h1><button className="link" onClick={close}>Cancel</button></header>
    <div className="paper" style={{ background: color }}>{drawing ? <Pad id="notePad" bits={bits} onChange={setBits} paper={color} ink={INK} lines={mix(color, INK, 0.1)} /> : <textarea id="noteText" value={text} onChange={(e) => setText(e.target.value.replace(/\n/g, ' '))} maxLength={40} placeholder="Write a note" aria-label="Note" autoFocus />}</div>
    <div className="two"><button aria-pressed={!drawing} onClick={() => setDrawing(false)}>Write</button><button aria-pressed={drawing} onClick={() => setDrawing(true)}>Draw</button></div>
    <div className="row">{drawing && <button className="btn light" id="clearNote" disabled={empty} onClick={() => setBits(blank())}>Clear</button>}<button className="btn go" id="stick" disabled={empty} onClick={() => stick(drawing ? { text: '', bits: pack(bits) } : { text: text.trim(), bits: '' })}>Stick it on</button></div>
  </section>
}
