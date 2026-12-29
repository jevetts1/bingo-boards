'use strict';
// Making your board, the bars and panels, and the test menu.
const GROUNDS = ['#2456a6', '#1f6b54', '#e8b21f', '#c9c3b8', '#3b2f52'];
let page = 'stamp', cur = 0;

/* ---------- drawing loop ---------- */
let then = 0, focus = null;
function draw() {
  g = screenG; g.setTransform(D, 0, 0, D, 0, 0); g.globalAlpha = 1; g.fillStyle = mix(ground, CHAR, dim); g.fillRect(0, 0, W, H);
  g.save(); const m = mid(); g.translate(m.x, m.y); g.rotate(-cam.r); g.scale(cam.z, cam.z); g.translate(-cam.x, -cam.y);
  const c = near() ? closest() : null; for (const p of [...players].sort((a, b) => a.h - b.h || (a === c) - (b === c))) drawBoard(p);
  for (const d of dust) { const s = d.r * Math.min(1, (1 - d.t / d.life) * 1.8); g.save(); g.translate(d.x, d.y); g.rotate(cam.r); g.fillStyle = d.color; g.fillRect(-s / 2, -s / 2, s, s); g.restore() }
  g.restore(); drawMarks(); drawPaper();
}
function frame(now) {
  requestAnimationFrame(frame); if (!playing) return; const dt = Math.min(.034, (now - then) / 1000 || .016); then = now;
  const a = stepCam(dt), b = stepBoards(dt), c = stepShow(dt); if (a || b || c || dirty) { dirty = false; draw(); bar() }
}
function bar() {
  const f = near() && !show.on ? closest() : null; if (f === me) for (const n of me.notes) n.seen = true;
  const fresh = me.notes.filter(n => !n.seen).length, b = el('home').lastElementChild; b.hidden = !fresh; b.textContent = fresh; if (f !== focus) { focus = f; el('addNote').hidden = !f || f === me }
}
let hush = 0;
function banner(p, text, ms = 4600) {
  const b = el('banner'); if (b.classList.contains('in') && b.dataset.p === '0' && p !== me && !show.on) return; // yours stays up
  b.children[0].src = stampUrl(p.stamp, INK); b.children[1].textContent = text; b.children[2].hidden = p === me || show.on; b.style.background = p.color; b.dataset.p = p.id; b.classList.add('in'); clearTimeout(hush); hush = setTimeout(() => b.classList.remove('in'), ms);
}
el('banner').onclick = () => { if (!show.on) flyTo(focusOn(players[+el('banner').dataset.p])); el('banner').classList.remove('in') };

/* ---------- your stamp and colour ---------- */
const stampPad = makePad(el('stampPad'), { paper: () => '#ffffff', lines: () => '#e4e1ea', color: () => me.color, change: paintStamp });
function paintStamp() {
  document.documentElement.style.setProperty('--me', me.color); if (!stampPad.empty()) me.stamp = stampPad.bits.slice(); stampPad.draw();
  el('mirror').setAttribute('aria-pressed', stampPad.mirror); el('fillIn').setAttribute('aria-pressed', stampPad.fill); el('undo').disabled = !stampPad.past.length; el('toSquares').disabled = stampPad.empty();
  el('swatches').innerHTML = COLORS.map(([name, c], i) => { const h = holder(i), other = h && h !== me, bits = other ? h.stamp : h && !stampPad.empty() ? stampPad.bits : null; return `<button class="sw" data-c="${i}" style="background:${c}" aria-pressed="${h === me}" ${other ? 'disabled' : ''} aria-label="${name}${other ? `, taken by ${h.name}` : ''}">${bits ? `<img alt="" src="${stampUrl(bits, INK)}">` : ''}</button>` }).join('');
}
el('starts').innerHTML = ['heart', 'smile', 'moon', 'star', 'ghost', 'cat'].map(k => `<button data-k="${k}" aria-label="${k}"><img alt="" src="${stampUrl(STAMPS[k], INK)}"></button>`).join('');
el('starts').onclick = e => { const b = e.target.closest('button'); if (b) stampPad.set(STAMPS[b.dataset.k]) };
el('swatches').onclick = e => { const b = e.target.closest('button'); if (b && !b.disabled) { me.ci = +b.dataset.c; paintStamp() } };
el('mirror').onclick = () => { stampPad.mirror = !stampPad.mirror; paintStamp() };
el('fillIn').onclick = () => { stampPad.fill = !stampPad.fill; paintStamp() };
el('undo').onclick = () => stampPad.undo(); el('clear').onclick = () => stampPad.set(new Uint8Array(G * G));
el('toSquares').onclick = () => go('squares'); el('toStamp').onclick = () => go('stamp');
function claim(p) { if (p.picked) return; if (holder(p.ci)) p.ci = COLORS.findIndex((_, i) => !holder(i)); p.picked = true }
[[6, 3500], [7, 7000]].forEach(([id, ms]) => setTimeout(() => { claim(players[id]); if (page === 'stamp') paintStamp(); if (page === 'squares') paintSquares() }, ms)); // others choosing while you draw

