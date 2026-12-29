'use strict';
// Rules and the fake players.
const S = 300; // board side in table units
const COLORS = [['Red', '#ff5f45'], ['Orange', '#ff9c33'], ['Yellow', '#ffd531'], ['Lime', '#b9e02f'], ['Green', '#3ecb72'], ['Teal', '#22c9b7'],
  ['Sky', '#5cc4ff'], ['Blue', '#7d9dff'], ['Violet', '#b08fff'], ['Magenta', '#ec78f2'], ['Pink', '#ff93bb'], ['Tan', '#d8ad80']];
const SQUARES = ['Someone cries', 'Cork hits the ceiling', 'Tom asleep before midnight', 'Conga line', 'Ada mentions her marathon',
  'Wrong words to Auld Lang Syne', 'Countdown out of sync', 'Red wine on the carpet', 'Someone rings an ex', 'Taxi argument',
  'Group photo takes ten goes', 'Priya starts karaoke', 'Phone in the toilet', 'New gym membership', 'Shoes off by ten',
  'Jools Holland on the telly', 'See you next year joke', 'Bea leaves without a goodbye', 'Everyone in the kitchen', 'Neighbours complain',
  'Mei wins at cards', 'Jonah cooks at 2am', 'Speaker dies', 'Lost coat', 'Cheese board gone', 'Resolution already broken',
  'Two people in the same outfit', 'Smashed glass', 'Crisps for dinner', 'Secret cigarette', 'Dancing on furniture', 'Hiccups',
  'Nap on the sofa', 'Midnight kiss', 'Sparkler injury', 'Wrong year said out loud', 'Toast goes on too long', 'Callum in a hat',
  'Someone does the worm', 'Dog steals food'];
const JABS = ['no chance', 'too easy', 'I saw that', 'cheat', 'not happening', 'good luck with this one'];
let N = 4, players = [], playing = false;
const shuffle = a => a.map(v => [Math.random(), v]).sort((x, y) => x[0] - y[0]).map(v => v[1]);
const freeCell = () => N % 2 ? (N * N - 1) / 2 : -1;

function person(id, name, ci, stamp, picked) {
  return { id, name, ci, stamp, picked, get color() { return COLORS[this.ci][1] }, x: 0, y: 0, r: 0, cells: [], notes: [], lines: [], count: 0, at: 0, bingo: false, wrote: 0,
    shake: 0, h: 0, hv: 0, wait: 0, gone: false, burn: null, busy: false, j: { x: 0, y: 0, a: 0, s: 0, vx: 0, vy: 0, va: 0, vs: 0 } };
}
players = [person(0, 'You', 0, STAMPS.heart, true), person(1, 'Priya', 8, STAMPS.crown, true), person(2, 'Tom', 4, STAMPS.bolt, true), person(3, 'Mei', 2, STAMPS.star, true),
  person(4, 'Callum', 6, STAMPS.ghost, true), person(5, 'Ada', 1, STAMPS.cat, true), person(6, 'Jonah', 5, STAMPS.fish, false), person(7, 'Bea', 10, STAMPS.mushroom, false)];
const me = players[0];
const holder = ci => players.find(p => p.picked && p.ci === ci); // one person per colour

function newCells(p) {
  const f = freeCell(), pool = shuffle(SQUARES.filter(s => !s.startsWith(p.name)));
  p.cells = Array.from({ length: N * N }, (_, i) => ({ text: i === f ? 'Free' : pool[i], on: false, free: i === f, h: 0, v: 0, a: rnd(-.22, .22), sq: 0, sv: 0, out: 0 }));
  if (p === me) shuffle([...p.cells.keys()].filter(i => i !== f)).slice(0, 3).forEach(i => p.cells[i].text = '');
  p.notes = []; p.bingo = false; score(p);
}
const allLines = () => { const a = [...Array(N).keys()]; return [...a.map(r => a.map(c => r * N + c)), ...a.map(c => a.map(r => r * N + c)), a.map(i => i * N + i), a.map(i => i * N + N - 1 - i)] };
function score(p) { for (const c of p.cells) if (c.free) c.on = true; p.lines = allLines().filter(l => l.every(i => p.cells[i].on)); p.count = p.cells.filter(c => c.on && !c.free).length }
const ranking = () => [...players].sort((a, b) => b.lines.length - a.lines.length || b.count - a.count || a.at - b.at);

function head(p) { // start the table mid game: some ticks each, you one stamp from a line
  if (p === me) for (let c = 0; c < N; c++) p.cells[N + c].on = c !== 2;
  else { const most = p.id === 3 ? 1 : 0, f = rnd(.2, .5); for (const c of p.cells) if (!c.free && Math.random() < f) { c.on = true; score(p); if (p.lines.length > most) c.on = false } }
  score(p); p.bingo = p.lines.length > 0;
}
function toggle(p, i) {
  const c = p.cells[i]; if (c.free) return;
  const had = new Set(p.lines.map(String)); c.on = !c.on; p.at = performance.now(); score(p); stampMove(p, i);
  if (p === me && c.on) try { navigator.vibrate?.(18) } catch { }
  if (!p.lines.length) p.bingo = false;
  const fresh = p.lines.filter(l => !had.has(String(l)));
  if (c.on && fresh.length) {
    const full = p.cells.every(q => q.on), first = !p.bingo; p.bingo = true;
    setTimeout(() => { if (!playing) return; if (full) fullHouse(p); else { if (first) banner(p, `${p.name} got bingo`); if (first || p === me) confetti(p, first) } }, RM ? 0 : 330);
  }
  dirty = true;
}
function win(p, all) { // test menu
  const left = p.cells.map((c, i) => c.on ? -1 : i).filter(i => i >= 0);
  if (all) { if (!left.length) return fullHouse(p); left.slice(1).forEach(i => p.cells[i].on = true); return toggle(p, left[0]) }
  const line = allLines().filter(l => !l.every(i => p.cells[i].on)).sort((a, b) => b.filter(i => p.cells[i].on).length - a.filter(i => p.cells[i].on).length)[0]; if (!line) return;
  const need = line.filter(i => !p.cells[i].on); need.slice(1).forEach(i => p.cells[i].on = true); p.bingo = false; toggle(p, need[0]);
}
function leaveNote(p, by, body, x, y) { // one note per person per board
  p.notes = p.notes.filter(n => n.by !== by);
  p.notes.push({ by, ...body, x: x ?? rnd(70, S - 70), y: y ?? rnd(70, S - 70), a: rnd(-.2, .2), lift: 0, h: RM ? 0 : 1.4, hv: 0, vx: 0, vy: 0, seen: false, gone: 0 }); dirty = true;
}
const quiet = () => !playing || document.hidden || show.on || !el('scores').hidden || !el('noteBox').hidden;
setInterval(() => {
  if (quiet()) return; const live = players.filter(p => p !== me && p.count < N * N * .7); if (!live.length) return;
  const p = pick(live); toggle(p, pick(p.cells.map((c, i) => c.on ? -1 : i).filter(i => i >= 0)));
}, 4600);
setInterval(() => { if (!quiet() && me.notes.length < 2) { const by = pick(players.slice(1).filter(p => !me.notes.some(n => n.by === p.id))); leaveNote(me, by.id, { text: pick(JABS) }) } }, 17000);
