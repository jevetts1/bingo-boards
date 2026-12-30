import { useEffect, useRef, useState } from 'react'
import type { RoomView } from '../data/room.ts'
import { colorOf } from '../model/colors.ts'
import { ranking, score, scoreWords } from '../model/rules.ts'
import { stampUrl } from '../model/stamps.ts'
import type { Room } from '../model/types.ts'
import { Podium } from '../table/podium.ts'

const PLACES = ['First', 'Second', 'Third']
export function PodiumScreen({ view, room, close, leave }: { view: RoomView; room: Room; close(): void; leave(): void }) {
  const canvas = useRef<HTMLCanvasElement>(null), foot = useRef<HTMLElement>(null), [won, setWon] = useState(false), [turn, setTurn] = useState(0)
  const all = ranking(view.players, room.size).map((p) => ({ id: p.id, name: p.name, color: colorOf(p.color), stamp: p.stamp, score: scoreWords(score(p.ticks, room.size)) })), key = JSON.stringify(all)
  useEffect(() => {
    setWon(false)
    const p = new Podium(canvas.current!, all, room.code, () => foot.current!.offsetTop, () => setWon(true))
    return () => p.destroy()
  }, [key, turn]) // eslint-disable-line
  return <section className="podium" aria-label="Final leaderboard">
    <canvas ref={canvas} aria-hidden="true" />
    <h1>Final leaderboard</h1>
    <p className="said" role="status">{all.slice(0, 3).map((p, i) => `${PLACES[i]}: ${p.name}, ${p.score.join(' ')}`).join('. ')}</p>
    <footer ref={foot}>
      {all.length > 3 && <ol className={won ? 'rest in' : 'rest'} start={4}>{all.slice(3).map((p, i) => <li key={p.id} style={{ transitionDelay: `${i * 70}ms` }}><img alt="" src={stampUrl(p.stamp, p.color)} /><span>{p.name}</span><b>{p.score.join(' ')}</b></li>)}</ol>}
      <div className="row"><button className="btn go" id="boards" onClick={close}>See the boards</button><button className="btn" onClick={() => setTurn(turn + 1)}>Replay</button><button className="btn" onClick={leave}>Main menu</button></div>
    </footer>
  </section>
}
