// What this phone has already shown its owner. A full house you missed plays when you come back.
export function seenList(code: string, what: 'full' | 'note') {
  const name = `bingo:${code}:${what}`
  let keys = new Set<string>()
  try { keys = new Set(JSON.parse(localStorage.getItem(name) ?? '[]')) } catch { /* private browsing */ }
  return {
    has: (key: string) => keys.has(key),
    add(key: string) {
      if (keys.has(key)) return
      keys.add(key)
      try { localStorage.setItem(name, JSON.stringify([...keys].slice(-200))) } catch { /* private browsing */ }
    },
  }
}
