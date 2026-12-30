// Stamps are 16 by 16 pixel drawings, stored as 64 hex characters.
export const G = 16
export type Bits = Uint8Array

export const blank = (): Bits => new Uint8Array(G * G)
export function pack(bits: Bits): string {
  let out = ''
  for (let i = 0; i < bits.length; i += 4) out += ((bits[i] << 3) | (bits[i + 1] << 2) | (bits[i + 2] << 1) | bits[i + 3]).toString(16)
  return out
}
export function unpack(hex: string): Bits {
  const bits = blank()
  for (let i = 0; i < hex.length; i++) { const v = parseInt(hex[i], 16); for (let k = 0; k < 4; k++) bits[i * 4 + k] = (v >> (3 - k)) & 1 }
  return bits
}
export const isBlank = (bits: Bits) => !bits.includes(1)

type Ctx = CanvasRenderingContext2D
function raster(paint: (x: Ctx) => void): string {
  const k = 8, c = document.createElement('canvas')
  c.width = c.height = G * k
  const x = c.getContext('2d', { willReadFrequently: true })!
  x.scale(k, k); paint(x)
  const d = x.getImageData(0, 0, G * k, G * k).data, out = blank()
  for (let i = 0; i < G * G; i++) {
    let n = 0
    for (let y = 0; y < k; y++) for (let q = 0; q < k; q++) if (d[((Math.floor(i / G) * k + y) * G * k + (i % G) * k + q) * 4 + 3] > 127) n++
    out[i] = n > k * k * 0.48 ? 1 : 0
  }
  return pack(out)
}
const dot = (x: Ctx, a: number, b: number, r: number) => { x.beginPath(); x.arc(a, b, r, 0, Math.PI * 2); x.fill() }
const poly = (x: Ctx, pts: number[][]) => { x.beginPath(); for (const [a, b] of pts) x.lineTo(a, b); x.fill() }

let made: [string, string][] | null = null
/** Shapes to start from. */
export const starters = () => (made ??= [
  ['Heart', raster((x) => { dot(x, 4.6, 5.4, 4); dot(x, 11.4, 5.4, 4); poly(x, [[0.9, 7], [15.1, 7], [8, 15.2]]); x.fillRect(4, 5, 8, 4) })],
  ['Smile', raster((x) => { dot(x, 8, 8, 7.8); x.clearRect(4, 4, 2, 3); x.clearRect(10, 4, 2, 3); x.clearRect(4, 9, 1, 1); x.clearRect(11, 9, 1, 1); x.clearRect(5, 10, 6, 2) })],
  ['Moon', raster((x) => { dot(x, 8, 8, 7.8); x.globalCompositeOperation = 'destination-out'; dot(x, 11.5, 6, 6.2) })],
  ['Star', raster((x) => poly(x, Array.from({ length: 10 }, (_, i) => { const r = i % 2 ? 3.7 : 8.6, a = (i / 10) * Math.PI * 2; return [8 + Math.sin(a) * r, 8.7 - Math.cos(a) * r] })))],
  ['Ghost', raster((x) => { dot(x, 8, 7, 6.1); x.fillRect(2, 7, 12, 7); x.fillRect(2, 14, 2, 2); x.fillRect(6, 14, 4, 2); x.fillRect(12, 14, 2, 2); x.clearRect(5, 5, 2, 3); x.clearRect(9, 5, 2, 3) })],
  ['Cat', raster((x) => { x.fillRect(2, 5, 12, 9); x.fillRect(4, 14, 8, 1); poly(x, [[2, 6], [2, 1], [7, 5.5]]); poly(x, [[14, 6], [14, 1], [9, 5.5]]); x.clearRect(4, 8, 2, 2); x.clearRect(10, 8, 2, 2); x.clearRect(7, 11, 2, 1) })],
])

const images = new Map<string, HTMLCanvasElement>()
/** The drawing in one colour, cropped and centred so any drawing fills the stamp. */

/** How much of the square a stamp's picture fills from top to bottom, and the gap left under it. */
export function stampBox(hex: string): { h: number; gap: number } {
  let x0 = G, y0 = G, x1 = -1, y1 = -1
  unpack(hex).forEach((b, i) => { if (b) { const x = i % G, y = Math.floor(i / G); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y) } })
  if (x1 < 0) return { h: 0, gap: 0.5 }
  const h = (y1 - y0 + 1) / Math.max(x1 - x0 + 1, y1 - y0 + 1, 7)
  return { h, gap: (1 - h) / 2 }
}
export function stampImage(hex: string, color: string): HTMLCanvasElement {
  const key = color + hex
  const hit = images.get(key)
  if (hit) return hit
  if (images.size > 400) images.clear()
  const c = document.createElement('canvas'), bits = unpack(hex)
  c.width = c.height = 256
  images.set(key, c)
  let x0 = G, y0 = G, x1 = -1, y1 = -1
  bits.forEach((b, i) => { if (b) { const x = i % G, y = Math.floor(i / G); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y) } })
  if (x1 < 0) return c
  const u = 256 / Math.max(x1 - x0 + 1, y1 - y0 + 1, 7), ox = (256 - (x1 - x0 + 1) * u) / 2, oy = (256 - (y1 - y0 + 1) * u) / 2, x = c.getContext('2d')!
  x.fillStyle = color
  bits.forEach((b, i) => {
    if (!b) return
    const cx = (i % G) - x0, cy = Math.floor(i / G) - y0, a = Math.round(ox + cx * u), d = Math.round(oy + cy * u)
    x.fillRect(a, d, Math.round(ox + (cx + 1) * u) - a, Math.round(oy + (cy + 1) * u) - d)
  })
  return c
}
const urls = new Map<string, string>()
export function stampUrl(hex: string, color: string): string {
  const key = color + hex
  let u = urls.get(key)
  if (!u) { if (urls.size > 400) urls.clear(); u = stampImage(hex, color).toDataURL(); urls.set(key, u) }
  return u
}
