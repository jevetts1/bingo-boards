import { useEffect, useRef, useState, type CSSProperties } from 'react'
import type { Step } from '../App.tsx'
import { claimColor, saveStamp, type RoomView } from '../data/room.ts'
import { colorOf, COLORS, INK } from '../model/colors.ts'
import { pick } from '../model/random.ts'
import { blank, isBlank, pack, stampUrl, starters, unpack, type Bits } from '../model/stamps.ts'
import type { Player, Room } from '../model/types.ts'
import { Pad } from './Pad.tsx'

export function StampScreen({ view, room, me, go }: { view: RoomView; room: Room; me: Player; go(s: Step): void }) {
  const [bits, setBits] = useState<Bits>(() => (me.stamp ? unpack(me.stamp) : blank())), [past, setPast] = useState<Bits[]>([])
  const [mirror, setMirror] = useState(false), [fill, setFill] = useState(false), [wanted, setWanted] = useState<number | null>(null)
  const claiming = useRef(false), next = useRef<number | null>(null), holder = (c: number) => view.players.find((p) => p.color === c)
  const change = (b: Bits) => { setPast([...past, bits].slice(-40)); setBits(b) }
  // Your pick stays on screen while it saves, and is only taken back if someone else got it first. Tap quickly and the last one wins.
  const claim = async (c: number) => {
    setWanted(c); next.current = c
    if (claiming.current) return
    claiming.current = true
    while (next.current !== null) {
      const want = next.current; next.current = null
      const got = await claimColor(room.code, me, want).catch((e) => { console.error(e); return false })
      if (!got && next.current === null) setWanted(null)
    }
    claiming.current = false
  }
  useEffect(() => { if (me.color === null && wanted === null) claim(pick(COLORS.map((_, i) => i).filter((i) => !holder(i)))) }) // start with a free colour
  const mine = wanted ?? me.color, empty = isBlank(bits), color = colorOf(mine)
  return <main className="page stamp" style={{ '--me': color } as CSSProperties}>
    <h1>Draw your stamp</h1>
    <Pad id="stampPad" bits={bits} onChange={change} mirror={mirror} fill={fill} paper="#ffffff" lines="#e4e1ea" ink={mine === null ? INK : color} />
    <div className="four">
      <button aria-pressed={mirror} onClick={() => setMirror(!mirror)}>Mirror</button><button aria-pressed={fill} onClick={() => setFill(!fill)}>Fill</button>
      <button disabled={!past.length} onClick={() => { setBits(past[past.length - 1]); setPast(past.slice(0, -1)) }}>Undo</button><button disabled={empty} onClick={() => change(blank())}>Clear</button>
    </div>
    <div className="starts" aria-label="Start from a shape">{starters().map(([name, hex]) => <button key={name} aria-label={name} onClick={() => change(unpack(hex))}><img alt="" src={stampUrl(hex, INK)} /></button>)}</div>
    <div className="swatches" aria-label="Your colour">{COLORS.map(([name, c], i) => {
      const h = holder(i), other = h && h.id !== me.id, art = other ? h.stamp : i === mine && !empty ? pack(bits) : ''
      return <button key={name} data-color={i} style={{ background: c }} aria-pressed={i === mine} disabled={!!other} aria-label={other ? `${name}, taken by ${h.name}` : name} onClick={() => i !== mine && claim(i)}>{art ? <img alt="" src={stampUrl(art, INK)} /> : other ? h.name[0] : null}</button>
    })}</div>
    <div className="end"><button className="btn" onClick={() => go('room')}>Room {room.code}</button><button className="btn go" id="next" disabled={empty || me.color === null} onClick={() => { saveStamp(room.code, me.id, pack(bits)).catch(console.error); go('squares') }}>Next</button></div>
  </main>
}
