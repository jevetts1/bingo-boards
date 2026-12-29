import { initializeApp } from 'firebase/app'
import { connectAuthEmulator, getAuth, signInAnonymously } from 'firebase/auth'
import { connectFirestoreEmulator, initializeFirestore, persistentLocalCache, persistentMultipleTabManager, type Firestore } from 'firebase/firestore'

const local = import.meta.env.DEV || import.meta.env.MODE === 'emulator'
export let db: Firestore
export let uid = ''

/** Signs this phone in without an account. Must finish before anything reads the database. */
export async function connect() {
  const config = local ? { projectId: 'demo-bingo', apiKey: 'demo' } : await fetch('/__/firebase/init.json').then((r) => r.json())
  const app = initializeApp(config)
  // Kept on the phone too, so ticks survive a dropped connection or a reload.
  // Long polling, because the default streaming held back the latest updates in WebKit, which every iPhone browser uses.
  db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }), experimentalForceLongPolling: true })
  const auth = getAuth(app)
  if (local) { connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true }); connectFirestoreEmulator(db, '127.0.0.1', 8080) }
  await auth.authStateReady()
  uid = (auth.currentUser ?? (await signInAnonymously(auth)).user).uid
}
