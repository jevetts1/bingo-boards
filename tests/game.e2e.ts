import { expect, test, type Browser, type Page } from '@playwright/test'

/* eslint-disable @typescript-eslint/no-explicit-any */
declare const table: any
const SHOTS = process.env.SHOTS
const shot = async (p: Page, name: string) => { if (SHOTS) await p.screenshot({ path: `${SHOTS}/${name}.png` }) }
async function phone(browser: Browser, who: string) {
  const ctx = await browser.newContext(), page = await ctx.newPage()
  watch(page, who)
  return { ctx, page }
}
function watch(page: Page, who: string) { page.on('pageerror', (e) => { if (/access control checks/.test(e.message)) return /* WebKit's wording for a request cut off by a reload */; throw new Error(`${who}: ${e.message}`) }); page.on('console', (m) => { if (m.type() === 'error' && !/ERR_|WebChannel|Failed to load/.test(m.text())) console.log(who, m.text()) }) }
async function host(page: Page, name: string, size = 3) {
  await page.goto('/'); await shot(page, 'home'); await page.getByRole('button', { name: 'Start a room' }).click(); await page.fill('#name', name); await shot(page, 'start'); await page.getByRole('button', { name: `${size}x${size}` }).click(); await page.getByRole('button', { name: 'Start room' }).click()
  await page.waitForURL(/\/[a-z]{4}$/)
  await page.getByRole('button', { name: 'My board' }).click()
  return new URL(page.url()).pathname.slice(1)
}
async function join(page: Page, code: string, name: string) { await page.goto(`/${code}`); await page.fill('#name', name); await page.getByRole('button', { name: 'Join' }).click(); await expect(page.getByText('Draw your stamp')).toBeVisible() }
async function make(page: Page, shape: string, who: string, size = 3) {
  await page.getByRole('button', { name: shape, exact: true }).click(); await expect(page.locator('#next')).toBeEnabled(); await page.click('#next')
  const free = size % 2 ? (size * size - 1) / 2 : -1
  for (let i = 0; i < size * size; i++) if (i !== free) { await page.fill('#line', `${who} thing ${i}`); await page.keyboard.press('Enter') }
  await page.click('#ready')
}
const settled = (p: Page, boards: number) => expect.poll(() => p.evaluate((n) => { const t = (window as any).table; return !!t?.pieces && t.pieces.length === n && !t.cam.flight && !t.opening && !t.show && t.pieces.every((x: any) => x.h === 0) }, boards), { timeout: 15000 }).toBe(true)
const cellAt = (p: Page, i: number, name?: string) => p.evaluate(([i, name]) => { const t = table, b = name ? t.pieces.find((x: any) => x.name === name) : t.me, n = Math.sqrt(b.cells.length), x = ((i as number % n) + .5) * 300 / n - 150, y = (Math.floor(i as number / n) + .5) * 300 / n - 150, c = Math.cos(b.r), s = Math.sin(b.r); return t.cam.toScreen(b.x + x * c - y * s, b.y + x * s + y * c) }, [i, name] as const)
const press = async (p: Page, i: number) => { const c = await cellAt(p, i); await p.touchscreen.tap(c.x, c.y) }
const state = (p: Page) => p.evaluate(() => table.pieces.map((b: any) => ({ id: b.id, x: b.x, y: b.y, r: b.r, color: b.color, stamp: b.stamp, cells: b.cells.map((c: any) => [c.text, c.on, c.angle]), notes: b.notes.filter((n: any) => !n.gone).map((n: any) => [n.made, n.tx, n.ty, n.ta]) })).sort((a: any, b: any) => a.id.localeCompare(b.id)))
const same = async (...pages: Page[]) => { await expect.poll(async () => { const all = await Promise.all(pages.map(state)); return all.every((s) => JSON.stringify(s) === JSON.stringify(all[0])) }, { timeout: 8000 }).toBe(true) }

