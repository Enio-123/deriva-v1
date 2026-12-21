// ============================================================
// ETAPA 4: NADAR E MERGULHAR
// Na água funda o náufrago nada (cansa); C mergulha. O fundo do mar
// é uma cena de lado, feita do terreno de verdade embaixo de onde você
// pulou (perto da ilha é raso e claro; no mar aberto, 300 m de escuro).
// Fôlego (garrafa de ar), pressão (roupa), escuro (máscara e lanterna),
// faca e arpão de mão, tubarões, polvos, enguias, águas-vivas,
// cachalotes, golfinhos e cardumes, naufrágios com baú, ostras com
// pérola, coral vermelho, curiosidades e a Lula gigante no abismo.
// 1 unidade do fundo = 0,5 m. x do fundo = 0,5 unidade do mundo.
// ============================================================
const FUNDO_W = 700;            // de -700 a +700 a partir de onde mergulhou
const FUNDO_M = 0.5;            // metros por unidade
const LULA_DEPTH = 400;         // 200 m: abismo onde a Lula gigante pode morar

// sprites 2D das criaturas (feitos uma vez, na densidade da tela)
const FundoArt = {
  cache: {},
  get(name) {
    if (this.cache[name]) return this.cache[name];
    const K = PX, c = this.make(name, K);
    this.cache[name] = c;
    return c;
  },
  // corpo fusiforme visto de lado (peixe, tubarão, golfinho, baleia): luz de cima
  fish(w, h, top, belly, opts, K) {
    opts = opts || {};
    const W = Math.round(w * K), H = Math.round(h * K);
    return Pix.make(W, H, (x, y) => {
      const u = (x + 0.5) / W, v = (y + 0.5) / H;
      // perfil: mais gordo na frente (u ~ 0.62), afina no rabo
      const prof = Math.pow(Math.sin(Math.PI * Math.pow(u, 0.85)), 0.8) * (opts.fat || 0.42);
      const cy = 0.5 + (opts.drop || 0) * (1 - u);
      let inside = Math.abs(v - cy) < prof;
      // barbatana do rabo
      if (u < 0.12 && Math.abs(v - 0.5) < (0.12 - u) * 3.4 + 0.04) inside = true;
      // barbatana de cima
      if (opts.fin && u > 0.45 && u < 0.62 && v < cy - prof + 0.02 && v > cy - prof - (0.62 - u) * opts.fin) inside = true;
      if (!inside) return null;
      const t = (v - (cy - prof)) / (2 * prof + 1e-6);
      let c = t < 0.55 ? top : mixc(top, belly, smoothstep(0.5, 0.7, t));
      c = mulc(c, 0.75 + 0.45 * (1 - Math.abs(t - 0.3)));
      if (opts.stripes && Math.sin(u * 40) > 0.6 && t < 0.5) c = mulc(c, 0.75);
      if (opts.spots && hash3(x >> 1, y >> 1, opts.spots) > 0.9) c = mulc(c, 1.25);
      // olho
      if (opts.eye !== false && Math.abs(u - 0.86) < 0.03 * (40 / w) + 0.012 && Math.abs(v - (cy - prof * 0.25)) < 0.07) c = [0.05, 0.05, 0.06];
      return c;
    });
  },
  make(name, K) {
    if (name === 'peixe0') return this.fish(9, 5, [0.85, 0.72, 0.25], [0.95, 0.92, 0.8], { stripes: true }, K);
    if (name === 'peixe1') return this.fish(8, 4, [0.35, 0.55, 0.85], [0.85, 0.9, 0.95], {}, K);
    if (name === 'peixe2') return this.fish(10, 5, [0.85, 0.35, 0.3], [0.95, 0.8, 0.7], { spots: 31 }, K);
    if (name === 'tubarao') return this.fish(54, 18, [0.42, 0.47, 0.52], [0.86, 0.87, 0.86], { fin: 1.6, fat: 0.3 }, K);
    if (name === 'golfinho') return this.fish(40, 14, [0.4, 0.5, 0.62], [0.82, 0.86, 0.9], { fin: 1.1, fat: 0.32 }, K);
    if (name === 'cachalote') return this.fish(170, 54, [0.22, 0.22, 0.25], [0.36, 0.35, 0.36], { fat: 0.44, drop: -0.05 }, K);
    if (name === 'enguia') {
      const W = 40 * K, H = 6 * K;
      return Pix.make(W, H, (x, y) => {
        const u = x / W, v = y / H, w = 0.42 * Math.min(1, u * 6, (1 - u) * 1.4);
        if (Math.abs(v - 0.5) > w) return null;
        let c = mixc([0.22, 0.42, 0.24], [0.75, 0.8, 0.45], smoothstep(0.45, 0.8, v));
        if (hash3(x >> 1, y >> 1, 41) > 0.85) c = mulc(c, 0.7);
        if (u > 0.9 && Math.abs(v - 0.4) < 0.15 && u < 0.95) c = [0.95, 0.85, 0.2];
        return c;
      });
    }
    if (name === 'agua_viva') {
      const W = 16 * K, H = 24 * K;
      return Pix.make(W, H, (x, y) => {
        const u = (x + 0.5) / W - 0.5, v = (y + 0.5) / H;
        if (v < 0.4) { const d = Math.hypot(u / 0.5, (v - 0.4) / 0.4); if (d > 1) return null; return [0.95, 0.55, 0.85, 0.35 + 0.5 * (1 - d)]; }
        const k = Math.floor((u + 0.5) * 5);
        if (Math.abs((u + 0.5) * 5 - k - 0.5) < 0.12 + 0.06 * Math.sin(v * 20)) return [0.95, 0.7, 0.9, 0.5 * (1 - (v - 0.4) / 0.6)];
        return null;
      });
    }
    if (name === 'polvo') {
      const W = 30 * K, H = 30 * K;
      return Pix.make(W, H, (x, y) => {
        const u = (x + 0.5) / W - 0.5, v = (y + 0.5) / H;
        const head = Math.hypot(u / 0.28, (v - 0.3) / 0.27);
        if (head < 1) { let c = mulc([0.55, 0.22, 0.4], 0.7 + 0.5 * (1 - head)); if (Math.abs(u) > 0.06 && Math.abs(u) < 0.14 && Math.abs(v - 0.36) < 0.04) c = [0.95, 0.85, 0.3]; return c; }
        // 8 braços ondulando para baixo
        if (v > 0.45) for (let a = 0; a < 6; a++) { const bx = -0.32 + a * 0.13 + Math.sin(v * 9 + a) * 0.05; if (Math.abs(u - bx) < 0.045 * (1.2 - v)) return mulc([0.6, 0.26, 0.44], 0.85 + 0.2 * Math.sin(v * 30)); }
        return null;
      });
    }
    if (name === 'lula') {
      const W = 150 * K, H = 70 * K;
      return Pix.make(W, H, (x, y) => {
        const u = (x + 0.5) / W, v = (y + 0.5) / H - 0.5;
        // manto (frente à direita), olho enorme e braços para a esquerda
        if (u > 0.45) { const w = 0.3 * Math.sin(Math.PI * Math.min(1, (u - 0.45) / 0.55)) + 0.04; if (Math.abs(v) < w) { let c = mixc([0.62, 0.2, 0.16], [0.82, 0.45, 0.38], smoothstep(-0.1, 0.25, v)); if (hash3(x >> 2, y >> 2, 51) > 0.86) c = mulc(c, 0.7); return c; } }
        if (u > 0.4 && u < 0.52 && Math.hypot((u - 0.47) / 0.045, v / 0.1) < 1) return Math.hypot((u - 0.47) / 0.02, v / 0.045) < 1 ? [0.02, 0.02, 0.02] : [0.95, 0.85, 0.5];
        if (u <= 0.45) for (let a = 0; a < 8; a++) { const by = (a - 3.5) * 0.06 * (1 + (0.45 - u) * 2) + Math.sin(u * 14 + a * 1.3) * 0.04; if (Math.abs(v - by) < 0.022 + u * 0.03) return mulc([0.66, 0.24, 0.2], 0.8 + 0.3 * Math.sin(u * 60)); }
        return null;
      });
    }
    if (name === 'ostra') {
      const W = 12 * K, H = 7 * K;
      return Pix.make(W, H, (x, y) => { const u = (x + 0.5) / W - 0.5, v = (y + 0.5) / H; const d = Math.hypot(u / 0.5, (v - 0.75) / 0.7); if (d > 1 || v > 0.95) return null; return mulc([0.55, 0.5, 0.48], 0.7 + 0.4 * Math.sin(u * 30) * 0.3 + 0.3 * (1 - d)); });
    }
    if (name === 'bau') {
      const W = 16 * K, H = 12 * K;
      return Pix.make(W, H, (x, y) => { const u = x / W, v = y / H; let c = [0.48, 0.3, 0.16]; if (v < 0.4) c = [0.55, 0.36, 0.2]; if (Math.abs(v - 0.4) < 0.07 || u < 0.08 || u > 0.92) c = [0.55, 0.5, 0.35]; if (Math.abs(u - 0.5) < 0.07 && Math.abs(v - 0.5) < 0.12) c = [0.9, 0.75, 0.3]; return mulc(c, 0.85 + 0.2 * hash3(x >> 1, y >> 1, 61)); });
    }
    return Pix.make(4, 4, () => [1, 0, 1]);
  },
};

