// ============================================================
// ETAPA 5: REGRAS DAS ILHAS
// Cidade Afundada (a maré sobe a cada minuto e meio), Recife das Ondas
// (onda colossal com 8 s de aviso), Bosque de Esporos (as criaturas só
// andam no escuro, ver 21_entities), Cemitério de Navios (neblina e
// navio fantasma), verme das Dunas (caça pela vibração dos passos),
// estufa da Ilha Vermelha, forja e gêiseres da Vulcânica.
// Também põe na ilha as entradas de masmorra e da mata selvagem.
// ============================================================
const TIDE_PERIOD = 90, TIDE_MAX = 3.2, WAVE_PERIOD = 75, WAVE_WARN = 8;
const FORJA = {
  espada: [{ obsidiana: 2, metal: 2 }, { obsidiana: 4, metal: 4 }],
  casco: [{ metal: 3, obsidiana: 1 }, { metal: 5, obsidiana: 2 }],
};
const Ilhas = {
  gone: new Set(),        // obsidiana já quebrada ("ilha:índice"); vale mesmo depois de a ilha ser descartada
  estufas: {},            // ilha -> momento em que plantou (tempo da expedição)
  here: null, vib: 0, worm: null, dunasIsl: null, dunasWalk: 0, dunasHit: false, lastX: null, lastY: null,
  wave: null, waveIdx: -1, ghost: null, geyT: {}, tidePh: 0,

  reset() {
    this.gone.clear(); this.estufas = {}; this.here = null; this.vib = 0; this.worm = null;
    this.dunasIsl = null; this.dunasWalk = 0; this.dunasHit = false; this.lastX = null;
    this.wave = null; this.waveIdx = -1; this.ghost = null; this.geyT = {}; TIDE_H = 0;
  },
  snapshot() { return { gone: [...this.gone], estufas: this.estufas }; },
  restore(o) { this.gone = new Set(o.gone || []); this.estufas = o.estufas || {}; for (const st of World.islands.values()) this.after(st); },

  // ---------- objetos especiais na hora de gerar a ilha ----------
  features(isl, st, rng) {
    st.clear = st.clear || [];
    const add = (kind, x, y, extra) => {
      const def = PROPS[kind];
      const p = Object.assign({ kind, def, x: Math.round(x), y: Math.round(y), v: 0, rot: 0, flip: false, z: Math.max(0, terrainAt(x, y).h), space: Math.max(4, def.r + 3), seed: rng() }, extra || {});
      st.props.push(p);
      const k = Math.floor(p.x / 32) + ',' + Math.floor(p.y / 32);
      let c = st.grid.get(k); if (!c) st.grid.set(k, c = []); c.push(p);
      return p;
    };
    const spot = (minH, r0, r1) => {
      for (let k = 0; k < 80; k++) {
        const a = rng() * Math.PI * 2, d = isl.r * (r0 + rng() * (r1 - r0));
        const x = isl.cx + Math.cos(a) * d, y = isl.cy + Math.sin(a) * d, t = terrainAt(x, y);
        if (t.island && t.island.id === isl.id && t.h > minH && t.lava < 0.01 && !st.clear.some(c => Math.hypot(c.x - x, c.y - y) < c.r)) return { x, y };
      }
      return null;
    };
    if (isl.dungeon) {
      const s = spot(isl.biome === 4 ? 4 : 3.2, 0.05, 0.5);
      if (s) { add('entrada', s.x, s.y, { under: true }); st.door = { x: s.x, y: s.y }; st.clear.push({ x: s.x, y: s.y, r: 26 }); }
    }
    if (isl.wild) {
      const s = spot(3, 0.1, 0.5);
      if (s) { add('trilha', s.x, s.y, { under: true }); st.trail = { x: s.x, y: s.y }; st.clear.push({ x: s.x, y: s.y, r: 24 }); }
    }
    if (isl.biome === 3 && isl.r > 190) {
      const s = spot(3, 0.1, 0.55);
      if (s) { add('forja', s.x, s.y); st.forge = { x: s.x, y: s.y }; st.clear.push({ x: s.x, y: s.y, r: 22 }); }
    }
    if (isl.biome === 1 && isl.r > 190) {
      const s = spot(3, 0.1, 0.55);
      if (s) { add('estufa', s.x, s.y); st.estufa = { x: s.x, y: s.y }; st.clear.push({ x: s.x, y: s.y, r: 26 }); }
    }
  },
  after(st) { for (let i = 0; i < st.props.length; i++) if (this.gone.has(st.isl.id + ':' + i)) st.props[i].gone = true; },

  // ---------- a cada passo no mar ----------
  update(dt, G) {
    // maré: vem do relógio da expedição (igual para todos no online)
    const ph = (G.elapsed % TIDE_PERIOD) / TIDE_PERIOD;
    let k = ph < 0.39 ? 0 : ph < 0.5 ? (ph - 0.39) / 0.11 : ph < 0.89 ? 1 : 1 - (ph - 0.89) / 0.11;
    k = k * k * (3 - 2 * k);
    TIDE_H = k * TIDE_MAX;
    this.tidePh = ph;
    if (G.scene !== 'mar') return;
    const p = G.player, b = G.boat, ref = p.aboard ? b : p;
    const t = terrainAt(ref.x, ref.y);
    const isl = t.island && t.s > -0.7 ? t.island : null;
    this.here = isl;
    this.updateWave(dt, G, isl);
    this.updateWorm(dt, G, isl, t);
    this.updateGhost(dt, G);
    this.updateGeysers(dt, G, isl);
  },

  // ---------- Recife das Ondas: onda colossal ----------
  updateWave(dt, G, isl) {
    const p = G.player, b = G.boat;
    const idx = Math.floor(G.elapsed / WAVE_PERIOD), ph = G.elapsed - idx * WAVE_PERIOD;
    if (!this.wave && isl && isl.biome === 5 && idx !== this.waveIdx && ph < 2) {
      // começa o aviso: a onda vem de onde o vento sopra
      const wl = Math.hypot(G.wind.x, G.wind.y) || 1;
      this.waveIdx = idx;
      this.wave = { t: 0, dx: G.wind.x / wl, dy: G.wind.y / wl, isl, hit: false, warned: false };
      tocarSom('onda_gigante'); Input.rumble(0.3, 600);
      G.showHint('onda');
    }
    const W = this.wave;
    if (!W) return;
    W.t += dt;
    const ref = p.aboard ? b : p;
    if (W.isl && Math.hypot(ref.x - W.isl.cx, ref.y - W.isl.cy) > W.isl.r * 2.6 + 300) { this.wave = null; return; }
    if (W.t < WAVE_WARN) {
      // o mar recua: espuma correndo para trás
      if (Math.random() < dt * 20) Particles.add({ x: ref.x + (Math.random() - 0.5) * 300, y: ref.y + (Math.random() - 0.5) * 200, z: 0.5, vx: -W.dx * 40, vy: -W.dy * 40, life: 1, c: [0.85, 0.9, 0.95, 0.5], lit: true, w: 3, h: 1, drag: 0.5 });
      return;
    }
    // a frente da onda atravessa a área em 3 s (de -260 a +260 em volta do jogador quando começou a passar)
    if (W.ox == null) { W.ox = ref.x - W.dx * 260; W.oy = ref.y - W.dy * 260; tocarSom('onda_gigante'); G.shake(5, 2.6); }
    const pass = (W.t - WAVE_WARN) / 3;
    const fx = W.ox + W.dx * 520 * pass, fy = W.oy + W.dy * 520 * pass;
    // espuma e ondulação de verdade na água ao longo da frente
    const px = -W.dy, py = W.dx;
    for (let i = -7; i <= 7; i++) {
      const sx = fx + px * i * 26, sy = fy + py * i * 26;
      if (i % 2 === 0) G.splat(sx, sy, 12, 1.5);
      if (Math.random() < 0.6) Particles.add({ x: sx + (Math.random() - 0.5) * 20, y: sy + (Math.random() - 0.5) * 8, z: 2 + Math.random() * 6, vx: W.dx * 170, vy: W.dy * 170, vz: 20 + Math.random() * 30, grav: 60, life: 0.6 + Math.random() * 0.5, c: [0.95, 0.97, 1, 0.85], lit: true, w: 3, h: 2, drag: 1 });
    }
    // passou por quem está aqui
    const side = (ref.x - fx) * W.dx + (ref.y - fy) * W.dy;
    if (!W.hit && side < 0) {
      W.hit = true;
      const zone = W.isl && Math.hypot(ref.x - W.isl.cx, ref.y - W.isl.cy) < W.isl.r * 1.8;
      if (zone) this.waveHits(G, W);
    }
    if (pass >= 1) {
      // sobreviveu: conta para a conquista do surfista
      if (W.hit && !p.dead && W.isl && Math.hypot(ref.x - W.isl.cx, ref.y - W.isl.cy) < W.isl.r * 1.8) {
        Inv.d.ondas++;
        HUD.toast('Onda vencida', Inv.d.ondas + (Inv.d.ondas === 1 ? ' onda' : ' ondas') + ' nesta expedição');
        if (Inv.d.ondas >= 5) Registro.unlock('surfista');
      }
      this.wave = null;
    }
  },
  waveHits(G, W) {
    const p = G.player, b = G.boat;
    if (p.aboard && !b.sunk) {
      // proa ou popa na onda: aguenta; de lado: muito dano e água no barco
      const a = Math.abs(angDiff(b.ang, Math.atan2(W.dy, W.dx)));
      const facing = a < 0.6 || a > Math.PI - 0.6;
      const dmg = facing ? 6 : 34;
      b.hull = Math.max(0, b.hull - dmg); b.water = Math.min(100, (b.water || 0) + (facing ? 6 : 38));
      b.x += W.dx * 30; b.y += W.dy * 30;
      tocarSom('casco'); G.shake(7, 0.6); Input.rumble(0.9, 500);
      HUD.toast(facing ? 'Proa na onda' : 'A onda pegou de lado', facing ? 'O barco aguentou' : '-' + dmg + ' de casco e água a bordo');
      if (b.hull <= 0 && !b.sunk) G.onShipwreck();
      return;
    }
    const t = terrainAt(p.x, p.y);
    if (t.h > 4.5 && !p.swim) { HUD.toast('Lugar alto', 'A onda passou por baixo'); return; }
    p.kx = W.dx * 260; p.ky = W.dy * 260;
    hurtPlayer(p, 2, p.x - W.dx * 10, p.y - W.dy * 10, 'onda');
  },

  // ---------- Dunas Vivas: o verme caça pela vibração dos passos ----------
  updateWorm(dt, G, isl, t) {
    const p = G.player;
    const dunas = isl && isl.biome === 0 && !(isl.ci === 0 && isl.cj === 0) && !isl.port;
    const onSand = dunas && !p.aboard && !p.swim && !p.dead && t.h > 0.8;
    // salto de lugar (desembarcar, voltar da lava, sair de uma cena) não é correr: não vibra a areia
    const mv0 = this.lastX == null ? 0 : Math.hypot(p.x - this.lastX, p.y - this.lastY), mv = mv0 > 12 ? 0 : mv0;
    this.lastX = p.x; this.lastY = p.y;
    if (onSand) {
      if (this.dunasIsl !== isl.id) { this.dunasIsl = isl.id; this.dunasWalk = 0; this.dunasHit = false; }
      this.dunasWalk += Math.min(mv, 5);
      // pedra (perto de rocha ou no alto) não vibra; correr e rolar vibram
      const onRock = t.h > 9 || this.nearKind(isl, p.x, p.y, ['rock_dunas', 'boulder_dunas', 'bones'], 10);
      const speed = mv / Math.max(dt, 1e-3);
      if (!onRock && speed > 8 && !this.worm) this.vib += dt * (speed / PLAYER_SPEED) * 0.12 + (p.dodgeT > 0 ? dt * 0.25 : 0);
      else this.vib = Math.max(0, this.vib - dt * (onRock ? 0.3 : 0.12));
      if (this.vib >= 1 && !this.worm) {
        this.worm = { x: p.x, y: p.y, t: 0, isl: isl.id };
        this.vib = 0.25; this.dunasHit = true;
        tocarSom('rugido'); Input.rumble(0.5, 900); G.shake(2, 1.2);
        Registro.bicho('verme', 1);
        G.showHint('verme');
      }
    } else {
      // saiu da ilha (embarcou ou está em outra): atravessou sem atrair o verme?
      if (this.dunasIsl && (p.aboard || !isl || isl.id !== this.dunasIsl)) {
        if (this.dunasWalk >= 260 && !this.dunasHit) Registro.unlock('pes');
        this.dunasIsl = null;
      }
      this.vib = Math.max(0, this.vib - dt * 0.3);
    }
    const W = this.worm;
    if (!W) return;
    W.t += dt;
    if (W.t < 1.3) {
      // aviso: a areia gira em volta do lugar
      for (let i = 0; i < 3; i++) { const a = Math.random() * Math.PI * 2, r = 14 + Math.random() * 10; Particles.add({ x: W.x + Math.cos(a) * r, y: W.y + Math.sin(a) * r, z: 1, vx: -Math.sin(a) * 50, vy: Math.cos(a) * 50, vz: 10, grav: 40, life: 0.5, c: [0.88, 0.75, 0.52, 0.8], lit: true, w: 2, h: 1, drag: 1 }); }
    } else if (!W.bit) {
      W.bit = true;
      Particles.burst(W.x, W.y, 4, 40, { c: [0.88, 0.75, 0.52, 1], speed: 120, up: 90, grav: 160, life: 1, lit: true, w: 2, h: 2 });
      tocarSom('bomba'); G.shake(6, 0.5);
      if (!p.aboard && !p.dead && Math.hypot(p.x - W.x, p.y - W.y) < 18) hurtPlayer(p, 2, W.x, W.y, 'verme');
      // inimigos no lugar também somem
      for (const e of G.activeEnemies) if (!e.dead && Math.hypot(e.x - W.x, e.y - W.y) < 18) hitEnemy(e, 9, 0, 1, true, true);
    }
    if (W.t > 3) this.worm = null;
  },
  nearKind(isl, x, y, kinds, r) {
    const st = World.islands.get(isl.id);
    if (!st) return false;
    const gx = Math.floor(x / 32), gy = Math.floor(y / 32);
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const cell = st.grid.get((gx + i) + ',' + (gy + j));
      if (cell) for (const q of cell) if (!q.gone && kinds.indexOf(q.kind) >= 0 && Math.hypot(q.x - x, q.y - y) < r + q.def.r) return q;
    }
    return null;
  },

  // ---------- Cemitério de Navios: navio fantasma rondando na neblina ----------
  cemiterio(G) {
    const p = G.player, ref = p.aboard ? G.boat : p;
    const ci = Math.floor(ref.x / CELL), cj = Math.floor(ref.y / CELL);
    let best = null, bd = 1e9;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const isl = islandAt(ci + i, cj + j);
      if (!isl || isl.biome !== 7) continue;
      const d = Math.hypot(ref.x - isl.cx, ref.y - isl.cy) - isl.r;
      if (d < bd) { bd = d; best = isl; }
    }
    return best && bd < 420 ? { isl: best, d: bd } : null;
  },
  updateGhost(dt, G) {
    const c = this.cemiterio(G);
    if (!c) { this.ghost = null; return; }
    let S = this.ghost;
    if (!S || S.isl !== c.isl.id) S = this.ghost = { isl: c.isl.id, cx: c.isl.cx, cy: c.isl.cy, R: c.isl.r * 1.3 + 60, a: Math.random() * 6.28, t: 0, fireT: 3 };
    S.t += dt; S.a += dt * 0.045;
    S.x = S.cx + Math.cos(S.a) * S.R; S.y = S.cy + Math.sin(S.a) * S.R;
    S.ang = S.a + Math.PI / 2;
    S.alpha = 0.25 + 0.55 * Math.max(0, Math.sin(S.t * 0.4));     // some e volta na névoa
    const p = G.player, b = G.boat;
    if (p.aboard && !b.sunk && S.alpha > 0.5) {
      const d = Math.hypot(b.x - S.x, b.y - S.y);
      if (d < 140 && (S.fireT -= dt) <= 0) {
        S.fireT = 5.5;
        tocarSom('canhao');
        Particles.burst(S.x, S.y, 8, 14, { c: [0.7, 0.9, 1.1, 0.7], add: true, speed: 50, up: 30, grav: 20, life: 0.8 });
        const hit = d < 100 && Math.random() < 0.6;
        const hx = b.x + (hit ? 0 : (Math.random() - 0.5) * 50), hy = b.y + (hit ? 0 : (Math.random() - 0.5) * 50);
        G.splat(hx, hy, 14, 3);
        Particles.burst(hx, hy, 2, 16, { c: [0.85, 0.92, 1, 0.9], speed: 50, up: 70, grav: 140, life: 0.8, lit: true });
        if (hit) { b.hull = Math.max(0, b.hull - 8); tocarSom('casco'); G.shake(3, 0.3); HUD.popup('-8 CASCO', b.x, b.y - 20, '#ff9a7a'); Registro.bicho('capitao', 1); if (b.hull <= 0 && !b.sunk) G.onShipwreck(); }
      }
    }
  },

  // ---------- Vulcânica: gêiseres (as fendas de fogo) estouram de tempos em tempos ----------
  updateGeysers(dt, G, isl) {
    const p = G.player;
    if (!isl || isl.biome !== 3) return;
    const st = World.islands.get(isl.id);
    if (!st) return;
    for (let i = 0; i < st.props.length; i++) {
      const q = st.props[i];
      if (q.kind !== 'vent' || Math.hypot(q.x - p.x, q.y - p.y) > 220) continue;
      const per = 9 + q.seed * 5, ph = (G.elapsed + q.seed * 40) % per;
      if (ph > per - 1.3 && Math.random() < dt * 14) Particles.add({ x: q.x + (Math.random() - 0.5) * 6, y: q.y, z: 3, vz: 20, vx: (Math.random() - 0.5) * 8, life: 0.8, c: [0.75, 0.72, 0.7, 0.5], lit: true, w: 2, h: 2, drag: 0.6 });
      if (ph < 1.1) {
        if (Math.random() < dt * 40) Particles.add({ x: q.x + (Math.random() - 0.5) * 5, y: q.y, z: 4, vz: 90 + Math.random() * 60, vx: (Math.random() - 0.5) * 20, grav: 90, life: 1, c: [3.2, 1.3, 0.25, 1], add: true, drag: 0.3 });
        if (!q.boom) { q.boom = true; tocarSom('fogo'); G.flashLights.push({ x: q.x, y: q.y, z: 20, r: 110, c: [2.4, 1, 0.25], t: 0, life: 1.1 }); }
        if (!p.aboard && !p.dead && Math.hypot(q.x - p.x, q.y - p.y) < 13 && !raceRules(p).lavaOk && !Inv.hasRelic('brasa')) hurtPlayer(p, 2, q.x, q.y, 'geiser');
      } else q.boom = false;
    }
  },

  // ---------- avisos de E: masmorra, mata, forja, estufa, obsidiana ----------
  prompts(G, p, b) {
    if (p.aboard || p.swim || G.scene !== 'mar') return false;
    const t = terrainAt(p.x, p.y), isl = t.island;
    if (!isl || t.s < -0.3) return false;
    const st = World.islands.get(isl.id);
    if (!st) return false;
    const E = () => { if (Input.wasPressed('interact')) { Input.consume('interact'); return true; } return false; };
    if (st.door && Math.hypot(st.door.x - p.x, st.door.y - p.y) < 16) {
      const done = Inv.d.masmorras.indexOf(isl.id) >= 0;
      G.prompt = done ? 'ENTRAR NA MASMORRA (CONCLUÍDA)' : 'ENTRAR NA MASMORRA';
      if (E()) Masmorra.enter(isl, st);
      return true;
    }
    if (st.trail && Math.hypot(st.trail.x - p.x, st.trail.y - p.y) < 16) {
      G.prompt = 'ENTRAR NA MATA FECHADA';
      if (E()) Selva.enter(isl, st);
      return true;
    }
    if (st.forge && Math.hypot(st.forge.x - p.x, st.forge.y - p.y) < 20) {
      G.prompt = 'USAR A FORJA';
      if (E()) { tocarSom('menu_ok'); HUD.openMenu(this.forgeMenu()); }
      return true;
    }
    if (st.estufa && Math.hypot(st.estufa.x - p.x, st.estufa.y - p.y) < 24) {
      const t0 = this.estufas[isl.id], left = t0 == null ? -1 : Math.ceil(90 - (G.elapsed - t0));
      G.prompt = t0 == null ? 'PLANTAR NA ESTUFA' : left > 0 ? 'ESTUFA: PRONTO EM ' + left + ' S' : 'COLHER NA ESTUFA';
      if (E()) {
        if (t0 == null) { this.estufas[isl.id] = G.elapsed; tocarSom('cavar'); HUD.toast('Plantado', 'Volte em 90 segundos para colher'); }
        else if (left <= 0) {
          delete this.estufas[isl.id];
          p.food = Math.min(100, p.food + 55); tocarSom('fruta');
          HUD.popup('+55 MANTIMENTOS', p.x, p.y - 24, '#a9c98a');
          Registro.unlock('estufa');
        } else tocarSom('nada');
      }
      return true;
    }
    // obsidiana: quebra com E (a pedra some e vira material)
    const ob = this.nearIndex(st, p.x, p.y, 'obsidian', 9);
    if (ob >= 0) {
      G.prompt = 'QUEBRAR OBSIDIANA';
      if (E()) {
        const q = st.props[ob];
        if (Inv.add('mat', 'obsidiana', 1, q.x, q.y - 14)) {
          q.gone = true; this.gone.add(isl.id + ':' + ob);
          tocarSom('martelo'); G.shake(2, 0.15);
          Particles.burst(q.x, q.y, 4, 14, { c: [0.12, 0.1, 0.14, 1], speed: 70, up: 50, grav: 160, life: 0.6, lit: true, w: 2, h: 1 });
        }
      }
      return true;
    }
    return false;
  },
  nearIndex(st, x, y, kind, r) {
    for (let i = 0; i < st.props.length; i++) { const q = st.props[i]; if (q.kind === kind && !q.gone && Math.hypot(q.x - x, q.y - y) < r + q.def.r) return i; }
    return -1;
  },
  forgeMenu() {
    const d = Inv.d;
    const item = (label, key, list, desc, done) => ({
      label, value: () => { const lv = d[key]; return lv >= list.length ? 'máximo' : 'nível ' + (lv + 1) + ' · ' + Inv.costText(list[lv]); },
      action: () => {
        const lv = d[key];
        if (lv >= list.length) { tocarSom('nada'); return; }
        const miss = Inv.missing(list[lv]);
        if (miss.length) { HUD.toast('Falta material', miss.join(', ')); tocarSom('nada'); return; }
        Inv.pay(list[lv]); d[key]++; tocarSom('construir'); Game.shake(2, 0.2); done();
      }, desc,
    });
    return Object.assign(Porto.box(), { title: 'FORJA DO VULCÃO', sub: () => 'OBSIDIANA ' + d.mat.obsidiana + '   METAL ' + d.mat.metal, items: [
      item('Forjar a espada', 'espada', FORJA.espada, 'Cada nível: +1 de dano. Obsidiana se quebra nas pedras pretas da ilha.', () => HUD.toast('Espada forjada', 'Dano +1')),
      item('Reforçar o casco', 'cascoForja', FORJA.casco, 'Cada nível: +30 de casco máximo.', () => { const b = Game.boat; b.hullMax = Inv.hullMax(); b.hull = Math.min(b.hullMax, b.hull + 30); HUD.toast('Casco reforçado', 'Casco máximo ' + b.hullMax); }),
      { label: 'Sair', action: () => HUD.closeMenu() },
    ], back: () => HUD.closeMenu() });
  },

  // ---------- desenho no mundo: verme, navio fantasma ----------
  emit(G, ground, top, casters, lights, inView) {
    const W = this.worm;
    if (W && W.t > 1.2 && inView(W.x, W.y)) {
      const u = clamp((W.t - 1.2) / 0.3, 0, 1) * clamp((3 - W.t) / 0.6, 0, 1);
      ground.push({ k: W.y, def: Sprites.get('verme', 0), x: W.x, y: W.y, z: -6 + u * 8, rot: W.t * 0.5, alpha: u });
    }
    const S = this.ghost;
    if (S && S.x != null && inView(S.x, S.y)) {
      ground.push({ k: S.y, def: Sprites.get('escuna', 0), x: S.x, y: S.y, z: 0, rot: S.ang, alpha: S.alpha, tint: GHOST_TINT });
      if (S.alpha > 0.4) lights.push({ x: S.x, y: S.y, z: 20, r: 70, c: [0.3 * S.alpha, 0.7 * S.alpha, 0.9 * S.alpha], pri: 0 });
    }
  },
  // neblina a mais perto do Cemitério de Navios
  fogExtra(G) {
    if (G.scene !== 'mar') return 0;
    const c = this.cemiterio(G);
    return c ? 0.38 * clamp(1 - c.d / 420, 0, 1) : 0;
  },
  drawHud(hud, g, W, H, ty) {
    const G = Game, p = G.player;
    if (G.scene !== 'mar') return ty;
    const isl = this.here;
    if (isl && isl.biome === 4) {
      const ph = this.tidePh, sec = Math.ceil((0.39 - ph) * TIDE_PERIOD);
      const txt = ph < 0.39 ? 'MARÉ BAIXA · SOBE EM ' + sec + ' S' : ph < 0.5 ? 'MARÉ SUBINDO' : ph < 0.89 ? 'MARÉ ALTA' : 'MARÉ DESCENDO';
      hud.stext(txt, W - 8, ty + 2, ph >= 0.39 && ph < 0.89 ? '#8fc7ff' : '#cfc8b8', 1, 'right'); ty += 10;
    }
    if (this.vib > 0.04 && isl && isl.biome === 0 && !p.aboard) { hud.bar(W - 58, ty, 50, Math.min(1, this.vib), this.vib > 0.7 ? '#d2493a' : '#d9a441', 'PASSOS'); ty += 9; }
    const Wv = this.wave;
    if (Wv && Wv.t < WAVE_WARN) {
      const n = Math.ceil(WAVE_WARN - Wv.t), l1 = 'ONDA COLOSSAL EM ' + n + ' S', l2 = p.aboard ? 'APONTE A PROA PARA A ONDA (ELA VEM COM O VENTO)' : 'SUBA NO ALTO OU VOLTE PARA O BARCO';
      const w = Math.max(Font.width(l1, 2), Font.width(l2)) + 20, x = Math.round(W / 2 - w / 2), y = Math.round(H * 0.3);
      hud.panel(x, y, w, 34);
      hud.text(l1, Math.round(W / 2), y + 5, '#e7b0a6', 2, 'center');
      hud.text(l2, Math.round(W / 2), y + 23, '#ece6d8', 1, 'center');
      // seta na bússola: de onde a onda vem
      const cx = W - 22, cy = 22, a = Math.atan2(-Wv.dy, -Wv.dx);
      g.fillStyle = '#e7b0a6';
      for (let i = 9; i <= 15; i++) g.fillRect(Math.round(cx + Math.cos(a) * i), Math.round(cy + Math.sin(a) * i), 1, 1);
    }
    return ty;
  },
};
Mundo2.add('ilhas', Ilhas);
