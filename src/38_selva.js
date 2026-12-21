// ============================================================
// ETAPA 5: A MATA FECHADA (primeira pessoa)
// Nas ilhas grandes da Mata Selvagem tem uma trilha no chão. Ela leva
// para dentro da mata fechada: vista em primeira pessoa (raycaster,
// como os jogos antigos de labirinto), escura debaixo das copas.
// A Matriarca ronda: no escuro só os olhos brilham. Ela some, aparece
// em outro lugar, se prepara (os olhos acendem e ela ruge) e dá o
// bote. Golpeie na hora em que ela chega perto. A lanterna mostra o
// corpo dela; sem luz, só os olhos.
// ============================================================
const SV_N = 21;              // labirinto 21 x 21 células
const SV_TS = 64;             // texturas 64 x 64
const SV_WALL_H = 1.6;        // árvores altas
const SV_EYE = 0.5;           // altura dos olhos
const SV_PLANE = 0.66;        // campo de visão (66 graus)
const Selva = {
  d: null, t: 0, tex: null, cv: null, img: null, u32: null, zbuf: null,

  // ---------- entrar e sair ----------
  enter(isl, st) {
    const G = Game;
    if (Cena.busy()) return;
    Cena.go(() => {
      this.build(isl, st);
      G.scene = 'selva';
      G.player.away = 'selva';
      Click.target = null;
      tocarSom('desembarcar');
      G.showHint('selva');
      HUD.toast('Mata fechada', this.d.calm ? 'A Matriarca já caiu: a mata está calma' : 'Algo grande ronda no escuro');
    });
  },
  exit(done) {
    const G = Game, p = G.player;
    if (Cena.busy()) return;
    Cena.go(() => {
      const D = this.d;
      G.scene = 'mar'; p.away = null;
      p.aboard = false; p.swim = false;
      p.x = D.trail.x; p.y = D.trail.y + 24; p.z = Math.max(0, heightAt(p.x, p.y));
      p.lastSafe = { x: p.x, y: p.y };
      G.cam.x = p.x; G.cam.y = p.y;
      Click.target = null;
      tocarSom('desembarcar');
      if (done) HUD.toast('Saiu da mata', 'O Olho da Matriarca vai com você');
      this.d = null;
    });
  },

  // ---------- geração ----------
  build(isl, st) {
    if (!this.tex) this.makeTextures();
    const N = SV_N, rng = makeRng(Math.floor(hash3(isl.ci, isl.cj, WORLD_SEED + 777) * 4294967295));
    const m = new Uint8Array(N * N).fill(1), at = (x, y) => y * N + x;
    // labirinto por busca em profundidade (células ímpares), depois buracos para fazer voltas
    const sx = 11, sy = N - 2;
    m[at(sx, sy)] = 0;
    const stack = [[sx, sy]];
    while (stack.length) {
      const [cx, cy] = stack[stack.length - 1];
      const opts = [[2, 0], [-2, 0], [0, 2], [0, -2]].filter(([dx, dy]) => { const nx = cx + dx, ny = cy + dy; return nx > 0 && ny > 0 && nx < N - 1 && ny < N - 1 && m[at(nx, ny)] === 1; });
      if (!opts.length) { stack.pop(); continue; }
      const [dx, dy] = opts[Math.floor(rng() * opts.length)];
      m[at(cx + dx / 2, cy + dy / 2)] = 0; m[at(cx + dx, cy + dy)] = 0;
      stack.push([cx + dx, cy + dy]);
    }
    for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) {
      if (m[at(x, y)] !== 1 || rng() > 0.16) continue;
      if ((m[at(x - 1, y)] === 0 && m[at(x + 1, y)] === 0) || (m[at(x, y - 1)] === 0 && m[at(x, y + 1)] === 0)) m[at(x, y)] = 0;
    }
    // distância (em passos) desde a entrada
    const dist = this.bfs(m, sx, sy);
    let far = { x: sx, y: sy, d: 0 };
    for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) { const d = dist[at(x, y)]; if (d > far.d && d < 9999) far = { x, y, d }; }
    // clareiras: o ninho no ponto mais longe e mais duas no caminho
    const clear = (cx, cy, r) => { for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) if (x > 0 && y > 0 && x < N - 1 && y < N - 1) m[at(x, y)] = 0; };
    const nest = { x: clamp(far.x, 3, N - 4), y: clamp(far.y, 3, N - 4) };
    clear(nest.x, nest.y, 2);
    for (let k = 0; k < 2; k++) { const x = 3 + Math.floor(rng() * (N - 6)), y = 3 + Math.floor(rng() * (N - 8)); if (Math.hypot(x - sx, y - sy) > 5) clear(x, y, 1); }
    // tipo de parede: tronco, moita, pedra (a borda é sempre moita fechada)
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      if (m[at(x, y)] === 0) continue;
      const edge = x === 0 || y === 0 || x === N - 1 || y === N - 1, r = rng();
      m[at(x, y)] = edge ? 2 : r < 0.56 ? 1 : r < 0.9 ? 2 : 3;
    }
    const dist2 = this.bfs(m, sx, sy);
    const open = [];
    for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) if (m[at(x, y)] === 0 && dist2[at(x, y)] < 9999) open.push({ x, y, d: dist2[at(x, y)] });
    const pick = (minD) => { const c = open.filter(o => o.d >= minD); const o = c[Math.floor(rng() * c.length)] || open[0]; return { x: o.x + 0.2 + rng() * 0.6, y: o.y + 0.2 + rng() * 0.6, d: o.d }; };
    const sprites = [];
    // samambaias, cogumelos que brilham, ossos perto do ninho, frutas e o baú num beco
    for (let k = 0; k < 34; k++) { const q = pick(1); sprites.push({ kind: 'fern', x: q.x, y: q.y, s: 0.45 + rng() * 0.35, v: Math.floor(rng() * 2) }); }
    for (let k = 0; k < 14; k++) { const q = pick(2); sprites.push({ kind: 'cogu', x: q.x, y: q.y, s: 0.28 + rng() * 0.12, v: Math.floor(rng() * 2) }); }
    for (let k = 0; k < 5; k++) sprites.push({ kind: 'osso', x: nest.x + 0.5 + (rng() - 0.5) * 3.6, y: nest.y + 0.5 + (rng() - 0.5) * 3.6, s: 0.3, v: k % 2 });
    for (let k = 0; k < 5; k++) { const q = pick(3); sprites.push({ kind: 'fruta', x: q.x, y: q.y, s: 0.26, v: Math.floor(rng() * 3) }); }
    // baú: o beco sem saída mais longe da entrada (que não seja o ninho)
    let chest = null;
    for (const o of open) {
      const walls = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => m[at(o.x + dx, o.y + dy)] !== 0).length;
      if (walls === 3 && Math.hypot(o.x - nest.x, o.y - nest.y) > 3 && (!chest || o.d > chest.d)) chest = { x: o.x + 0.5, y: o.y + 0.5, d: o.d };
    }
    if (chest) sprites.push({ kind: 'bau', x: chest.x, y: chest.y, s: 0.42, v: 0, open: false });
    sprites.push({ kind: 'poste', x: sx + 0.5, y: sy + 0.75, s: 0.7, v: 0 });
    const calm = Inv.hasRelic('matriarca') || Inv.d.chefes.indexOf('matriarca') >= 0;
    this.d = {
      isl, st, trail: st.trail || { x: isl.cx, y: isl.cy }, m, N, nest, nestD: far.d, sprites, calm,
      p: { x: sx + 0.5, y: sy + 0.5, a: -Math.PI / 2, bob: 0, atkT: -1, hitDone: false, dodgeT: 0, dodgeCd: 0, stepT: 0, holdT: 0 },
      mat: null, flies: [], decoys: [], relic: null, shake: 0, t: 0, seen: false, done: false,
    };
    // vagalumes
    for (let k = 0; k < 40; k++) { const q = pick(0); this.d.flies.push({ x: q.x, y: q.y, z: 0.3 + rng() * 0.9, ph: rng() * 6.28, sp: 0.4 + rng() * 0.6 }); }
    this.t = 0;
  },
  bfs(m, sx, sy) {
    const N = SV_N, d = new Int32Array(N * N).fill(9999), q = [sx + sy * N];
    d[sx + sy * N] = 0;
    for (let i = 0; i < q.length; i++) {
      const c = q[i], x = c % N, y = (c - x) / N;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy, n = ny * N + nx;
        if (nx < 0 || ny < 0 || nx >= N || ny >= N || m[n] !== 0 || d[n] <= d[c] + 1) continue;
        d[n] = d[c] + 1; q.push(n);
      }
    }
    return d;
  },
  wall(x, y) { const D = this.d, ix = Math.floor(x), iy = Math.floor(y); if (ix < 0 || iy < 0 || ix >= D.N || iy >= D.N) return 2; return D.m[iy * D.N + ix]; },
  clearLine(x0, y0, x1, y1) {
    const l = Math.hypot(x1 - x0, y1 - y0), n = Math.ceil(l / 0.1);
    for (let i = 1; i < n; i++) if (this.wall(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n)) return false;
    return true;
  },

  // ---------- texturas feitas no código ----------
  makeTextures() {
    const T = SV_TS, rng = makeRng(9191);
    const mk = (fn) => { const a = new Uint8Array(T * T * 3); for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) { const c = fn(x, y); const i = (y * T + x) * 3; a[i] = clamp(c[0], 0, 1) * 255; a[i + 1] = clamp(c[1], 0, 1) * 255; a[i + 2] = clamp(c[2], 0, 1) * 255; } return a; };
    const n2 = (x, y, s, f) => fbm(x / f, y / f, s, 3);
    // tronco: casca com sulcos verticais, musgo e nós
    const bark = mk((x, y) => {
      const wob = vnoise(x / 5, y / 18, 11) * 6;
      const groove = Math.abs(((x + wob) % 9) - 4.5) / 4.5;
      let c = [0.3, 0.21, 0.14].map(v => v * (0.55 + 0.6 * groove) * (0.85 + 0.3 * vnoise(x / 2, y / 3, 12)));
      const moss = smoothstep(0.55, 0.7, n2(x, y, 13, 14));
      c = c.map((v, i) => v * (1 - moss) + [0.2, 0.32, 0.12][i] * moss * (0.8 + 0.4 * vnoise(x, y, 14)));
      const kx = x - 40, ky = y - 22; if (kx * kx / 9 + ky * ky / 16 < 1) c = c.map(v => v * 0.55);
      return c;
    });
    // moita: folhas sobrepostas de vários verdes
    const leaf = new Float32Array(T * T * 3);
    for (let i = 0; i < T * T; i++) { leaf[i * 3] = 0.04; leaf[i * 3 + 1] = 0.09; leaf[i * 3 + 2] = 0.05; }
    for (let k = 0; k < 230; k++) {
      const cx = rng() * T, cy = rng() * T, a = rng() * 3.14, rl = 3 + rng() * 4, rw = 1.5 + rng() * 1.5;
      const g = 0.6 + rng() * 0.6, col = rng() < 0.12 ? [0.36, 0.42, 0.14] : [0.1 * g, 0.3 * g, 0.12 * g];
      for (let y = -8; y <= 8; y++) for (let x = -8; x <= 8; x++) {
        const u = x * Math.cos(a) + y * Math.sin(a), v = -x * Math.sin(a) + y * Math.cos(a);
        if (u * u / (rl * rl) + v * v / (rw * rw) > 1) continue;
        const px = ((Math.floor(cx + x) % T) + T) % T, py = ((Math.floor(cy + y) % T) + T) % T, i = (py * T + px) * 3;
        const sh = 0.75 + 0.35 * (v / rw);
        leaf[i] = col[0] * sh; leaf[i + 1] = col[1] * sh; leaf[i + 2] = col[2] * sh;
      }
    }
    const bush = mk((x, y) => { const i = (y * T + x) * 3; return [leaf[i], leaf[i + 1], leaf[i + 2]]; });
    // pedra com musgo em cima
    const rock = mk((x, y) => {
      const b = 0.34 + 0.2 * n2(x, y, 21, 10) + 0.08 * vnoise(x, y, 22);
      let c = [b, b * 0.98, b * 0.95];
      const crack = Math.abs(vnoise(x / 6, y / 6, 23) - 0.5) < 0.03; if (crack) c = c.map(v => v * 0.5);
      const moss = smoothstep(0.4, 0.6, n2(x, y, 24, 9) + (1 - y / T) * 0.3);
      return c.map((v, i) => v * (1 - moss * 0.8) + [0.18, 0.3, 0.12][i] * moss * 0.8);
    });
    // chão: folhas secas, terra e raízes
    const floor = mk((x, y) => {
      const b = n2(x, y, 31, 16);
      let c = [0.2 + 0.08 * b, 0.15 + 0.06 * b, 0.08 + 0.03 * b];
      const lf = hash3(x >> 1, y >> 1, 32);
      if (lf > 0.82) c = lf > 0.94 ? [0.42, 0.28, 0.1] : lf > 0.88 ? [0.18, 0.24, 0.08] : [0.3, 0.2, 0.09];
      const root = Math.abs(vnoise(x / 9, y / 3, 33) - 0.5) < 0.025; if (root) c = [0.12, 0.08, 0.05];
      return c.map(v => v * (0.85 + 0.3 * vnoise(x, y, 34)));
    });
    // copa: folhas escuras com buracos de céu
    const sky = new Uint8Array(T * T);
    const canopy = mk((x, y) => {
      const b = n2(x, y, 41, 12);
      const hole = b > 0.7 && hash3(x >> 1, y >> 1, 42) > 0.5;
      if (hole) { sky[y * T + x] = 1; return [0.5, 0.6, 0.55]; }
      const lf = vnoise(x / 2.5, y / 2.5, 43);
      return [0.03 + 0.04 * lf, 0.07 + 0.1 * lf, 0.04 + 0.04 * lf];
    });
    this.tex = { walls: [null, bark, bush, rock], floor, canopy, sky };
    // sprites (RGBA): samambaia, cogumelo, osso, fruta, baú, poste com lanterna, Matriarca
    const spr = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); draw(g, w, h); return { w, h, px: g.getImageData(0, 0, w, h).data }; };
    const fern = (tint) => spr(48, 40, (g, w, h) => {
      for (let k = 0; k < 9; k++) {
        const a = -Math.PI / 2 + (k - 4) * 0.32, L = 18 + (k % 3) * 4;
        g.strokeStyle = `rgb(${30 + k * 3},${80 + tint + k * 6},${36})`; g.lineWidth = 2;
        g.beginPath(); g.moveTo(24, h); g.quadraticCurveTo(24 + Math.cos(a) * L * 0.5, h - 6 + Math.sin(a) * L * 0.6, 24 + Math.cos(a) * L, h + Math.sin(a) * L * 0.9); g.stroke();
        for (let j = 2; j < 8; j++) { const t = j / 8, x = 24 + Math.cos(a) * L * t, y = h + Math.sin(a) * L * 0.9 * t - 3 * t; g.fillStyle = `rgb(${40 + j * 4},${100 + tint + j * 8},${44})`; g.fillRect(Math.round(x - 2), Math.round(y), 4, 1); }
      }
    });
    const cogu = (hue) => spr(24, 24, (g, w, h) => {
      for (let k = 0; k < 3; k++) {
        const x = 5 + k * 7, s = 3 + (k % 2) * 2;
        g.fillStyle = '#d8d0b8'; g.fillRect(x - 1, h - 8 + (k % 2) * 2, 2, 8);
        g.fillStyle = hue ? '#7cf0d8' : '#d080ff'; g.beginPath(); g.ellipse(x, h - 9 + (k % 2) * 2, s, s * 0.6, 0, Math.PI, 0); g.fill();
      }
    });
    const osso = (v) => spr(24, 12, (g) => { g.fillStyle = '#d8d2c0'; if (v) { g.beginPath(); g.ellipse(12, 7, 6, 4, 0, 0, 7); g.fill(); g.fillStyle = '#2a2420'; g.fillRect(9, 6, 2, 2); g.fillRect(13, 6, 2, 2); } else { g.fillRect(3, 7, 18, 2); g.fillRect(2, 5, 3, 3); g.fillRect(2, 8, 3, 3); g.fillRect(19, 5, 3, 3); g.fillRect(19, 8, 3, 3); } });
    const fruta = (v) => spr(16, 16, (g) => { g.fillStyle = ['#e0602a', '#f0c040', '#b03a8a'][v]; g.beginPath(); g.arc(8, 10, 5, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,0.5)'; g.fillRect(6, 7, 2, 2); g.fillStyle = '#3a7a2a'; g.fillRect(8, 3, 3, 2); });
    const bau = (open) => spr(32, 24, (g) => { g.fillStyle = '#5a3a1e'; g.fillRect(3, 9, 26, 14); g.fillStyle = '#3a2410'; g.fillRect(3, 15, 26, 2); g.fillStyle = '#c09040'; g.fillRect(14, 13, 4, 5); if (open) { g.fillStyle = '#2a1a0a'; g.fillRect(4, 6, 24, 4); } else { g.fillStyle = '#6a4626'; g.fillRect(3, 5, 26, 5); } });
    const poste = spr(16, 48, (g) => { g.fillStyle = '#4a3420'; g.fillRect(7, 10, 3, 38); g.fillStyle = '#2a2a2a'; g.fillRect(4, 4, 9, 9); g.fillStyle = '#ffd080'; g.fillRect(6, 6, 5, 5); });
    // a Matriarca: felina enorme, agachada, de frente, cabeça baixa (pelo escuro com rajas, cicatriz no olho)
    const fur = (g, x, y, rx, ry, base, rim) => { const gr = g.createRadialGradient(x, y - ry * 0.5, 2, x, y, Math.max(rx, ry)); gr.addColorStop(0, rim); gr.addColorStop(0.7, base); gr.addColorStop(1, '#0c0907'); g.fillStyle = gr; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 7); g.fill(); };
    const strokes = (g, x0, y0, w, h, n, col, seed) => { const r = makeRng(seed); g.strokeStyle = col; g.lineWidth = 1; for (let k = 0; k < n; k++) { const x = x0 + r() * w, y = y0 + r() * h; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 3, y + 3 + r() * 3); g.stroke(); } };
    const mat = spr(144, 104, (g, w, h) => {
      fur(g, 72, 70, 62, 30, '#1e1814', '#3e3128');                       // corpo e ombros
      fur(g, 30, 60, 22, 20, '#1c1612', '#3a2e25'); fur(g, 114, 60, 22, 20, '#1c1612', '#3a2e25');
      g.fillStyle = '#1a1411';                                             // patas da frente
      g.beginPath(); g.ellipse(34, 92, 15, 9, -0.2, 0, 7); g.fill(); g.beginPath(); g.ellipse(110, 92, 15, 9, 0.2, 0, 7); g.fill();
      g.fillRect(24, 66, 18, 24); g.fillRect(102, 66, 18, 24);
      g.fillStyle = '#d8ccb0';                                             // garras
      for (const bx of [24, 30, 36, 42]) { g.beginPath(); g.moveTo(bx, 97); g.lineTo(bx + 2, 103); g.lineTo(bx + 4, 97); g.fill(); }
      for (const bx of [100, 106, 112, 118]) { g.beginPath(); g.moveTo(bx, 97); g.lineTo(bx + 2, 103); g.lineTo(bx + 4, 97); g.fill(); }
      g.strokeStyle = '#0e0b09'; g.lineWidth = 3;                          // rajas nos ombros
      for (let k = 0; k < 7; k++) { g.beginPath(); g.moveTo(16 + k * 6, 48 + (k % 2) * 4); g.quadraticCurveTo(20 + k * 6, 60, 14 + k * 6, 74); g.stroke(); g.beginPath(); g.moveTo(128 - k * 6, 48 + (k % 2) * 4); g.quadraticCurveTo(124 - k * 6, 60, 130 - k * 6, 74); g.stroke(); }
      strokes(g, 10, 44, 124, 40, 160, 'rgba(90,72,58,0.55)', 71);
      // cabeça
      g.fillStyle = '#1e1814';
      g.beginPath(); g.moveTo(50, 24); g.lineTo(54, 4); g.lineTo(64, 18); g.fill();          // orelhas
      g.beginPath(); g.moveTo(94, 24); g.lineTo(90, 4); g.lineTo(80, 18); g.fill();
      g.fillStyle = '#5a3a30'; g.beginPath(); g.moveTo(54, 20); g.lineTo(55, 9); g.lineTo(61, 18); g.fill(); g.beginPath(); g.moveTo(90, 20); g.lineTo(89, 9); g.lineTo(83, 18); g.fill();
      fur(g, 72, 42, 28, 24, '#221b16', '#4a3b30');
      g.fillStyle = '#0e0b09'; g.fillRect(52, 32, 40, 3);                  // sobrancelha franzida
      g.beginPath(); g.moveTo(58, 33); g.lineTo(86, 33); g.lineTo(80, 38); g.lineTo(64, 38); g.fill();
      g.fillStyle = '#080605'; g.beginPath(); g.ellipse(60, 40, 6, 3.5, 0.25, 0, 7); g.fill(); g.beginPath(); g.ellipse(84, 40, 6, 3.5, -0.25, 0, 7); g.fill();   // olhos
      fur(g, 72, 54, 15, 11, '#4a3a2e', '#6a5544');                       // focinho
      g.fillStyle = '#120c0a'; g.beginPath(); g.moveTo(66, 47); g.lineTo(78, 47); g.lineTo(72, 53); g.fill();   // nariz
      g.fillStyle = '#3a0e0c'; g.beginPath(); g.ellipse(72, 62, 10, 6, 0, 0, Math.PI); g.fill();               // boca aberta
      g.fillStyle = '#e0d6bc';                                             // presas
      g.beginPath(); g.moveTo(64, 61); g.lineTo(66, 70); g.lineTo(68, 61); g.fill(); g.beginPath(); g.moveTo(76, 61); g.lineTo(78, 70); g.lineTo(80, 61); g.fill();
      g.strokeStyle = 'rgba(170,150,130,0.5)'; g.lineWidth = 1;            // bigodes
      for (const [s, yy] of [[-1, 55], [-1, 58], [1, 55], [1, 58]]) { g.beginPath(); g.moveTo(72 + s * 9, yy); g.lineTo(72 + s * 30, yy - 3 + (yy - 55)); g.stroke(); }
      g.strokeStyle = '#6a5040'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(52, 30); g.lineTo(66, 48); g.stroke();   // cicatriz
      strokes(g, 48, 26, 48, 30, 60, 'rgba(100,80,64,0.5)', 72);
    });
    const morta = spr(144, 56, (g) => {
      fur(g, 76, 40, 62, 14, '#1e1814', '#3a2e25');
      fur(g, 22, 36, 18, 14, '#221b16', '#3a2e25');
      g.fillStyle = '#1a1411'; g.fillRect(40, 46, 70, 8);
      g.strokeStyle = '#0e0b09'; g.lineWidth = 3; for (let k = 0; k < 8; k++) { g.beginPath(); g.moveTo(48 + k * 10, 28); g.lineTo(46 + k * 10, 46); g.stroke(); }
      g.fillStyle = '#e0d6bc'; g.beginPath(); g.moveTo(12, 40); g.lineTo(14, 46); g.lineTo(16, 40); g.fill();
    });
    const olho = spr(16, 16, (g) => { const gr = g.createRadialGradient(8, 8, 1, 8, 8, 7); gr.addColorStop(0, 'rgba(255,240,200,1)'); gr.addColorStop(0.5, 'rgba(255,200,90,0.9)'); gr.addColorStop(1, 'rgba(255,150,40,0)'); g.fillStyle = gr; g.fillRect(0, 0, 16, 16); });
    this.spr = { fern: [fern(0), fern(30)], cogu: [cogu(0), cogu(1)], osso: [osso(0), osso(1)], fruta: [fruta(0), fruta(1), fruta(2)], bau: [bau(false), bau(true)], poste: [poste], mat, morta, olho };
    // o buffer da imagem
    this.cv = document.createElement('canvas'); this.cv.width = VIEW_W; this.cv.height = VIEW_H;
    this.cg = this.cv.getContext('2d');
    this.img = this.cg.createImageData(VIEW_W, VIEW_H);
    this.u32 = new Uint32Array(this.img.data.buffer);
    this.zbuf = new Float32Array(VIEW_W);
  },

  // ---------- jogo ----------
  update(dt) {
    const G = Game, D = this.d, p = G.player;
    if (!D) return;
    G.time += dt; G.elapsed += dt; G.tod = (0.32 + G.elapsed / DAY_LENGTH) % 1;
    G.updateWeather(dt);
    D.t += dt; this.t += dt;
    if (p.inv > 0) p.inv -= dt;
    if (p.hurtT > 0) p.hurtT -= dt;
    if (D.shake > 0) D.shake -= dt;
    G.prompt = null; G.promptPos = null;
    if (p.dead) { p.deadT += dt; if (p.deadT > 1.6 && G.mode === 'play') G.openDeath(); return; }
    p.foodT += dt; if (p.foodT >= 7) { p.foodT = 0; p.food = Math.max(0, p.food - 1); }
    if (p.food <= 0) { p.starveT += dt; if (p.starveT > 20) { p.starveT = 0; this.hurt(1, 'fome'); } }
    const RR = raceRules(p);
    if (RR.shield && !p.shield && (p.shieldT += dt) >= RR.shield) { p.shield = true; p.shieldT = 0; tocarSom('escudo_pronto'); }
    this.updatePlayer(dt, D, p);
    this.updatePickups(D, p);
    if (!D.calm) this.updateMatriarca(dt, D, p);
    for (const f of D.flies) { f.ph += dt * f.sp; }
    this.updatePrompts(D, p);
    if (Input.wasPressed('map')) { Input.consume('map'); HUD.toast('Sem carta na mata', 'A bússola no alto aponta a saída'); }
  },
  updatePlayer(dt, D, p) {
    const P = D.p;
    if (P.dodgeCd > 0) P.dodgeCd -= dt;
    let turn = Input.move.x, fwd = -Input.move.y;
    if (Math.hypot(Input.aimStick.x, Input.aimStick.y) > 0.3) turn += Input.aimStick.x;
    // mouse: segurar o botão anda para onde o cursor aponta (o cursor de lado vira a cabeça)
    if (Input.lastDevice === 'kb' && Input.mouse.inside && Input.isDown('click')) {
      P.holdT += dt;
      if (P.holdT > 0.18) {
        const v = Renderer.clientToView(Input.mouse.x, Input.mouse.y);
        const off = clamp((v[0] - VIEW_W / 2) / (VIEW_W / 2), -1, 1);
        turn += Math.abs(off) > 0.12 ? off * 1.1 : 0;
        if (!fwd) fwd = 1;
      }
    } else P.holdT = 0;
    P.a += clamp(turn, -1.5, 1.5) * 2.5 * dt;
    let sp = 2.4 * raceSpeed(p);
    if (P.atkT >= 0) sp *= 0.4;
    let vx = Math.cos(P.a) * fwd * sp, vy = Math.sin(P.a) * fwd * sp;
    if (Input.wasPressed('dodge') && P.dodgeCd <= 0) { P.dodgeT = 0.3; P.dodgeCd = 0.6; P.dodgeDir = fwd > 0.2 ? 0 : Math.PI; tocarSom('esquiva'); }
    if (P.dodgeT > 0) { P.dodgeT -= dt; const s = 5.5 * (RR_dodge(p)); vx = Math.cos(P.a + P.dodgeDir) * s; vy = Math.sin(P.a + P.dodgeDir) * s; }
    const r = 0.3;
    const nx = P.x + vx * dt; if (!this.wall(nx + Math.sign(vx) * r, P.y) && !this.wall(nx + Math.sign(vx) * r, P.y + r * 0.7) && !this.wall(nx + Math.sign(vx) * r, P.y - r * 0.7)) P.x = nx;
    const ny = P.y + vy * dt; if (!this.wall(P.x, ny + Math.sign(vy) * r) && !this.wall(P.x + r * 0.7, ny + Math.sign(vy) * r) && !this.wall(P.x - r * 0.7, ny + Math.sign(vy) * r)) P.y = ny;
    const moving = Math.hypot(vx, vy) > 0.3;
    if (moving) { P.bob += dt * 9; P.stepT -= dt; if (P.stepT <= 0) { P.stepT = 0.42; tocarSom('passo'); } }
    // ataque: golpe de espada para a frente
    if (Input.wasPressed('attack') || Input.wasPressed('attackHere') || (Input.wasPressed('click') && Input.lastDevice === 'kb')) {
      if (P.atkT < 0 || P.atkT > 0.3) { P.atkT = 0; P.hitDone = false; tocarSom('espada'); }
    }
    if (P.atkT >= 0) {
      P.atkT += dt;
      if (!P.hitDone && P.atkT > 0.07) { P.hitDone = true; this.swingHit(D, P, p); }
      if (P.atkT > 0.38) P.atkT = -1;
    }
    // lanterna (a ferramenta na mão; as outras não servem aqui)
    if (Input.wasPressed('item')) {
      Input.consume('item');
      if (Inv.d.tool === 'lanterna') { p.lantern = !p.lantern; tocarSom(p.lantern ? 'lanterna_liga' : 'lanterna_desliga'); }
      else HUD.toast('Aqui só servem a espada e a lanterna', Input.label('switch') + ' troca de ferramenta');
    }
    if (Input.wasPressed('switch')) { Input.consume('switch'); Inv.cycleTool(); HUD.toast('Na mão: ' + TOOL_NAMES[Inv.d.tool], ''); }
  },
  swingHit(D, P, p) {
    const M = D.mat;
    if (!M || M.dead || !M.vis) return;
    const dx = M.x - P.x, dy = M.y - P.y, d = Math.hypot(dx, dy);
    const ang = Math.abs(angDiff(P.a, Math.atan2(dy, dx)));
    const reach = 1.55 * (raceRules(p).reachK || 1);
    if (d > reach || ang > 0.55) { if (d < 3 && ang < 0.8) this.pop('LONGE', '#cfc8b8'); return; }
    if (M.state === 'bote') {
      // na hora certa: golpe forte, ela fica tonta
      this.hitMat(D, M, 2 + Math.max(0, Inv.swordDmg() - 1), true);
      M.state = 'tonta'; M.t = 1.3; M.vx = M.vy = 0;
      this.pop('NA HORA CERTA', '#f0c46a');
    } else if (M.state === 'tonta') {
      this.hitMat(D, M, 1 + Math.max(0, Inv.swordDmg() - 1), false);
    } else if (M.state === 'olha' || M.state === 'prepara') {
      // de perto, parada: ela desvia e foge
      tocarSom('bloqueio'); this.pop('ELA DESVIOU', '#cfc8b8');
      M.state = 'some'; M.t = 0.35;
    }
  },
  hitMat(D, M, dmg, heavy) {
    M.hp -= dmg; M.flash = 0.2; D.shake = 0.25;
    tocarSom(heavy ? 'acerto_forte' : 'acerto'); Input.rumble(heavy ? 0.8 : 0.4, 150);
    if (M.hp <= 0) this.matDown(D, M);
  },
  matDown(D, M) {
    M.dead = true; M.state = 'morta'; M.vis = 1;
    tocarSom('chefe_vence'); Input.rumble(1, 600); D.shake = 0.8;
    Registro.bicho('matriarca', 2); Registro.unlock('matriarca');
    Registro.best('chefes', (Registro.d.best.chefes || 0) + 1);
    if (Inv.d.chefes.indexOf('matriarca') < 0) Inv.d.chefes.push('matriarca');
    Game.stats.kills++;
    D.decoys.length = 0;
    D.relic = { x: M.x, y: M.y, id: Inv.hasRelic('matriarca') ? null : 'matriarca', taken: false };
    HUD.toast('A MATRIARCA CAIU', D.relic.id ? 'Pegue o Olho da Matriarca' : 'Leve o tesouro dela');
  },
  hurt(n, cause) {
    const G = Game, p = G.player, D = this.d;
    if (p.dead || p.inv > 0 || D.p.dodgeT > 0.05) return false;
    if (p.shield && cause !== 'fome') { p.shield = false; p.shieldT = 0; p.inv = 0.6; tocarSom('escudo'); this.pop('ESCUDO', '#9cc8f0'); return false; }
    p.hp = Math.max(0, p.hp - n); p.inv = 1.0; p.hurtT = 0.35; G.hurtFlash = 1; D.shake = 0.35;
    Input.rumble(0.7, 200); tocarSom('dano');
    if (p.hp <= 0 && p.livesLeft > 0) { p.livesLeft--; p.hp = 2; p.inv = 1.6; tocarSom('sete_vidas'); this.pop('SETE VIDAS', '#f0c46a'); return true; }
    if (p.hp <= 0) {
      if (Net.role) { p.hp = 2; p.inv = 2; HUD.toast('Desmaiou na mata', 'Acordou na trilha'); this.exit(false); return true; }
      p.dead = true; p.deadT = 0; tocarSom('morte');
      G.deathReason = cause === 'fome' ? 'OS MANTIMENTOS ACABARAM' : cause === 'matriarca' ? 'A MATRIARCA VENCEU' : 'A MATA ENGOLIU';
      G.onDeath('selva');
    }
    return true;
  },
  pop(text, color) { HUD.popup(text, VIEW_W / 2, VIEW_H / 2 - 30, color); },
  toView(x, y) { return { x, y }; },

  // ---------- a Matriarca ----------
  updateMatriarca(dt, D, p) {
    const P = D.p;
    let M = D.mat;
    // acorda quando você chega na metade do caminho até o ninho (ou depois de 40 s lá dentro)
    if (!M) {
      const dn = Math.hypot(P.x - D.nest.x - 0.5, P.y - D.nest.y - 0.5);
      if (D.t < 40 && dn > 6.5) return;
      M = D.mat = { x: 0, y: 0, hp: 10, max: 10, state: 'escuro', t: 1.5, vis: 0, eyes: 0, flash: 0, dead: false, phase: 1, reps: 0, vx: 0, vy: 0 };
      tocarSom('rugido'); D.shake = 0.6;
      HUD.toast('A MATRIARCA', BESTIARIO.matriarca[1]);
      Registro.bicho('matriarca', 1);
      Game.showHint('matriarca');
    }
    if (M.flash > 0) M.flash -= dt;
    if (M.dead) return;
    if (M.hp <= M.max / 2 && M.phase === 1) { M.phase = 2; tocarSom('rugido'); this.pop('ELA FICOU FURIOSA', '#e08060'); }
    const ph2 = M.phase === 2;
    M.t -= dt;
    const fade = (to, sp) => { M.vis += clamp(to - M.vis, -sp * dt, sp * dt); };
    if (M.state === 'escuro') {
      fade(0, 3);
      if (M.t <= 0 && this.placeMat(D, M, ph2, dt)) { M.state = 'surge'; M.t = 0.5; M.reps = (M.reps || 0) + 1; }
    } else if (M.state === 'surge') {
      fade(1, 2.2);
      if (M.t <= 0) { M.state = 'olha'; M.t = (ph2 ? 0.8 : 1.3) + Math.random() * (ph2 ? 0.8 : 1.2); if (ph2) this.makeDecoys(D, M); }
    } else if (M.state === 'olha') {
      fade(1, 3);
      // pisca de vez em quando
      M.blink = (M.t % 1.1) < 0.09;
      if (M.t <= 0) {
        if (M.reps < 2 && Math.random() < 0.45) { M.state = 'some'; M.t = 0.4; }
        else { M.state = 'prepara'; M.t = ph2 ? 0.55 : 0.75; tocarSom('rugido'); D.shake = 0.3; M.feint = ph2 && Math.random() < 0.35; }
      }
    } else if (M.state === 'some') {
      fade(0, 3);
      if (M.t <= 0) { M.state = 'escuro'; M.t = 0.6 + Math.random() * 1.2; }
    } else if (M.state === 'prepara') {
      fade(1, 4);
      if (!this.clearLine(M.x, M.y, P.x, P.y)) { M.state = 'some'; M.t = 0.3; }
      else if (M.t <= 0) {
        if (M.feint) { M.feint = false; M.state = 'some'; M.t = 0.35; this.pop('FINTA', '#cfc8b8'); }
        else {
          const dx = P.x - M.x, dy = P.y - M.y, l = Math.hypot(dx, dy) || 1, sp = ph2 ? 8.2 : 6.8;
          M.vx = dx / l * sp; M.vy = dy / l * sp; M.state = 'bote'; M.t = l / sp + 0.35; M.passed = false;
          tocarSom('inimigo_bote');
        }
      }
    } else if (M.state === 'bote') {
      M.x += M.vx * dt; M.y += M.vy * dt;
      const d = Math.hypot(P.x - M.x, P.y - M.y);
      if (!M.passed && d < 0.55) {
        M.passed = true;
        if (this.hurt(1, 'matriarca')) { const a = Math.atan2(M.vy, M.vx); P.x += Math.cos(a) * 0.15; P.y += Math.sin(a) * 0.15; }
        else if (D.p.dodgeT > 0) this.pop('DESVIOU', '#cfc8b8');
      }
      if (this.wall(M.x, M.y) || M.t <= 0 || M.passed && d > 1.2) { M.x -= M.vx * dt; M.y -= M.vy * dt; M.state = 'some'; M.t = 0.4; M.reps = 0; }
    } else if (M.state === 'tonta') {
      fade(1, 4);
      if (M.t <= 0) { M.state = 'some'; M.t = 0.5; M.reps = 0; }
    }
    // olhos falsos (fase 2): somem quando você chega perto ou quando ela some
    for (let i = D.decoys.length - 1; i >= 0; i--) {
      const q = D.decoys[i]; q.t += dt;
      const near = Math.hypot(q.x - P.x, q.y - P.y) < 2;
      q.vis = clamp(q.vis + (near || M.state !== 'olha' ? -3 : 2) * dt, 0, 1);
      if (q.vis <= 0 && q.t > 0.3) D.decoys.splice(i, 1);
    }
    HUD.bossBar('A MATRIARCA', M.hp / M.max, M.state === 'bote' || M.state === 'tonta' ? '#f0c46a' : '#b0402a');
  },
  // um lugar no escuro que você enxerga: no seu campo de visão quase sempre
  placeMat(D, M, ph2, dt) {
    const P = D.p;
    let best = null;
    const angs = [0, Math.PI / 2, Math.PI, -Math.PI / 2].map(a => a + (Math.random() - 0.5) * 0.08);
    for (let k = 0; k < 36; k++) angs.push(P.a + (Math.random() < (ph2 ? 0.7 : 0.88) ? (Math.random() - 0.5) * 1.1 : Math.PI + (Math.random() - 0.5) * 2.4));
    const late = (M.waitT = (M.waitT || 0) + (dt || 0.016)) > 4;
    for (const a of angs) {
      // começa do meio da célula (corredor de uma célula: o raio fica no meio dele)
      const ox = P.x, oy = P.y;
      let wd = 0; while (wd < 8 && !this.wall(ox + Math.cos(a) * wd, oy + Math.sin(a) * wd)) wd += 0.1;
      if (wd < (late ? 2.2 : 2.8)) continue;
      const lo = late ? 1.8 : 2.3, d = lo + Math.random() * Math.max(0, Math.min(6.2, wd - 0.45) - lo);
      const x = ox + Math.cos(a) * d, y = oy + Math.sin(a) * d;
      const front = Math.abs(angDiff(P.a, a)) < 0.6;
      const sc = (front ? 2 : 0) + d * 0.1 + Math.random() * 0.3;
      if (!best || sc > best.sc) best = { x, y, sc };
    }
    if (!best) return false;
    M.waitT = 0;
    M.x = best.x; M.y = best.y;
    return true;
  },
  makeDecoys(D, M) {
    const P = D.p;
    D.decoys.length = 0;
    for (let k = 0; k < 2; k++) {
      const a = P.a + (Math.random() - 0.5) * 1.3;
      let wd = 0; while (wd < 7 && !this.wall(P.x + Math.cos(a) * wd, P.y + Math.sin(a) * wd)) wd += 0.1;
      if (wd < 3) continue;
      const d = 2.5 + Math.random() * (wd - 2.9);
      D.decoys.push({ x: P.x + Math.cos(a) * d, y: P.y + Math.sin(a) * d, vis: 0, t: 0 });
    }
  },

  // ---------- frutas, baú, relíquia, saída ----------
  updatePickups(D, p) {
    const P = D.p;
    for (let i = D.sprites.length - 1; i >= 0; i--) {
      const s = D.sprites[i];
      if (s.kind !== 'fruta' || Math.hypot(s.x - P.x, s.y - P.y) > 0.45) continue;
      D.sprites.splice(i, 1);
      p.food = Math.min(100, p.food + 20); if (p.hp < p.maxHp) p.hp++;
      this.pop('+20', '#f0c46a'); tocarSom('fruta');
    }
  },
  updatePrompts(D, p) {
    const G = Game, P = D.p, E = () => { if (Input.wasPressed('interact')) { Input.consume('interact'); return true; } return false; };
    const near = (x, y, r) => Math.hypot(x - P.x, y - P.y) < r;
    for (const s of D.sprites) {
      if (s.kind === 'bau' && !s.open && near(s.x, s.y, 0.8)) {
        G.prompt = 'ABRIR O BAÚ';
        if (E()) {
          s.open = true; s.v = 1; tocarSom('bau');
          Inv.add('conchas', null, 40 + Math.floor(Math.random() * 50));
          const falta = Object.keys(PLANTA_NAMES).filter(k => Inv.d.plantas.indexOf(k) < 0);
          if (falta.length && Math.random() < 0.6) { const k = falta[Math.floor(Math.random() * falta.length)]; Inv.d.plantas.push(k); HUD.toast(PLANTA_NAMES[k], 'Planta para o estaleiro'); }
          else { Inv.add('tes', ['perola', 'moeda', 'idolo', 'coral'][Math.floor(Math.random() * 4)], 1); HUD.toast('Tesouro da mata', 'Vale bem no mercado'); }
        }
      }
      if (s.kind === 'poste' && near(s.x, s.y, 0.9)) { G.prompt = 'SAIR DA MATA'; if (E()) this.exit(!!(D.relic && D.relic.taken && D.relic.id)); }
    }
    const Q = D.relic;
    if (Q && !Q.taken && near(Q.x, Q.y, 0.9)) {
      G.prompt = Q.id ? 'PEGAR O OLHO DA MATRIARCA' : 'PEGAR O TESOURO';
      if (E()) {
        Q.taken = true; tocarSom('achado');
        if (Q.id) {
          Inv.d.reliquias.push(Q.id); HUD.toast(RELIQUIAS[Q.id][0], RELIQUIAS[Q.id][1]);
          if (typeof Olho !== 'undefined') Olho.check();
        } else Inv.add('conchas', null, 150);
        D.done = true;
      }
    }
    if (G.prompt) G.promptPos = { x: VIEW_W / 2, y: VIEW_H / 2 + 46 };
  },

  // ---------- desenho: raycaster ----------
  light(D, p) {
    const G = Game;
    const day = clamp(Math.sin((G.tod - 0.25) * Math.PI * 2) * 1.6 + 0.4, 0, 1);
    const amb = 0.06 + 0.16 * day + (Inv.hasRelic('matriarca') ? 0.06 : 0);
    const RR = raceRules(p);
    const LR = p.lantern ? 4.4 * (Inv.hasRelic('matriarca') ? 1.25 : 1) : RR.glow ? 2.4 : 1.5;
    const LI = p.lantern ? 1.15 : RR.glow ? 0.55 : 0.3;
    return { amb, LR, LI, day };
  },
  draw(g, K) {
    const D = this.d;
    if (!D) { g.fillStyle = '#000'; g.fillRect(0, 0, VIEW_W * K, VIEW_H * K); return; }
    const W = VIEW_W, H = VIEW_H, P = D.p, p = Game.player, T = this.tex, u32 = this.u32, zb = this.zbuf;
    const Lg = this.light(D, p), amb = Lg.amb, LR = Lg.LR, LI = Lg.LI;
    const S = W / (2 * SV_PLANE);
    const bobY = Math.sin(P.bob) * 2.2 * (1 - Math.max(0, P.atkT) * 2);
    const shY = D.shake > 0 ? (Math.random() - 0.5) * 6 * D.shake / 0.35 : 0;
    const hor = Math.round(H / 2 + bobY + shY);
    const dirX = Math.cos(P.a), dirY = Math.sin(P.a), plX = -dirY * SV_PLANE, plY = dirX * SV_PLANE;
    // luz por distância (mesma fórmula para parede, chão e bichos)
    const shade = (d) => { const l = d < LR ? Math.pow(1 - d / LR, 1.4) * LI : 0; const f = Math.exp(-d * 0.16); return Math.min(1.25, (amb + l) * f); };
    const fogR = 4, fogG = 9, fogB = 6;
    // chão e copa: cada linha da tela é uma distância
    const skyC = Lg.day > 0.3 ? [0.45 + 0.3 * Lg.day, 0.6 + 0.25 * Lg.day, 0.55 + 0.2 * Lg.day] : [0.1, 0.13, 0.2];
    const lx0 = dirX - plX, ly0 = dirY - plY, lx1 = dirX + plX, ly1 = dirY + plY;
    for (let y = 0; y < H; y++) {
      const floorRow = y > hor;
      const dy = floorRow ? y - hor : hor - y;
      if (dy < 1) { for (let x = 0; x < W; x++) u32[y * W + x] = 0xff000000 | (fogB << 16) | (fogG << 8) | fogR; continue; }
      const rowD = floorRow ? S * SV_EYE / dy : S * (SV_WALL_H - SV_EYE) / dy;
      const stX = rowD * (lx1 - lx0) / W, stY = rowD * (ly1 - ly0) / W;
      let fx = P.x + rowD * lx0, fy = P.y + rowD * ly0;
      const sh = shade(rowD), fogK = Math.min(1, rowD / 9);
      const tex = floorRow ? T.floor : T.canopy;
      for (let x = 0; x < W; x++) {
        const tx = (fx * SV_TS) & 63, ty = (fy * SV_TS) & 63, ti = (ty * 64 + tx), i3 = ti * 3;
        let r, gg, b;
        if (!floorRow && T.sky[ti]) { r = skyC[0] * 160 * (1 - fogK * 0.6); gg = skyC[1] * 160 * (1 - fogK * 0.6); b = skyC[2] * 160 * (1 - fogK * 0.6); }
        else { r = tex[i3] * sh; gg = tex[i3 + 1] * sh; b = tex[i3 + 2] * sh; r += (fogR - r) * fogK * 0.5; gg += (fogG - gg) * fogK * 0.5; b += (fogB - b) * fogK * 0.5; }
        u32[y * W + x] = 0xff000000 | (Math.min(255, b) << 16) | (Math.min(255, gg) << 8) | Math.min(255, r);
        fx += stX; fy += stY;
      }
    }
    // paredes: um raio por coluna
    for (let x = 0; x < W; x++) {
      const cam = 2 * x / W - 1, rx = dirX + plX * cam, ry = dirY + plY * cam;
      let mx = Math.floor(P.x), my = Math.floor(P.y);
      const ddx = Math.abs(1 / rx), ddy = Math.abs(1 / ry);
      let stepX, stepY, sdx, sdy;
      if (rx < 0) { stepX = -1; sdx = (P.x - mx) * ddx; } else { stepX = 1; sdx = (mx + 1 - P.x) * ddx; }
      if (ry < 0) { stepY = -1; sdy = (P.y - my) * ddy; } else { stepY = 1; sdy = (my + 1 - P.y) * ddy; }
      let side = 0, w = 0, guard = 0;
      while (guard++ < 64) {
        if (sdx < sdy) { sdx += ddx; mx += stepX; side = 0; } else { sdy += ddy; my += stepY; side = 1; }
        w = (mx < 0 || my < 0 || mx >= D.N || my >= D.N) ? 2 : D.m[my * D.N + mx];
        if (w) break;
      }
      const pd = Math.max(0.05, side === 0 ? sdx - ddx : sdy - ddy);
      zb[x] = pd;
      let wx = side === 0 ? P.y + pd * ry : P.x + pd * rx; wx -= Math.floor(wx);
      let tx = Math.floor(wx * SV_TS); if ((side === 0 && rx > 0) || (side === 1 && ry < 0)) tx = SV_TS - 1 - tx;
      const top = hor - S * (SV_WALL_H - SV_EYE) / pd, bot = hor + S * SV_EYE / pd;
      const y0 = Math.max(0, Math.floor(top)), y1 = Math.min(H - 1, Math.ceil(bot));
      const tex = T.walls[w] || T.walls[2];
      const sh = shade(pd) * (side ? 0.78 : 1), fogK = Math.min(1, pd / 9) * 0.5;
      const span = bot - top;
      for (let y = y0; y <= y1; y++) {
        const z = (bot - y) / span * SV_WALL_H;     // altura no tronco (0 no chão)
        const ty = Math.floor((SV_WALL_H - z) * SV_TS) & 63, i3 = (ty * 64 + tx) * 3;
        // pé da árvore mais escuro (sombra de contato)
        const foot = z < 0.12 ? 0.6 + z * 3.3 : 1;
        let r = tex[i3] * sh * foot, gg = tex[i3 + 1] * sh * foot, b = tex[i3 + 2] * sh * foot;
        r += (fogR - r) * fogK; gg += (fogG - gg) * fogK; b += (fogB - b) * fogK;
        u32[y * W + x] = 0xff000000 | (Math.min(255, b) << 16) | (Math.min(255, gg) << 8) | Math.min(255, r);
      }
    }
    // bichos e coisas no chão (de trás para a frente)
    const invDet = 1 / (plX * dirY - dirX * plY);
    const list = [];
    for (const s of D.sprites) list.push(s);
    const M = D.mat;
    if (M && (M.vis > 0.02 || M.dead)) list.push({ kind: 'mat', x: M.x, y: M.y, M });
    for (const q of D.decoys) if (q.vis > 0.02) list.push({ kind: 'falso', x: q.x, y: q.y, q });
    if (D.relic && !D.relic.taken) list.push({ kind: 'reliquia', x: D.relic.x, y: D.relic.y });
    for (const f of D.flies) list.push({ kind: 'vaga', x: f.x + Math.sin(f.ph) * 0.3, y: f.y + Math.cos(f.ph * 0.7) * 0.3, z: f.z + Math.sin(f.ph * 1.3) * 0.1, f });
    for (const s of list) { const dx = s.x - P.x, dy = s.y - P.y; s._tx = invDet * (dirY * dx - dirX * dy); s._ty = invDet * (-plY * dx + plX * dy); }
    list.sort((a, b) => b._ty - a._ty);
    for (const s of list) {
      const ty = s._ty;
      if (ty < 0.15) continue;
      const sx = W / 2 + s._tx / ty * S;
      if (s.kind === 'vaga') {
        // vagalume: ponto que brilha (não usa a luz)
        const y = hor + S * (SV_EYE - s.z) / ty, xi = Math.round(sx), yi = Math.round(y);
        if (xi < 1 || xi >= W - 1 || yi < 1 || yi >= H - 1 || zb[xi] < ty) continue;
        const on = 0.5 + 0.5 * Math.sin(s.f.ph * 3);
        if (on < 0.35) continue;
        const c = Math.round(200 * on);
        u32[yi * W + xi] = 0xff000000 | (Math.round(c * 0.4) << 16) | (c << 8) | Math.round(c * 0.8);
        if (ty < 3) { u32[yi * W + xi + 1] = 0xff000000 | (Math.round(c * 0.2) << 16) | (Math.round(c * 0.5) << 8) | Math.round(c * 0.4); }
        continue;
      }
      if (s.kind === 'falso') { this.drawEyes(u32, zb, sx, hor + S * (SV_EYE - 0.62) / ty, ty, s.q.vis * 0.8, false); continue; }
      let img, hs, emissive = 0;
      if (s.kind === 'mat') { img = s.M.dead ? this.spr.morta : this.spr.mat; hs = s.M.dead ? 0.42 : 0.95; }
      else if (s.kind === 'reliquia') { img = this.spr.olho; hs = 0.3; emissive = 1; }
      else { img = this.spr[s.kind][s.v || 0]; hs = s.s; if (s.kind === 'cogu') emissive = 0.6; if (s.kind === 'poste') emissive = 0.15; }
      const hpx = hs * S / ty, wpx = hpx * img.w / img.h;
      const yb = hor + S * SV_EYE / ty - (s.kind === 'reliquia' ? S * 0.25 / ty : 0), yt = yb - hpx;
      const x0 = Math.round(sx - wpx / 2), x1 = Math.round(sx + wpx / 2);
      let sh = shade(ty);
      if (s.kind === 'mat') {
        // o corpo só aparece com luz: sem lanterna, quase nada além dos olhos
        const lit = ty < LR ? Math.pow(1 - ty / LR, 1.2) * LI : 0;
        sh = Math.min(1.2, (amb * 0.6 + lit) * Math.exp(-ty * 0.16)) * (s.M.dead ? 1 : s.M.vis);
        if (s.M.flash > 0) sh = 1.6;
      }
      if (emissive) sh = Math.max(sh, emissive);
      if (sh > 0.02) for (let x = Math.max(0, x0); x < Math.min(W, x1); x++) {
        if (zb[x] < ty) continue;
        const u = Math.floor((x - x0) / (x1 - x0) * img.w);
        const y0 = Math.max(0, Math.floor(yt)), y1 = Math.min(H - 1, Math.floor(yb));
        for (let y = y0; y <= y1; y++) {
          const v = Math.floor((y - yt) / hpx * img.h); if (v < 0 || v >= img.h) continue;
          const i4 = (v * img.w + u) * 4;
          const a = img.px[i4 + 3]; if (a < 128) continue;
          const r = Math.min(255, img.px[i4] * sh), gg = Math.min(255, img.px[i4 + 1] * sh), b = Math.min(255, img.px[i4 + 2] * sh);
          u32[y * W + x] = 0xff000000 | (b << 16) | (gg << 8) | r;
        }
      }
      if (s.kind === 'mat' && !s.M.dead) {
        const M2 = s.M, glow = (M2.state === 'prepara' || M2.state === 'bote' ? 1.4 : 1) * M2.vis * (M2.blink ? 0 : 1);
        if (glow > 0.03 && zb[Math.max(0, Math.min(W - 1, Math.round(sx)))] >= ty) this.drawEyes(u32, zb, sx, yt + hpx * 0.38, ty, glow, M2.state === 'prepara' || M2.state === 'bote', wpx);
      }
    }
    this.cg.putImageData(this.img, 0, 0);
    g.imageSmoothingEnabled = false;
    g.drawImage(this.cv, 0, 0, W * K, H * K);
    this.drawHands(g, K, D, P, p);
  },
  // olhos que brilham no escuro: dois pontos e um halo pequeno
  drawEyes(u32, zb, cx, cy, ty, k, angry, wpx) {
    const W = VIEW_W, H = VIEW_H, sep = (wpx ? wpx * 0.08 : 18 / ty), rad = Math.max(1, Math.round(2.4 / ty * 2));
    const col = angry ? [255, 120, 60] : [255, 214, 120];
    for (const sgn of [-1, 1]) {
      const ex = Math.round(cx + sgn * sep), ey = Math.round(cy);
      for (let y = -rad - 1; y <= rad + 1; y++) for (let x = -rad - 1; x <= rad + 1; x++) {
        const px = ex + x, py = ey + y;
        if (px < 0 || py < 0 || px >= W || py >= H || zb[px] < ty) continue;
        const d = Math.hypot(x, y * 1.4) / (rad + 1);
        if (d > 1) continue;
        const a = (d < 0.55 ? 1 : (1 - d) * 1.6) * k, i = py * W + px, o = u32[i];
        const r = Math.min(255, (o & 255) + col[0] * a), g2 = Math.min(255, ((o >> 8) & 255) + col[1] * a), b = Math.min(255, ((o >> 16) & 255) + col[2] * a);
        u32[i] = 0xff000000 | (b << 16) | (g2 << 8) | r;
      }
    }
  },
  // mãos: espada à direita (golpe varre para a esquerda), lanterna à esquerda quando acesa
  drawHands(g, K, D, P, p) {
    const W = VIEW_W, H = VIEW_H, bob = Math.sin(P.bob) * 3, bob2 = Math.abs(Math.cos(P.bob)) * 2;
    if (p.lantern) {
      const lx = 70, ly = H - 34 + bob2;
      const gr = g.createRadialGradient(lx * K, ly * K, 2 * K, lx * K, ly * K, 30 * K);
      gr.addColorStop(0, 'rgba(255,210,130,0.35)'); gr.addColorStop(1, 'rgba(255,210,130,0)');
      g.fillStyle = gr; g.fillRect((lx - 30) * K, (ly - 30) * K, 60 * K, 60 * K);
      g.fillStyle = '#2a2622'; g.fillRect((lx - 6) * K, (ly - 8) * K, 12 * K, 16 * K);
      g.fillStyle = '#ffd890'; g.fillRect((lx - 4) * K, (ly - 6) * K, 8 * K, 11 * K);
      g.fillStyle = '#3a3430'; g.fillRect((lx - 7) * K, (ly - 10) * K, 14 * K, 3 * K); g.fillRect((lx - 2) * K, (ly + 8) * K, 4 * K, 14 * K);
      g.fillStyle = '#8a6448'; g.fillRect((lx - 5) * K, (ly + 18) * K, 10 * K, 12 * K);
    }
    // espada
    const t = P.atkT >= 0 ? Math.min(1, P.atkT / 0.25) : -1;
    let ang, hx, hy;
    if (t < 0) { ang = -0.5; hx = W - 96 + bob; hy = H - 10 + bob2; }
    else { const e = t * t * (3 - 2 * t); ang = -0.5 - e * 1.9; hx = W - 96 - e * 150; hy = H - 10 - Math.sin(e * Math.PI) * 30; }
    g.save();
    g.translate(hx * K, hy * K); g.rotate(ang);
    g.fillStyle = '#8a6448'; g.fillRect(-6 * K, -2 * K, 16 * K, 30 * K);                 // braço
    g.fillStyle = '#4a3420'; g.fillRect(-3 * K, -14 * K, 6 * K, 14 * K);                 // cabo
    g.fillStyle = '#8a7a50'; g.fillRect(-10 * K, -18 * K, 20 * K, 4 * K);                // guarda
    g.fillStyle = '#c8ccd0'; g.fillRect(-3 * K, -86 * K, 6 * K, 68 * K);                 // lâmina
    g.fillStyle = '#e8ecf0'; g.fillRect(-1 * K, -84 * K, 2 * K, 64 * K);
    g.fillStyle = '#c8ccd0'; g.beginPath(); g.moveTo(-3 * K, -86 * K); g.lineTo(0, -94 * K); g.lineTo(3 * K, -86 * K); g.fill();
    g.restore();
    if (t >= 0 && t < 1) { g.strokeStyle = `rgba(230,236,240,${0.5 * (1 - t)})`; g.lineWidth = 3 * K; g.beginPath(); g.arc(W / 2 * K, (H + 30) * K, 150 * K, Math.PI * 1.15, Math.PI * (1.15 + 0.7 * t)); g.stroke(); }
    // bote vindo de trás: aviso vermelho no canto da tela de onde ela vem
    const M = D.mat;
    if (M && !M.dead && (M.state === 'prepara' || M.state === 'bote')) {
      const rel = angDiff(P.a, Math.atan2(M.y - P.y, M.x - P.x));
      if (Math.abs(rel) > 0.6) {
        const left = rel < 0, a = 0.35 + 0.25 * Math.sin(this.t * 20);
        const gr = g.createLinearGradient(left ? 0 : W * K, 0, left ? 60 * K : (W - 60) * K, 0);
        gr.addColorStop(0, `rgba(200,40,20,${a})`); gr.addColorStop(1, 'rgba(200,40,20,0)');
        g.fillStyle = gr; g.fillRect(left ? 0 : (W - 60) * K, 0, 60 * K, H * K);
      }
    }
  },
  drawHud(hud, g, W, H, ty) {
    const G = Game;
    if (G.scene !== 'selva' || !this.d) return ty;
    const D = this.d, P = D.p;
    // bússola no alto: N L S O e a saída (triângulo claro)
    const cw = 150, cx = Math.round(W / 2), cy = HUD.boss ? 32 : 9;
    g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(cx - cw / 2, cy - 6, cw, 12);
    const mark = (a, txt, col) => { const rel = angDiff(P.a, a); if (Math.abs(rel) > 1.2) return; const x = cx + rel / 1.2 * (cw / 2 - 6); hud.stext(txt, Math.round(x), cy - 4, col, 1, 'center'); };
    mark(-Math.PI / 2, 'N', '#ece6d8'); mark(0, 'L', '#a8a294'); mark(Math.PI / 2, 'S', '#a8a294'); mark(Math.PI, 'O', '#a8a294');
    const ex = D.sprites.find(s => s.kind === 'poste');
    if (ex) {
      const a = Math.atan2(ex.y - P.y, ex.x - P.x), rel = angDiff(P.a, a), x = cx + clamp(rel / 1.2, -1, 1) * (cw / 2 - 6);
      g.fillStyle = '#f0c46a'; g.beginPath(); g.moveTo(x, cy + 7); g.lineTo(x - 3, cy + 12); g.lineTo(x + 3, cy + 12); g.fill();
    }
    hud.stext('MATA FECHADA', W - 8, ty + 2, '#8fc08a', 1, 'right'); ty += 10;
    hud.stext(Game.player.lantern ? 'LANTERNA ACESA' : 'LANTERNA APAGADA (' + Input.label('item') + ')', W - 8, ty + 2, Game.player.lantern ? '#f0d090' : '#9a948a', 1, 'right'); ty += 12;
    return ty;
  },
  saveSpot(G) {
    if (G.scene !== 'selva' || !this.d) return null;
    return { x: this.d.trail.x, y: this.d.trail.y + 24, aboard: false };
  },
};
function RR_dodge(p) { return raceRules(p).dodgeSpeed || 1; }
Cena.register('selva', Selva);
Mundo2.add('selva', { drawHud: (h, g, W, H, ty) => Selva.drawHud(h, g, W, H, ty), saveSpot: G => Selva.saveSpot(G), reset() { Selva.d = null; } });
