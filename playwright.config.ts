import { defineConfig } from '@playwright/test'

// Needs the emulators running: npm run emulators
// WEBKIT=/path/to/pw_run.sh runs the same games in Safari's engine.
const webkit = process.env.WEBKIT
export default defineConfig({
  // The local database drops idle connections, which WebKit sometimes reuses, and Firestore then waits before reconnecting. The live one does not.
  retries: webkit ? 2 : 0,
  testDir: 'tests', testMatch: '*.e2e.ts', timeout: 60_000, fullyParallel: true, workers: 8, reporter: 'list',
  use: { baseURL: 'http://127.0.0.1:5190', viewport: { width: 390, height: 740 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2, ...(webkit ? { browserName: 'webkit' as const, launchOptions: { executablePath: webkit } } : { permissions: ['clipboard-read', 'clipboard-write'] }) },
  webServer: { command: 'npx vite', url: 'http://127.0.0.1:5190', reuseExistingServer: true },
})
