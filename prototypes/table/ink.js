// Ink: white table, thin black lines. The lines are springs and a tick is ink spreading from your finger.
{
  let drops = [], floods = [];
  const PTS = 44;
  const flood = (p, x, y, reach, delay, hold, color) => {
    const a = rnd(0, TAU), b = rnd(0, TAU), c = rnd(0, TAU);
    floods.push({ p, x, y, reach, delay, hold, color, t: 0, pts: Array.from({ length: PTS }, (_, i) => { const w = i / PTS * TAU; return { r: 0, v: 0, f: 1 + .16 * Math.sin(3 * w + a) + .11 * Math.sin(5 * w + b) + .07 * Math.sin(9 * w + c) } }) });
  };
  const blob = pts => { // smooth closed curve through the midpoints
    const n = pts.length; g.beginPath();
    for (let i = 0; i <= n; i++) { const a = pts[i % n], b = pts[(i + 1) % n], mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2; i ? g.quadraticCurveTo(a.x, a.y, mx, my) : g.moveTo(mx, my) }
    g.fill();
  };
  const h = (r, c) => r * N + c, v = (r, c) => r * (N + 1) + c;
  const edgeTo = (x0, y0, x1, y1, off, flat) => flat ? g.quadraticCurveTo((x0 + x1) / 2, y0 + off * 2, x1, y1) : g.quadraticCurveTo(x0 + off * 2, (y0 + y1) / 2, x1, y1);
  function cellPath(p, r, c) {
    const s = S / N, x = c * s, y = r * s, E = p.ink; g.beginPath(); g.moveTo(x, y);
    edgeTo(x, y, x + s, y, E.h[h(r, c)].x, true); edgeTo(x + s, y, x + s, y + s, E.v[v(r, c + 1)].x, false);
    edgeTo(x + s, y + s, x, y + s, E.h[h(r + 1, c)].x, true); edgeTo(x, y + s, x, y, E.v[v(r, c)].x, false); g.closePath();
  }
  function splash(x, y, color, n, speed, size) {
    if (!RM) for (let i = 0; i < n; i++) { const a = rnd(0, TAU), s = rnd(.4, 1) * speed; drops.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, r: rnd(.35, 1) * size, t: 0, life: rnd(.45, .9), color }) }
  }
  variants.ink = {
    id: 'ink', name: 'Ink', font: '"Averia Serif Libre"', weight: 400, bold: 700, size: 13.5, lead: 1.1, scheme: 'light',
    ground: '#ffffff', palette: ['#f0321e', '#1747ff', '#00936b', '#ffb000', '#8a2be2', '#ff6fae', '#00a7e1', '#1a1a1a'],
    css: { text: '#141414', btn: '#ffffff', 'btn-text': '#141414', edge: '1.5px solid #141414', sheet: '#ffffff', 'sheet-text': '#141414' },
    snap: true, reach: S / 2 + 26, wait: 330,
    layout(ps) {
      const cols = W > H ? 4 : 2, rows = Math.ceil(ps.length / cols);
      seats(ps, Array.from({ length: cols * rows }, (_, i) => ({ x: (i % cols - (cols - 1) / 2) * (S + 40), y: ((i / cols | 0) - (rows - 1) / 2) * (S + 92) })));
    },
    reset() { drops = []; floods = [] },
    init(p) {
      const e = n => Array.from({ length: n }, () => ({ x: 0, v: 0 }));
      p.ink = { h: e((N + 1) * N), v: e((N + 1) * N), k: p.cells.map(c => c.on ? 1 : 0), from: p.cells.map(() => [.5, .5]), live: false };
    },
    tick(p, i, u, w, on) {
      const r = i / N | 0, c = i % N, E = p.ink, push = (on ? 330 : -200) * (4 / N) * (RM ? 0 : 1), at = cellWorld(p, i, u, w);
      E.from[i] = [u, w]; E.live = true; if (RM) E.k[i] = on ? 1 : 0;
      E.h[h(r, c)].v -= push; E.h[h(r + 1, c)].v += push; E.v[v(r, c)].v -= push; E.v[v(r, c + 1)].v += push;
      if (on) splash(at.x, at.y, p.color, 9, 420, 7);
    },
    celebrate(p, cells, { me, loud, full }) {
      const reach = me ? Math.hypot(W, H) / cam.z * .62 : loud ? 300 : 130;
      const wave = (delay, color, hold) => cells.forEach((i, n) => { if (!full || n % 3 === 0) { const c = cellWorld(p, i); flood(p, c.x, c.y, reach, delay + (full ? 0 : n * .05), hold, color) } });
      if (full) V.palette.forEach((c, i) => i !== p.id && wave(i * .16, c, 1.7 - i * .05));
      wave(full ? 1.35 : 0, p.color, full ? 1.5 : .95);
      cells.forEach(i => { const c = cellWorld(p, i); splash(c.x, c.y, p.color, me ? 14 : 6, me ? 1100 : 600, me ? 20 : 11) });
    },
    step(dt) {
      let live = false;
      for (const p of players) {
        const E = p.ink; if (!E.live) continue; live = true; let energy = 0;
        for (let q = 0; q < 2; q++) {
          const d = dt / 2;
          const run = (a, cols, rows) => { for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
            const e = a[r * cols + c]; let pull = 0;
            if (r) pull += a[(r - 1) * cols + c].x - e.x; if (r < rows - 1) pull += a[(r + 1) * cols + c].x - e.x;
            if (c) pull += a[r * cols + c - 1].x - e.x; if (c < cols - 1) pull += a[r * cols + c + 1].x - e.x;
            e.v += (-720 * e.x + 330 * pull - 7.5 * e.v) * d; energy += Math.abs(e.x) + Math.abs(e.v) * .02;
          } for (const e of a) e.x += e.v * d };
          run(E.h, N, N + 1); run(E.v, N + 1, N);
        }
        E.k.forEach((k, i) => { const t = p.cells[i].on ? 1 : 0; if (k !== t) { E.k[i] = t ? Math.min(1, k + dt / .42) : Math.max(0, k - dt / .26); energy += 9 } });
        if (energy < .6) { E.live = false; for (const e of [...E.h, ...E.v]) e.x = e.v = 0 }
      }
      for (const d of drops) { d.t += dt; const k = Math.exp(-dt * 6); d.x += d.vx * dt; d.y += d.vy * dt; d.vx *= k; d.vy *= k }
      drops = drops.filter(d => d.t < d.life);
      for (const f of floods) {
        f.t += dt; const t = f.t - f.delay; if (t < 0) continue; const goal = t < f.hold ? f.reach : 0; f.max = 0;
        for (const q of f.pts) { q.v += ((goal * q.f - q.r) * (goal ? 34 : 46) - q.v * (goal ? 9 : 12)) * dt; q.r += q.v * dt; if (q.r < 0) q.r = q.v = 0; f.max = Math.max(f.max, q.r) }
        f.done = t > f.hold && f.max < 6;
      }
      floods = floods.filter(f => !f.done);
      return live || drops.length > 0 || floods.length > 0;
    },
    front: p => floods.some(f => f.p === p),
    middle() { for (const f of floods) if (f.t > f.delay) { g.fillStyle = f.color; blob(f.pts.map((q, i) => ({ x: f.x + Math.cos(i / PTS * TAU) * q.r, y: f.y + Math.sin(i / PTS * TAU) * q.r }))) } },
    board(p, alpha) {
      const s = S / N, E = p.ink; g.fillStyle = '#ffffff'; g.fillRect(0, 0, S, S);
      p.cells.forEach((c, i) => {
        const r = i / N | 0, k = i % N, t = E.k[i]; if (t <= 0) return;
        cellPath(p, r, k); g.fillStyle = p.color; if (t >= 1) return void g.fill();
        g.save(); g.clip(); const [u, w] = E.from[i], e = 1 - (1 - t) ** 2.2, R = e * s * 1.55;
        blob(Array.from({ length: 22 }, (_, j) => { const a = j / 22 * TAU, q = R * (1 + .2 * (1 - e) * Math.sin(3 * a + i) + .16 * (1 - e) * Math.sin(7 * a + i * 2)); return { x: (k + u) * s + Math.cos(a) * q, y: (r + w) * s + Math.sin(a) * q } })); g.restore();
      });
      g.strokeStyle = '#141414'; g.lineWidth = Math.max(1.5, .9 / cam.z); g.lineCap = 'square'; g.beginPath();
      for (let r = 0; r <= N; r++) for (let c = 0; c < N; c++) { g.moveTo(c * s, r * s); edgeTo(c * s, r * s, c * s + s, r * s, E.h[h(r, c)].x, true) }
      for (let r = 0; r < N; r++) for (let c = 0; c <= N; c++) { g.moveTo(c * s, r * s); edgeTo(c * s, r * s, c * s, r * s + s, E.v[v(r, c)].x, false) }
      g.stroke();
      if (alpha) { g.globalAlpha = alpha; p.cells.forEach((c, i) => cellText(c.text, (i % N + .5) * s, ((i / N | 0) + .5) * s, E.k[i] > .45 ? p.text : '#141414')); g.globalAlpha = 1 }
    },
    tag(p, fs) {
      const y = S + 10; g.font = font(fs, 700); g.textAlign = 'left'; g.textBaseline = 'middle'; const w = g.measureText(p.name).width;
      g.fillStyle = p.color; g.fillRect(-.75, y, w + fs * 1.1, fs * 1.55); g.fillStyle = p.text; g.fillText(p.name, fs * .55, y + fs * .82);
    },
    above() { for (const d of drops) { const k = 1 - d.t / d.life; g.fillStyle = d.color; g.beginPath(); g.arc(d.x, d.y, d.r * Math.min(1, k * 1.8), 0, TAU); g.fill() } },
    list: ps => `<div class="rows"><div class="head"><span></span><span></span><span></span><span class="n">Lines</span><span class="n">Squares</span></div>${ps.map((p, i) => `<button data-p="${p.id}"><span>${i + 1}</span><svg viewBox="0 0 ${N} ${N}" aria-hidden="true">${p.cells.map((c, j) => c.on ? `<rect x="${j % N}" y="${j / N | 0}" width="1.02" height="1.02" fill="${p.color}"/>` : '').join('')}<rect width="${N}" height="${N}" fill="none" stroke="#141414" stroke-width="${N / 22}"/></svg><span>${p.name}</span><span class="n">${p.lines.length}</span><span class="n">${p.count}</span></button>`).join('')}</div>`
  };
}
