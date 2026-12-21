// ============================================================
// ETAPA 3: PORTO (isométrico), ESTALEIRO, MERCADO, TAVERNA,
// CASA DO MERGULHO, CONTRATOS E COMÉRCIO COM MERCANTES
// O porto é seguro (sem combate). Entrar salva a expedição.
// A cena isométrica é desenhada pixel a pixel uma vez por porto
// (chão, prédios com telhado, píer, farol) e os personagens andam
// por cima, na ordem certa de profundidade.
// ============================================================
const PT_W = 18, PT_H = 18, TW = 32, TH = 16;   // grade e tamanho do ladrilho (unidades da tela 480x270)
// tipos de chão: 0 mar, 1 areia, 2 pedra (rua), 3 grama, 4 píer, 5 prédio, 6 mar fundo
const PORT_BUILDINGS = [
  { id: 'estaleiro', n: 'ESTALEIRO', i0: 11, i1: 14, j0: 9, j1: 11, h: 34, roof: [0.42, 0.3, 0.22], wall: 'tabua', door: [10, 10], sign: 'ancora' },
  { id: 'mercado', n: 'MERCADO', i0: 9, i1: 11, j0: 3, j1: 5, h: 26, roof: [0.72, 0.28, 0.2], wall: 'tabua', door: [9, 6], sign: 'peixe' },
  { id: 'taverna', n: 'TAVERNA', i0: 3, i1: 5, j0: 3, j1: 6, h: 32, roof: [0.55, 0.22, 0.16], wall: 'pedra', door: [6, 5], sign: 'caneca' },
  { id: 'mergulho', n: 'CASA DO MERGULHO', i0: 13, i1: 15, j0: 3, j1: 5, h: 28, roof: [0.24, 0.36, 0.46], wall: 'pedra', door: [13, 6], sign: 'capacete' },
  { id: 'pensao', n: 'PENSÃO', i0: 1, i1: 2, j0: 8, j1: 9, h: 30, roof: [0.38, 0.32, 0.26], wall: 'tabua', door: [3, 9], sign: 'cama' },
  { id: 'casa1', n: '', i0: 6, i1: 7, j0: 0, j1: 1, h: 24, roof: [0.6, 0.3, 0.2], wall: 'pedra' },
  { id: 'casa2', n: '', i0: 16, i1: 17, j0: 7, j1: 8, h: 22, roof: [0.3, 0.3, 0.32], wall: 'tabua' },
];
const PORT_NPC_LINES = [
  'Recife escondido na neblina já afundou mais barco que tempestade.',
  'A vela latina navega quase contra o vento. Plantas dela aparecem em naufrágios.',
  'Dizem que o Kraken sobe quando o mar fica fundo e escuro. Leve arpão.',
  'Peixe raro vale ouro no mercado. Pesque de noite, perto das boias.',
  'Garrafas boiando contam a história do Albatroz. Junte todas.',
  'Na Ilha Vermelha tem uma estufa velha. Conserte e nunca mais passa fome.',
  'Água no barco? Balde nela: segure B. Madeira conserta o casco: segure R.',
  'A corrente leva quem não presta atenção. Olhe a carta: Tab.',
  'Mergulhe com C quando estiver nadando. Mais fundo, mais escuro.',
  'Oito relíquias, oito chefes. Quem juntar todas acha o Olho do Mar.',
];

