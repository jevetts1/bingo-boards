export const INK = '#17141f'
export const CREAM = '#c9c3b8'
export const COLORS = [
  ['Red', '#ff5f45'], ['Orange', '#ff9c33'], ['Yellow', '#ffd531'], ['Lime', '#b9e02f'], ['Green', '#3ecb72'], ['Teal', '#22c9b7'],
  ['Sky', '#5cc4ff'], ['Blue', '#7d9dff'], ['Violet', '#b08fff'], ['Magenta', '#ec78f2'], ['Pink', '#ff93bb'], ['Tan', '#d8ad80'],
] as const
export const colorOf = (i: number | null) => (i === null ? '#ffffff' : COLORS[i][1])
export function mix(hex: string, to: string, k: number) {
  const at = (h: string, i: number) => parseInt(h.slice(i, i + 2), 16)
  return '#' + [1, 3, 5].map((i) => Math.round(at(hex, i) + (at(to, i) - at(hex, i)) * k).toString(16).padStart(2, '0')).join('')
}
