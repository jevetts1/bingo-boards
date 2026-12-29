import { useEffect, useState } from 'react'
import { takeOver, useRoom } from './data/room.ts'
import { colorOf } from './model/colors.ts'
import { Home, Join, lastRoom, Message } from './screens/Home.tsx'
import { Lobby } from './screens/Lobby.tsx'
import { SquaresScreen } from './screens/Squares.tsx'
import { StampScreen } from './screens/Stamp.tsx'
import { TablePage } from './screens/TablePage.tsx'

const codeInUrl = () => location.pathname.split('/')[1].toLowerCase()

export function App() {
  const [code, setCode] = useState(codeInUrl)
  useEffect(() => { const back = () => setCode(codeInUrl()); addEventListener('popstate', back); return () => removeEventListener('popstate', back) }, [])
  const go = (to: string) => { history.pushState(null, '', `/${to}`); setCode(to) }
  return code ? <RoomPage key={code} code={code} leave={() => go('')} /> : <Home go={go} />
}

export type Step = 'room' | 'stamp' | 'squares'
function RoomPage({ code, leave }: { code: string; leave(): void }) {
  const view = useRoom(code)
  const [step, setStep] = useState<Step | null>(null)
  const [offline, setOffline] = useState(!navigator.onLine)
  useEffect(() => { // a "Play on another phone" link
    const m = location.hash.match(/^#me=(\w+)\.([\w-]+)$/)
    if (m) { history.replaceState(null, '', location.pathname); takeOver(code, m[1], m[2]).catch(console.error) }
  }, [code])
  useEffect(() => { const f = () => setOffline(!navigator.onLine); addEventListener('online', f); addEventListener('offline', f); return () => { removeEventListener('online', f); removeEventListener('offline', f) } }, [])

  const me = view.players.find((p) => p.id === view.pid)
  useEffect(() => { document.documentElement.style.setProperty('--me', me && me.color !== null ? colorOf(me.color) : '#ffffff'); return () => { document.documentElement.style.removeProperty('--me') } }, [me?.color]) // eslint-disable-line

  useEffect(() => { if (view.status === 'in') lastRoom.set(code); if (view.status === 'missing' && lastRoom.get() === code) lastRoom.set('') }, [code, view.status])

  if (view.status === 'missing') return <Message title={`No room called ${code}`} button="Main menu" onClick={leave} />
  if (view.status === 'stranger') return <Join code={code} leave={leave} />
  const { room } = view
  if (view.status !== 'in' || !room || !me) return null
  const at: Step | 'table' = me.ready ? (room.state === 'lobby' ? 'room' : 'table') : (step ?? (me.stamp ? 'squares' : room.host === me.id && !me.wrote ? 'room' : 'stamp'))
  return <>
    {at === 'room' && <Lobby view={view} room={room} me={me} go={setStep} leave={leave} />}
    {at === 'stamp' && <StampScreen view={view} room={room} me={me} go={setStep} />}
    {at === 'squares' && <SquaresScreen view={view} room={room} me={me} go={setStep} />}
    {at === 'table' && <TablePage view={view} room={room} me={me} leave={leave} />}
    {offline && <p className="offline" role="status">No connection. Your changes will send when it's back.</p>}
  </>
}