const Porto = {
  isl: null, st: null, map: null, img: null, objs: [], npcs: [], p: null, t: 0, cache: new Map(), offers: null, offersDay: -1, menuOpen: false,
  reset() { this.offers = null; this.offersDay = -1; this.cache.clear(); },
  snapshot() { return { offers: this.offers, day: this.offersDay }; },
  restore(o) { if (o) { this.offers = o.offers || null; this.offersDay = o.day == null ? -1 : o.day; } },
  // ---------- atracar ----------
  pierNear(b) {
    for (const st of Game.nearIslands) {
      if (!st.isl.port || !st.pier) continue;
      if (Math.hypot(st.pier.end.x - b.x, st.pier.end.y - b.y) < 46) return st;
    }
    return null;
  },
  enter(st) {
    const G = Game;
    Cena.go(() => {
      this.isl = st.isl; this.st = st;
      this.build(st.isl);
      G.scene = 'porto';
      const b = G.boat;
      b.v = 0; b.vl = 0; b.sail = 0; b.course = null; b.turn = 0;
      // o barco fica amarrado na ponta do píer
      b.x = st.pier.end.x; b.y = st.pier.end.y; b.ang = st.pier.ang + Math.PI / 2;
      this.p = { i: 6.5, j: 12.6, dir: 0, anim: 0, moving: false };
      this.t = 0;
      Fire_out(b);
      tocarSom('embarcar');
      HUD.toast('PORTO', 'Lugar seguro. A expedição foi salva.');
      if (Net.role !== 'guest') Save.write(G, 'porto');
      this.contractArrive(st.isl);
      if (!G.hintsShown.porto) G.showHint('porto');
    });
  },
  leave() {
    const G = Game;
    Cena.go(() => {
      G.scene = 'mar';
      const p = G.player, b = G.boat;
      p.aboard = true; G.seatPlayer();
      // sai de ré para longe do píer
      b.x += Math.cos(this.st.pier.ang) * 58; b.y += Math.sin(this.st.pier.ang) * 58;
      b.ang = this.st.pier.ang; b.v = 10;
      G.cam.x = b.x; G.cam.y = b.y;
      HUD.clearMenus();
      tocarSom('desembarcar');
    });
  },
  // ---------- mapa do porto ----------
  tile(i, j) { if (i < 0 || j < 0 || i >= PT_W || j >= PT_H) return 6; return this.map[j * PT_W + i]; },
  build(isl) {
    const key = isl.id + ':' + WORLD_SEED + ':' + PX;
    const rng = makeRng(Math.floor(hash3(isl.ci, isl.cj, (WORLD_SEED | 0) + 700) * 4294967295));
    const m = this.map = new Uint8Array(PT_W * PT_H);
    for (let j = 0; j < PT_H; j++) for (let i = 0; i < PT_W; i++) {
      let t = 3;
      if (j >= 12) t = j >= 14 ? 6 : 0;
      else if (j >= 10) t = 1;
      if (i >= 16 && j >= 10) t = j >= 12 ? 6 : 1;
      m[j * PT_W + i] = t;
    }
    // ruas de pedra
    for (let i = 1; i < 17; i++) m[7 * PT_W + i] = 2;
    for (let j = 1; j < 10; j++) { m[j * PT_W + 8] = 2; m[j * PT_W + 12] = 2; }
    for (let j = 7; j < 11; j++) m[j * PT_W + 6] = 2;
    // píer: sai da areia e entra no mar
    for (let j = 10; j < 17; j++) { m[j * PT_W + 6] = 4; m[j * PT_W + 7] = j < 16 ? 4 : m[j * PT_W + 7]; }
    for (const B of PORT_BUILDINGS) for (let j = B.j0; j <= B.j1; j++) for (let i = B.i0; i <= B.i1; i++) m[j * PT_W + i] = 5;
    for (const B of PORT_BUILDINGS) if (B.door) m[B.door[1] * PT_W + B.door[0]] = 2;
    // enfeites que bloqueiam: barris, caixas, palmeiras, postes
    this.decor = [];
    const put = (kind, i, j) => { if (m[j * PT_W + i] === 3 || m[j * PT_W + i] === 1) { this.decor.push({ kind, i: i + 0.5, j: j + 0.5 }); m[j * PT_W + i] = 7; } };
    put('barril', 8, 11); put('caixa', 9, 11); put('barril', 5, 10); put('caixa', 4, 11);
    put('poste', 7, 8); put('poste', 11, 6); put('poste', 5, 7);
    for (let k = 0; k < 9; k++) put(rng() < 0.6 ? 'palmeira' : 'arbusto', Math.floor(rng() * PT_W), Math.floor(rng() * 10));
    // npcs andando
    this.npcs = [];
    for (let k = 0; k < 4; k++) this.npcs.push({ i: 8.5, j: 7.5 + (k % 2), ti: 8.5, tj: 7.5, t: rng() * 3, dir: 0, anim: 0, line: Math.floor(rng() * PORT_NPC_LINES.length), col: [rng(), rng(), rng()] });
    let c = this.cache.get(key);
    if (!c) { c = this.render(rng); this.cache.set(key, c); if (this.cache.size > 4) this.cache.delete(this.cache.keys().next().value); }
    this.img = c;
  },
  // grade -> tela (unidades 480x270, origem do mapa)
  iso(i, j, z) { return { x: (i - j) * TW / 2, y: (i + j) * TH / 2 - (z || 0) }; },
  // ---------- desenho do mapa, pixel a pixel ----------
  render(rng) {
    const K = PX, ox = PT_H * TW / 2 + 8, oy = 70;   // margem em cima para prédios altos
    const Wd = (PT_W + PT_H) * TW / 2 + 16, Hd = (PT_W + PT_H) * TH / 2 + oy + 20;
    const ground = document.createElement('canvas'); ground.width = Wd * K; ground.height = Hd * K;
    const g = ground.getContext('2d'), id = g.createImageData(ground.width, ground.height), d = id.data;
    const sand = [0.86, 0.76, 0.56], grass = [0.34, 0.5, 0.22], cob = [0.52, 0.5, 0.46], wood = [0.55, 0.38, 0.22], sea = [0.12, 0.42, 0.5], deep = [0.06, 0.24, 0.36];
    for (let py = 0; py < ground.height; py++) for (let px = 0; px < ground.width; px++) {
      const sx = px / K - ox, sy = py / K - oy;
      const fi = (sx / (TW / 2) + sy / (TH / 2)) / 2, fj = (sy / (TH / 2) - sx / (TW / 2)) / 2;
      const i = Math.floor(fi), j = Math.floor(fj);
      if (i < -2 || j < -2 || i >= PT_W + 2 || j >= PT_H + 2) continue;
      let t = this.tile(i, j);
      if (t === 5 || t === 7) t = (j >= 10 ? 1 : 3);
      const u = fi - i, v = fj - j, n1 = vnoise(fi * 3, fj * 3, 701), n2 = hash3(px >> 1, py >> 1, 702);
      let c;
      if (t === 1) c = mulc(sand, 0.9 + 0.12 * n1 + 0.06 * n2);
      else if (t === 3) { c = mulc(grass, 0.82 + 0.25 * n1); if (n2 > 0.86) c = mulc(c, 1.25); if (hash3(px, py, 703) > 0.97) c = [0.85, 0.75, 0.3]; }
      else if (t === 2) {
        // paralelepípedos: células com junta escura
        const cx = fi * 4, cy = fj * 4, ix = Math.floor(cx + (Math.floor(cy) % 2) * 0.5), iy = Math.floor(cy);
        const fx = cx + (Math.floor(cy) % 2) * 0.5 - ix, fy = cy - iy;
        c = mulc(cob, 0.82 + 0.3 * hash3(ix, iy, 704));
        if (fx < 0.12 || fy < 0.14) c = mulc(c, 0.55);
        else if (fx > 0.8 || fy > 0.8) c = mulc(c, 1.12);
      }
      else if (t === 4) { const pl = Math.floor(fj * 5); c = mulc(wood, 0.82 + 0.22 * hash3(pl, i, 705)); if ((fj * 5) % 1 < 0.14) c = mulc(c, 0.5); if (u < 0.06 || u > 0.94) c = mulc(c, 0.7); }
      else { const dd = t === 6 ? deep : sea; c = mulc(dd, 0.85 + 0.2 * n1); }
      // borda da praia molhada e espuma
      if (t === 1 && this.tile(i, j + 1) === 0 && v > 0.75) c = mixc(c, [0.62, 0.55, 0.42], (v - 0.75) * 4);
      if ((t === 0 || t === 6) && (this.tile(i, j - 1) === 1 || this.tile(i, j - 1) === 3) && v < 0.18) c = mixc(c, [0.9, 0.95, 0.95], (0.18 - v) * 4);
      const k = (py * ground.width + px) * 4;
      d[k] = clamp(c[0] * 255, 0, 255); d[k + 1] = clamp(c[1] * 255, 0, 255); d[k + 2] = clamp(c[2] * 255, 0, 255); d[k + 3] = 255;
    }
    g.putImageData(id, 0, 0);
    // objetos altos: cada um vira uma imagem com fundo transparente (ordem de desenho por profundidade)
    const objs = [];
    for (const B of PORT_BUILDINGS) objs.push(this.renderBox(B, ox, oy, K));
    for (const q of this.decor) objs.push(this.renderDecor(q, ox, oy, K));
    objs.push(this.renderLighthouse(ox, oy, K));
    return { ground, objs, ox, oy, Wd, Hd };
  },
  // prédio: raio de cima para baixo em cada pixel (parede da frente, parede do lado e telhado de duas águas)
  renderBox(B, ox, oy, K) {
    const w = B.i1 - B.i0 + 1, dd = B.j1 - B.j0 + 1, H = B.h, rh = 16;
    const corners = [[B.i0, B.j0], [B.i1 + 1, B.j0], [B.i0, B.j1 + 1], [B.i1 + 1, B.j1 + 1]].map(([i, j]) => this.iso(i, j, 0));
    const minX = Math.min(...corners.map(c => c.x)) - 2, maxX = Math.max(...corners.map(c => c.x)) + 2;
    const minY = Math.min(...corners.map(c => c.y)) - H - rh - 4, maxY = Math.max(...corners.map(c => c.y)) + 2;
    const cw = Math.ceil((maxX - minX) * K), chh = Math.ceil((maxY - minY) * K);
    const c = document.createElement('canvas'); c.width = cw; c.height = chh;
    const g = c.getContext('2d'), img = g.createImageData(cw, chh), d = img.data;
    const roofH = (i, j) => H + rh * (1 - Math.abs(((j - B.j0) / dd) * 2 - 1));    // cumeeira ao longo de i
    const windows = [];
    for (let py = 0; py < chh; py++) for (let px = 0; px < cw; px++) {
      const sx = minX + (px + 0.5) / K, sy = minY + (py + 0.5) / K;
      let hit = null;
      for (let z = H + rh; z >= 0; z -= 0.5) {
        const s = (sy + z) / (TH / 2), q = sx / (TW / 2);
        const fi = (s + q) / 2, fj = (s - q) / 2;
        if (fi < B.i0 || fi > B.i1 + 1 || fj < B.j0 || fj > B.j1 + 1) continue;
        const top = roofH(fi, fj);
        if (z <= top) { hit = { fi, fj, z, top }; break; }
      }
      if (!hit) continue;
      const { fi, fj, z, top } = hit;
      let col, face;
      const eps = 0.06;
      if (z >= H - 0.01 && Math.abs(z - top) < 0.9) {
        // telhado: telhas em fileiras; o lado virado para a luz é mais claro
        face = 'roof';
        const side = (fj - B.j0) / dd < 0.5 ? 1.12 : 0.78;
        const row = Math.floor((z - H) / 3), tile = Math.floor(fi * 3 + (row % 2) * 0.5);
        col = mulc(B.roof, side * (0.85 + 0.2 * hash3(tile, row, 710)));
        if (((z - H) / 3) % 1 < 0.22) col = mulc(col, 0.72);
      } else if (fi > B.i1 + 1 - eps) {
        face = 'right';
        col = this.wallCol(B, fj - B.j0, z, 0.8);
        // janelas e porta
        const wu = fj - B.j0, door = B.door && B.door[0] === B.i1 + 1 && Math.abs(fj - (B.door[1] + 0.5)) < 0.35 && z < 18;
        if (door) col = z > 16 ? [0.25, 0.17, 0.1] : [0.2, 0.13, 0.08];
        else if ((wu % 1.0) > 0.3 && (wu % 1.0) < 0.7 && z > H * 0.45 && z < H * 0.45 + 8) { col = [0.95, 0.78, 0.4]; windows.push([px, py]); }
      } else if (fj > B.j1 + 1 - eps) {
        face = 'left';
        col = this.wallCol(B, fi - B.i0, z, 1.0);
        const wu = fi - B.i0, door = B.door && B.door[1] === B.j1 + 1 && Math.abs(fi - (B.door[0] + 0.5)) < 0.35 && z < 18;
        if (door) col = z > 16 ? [0.28, 0.19, 0.11] : [0.22, 0.14, 0.09];
        else if ((wu % 1.0) > 0.3 && (wu % 1.0) < 0.7 && z > H * 0.45 && z < H * 0.45 + 8) { col = [0.95, 0.78, 0.4]; windows.push([px, py]); }
      } else { face = 'gable'; col = this.wallCol(B, fj - B.j0, z, 0.66); }
      const k = (py * cw + px) * 4;
      d[k] = clamp(col[0] * 255, 0, 255); d[k + 1] = clamp(col[1] * 255, 0, 255); d[k + 2] = clamp(col[2] * 255, 0, 255); d[k + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    // placa com o desenho do prédio, ao lado da porta
    if (B.sign && B.door) {
      const dp = this.iso(B.door[0] + (B.door[0] > B.i1 ? 0 : 0.5), B.door[1] + (B.door[1] > B.j1 ? 0 : 0.5), 24);
      const x = (dp.x - minX) * K, y = (dp.y - minY) * K;
      g.fillStyle = '#5a3a22'; g.fillRect(x - 7 * K, y - 5 * K, 14 * K, 10 * K);
      g.fillStyle = '#e8dcc0'; g.fillRect(x - 6 * K, y - 4 * K, 12 * K, 8 * K);
      g.fillStyle = '#2a2420';
      const P = (a, b2, w2, h2) => g.fillRect(x + a * K, y + b2 * K, w2 * K, h2 * K);
      if (B.sign === 'ancora') { P(-0.5, -3, 1, 6); P(-3, 2, 6, 1); P(-2, -2, 4, 1); }
      if (B.sign === 'peixe') { P(-4, -1, 6, 3); P(2, -2, 2, 5); }
      if (B.sign === 'caneca') { P(-3, -3, 4, 6); P(1, -2, 2, 1); P(2, -1, 1, 2); P(1, 1, 2, 1); }
      if (B.sign === 'capacete') { P(-3, -3, 6, 6); g.fillStyle = '#8ab4c8'; P(-2, -2, 4, 3); }
      if (B.sign === 'cama') { P(-4, 0, 8, 2); P(-4, -2, 2, 2); }
    }
    const front = this.iso(B.i1 + 1, B.j1 + 1, 0);
    return { kind: 'box', B, img: c, x: minX, y: minY, depth: B.i1 + B.j1 + 2, windows, i1: B.i1 + 1, j1: B.j1 + 1, i0: B.i0, j0: B.j0, front };
  },
  wallCol(B, u, z, shade) {
    let c;
    if (B.wall === 'tabua') {
      const pl = Math.floor(z / 3.2);
      c = mulc([0.62, 0.45, 0.28], 0.8 + 0.25 * hash3(pl, Math.floor(u * 2), 711));
      if ((z / 3.2) % 1 < 0.15) c = mulc(c, 0.6);
    } else {
      const row = Math.floor(z / 4), bx = Math.floor(u * 4 + (row % 2) * 0.5);
      c = mulc([0.78, 0.74, 0.66], 0.8 + 0.2 * hash3(bx, row, 712));
      if ((z / 4) % 1 < 0.18 || ((u * 4 + (row % 2) * 0.5) % 1) < 0.1) c = mulc(c, 0.62);
    }
    if (z < 2) c = mulc(c, 0.7);
    return mulc(c, shade);
  },
  renderDecor(q, ox, oy, K) {
    const kind = q.kind, base = this.iso(q.i, q.j, 0);
    const size = kind === 'palmeira' ? [26, 40] : kind === 'poste' ? [8, 30] : kind === 'arbusto' ? [16, 14] : [14, 16];
    const w = size[0], h = size[1];
    const c = Pix.make(w * K, h * K, (x, y) => {
      const ux = x / K - w / 2, uy = y / K;
      if (kind === 'barril') {
        if (Math.abs(ux) > 5 || uy < 3 || uy > h - 1) return null;
        const band = (Math.abs(uy - 6) < 0.8 || Math.abs(uy - 12) < 0.8);
        return mulc(band ? [0.3, 0.28, 0.26] : [0.58, 0.38, 0.2], 0.7 + 0.4 * (1 - Math.abs(ux) / 5) * (ux < 0 ? 1 : 0.8));
      }
      if (kind === 'caixa') {
        if (Math.abs(ux) > 6 || uy < 3 || uy > h - 1) return null;
        const top = uy < 7, edge = Math.abs(ux) > 5 || (uy > 6.5 && uy < 7.5);
        return mulc([0.66, 0.48, 0.28], (top ? 1.1 : ux < 0 ? 0.9 : 0.7) * (edge ? 0.7 : 1));
      }
      if (kind === 'poste') {
        if (uy < 6) { if (Math.abs(ux) < 2.5 && uy > 1) return [1, 0.86, 0.5]; return null; }
        if (Math.abs(ux) < 0.8 && uy < h - 1) return [0.2, 0.18, 0.17];
        return null;
      }
      if (kind === 'arbusto') {
        const r = Math.hypot(ux, (uy - 8) * 1.3); if (r > 7) return null;
        return mulc([0.28, 0.48, 0.2], 0.7 + 0.5 * vnoise(x / 2, y / 2, 720) - ux * 0.02);
      }
      // palmeira: tronco curvo e folhas em leque
      const trunkX = Math.sin(uy / h * 1.6) * 3;
      if (uy > 12 && Math.abs(ux - trunkX) < 1.4) return mulc([0.5, 0.36, 0.22], (Math.floor(uy) % 3 === 0 ? 0.7 : 1) * (ux < trunkX ? 1.1 : 0.85));
      const dx = ux - Math.sin(0.4) * 3, dy = uy - 9, a = Math.atan2(dy, dx), r = Math.hypot(dx, dy);
      const frond = Math.abs(Math.sin(a * 3.5)) > 0.55 && r < 12 && dy < 4 + r * 0.25;
      if (frond) return mulc([0.24, 0.52, 0.22], 0.7 + 0.4 * (1 - r / 12) + (dy < 0 ? 0.1 : -0.1));
      return null;
    });
    return { kind: 'decor', img: c, x: base.x - w / 2, y: base.y - h + 2, depth: q.i + q.j, i1: q.i + 0.5, j1: q.j + 0.5, light: kind === 'poste' ? { x: base.x, y: base.y - h + 4 } : null };
  },
  renderLighthouse(ox, oy, K) {
    const i = 16.5, j = 13.5, base = this.iso(i, j, 0), w = 22, h = 70;
    const c = Pix.make(w * K, h * K, (x, y) => {
      const ux = x / K - w / 2, uy = y / K;
      if (uy > h - 8) { const r = Math.hypot(ux, (uy - (h - 4)) * 2); return r < 10 ? mulc([0.42, 0.4, 0.38], 0.7 + 0.3 * vnoise(x / 2, y / 2, 730)) : null; }
      const rad = 4 + (uy / h) * 3.5;
      if (uy > 14 && Math.abs(ux) < rad) { const band = Math.floor((uy - 14) / 9) % 2; return mulc(band ? [0.72, 0.18, 0.15] : [0.92, 0.9, 0.84], 0.65 + 0.45 * (1 - (ux + rad) / (2 * rad))); }
      if (uy > 6 && uy <= 14 && Math.abs(ux) < 4) return uy < 8 ? [0.2, 0.2, 0.2] : [1, 0.92, 0.62];
      if (uy <= 6 && Math.abs(ux) < 3 - uy * 0.3 + 2) return [0.22, 0.2, 0.2];
      return null;
    });
    return { kind: 'farol', img: c, x: base.x - w / 2, y: base.y - h + 4, depth: i + j, i1: i + 0.5, j1: j + 0.5, light: { x: base.x, y: base.y - h + 14 } };
  },
  // ---------- andar ----------
  walkable(fi, fj) {
    const t = this.tile(Math.floor(fi), Math.floor(fj));
    return t === 1 || t === 2 || t === 3 || t === 4;
  },
  update(dt) {
    const G = Game;
    G.time += dt; G.elapsed += dt; G.tod = (0.32 + G.elapsed / DAY_LENGTH) % 1;
    G.updateWeather(dt);
    this.t += dt;
    const p = this.p;
    if (HUD.menu) return;
    if (Input.wasPressed('pause')) { Input.consume('back'); G.openPause(); return; }
    if (Input.wasPressed('map')) { Carta.open(); return; }
    // WASD na tela vira direção na grade isométrica
    let mx = Input.move.x, my = Input.move.y;
    if (Input.isDown('click') && Input.mouse.inside) {
      const v = Renderer.clientToView(Input.mouse.x, Input.mouse.y), s = this.toScreen(p.i, p.j);
      const dx = v[0] - s.x, dy = v[1] - (s.y - 10), l = Math.hypot(dx, dy);
      if (l > 6) { mx = dx / l; my = dy / l; }
    }
    p.moving = Math.hypot(mx, my) > 0.2;
    if (p.moving) {
      const sp = 3.2 * dt;
      const di = (mx / (TW / 2) + my / (TH / 2)) * 8, dj = (my / (TH / 2) - mx / (TW / 2)) * 8;
      const l = Math.hypot(di, dj) || 1;
      const ni = p.i + di / l * sp, nj = p.j + dj / l * sp;
      if (this.walkable(ni, p.j)) p.i = ni;
      if (this.walkable(p.i, nj)) p.j = nj;
      p.anim += dt * 9;
      p.dir = Math.atan2(my, mx);
      this.stepT = (this.stepT || 0) - dt;
      if (this.stepT <= 0) { this.stepT = 0.32; tocarSom('passo'); }
    }
    // npcs andam entre pontos da rua
    for (const n of this.npcs) {
      n.t -= dt;
      if (n.t <= 0) {
        n.t = 2 + Math.random() * 4;
        for (let k = 0; k < 10; k++) { const ti = 1 + Math.random() * 16, tj = 1 + Math.random() * 10; if (this.walkable(ti, tj)) { n.ti = ti; n.tj = tj; break; } }
      }
      const di = n.ti - n.i, dj = n.tj - n.j, l = Math.hypot(di, dj);
      n.moving = l > 0.2;
      if (n.moving) {
        const ni = n.i + di / l * 1.4 * dt, nj = n.j + dj / l * 1.4 * dt;
        if (this.walkable(ni, nj)) { n.i = ni; n.j = nj; } else n.t = 0;
        n.anim += dt * 7; n.dir = Math.atan2((di + dj) * TH / 2, (di - dj) * TW / 2);
      }
    }
    // o que tem perto: porta, píer, morador
    G.prompt = null; this.near = null;
    for (const B of PORT_BUILDINGS) if (B.door && Math.hypot(p.i - (B.door[0] + 0.5), p.j - (B.door[1] + 0.5)) < 0.9) { this.near = { kind: 'b', B }; G.prompt = 'ENTRAR: ' + B.n; }
    if (!this.near && p.j > 15.2 && Math.abs(p.i - 6.5) < 1.2) { this.near = { kind: 'zarpar' }; G.prompt = 'ZARPAR'; }
    if (!this.near) for (const n of this.npcs) if (Math.hypot(p.i - n.i, p.j - n.j) < 0.9) { this.near = { kind: 'npc', n }; G.prompt = 'CONVERSAR'; break; }
    if (this.near && Input.wasPressed('interact')) {
      Input.consume('interact');
      const N = this.near;
      if (N.kind === 'zarpar') this.leave();
      else if (N.kind === 'npc') HUD.showPage('MORADOR', PORT_NPC_LINES[N.n.line], '');
      else this.openBuilding(N.B);
    }
  },
  toScreen(i, j) {
    // câmera: segue o náufrago dentro do mapa
    const c = this.img, s = this.iso(i, j, 0);
    const camx = clamp(s.x + c.ox, VIEW_W / 2, c.Wd - VIEW_W / 2), camy = clamp(s.y + c.oy, VIEW_H / 2, c.Hd - VIEW_H / 2);
    this.cam = { x: camx - VIEW_W / 2, y: camy - VIEW_H / 2 };
    return { x: s.x + c.ox - this.cam.x, y: s.y + c.oy - this.cam.y };
  },
  // ---------- desenho ----------
  draw(g, K) {
    const c = this.img, p = this.p;
    if (!c) return;
    const ps = this.toScreen(p.i, p.j);
    const cx = Math.round(this.cam.x * K), cy = Math.round(this.cam.y * K);
    g.fillStyle = '#0b2a3a'; g.fillRect(0, 0, VIEW_W * K, VIEW_H * K);
    g.drawImage(c.ground, -cx, -cy);
    // ondinhas animadas no mar
    g.fillStyle = 'rgba(230,245,250,0.35)';
    for (let k = 0; k < 40; k++) {
      const i = (k * 7.3) % PT_W, j = 12 + ((k * 3.7) % 6);
      const s = this.iso(i + Math.sin(this.t * 0.5 + k) * 0.3, j, 0);
      const x = (s.x + c.ox) * K - cx, y = (s.y + c.oy) * K - cy;
      const w = (3 + Math.sin(this.t * 2 + k) * 2) * K;
      if (w > K) g.fillRect(Math.round(x), Math.round(y), Math.round(w), K);
    }
    // barco amarrado na ponta do píer
    this.drawBoat(g, K, c, cx, cy);
    // objetos e gente em ordem de profundidade
    const list = c.objs.map(o => ({ o, key: o.depth - 0.3 }));
    const chars = [{ ch: p, me: true, key: p.i + p.j }];
    for (const n of this.npcs) chars.push({ ch: n, key: n.i + n.j });
    const boxes = list.filter(L => L.o.kind === 'box');
    for (const ch of chars) {
      // atrás de um prédio quando está dentro da faixa dele e mais para trás
      for (const L of boxes) { const o = L.o; if (ch.ch.i < o.i1 && ch.ch.j < o.j1 && ch.key < L.key + 0.3) ch.key = Math.min(ch.key, L.key - 0.01); }
      list.push(ch);
    }
    list.sort((a, b) => a.key - b.key);
    for (const L of list) {
      if (L.o) g.drawImage(L.o.img, Math.round((L.o.x + c.ox) * K - cx), Math.round((L.o.y + c.oy) * K - cy));
      else this.drawChar(g, K, c, cx, cy, L.ch, L.me);
    }
    // noite: escurece e acende janelas, postes e farol
    const night = Game.env ? Game.env.night : this.nightOf();
    if (night > 0.05) {
      g.globalCompositeOperation = 'multiply';
      g.fillStyle = `rgba(${Math.round(255 - 170 * night)},${Math.round(255 - 150 * night)},${Math.round(255 - 90 * night)},1)`;
      g.fillRect(0, 0, VIEW_W * K, VIEW_H * K);
      g.globalCompositeOperation = 'lighter';
      for (const o of c.objs) {
        if (o.light) this.glow(g, (o.light.x + c.ox) * K - cx, (o.light.y + c.oy) * K - cy, (o.kind === 'farol' ? 60 : 34) * K, night * 0.55);
        if (o.windows && o.windows.length) for (let k = 0; k < o.windows.length; k += 40) { const w = o.windows[k]; this.glow(g, Math.round((o.x + c.ox) * K - cx + w[0]), Math.round((o.y + c.oy) * K - cy + w[1]), 14 * K, night * 0.25); }
      }
      g.globalCompositeOperation = 'source-over';
    }
  },
  nightOf() { const tod = Game.tod; return tod < 0.22 || tod > 0.8 ? 1 : tod < 0.3 ? (0.3 - tod) / 0.08 : tod > 0.72 ? (tod - 0.72) / 0.08 : 0; },
  glow(g, x, y, r, a) {
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `rgba(255,200,120,${a})`); gr.addColorStop(1, 'rgba(255,200,120,0)');
    g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  },
  drawBoat(g, K, c, cx, cy) {
    const s = this.iso(6.5, 16.8, 0), x = (s.x + c.ox) * K - cx, y = (s.y + c.oy) * K - cy;
    const bob = Math.sin(this.t * 1.5) * K;
    g.save(); g.translate(Math.round(x), Math.round(y + bob));
    g.fillStyle = '#3e2a1a'; g.beginPath(); g.ellipse(0, 0, 22 * K, 9 * K, -0.46, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#9a6a3e'; g.beginPath(); g.ellipse(0, -2 * K, 19 * K, 7 * K, -0.46, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#5a3a20'; g.fillRect(-1 * K, -34 * K, 2 * K, 32 * K);
    const vc = VELA_CORES[Inv.d.vela || 0][1];
    g.fillStyle = `rgb(${vc.map(v => Math.round(v * 255)).join(',')})`;
    g.beginPath(); g.moveTo(1 * K, -32 * K); g.lineTo(14 * K, -10 * K); g.lineTo(1 * K, -8 * K); g.fill();
    g.restore();
  },
  // náufrago (o desenho de verdade do atlas) e moradores (silhueta colorida)
  drawChar(g, K, c, cx, cy, ch, me) {
    const s = this.iso(ch.i, ch.j, 0), x = Math.round((s.x + c.ox) * K - cx), y = Math.round((s.y + c.oy) * K - cy);
    g.fillStyle = 'rgba(0,0,0,0.3)'; g.beginPath(); g.ellipse(x, y, 5 * K, 2 * K, 0, 0, Math.PI * 2); g.fill();
    if (me) {
      const oct = ((Math.round(ch.dir / (Math.PI / 4)) % 8) + 8) % 8, o = OCTANTS[oct];
      const def = Sprites.get('pc_' + (ch.moving ? 'walk' : 'idle') + '_' + o[0], ch.moving ? Math.floor(ch.anim) % 8 : Math.floor(this.t * 2.2) % 4);
      const im = AtlasImg.get(def);
      const sc = K / Sprites.K;
      g.save(); g.translate(x, y);
      if (o[1]) g.scale(-1, 1);
      g.drawImage(im, Math.round(-def.px * def.w * sc), Math.round(-def.py * def.h * sc), Math.round(def.w * sc), Math.round(def.h * sc));
      g.restore();
      return;
    }
    const bob = ch.moving ? Math.abs(Math.sin(ch.anim)) * K : 0;
    const col = `rgb(${Math.round(80 + ch.col[0] * 120)},${Math.round(60 + ch.col[1] * 90)},${Math.round(50 + ch.col[2] * 80)})`;
    g.fillStyle = '#2a2420'; g.fillRect(x - 3 * K, y - 6 * K - bob, 2 * K, 6 * K); g.fillRect(x + 1 * K, y - 6 * K - bob, 2 * K, 6 * K);
    g.fillStyle = col; g.fillRect(x - 4 * K, y - 15 * K - bob, 8 * K, 9 * K);
    g.fillStyle = '#d8a880'; g.fillRect(x - 3 * K, y - 21 * K - bob, 6 * K, 6 * K);
    g.fillStyle = '#4a3020'; g.fillRect(x - 3 * K, y - 22 * K - bob, 6 * K, 2 * K);
  },

  // ---------- prédios e menus ----------
  openBuilding(B) {
    tocarSom('menu_ok');
    if (B.id === 'estaleiro') HUD.openMenu(this.shipyardMenu());
    else if (B.id === 'mercado') HUD.openMenu(this.marketMenu());
    else if (B.id === 'taverna') HUD.openMenu(this.tavernMenu());
    else if (B.id === 'mergulho') HUD.openMenu(this.upgradeMenu('CASA DO MERGULHO', MERGULHO, 'merg'));
    else if (B.id === 'pensao') HUD.openMenu(this.innMenu());
  },
  box() { return { titleAt: [28, 16], box: [16, 10, 300, 252, 0.86], top: 40, lh: 12, width: 288, cx: 166, dim: 0.35, descAt: [28, 226, 280] }; },
  money() { return 'CONCHAS ' + Inv.d.conchas + '   PORÃO ' + Inv.used() + '/' + Inv.cap(); },
  shipyardMenu() {
    const b = Game.boat, hm = Inv.hullMax();
    const repairCost = () => Math.ceil((hm - b.hull) / 4);
    const items = [
      { label: 'Consertar o casco', value: () => Math.round(b.hull) + '/' + hm + (b.hull < hm ? ' · ' + repairCost() + ' conchas' : ''), action: () => {
        if (b.hull >= hm) { tocarSom('nada'); return; }
        const c = repairCost();
        if (Inv.d.conchas < c) { HUD.toast('Faltam conchas', c + ' conchas para consertar tudo'); tocarSom('nada'); return; }
        Inv.d.conchas -= c; b.hull = hm; b.water = 0; tocarSom('construir'); HUD.toast('Casco consertado', '');
      }, desc: 'Deixa o casco novo e tira a água do porão.' },
    ];
    for (const u of UPGRADES) items.push(this.upgradeItem(u, 'up'));
    if (Inv.lv('visual') > 0) {
      items.push({ label: 'Cor da vela', value: () => VELA_CORES[Inv.d.vela][0], change: d => { Inv.d.vela = (Inv.d.vela + d + VELA_CORES.length) % VELA_CORES.length; }, desc: 'Só aparência.' });
      items.push({ label: 'Bandeira', value: () => BANDEIRAS[Inv.d.bandeira], change: d => { Inv.d.bandeira = (Inv.d.bandeira + d + BANDEIRAS.length) % BANDEIRAS.length; }, desc: 'Só aparência.' });
      items.push({ label: 'Figura de proa', value: () => FIGURAS[Inv.d.figura], change: d => { Inv.d.figura = (Inv.d.figura + d + FIGURAS.length) % FIGURAS.length; }, desc: 'Só aparência.' });
    }
    items.push({ label: 'Sair', action: () => HUD.closeMenu() });
    return Object.assign(this.box(), { title: 'ESTALEIRO', sub: () => this.money(), items, back: () => HUD.closeMenu() });
  },
  upgradeItem(u, kind) {
    const lv = () => kind === 'up' ? Inv.lv(u.id) : Inv.mlv(u.id);
    return {
      label: u.n,
      value: () => lv() >= u.lv.length ? 'Completo' : 'Nível ' + lv() + '/' + u.lv.length,
      desc: () => {
        const L = lv();
        if (L >= u.lv.length) return u.lv[u.lv.length - 1].d;
        const nx = u.lv[L], miss = Inv.missing(nx.c);
        return nx.d + ' Custa: ' + Inv.costText(nx.c) + (nx.c.planta ? ' (' + PLANTA_NAMES[nx.c.planta] + ')' : '') + '.' + (miss.length ? ' Falta: ' + miss.join(', ') + '.' : ' Enter constrói.');
      },
      action: () => {
        const L = lv();
        if (L >= u.lv.length) { tocarSom('nada'); return; }
        const nx = u.lv[L];
        if (!Inv.pay(nx.c)) { tocarSom('nada'); HUD.toast('Ainda não dá', Inv.missing(nx.c).join(', ')); return; }
        if (kind === 'up') Inv.d.up[u.id] = L + 1; else Inv.d.merg[u.id] = L + 1;
        tocarSom('construir');
        HUD.toast(u.n + ' nível ' + (L + 1), nx.d);
        if (u.id === 'casco' || u.id === 'novos') { const b = Game.boat; b.hullMax = Inv.hullMax(); b.hull = b.hullMax; }
        if (u.id === 'novos') HULL_PTS = HULL_TIERS[Inv.lv('novos')];
        if (Net.role === 'host') Net.sendInv && Net.sendInv();
      },
    };
  },
  upgradeMenu(title, list, kind) {
    const items = list.map(u => this.upgradeItem(u, kind));
    items.push({ label: 'Sair', action: () => HUD.closeMenu() });
    return Object.assign(this.box(), { title, sub: () => this.money(), items, back: () => HUD.closeMenu() });
  },
  prices: { madeira: 6, metal: 14, lona: 9, corda: 7, obsidiana: 30, sal: 18 },
  marketMenu() {
    const items = [
      { label: 'Vender tudo que é peixe e tesouro', value: () => this.sellValue() + ' conchas', action: () => this.sellAll(), desc: 'Peixes e tesouros viram conchas. Materiais ficam.' },
      { label: 'Vender materiais', action: () => HUD.openMenu(this.sellMatMenu()), desc: 'Materiais valem metade do preço de compra.' },
    ];
    const buy = (label, cost, can, fn, desc) => items.push({ label, value: () => cost + ' conchas', action: () => { if (can && !can()) { tocarSom('nada'); return; } if (Inv.d.conchas < cost) { tocarSom('nada'); HUD.toast('Faltam conchas', ''); return; } Inv.d.conchas -= cost; fn(); tocarSom('compra'); }, desc });
    for (const k of ['madeira', 'metal', 'lona', 'corda']) buy('Comprar ' + MAT_NAMES[k].toLowerCase(), this.prices[k], () => Inv.room(1) || (HUD.toast('Porão cheio', ''), false), () => { Inv.d.mat[k]++; }, 'Uma unidade.');
    buy('Comer no mercado', 6, null, () => { const p = Game.player; p.food = 100; p.hp = p.maxHp; HUD.toast('Barriga cheia', 'Mantimentos e vida no máximo'); }, 'Mantimentos e corações cheios.');
    buy('Pá', 60, () => !Inv.has('pa') || (HUD.toast('Você já tem uma pá', ''), false), () => { Inv.addTool('pa'); HUD.toast('Pá', 'Cava o X dos mapas do tesouro. Q troca de ferramenta.'); }, 'Ferramenta: cava tesouros marcados na carta.');
    buy('Mapa do tesouro', 80, null, () => { this.giveMap(); }, 'Um X numa ilha da carta. Leve a pá.');
    buy('5 bombas', 40, () => Inv.has('bombas') || (HUD.toast('Precisa das bombas', 'Ache a sacola de bombas numa masmorra'), false), () => { Inv.d.bombas += 5; }, 'Racham paredes e machucam muito.');
    buy('10 flechas', 25, () => Inv.has('arco') || (HUD.toast('Precisa do arco', 'Ache o arco numa masmorra'), false), () => { Inv.d.flechas += 10; }, 'Para o arco.');
    buy('6 balas de canhão', 36, () => Inv.lv('canhoes') > 0 || (HUD.toast('Precisa dos canhões', 'Construa no estaleiro'), false), () => { Inv.d.balas += 6; }, 'Para os canhões laterais.');
    items.push({ label: 'Sair', action: () => HUD.closeMenu() });
    return Object.assign(this.box(), { title: 'MERCADO', sub: () => this.money(), items, back: () => HUD.closeMenu() });
  },
  sellValue() { let v = 0; for (const k in Inv.d.peixes) v += Inv.d.peixes[k] * PEIXE[k].v; for (const k in Inv.d.tes) v += Inv.d.tes[k] * TESOURO_DEF[k][1]; return v; },
  sellAll(rate) {
    const v = Math.floor(this.sellValue() * (rate || 1));
    if (v <= 0) { tocarSom('nada'); HUD.toast('Nada para vender', 'Pesque ou ache tesouros'); return; }
    // contratos de pesca guardam os peixes pedidos
    for (const c of Inv.d.contratos) if (c.kind === 'pesca' && !c.done) { const have = Inv.d.peixes[c.fish] || 0; if (have > 0) { /* fica para o contrato */ } }
    for (const k in Inv.d.peixes) Inv.d.peixes[k] = 0;
    for (const k in Inv.d.tes) Inv.d.tes[k] = 0;
    Inv.d.conchas += v; tocarSom('moeda'); HUD.toast('Vendido', '+' + v + ' conchas');
  },
  sellMatMenu() {
    const items = Object.keys(MAT_NAMES).map(k => ({ label: MAT_NAMES[k], value: () => (Inv.d.mat[k] || 0) + ' · ' + Math.ceil(this.prices[k] / 2) + ' cada', action: () => { if ((Inv.d.mat[k] || 0) <= 0) { tocarSom('nada'); return; } Inv.d.mat[k]--; Inv.d.conchas += Math.ceil(this.prices[k] / 2); tocarSom('moeda'); } }));
    items.push({ label: 'Voltar', action: () => HUD.closeMenu() });
    return Object.assign(this.box(), { title: 'VENDER MATERIAIS', sub: () => this.money(), items, back: () => HUD.closeMenu() });
  },
  innMenu() {
    return Object.assign(this.box(), { title: 'PENSÃO', sub: () => this.money(), items: [
      { label: 'Dormir até de manhã', value: () => '10 conchas', action: () => {
        if (Inv.d.conchas < 10) { tocarSom('nada'); return; }
        Inv.d.conchas -= 10;
        const G = Game, p = G.player;
        // pula para as 7h do próximo dia
        const target = Math.ceil((G.elapsed / DAY_LENGTH + 0.32) - 0.29) + 0.29 - 0.32;
        G.elapsed = Math.max(G.elapsed, target * DAY_LENGTH);
        p.hp = p.maxHp; p.food = Math.max(p.food, 70);
        HUD.clearMenus(); HUD.toast('Bom dia', 'Vida cheia. Dia ' + G.day());
        if (Net.role !== 'guest') Save.write(G, 'porto');
      }, desc: 'Vida cheia e a manhã chega. A expedição fica salva.' },
      { label: 'Sair', action: () => HUD.closeMenu() },
    ], back: () => HUD.closeMenu() });
  },
  // ---------- contratos (taverna) ----------
  makeOffers() {
    const G = Game, day = G.day();
    if (this.offers && this.offersDay === day) return this.offers;
    const rng = makeRng((WORLD_SEED * 13 + day * 7919 + (this.isl ? this.isl.ci * 31 + this.isl.cj : 0)) >>> 0);
    const here = this.isl, offers = [];
    const ports = [], isles = [];
    for (let j = -5; j <= 5; j++) for (let i = -5; i <= 5; i++) {
      const isl = islandAt(here.ci + i, here.cj + j);
      if (!isl || isl.id === here.id) continue;
      (isl.port ? ports : isles).push(isl);
    }
    const pick = (L) => L[Math.floor(rng() * L.length)];
    if (ports.length) {
      const to = pick(ports), d = Math.hypot(to.cx - here.cx, to.cy - here.cy);
      offers.push({ kind: 'entrega', to: to.id, tx: to.cx, ty: to.cy, reward: Math.round(40 + d / 25), n: 'Levar carga até outro porto', desc: 'A carga ocupa 4 lugares do porão. Entregue no porto marcado na carta.' });
    }
    if (isles.length) {
      const to = pick(isles), d = Math.hypot(to.cx - here.cx, to.cy - here.cy);
      offers.push({ kind: 'resgate', to: to.id, tx: to.cx, ty: to.cy, reward: Math.round(60 + d / 22), n: 'Resgatar um náufrago', desc: 'Alguém está preso numa ilha marcada na carta. Traga para qualquer porto.' });
    }
    const f = PEIXE_DEF[Math.floor(rng() * 6)];
    const nf = 2 + Math.floor(rng() * 3);
    offers.push({ kind: 'pesca', fish: f[0], need: nf, got: 0, reward: Math.round(f[2] * nf * 2.2), n: 'Pescar ' + nf + ' ' + f[1].toLowerCase(), desc: 'Pesque (G) e volte a um porto com os peixes.' });
    if (ports.length) {
      const to = pick(ports), d = Math.hypot(to.cx - here.cx, to.cy - here.cy);
      offers.push({ kind: 'escolta', to: to.id, tx: to.cx, ty: to.cy, reward: Math.round(80 + d / 18), n: 'Escoltar um mercante', desc: 'Fique perto do mercante (até 600 m) até ele chegar no porto marcado. Longe por muito tempo, o contrato se perde.' });
    }
    this.offers = offers; this.offersDay = day;
    return offers;
  },
  tavernMenu() {
    const offers = this.makeOffers();
    const items = [];
    for (const o of offers) items.push({
      label: o.n, value: () => o.taken ? 'Aceito' : o.reward + ' conchas', desc: o.desc,
      action: () => {
        if (o.taken) { tocarSom('nada'); return; }
        if (Inv.d.contratos.filter(c => !c.done).length >= 3) { HUD.toast('Contratos demais', 'No máximo 3 ao mesmo tempo'); tocarSom('nada'); return; }
        if (o.kind === 'entrega' && !Inv.room(4)) { HUD.toast('Porão cheio', 'A carga precisa de 4 lugares'); tocarSom('nada'); return; }
        o.taken = true;
        const c = Object.assign({ id: 'c' + Math.floor(Math.random() * 1e9), done: false, from: this.isl.id }, o);
        Inv.d.contratos.push(c);
        if (o.kind === 'entrega') Inv.d.mat.lona += 0, c.cargo = 4;
        if (o.kind === 'resgate') { Mar.markSeen(islandAt(...o.to.split(',').map(Number))); }
        if (o.kind === 'escolta') this.startEscort(c);
        if (o.tx != null) Mar.waypoint = { x: o.tx, y: o.ty, label: o.n };
        tocarSom('compra'); HUD.toast('Contrato aceito', o.n);
      },
    });
    const active = Inv.d.contratos.filter(c => !c.done);
    if (active.length) items.push({ label: 'Meus contratos', value: () => active.length + '', info: false, action: () => HUD.openMenu(this.contractsMenu()), desc: 'Ver o que falta.' });
    items.push({ label: 'Ouvir conversa de marinheiro', action: () => HUD.showPage('TAVERNA', PORT_NPC_LINES[Math.floor(Math.random() * PORT_NPC_LINES.length)], ''), desc: 'Dicas do mar.' });
    items.push({ label: 'Sair', action: () => HUD.closeMenu() });
    return Object.assign(this.box(), { title: 'TAVERNA: CONTRATOS', sub: () => this.money(), items, back: () => HUD.closeMenu() });
  },
  contractsMenu() {
    const items = Inv.d.contratos.filter(c => !c.done).map(c => ({ label: c.n, value: () => this.contractStatus(c), desc: c.desc, action: () => { if (c.tx != null) { Mar.waypoint = { x: c.tx, y: c.ty, label: c.n }; HUD.toast('Marcado na bússola', c.n); } } }));
    items.push({ label: 'Voltar', action: () => HUD.closeMenu() });
    return Object.assign(this.box(), { title: 'MEUS CONTRATOS', items, back: () => HUD.closeMenu() });
  },
  contractStatus(c) {
    if (c.kind === 'pesca') return Math.min(c.need, Inv.d.peixes[c.fish] || 0) + '/' + c.need;
    if (c.kind === 'resgate') return c.rescued ? 'Leve ao porto' : 'Na ilha';
    if (c.kind === 'escolta') return c.failed ? 'Falhou' : 'Em andamento';
    return 'Em andamento';
  },
  // chegou num porto: entrega o que dá
  contractArrive(isl) {
    for (const c of Inv.d.contratos) {
      if (c.done) continue;
      let ok = false;
      if (c.kind === 'entrega' && c.to === isl.id) ok = true;
      if (c.kind === 'resgate' && c.rescued) ok = true;
      if (c.kind === 'pesca' && (Inv.d.peixes[c.fish] || 0) >= c.need) { Inv.d.peixes[c.fish] -= c.need; ok = true; }
      if (c.kind === 'escolta' && c.arrived) ok = true;
      if (ok) { c.done = true; Inv.d.conchas += c.reward; tocarSom('achado'); HUD.toast('Contrato cumprido', '+' + c.reward + ' conchas: ' + c.n); if (Mar.waypoint && Mar.waypoint.label === c.n) Mar.waypoint = null; }
    }
    Inv.d.contratos = Inv.d.contratos.filter(c => !c.done || Date.now() - 0 < 0);
  },
  contractEvent(kind, arg) { /* pesca conta pelos peixes no porão; nada a fazer aqui */ },
  // escolta: um mercante sai junto e vai para o porto
  startEscort(c) {
    const b = Game.boat;
    const m = { id: 'esc' + c.id, x: b.x + 40, y: b.y + 40, ang: Math.atan2(c.ty - b.y, c.tx - b.x), v: 22, t: 0, turn: 0, tint: 2, escort: c.id, tx: c.tx, ty: c.ty, prog: 1e9, stuckT: 0 };
    Mar.traffic.push(m);
  },
  // náufrago para resgatar: aparece na praia da ilha do contrato
  rescueTarget(st) {
    for (const c of Inv.d.contratos) if (!c.done && c.kind === 'resgate' && !c.rescued && c.to === st.isl.id) {
      if (!st.castaway) {
        const isl = st.isl;
        for (let k = 0; k < 40; k++) {
          const a = k / 40 * Math.PI * 2;
          for (let d = isl.r * 0.4; d < isl.r * 1.4; d += 6) { const x = isl.cx + Math.cos(a) * d, y = isl.cy + Math.sin(a) * d, h = terrainAt(x, y).h; if (h > 0.6 && h < 2.2 && !World.blocked(x, y, 22)) { st.castaway = { x, y, c }; break; } }
          if (st.castaway) break;
        }
      }
      return st.castaway;
    }
    return null;
  },
  giveMap() {
    // escolhe uma ilha (não porto) perto, um lugar de terra nela
    const p = Game.player, ci = Math.floor((p.aboard ? Game.boat.x : p.x) / CELL), cj = Math.floor((p.aboard ? Game.boat.y : p.y) / CELL);
    for (let k = 0; k < 40; k++) {
      const isl = islandAt(ci + Math.floor(Math.random() * 7) - 3, cj + Math.floor(Math.random() * 7) - 3);
      if (!isl || isl.port) continue;
      for (let t = 0; t < 30; t++) {
        const a = Math.random() * Math.PI * 2, d = Math.random() * isl.r * 0.7, x = isl.cx + Math.cos(a) * d, y = isl.cy + Math.sin(a) * d;
        const tt = terrainAt(x, y);
        if (tt.island && tt.island.id === isl.id && tt.h > 2 && tt.lava < 0.01) {
          Inv.d.mapas.push({ x: Math.round(x), y: Math.round(y), isl: isl.id, dug: false });
          Mar.markSeen(isl);
          HUD.toast('Mapa do tesouro', 'Um X apareceu na carta (Tab). Cave com a pá.');
          return true;
        }
      }
    }
    return false;
  },
  // comércio com o mercante no mar: compra peixe e tesouro por 75%
  tradeMenu(m) {
    return Object.assign(this.box(), { title: 'MERCANTE', sub: () => this.money(), items: [
      { label: 'Vender peixe e tesouro', value: () => Math.floor(this.sellValue() * 0.75) + ' conchas', action: () => this.sellAll(0.75), desc: 'Ele paga 75% do preço do porto.' },
      { label: 'Comprar madeira', value: () => '9 conchas', action: () => { if (Inv.d.conchas < 9 || !Inv.room(1)) { tocarSom('nada'); return; } Inv.d.conchas -= 9; Inv.d.mat.madeira++; tocarSom('compra'); }, desc: 'Mais cara que no porto.' },
      { label: 'Comprar comida', value: () => '8 conchas', action: () => { if (Inv.d.conchas < 8) { tocarSom('nada'); return; } Inv.d.conchas -= 8; const p = Game.player; p.food = Math.min(100, p.food + 45); tocarSom('compra'); }, desc: '+45 de mantimentos.' },
      { label: 'Sair', action: () => { HUD.closeMenu(); Game.mode = 'play'; } },
    ], back: () => { HUD.closeMenu(); Game.mode = 'play'; } });
  },
};
function Fire_out(b) { b.fire = 0; }
Cena.register('porto', Porto);

// quadros do atlas como imagem 2D (náufrago no porto e na carta)
const AtlasImg = {
  cache: new Map(),
  get(def) {
    let c = this.cache.get(def);
    if (c) return c;
    c = document.createElement('canvas'); c.width = def.w; c.height = def.h;
    const g = c.getContext('2d'), id = g.createImageData(def.w, def.h), S = Sprites.size, A = Sprites.A;
    for (let y = 0; y < def.h; y++) for (let x = 0; x < def.w; x++) {
      const si = ((def.y + y) * S + def.x + x) * 4, di = (y * def.w + x) * 4;
      id.data[di] = A[si]; id.data[di + 1] = A[si + 1]; id.data[di + 2] = A[si + 2]; id.data[di + 3] = A[si + 3];
    }
    g.putImageData(id, 0, 0);
    if (this.cache.size > 300) this.cache.clear();
    this.cache.set(def, c);
    return c;
  },
  clear() { this.cache.clear(); },
};