const Fundo = {
  on: false, px: 0, py: 0, fromBoat: false, d: null, t: 0,
  // ---------- entrar e sair ----------
  canDiveHere(x, y) { return terrainAt(x, y).h < -6; },
  enter(wx, wy, fromBoat) {
    const G = Game;
    if (!this.canDiveHere(wx, wy)) { HUD.popup('RASO DEMAIS PARA MERGULHAR', G.player.x, G.player.y - 30, '#c8c0b0'); return; }
    if (Cena.busy()) return;
    Cena.go(() => {
      this.build(wx, wy, fromBoat);
      G.scene = 'fundo';
      G.player.away = 'fundo';
      tocarSom('mergulho');
      if (!G.hintsShown.mergulho) G.showHint('mergulho');
      Registro.bicho('cardume', 1);
    });
  },
  exit() {
    const G = Game, p = G.player, b = G.boat;
    if (Cena.busy()) return;
    Cena.go(() => {
      G.scene = 'mar'; p.away = null;
      const D = this.d;
      // de volta à superfície onde subiu (o x do fundo vira posição no mundo)
      const wx = D.wx + D.p.x * 0.5, wy = D.wy;
      if (D.fromBoat && Math.hypot(b.x - wx, b.y - wy) < 90 && !b.sunk) { p.aboard = true; p.swim = false; G.seatPlayer(); }
      else {
        p.aboard = false; p.x = wx; p.y = wy; p.swim = terrainAt(wx, wy).h < -3.6; p.stam = Math.max(p.stam || 0, 50);
        if (!p.swim) p.z = Math.max(0, heightAt(p.x, p.y));
      }
      G.cam.x = p.x; G.cam.y = p.y;
      G.splat(p.x, p.y, 6, 1.2);
      tocarSom('respingo');
      this.d = null;
    });
  },
  // ---------- o fundo do mar embaixo do ponto ----------
  floorAt(D, x) {
    const i = clamp(Math.round((x + FUNDO_W) / 2), 0, D.prof.length - 1);
    return D.prof[i];
  },
  build(wx, wy, fromBoat) {
    const G = Game, seed = (WORLD_SEED | 0) + Math.floor(wx / 256) * 7 + Math.floor(wy / 256) * 131;
    const rng = makeRng((Math.floor(hash3(Math.floor(wx / 256), Math.floor(wy / 256), (WORLD_SEED | 0) + 900) * 4294967295)) >>> 0);
    const n = FUNDO_W + 1, prof = new Float32Array(n);
    // perfil do fundo: a altura do terreno de verdade ao longo do leste-oeste
    let maxF = 0;
    for (let i = 0; i < n; i++) {
      const x = i * 2 - FUNDO_W, h = terrainAt(wx + x * 0.5, wy).h;
      let f = h > -1.2 ? 0 : -h * 10;
      f += (vnoise(x / 26, 3.1, seed + 1) - 0.5) * 10 + (vnoise(x / 9, 7.7, seed + 2) - 0.5) * 3;
      // pedras que sobem do fundo
      const rk = vnoise(x / 60, 1.7, seed + 3);
      if (rk > 0.68 && f > 60) f -= (rk - 0.68) * 260;
      prof[i] = Math.max(f, 0);
      maxF = Math.max(maxF, prof[i]);
    }
    const D = this.d = {
      wx, wy, fromBoat, seed, prof, maxF,
      p: { x: 0, y: 8, vx: 0, vy: 0, face: 1, anim: 0, atkT: -1, harpT: 0, hitSet: null, grab: null, inkT: 0 },
      cam: { x: 0, y: 0 }, mobs: [], loot: [], kelp: [], bubbles: [], shots: [], fish: [], ink: [], fx: [],
      breath: Inv.breathMax(), drownT: 0, pressT: 0, t: 0, boss: null, left: -FUNDO_W, right: FUNDO_W,
    };
    // paredes: onde o fundo chega na superfície (costa), não passa
    for (let x = 0; x <= FUNDO_W; x += 2) if (this.floorAt(D, x) < 16) { D.right = x - 10; break; }
    for (let x = 0; x >= -FUNDO_W; x -= 2) if (this.floorAt(D, x) < 16) { D.left = x + 10; break; }
    const P = D.p;
    if (this.floorAt(D, 0) < 30) P.y = 6;
    // decoração e coisas para pegar
    const floorY = x => this.floorAt(D, x);
    for (let i = 0; i < 70; i++) { const x = D.left + rng() * (D.right - D.left), f = floorY(x); if (f > 20 && f < 420) D.kelp.push({ x, y: f, h: 18 + rng() * 50, ph: rng() * 6, c: rng() }); }
    const put = (kind, x, extra) => { const f = floorY(x); if (f < 18) return null; const o = Object.assign({ kind, x, y: f - 2, id: kind + Math.round(x) + ':' + Math.round(wx / 64) + ':' + Math.round(wy / 64), t: rng() * 6 }, extra || {}); if (Mar.taken.has(o.id)) return null; D.loot.push(o); return o; };
    for (let i = 0; i < 4 + rng() * 5; i++) put('ostra', D.left + rng() * (D.right - D.left), { open: 0 });
    for (let i = 0; i < 2 + rng() * 3; i++) { const x = D.left + rng() * (D.right - D.left); if (floorY(x) < 300) put('coral', x); }
    if (rng() < 0.55) put('curio', D.left + rng() * (D.right - D.left), { n: Math.floor(rng() * CURIO_NAMES.length) });
    for (let i = 0; i < 2; i++) put('mat', D.left + rng() * (D.right - D.left), { m: ['madeira', 'metal', 'corda', 'lona'][Math.floor(rng() * 4)] });
    // naufrágio com baú (planta de melhoria às vezes)
    if (rng() < 0.45 && D.maxF > 80) {
      const x = D.left + 80 + rng() * Math.max(10, D.right - D.left - 160);
      if (floorY(x) > 70) { D.wreck = { x, y: floorY(x), len: 90 + rng() * 60, tilt: (rng() - 0.5) * 0.3 }; put('bau', x + 10, { planta: rng() < 0.6 }); }
    }
    // respiros de bolhas: enchem um pouco o fôlego
    for (let i = 0; i < 2; i++) { const x = D.left + rng() * (D.right - D.left); if (floorY(x) > 60) D.loot.push({ kind: 'bolhas', x, y: floorY(x), t: rng() * 6 }); }
    // cardumes (decoração viva)
    for (let s = 0; s < 3; s++) {
      const cx = D.left + rng() * (D.right - D.left), cy = 30 + rng() * Math.min(260, D.maxF * 0.6), kind = 'peixe' + Math.floor(rng() * 3);
      for (let i = 0; i < 14 + rng() * 14; i++) D.fish.push({ x: cx + (rng() - 0.5) * 50, y: cy + (rng() - 0.5) * 24, vx: (rng() - 0.5) * 20, vy: 0, kind, school: s });
    }
    // criaturas por faixa de profundidade
    const mob = (kind, x, y, extra) => D.mobs.push(Object.assign({ kind, x, y, vx: 0, vy: 0, t: rng() * 6, hp: 3, face: 1, state: 'ronda', home: { x, y }, flash: 0 }, extra || {}));
    const span = D.right - D.left;
    if (D.maxF > 50) for (let i = 0; i < 1 + rng() * 2; i++) mob('golfinho', D.left + rng() * span, 14 + rng() * 30, { hp: 99 });
    for (let i = 0; i < 2 + rng() * 4; i++) { const x = D.left + rng() * span, f = floorY(x); if (f > 60) mob('agua_viva', x, 40 + rng() * (f - 60), { hp: 1 }); }
    if (D.maxF > 90) for (let i = 0; i < (D.maxF > 250 ? 2 : 1) + (rng() < 0.4 ? 1 : 0); i++) mob('tubarao', D.left + rng() * span, 60 + rng() * Math.min(D.maxF - 40, 360), { hp: 4 });
    for (let i = 0; i < 1 + rng() * 2; i++) { const x = D.left + rng() * span, f = floorY(x); if (f > 50) mob('polvo', x, f - 14, { hp: 3 }); }
    for (let i = 0; i < rng() * 3; i++) { const x = D.left + rng() * span, f = floorY(x); if (f > 80) mob('enguia', x, f - 4, { hp: 3, charge: 0 }); }
    if (D.maxF > 320 && rng() < 0.5) mob('cachalote', D.left + rng() * span, 280 + rng() * (D.maxF - 330), { hp: 14 });
    // abismo: a Lula gigante (uma vez por expedição em cada lugar)
    const lulaId = 'lula:' + Math.floor(wx / 512) + ':' + Math.floor(wy / 512);
    if (D.maxF > LULA_DEPTH + 40 && hash3(Math.floor(wx / 512), Math.floor(wy / 512), (WORLD_SEED | 0) + 950) < 0.35 && !Mar.taken.has(lulaId)) {
      let bx = 0, bf = 0;
      for (let x = D.left; x < D.right; x += 20) if (floorY(x) > bf) { bf = floorY(x); bx = x; }
      D.boss = { kind: 'lula', id: lulaId, x: bx, y: bf - 60, hp: 30, max: 30, t: 0, state: 'dorme', open: 0, face: -1, vx: 0, vy: 0, flash: 0, atkT: 3 };
    }
    for (const m of D.mobs) Registro.bicho(m.kind, 1);
    D.img = this.renderTerrain(D);
    D.cam.x = P.x - VIEW_W / 2; D.cam.y = P.y - VIEW_H / 2;
  },
  // fundo desenhado uma vez: areia com marcas de onda no raso, lodo e rocha no fundo, naufrágio
  renderTerrain(D) {
    const x0 = D.left - 40, x1 = D.right + 40, W = Math.ceil(x1 - x0), H = Math.ceil(D.maxF + 80), K = 1;
    const c = document.createElement('canvas'); c.width = W * K; c.height = H * K;
    const g = c.getContext('2d'), id = g.createImageData(W, H), d = id.data, s = D.seed;
    for (let x = 0; x < W; x++) {
      const wxp = x0 + x, f = this.floorAt(D, wxp);
      for (let y = Math.max(0, Math.floor(f) - 1); y < H; y++) {
        const depth = y - f;
        if (depth < 0) continue;
        let col;
        const deep = clamp(f / 500, 0, 1);
        const sand = mixc([0.78, 0.7, 0.5], [0.3, 0.28, 0.26], deep);
        const rock = mixc([0.42, 0.4, 0.38], [0.16, 0.16, 0.18], deep);
        const n1 = vnoise(wxp / 7, y / 7, s + 11), n2 = hash3(wxp, y, s + 12);
        const isRock = vnoise(wxp / 30, y / 30, s + 13) > 0.6 || f < 40;
        col = isRock ? mulc(rock, 0.75 + 0.35 * n1) : mulc(sand, 0.85 + 0.2 * n1);
        if (!isRock && depth < 3 && Math.sin(wxp * 0.6 + n1 * 3) > 0.7) col = mulc(col, 1.12);   // marcas de onda na areia
        if (depth < 1.2) col = mulc(col, 1.2);
        col = mulc(col, (0.9 + 0.1 * n2) * Math.max(0.35, 1 - depth / 90));
        const k = (y * W + x) * 4;
        d[k] = col[0] * 255; d[k + 1] = col[1] * 255; d[k + 2] = col[2] * 255; d[k + 3] = 255;
      }
    }
    g.putImageData(id, 0, 0);
    // corais coloridos no raso
    const rng = makeRng(s * 7 + 3);
    for (let i = 0; i < 60; i++) {
      const wxp = D.left + rng() * (D.right - D.left), f = this.floorAt(D, wxp);
      if (f > 260 || f < 18) continue;
      const cc = [[0.95, 0.45, 0.4], [0.95, 0.75, 0.35], [0.6, 0.35, 0.75], [0.4, 0.8, 0.7], [0.95, 0.55, 0.7]][Math.floor(rng() * 5)];
      g.fillStyle = `rgb(${cc.map(v => Math.round(v * 255)).join(',')})`;
      const x = wxp - x0, h = 3 + rng() * 8;
      for (let b = 0; b < 4; b++) { const bx = x + (rng() - 0.5) * 6; g.fillRect(Math.round(bx), Math.round(f - h * (0.5 + rng() * 0.5)), 1 + (rng() < 0.4 ? 1 : 0), Math.round(h)); }
      g.fillRect(Math.round(x - 2), Math.round(f - 2), 5, 2);
    }
    // naufrágio: casco de tábuas virado no fundo, costelas aparecendo
    if (D.wreck) {
      const w = D.wreck;
      g.save(); g.translate(w.x - x0, w.y - 4); g.rotate(w.tilt);
      g.fillStyle = '#3a2a1c'; g.beginPath(); g.moveTo(-w.len / 2, 0); g.quadraticCurveTo(0, 26, w.len / 2, -6); g.lineTo(w.len / 2 - 6, -18); g.lineTo(-w.len / 2 + 4, -14); g.closePath(); g.fill();
      g.fillStyle = '#5a4028';
      for (let k = -w.len / 2 + 6; k < w.len / 2 - 6; k += 9) g.fillRect(Math.round(k), -16, 2, 20);
      g.fillStyle = '#2a1e14'; g.fillRect(-6, -48, 3, 34);   // mastro quebrado
      g.restore();
    }
    return { c, x0, K };
  },
  // ---------- passo ----------
  update(dt) {
    const G = Game, D = this.d, p = G.player, P = D.p;
    if (!D) return;
    G.time += dt; G.elapsed += dt; G.tod = (0.32 + G.elapsed / DAY_LENGTH) % 1;
    G.updateWeather(dt);
    D.t += dt; this.t += dt;
    if (p.inv > 0) p.inv -= dt;
    if (p.hurtT > 0) p.hurtT -= dt;
    G.prompt = null; G.promptPos = null;
    if (p.dead) { p.deadT += dt; if (p.deadT > 1.6 && G.mode === 'play') G.openDeath(); this.updateMobs(dt); return; }
    // fome continua
    p.foodT += dt; if (p.foodT >= 6) { p.foodT = 0; p.food = Math.max(0, p.food - 1); }
    const depthM = P.y * FUNDO_M;
    // fôlego: na superfície enche; embaixo gasta
    if (P.y < 6) D.breath = Math.min(Inv.breathMax(), D.breath + dt * 12);
    else D.breath = Math.max(0, D.breath - dt);
    if (D.breath <= 0) { D.drownT += dt; if (D.drownT > 1.5) { D.drownT = 0; this.hurt(1, 'afogado'); } }
    // pressão: fundo demais para a roupa
    if (depthM > Inv.depthMax()) { D.pressT += dt; if (D.pressT > 2) { D.pressT = 0; this.hurt(1, 'pressao'); } if (!this.pressWarn || this.t - this.pressWarn > 6) { this.pressWarn = this.t; HUD.toast('Pressão', 'Fundo demais para a sua roupa: suba'); } }
    else D.pressT = 0;
    // movimento: teclado, analógico ou segurar o clique na direção do cursor
    let mx = Input.move.x, my = Input.move.y;
    const mouse = this.mouse();
    if (!mx && !my && Input.isDown('click') && mouse && !this.overMob(mouse)) { const dx = mouse.x - P.x, dy = mouse.y - P.y, l = Math.hypot(dx, dy); if (l > 8) { mx = dx / l; my = dy / l; } }
    if (P.grab) { mx *= 0.1; my *= 0.1; }
    const sp = 62 * Inv.swimK() * (raceRules(p).wadeOk ? 1.3 : 1);
    P.vx = lerp(P.vx, mx * sp, 1 - Math.exp(-dt * 4)); P.vy = lerp(P.vy, my * sp, 1 - Math.exp(-dt * 4));
    if (!mx && !my) P.vy += Math.sin(D.t * 1.3) * 2 * dt;   // boiando parado
    let nx = clamp(P.x + P.vx * dt, D.left, D.right), ny = Math.max(2, P.y + P.vy * dt);
    if (ny > this.floorAt(D, nx) - 5) { ny = this.floorAt(D, nx) - 5; P.vy = Math.min(0, P.vy); }
    if (ny > this.floorAt(D, nx) - 5) nx = P.x;
    P.x = nx; P.y = ny;
    if (Math.abs(P.vx) > 4) P.face = P.vx > 0 ? 1 : -1;
    if (mouse && Input.lastDevice === 'kb' && !mx && !my) P.face = mouse.x >= P.x ? 1 : -1;
    P.anim += dt * (3 + Math.hypot(P.vx, P.vy) / 12);
    // bolhas da boca
    if (P.y > 6 && Math.random() < dt * 2.2) D.bubbles.push({ x: P.x + P.face * 8, y: P.y - 3, r: 1 + Math.random() * 1.5, vy: -20 - Math.random() * 10, t: 0 });
    if (P.y > 6 && Math.random() < dt * 0.5) tocarSom('bolhas');
    // faca: ataque ou clique no bicho
    P.atkT = P.atkT >= 0 ? P.atkT + dt : -1;
    if (P.atkT > 0.3) P.atkT = -1;
    const clickMob = Input.wasPressed('click') && mouse && this.overMob(mouse);
    if ((Input.wasPressed('attack') || clickMob) && P.atkT < 0 && !P.grab) { P.atkT = 0; P.hitSet = new Set(); if (clickMob) P.face = mouse.x >= P.x ? 1 : -1; tocarSom('espada'); }
    if (P.atkT >= 0.06 && P.atkT <= 0.2) this.stab(P);
    // polvo agarrou: apertar ataque solta
    if (P.grab && (Input.wasPressed('attack') || Input.wasPressed('click'))) { P.grab.grabHits = (P.grab.grabHits || 0) + 1; if (P.grab.grabHits >= 4) { P.grab.state = 'foge'; P.grab.t = 0; P.grab = null; HUD.popup('SOLTOU!', P.x, P.y - 20, '#9fd27a'); } }
    // arpão de mão (precisa do arpão do barco): Ferramenta ou botão direito
    P.harpT = Math.max(0, P.harpT - dt);
    if (Inv.lv('arpao') >= 1 && (Input.wasPressed('item') || Input.wasPressed('attackHere')) && P.harpT <= 0) {
      let a = P.face > 0 ? 0 : Math.PI;
      if (mouse) a = Math.atan2(mouse.y - P.y, mouse.x - P.x);
      else if (Math.hypot(Input.aimStick.x, Input.aimStick.y) > 0.3) a = Math.atan2(Input.aimStick.y, Input.aimStick.x);
      D.shots.push({ x: P.x, y: P.y, vx: Math.cos(a) * 280, vy: Math.sin(a) * 280, t: 0, dmg: Inv.hasRelic('kraken') ? 3 : 2 });
      P.harpT = 1.1; tocarSom('arpao');
    }
    this.updateShots(dt);
    this.updateMobs(dt);
    this.updateBoss(dt);
    this.updateFish(dt);
    // bolhas e tinta
    for (let i = D.bubbles.length - 1; i >= 0; i--) { const b = D.bubbles[i]; b.t += dt; b.y += b.vy * dt; b.x += Math.sin(b.t * 6) * 6 * dt; if (b.y < 0 || b.t > 6) D.bubbles.splice(i, 1); }
    for (let i = D.ink.length - 1; i >= 0; i--) { const k = D.ink[i]; k.t += dt; k.r += dt * 18; if (k.t > k.life) D.ink.splice(i, 1); }
    for (let i = D.fx.length - 1; i >= 0; i--) { const f = D.fx[i]; f.t += dt; if (f.t > f.life) D.fx.splice(i, 1); }
    // coisas para pegar perto
    let near = null;
    for (const o of D.loot) {
      if (o.kind === 'bolhas') { if (Math.abs(o.x - P.x) < 10 && P.y > o.y - 140) D.breath = Math.min(Inv.breathMax(), D.breath + dt * 6); if (Math.random() < dt * 6) D.bubbles.push({ x: o.x + (Math.random() - 0.5) * 4, y: o.y - 2, r: 1 + Math.random() * 2, vy: -26 - Math.random() * 12, t: 0 }); continue; }
      if (o.done) continue;
      if (Math.hypot(o.x - P.x, o.y - P.y) < 18) near = o;
    }
    if (near) {
      G.prompt = { ostra: 'ABRIR A OSTRA', coral: 'PEGAR O CORAL', curio: 'PEGAR', mat: 'PEGAR', bau: 'ABRIR O BAÚ' }[near.kind] || 'PEGAR';
      if (Input.wasPressed('interact')) { Input.consume('interact'); this.take(near); }
    } else if (P.y < 8) G.prompt = 'SUBIR';
    if (P.y < 8 && (Input.wasPressed('dive') || (!near && Input.wasPressed('interact')))) { Input.consume('dive'); Input.consume('interact'); this.exit(); }
    if (G.prompt) { const s = this.toView(P.x, P.y); G.promptPos = { x: s.x, y: s.y + 6 }; }
    // câmera
    const tx = P.x - VIEW_W / 2 + P.face * 30, ty = P.y - VIEW_H / 2;
    D.cam.x += (tx - D.cam.x) * (1 - Math.exp(-dt * 3)); D.cam.y += (ty - D.cam.y) * (1 - Math.exp(-dt * 3));
    D.cam.y = Math.max(-60, D.cam.y);
    if (Input.wasPressed('map')) { Input.consume('map'); HUD.toast('Sem carta debaixo d\'água', 'Suba para olhar a carta'); }
  },
  mouse() {
    if (Input.lastDevice !== 'kb' || !Input.mouse.inside) return null;
    const v = Renderer.clientToView(Input.mouse.x, Input.mouse.y), D = this.d;
    return { x: D.cam.x + v[0], y: D.cam.y + v[1] };
  },
  overMob(m) {
    const D = this.d;
    for (const e of D.mobs) if (!e.dead && e.kind !== 'golfinho' && Math.hypot(e.x - m.x, e.y - m.y) < this.radius(e) + 6) return e;
    if (D.boss && D.boss.state !== 'dorme' && !D.boss.dead && Math.hypot(D.boss.x - m.x, D.boss.y - m.y) < 50) return D.boss;
    return null;
  },
  radius(e) { return { tubarao: 18, golfinho: 14, agua_viva: 7, polvo: 11, enguia: 10, cachalote: 60 }[e.kind] || 8; },
  toView(x, y) { const D = this.d; return { x: x - D.cam.x, y: y - D.cam.y }; },
  hurt(n, cause, fx, fy) {
    const G = Game, p = G.player;
    if (p.dead || p.inv > 0) return false;
    p.hp = Math.max(0, p.hp - n); p.inv = 0.8; p.hurtT = 0.35; G.hurtFlash = 1;
    G.shake(3, 0.2); Input.rumble(0.6, 180); tocarSom('dano');
    const P = this.d.p;
    if (fx != null) { const a = Math.atan2(P.y - fy, P.x - fx); P.vx += Math.cos(a) * 120; P.vy += Math.sin(a) * 120; }
    if (p.hp <= 0) {
      if (Net.role) { p.hp = 1; p.inv = 2; HUD.toast('Quase se afogou', 'Subiu sem forças'); this.exit(); return true; }
      p.dead = true; p.deadT = 0; tocarSom('morte');
      G.deathReason = { afogado: 'O AR ACABOU NO FUNDO DO MAR', pressao: 'FUNDO DEMAIS PARA A ROUPA' }[cause] || 'O FUNDO DO MAR VENCEU';
      G.onDeath(cause);
    }
    return true;
  },
  stab(P) {
    const D = this.d, reach = 24, cx = P.x + P.face * 10, dmg = 1 + Math.max(0, Inv.swordDmg() - 1);
    const hit = (e, r) => {
      if (P.hitSet.has(e)) return;
      if (Math.abs(e.x - cx) > reach + r || Math.abs(e.y - P.y) > 16 + r * 0.6 || Math.sign(e.x - P.x) !== P.face && Math.abs(e.x - P.x) > 6) return;
      P.hitSet.add(e);
      this.damage(e, dmg, P.face, 0);
    };
    for (const e of D.mobs) if (!e.dead && e.kind !== 'golfinho') hit(e, this.radius(e));
    if (D.boss && !D.boss.dead && D.boss.state !== 'dorme') hit(D.boss, 40);
  },
  damage(e, dmg, dx, dy) {
    const D = this.d;
    if (e === D.boss) {
      // a lula só sangra de verdade com os braços abertos
      const k = e.open > 0.5 ? 1 : 0.25;
      e.hp -= dmg * k; e.flash = 0.15;
      D.fx.push({ kind: 'sangue', x: e.x, y: e.y, t: 0, life: 0.6 });
      if (k < 1) HUD.popup('BRAÇOS FECHADOS', D.p.x, D.p.y - 20, '#c8c0b0');
      tocarSom('golpe');
      if (e.hp <= 0) this.bossDown(e);
      return;
    }
    e.hp -= dmg; e.flash = 0.15; e.vx += dx * 90; e.vy += dy * 90;
    tocarSom('golpe');
    D.fx.push({ kind: 'sangue', x: e.x, y: e.y, t: 0, life: 0.5 });
    if (e.kind === 'cachalote' || e.kind === 'tubarao') { e.state = 'ataca'; e.t = 0; }
    if (e.hp <= 0) {
      e.dead = true; e.deadT = 0;
      Registro.bicho(e.kind, 2);
      Game.stats.kills++;
      const P = D.p;
      if (e.kind === 'tubarao') Inv.add('conchas', null, 12, P.x, P.y - 26);
      if (e.kind === 'polvo') Inv.add('peixe', 'lula', 1, P.x, P.y - 26);
      if (e.kind === 'cachalote') Inv.add('conchas', null, 60, P.x, P.y - 26);
    }
  },
  updateShots(dt) {
    const D = this.d;
    for (let i = D.shots.length - 1; i >= 0; i--) {
      const s = D.shots[i];
      s.t += dt; s.x += s.vx * dt; s.y += s.vy * dt; s.vx *= Math.exp(-dt * 0.8); s.vy *= Math.exp(-dt * 0.8);
      let gone = s.t > 1.1 || s.y > this.floorAt(D, s.x) || s.y < 0;
      for (const e of D.mobs) if (!gone && !e.dead && e.kind !== 'golfinho' && Math.hypot(e.x - s.x, e.y - s.y) < this.radius(e) + 3) { this.damage(e, s.dmg, Math.sign(s.vx), 0); gone = true; }
      const B = D.boss;
      if (!gone && B && !B.dead && B.state !== 'dorme' && Math.hypot(B.x - s.x, B.y - s.y) < 46) { this.damage(B, s.dmg * 1.5, Math.sign(s.vx), 0); gone = true; }
      if (gone) D.shots.splice(i, 1);
    }
  },
  // ---------- criaturas ----------
  updateMobs(dt) {
    const D = this.d, P = D.p, G = Game, p = G.player;
    for (let i = D.mobs.length - 1; i >= 0; i--) {
      const e = D.mobs[i];
      e.t += dt; if (e.flash > 0) e.flash -= dt;
      if (e.dead) { e.deadT += dt; e.y -= dt * 8; if (e.deadT > 1.5) D.mobs.splice(i, 1); continue; }
      const dx = P.x - e.x, dy = P.y - e.y, d = Math.hypot(dx, dy);
      const seen = !p.dead && P.y > 6;
      if (e.kind === 'golfinho') {
        e.vx = lerp(e.vx, (e.face || 1) * 60, dt); e.y = e.home.y + Math.sin(e.t * 1.5) * 10;
        if (e.x > D.right - 20) e.face = -1; if (e.x < D.left + 20) e.face = 1;
      } else if (e.kind === 'agua_viva') {
        e.vx = Math.sin(e.t * 0.3) * 6; e.vy = Math.sin(e.t * 1.6) * 8;
        if (d < 10 && seen) this.hurt(1, 'fundo', e.x, e.y);
      } else if (e.kind === 'tubarao') {
        if (e.state === 'ronda') {
          const a = e.t * 0.4; e.vx = lerp(e.vx, Math.cos(a) * 40, dt); e.vy = lerp(e.vy, Math.sin(a * 1.3) * 12, dt);
          if (seen && d < 170) { e.state = 'cerca'; e.t = 0; }
        } else if (e.state === 'cerca') {
          // circula em volta e depois avança
          const a = Math.atan2(-dy, -dx) + dt * 0.9, r = 70;
          const tx = P.x + Math.cos(a + 0.4) * r, ty = P.y + Math.sin(a + 0.4) * r * 0.6;
          e.vx = lerp(e.vx, (tx - e.x) * 1.4, dt * 2); e.vy = lerp(e.vy, (ty - e.y) * 1.4, dt * 2);
          if (e.t > 3 + Math.random()) { e.state = 'ataca'; e.t = 0; }
          if (!seen || d > 300) e.state = 'ronda';
        } else if (e.state === 'ataca') {
          if (e.t < 0.45) { e.vx *= 0.9; e.vy *= 0.9; e.shake = 1; }   // aviso: treme antes do bote
          else { e.shake = 0; if (e.t < 0.5) { const l = d || 1; e.vx = dx / l * 190; e.vy = dy / l * 190; } if (d < 16 && seen) { this.hurt(1, 'fundo', e.x, e.y); e.state = 'cerca'; e.t = 0; } if (e.t > 1.4) { e.state = 'cerca'; e.t = 0; } }
        }
      } else if (e.kind === 'polvo') {
        if (e.state === 'ronda') { e.vx = Math.sin(e.t) * 6; e.vy = Math.sin(e.t * 1.7) * 4; if (seen && d < 90) { e.state = 'tinta'; e.t = 0; } }
        else if (e.state === 'tinta') {
          if (e.t < 0.1) { D.ink.push({ x: e.x, y: e.y, r: 10, t: 0, life: 4 }); tocarSom('tinta'); }
          const l = d || 1; e.vx = dx / l * 50; e.vy = dy / l * 50;
          if (d < 14 && !P.grab && seen) { P.grab = e; e.state = 'agarra'; e.t = 0; e.grabHits = 0; HUD.popup('APERTE ATAQUE PARA SOLTAR', P.x, P.y - 26, '#e0a84a'); }
          if (e.t > 4) { e.state = 'ronda'; e.t = 0; }
        } else if (e.state === 'agarra') {
          e.x = P.x - P.face * 6; e.y = P.y - 4; e.vx = 0; e.vy = 0;
          if (e.t > 1.2) { e.t = 0; this.hurt(1, 'fundo'); }
        } else if (e.state === 'foge') { e.vx = -Math.sign(dx) * 60; e.vy = 20; if (e.t > 2) { e.state = 'ronda'; e.t = 0; } }
      } else if (e.kind === 'enguia') {
        // sai da toca quando você chega perto, carrega e dá choque em volta
        e.charge = seen && d < 70 ? e.charge + dt : Math.max(0, e.charge - dt);
        e.x = e.home.x + Math.sin(e.t * 2) * 6; e.y = e.home.y - Math.min(1, e.charge) * 14;
        if (e.charge > 0.9) { D.fx.push({ kind: 'choque', x: e.x, y: e.y, t: 0, life: 0.35 }); tocarSom('choque'); if (d < 46) this.hurt(1, 'fundo', e.x, e.y); e.charge = -1.5; }
        continue;
      } else if (e.kind === 'cachalote') {
        if (e.state === 'ataca') { const l = d || 1; e.vx = lerp(e.vx, dx / l * 70, dt); e.vy = lerp(e.vy, dy / l * 50, dt); if (d < 50) { this.hurt(2, 'fundo', e.x, e.y); e.state = 'ronda'; } if (e.t > 8) e.state = 'ronda'; }
        else { e.vx = lerp(e.vx, (e.face || 1) * 22, dt); e.vy = Math.sin(e.t * 0.3) * 4; if (e.x > D.right - 60) e.face = -1; if (e.x < D.left + 60) e.face = 1; }
      }
      e.x = clamp(e.x + e.vx * dt, D.left - 40, D.right + 40); e.y += e.vy * dt;
      const f = this.floorAt(D, e.x);
      if (e.y > f - 6) e.y = f - 6;
      if (e.y < 8 && e.kind !== 'golfinho') e.y = 8;
      if (Math.abs(e.vx) > 3) e.face = e.vx > 0 ? 1 : -1;
    }
  },
  updateBoss(dt) {
    const D = this.d, B = D.boss, P = D.p, p = Game.player;
    if (!B || B.dead) { if (B && B.dead) { B.deadT += dt; B.y -= dt * 10; } return; }
    B.t += dt; if (B.flash > 0) B.flash -= dt;
    const dx = P.x - B.x, dy = P.y - B.y, d = Math.hypot(dx, dy);
    if (B.state === 'dorme') {
      if (d < 260 && P.y > LULA_DEPTH - 160) { B.state = 'luta'; B.t = 0; HUD.toast('LULA GIGANTE', 'Fuja da tinta. Bata quando ela abrir os braços.'); tocarSom('chefe_fase'); Registro.bicho('lula', 1); G_shake(6, 0.6); }
      return;
    }
    // ciclo: nada atrás de você, abre os braços (vulnerável), solta tinta, dá o bote
    B.atkT -= dt;
    const want = B.open > 0 ? 0 : 1;
    B.vx = lerp(B.vx, dx / (d || 1) * 55 * want, dt * 1.5); B.vy = lerp(B.vy, dy / (d || 1) * 40 * want, dt * 1.5);
    if (B.open > 0) { B.open -= dt; if (B.open <= 0) B.atkT = 2 + Math.random() * 1.5; }
    else if (B.atkT <= 0) {
      const r = Math.random();
      if (r < 0.4) { B.open = 2.2; tocarSom('rugido'); }
      else if (r < 0.7) { for (let k = 0; k < 3; k++) D.ink.push({ x: B.x + (Math.random() - 0.5) * 60, y: B.y + (Math.random() - 0.5) * 40, r: 16, t: 0, life: 5 }); tocarSom('tinta'); B.atkT = 2; }
      else { const l = d || 1; B.vx = dx / l * 230; B.vy = dy / l * 160; tocarSom('tentaculo'); B.atkT = 2.4; }
    }
    if (d < 46 && !p.dead) this.hurt(1, 'fundo', B.x, B.y);
    B.x = clamp(B.x + B.vx * dt, D.left, D.right); B.y += B.vy * dt;
    B.y = Math.min(B.y, this.floorAt(D, B.x) - 30); B.y = Math.max(B.y, 60);
    if (Math.abs(B.vx) > 5) B.face = B.vx > 0 ? 1 : -1;
  },
  bossDown(B) {
    const G = Game;
    B.dead = true; B.deadT = 0;
    Mar.taken.add(B.id);
    Registro.bicho('lula', 2); Registro.best('chefes', (Registro.d.best.chefes || 0) + 1);
    G.stats.kills++;
    tocarSom('chefe_vence');
    HUD.toast('Lula gigante vencida', '+200 conchas e a planta da garrafa de ar');
    Inv.add('conchas', null, 200, this.d.p.x, this.d.p.y - 26);
    if (Inv.d.plantas.indexOf('garrafa') < 0) Inv.d.plantas.push('garrafa');
  },
  updateFish(dt) {
    const D = this.d, P = D.p;
    for (const f of D.fish) {
      // cardume: segue o grupo e foge do mergulhador
      let cx = 0, cy = 0, n = 0;
      for (const o of D.fish) if (o.school === f.school) { cx += o.x; cy += o.y; n++; }
      cx /= n; cy /= n;
      f.vx += ((cx - f.x) * 0.6 + Math.sin(D.t * 0.4 + f.school) * 18) * dt;
      f.vy += (cy - f.y) * 0.6 * dt;
      const dx = f.x - P.x, dy = f.y - P.y, d = Math.hypot(dx, dy);
      if (d < 40) { f.vx += dx / d * 220 * dt; f.vy += dy / d * 220 * dt; }
      const sp = Math.hypot(f.vx, f.vy); if (sp > 50) { f.vx *= 50 / sp; f.vy *= 50 / sp; }
      f.x += f.vx * dt; f.y += f.vy * dt;
      f.y = clamp(f.y, 10, this.floorAt(D, f.x) - 6);
    }
  },
  take(o) {
    const p = this.d.p;
    o.done = true; Mar.taken.add(o.id);
    if (o.kind === 'ostra') { if (Math.random() < 0.4) Inv.add('tes', 'perola', 1, p.x, p.y - 26); else HUD.popup('VAZIA', p.x, p.y - 26, '#c8c0b0'); tocarSom('bau'); }
    else if (o.kind === 'coral') Inv.add('tes', 'coral', 1, p.x, p.y - 26);
    else if (o.kind === 'mat') Inv.add('mat', o.m, 1, p.x, p.y - 26);
    else if (o.kind === 'curio') { const novo = Registro.curio(o.n); tocarSom('achado'); HUD.toast(CURIO_NAMES[o.n], novo ? 'Curiosidade nova na coleção' : 'Você já tinha esta'); }
    else if (o.kind === 'bau') {
      tocarSom('bau');
      Inv.add('conchas', null, 30 + Math.floor(Math.random() * 50), p.x, p.y - 26);
      if (o.planta) {
        const falta = PLANTA_IDS.filter(k => Inv.d.plantas.indexOf(k) < 0 && ['vela_latina', 'quilha', 'canhoes', 'radio', 'roupa_fundo', 'saveiro'].indexOf(k) >= 0);
        if (falta.length) { const k = falta[Math.floor(Math.random() * falta.length)]; Inv.d.plantas.push(k); HUD.toast(PLANTA_NAMES[k], 'Leve ao estaleiro (ou à casa do mergulho)'); tocarSom('achado'); }
      }
      if (Math.random() < 0.5) { const n = Math.floor(Math.random() * CURIO_NAMES.length); if (Registro.curio(n)) HUD.toast(CURIO_NAMES[n], 'Curiosidade nova na coleção'); }
    }
  },
  // ---------- desenho ----------
  draw(g, K) {
    const D = this.d;
    if (!D) { g.fillStyle = '#000'; g.fillRect(0, 0, VIEW_W * K, VIEW_H * K); return; }
    const cam = D.cam, t = D.t, P = D.p, G = Game;
    const sx = x => Math.round((x - cam.x) * K), sy = y => Math.round((y - cam.y) * K);
    // água: cor muda com a profundidade (e com a hora do dia na superfície)
    const day = G.env ? clamp(G.env.sunL ? 0.25 + Math.max(0, G.env.sunL[2]) * 0.9 : 0.8, 0.12, 1) : 0.8;
    for (let y = 0; y < VIEW_H; y += 2) {
      const depth = cam.y + y;
      let c;
      if (depth < 0) c = mixc([0.55, 0.72, 0.85], [0.75, 0.85, 0.9], clamp(-depth / 60, 0, 1));
      else { const u = clamp(depth / 520, 0, 1); c = mixc(mixc([0.2, 0.55, 0.68], [0.05, 0.22, 0.36], Math.min(1, u * 2)), [0.0, 0.03, 0.07], Math.max(0, u * 2 - 1)); }
      c = mulc(c, depth < 0 ? day : day * 0.9 + 0.1);
      g.fillStyle = `rgb(${Math.round(c[0] * 255)},${Math.round(c[1] * 255)},${Math.round(c[2] * 255)})`;
      g.fillRect(0, y * K, VIEW_W * K, 2 * K);
    }
    // superfície com ondinhas
    if (cam.y < 10) {
      g.fillStyle = 'rgba(220,240,250,0.55)';
      for (let x = 0; x < VIEW_W; x += 2) { const wy = Math.sin((cam.x + x) * 0.08 + t * 2) * 1.5; g.fillRect(x * K, sy(wy), 2 * K, K); }
    }
    // raios de sol na água rasa
    if (cam.y < 220) {
      g.globalCompositeOperation = 'lighter';
      for (let k = 0; k < 6; k++) {
        const bx = ((k * 97 + Math.floor(cam.x * 0.6)) % (VIEW_W + 80)) - 40 + Math.sin(t * 0.3 + k) * 10, a = 0.05 * day * clamp(1 - cam.y / 220, 0, 1);
        g.fillStyle = `rgba(200,235,255,${a})`;
        g.beginPath(); g.moveTo(bx * K, sy(0)); g.lineTo((bx + 14) * K, sy(0)); g.lineTo((bx + 54) * K, sy(240)); g.lineTo((bx + 34) * K, sy(240)); g.fill();
      }
      g.globalCompositeOperation = 'source-over';
    }
    // fundo
    const I = D.img;
    g.drawImage(I.c, Math.round((I.x0 - cam.x) * K), Math.round(-cam.y * K), I.c.width * K, I.c.height * K);
    // algas balançando
    for (const k of D.kelp) {
      if (k.x < cam.x - 20 || k.x > cam.x + VIEW_W + 20) continue;
      g.fillStyle = k.c < 0.5 ? '#2f6b3a' : '#4d7a2a';
      const segs = Math.round(k.h / 3);
      for (let s = 0; s < segs; s++) { const u = s / segs, xo = Math.sin(t * 1.2 + k.ph + u * 3) * 6 * u; g.fillRect(sx(k.x + xo), sy(k.y - s * 3), 2 * K, 3 * K); }
    }
    // coisas no fundo
    for (const o of D.loot) {
      if (o.x < cam.x - 20 || o.x > cam.x + VIEW_W + 20) continue;
      const gl = 0.6 + 0.4 * Math.sin(this.t * 4 + o.t);
      if (o.kind === 'ostra') { const im = FundoArt.get('ostra'); g.drawImage(im, sx(o.x) - im.width / 2, sy(o.y) - im.height + K); if (!o.done && gl > 0.85) { g.fillStyle = '#fff'; g.fillRect(sx(o.x), sy(o.y - 5), K, K); } }
      else if (o.kind === 'bau') { const im = FundoArt.get('bau'); g.globalAlpha = o.done ? 0.5 : 1; g.drawImage(im, sx(o.x) - im.width / 2, sy(o.y) - im.height + K); g.globalAlpha = 1; }
      else if (o.done) continue;
      else if (o.kind === 'coral') { g.fillStyle = '#c8302a'; for (let b = 0; b < 5; b++) g.fillRect(sx(o.x - 4 + b * 2), sy(o.y - 4 - (b % 2) * 4), K * 1, (6 + (b % 2) * 4) * K); }
      else if (o.kind === 'curio' || o.kind === 'mat') { g.fillStyle = o.kind === 'curio' ? '#e8d8a0' : '#8a6a42'; g.fillRect(sx(o.x - 2), sy(o.y - 3), 4 * K, 3 * K); if (gl > 0.8) { g.fillStyle = '#fff'; g.fillRect(sx(o.x + 1), sy(o.y - 4), K, K); } }
    }
    // cardumes
    for (const f of D.fish) { if (f.x < cam.x - 10 || f.x > cam.x + VIEW_W + 10) continue; const im = FundoArt.get(f.kind); this.blit(g, im, sx(f.x), sy(f.y), f.vx < 0); }
    // criaturas
    for (const e of D.mobs) {
      if (e.x < cam.x - 120 || e.x > cam.x + VIEW_W + 120) continue;
      const im = FundoArt.get(e.kind), jx = e.shake ? (Math.random() - 0.5) * 2 * K : 0;
      g.globalAlpha = e.dead ? Math.max(0, 1 - e.deadT / 1.5) : 1;
      if (e.kind === 'enguia') { g.save(); g.translate(sx(e.x), sy(e.y)); g.rotate(-Math.PI / 2 + Math.sin(e.t * 3) * 0.2); g.drawImage(im, -im.width * 0.2, -im.height / 2); g.restore(); if (e.charge > 0.4) { g.fillStyle = `rgba(200,240,255,${(e.charge - 0.4) * 1.2})`; g.fillRect(sx(e.x) - 2 * K, sy(e.y - 22), 4 * K, 4 * K); } }
      else this.blit(g, im, sx(e.x) + jx, sy(e.y), e.face < 0, e.flash > 0);
      g.globalAlpha = 1;
    }
    // chefe
    const B = D.boss;
    if (B && (!B.dead || B.deadT < 3)) {
      const im = FundoArt.get('lula');
      g.globalAlpha = B.dead ? Math.max(0, 1 - B.deadT / 3) : 1;
      g.save(); g.translate(sx(B.x), sy(B.y));
      if (B.face > 0) g.scale(-1, 1);
      // braços abertos: estica e afasta
      const op = B.open > 0 ? 1.18 : 1;
      g.scale(op, 1 / op);
      g.drawImage(im, -im.width / 2, -im.height / 2);
      if (B.flash > 0) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.5; g.drawImage(im, -im.width / 2, -im.height / 2); g.globalCompositeOperation = 'source-over'; }
      g.restore(); g.globalAlpha = 1;
    }
    // arpões
    g.fillStyle = '#d8d4c8';
    for (const s of D.shots) { const a = Math.atan2(s.vy, s.vx); for (let k = 0; k < 10; k++) g.fillRect(sx(s.x - Math.cos(a) * k), sy(s.y - Math.sin(a) * k), K, K); }
    // mergulhador
    this.drawDiver(g, K, P, sx(P.x), sy(P.y));
    // bolhas
    g.fillStyle = 'rgba(220,240,255,0.7)';
    for (const b of D.bubbles) { const r = Math.max(1, Math.round(b.r * K)); g.fillRect(sx(b.x), sy(b.y), r, r); }
    // efeitos
    for (const f of D.fx) {
      const u = f.t / f.life;
      if (f.kind === 'sangue') { g.fillStyle = `rgba(150,20,20,${0.5 * (1 - u)})`; g.beginPath(); g.arc(sx(f.x), sy(f.y), (4 + u * 10) * K, 0, 7); g.fill(); }
      if (f.kind === 'choque') { g.strokeStyle = `rgba(190,235,255,${1 - u})`; g.lineWidth = K; g.beginPath(); g.arc(sx(f.x), sy(f.y), (10 + u * 40) * K, 0, 7); g.stroke(); }
    }
    // escuro: quanto mais fundo, menos luz (a lanterna e a máscara abrem um círculo)
    const amb = clamp(Math.exp(-Math.max(0, cam.y + VIEW_H / 2) / 300) * (0.4 + day * 0.6), 0, 1);
    const dark = 1 - amb;
    if (dark > 0.04) {
      const m = this.mask || (this.mask = document.createElement('canvas'));
      if (m.width !== VIEW_W * K) { m.width = VIEW_W * K; m.height = VIEW_H * K; }
      const mg = m.getContext('2d');
      mg.globalCompositeOperation = 'source-over'; mg.clearRect(0, 0, m.width, m.height);
      mg.fillStyle = `rgba(0,3,10,${Math.min(0.97, dark)})`; mg.fillRect(0, 0, m.width, m.height);
      mg.globalCompositeOperation = 'destination-out';
      const lampR = (46 + Inv.lv('lanterna') * 26) * Inv.seeK() * (Inv.hasRelic('matriarca') ? 1.4 : 1);
      const hole = (x, y, r, a) => { const gr = mg.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(0,0,0,${a})`); gr.addColorStop(1, 'rgba(0,0,0,0)'); mg.fillStyle = gr; mg.fillRect(x - r, y - r, r * 2, r * 2); };
      hole(sx(P.x + P.face * 16), sy(P.y), lampR * K, 1);
      for (const e of D.mobs) if (e.kind === 'agua_viva' && !e.dead) hole(sx(e.x), sy(e.y), 22 * K, 0.8);
      for (const o of D.loot) if (o.kind === 'bolhas') hole(sx(o.x), sy(o.y - 10), 16 * K, 0.4);
      if (B && !B.dead && B.state !== 'dorme') hole(sx(B.x), sy(B.y), 40 * K, 0.5);
      g.drawImage(m, 0, 0);
    }
    // tinta do polvo e da lula: nuvem escura que cega
    for (const k of D.ink) { const a = 0.85 * Math.min(1, (k.life - k.t) / 1.5); g.fillStyle = `rgba(8,6,14,${a})`; g.beginPath(); g.arc(sx(k.x), sy(k.y), k.r * K, 0, 7); g.fill(); }
    // pressão: bordas vermelhas
    if (P.y * FUNDO_M > Inv.depthMax()) { g.strokeStyle = `rgba(160,20,10,${0.35 + 0.2 * Math.sin(this.t * 6)})`; g.lineWidth = 10 * K; g.strokeRect(0, 0, VIEW_W * K, VIEW_H * K); }
  },
  blit(g, im, x, y, flip, flash) {
    g.save(); g.translate(x, y); if (flip) g.scale(-1, 1);
    g.drawImage(im, -im.width / 2, -im.height / 2);
    if (flash) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.6; g.drawImage(im, -im.width / 2, -im.height / 2); }
    g.restore();
  },
  // o náufrago de verdade (quadro de lado andando), deitado para nadar; máscara e garrafa por cima
  drawDiver(g, K, P, x, y) {
    const p = Game.player;
    if (p.inv > 0 && Math.floor(this.t * 18) % 2 === 0) return;
    let def;
    try { def = Sprites.get('pc_walk_2', Math.floor(P.anim) % 8); } catch (e) { return; }
    const im = AtlasImg.get(def), sc = K / Sprites.K;
    g.save(); g.translate(x, y);
    if (P.face < 0) g.scale(-1, 1);
    const tilt = clamp(P.vy / 120, -0.6, 0.6) * (P.face < 0 ? -1 : 1);
    g.rotate(Math.PI / 2 + tilt);
    if (Game.player.dead) g.rotate(Math.PI / 2);
    g.drawImage(im, Math.round(-def.px * def.w * sc), Math.round(-def.h * sc * 0.55), Math.round(def.w * sc), Math.round(def.h * sc));
    g.restore();
    // garrafa de ar nas costas e máscara
    g.save(); g.translate(x, y); if (P.face < 0) g.scale(-1, 1);
    if (Inv.mlv('garrafa') > 0) { g.fillStyle = '#c8a040'; g.fillRect(-6 * K, -9 * K, 9 * K, 3 * K); }
    if (Inv.mlv('mascara') > 0) { g.fillStyle = 'rgba(160,220,240,0.85)'; g.fillRect(9 * K, -5 * K, 3 * K, 3 * K); }
    g.restore();
  },
  // ---------- HUD do mergulho: fôlego, profundidade e a vida do chefe ----------
  drawHud(hud, g, W, H, ty) {
    const G = Game, p = G.player;
    if (G.scene === 'fundo' && this.d) {
      const D = this.d, depthM = Math.round(D.p.y * FUNDO_M), bm = Inv.breathMax();
      hud.bar(W - 58, ty, 50, D.breath / bm, D.breath < bm * 0.25 ? '#d2493a' : '#8fd0f0', 'AR'); ty += 9;
      hud.stext('FUNDO ' + depthM + ' M / ' + Inv.depthMax() + ' M', W - 8, ty + 2, depthM > Inv.depthMax() ? '#ff7a5a' : '#cfc8b8', 1, 'right'); ty += 10;
      const B = D.boss;
      if (B && B.state !== 'dorme' && !B.dead) HUD.bossBar('LULA GIGANTE', Math.max(0, B.hp) / B.max, B.open > 0 ? '#f0c46a' : '#b0402a');
      return ty;
    }
    if (p.swim && G.scene === 'mar') { hud.bar(W - 58, ty, 50, (p.stam == null ? 100 : p.stam) / 100, p.stam < 25 ? '#d2493a' : '#8fd0f0', 'NADO'); ty += 9; }
    return ty;
  },
  // salvar no fundo: volta para a superfície de onde mergulhou
  saveSpot(G) {
    if (G.scene !== 'fundo' || !this.d) return null;
    const D = this.d;
    if (D.fromBoat) return { aboard: true };
    return { x: D.wx, y: D.wy, aboard: false };
  },
};
function G_shake(a, t) { Game.shake(a, t); }
Cena.register('fundo', Fundo);
// ganchos no mar: C no barco parado mergulha; HUD do ar e da profundidade; salvar no fundo
Mundo2.add('fundo', {
  reset() { Fundo.d = null; },
  update(dt, G) {
    const p = G.player, b = G.boat;
    if (G.scene !== 'mar' || !p.aboard || p.dead || b.sunk || !Input.wasPressed('dive')) return;
    Input.consume('dive');
    if (Math.abs(b.v) > 14) HUD.popup('PARE O BARCO PARA MERGULHAR', p.x, p.y - 30, '#c8c0b0');
    else Fundo.enter(b.x, b.y, true);
  },
  drawHud: (hud, g, W, H, ty) => Fundo.drawHud(hud, g, W, H, ty),
  saveSpot: G => Fundo.saveSpot(G),
});

// ---------- nadar na superfície (chamado pelo náufrago) ----------
function updateSwim(p, dt, R) {
  const mv = (Input.move.x || Input.move.y || !p.clickMv) ? Input.move : p.clickMv;
  const sp = 44 * Inv.swimK() * (R.wadeOk ? 1.5 : 1);   // tubarão nada rápido
  const cu = Mar.current(p.x, p.y);
  let vx = mv.x * sp + p.kx + cu.x * 0.8, vy = mv.y * sp + p.ky + cu.y * 0.8;
  const kd = Math.exp(-10 * dt); p.kx *= kd; p.ky *= kd;
  p.vx = vx; p.vy = vy;
  const nx = p.x + vx * dt, ny = p.y + vy * dt;
  if (terrainAt(nx, p.y).h < 0.8 && !World.blocked(nx, p.y, 4)) p.x = nx;
  if (terrainAt(p.x, ny).h < 0.8 && !World.blocked(p.x, ny, 4)) p.y = ny;
  const t = terrainAt(p.x, p.y);
  p.z = 0; p.wading = true; p.lantern = false; p.atkT = -1; p.dodgeT = 0;
  // pé no chão de novo
  if (t.h > -3.6) { p.swim = false; return; }
  // cansaço: acabou o fôlego de nado, a água leva o coração aos poucos
  p.stam = Math.max(0, (p.stam == null ? 100 : p.stam) - dt * 2.4 * (R.wadeOk ? 0.35 : 1) / Inv.swimK());
  if (p.stam <= 0) { p.drownT = (p.drownT || 0) + dt; if (p.drownT > 2 && hurtPlayer(p, 1, p.x, p.y, 'afogado')) p.drownT = 0; }
  if (R.waterBurn) { p.burnT += dt; if (p.burnT >= R.waterBurn && hurtPlayer(p, 1, p.x, p.y, 'agua')) p.burnT = 0; }
  const moving = Math.hypot(mv.x, mv.y) > 0.2;
  if (moving) { p.moveAng = Math.atan2(mv.y, mv.x); Naufrago.face(p, p.moveAng); }
  p.anim = p.anim + dt * (moving ? 7 : 2.5);
  p.moving = moving;
  p.stepT += dt;
  if (p.stepT > (moving ? 0.45 : 1.1)) { p.stepT = 0; Game.splat(p.x, p.y, 4, moving ? 0.6 : 0.25); if (moving) tocarSom('nadar'); }
  if (Input.wasPressed('dive')) { Input.consume('dive'); Fundo.enter(p.x, p.y, false); }
}
