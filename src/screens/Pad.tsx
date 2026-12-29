import { useEffect, useRef } from 'react'
import { G, type Bits } from '../model/stamps.ts'

type Props = { bits: Bits; onChange(bits: Bits): void; mirror?: boolean; fill?: boolean; paper: string; ink: string; lines: string; id: string }
/** Finger drawing. Strokes only ever add, so touching what you've drawn never rubs it out. */
export function Pad({ bits, onChange, mirror = false, fill = false, paper, ink, lines, id }: Props) {
  const ref = useRef<HTMLCanvasElement>(null), work = useRef(bits), at = useRef<[number, number] | null>(null)
  const draw = () => {
    const c = ref.current!, x = c.getContext('2d')!, u = 40, w = G * u
    x.fillStyle = paper; x.fillRect(0, 0, w, w); x.fillStyle = lines
    for (let i = 1; i < G; i++) { const t = i === G / 2 && mirror ? 7 : 2; x.fillRect(i * u - t / 2, 0, t, w); x.fillRect(0, i * u - 1, w, 2) }
    x.fillStyle = ink; work.current.forEach((b, i) => { if (b) x.fillRect((i % G) * u, Math.floor(i / G) * u, u, u) })
  }
  useEffect(() => { if (!at.current) work.current = bits; draw() })
  const cell = (x: number, y: number): [number, number] => { const r = ref.current!.getBoundingClientRect(), k = (v: number) => Math.min(G - 1, Math.max(0, Math.floor(v * G))); return [k((x - r.left) / r.width), k((y - r.top) / r.height)] }
  const put = (x: number, y: number) => { work.current[y * G + x] = 1; if (mirror) work.current[y * G + G - 1 - x] = 1 }
  const flood = (x: number, y: number) => {
    const todo = [[x, y]]
    if (mirror) todo.push([G - 1 - x, y])
    while (todo.length) { const [a, b] = todo.pop()!; if (a < 0 || b < 0 || a >= G || b >= G || work.current[b * G + a]) continue; work.current[b * G + a] = 1; todo.push([a + 1, b], [a - 1, b], [a, b + 1], [a, b - 1]) }
  }
  const lift = () => { if (at.current) { at.current = null; onChange(work.current) } }
  return <canvas id={id} ref={ref} className="pad" width={G * 40} height={G * 40} aria-label="Drawing grid"
    onPointerDown={(e) => {
      if (at.current) return
      try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* already gone */ }
      work.current = work.current.slice(); const p = cell(e.clientX, e.clientY)
      if (fill) { flood(...p); return onChange(work.current) }
      at.current = p; put(...p); draw()
    }}
    onPointerMove={(e) => {
      if (!at.current) return
      const all = e.nativeEvent.getCoalescedEvents?.() ?? []
      for (const q of all.length ? all : [e]) { const to = cell(q.clientX, q.clientY), [x, y] = at.current, n = Math.max(Math.abs(to[0] - x), Math.abs(to[1] - y)); for (let i = 1; i <= n; i++) put(Math.round(x + ((to[0] - x) * i) / n), Math.round(y + ((to[1] - y) * i) / n)); at.current = to }
      draw()
    }}
    onPointerUp={lift} onPointerCancel={lift} />
}