/* ---------- your squares ---------- */
const blanks = () => me.cells.filter(c => !c.text).length;
function paintSquares() {
  const grid = el('grid'), total = N * N - (N % 2), left = blanks(); grid.style.gridTemplateColumns = `repeat(${N},1fr)`; grid.style.gridTemplateRows = `repeat(${N},1fr)`; const cell = (grid.clientWidth || 340) / N;
  grid.replaceChildren(...me.cells.map((c, i) => { const b = document.createElement('button'); b.type = 'button'; b.dataset.i = i; b.textContent = c.text; b.style.fontSize = fit(c.text, cell * .86, cell * .88, cell * .235).fs + 'px'; b.className = c.free ? 'free' : c.text ? '' : 'no'; b.disabled = c.free; if (i === cur) b.setAttribute('aria-current', 'true'); if (!c.text) b.setAttribute('aria-label', 'Empty square'); return b }));
  el('done').textContent = `${total - left}/${total}`; el('start').disabled = left > 0;
  el('others').innerHTML = players.slice(1).map(p => `<div aria-label="${p.name}"><img alt="" src="${stampUrl(p.picked ? p.stamp : STAMPS.smile, p.picked ? p.color : '#ffffff55')}">${Math.min(total, p.wrote)}/${total}</div>`).join('');
}
function choose(i, type) { cur = i; el('line').value = me.cells[i].text; paintSquares(); if (type) el('line').focus({ preventScroll: true }) }
const nextBlank = () => { for (let k = 1; k <= N * N; k++) { const i = (cur + k) % (N * N); if (!me.cells[i].text) return i } return -1 };
el('grid').onclick = e => { const b = e.target.closest('button'); if (b && !b.disabled) choose(+b.dataset.i, true) };
el('line').oninput = e => { me.cells[cur].text = e.target.value; paintSquares() };
el('say').onsubmit = e => { e.preventDefault(); me.cells[cur].text = el('line').value.trim(); const n = nextBlank(); if (n >= 0) choose(n, true); else { el('line').blur(); paintSquares() } };
el('start').onclick = () => go('play');
function fill() { const used = new Set(me.cells.map(c => c.text)), pool = shuffle(SQUARES.filter(s => !used.has(s))); me.cells.forEach(c => { if (!c.text.trim()) c.text = pool.pop() }) }
setInterval(() => { if (page !== 'squares') return; const p = pick(players.slice(1)); if (p.picked && p.wrote < N * N) { p.wrote++; paintSquares() } }, 900);

/* ---------- moving between screens ---------- */
let opening = 0;
function go(to) {
  page = to; for (const id of ['stamp', 'squares']) el(id).hidden = id !== to; for (const b of document.querySelectorAll('[data-go]')) b.setAttribute('aria-pressed', b.dataset.go === to);
  shut(); el('menu').hidden = true; el('banner').classList.remove('in'); clearTimeout(opening); stopShow(); playing = to === 'play'; cv.style.visibility = playing ? '' : 'hidden'; el('bar').style.display = playing ? '' : 'none';
  if (to === 'stamp') paintStamp();
  if (to === 'squares') { el('line').blur(); const n = me.cells.findIndex(c => !c.text); choose(n < 0 ? (me.cells[0].free ? 1 : 0) : n) }
  if (playing) { players.forEach(claim); fill(); fits.clear(); document.documentElement.style.setProperty('--me', me.color);
    if (!me.count) { players.forEach(head); leaveNote(players[3], 4, { text: 'too easy' }, 215, 80); leaveNote(players[5], 1, { bits: STAMPS.smile }, 80, 210); for (const p of players) for (const n of p.notes) n.h = 0 }
    scatter(); Object.assign(cam, overview()); fly = null; shuffle(players).forEach((p, i) => drop(p, .15 + i * .13)); show.hands = false; opening = setTimeout(() => { if (!show.hands) flyTo(focusOn(me)) }, RM ? 0 : 2500); setTimeout(() => { if (playing && !me.notes.length && !show.on) leaveNote(me, 1, { text: 'not happening' }, S * .62, S * .72) }, 7500) }
  dirty = true;
}
function shut() { for (const id of ['scores', 'noteBox', 'veil']) el(id).hidden = true }
el('veil').onclick = shut; document.querySelectorAll('[data-shut]').forEach(b => b.onclick = shut); addEventListener('keydown', e => { if (e.key === 'Escape') shut() });
el('home').onclick = () => flyTo(focusOn(me));
el('ranks').onclick = () => { el('list').innerHTML = ranking().map(p => `<button data-p="${p.id}"><span>${p.name}</span><span class="n">${p.lines.length} ${p.lines.length === 1 ? 'line' : 'lines'}</span><span class="c">${`<img alt="" src="${stampUrl(p.stamp, p.color)}">`.repeat(p.count)}</span></button>`).join(''); el('veil').hidden = el('scores').hidden = false; el('scores').scrollTop = 0 };
el('list').onclick = e => { const b = e.target.closest('[data-p]'); if (b) { shut(); flyTo(focusOn(players[+b.dataset.p])) } };

