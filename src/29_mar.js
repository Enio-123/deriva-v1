// ============================================================
// ETAPA 2: MAR DE VERDADE
// Ondulação com peso (o barco sobe, desce, aderna e perde ou ganha
// velocidade conforme o ângulo da onda), correntes, casco e água a
// bordo (baldear e consertar), fogo, recifes escondidos pela neblina,
// bancos de areia, boias, faróis, barcos mercantes, garrafas,
// curiosidades e pesca. Tudo sai da semente.
// ============================================================
const DIARIO = [
  'Dia 1. O Albatroz saiu do porto com 31 almas. O mar estava liso como vidro. Ninguém falou da névoa.',
  'Dia 4. O capitão Arrais não dorme. Diz que ouve um navio cantando atrás de nós quando a névoa baixa.',
  'Dia 9. Achamos uma ilha de areia que se mexe. Dois homens desceram para buscar água. Só um voltou.',
  'Dia 12. O cozinheiro pescou um peixe com olhos de gente. Jogamos de volta. O mar ficou quieto demais.',
  'Dia 15. A Ilha Vermelha tem uma estação de metal. Alguém morou ali e plantou batatas debaixo de vidro.',
  'Dia 19. O rádio da estação falou sozinho: números, um nome, depois só chiado. O nome era o do capitão.',
  'Dia 23. Tempestade. O mastro grande rachou. Arrais amarrou-se ao leme e riu a noite inteira.',
  'Dia 27. Vimos a onda. Não é onda. É o recife inteiro respirando. Quem estava no convés baixo sumiu.',
  'Dia 30. Os esporos do bosque grudam na pele. À noite as plantas andam quando ninguém olha. Juro.',
  'Dia 34. O imediato achou uma coroa de coral numa cidade debaixo d\'água. Ela pulsava como coração.',
  'Dia 38. Arrais trocou a bússola por uma que não aponta para o norte. Aponta para o fundo.',
  'Dia 41. Tentáculos. Do tamanho do navio. Cortamos três. Voltaram sete. O arpão salvou quem ficou.',
  'Dia 45. Somos onze. A comida acabou. Pescamos de noite com a lanterna e algo maior pescou o cozinheiro.',
  'Dia 49. O vulcão tem uma forja que ainda está quente. Não há ferreiro. Há pegadas que não são de pé.',
  'Dia 52. A névoa voltou e o navio cantor apareceu. Não tem rosto na figura de proa. Nem no capitão.',
  'Dia 56. Arrais diz que existem oito relíquias. Que juntas abrem o caminho para o Olho do Mar.',
  'Dia 61. Uma baleia enorme brigou com uma lula do tamanho de uma ilha bem debaixo do casco. Ninguém dormiu.',
  'Dia 66. O Albatroz encalhou num banco de areia que não estava na carta. Faço cartas novas toda manhã.',
  'Dia 70. Fiquei sozinho. Escrevo e jogo as garrafas. Se você leu todas, sabe mais do que eu sabia.',
  'Último dia. O redemoinho tem um olho. Ele me viu. Se alguém juntar as relíquias, termine o que eu comecei.',
];
const CURIO_NAMES = ['Concha espiral dourada', 'Leque de coral rosa', 'Estrela-do-mar azul', 'Dente de tubarão', 'Pérola negra', 'Bússola quebrada', 'Moeda furada', 'Âncora de brinquedo',
  'Escama de sereia', 'Osso de baleia', 'Garrafa vazia antiga', 'Cachimbo de marfim', 'Botão de farda', 'Anzol de osso', 'Pente de tartaruga', 'Sino de navio pequeno',
  'Vidro do mar verde', 'Vidro do mar azul', 'Ouriço fóssil', 'Cavalo-marinho seco', 'Medalha enferrujada', 'Dado de osso', 'Colher de prata torta', 'Luneta rachada',
  'Chave sem fechadura', 'Boneco de madeira', 'Pedra com furo', 'Pena de albatroz', 'Carta de baralho molhada', 'Olho de vidro'];

