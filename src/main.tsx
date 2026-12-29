import '@fontsource/jersey-15/400.css'
import { createRoot } from 'react-dom/client'
import { App } from './App.tsx'
import { connect } from './data/firebase.ts'
import './styles.css'

const root = createRoot(document.getElementById('root')!)
connect().then(() => root.render(<App />), (e) => {
  console.error(e)
  root.render(<main className="page"><h1>Can't connect</h1><p>Check your signal, then reload.</p><button className="btn go" onClick={() => location.reload()}>Reload</button></main>)
})