/* ---------- notes ---------- */
const notePad = makePad(el('notePad'), { paper: () => me.color, lines: () => mix(me.color, INK, .1), color: () => INK, change: noteReady }); let noteTo = null, drawing = false;
function noteReady() { el('stick').disabled = drawing ? notePad.empty() : !el('noteText').value.trim() }
function noteTab(d) { drawing = d; el('nWrite').setAttribute('aria-pressed', !d); el('nDraw').setAttribute('aria-pressed', d); el('noteText').hidden = d; el('notePad').hidden = !d; notePad.draw(); noteReady() }
el('addNote').onclick = () => { noteTo = closest(); el('noteFor').textContent = `Note for ${noteTo.name}`; el('noteText').value = ''; notePad.bits = new Uint8Array(G * G); noteTab(false); el('veil').hidden = el('noteBox').hidden = false; el('noteText').focus({ preventScroll: true }) };
el('noteText').oninput = noteReady; el('nWrite').onclick = () => { noteTab(false); el('noteText').focus({ preventScroll: true }) }; el('nDraw').onclick = () => noteTab(true);
el('stick').onclick = () => { el('noteText').blur(); shut(); leaveNote(noteTo, 0, drawing ? { bits: notePad.bits.slice() } : { text: el('noteText').value.trim() }) };

/* ---------- test menu ---------- */
el('sizes').innerHTML = [3, 4, 5].map(n => `<button data-n="${n}">${n}x${n}</button>`).join(''); el('grounds').innerHTML = GROUNDS.map(c => `<button data-g="${c}" style="background:${c}" aria-label="Table colour"></button>`).join('');
const press = () => { el('sizes').childNodes.forEach(b => b.setAttribute('aria-pressed', +b.dataset.n === N)); el('grounds').childNodes.forEach(b => b.setAttribute('aria-pressed', b.dataset.g === ground)) };
function paintGround(c) { ground = c; document.documentElement.style.setProperty('--ground', c); dirty = true; press() }
el('test').onclick = () => { el('menu').hidden = !el('menu').hidden }; el('proto').addEventListener('click', e => { const t = e.target.dataset.go; if (t) go(t) });
el('sizes').onclick = e => { const n = +e.target.dataset.n; if (n) { N = n; fits.clear(); players.forEach(newCells); press(); go(page) } }; el('grounds').onclick = e => { if (e.target.dataset.g) paintGround(e.target.dataset.g) };
el('menu').addEventListener('click', e => { const d = e.target.dataset.do; if (!d) return; el('menu').hidden = true; if (d === 'fill') { fill(); return page === 'squares' ? choose(cur) : 0 }
  const act = () => ({ note: () => { flyTo(focusOn(me)); setTimeout(() => leaveNote(me, 2, { text: pick(JABS) }), 700) }, bingo: () => win(players[1]), full: () => { flyTo(focusOn(me)); setTimeout(() => win(players[1], true), 900) }, mine: () => win(me, true) })[d](); if (playing) act(); else { go('play'); setTimeout(act, 3800) } });

/* ---------- start ---------- */
function size() { W = innerWidth; H = innerHeight; D = Math.min(3, devicePixelRatio || 1); cv.width = W * D; cv.height = H * D; dirty = true; if (playing && !ptr.size) { if (near()) Object.assign(cam, focusOn(closest())); else Object.assign(cam, overview()) } }
size(); addEventListener('resize', size); players.forEach((p, i) => { newCells(p); p.wrote = [0, 11, 6, 14, 9, 12, 0, 0][i] }); paintGround(ground); go('stamp'); requestAnimationFrame(frame);
document.fonts.load(`20px ${FONT}`).then(() => { fits.clear(); dirty = true }).catch(() => { });
