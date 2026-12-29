// Sand: everyone sits round one table that you spin. Squares are glass boxes that fill with falling sand.
{
  const G = 20, PX = 5; // grains per square side, screen pixels per grain in a celebration
  const tones = hex => { const n = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)); return [1, .93, 1.06].map(k => n.map(v => clamp(Math.round(v * k), 0, 255))) };
  const shade = () => 1 + (Math.random() * 3 | 0);
  let world = null; // screen-wide sand
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); return { c, x, img: x.createImageData(w, h) } };
  function paint(b, cells, w, look) { const d = b.img.data; for (let i = 0; i < cells.length; i++) { const v = cells[i], o = i * 4; if (v) { const t = look(v); d[o] = t[0]; d[o + 1] = t[1]; d[o + 2] = t[2]; d[o + 3] = 255 } else d[o + 3] = 0 } b.x.putImageData(b.img, 0, 0) }
  function fall(a, w, h, open, solid) { // one step of falling sand, bottom row first
    let moved = 0;
    for (let y = h - 1; y >= 0; y--) { const flip = Math.random() < .5; for (let q = 0; q < w; q++) {
      const x = flip ? q : w - 1 - q, i = y * w + x, v = a[i]; if (!v) continue;
      if (y === h - 1) { if (open && Math.random() < .8) { a[i] = 0; moved++ } continue }
      const free = j => !a[j] && !(solid && solid[j]); let j = i + w;
      if (!free(j)) { const s = Math.random() < .5 ? 1 : -1, l = x + s >= 0 && x + s < w && free(j + s), r = x - s >= 0 && x - s < w && free(j - s); j = l ? j + s : r ? j - s : -1 } else if (open && Math.random() < .12) continue;
      if (j >= 0) { a[j] = v; a[i] = 0; moved++ }
    } }
    return moved;
  }
  function screen() { if (!world) { const w = Math.ceil(W / PX), h = Math.ceil(H / PX); world = { w, h, a: new Uint8Array(w * h), b: mk(w, h), solid: new Uint8Array(w * h), jobs: [], t: 0, live: false } } return world }
  function walls() { const o = screen(); o.solid.fill(0); for (const s of solids()) for (let y = Math.max(0, s.y / PX | 0); y < Math.min(o.h, (s.y + s.h) / PX); y++) for (let x = Math.max(0, s.x / PX | 0); x < Math.min(o.w, (s.x + s.w) / PX); x++) { o.solid[y * o.w + x] = 1; o.a[y * o.w + x] = 0 } }

  variants.sand = {
    id: 'sand', name: 'Sand', font: '"Jersey 15"', weight: 400, bold: 400, size: 17.5, lead: .92, scheme: 'dark', dark: '#10241f',
    ground: '#17352f', palette: ['#ff7a59', '#ffd84d', '#6ecbff', '#a9e34b', '#ff9fd0', '#c3a6ff', '#f4efe0', '#3fd9b6'],
    css: { text: '#f4efe0', btn: '#f4efe0', 'btn-text': '#10241f', edge: '0', sheet: '#0f2622', 'sheet-text': '#f4efe0' },
    polar: true, snap: true, reach: 700, wait: 900,
    layout(ps) { // one straight edge per player, so the table is a polygon
      const n = ps.length, half = Math.PI / n, inner = (S / 2 + 22) / Math.tan(half), R = inner + S / 2; this.edge = R + S / 2 + 96; this.reach = this.edge / Math.cos(half); this.inner = inner;
      ps.forEach((p, i) => { const a = i / n * TAU; p.x = Math.sin(a) * R; p.y = Math.cos(a) * R; p.r = -a });
    },
    reset() { world = null },
    init(p) {
      p.tones = tones(p.color);
      p.sand = p.cells.map(c => { const s = { a: new Uint8Array(G * G), b: mk(G, G), n: 0, mode: '', x: 10 }; if (c.on) { for (let i = 0; i < G * G; i++) s.a[i] = shade(); s.n = G * G; paint(s.b, s.a, G, v => p.tones[v - 1]) } return s });
    },
    tick(p, i, u, v, on) {
      const s = p.sand[i]; s.x = clamp(u * G | 0, 1, G - 2); s.mode = on ? 'pour' : 'drain';
      if (RM) { s.a.fill(0); if (on) for (let j = 0; j < G * G; j++) s.a[j] = shade(); s.n = on ? G * G : 0; s.mode = ''; paint(s.b, s.a, G, v => p.tones[v - 1]) }
    },
    celebrate(p, cells, { me, loud, full }) {
      if (!loud && !me) return; const o = screen(); o.live = true; o.t = 0; walls();
      (full ? players : [p]).forEach((q, i) => o.jobs.push({ id: q.id, wait: i * .22, left: me ? (loud ? 1.5 : .7) : .55, rate: me ? .26 : .14 }));
    },
    step(dt) {
      let live = false;
      for (const p of players) p.sand.forEach(s => {
        if (!s.mode) return; live = true; let m = 0;
        for (let q = 0; q < 2; q++) {
          if (s.mode === 'pour') for (let k = 0; k < 7; k++) { let at = -1; for (let d = 0; d < G; d++) { const j = s.x + Math.round(rnd(-1, 1)) + (d % 2 ? 1 : -1) * (d + 1 >> 1); if (j >= 0 && j < G && !s.a[j]) { at = j; break } } if (at >= 0) { s.a[at] = shade(); m++ } }
          m += fall(s.a, G, G, s.mode === 'drain');
        }
        s.n = 0; for (const v of s.a) if (v) s.n++;
        paint(s.b, s.a, G, v => p.tones[v - 1]);
        if (!m || s.n === (s.mode === 'pour' ? G * G : 0)) s.mode = '';
      });
      const o = world; if (o?.live) {
        live = true; o.t += dt; let any = 0;
        if ((o.f = (o.f || 0) + 1) % 6 === 0) walls();
        for (let q = 0; q < 2; q++) {
          for (const j of o.jobs) { if ((j.wait -= dt / 2) > 0) { any++; continue } if ((j.left -= dt / 2) <= 0) continue; any++; const b = el('banner'), y = Math.ceil((b.classList.contains('in') ? b.offsetTop + b.offsetHeight : TOP) / PX) + 1; for (let k = 0; k < o.w * j.rate; k++) { const x = Math.random() * o.w | 0, i = y * o.w + x; if (!o.solid[i]) o.a[i] = j.id * 3 + shade() } }
          any += fall(o.a, o.w, o.h, o.t > 4.6, o.solid);
        }
        o.jobs = o.jobs.filter(j => j.left > 0);
        if (o.t > 4.6 && !o.jobs.length && (!any || o.t > 9)) { o.live = false; o.a.fill(0) }
        paint(o.b, o.a, o.w, v => players[(v - 1) / 3 | 0].tones[(v - 1) % 3]);
      }
      return live;
    },
    touch(x, y, dx, dy) { // drag a finger through the pile
      const o = world; if (!o?.live) return; const cx = x / PX | 0, cy = y / PX | 0, R = 5;
      for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const X = cx + i, Y = cy + j; if (i * i + j * j > R * R || X < 0 || Y < 0 || X >= o.w || Y >= o.h) continue; const a = Y * o.w + X, v = o.a[a]; if (!v) continue;
        const nx = clamp(X + Math.round(dx / PX * 2 + rnd(-6, 6)), 0, o.w - 1), ny = clamp(Y - 6 - (Math.random() * 12 | 0), 9, o.h - 1), b = ny * o.w + nx; if (!o.a[b] && !o.solid[b]) { o.a[b] = v; o.a[a] = 0 } }
    },
    under() {
      const n = players.length, R = this.reach; g.fillStyle = '#23514a'; g.beginPath();
      for (let i = 0; i < n; i++) { const a = (i + .5) / n * TAU; g.lineTo(Math.sin(a) * R, Math.cos(a) * R) } g.fill();
      // standings in the middle, always upright
      const list = ranking(), w = 48, gap = 10, tall = 330; g.save(); g.rotate(cam.r);
      list.forEach((p, i) => { const h = Math.max(6, p.count / (N * N) * tall), x = (i - n / 2) * (w + gap) + gap / 2; p.bar = p.bar === undefined ? h : p.bar; g.fillStyle = p.color; g.fillRect(x, tall / 2 - h, w, h) }); g.restore();
    },
    board(p, alpha) {
      const s = S / N, w = Math.max(3, 1.2 / cam.z); g.fillStyle = '#0f2622'; g.fillRect(0, 0, S, S); g.imageSmoothingEnabled = false;
      p.cells.forEach((c, i) => {
        const x = i % N * s, y = (i / N | 0) * s, q = p.sand[i]; if (q.n) g.drawImage(q.b.c, x, y, s + .5, s + .5);
        if (alpha) { g.globalAlpha = alpha; cellText(c.text, x + s / 2, y + s / 2, q.n > G * G * .5 ? '#10241f' : '#f4efe0'); g.globalAlpha = 1 }
      });
      g.fillStyle = '#23514a'; for (let i = 1; i < N; i++) { g.fillRect(i * s - w / 2, 0, w, S); g.fillRect(0, i * s - w / 2, S, w) }
    },
    tag(p, fs) {
      const y = S + 12, h = fs * 1.5; g.font = font(fs * 1.2); g.textAlign = 'center'; g.textBaseline = 'middle'; const w = Math.max(S * .4, g.measureText(p.name).width + fs);
      g.fillStyle = p.color; g.fillRect((S - w) / 2, y, w, h); g.fillStyle = p.text; g.fillText(p.name, S / 2, y + h * .5);
    },
    over() { const o = world; if (o?.live) { g.imageSmoothingEnabled = false; g.drawImage(o.b.c, 0, 0, o.w * PX, o.h * PX) } },
    list: ps => `<div class="cols">${ps.map(p => `<button data-p="${p.id}" aria-label="${p.name}, ${p.lines.length} lines, ${p.count} squares"><i style="background:${p.color};height:${14 + p.count / (N * N) * 80}%">${p.lines.length}</i>${p.name}</button>`).join('')}</div><p class="key">Number: lines. Height: squares.</p>`
  };
}