test('making a board: strokes only draw, colours are taken, writing is saved', async ({ browser }) => {
  const a = await phone(browser, 'Sam'), b = await phone(browser, 'Priya')
  const code = await host(a.page, 'Sam', 4)
  await expect(a.page.getByText('Draw your stamp')).toBeVisible()
  const pad = (await a.page.locator('#stampPad').boundingBox())!, drag = async (pts: number[][]) => { await a.page.mouse.move(pad.x + pts[0][0] * pad.width, pad.y + pts[0][1] * pad.height); await a.page.mouse.down(); for (const q of pts.slice(1)) await a.page.mouse.move(pad.x + q[0] * pad.width, pad.y + q[1] * pad.height, { steps: 8 }); await a.page.mouse.up() }
  const inked = () => a.page.evaluate(() => { const c = document.querySelector<HTMLCanvasElement>('#stampPad')!, d = c.getContext('2d')!.getImageData(0, 0, 640, 640).data; let n = 0; for (let i = 0; i < 256; i++) { const o = ((Math.floor(i / 16) * 40 + 20) * 640 + (i % 16) * 40 + 20) * 4; if (d[o + 2] < 250 || d[o] < 250) n++ } return n })
  await drag([[.1, .5], [.9, .5]]); const one = await inked(); expect(one).toBeGreaterThan(10)
  await drag([[.5, .5], [.5, .9]]); expect(await inked()).toBeGreaterThan(one) // starts on a drawn pixel, still draws
  await drag([[.9, .5], [.1, .5]]); expect(await inked()).toBeGreaterThan(one)
  await a.page.getByRole('button', { name: 'Undo' }).click(); await a.page.getByRole('button', { name: 'Clear' }).click(); expect(await inked()).toBe(0)
  await a.page.getByRole('button', { name: 'Ghost', exact: true }).click()
  await a.page.getByRole('button', { name: 'Teal', exact: true }).click(); await expect(a.page.getByRole('button', { name: 'Teal', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await join(b.page, code, 'Priya'); await expect(b.page.getByRole('button', { name: 'Teal, taken by Sam' })).toBeDisabled(); await shot(a.page, 'stamp')
  await a.page.click('#next'); await a.page.fill('#line', 'Cork hits the ceiling'); await a.page.keyboard.press('Enter'); await a.page.fill('#line', 'Neighbours complain'); await expect(a.page.locator('#ready')).toBeDisabled(); await shot(a.page, 'squares')
  await a.page.waitForTimeout(900); await a.page.reload(); await expect(a.page.locator('[data-cell="1"]')).toHaveText('Neighbours complain'); await expect(a.page.locator('#done')).toHaveText('2/16')
  await b.page.getByRole('button', { name: /^Room/ }).click(); await expect(b.page.locator('.people')).toContainText('2/16'); await shot(b.page, 'lobby')
  await b.page.getByRole('button', { name: 'Main menu' }).click(); await b.page.getByRole('button', { name: 'Join a room' }).click(); await b.page.fill('#code', 'zzzz'); await b.page.getByRole('button', { name: 'Next' }).click(); await expect(b.page.getByText('No room called zzzz')).toBeVisible(); await b.page.reload(); await expect(b.page.getByText('No room called zzzz')).toBeVisible()
  await b.page.getByRole('button', { name: 'Main menu' }).click(); await b.page.getByRole('button', { name: `Back to room ${code}` }).click(); await expect(b.page.getByText('Draw your stamp')).toBeVisible()
})

test('playing together: same table, ticks, notes and leaderboard on every phone', async ({ browser }) => {
  const a = await phone(browser, 'Sam'), b = await phone(browser, 'Priya'), c = await phone(browser, 'Tom')
  const code = await host(a.page, 'Sam'); await Promise.all([join(b.page, code, 'Priya'), join(c.page, code, 'Tom')])
  await Promise.all([make(a.page, 'Ghost', 'Sam'), make(b.page, 'Star', 'Priya')])
  await expect(b.page.getByText('Waiting for Sam to start')).toBeVisible(); await expect(a.page.getByText('Not finished: Tom')).toBeVisible(); await a.page.click('#start')
  await Promise.all([settled(a.page, 2), settled(b.page, 2)]); await same(a.page, b.page)
  await make(c.page, 'Cat', 'Tom'); await settled(c.page, 3); await same(a.page, b.page, c.page) // Tom was late
  await settled(a.page, 3); await press(a.page, 0); await press(a.page, 1); await expect.poll(() => b.page.evaluate(() => table.pieces.find((x: any) => x.name === 'Sam').ticks)).toBe(3)
  await press(a.page, 1); await same(a.page, b.page, c.page) // unticked
  await b.page.evaluate(() => table.goTo(table.pieces.find((x: any) => x.name === 'Sam').id)); await b.page.waitForTimeout(1200)
  const before = await b.page.evaluate(() => table.pieces.find((x: any) => x.name === 'Sam').ticks); const spot = await cellAt(b.page, 8, 'Sam'); await b.page.touchscreen.tap(spot.x, spot.y); await b.page.waitForTimeout(300)
  expect(await a.page.evaluate(() => table.me.ticks)).toBe(before) // can't tick someone else's
  await b.page.click('#addNote'); await b.page.fill('#noteText', 'no chance'); await shot(b.page, 'note'); await b.page.click('#stick'); await same(a.page, b.page, c.page)
  const note = () => a.page.evaluate(() => { const t = table, m = t.me, n = m.notes[0], x = n.x - 150, y = n.y - 150, q = Math.cos(m.r), s = Math.sin(m.r); return t.cam.toScreen(m.x + x * q - y * s, m.y + x * s + y * q) })
  await expect.poll(() => a.page.evaluate(() => table.me.notes.length)).toBe(1); await a.page.waitForTimeout(600)
  let n = await note(); const ticksWas = await a.page.evaluate(() => table.me.ticks); await a.page.touchscreen.tap(n.x, n.y); await a.page.waitForTimeout(200); expect(await a.page.evaluate(() => table.me.ticks)).toBe(ticksWas)
  const flick = async (dx: number, dy: number, wait: number) => { n = await note(); await a.page.mouse.move(n.x, n.y); await a.page.mouse.down(); await a.page.mouse.move(n.x + dx, n.y + dy, { steps: 6 }); await a.page.waitForTimeout(wait); await a.page.mouse.up() }
  await flick(195 - n.x, 330 - n.y, 150); await same(a.page, b.page, c.page); await shot(a.page, 'table')
  const kept = await state(a.page); await a.page.reload(); await settled(a.page, 3); expect(await state(a.page)).toEqual(kept) // still there after a reload
  await flick(320, 60, 0); await expect.poll(() => b.page.evaluate(() => table.pieces.find((x: any) => x.name === 'Sam').notes.length)).toBe(0)
  await b.page.click('#addNote'); await b.page.getByRole('button', { name: 'Draw' }).click(); const pad = (await b.page.locator('#notePad').boundingBox())!; await b.page.mouse.move(pad.x + 30, pad.y + 40); await b.page.mouse.down(); await b.page.mouse.move(pad.x + 140, pad.y + 120, { steps: 6 }); await b.page.mouse.up(); await expect(b.page.locator('#stick')).toBeEnabled(); await b.page.click('#clearNote'); await expect(b.page.locator('#stick')).toBeDisabled(); await b.page.getByRole('button', { name: 'Cancel' }).click()
  await press(a.page, 1); await press(a.page, 2); await expect(b.page.locator('.banner')).toContainText('Sam got bingo'); await expect(a.page.locator('.banner')).toContainText('You got bingo'); await a.page.waitForTimeout(500); await shot(a.page, 'bingo')
  await c.page.click('#ranks'); await expect(c.page.locator('.ranks li').first()).toContainText('Sam'); await expect(c.page.locator('.ranks li').first()).toContainText('1 bingo'); await expect(c.page.locator('#end')).toHaveCount(0)
  await a.page.click('#ranks'); await a.page.click('#end'); await shot(a.page, 'end'); await a.page.click('#endNow'); const podium = (p: Page) => p.locator('.podium [role=status]')
  await expect(podium(a.page)).toContainText('First: Sam, 1 bingo. Second: '); for (const p of [b.page, c.page]) await expect(podium(p)).toHaveText((await podium(a.page).textContent())!) // the same podium on every phone
  await a.page.waitForTimeout(7000); await shot(a.page, 'podium'); await a.page.getByRole('button', { name: 'See the boards' }).click(); const over = await a.page.evaluate(() => table.me.ticks); await press(a.page, 8); await a.page.waitForTimeout(200); expect(await a.page.evaluate(() => table.me.ticks)).toBe(over)
  await a.page.click('#ranks'); await a.page.getByRole('button', { name: 'Podium' }).click(); await a.page.getByRole('button', { name: 'See the boards' }).click(); await a.page.click('#ranks'); await a.page.click('#reopen'); await expect(b.page.locator('.podium')).toHaveCount(0); await a.page.waitForTimeout(300); await press(a.page, 8); await expect.poll(() => b.page.evaluate(() => table.pieces.find((x: any) => x.name === 'Sam').ticks)).toBe(over | 256)
})

test('a full house burns on every phone, including ones that were away', async ({ browser }) => {
  const a = await phone(browser, 'Sam'), b = await phone(browser, 'Priya'), c = await phone(browser, 'Tom')
  const code = await host(a.page, 'Sam'); await Promise.all([join(b.page, code, 'Priya'), join(c.page, code, 'Tom')])
  await Promise.all([make(a.page, 'Moon', 'Sam'), make(b.page, 'Heart', 'Priya'), make(c.page, 'Cat', 'Tom')])
  await expect(a.page.getByText('Not finished')).toHaveCount(0); await a.page.click('#start'); await Promise.all([a, b, c].map((x) => settled(x.page, 3)))
  await c.page.close() // Tom puts his phone away
  for (const i of [0, 1, 2, 3, 5, 6, 7]) await press(a.page, i)
  await expect.poll(() => b.page.evaluate(() => table.pieces.find((x: any) => x.name === 'Sam').ticks)).toBe(0b011101111) // quick taps all count
  await b.page.evaluate(() => table.goTo(table.pieces.find((x: any) => x.name === 'Sam').id)); await b.page.waitForTimeout(1300); await press(a.page, 8) // Priya is looking at Sam's board
  const seeds = (p: Page) => p.evaluate(() => new Promise<string>((r) => { const look = () => { const m = (window as any).table?.burns; if (m?.size) r(JSON.stringify([...m].map(([x, y]: any) => [x.id, Array.from(y.map.slice(0, 40))]).sort())); else requestAnimationFrame(look) }; look() }))
  const [, bSeed] = await Promise.all([seeds(a.page), seeds(b.page)])
  const live = async () => {
    await expect(b.page.locator('.banner')).toContainText('Sam got a full house'); await b.page.waitForTimeout(700); expect(await b.page.evaluate(() => table.cam.nearest(table.pieces).name)).toBe('Priya') /* taken home to watch it burn */; await shot(b.page, 'burn'); await shot(a.page, 'burn-winner'); await b.page.waitForTimeout(2600); await shot(b.page, 'winner')
    await settled(b.page, 3); expect(await b.page.evaluate(() => table.pieces.filter((x: any) => x.gone).length)).toBe(0); await same(a.page, b.page)
  }
  const missed = async () => { // Tom comes back and sees the very same burn
    const back = await c.ctx.newPage(); watch(back, 'Tom'); await back.goto(`/${code}`); expect(await seeds(back)).toBe(bSeed); await expect(back.locator('.banner')).toContainText('Sam got a full house'); await settled(back, 3); return back
  }
  const [, back] = await Promise.all([live(), missed()])
  for (const i of [0, 1, 2, 3, 5, 6, 7, 8]) await press(b.page, i) // Priya is second: confetti, no burn
  await Promise.all([a.page, back].map((p) => expect(p.locator('.banner')).toContainText('Priya got a full house'))); await expect(b.page.locator('.banner')).toContainText('You got a full house'); await shot(b.page, 'second')
  for (const p of [a.page, b.page, back]) expect(await p.evaluate(() => [!!table.show, table.burns.size, table.queue.length])).toEqual([false, 0, 0])
  await a.page.click('#ranks'); await shot(a.page, 'menu'); await a.page.getByRole('button', { name: 'Main menu' }).click(); await shot(a.page, 'home-back'); await a.page.getByRole('button', { name: `Back to room ${code}` }).click()
  await settled(a.page, 3); expect(await a.page.evaluate(() => [table.me.name, table.me.ticks])).toEqual(['Sam', 0b111101111])
  await Promise.all([b.page, back].map(async (p) => { await p.reload(); await settled(p, 3); await p.waitForTimeout(1500); expect(await p.evaluate(() => !!table.show)).toBe(false) })) // once only
})

test('your own link opens your board on another phone', async ({ browser }) => {
  const a = await phone(browser, 'Sam'), d = await phone(browser, 'Sam 2'), code = await host(a.page, 'Sam')
  await a.page.getByRole('button', { name: /^Room/ }).click(); await a.page.click('#start'); await expect(a.page.locator('#start')).toHaveCount(0); await a.page.getByRole('button', { name: 'My board' }).click(); await make(a.page, 'Smile', 'Sam'); await settled(a.page, 1) // the host can start before finishing
  await a.page.click('#ranks'); await a.page.getByRole('button', { name: 'Invite' }).click(); await shot(a.page, 'invite'); await a.page.getByRole('button', { name: 'Play on another phone' }).click()
  const link = await a.page.evaluate(() => navigator.clipboard.readText()); expect(link).toContain(`/${code}#me=`); await d.page.goto(link); await settled(d.page, 1); await press(d.page, 0); await expect.poll(() => a.page.evaluate(() => table.me.ticks)).toBe(1); expect(d.page.url()).not.toContain('#')
})

test('losing signal: ticks wait on the phone and send when it is back', async ({ browser }) => {
  const a = await phone(browser, 'Sam'), b = await phone(browser, 'Priya'), code = await host(a.page, 'Sam', 5); await join(b.page, code, 'Priya')
  await Promise.all([make(a.page, 'Ghost', 'Sam', 5), make(b.page, 'Cat', 'Priya', 5)]); await expect(a.page.getByText('Not finished')).toHaveCount(0); await a.page.click('#start'); await Promise.all([settled(a.page, 2), settled(b.page, 2)])
  const sams = () => b.page.evaluate(() => table.pieces.find((x: any) => x.name === 'Sam').ticks)
  await a.ctx.setOffline(true); await expect(a.page.getByText('No connection')).toBeVisible(); await press(a.page, 0); await press(a.page, 24)
  await expect.poll(() => a.page.evaluate(() => table.me.ticks)).toBe(1 | 2 ** 24); await a.page.waitForTimeout(700); await shot(a.page, 'offline'); expect(await sams()).toBe(0)
  await a.ctx.setOffline(false); await expect.poll(sams, { timeout: 25000 }).toBe(1 | 2 ** 24); await expect(a.page.getByText('No connection')).toHaveCount(0); await same(a.page, b.page)
})

test('switching colour never flashes back, however fast you tap', async ({ browser }) => {
  const a = await phone(browser, 'Sam'); await host(a.page, 'Sam'); await a.page.getByRole('button', { name: 'Ghost', exact: true }).click(); await expect(a.page.locator('#next')).toBeEnabled()
  const pick = (names: string[], gap: number) => a.page.evaluate(async ([names, gap]) => {
    const seen: string[][] = [[], [], []]; let on = true
    const look = () => { const c = document.querySelector<HTMLCanvasElement>('#stampPad')!, now = [document.querySelector('.swatches [aria-pressed=true]')?.getAttribute('aria-label') ?? 'none', [...c.getContext('2d')!.getImageData(300, 300, 1, 1).data].join(), getComputedStyle(document.querySelector('#next')!).backgroundColor]; now.forEach((v, i) => { if (seen[i].at(-1) !== v) seen[i].push(v) }); if (on) requestAnimationFrame(look) }
    look(); await new Promise(requestAnimationFrame)
    for (const n of names as string[]) { document.querySelector<HTMLButtonElement>(`.swatches [aria-label="${n}"]`)!.click(); await new Promise((r) => setTimeout(r, gap as number)) }
    await new Promise((r) => setTimeout(r, 1500)); on = false; return seen
  }, [names, gap] as const)
  await pick(['Teal'], 0)
  for (const s of await pick(['Red'], 0)) expect(s).toHaveLength(2) // the old colour, then the new one
  for (const s of await pick(['Teal', 'Lime', 'Red', 'Teal'], 60)) expect(s).toHaveLength(5)
  await a.page.reload(); await a.page.getByRole('button', { name: 'My board' }).click(); await expect(a.page.getByRole('button', { name: 'Teal', exact: true })).toHaveAttribute('aria-pressed', 'true') // the last one was saved
})

test('naming a room and removing players', async ({ browser }) => {
  const a = await phone(browser, 'Sam'), b = await phone(browser, 'Priya'), c = await phone(browser, 'Tom')
  await a.page.goto('/'); await a.page.getByRole('button', { name: 'Start a room' }).click(); await a.page.fill('#name', 'Sam'); await a.page.fill('#roomName', 'NYE at ours'); await a.page.getByRole('button', { name: '3x3' }).click(); await a.page.getByRole('button', { name: 'Start room' }).click(); await a.page.waitForURL(/\/[a-z]{4}$/); const code = new URL(a.page.url()).pathname.slice(1)
  await b.page.goto(`/${code}`); await expect(b.page.getByRole('heading', { name: 'NYE at ours' })).toBeVisible(); await Promise.all([join(b.page, code, 'Priya'), join(c.page, code, 'Tom')])
  await a.page.getByRole('button', { name: 'Rename room' }).click(); await a.page.fill('#roomName', 'Champagne bingo'); await a.page.getByRole('button', { name: 'Save' }).click(); await b.page.getByRole('button', { name: /^Room/ }).click(); await expect(b.page.getByRole('heading', { name: 'Champagne bingo' })).toBeVisible()
  await expect(b.page.getByRole('button', { name: /^Re(move|name)/ })).toHaveCount(0) // host only
  await a.page.getByRole('button', { name: 'Remove Tom' }).click(); await shot(a.page, 'remove'); await a.page.getByRole('button', { name: 'Remove', exact: true }).click(); await expect(c.page.getByText('You were removed from this room.')).toBeVisible(); await shot(c.page, 'removed'); await expect(b.page.locator('.people li')).toHaveCount(2)
  await c.page.getByRole('button', { name: 'Join' }).click(); await expect(c.page.getByText('Draw your stamp')).toBeVisible(); await expect(a.page.locator('.people li')).toHaveCount(3) // joined again
  await a.page.getByRole('button', { name: 'My board' }).click(); await b.page.getByRole('button', { name: 'My board' }).click(); await Promise.all([make(a.page, 'Moon', 'Sam'), make(b.page, 'Heart', 'Priya'), make(c.page, 'Cat', 'Tom')]); await expect(a.page.getByText('Not finished')).toHaveCount(0); await a.page.click('#start'); await Promise.all([a, b, c].map((x) => settled(x.page, 3)))
  const visit = async (p: Page, name: string) => { await p.evaluate((n) => table.goTo(table.pieces.find((x: any) => x.name === n).id), name); await p.waitForTimeout(1200) }
  await Promise.all([visit(b.page, 'Sam'), visit(c.page, 'Priya')]); await b.page.click('#addNote'); await b.page.fill('#noteText', 'bye'); await b.page.click('#stick'); await expect.poll(() => a.page.evaluate(() => table.me.notes.length)).toBe(1)
  await a.page.click('#ranks'); await a.page.click('#players'); await a.page.getByRole('button', { name: 'Remove Priya' }).click(); await shot(a.page, 'remove-table'); await a.page.getByRole('button', { name: 'Remove', exact: true }).click()
  await expect(b.page.getByText('You were removed from this room.')).toBeVisible(); await expect.poll(() => a.page.evaluate(() => table.me.notes.length)).toBe(0); await Promise.all([settled(a.page, 2), settled(c.page, 2)]); await same(a.page, c.page)
  expect(await c.page.evaluate(() => table.cam.nearest(table.pieces).name)).toBe('Tom') // was looking at Priya's board
  await b.page.getByRole('button', { name: 'Main menu' }).click(); await expect(b.page.getByText(/^Back to/)).toHaveCount(0); await a.page.getByRole('button', { name: 'Back' }).click(); await a.page.getByRole('button', { name: 'Main menu' }).click(); await expect(a.page.getByRole('button', { name: 'Back to Champagne bingo' })).toBeVisible(); await shot(a.page, 'menu-named')
})

test('someone away for the full house and the end sees the burn, then the podium', async ({ browser }) => {
  const a = await phone(browser, 'Sam'), b = await phone(browser, 'Priya'), code = await host(a.page, 'Sam'); await join(b.page, code, 'Priya'); await Promise.all([make(a.page, 'Moon', 'Sam'), make(b.page, 'Cat', 'Priya')]); await expect(a.page.getByText('Not finished')).toHaveCount(0); await a.page.click('#start'); await Promise.all([settled(a.page, 2), settled(b.page, 2)])
  await press(b.page, 0); await expect.poll(() => a.page.evaluate(() => table.pieces.find((x: any) => x.name === 'Priya').ticks)).toBe(1); await b.page.close(); for (const i of [0, 1, 2, 3, 5, 6, 7, 8]) await press(a.page, i)
  await expect(a.page.locator('.banner')).toContainText('You got a full house'); await a.page.click('#ranks'); await a.page.click('#end'); await a.page.click('#endNow'); await a.page.waitForTimeout(600)
  const back = await b.ctx.newPage(); watch(back, 'Priya'); await back.goto(`/${code}`); await expect(back.locator('.banner')).toContainText('Sam got a full house'); expect(await back.locator('.podium').count()).toBe(0)
  for (const p of [a.page, back]) await expect(p.locator('.podium [role=status]')).toHaveText('First: Sam, Full house. Second: Priya, 1 square', { timeout: 15000 })
  expect(await back.evaluate(() => table.queue.length)).toBe(0)
})
