// Counters: boards dropped on the table at odd angles. Each player has a colour and a shape, and ticks are loose pieces.
{
  const poly = (n, a = 0) => Array.from({ length: n }, (_, i) => [Math.sin(i / n * TAU + a), -Math.cos(i / n * TAU + a)]);
  const SHAPES = [ // unit radius
    null, // circle
    poly(4, Math.PI / 4).map(([x, y]) => [x * 1.18, y * 1.18]),
    poly(3).map(([x, y]) => [x * 1.22, y * 1.22 + .16]),
    poly(6, Math.PI / 6),
    Array.from({ length: 10 }, (_, i) => { const r = i % 2 ? .58 : 1.14, a = i / 10 * TAU; return [Math.sin(a) * r, -Math.cos(a) * r] }),
    poly(4).map(([x, y]) => [x * 1.16, y * 1.16]),
    [[-.38, -1], [.38, -1], [.38, -.38], [1, -.38], [1, .38], [.38, .38], [.38, 1], [-.38, 1], [-.38, .38], [-1, .38], [-1, -.38], [-.38, -.38]],
    poly(5).map(([x, y]) => [x * 1.06, y * 1.06])];
  const piece = (id, x, y, r, a, color) => {
    const s = SHAPES[id]; g.fillStyle = color; g.beginPath();
    if (!s) { g.arc(x, y, r, 0, TAU); g.moveTo(x, y) } else { const c = Math.cos(a) * r, n = Math.sin(a) * r; for (const [u, v] of s) g.lineTo(x + u * c - v * n, y + u * n + v * c) }
    g.fill();
  };
  const svg = p => { const s = SHAPES[p.id]; return `<svg viewBox="-1.25 -1.25 2.5 2.5" aria-hidden="true">${s ? `<polygon points="${s.map(q => q.map(n => n.toFixed(2)).join()).join(' ')}" fill="${p.color}"/>` : `<circle r="1" fill="${p.color}"/>`}</svg>` };
  let bits = [], spouts = [], age = 0;
  const bit = (p, x, y, r, vx, vy, loose) => bits.push({ id: p.id, color: p.color, x, y, r, vx, vy, a: rnd(0, TAU), w: rnd(-9, 9), loose });

  variants.counters = {
    id: 'counters', name: 'Counters', font: '"Londrina Solid"', weight: 400, bold: 900, size: 17.5, lead: 1.02, scheme: 'light', dark: '#1c1420',
    ground: '#f58fb8', palette: ['#ff5233', '#3d8bff', '#18b866', '#ffcf1a', '#9b6bff', '#ff9424', '#17c3ce', '#b5d916'],
    css: { text: '#1c1420', btn: '#1c1420', 'btn-text': '#ffffff', edge: '0', sheet: '#1c1420', 'sheet-text': '#ffffff' },
    reach: S / 2 + 40, wait: 420, marks: [],
    layout(ps) {
      const cols = W > H ? 4 : 2, rows = Math.ceil(ps.length / cols), rand = dice(5);
      seats(ps, Array.from({ length: cols * rows }, (_, i) => { const c = i % cols, r = i / cols | 0; return { x: (c - (cols - 1) / 2) * 372 + (rand() - .5) * 26, y: (r - (rows - 1) / 2) * 418 + (c % 2 ? 62 : -62) * (cols > 2 ? 1 : .7) + (rand() - .5) * 26, r: (rand() - .5) * .22 } }));
    },
    reset() { bits = []; spouts = []; this.marks = [] },
    init(p) { p.top = p.cells.map(c => ({ h: 0, v: 0, a: c.on ? rnd(-.35, .35) : 0, w: 0, sq: 0, sv: 0 })); p.busy = false },
    tick(p, i, u, v, on) {
      const t = p.top[i]; p.busy = true;
      if (on) { Object.assign(t, RM ? { h: 0 } : { h: 1.5, v: 0, a: rnd(-1.2, 1.2), w: rnd(-3, 3), drop: true }); return }
      const s = cellWorld(p, i), q = toScreen(s.x, s.y); if (!RM) { age = Math.max(age, 0); bit(p, q.x, q.y, S / N * .42 * cam.z, rnd(-260, 260), -620, true) }
    },
    celebrate(p, cells, { me, loud, full }) {
      cells.forEach((i, n) => { const t = p.top[i]; t.v = rnd(4.6, 5.6) + n * .25; t.w = rnd(-9, 9); t.h = Math.max(t.h, .01) }); p.busy = true;
      if (!loud && !me) return; age = 0;
      const n = full ? 130 : me ? (loud ? 84 : 36) : 22;
      for (let i = 0; i < n; i++) spouts.push({ at: i / n * (full ? 1.6 : .8), who: full ? players[i % players.length] : p, p, cell: cells[i % cells.length] }); // they jump out of the line itself
    },
    step(dt) {
      let live = false;
      for (const p of players) if (p.busy) {
        live = true; let stir = 0;
        p.top.forEach((t, i) => {
          if (t.h > 0 || t.v) {
            t.v -= 17 * dt; t.h += t.v * dt; t.a += t.w * dt; stir++;
            if (t.h <= 0) { const hit = -t.v; t.h = 0; t.v = hit > 1.1 ? hit * .36 : 0; t.w *= .4; t.sv -= hit * 1.5;
              if (t.drop) { t.drop = false; p.top.forEach((o, j) => { if (j === i || !p.cells[j].on) return; const d = Math.hypot(i % N - j % N, (i / N | 0) - (j / N | 0)); o.v = Math.max(o.v, 2.5 / d); o.h = Math.max(o.h, .001); o.w += rnd(-5, 5) / d }) } }
          } else t.w = 0;
          t.sv += (-420 * t.sq - 15 * t.sv) * dt; t.sq += t.sv * dt; if (Math.abs(t.sq) + Math.abs(t.sv) * .05 > .004) stir++; else t.sq = t.sv = 0;
        });
        if (!stir) p.busy = false;
      }
      if (bits.length || spouts.length) {
        live = true; age += dt;
        spouts = spouts.filter(s => { if (s.at > age) return true; const c = cellWorld(s.p, s.cell), q = toScreen(c.x, c.y); if (q.x > -80 && q.x < W + 80 && q.y > 0 && q.y < H + 80) bit(s.who, q.x + rnd(-24, 24), q.y + rnd(-16, 16), rnd(9, 20), rnd(-520, 520), rnd(-1050, -350)); return false });
         const walls = solids(), open = age > 5, sub = dt / 2;
        for (let q = 0; q < 2; q++) {
          for (const b of bits) { b.ox = b.x; b.oy = b.y; b.vy += 1500 * sub; b.x += b.vx * sub; b.y += b.vy * sub; b.a += b.w * sub }
          for (let it = 0; it < 3; it++) {
            for (let i = 0; i < bits.length; i++) { const a = bits[i]; if (a.loose) continue; for (let j = i + 1; j < bits.length; j++) { const b = bits[j]; if (b.loose) continue; const dx = b.x - a.x, dy = b.y - a.y, R = a.r + b.r, d2 = dx * dx + dy * dy; if (d2 >= R * R || !d2) continue; const d = Math.sqrt(d2), m = (R - d) / d / 2; a.x -= dx * m; a.y -= dy * m; b.x += dx * m; b.y += dy * m } }
            for (const b of bits) { if (b.loose) continue; b.x = clamp(b.x, b.r, W - b.r); if (!open && b.y > H - b.r) b.y = H - b.r;
              for (const s of walls) { const nx = clamp(b.x, s.x, s.x + s.w), ny = clamp(b.y, s.y, s.y + s.h), dx = b.x - nx, dy = b.y - ny, d = Math.hypot(dx, dy); if (d >= b.r) continue; if (d) { b.x = nx + dx / d * b.r; b.y = ny + dy / d * b.r } else b.y = s.y - b.r } }
          }
          for (const b of bits) { const vx = (b.x - b.ox) / sub, vy = (b.y - b.oy) / sub; if (!b.loose) { b.w = lerp(b.w, vx / b.r, .12); b.vx = vx * .995; b.vy = Math.min(vy, 1600) } }
        }
        bits = bits.filter(b => b.y < H + 60);
      }
      return live;
    },
    touch(x, y, dx, dy) { for (const b of bits) if (Math.hypot(b.x - x, b.y - y) < b.r + 34) { b.vx += dx * 22; b.vy += dy * 22 - 60 } },
    board(p, alpha) {
      const s = S / N, gap = Math.max(4, 1.3 / cam.z), order = p.cells.map((c, i) => i).filter(i => p.cells[i].on).sort((a, b) => p.top[a].h - p.top[b].h);
      g.fillStyle = '#ffffff'; p.cells.forEach((c, i) => g.fillRect(i % N * s + gap / 2, (i / N | 0) * s + gap / 2, s - gap, s - gap));
      for (const i of order) if (p.top[i].h < .9) one(i);
      if (alpha) { g.globalAlpha = alpha; p.cells.forEach((c, i) => cellText(c.text, (i % N + .5) * s, ((i / N | 0) + .5) * s, '#1c1420')); g.globalAlpha = 1 }
      for (const i of order) if (p.top[i].h >= .9) one(i);
      function one(i) { const t = p.top[i], k = 1 + t.h * .9; g.save(); g.translate((i % N + .5) * s, ((i / N | 0) + .5) * s - t.h * s * .35); g.scale(k * (1 - t.sq * .5), k * (1 + t.sq * .5)); piece(p.id, 0, 0, s * .43, t.a, p.color); g.restore() }
    },
    tag(p, fs) {
      const y = S + 8, h = fs * 1.6; g.font = font(fs * 1.12, 900); g.textAlign = 'left'; g.textBaseline = 'middle'; const w = g.measureText(p.name).width;
      const x = (S - w - h * 1.25) / 2; g.fillStyle = '#1c1420'; g.fillRect(x, y, w + h * 1.35, h); piece(p.id, x + h * .55, y + h / 2, h * .28, 0, p.color); g.fillStyle = '#ffffff'; g.fillText(p.name, x + h * 1.02, y + h * .54);
    },
    over() {
      // a marker at the edge of the screen for every board you can't see
      this.marks = []; if (near()) {
        const x0 = 24, x1 = W - 24, y0 = TOP + 26, y1 = H - BOT - 12, m = mid();
        for (const p of players) { const q = toScreen(p.x, p.y), R = S * cam.z * .5; if (q.x > -R + 40 && q.x < W + R - 40 && q.y > TOP - R + 40 && q.y < H + R - 40) continue;
          const dx = q.x - m.x, dy = q.y - m.y, k = Math.abs(((dy > 0 ? y1 : y0) - m.y) / (dy || 1)); this.marks.push({ p, x: clamp(m.x + dx * k, x0, x1), y: dy > 0 ? y1 : y0 }) } // top or bottom only, so they never cover your squares
        for (let it = 0; it < 6; it++) for (const a of this.marks) for (const b of this.marks) if (a !== b && Math.hypot(a.x - b.x, a.y - b.y) < 38) { const s = a.x < b.x || (a.x === b.x && a.p.id < b.p.id) ? -1 : 1; a.x = clamp(a.x + s * 10, x0, x1); b.x = clamp(b.x - s * 10, x0, x1) }
        for (const q of this.marks) { g.fillStyle = '#1c1420'; g.fillRect(q.x - 16, q.y - 16, 32, 32); piece(q.p.id, q.x, q.y, 9.5, 0, q.p.color) }
      }
      for (const b of bits) piece(b.id, b.x, b.y, b.r, b.a, b.color);
    },
    list: ps => `<div class="runs">${ps.map(p => `<button data-p="${p.id}"><span>${p.name}</span><span class="n">${p.lines.length} ${p.lines.length === 1 ? 'line' : 'lines'}</span><span class="c">${svg(p).repeat(p.count)}</span></button>`).join('')}</div>`
  };
}