const Mar = {
  bottles: new Map(), reefs: new Map(), seen: new Map(), taken: new Set(), traffic: [], fishing: null, rodT: 0,
  netT: 12, trafficT: 3, streakT: 0, waveHits: 0, lastStrike: null, waypoint: null, kmAcc: 0,
  reset() {
    this.bottles.clear(); this.reefs.clear(); this.seen.clear(); this.taken.clear(); this.traffic.length = 0;
    this.fishing = null; this.netT = 12; this.trafficT = 3; this.waypoint = null; this.kmAcc = 0; this.waveHits = 0;
  },
  snapshot() { return { taken: [...this.taken], seen: [...this.seen.keys()], wp: this.waypoint }; },
  restore(o) {
    if (!o) return;
    for (const k of o.taken || []) this.taken.add(k);
    for (const id of o.seen || []) { const [ci, cj] = id.split(',').map(Number); const isl = islandAt(ci, cj); if (isl) this.markSeen(isl); }
    this.waypoint = o.wp || null;
  },
  // ---------- ondulação: mesma conta do shader (faixas que andam com o vento) ----------
  swell(x, y) {
    const G = Game, w = G.wind, l = Math.hypot(w.x, w.y) || 1, wx = w.x / l, wy = w.y / l;
    const dx = wx * 0.96 - wy * 0.28, dy = wx * 0.28 + wy * 0.96, k = 6.2831 / 150;
    const ph = (dx * x + dy * y) * k - Math.sqrt(9.8 * k * 12) * G.time * 0.8 + vnoise(x / 260, y / 260, (WORLD_SEED | 0) + 305) * 4;
    return { h: Math.sin(ph), slope: Math.cos(ph) * k, dx, dy };
  },
  swellAmp() { const W = Game.weather; return clamp((Game.waveAmp - 0.55) * 0.9 + W.storm * 1.4, 0.15, 3); },
  // ---------- correntes: faixas largas no mar aberto ----------
  current(x, y) {
    const s = WORLD_SEED | 0;
    const band = smoothstep(0.52, 0.72, fbm(x / 1900, y / 1900, s + 601, 2));
    if (band <= 0) return { x: 0, y: 0, s: 0 };
    const a = fbm(x / 3000, y / 3000, s + 600, 2) * Math.PI * 4;
    const sp = 9 * band;
    return { x: Math.cos(a) * sp, y: Math.sin(a) * sp, s: sp };
  },
  // ---------- recifes e garrafas por pedaço de mar ----------
  reefsIn(ci, cj) {
    const key = ci + ',' + cj;
    let L = this.reefs.get(key);
    if (L) return L;
    L = [];
    const rng = makeRng(Math.floor(hash3(ci, cj, (WORLD_SEED | 0) + 610) * 4294967295));
    const isl = islandAt(ci, cj);
    const put = (x, y, n, rad, buoys) => {
      const cl = { x, y, rad, rocks: [], buoys: [] };
      for (let i = 0; i < n; i++) {
        const a = rng() * Math.PI * 2, d = Math.sqrt(rng()) * rad;
        const rx = x + Math.cos(a) * d, ry = y + Math.sin(a) * d;
        if (terrainAt(rx, ry).h > -3) continue;
        cl.rocks.push({ x: rx, y: ry, v: Math.floor(rng() * 3), r: 6 + rng() * 4, rot: rng() * 6.28 });
      }
      if (buoys) for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + rng() * 0.4; cl.buoys.push({ x: x + Math.cos(a) * (rad + 22), y: y + Math.sin(a) * (rad + 22), v: i % 2, ph: rng() * 6 }); }
      if (cl.rocks.length) L.push(cl);
    };
    if (isl && !isl.port && !(ci === 0 && cj === 0) && rng() < 0.75) {
      // recife no anel raso em volta da ilha (a ilha do começo fica sem: lá se aprende a navegar)
      const nr = 1 + Math.floor(rng() * 2);
      for (let k = 0; k < nr; k++) {
        const a = rng() * Math.PI * 2;
        for (let d = isl.r * 1.0; d < isl.r * 1.9; d += 8) {
          const x = isl.cx + Math.cos(a) * d, y = isl.cy + Math.sin(a) * d;
          const h = terrainAt(x, y).h;
          if (h < -6 && h > -26) { put(x, y, 5 + Math.floor(rng() * 5), 22 + rng() * 18, false); break; }
        }
      }
    }
    if (!(ci === 0 && cj === 0) && rng() < 0.22) {
      // recife solto no mar aberto, marcado com boias
      const x = (ci + 0.15 + rng() * 0.7) * CELL, y = (cj + 0.15 + rng() * 0.7) * CELL;
      if (terrainAt(x, y).h < -20) put(x, y, 6 + Math.floor(rng() * 5), 26 + rng() * 14, true);
    }
    this.reefs.set(key, L);
    if (this.reefs.size > 200) this.reefs.clear();
    return L;
  },
  // pedras de recife perto de um ponto (o rumo por clique desvia delas)
  rocksNear(x, y, R) {
    const out = [], ci = Math.floor(x / CELL), cj = Math.floor(y / CELL);
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) for (const cl of this.reefsIn(ci + i, cj + j)) {
      if (Math.hypot(cl.x - x, cl.y - y) > cl.rad + R) continue;
      for (const r of cl.rocks) if (Math.hypot(r.x - x, r.y - y) < R + r.r) out.push(r);
    }
    return out;
  },
  bottlesIn(ci, cj) {
    const key = ci + ',' + cj;
    let L = this.bottles.get(key);
    if (L) return L;
    L = [];
    const rng = makeRng(Math.floor(hash3(ci, cj, (WORLD_SEED | 0) + 620) * 4294967295));
    if (!(ci === 0 && cj === 0) && rng() < 0.3) {
      const x = (ci + rng()) * CELL, y = (cj + rng()) * CELL;
      if (terrainAt(x, y).h < -8) L.push({ id: 'g' + key, x, y, ph: rng() * 6 });
    }
    this.bottles.set(key, L);
    if (this.bottles.size > 200) this.bottles.clear();
    return L;
  },
  // ---------- carta: ilhas vistas ----------
  markSeen(isl) {
    if (this.seen.has(isl.id)) return;
    this.seen.set(isl.id, { id: isl.id, cx: isl.cx, cy: isl.cy, r: isl.r, biome: isl.biome, port: !!isl.port, img: null });
  },
  // ---------- passo de simulação ----------
  update(dt, G) {
    const p = G.player, b = G.boat;
    if (!p || G.scene !== 'mar') return;
    const viewR = 430 * (Inv.lv('luneta') >= 1 ? 2 : 1);
    // ilhas que entram no campo de visão vão para a carta
    this.seenT = (this.seenT || 0) - dt;
    if (this.seenT <= 0) {
      this.seenT = 0.5;
      const ci = Math.floor(p.x / CELL), cj = Math.floor(p.y / CELL), rr = Inv.lv('luneta') >= 1 ? 2 : 1;
      for (let j = -rr; j <= rr; j++) for (let i = -rr; i <= rr; i++) {
        const isl = islandAt(ci + i, cj + j);
        if (isl && Math.hypot(isl.cx - p.x, isl.cy - p.y) < viewR + isl.r) this.markSeen(isl);
      }
      // rádio: portos e masmorras num raio maior aparecem
      if (Inv.lv('luneta') >= 2 || Inv.hasRelic('zelador')) for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) {
        const isl = islandAt(ci + i, cj + j);
        if (isl && (isl.port || isl.dungeon)) this.markSeen(isl);
      }
    }
    // distância navegada (conquista Lobo do mar)
    if (p.aboard && !b.sunk) {
      this.kmAcc += Math.abs(b.v) * dt;
      if (this.kmAcc > 100) { Inv.d.km += this.kmAcc / 1000; this.kmAcc = 0; Registro.best('km', Inv.d.km); if (Inv.d.km >= 10) Registro.unlock('lobo'); }
    }
    this.updateBoatSea(dt, G);
    this.updateFishing(dt, G);
    this.updateTraffic(dt, G);
    this.updatePickups(dt, G);
    // riscos da corrente na água em volta da câmera
    const cur = this.current(G.cam.x, G.cam.y);
    if (cur.s > 1.5 && Gfx.on('ondas')) {
      this.streakT -= dt * cur.s * 0.6;
      while (this.streakT <= 0) {
        this.streakT += 1;
        const x = G.cam.x + (Math.random() - 0.5) * VIEW_W, y = G.cam.y + (Math.random() - 0.5) * VIEW_H;
        if (terrainAt(x, y).h < -4) Particles.add({ x, y, z: 0.3, vx: cur.x * 1.6, vy: cur.y * 1.6, life: 1.6 + Math.random(), c: [0.85, 0.92, 1, 0.22], lit: true, w: 1, h: 1, drag: 0 });
      }
    }
  },
  // casco, água a bordo, fogo, ondas e correntes no barco
  updateBoatSea(dt, G) {
    const p = G.player, b = G.boat;
    if (b.sunk) return;
    const hmax = Inv.hullMax();
    if (b.hullMax !== hmax) { const r = b.hull / (b.hullMax || 100); b.hullMax = hmax; b.hull = Math.min(hmax, Math.round(r * hmax)); }
    const coop = !!Net.role, auth = !coop || Net.amDriver() || (Net.role === 'host' && !Net.driverId());
    // sem ninguém a bordo o barco fica ancorado: a âncora segura contra corrente e golpe de mar
    const anchored = coop ? !Net.driverId() : !(p.aboard && !p.dead);
    b.anchored = anchored;
    const hx = Math.cos(b.ang), hy = Math.sin(b.ang);
    // corrente leva o barco (e quem nada)
    const cur = this.current(b.x, b.y);
    if (auth && !anchored && cur.s > 0 && hullPen(b.x, b.y, b.ang) <= 0) {
      const nx = b.x + cur.x * dt, ny = b.y + cur.y * dt;
      if (hullPen(nx, ny, b.ang) <= 0) { b.x = nx; b.y = ny; }
    }
    // ondulação: descendo a onda o barco ganha, subindo perde; de lado ele aderna e embarca água
    const sw = this.swell(b.x, b.y), A = this.swellAmp();
    const along = hx * sw.dx + hy * sw.dy, across = -hy * sw.dx + hx * sw.dy;
    if (auth && Math.abs(b.v) > 2) b.v += -sw.slope * 150 * along * A * 9 * dt * Math.sign(b.v);
    b.roll = lerp(b.roll || 0, sw.h * across * A * 0.07 + (b.heel || 0), 1 - Math.exp(-4 * dt));
    b.pitch = sw.h * along * A;
    // adernar pelo vento na vela (visual): vento de lado e vela cheia inclinam o barco
    const W = G.wind, ws = Math.hypot(W.x, W.y) || 1;
    const sideWind = (hx * W.y - hy * W.x) / ws;
    b.heel = lerp(b.heel || 0, sideWind * b.sail * Math.min(1, ws / 35) * 0.06, 1 - Math.exp(-2 * dt));
    // golpe de mar: tempestade, onda grande e barco de lado para ela
    b.waveT = (b.waveT || 0) - dt;
    if (auth && !anchored && A > 1.6 && Math.abs(across) > 0.7 && sw.h > 0.92 && b.waveT <= 0) {
      b.waveT = 2.5;
      const k = (A - 1.4) * Math.abs(across);
      b.vl += across > 0 ? 18 * k : -18 * k;
      b.water = Math.min(100, (b.water || 0) + 7 * k);
      G.shake(3 + k * 2, 0.35); Input.rumble(0.5, 220); tocarSom('onda_gigante');
      for (let i = 0; i < 14; i++) Particles.add({ x: b.x + (Math.random() - 0.5) * 40, y: b.y + (Math.random() - 0.5) * 18, z: 3, vx: (Math.random() - 0.5) * 40, vy: (Math.random() - 0.5) * 40, vz: 30 + Math.random() * 30, grav: 140, life: 0.7, c: [0.88, 0.94, 1, 0.9], lit: true, w: 2, h: 1 });
      if (p.aboard && !G.hintsShown.agua) G.showHint('agua');
    }
    // banco de areia: o casco raspa e o barco perde velocidade
    let shallow = -99;
    for (const [lx, ly] of HULL_PTS) shallow = Math.max(shallow, terrainAt(b.x + hx * lx - hy * ly, b.y + hy * lx + hx * ly).h);
    if (auth && shallow > -2.4 && shallow <= -1.0) { b.v *= Math.exp(-1.6 * dt); if (Math.abs(b.v) > 8 && Math.random() < dt * 3) tocarSom('casco_raspa'); }
    // recifes: batida tira casco (a carcaça de metal arranha menos)
    this.reefHitT = (this.reefHitT || 0) - dt;
    if (auth && this.reefHitT <= 0) {
      const ci = Math.floor(b.x / CELL), cj = Math.floor(b.y / CELL);
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) for (const cl of this.reefsIn(ci + i, cj + j)) {
        if (Math.hypot(cl.x - b.x, cl.y - b.y) > cl.rad + 40) continue;
        for (const r of cl.rocks) {
          for (const [lx, ly] of HULL_PTS) {
            const qx = b.x + hx * lx - hy * ly, qy = b.y + hy * lx + hx * ly;
            if (Math.hypot(qx - r.x, qy - r.y) < r.r) {
              const sp = Math.hypot(b.v, b.vl);
              const dl0 = Math.hypot(b.x - r.x, b.y - r.y) || 1;
              // encostar devagar só raspa: o barco desencosta sem perder casco
              if (sp < 8) {
                b.x += (b.x - r.x) / dl0 * 1.5; b.y += (b.y - r.y) / dl0 * 1.5; b.v *= 0.5;
                this.reefHitT = 0.25;
                if (sp > 3 && Math.random() < 0.3) tocarSom('casco_raspa');
                return this.afterHull(dt, G);
              }
              const dmg = (6 + sp * 0.45) * (Inv.lv('casco') >= 3 ? 0.5 : 1);
              b.hull = Math.max(0, b.hull - dmg);
              b.v = -b.v * 0.25; b.vl += (b.x - r.x) * 0.5;
              const dl = Math.hypot(b.x - r.x, b.y - r.y) || 1;
              b.x += (b.x - r.x) / dl * 3; b.y += (b.y - r.y) / dl * 3;
              G.shake(5, 0.35); Input.rumble(0.8, 250); tocarSom('casco');
              Particles.burst(qx, qy, 2, 12, { c: [0.55, 0.38, 0.22, 1], speed: 45, up: 30, grav: 120, life: 0.7, lit: true });
              HUD.popup('-' + Math.round(dmg) + ' CASCO', qx, qy - 10, '#e0a080');
              this.reefHitT = 0.8;
              if (!G.hintsShown.recife) G.showHint('recife');
              if (b.hull <= 0) G.onShipwreck();
              return this.afterHull(dt, G);
            }
          }
        }
      }
    }
    this.afterHull(dt, G);
  },
  afterHull(dt, G) {
    const p = G.player, b = G.boat;
    if (b.sunk) return;
    const hmax = b.hullMax || 100;
    // casco furado: entra água; muita água pesa e o barco fica lento
    b.water = b.water || 0;
    // ancorado o furo ainda deixa entrar água, mas o barco não afunda sem ninguém (volta cheio para baldear)
    if (b.hull < hmax * 0.5) b.water = Math.min(b.anchored ? Math.max(b.water, 90) : 100, b.water + (1 - b.hull / (hmax * 0.5)) * 1.6 * dt);
    if (G.weather.rain > 0.5 && p.aboard) b.water = Math.min(100, b.water + G.weather.rain * 0.25 * dt);
    // fogo: espalha, queima o casco; balde apaga
    if (b.fire > 0) {
      if (Inv.hasRelic('brasa')) b.fire = 0;
      else {
        b.fire = Math.min(3, b.fire + dt * 0.05 * (1 + G.wind.x * 0 + Math.hypot(G.wind.x, G.wind.y) / 40));
        if (G.weather.rain > 0.5) b.fire = Math.max(0, b.fire - dt * 0.12 * G.weather.rain);
        b.hull = Math.max(0, b.hull - b.fire * 2.2 * dt);
        if (Math.random() < dt * 30 * Math.min(1, b.fire)) {
          const hx = Math.cos(b.ang), hy = Math.sin(b.ang), lx = (Math.random() - 0.5) * 30, ly = (Math.random() - 0.5) * 12;
          Particles.add({ x: b.x + hx * lx - hy * ly, y: b.y + hy * lx + hx * ly, z: 4, vx: G.wind.x * 0.4 + (Math.random() - 0.5) * 8, vy: G.wind.y * 0.4 + (Math.random() - 0.5) * 8, vz: 20 + Math.random() * 20, life: 0.6 + Math.random() * 0.5, c: [3.2, 1.3, 0.3, 1], c2: [0.25, 0.22, 0.2, 0], w: 2, h: 2, w2: 4, h2: 4, add: false, drag: 0.6 });
        }
        if (b.hull <= 0) { G.onShipwreck(); return; }
        if (!G.hintsShown.fogo && p.aboard) G.showHint('fogo');
      }
    }
    // baldear (água e fogo) e consertar: segurar B e R a bordo
    p.bailing = false; p.repairing = false;
    if (p.aboard && !p.dead && !p.downed && G.mode === 'play') {
      if (Input.isDown('bail') && (b.water > 0.5 || b.fire > 0)) {
        p.bailing = true;
        if (b.fire > 0) b.fire = Math.max(0, b.fire - dt * 0.55); else b.water = Math.max(0, b.water - dt * 16);
        this.bailT = (this.bailT || 0) - dt;
        if (this.bailT <= 0) {
          this.bailT = 0.45; tocarSom('baldear');
          const s = Math.random() < 0.5 ? -1 : 1, hx = Math.cos(b.ang), hy = Math.sin(b.ang);
          for (let i = 0; i < 6; i++) Particles.add({ x: b.x - hy * 10 * s, y: b.y + hx * 10 * s, z: 5, vx: -hy * s * (30 + Math.random() * 20), vy: hx * s * (30 + Math.random() * 20), vz: 25, grav: 140, life: 0.5, c: [0.85, 0.92, 1, 0.8], lit: true, w: 1, h: 1 });
          G.splat(b.x - hy * 18 * s, b.y + hx * 18 * s, 3, 0.8);
        }
      } else if (Input.isDown('repair') && b.hull < hmax) {
        if (Inv.d.mat.madeira <= 0 && !(this.repLeft > 0)) { if (!this.noWoodT || G.time - this.noWoodT > 2) { HUD.toast('Sem madeira', 'Madeira conserta o casco: pegue nas ilhas'); tocarSom('nada'); this.noWoodT = G.time; } }
        else if (Math.abs(b.v) > 25) { if (!this.fastT || G.time - this.fastT > 2) { HUD.toast('Barco rápido demais', 'Diminua a vela para consertar'); this.fastT = G.time; } }
        else {
          p.repairing = true;
          if (!(this.repLeft > 0)) { Inv.d.mat.madeira--; this.repLeft = 14; }
          const k = Math.min(this.repLeft, dt * 8);
          this.repLeft -= k; b.hull = Math.min(hmax, b.hull + k);
          this.hamT = (this.hamT || 0) - dt;
          if (this.hamT <= 0) { this.hamT = 0.32; tocarSom('martelo'); }
        }
      }
    }
    if (b.water >= 100) { G.onShipwreck(); return; }
    if (b.water > 60 && p.aboard && !G.hintsShown.agua) G.showHint('agua');
  },
  // raio que cai perto do barco pode pôr fogo
  strike(x, y) {
    const b = Game.boat;
    if (!b || b.sunk || Inv.hasRelic('brasa')) return;
    if (Math.hypot(x - b.x, y - b.y) < 46 && Math.random() < 0.7) { b.fire = Math.max(b.fire || 0, 0.4); tocarSom('fogo'); }
  },
  // ---------- pesca com linha (G) e rede ----------
  canFishFrom(p, b) {
    if (p.aboard) return Math.abs(b.v) < 12 ? { x: b.x, y: b.y, a: b.ang + Math.PI / 2 * (p.fishSide || 1) } : null;
    if (p.swim || p.dead) return null;
    const a = p.aim != null ? p.aim : p.moveAng || 0;
    for (let d = 14; d <= 40; d += 6) if (terrainAt(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d).h < -2.5) return { x: p.x, y: p.y, a };
    return null;
  },
  updateFishing(dt, G) {
    const p = G.player, b = G.boat, F = this.fishing;
    if (G.mode !== 'play') return;
    if (F) {
      F.t += dt;
      // linha sai voando e cai na água
      if (F.state === 'voo') { if (F.t > 0.5) { F.state = 'espera'; F.t = 0; G.splat(F.x, F.y, 2, 0.6); tocarSom('respingo'); } }
      else if (F.state === 'espera') { if (F.t > F.wait) { F.state = 'morde'; F.t = 0; tocarSom('pesca_morde'); Input.rumble(0.3, 120); } if (Math.random() < dt * 2) G.splat(F.x, F.y, 1.5, 0.15); }
      else if (F.state === 'morde') {
        G.splat(F.x, F.y, 2, 0.4);
        if (Input.wasPressed('fish') || Input.wasPressed('click')) { Input.consume('fish'); this.catchFish(F); this.fishing = null; return; }
        if (F.t > 0.8) { HUD.popup('ESCAPOU', F.x, F.y - 10, '#c8c0b0'); this.fishing = null; tocarSom('nada'); return; }
      }
      // mexeu demais: a linha volta
      const from = p.aboard ? { x: b.x, y: b.y } : p;
      if (Math.hypot(from.x - F.ox, from.y - F.oy) > 30 || (p.aboard && Math.abs(b.v) > 20) || p.dead || p.swim) { this.fishing = null; return; }
      if (F.state !== 'morde' && Input.wasPressed('fish')) { Input.consume('fish'); this.fishing = null; tocarSom('menu_voltar'); }
      return;
    }
    if (!p.dead && !p.downed && Input.wasPressed('fish')) {
      const at = this.canFishFrom(p, b);
      if (!at) { HUD.popup(p.aboard ? 'PARE O BARCO PARA PESCAR' : 'CHEGUE NA BEIRA DA ÁGUA', p.x, p.y - 30, '#c8c0b0'); return; }
      Input.consume('fish');
      const d = 30 + Math.random() * 14;
      const x = at.x + Math.cos(at.a) * d, y = at.y + Math.sin(at.a) * d;
      if (terrainAt(x, y).h > -1.5) { HUD.popup('SEM ÁGUA FUNDA ALI', p.x, p.y - 30, '#c8c0b0'); return; }
      const school = Vida.schoolNear ? Vida.schoolNear(x, y) : false;
      this.fishing = { x, y, ox: at.x, oy: at.y, t: 0, state: 'voo', wait: (school ? 1.2 : 2.5) + Math.random() * (school ? 2 : 4.5) };
      p.fishSide = -(p.fishSide || 1);
      tocarSom('pesca_lanca');
      if (!G.hintsShown.pesca) G.showHint('pesca');
    }
    // rede de pesca: pega sozinha com o barco andando
    if (Inv.lv('rede') > 0 && p.aboard && Math.abs(b.v) > 16) {
      this.netT -= dt * (Inv.lv('rede') >= 2 ? 2 : 1);
      if (this.netT <= 0) { this.netT = 18 + Math.random() * 10; const f = this.pickFish(b.x, b.y); Inv.add('peixe', f, 1, b.x, b.y - 24); }
    }
  },
  pickFish(x, y) {
    const deep = terrainAt(x, y).h < -14, night = Game.env ? Game.env.night > 0.5 : false;
    const pool = PEIXE_DEF.filter(f => (f[4] === 'raso' && !deep) || (f[4] === 'fundo' && deep) || (f[4] === 'noite' && night));
    for (let k = 0; k < 6; k++) { const f = pool[Math.floor(Math.random() * pool.length)]; if (Math.random() > f[5] * 0.9) return f[0]; }
    return pool[0][0];
  },
  catchFish(F) {
    const id = this.pickFish(F.x, F.y);
    if (Inv.add('peixe', id, 1, F.x, F.y - 12)) {
      tocarSom('pesca_pega');
      Particles.burst(F.x, F.y, 1, 10, { c: [0.85, 0.92, 1, 0.9], speed: 40, up: 50, grav: 140, life: 0.6, lit: true });
      G_contract('pesca', id);
    }
  },
  // ---------- barcos mercantes ----------
  updateTraffic(dt, G) {
    const p = G.player, list = this.traffic;
    const ref = p.aboard ? G.boat : p;
    this.trafficT -= dt;
    if (this.trafficT <= 0 && list.length < 3 && Net.role !== 'guest') {
      this.trafficT = 20 + Math.random() * 25;
      const a = Math.random() * Math.PI * 2, d = 700 + Math.random() * 200;
      const x = ref.x + Math.cos(a) * d, y = ref.y + Math.sin(a) * d;
      if (terrainAt(x, y).h < -20) list.push({ id: 'm' + Math.floor(Math.random() * 1e6), x, y, ang: a + Math.PI + (Math.random() - 0.5), v: 26 + Math.random() * 10, t: 0, turn: 0, tint: Math.floor(Math.random() * 3), sold: 0 });
    }
    for (let i = list.length - 1; i >= 0; i--) {
      const m = list[i];
      m.t += dt;
      const hx = Math.cos(m.ang), hy = Math.sin(m.ang);
      // desvia da terra olhando à frente
      let want = 0;
      for (const s of [40, 80]) {
        if (terrainAt(m.x + hx * s, m.y + hy * s).h > -6) { want = terrainAt(m.x + Math.cos(m.ang + 0.6) * s, m.y + Math.sin(m.ang + 0.6) * s).h < terrainAt(m.x + Math.cos(m.ang - 0.6) * s, m.y + Math.sin(m.ang - 0.6) * s).h ? 1 : -1; break; }
      }
      m.turn = lerp(m.turn, want * 0.8 + Math.sin(m.t * 0.1) * 0.05, 1 - Math.exp(-2 * dt));
      m.ang += m.turn * dt;
      const c = this.current(m.x, m.y);
      m.x += (Math.cos(m.ang) * m.v + c.x) * dt; m.y += (Math.sin(m.ang) * m.v + c.y) * dt;
      if (Math.random() < dt * 20) G.splat(m.x - hx * 24, m.y - hy * 24, 4, 0.2);
      if (!m.escort && Math.hypot(m.x - ref.x, m.y - ref.y) > 1400) list.splice(i, 1);
    }
  },
  nearTrader(p, b) {
    if (!p.aboard || Math.abs(b.v) > 30) return null;
    for (const m of this.traffic) if (Math.hypot(m.x - b.x, m.y - b.y) < 70) return m;
    return null;
  },
  // ---------- garrafas e curiosidades ----------
  updatePickups(dt, G) {
    const p = G.player, b = G.boat;
    if (p.dead) return;
    const ref = p.aboard ? b : p;
    const ci = Math.floor(ref.x / CELL), cj = Math.floor(ref.y / CELL);
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) for (const g of this.bottlesIn(ci + i, cj + j)) {
      if (this.taken.has(g.id)) continue;
      if (Math.hypot(g.x - ref.x, g.y - ref.y) < (p.aboard ? 26 : 12)) {
        this.taken.add(g.id);
        this.readBottle(g);
      }
    }
  },
  readBottle(g) {
    const R = Registro.d;
    let n = -1;
    for (let k = 0; k < DIARIO.length; k++) if (R.diario.indexOf(k) < 0) { n = k; break; }
    if (n < 0) n = Math.floor(Math.random() * DIARIO.length);
    const novo = Registro.diario(n);
    tocarSom('achado');
    HUD.showPage('GARRAFA COM MENSAGEM ' + (n + 1) + ' DE 20', DIARIO[n], novo ? 'Página nova no diário (Tab, aba Coleção)' : 'Você já tinha esta página');
    if (Math.random() < 0.35) Inv.add('conchas', null, 10 + Math.floor(Math.random() * 20), g.x, g.y - 14);
  },
  // ---------- desenho ----------
  emit(G, ground, top, casters, lights, inView) {
    const t = G.time, night = G.env ? G.env.night : 0, fogK = G.weather.fog || 0;
    const ref = G.cam;
    const ci = Math.floor(ref.x / CELL), cj = Math.floor(ref.y / CELL);
    const boat = G.boat, p = G.player;
    // neblina esconde o recife: só aparece de perto (a relíquia do capitão mostra sempre)
    const seeR = Inv.hasRelic('capitao') ? 9999 : 240 - fogK * 380 + (Inv.lv('lanterna') >= 2 && night > 0.4 ? 90 : 0);
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      for (const cl of this.reefsIn(ci + i, cj + j)) {
        if (!inView(cl.x, cl.y) && Math.hypot(cl.x - ref.x, cl.y - ref.y) > 400) continue;
        for (const r of cl.rocks) {
          if (!inView(r.x, r.y)) continue;
          const d = Math.hypot(r.x - (p.aboard ? boat.x : p.x), r.y - (p.aboard ? boat.y : p.y));
          const a = d < seeR ? 1 : Math.max(0, 1 - (d - seeR) / 60);
          if (a <= 0.02) continue;
          ground.push({ k: r.y - 6, def: Sprites.get('recife', r.v), x: r.x, y: r.y, z: 0, rot: r.rot, alpha: a });
          if (Math.random() < 0.04) G.splat(r.x + (Math.random() - 0.5) * 8, r.y + (Math.random() - 0.5) * 6, 2, 0.25);
        }
        for (const q of cl.buoys) {
          if (!inView(q.x, q.y)) continue;
          const bob = Math.sin(t * 1.6 + q.ph) * 0.8;
          ground.push({ k: q.y, def: Sprites.get('boia', q.v), x: q.x, y: q.y + bob, z: 0.5, rot: Math.sin(t + q.ph) * 0.2 });
          if (night > 0.3 && Math.sin(t * 3 + q.ph) > 0.3) lights.push({ x: q.x, y: q.y, z: 6, r: 34, c: q.v ? [0.3, 1.2, 0.4] : [1.3, 0.3, 0.25], shadow: false, pri: 0 });
        }
      }
      for (const g of this.bottlesIn(ci + i, cj + j)) {
        if (this.taken.has(g.id) || !inView(g.x, g.y)) continue;
        const spr = { k: g.y, def: Sprites.get('garrafa'), x: g.x, y: g.y + Math.sin(t * 1.3 + g.ph), z: 0.3, rot: Math.sin(t * 0.7 + g.ph) * 0.5 };
        if (Settings.data.realce) G.outline(ground, spr, t);
        ground.push(spr);
      }
    }
    // barcos mercantes
    for (const m of this.traffic) {
      if (!inView(m.x, m.y)) continue;
      const bob = Math.sin(t * 1.3 + m.x) * 0.02;
      ground.push({ k: m.y - 30, def: Sprites.get('barco_npc'), x: m.x, y: m.y, z: 0, rot: m.ang + bob, tint: [[1, 1, 1], [0.9, 0.85, 0.8], [1.05, 0.95, 0.85]][m.tint] });
      ground.push({ k: m.y - 28, def: Sprites.get('sail', 1), x: m.x, y: m.y, z: 0, rot: m.ang + Math.PI / 2 + 0.5, flip: true });
      if (night > 0.3) lights.push({ x: m.x - Math.cos(m.ang) * 26, y: m.y - Math.sin(m.ang) * 26, z: 9, r: 80, c: [1.4, 1.0, 0.55], shadow: false, pri: 1 });
    }
    // linha de pesca e boia
    const F = this.fishing;
    if (F && F.state !== 'voo') ground.push({ k: F.y, def: Sprites.get('flutuador'), x: F.x, y: F.y + (F.state === 'morde' ? Math.sin(t * 30) * 1.2 : Math.sin(t * 2) * 0.4), z: 0.2 });
  },
};
// contratos de pesca (definido no porto; aqui só repassa)
function G_contract(kind, arg) { if (typeof Porto !== 'undefined' && Porto.contractEvent) Porto.contractEvent(kind, arg); }
