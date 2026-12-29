import { useEffect, useRef, useState } from 'react'
import type { Step } from '../App.tsx'
import { saveTexts, setReady, type RoomView } from '../data/room.ts'
import { colorOf } from '../model/colors.ts'
import { freeCell, toWrite } from '../model/rules.ts'
import { stampUrl } from '../model/stamps.ts'
import type { Player, Room } from '../model/types.ts'
import { fit } from '../table/pieces.ts'

const ruler = document.createElement('canvas').getContext('2d')!
export const written = (texts: string[]) => texts.filter((t) => t.trim()).length

export function SquaresScreen(props: { view: RoomView; room: Room; me: Player; go(s: Step): void }) {
  const saved = props.view.boards[props.me.id]
  return saved ? <Editor {...props} saved={saved} /> : null
}

function Editor({ view, room, me, go, saved }: { view: RoomView; room: Room; me: Player; go(s: Step): void; saved: string[] }) {
  const n = room.size, free = freeCell(n), total = toWrite(n)
  const [texts, setTexts] = useState(saved), firstGap = texts.findIndex((t, i) => i !== free && !t.trim())
  const [cur, setCur] = useState(firstGap < 0 ? 0 : firstGap), [fontReady, setFontReady] = useState(false)
  const line = useRef<HTMLInputElement>(null), latest = useRef(texts), timer = useRef(0), done = written(texts)
  const flush = () => { if (!timer.current) return; clearTimeout(timer.current); timer.current = 0; saveTexts(room.code, me.id, latest.current.map((t) => t.trim()), written(latest.current)).catch(console.error) }
  useEffect(() => { document.fonts.load('20px "Jersey 15"').then(() => setFontReady(true)); addEventListener('pagehide', flush); return () => { removeEventListener('pagehide', flush); flush() } }, []) // eslint-disable-line
  const type = (t: string) => { const next = texts.with(cur, t); setTexts(next); latest.current = next; clearTimeout(timer.current); timer.current = window.setTimeout(flush, 600) }
  const choose = (i: number) => { setCur(i); line.current?.focus({ preventScroll: true }) }
  const next = () => { for (let k = 1; k < n * n; k++) { const i = (cur + k) % (n * n); if (i !== free && !texts[i].trim()) return choose(i) } line.current?.blur() }
  const others = view.players.filter((p) => p.id !== me.id)
  return <main className="page">
    <div className="top"><h1>Write your squares</h1><span id="done">{done}/{total}</span></div>
    <form className="say" onSubmit={(e) => { e.preventDefault(); next() }}><input id="line" ref={line} value={texts[cur]} onChange={(e) => type(e.target.value)} maxLength={60} autoComplete="off" enterKeyHint="next" placeholder="What might happen?" aria-label="Square" /><button className="btn go">Next</button></form>
    <div className="gridbox"><div className="grid" data-font={fontReady} style={{ gridTemplateColumns: `repeat(${n},1fr)`, gridTemplateRows: `repeat(${n},1fr)` }}>{texts.map((t, i) => i === free
      ? <span key={i} className="free" style={{ fontSize: `${(17.5 / 75 / n) * 100}cqw` }}>Free</span>
      : <button key={i} type="button" data-cell={i} className={t.trim() ? '' : 'no'} aria-current={i === cur} aria-label={t || 'Empty square'} style={{ fontSize: `${(fit(ruler, t, 64, 65, 17.5).fs / 75 / n) * 100}cqw` }} onClick={() => choose(i)}>{t}</button>)}</div></div>
    {others.length > 0 && <button className="others" aria-label="Everyone else" onClick={() => go('room')}>{others.map((p) => <span key={p.id} aria-label={p.name}>{p.stamp ? <img alt="" src={stampUrl(p.stamp, colorOf(p.color))} /> : <i style={{ background: colorOf(p.color) }} />}{p.ready ? 'Done' : `${p.wrote}/${total}`}</span>)}</button>}
    <div className="end"><button className="btn" onClick={() => go('stamp')}>Stamp</button><button className="btn go" id="ready" disabled={done < total} onClick={async () => { flush(); await setReady(room.code, me.id, true).catch(console.error) }}>{room.state === 'lobby' ? 'Done' : 'Join the table'}</button></div>
  </main>
}
