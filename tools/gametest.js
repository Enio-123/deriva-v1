// Teste do jogo completo no Chromium sem tela (SwiftShader).
// uso: node tools/gametest.js [cenas separadas por vírgula]
const { chromium } = require('playwright');
const path = require('path');
const file = path.resolve(__dirname, '..', 'dist', 'index.html');
const outDir = path.resolve(__dirname, '..', 'shots');
const only = (process.argv[2] || '').split(',').filter(Boolean);

(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 960, height: 540 }, deviceScaleFactor: 1 });
  // PX=1 node tools/gametest.js testa a densidade antiga (480x270)
  // configuração já calibrada (a tela de calibrar o brilho da primeira vez tem teste próprio);
  // o ajuste automático fica desligado porque o SwiftShader é lento e cortaria tudo
  await page.addInitScript(px => {
    if (!localStorage.getItem('deriva:config')) localStorage.setItem('deriva:config', JSON.stringify({ v: 2, data: { calibrado: true, auto: false, px } }));
  }, +(process.env.PX || 2));
  // Math.random com semente: SEED=n node tools/gametest.js repete a mesma rodada
  const SEED = +(process.env.SEED || 20261220);
  await page.addInitScript(seed => {
    let a = seed >>> 0;
    Math.random = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }, SEED);
  console.log('semente', SEED);
  const logs = [];
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') logs.push(m.type() + ': ' + m.text().slice(0, 600)); });
  page.on('pageerror', e => logs.push('pageerror: ' + e.message + '\n' + (e.stack || '').slice(0, 800)));
  await page.goto('file://' + file);
  await page.waitForFunction(() => window.__ready || window.__err, null, { timeout: 90000 });
  const err = await page.evaluate(() => window.__err || null);
  if (err) { console.log('ERRO AO INICIAR:', err); console.log(logs.join('\n')); await browser.close(); process.exit(1); }
  await page.evaluate(() => window.__deriva.stopLoop());
  const shot = async (name) => { await page.screenshot({ path: path.join(outDir, name + '.png') }); console.log('  foto', name); };
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const results = [];
  const check = (name, ok, info) => { results.push({ name, ok, info }); console.log((ok ? 'OK   ' : 'FALHA') + ' ' + name + (info ? ' -> ' + info : '')); };
  const want = n => !only.length || only.includes(n);

  // utilidades dentro da página
  await ev(() => {
    const D = window.__deriva;
    window.T = {
      findIsland(biome, minR) {
        for (let r = 1; r < 8; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
          if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;
          const isl = islandAt(i, j);
          if (isl && isl.biome === biome && isl.r >= (minR || 0)) return isl;
        }
        return null;
      },
      // coloca o náufrago em terra numa ilha e o barco ancorado ao lado
      landOn(isl) {
        const G = D.Game, p = G.player, b = G.boat;
        // procura uma praia: do centro para fora até achar água funda
        for (let k = 0; k < 24; k++) {
          const a = k / 24 * Math.PI * 2 + 0.3;
          let lastLand = null;
          for (let r = 0; r < isl.r * 1.8; r += 3) {
            const x = isl.cx + Math.cos(a) * r, y = isl.cy + Math.sin(a) * r, t = terrainAt(x, y);
            if (t.h > 1.5 && t.lava < 0.01 && !World.blocked(x, y, 6)) lastLand = { x, y };
            if (t.h < -9 && lastLand) {
              p.aboard = false; p.x = lastLand.x; p.y = lastLand.y; p.lastSafe = { x: p.x, y: p.y };
              b.x = x; b.y = y; b.ang = a + Math.PI / 2; b.v = 0; b.sail = 0;
              G.cam.x = p.x; G.cam.y = p.y - 8;
              return { p: lastLand, boat: { x, y }, a };
            }
          }
        }
        return null;
      },
      // mar aberto: ponto com água funda num raio grande (para testar o barco longe de ilhas)
      openSea(R) {
        for (let k = 1; k < 400; k++) {
          const x = Math.cos(k * 2.39996) * k * 30, y = Math.sin(k * 2.39996) * k * 30;
          let ok = true;
          for (let r = 0; r <= R && ok; r += 30) for (let a = 0; a < 16 && ok; a++) if (heightAt(x + Math.cos(a / 16 * Math.PI * 2) * r, y + Math.sin(a / 16 * Math.PI * 2) * r) > -6) ok = false;
          if (ok) return { x, y };
        }
        return null;
      },
      state() {
        const G = D.Game, p = G.player, b = G.boat;
        return { mode: G.mode, aboard: p.aboard, px: p.x, py: p.y, hp: p.hp, food: p.food, dead: p.dead, bx: b.x, by: b.y, bv: b.v, ang: b.ang, sail: b.sail, hull: b.hull, enemies: G.activeEnemies.length, prompt: G.prompt, menu: D.HUD.menu ? D.HUD.menu.items.map(i => i.label) : null, tod: G.tod, kills: G.stats.kills, islands: G.stats.islands };
      },
    };
  });

  // 1. menu inicial
  if (want('titulo')) {
    await ev(() => { window.__deriva.step(30); window.__deriva.render(); window.__deriva.render(); });
    await shot('g_titulo');
    const s = await ev(() => T.state());
    check('menu inicial aparece', s.mode === 'title' && s.menu && s.menu[0] === 'Nova expedição', JSON.stringify(s.menu));
  }

  // 2. nova expedição pelo menu (Enter abre "Sozinho / Com amigos", Enter de novo começa sozinho)
  await ev(() => { const D = window.__deriva; D.tap('Enter'); D.step(2); });
  const sub2 = await ev(() => { const m = window.__deriva.HUD.menu; return m && m.items.map(i => i.label).join('|'); });
  check('nova expedição pergunta: sozinho, criar sala ou entrar na sala de um amigo', sub2 === 'Sozinho|Com amigos: criar sala|Entrar na sala de um amigo', sub2);
  await ev(() => { const D = window.__deriva; D.tap('Enter'); D.step(2); });
  let s = await ev(() => T.state());
  check('nova expedição começa no barco', s.mode === 'play' && s.aboard, JSON.stringify({ mode: s.mode, aboard: s.aboard }));
  if (want('mar')) {
    await ev(() => { const D = window.__deriva; D.step(90); D.render(); D.render(); D.render(); });
    await shot('g_mar_manha');
  }

  // 3. navegar: soltar a vela e virar
  {
    const before = await ev(() => T.state());
    await ev(() => { const D = window.__deriva; D.hold('KeyW', true); D.step(100); D.hold('KeyW', false); D.step(200); });
    const mid = await ev(() => T.state());
    await ev(() => { const D = window.__deriva; D.hold('KeyD', true); D.step(90); D.hold('KeyD', false); D.step(60); });
    const after = await ev(() => T.state());
    const moved = Math.hypot(after.bx - before.bx, after.by - before.by);
    check('barco anda com a vela', mid.sail > 0.9 && moved > 40, 'vela ' + mid.sail.toFixed(2) + ', andou ' + moved.toFixed(0) + ' px, vel ' + after.bv.toFixed(1));
    check('leme vira o barco', Math.abs(angDiffJS(after.ang, mid.ang)) > 0.3, 'virou ' + angDiffJS(after.ang, mid.ang).toFixed(2) + ' rad');
    if (want('navegando')) { await ev(() => { const D = window.__deriva; D.render(); D.render(); D.render(); }); await shot('g_navegando'); }
  }

  // 4. desembarcar de verdade: leva o barco para perto da praia e aperta E
  {
    const r = await ev(() => {
      const D = window.__deriva, G = D.Game, b = G.boat;
      const isl = islandAt(0, 0);
      const info = T.landOn(isl);
      G.player.aboard = true; G.seatPlayer();
      // aproxima o barco da areia até aparecer o aviso
      for (let i = 0; i < 40; i++) {
        D.step(10);
        if (G.prompt === 'DESEMBARCAR') break;
        const dx = info.p.x - b.x, dy = info.p.y - b.y, d = Math.hypot(dx, dy);
        const nx = b.x + dx / d * 4, ny = b.y + dy / d * 4;
        if (terrainAt(nx, ny).h < -1.5) { b.x = nx; b.y = ny; }
      }
      const prompt = G.prompt;
      D.tap('KeyE'); D.step(2);
      return { prompt, aboard: G.player.aboard };
    });
    check('aviso DESEMBARCAR perto da praia', r.prompt === 'DESEMBARCAR', JSON.stringify(r));
    check('desembarca com E', r.aboard === false);
    const back = await ev(() => {
      const D = window.__deriva, G = D.Game, p = G.player, b = G.boat;
      // anda até o barco e embarca de novo
      p.x = b.x + (p.x - b.x) * 0.5; p.y = b.y + (p.y - b.y) * 0.5;
      const t = terrainAt(p.x, p.y);
      D.step(2);
      const prompt = G.prompt;
      D.tap('KeyE'); D.step(2);
      return { prompt, aboard: p.aboard, h: t.h };
    });
    check('embarca de novo com E', back.aboard === true, JSON.stringify(back));
  }

  // 5. combate: rastejador perto, três golpes de espada
  {
    const r = await ev(() => {
      const D = window.__deriva, G = D.Game, p = G.player;
      T.landOn(islandAt(0, 0));
      D.step(30);
      const st = World.island(islandAt(0, 0));
      if (!st.enemies) World.spawnEnemies(st);
      const e = makeEnemy('crawler', p.x + 14, p.y, 0, Math.random);
      st.enemies.push(e);
      D.step(1);
      p.aim = 0;
      D.mouseAt(-1, -1); D.Input.mouse.inside = false;
      let hits = [];
      for (let k = 0; k < 6 && !e.dead; k++) {
        e.x = p.x + 14; e.y = p.y; e.state = 'stun'; e.t = 1;
        D.tap('KeyJ'); D.step(28);
        hits.push(e.hp);
      }
      return { hits, dead: e.dead, kills: G.stats.kills };
    });
    check('espada acerta e derrota inimigo', r.dead && r.kills >= 1, JSON.stringify(r));
  }

  // 6. cenas para conferir o visual
  const scene = async (name, setup) => {
    if (!want(name)) return;
    const info = await ev(setup);
    await ev(() => { const D = window.__deriva; D.step(20); D.render(); D.render(); D.render(); });
    await shot('g_' + name);
    if (info) console.log('   ', name, JSON.stringify(info));
  };
  await scene('praia_tarde', () => {
    const G = window.__deriva.Game;
    T.landOn(islandAt(0, 0)); G.elapsed = (0.70 - 0.30) * DAY_LENGTH; G.tod = 0.70;
    G.wState = 0; Object.assign(G.weather, { cloud: 0.15, rain: 0, storm: 0 });
    return T.state();
  });
  await scene('mata_dia', () => {
    const G = window.__deriva.Game;
    const isl = T.findIsland(2, 200); if (!isl) return 'sem mata';
    const r = T.landOn(isl); G.elapsed = (0.42 - 0.30) * DAY_LENGTH;
    // anda para dentro da ilha
    const p = G.player; const dx = isl.cx - p.x, dy = isl.cy - p.y, d = Math.hypot(dx, dy);
    for (let k = 0; k < 30; k++) { const nx = p.x + dx / d * 3, ny = p.y + dy / d * 3; if (!World.blocked(nx, ny, 5)) { p.x = nx; p.y = ny; } }
    G.cam.x = p.x; G.cam.y = p.y - 8;
    return { isl: isl.id, r: Math.round(isl.r) };
  });
  await scene('vulcao_noite', () => {
    const G = window.__deriva.Game;
    const isl = T.findIsland(3, 0); if (!isl) return 'sem vulcão';
    T.landOn(isl); G.elapsed = (0.95 - 0.30) * DAY_LENGTH;
    const p = G.player; p.lantern = true;
    const dx = isl.cx - p.x, dy = isl.cy - p.y, d = Math.hypot(dx, dy);
    for (let k = 0; k < 25; k++) { const nx = p.x + dx / d * 3, ny = p.y + dy / d * 3; const t = terrainAt(nx, ny); if (!World.blocked(nx, ny, 5) && t.lava < 0.01) { p.x = nx; p.y = ny; } }
    const st = World.island(isl); if (!st.enemies) World.spawnEnemies(st);
    st.enemies.push(makeEnemy('ember', p.x + 40, p.y - 20, 3, Math.random));
    G.cam.x = p.x; G.cam.y = p.y - 8;
    return { isl: isl.id };
  });
  await scene('tempestade', () => {
    const G = window.__deriva.Game;
    const b = G.boat, p = G.player;
    T.landOn(islandAt(0, 0)); p.aboard = true; G.seatPlayer();
    G.wState = 3; Object.assign(G.weather, { cloud: 1, rain: 1, storm: 1 }); G.windSpd = 38;
    G.elapsed = (0.55 - 0.30) * DAY_LENGTH;
    b.sail = 1; b.v = 50;
    for (let i = 0; i < 6; i++) G.updateAmbient(1 / 60, false);
    G.cam.x = b.x; G.cam.y = b.y;
    return null;
  });
  await scene('dunas_meiodia', () => {
    const G = window.__deriva.Game;
    G.wState = 0; Object.assign(G.weather, { cloud: 0.1, rain: 0, storm: 0 }); G.windSpd = 17;
    const isl = T.findIsland(0, 220) || islandAt(0, 0);
    T.landOn(isl); G.elapsed = (0.5 - 0.30) * DAY_LENGTH;
    return { isl: isl.id };
  });
  await scene('vermelha', () => {
    const G = window.__deriva.Game;
    const isl = T.findIsland(1, 0); if (!isl) return 'sem vermelha';
    T.landOn(isl); G.elapsed = (0.36 - 0.30) * DAY_LENGTH;
    return { isl: isl.id };
  });

  // 7. morrer e recomeçar
  {
    const r = await ev(() => {
      const D = window.__deriva, G = D.Game, p = G.player;
      G.wState = 0; Object.assign(G.weather, { cloud: 0.1, rain: 0, storm: 0 });
      T.landOn(islandAt(0, 0));
      p.hp = 1; p.inv = 0;
      hurtPlayer(p, 1, p.x + 5, p.y);
      D.step(120);
      return T.state();
    });
    check('morrer mostra a tela de naufrágio', r.mode === 'dead' && r.menu && r.menu[0] === 'Nova expedição', JSON.stringify({ mode: r.mode, menu: r.menu }));
    if (want('morte')) { await ev(() => { const D = window.__deriva; D.render(); D.render(); }); await shot('g_morte'); }
    const r2 = await ev(() => { const D = window.__deriva; D.step(60); D.tap('Enter'); D.step(5); return T.state(); });
    check('recomeçar cria nova expedição', r2.mode === 'play' && r2.aboard && r2.hp === 6 && !r2.dead, JSON.stringify({ mode: r2.mode, hp: r2.hp }));
  }

  // 8. pausa e volta
  {
    const r = await ev(() => { const D = window.__deriva; D.tap('Escape'); D.step(2); const a = T.state(); D.tap('Escape'); D.step(2); const b = T.state(); return { a: a.mode, b: b.mode }; });
    check('Esc pausa e Esc volta', r.a === 'pause' && r.b === 'play', JSON.stringify(r));
  }

  // 9. desempenho da lógica: 5 minutos simulados navegando
  {
    const r = await ev(() => {
      const D = window.__deriva, G = D.Game;
      G.player.aboard = true; G.seatPlayer(); G.boat.sail = 1;
      const t0 = performance.now();
      D.hold('KeyW', true);
      for (let i = 0; i < 60 * 300; i++) { D.step(1); if (i % 600 === 0) { D.hold('KeyD', true); } if (i % 600 === 120) D.hold('KeyD', false); if (G.player.dead) break; }
      D.hold('KeyW', false); D.hold('KeyD', false);
      const ms = performance.now() - t0;
      return { ms: Math.round(ms), perStep: +(ms / 18000).toFixed(3), islandsLoaded: World.islands.size, parts: D.Particles.list.length, dead: G.player.dead, reason: G.deathReason, dist: Math.round(Math.hypot(G.boat.x - 512, G.boat.y - 512)) };
    });
    check('5 min simulados sem travar (lógica)', r.perStep < 2.5, JSON.stringify(r));
  }

  // 9b. todo começo de expedição tem vento bom para velejar (20 sementes)
  {
    const r = await ev(() => {
      const D = window.__deriva, G = D.Game, out = [];
      let blocked = 0;
      for (let k = 0; k < 20; k++) {
        G.newExpedition(1000 + k * 7919);
        const b = G.boat, W = G.wind, ws = Math.hypot(W.x, W.y);
        out.push(+sailPolar(Math.acos(Math.max(-1, Math.min(1, -(Math.cos(b.ang) * W.x + Math.sin(b.ang) * W.y) / ws)))).toFixed(2));
        let ok = true; for (let d = 0; d <= 200; d += 8) if (terrainAt(b.x + Math.cos(b.ang) * d, b.y + Math.sin(b.ang) * d).h > -4) ok = false;
        if (!ok) blocked++;
      }
      return { min: Math.min(...out), blocked, all: out.join(' ') };
    });
    check('expedição começa com vento bom e caminho livre (20 sementes)', r.min >= 0.6 && r.blocked === 0, JSON.stringify(r));
  }

  // 10. regressões achadas pelo Juiz e pelo RH
  {
    const r = await ev(() => {
      const D = window.__deriva, G = D.Game;
      G.openPause(); D.step(1);
      const i0 = D.HUD.menu.index;
      D.hold('KeyS', true); D.step(3); D.hold('KeyS', false); D.step(10);
      const i1 = D.HUD.menu.index;
      D.hold('ArrowDown', true); D.step(3); D.hold('ArrowDown', false); D.step(10);
      const i2 = D.HUD.menu.index;
      D.tap('Escape'); D.step(2);
      return { i0, i1, i2, mode: G.mode };
    });
    check('menu anda 1 item por toque de tecla', r.i1 === r.i0 + 1 && r.i2 === r.i0 + 2 && r.mode === 'play', JSON.stringify(r));
  }
  {
    const r = await ev(() => {
      const D = window.__deriva, G = D.Game, p = G.player, b = G.boat;
      G.wState = 3; G.wTimer = 1e9; Object.assign(G.weather, { cloud: 1, rain: 1, storm: 1 }); G.windSpd = 38;
      T.landOn(islandAt(0, 0));
      p.aboard = false; b.v = 0; b.vl = 0; b.sail = 0;
      const bx = b.x, by = b.y;
      for (let i = 0; i < 60 * 180; i++) { D.step(1); p.food = 100; p.hp = p.maxHp; p.inv = 1; if (p.dead) break; }
      G.wState = 0; Object.assign(G.weather, { cloud: 0.1, rain: 0, storm: 0 }); G.windSpd = 17;
      return { moved: +Math.hypot(b.x - bx, b.y - by).toFixed(2), dead: p.dead };
    });
    check('barco fica ancorado com você em terra (3 min de tempestade)', r.moved < 3 && !r.dead, JSON.stringify(r));
  }
  {
    const r = await ev(() => {
      const D = window.__deriva, G = D.Game, p = G.player, b = G.boat;
      const info = T.landOn(islandAt(0, 0));
      const a = info.a + Math.PI; b.ang = a; b.v = 0; b.sail = 0; b.turn = 0;
      for (let i = 0; i < 300; i++) { const nx = b.x + Math.cos(a), ny = b.y + Math.sin(a); if (hullPen(nx, ny, a) > 0) break; b.x = nx; b.y = ny; }
      b.x += Math.cos(a) * 3; b.y += Math.sin(a) * 3;
      p.aboard = true; G.seatPlayer();
      const pen0 = hullPen(b.x, b.y, b.ang), x0 = b.x, y0 = b.y;
      D.hold('KeyD', true); D.hold('Space', true); D.step(60 * 6);
      D.hold('KeyD', false); D.hold('Space', false); D.step(60 * 4);
      return { pen0: +pen0.toFixed(2), pen1: +hullPen(b.x, b.y, b.ang).toFixed(2), moved: Math.round(Math.hypot(b.x - x0, b.y - y0)) };
    });
    check('barco encalhado sai virando e remando', r.pen1 === 0 && r.moved > 15, JSON.stringify(r));
  }
  {
    const r = await ev(() => {
      const D = window.__deriva, G = D.Game, p = G.player;
      const isl = T.findIsland(2, 200); if (!isl) return { skip: true };
      T.landOn(isl);
      // procura um ponto sob copa de árvore
      const st = World.island(isl);
      const tree = st.props.find(q => q.def.canopy && !World.blocked(q.x + 8, q.y + 4, 4) && terrainAt(q.x + 8, q.y + 4).h > 2);
      if (!tree) return { skip: true };
      p.x = tree.x + 8; p.y = tree.y + 4; p.aboard = false;
      G.elapsed = (0.95 - 0.32) * DAY_LENGTH; G.tod = 0.95;
      G.wState = 0; Object.assign(G.weather, { cloud: 0.1, rain: 0, storm: 0, fog: 0 });
      G.cam.x = p.x; G.cam.y = p.y - 8;
      const lum = (on) => {
        p.lantern = on; D.render(0);
        const gl = D.Renderer.gl, w = 24, px = new Uint8Array(w * w * 4);
        const R = D.Renderer, k = R.scale * PX, sx = Math.round(R.offset[0] + 240 * k - 12), sy = Math.round(R.ch - (R.offset[1] + (135 + 8) * k + 12));
        gl.readPixels(sx, sy, w, w, gl.RGBA, gl.UNSIGNED_BYTE, px);
        let t = 0; for (let i = 0; i < w * w; i++) t += px[i * 4] * 0.3 + px[i * 4 + 1] * 0.59 + px[i * 4 + 2] * 0.11;
        return +(t / (w * w)).toFixed(1);
      };
      const off = lum(false), on = lum(true);
      p.lantern = false;
      return { off, on };
    });
    check('lanterna ilumina debaixo das árvores à noite', r.skip || r.on > r.off * 1.25 + 4, JSON.stringify(r));
  }
  {
    const r = await ev(() => {
      const D = window.__deriva, G = D.Game;
      const n0 = G.stats.islands;
      World.prune(1e7, 1e7);  // descarta tudo, como se tivesse navegado para longe
      G.player.x = 512; G.player.y = 512; G.islandT = 0; D.step(2);
      return { before: n0, after: G.stats.islands };
    });
    check('ilha revisitada não conta de novo', r.after === r.before, JSON.stringify(r));
  }
  {
    const r = await ev(() => {
      const D = window.__deriva, G = D.Game, p = G.player;
      T.landOn(islandAt(0, 0)); p.food = 0; p.hp = 1; p.inv = 0;
      hurtPlayer(p, 1, p.x + 5, p.y, 'combate');
      D.step(100);
      const reason = G.deathReason;
      // apertar Espaço/E logo que a tela abre não pula o fim da expedição
      D.tap('Space'); D.step(1); D.tap('KeyE'); D.step(1);
      const still = G.mode;
      D.step(60); D.tap('Enter'); D.step(3);
      return { reason, still, after: G.mode };
    });
    check('causa da morte certa e tela de fim não é pulada', r.reason === 'VOCÊ CAIU EM COMBATE' && r.still === 'dead' && r.after === 'play', JSON.stringify(r));
  }

  // ---------- etapa 1.5: náufrago novo, clique, criador, pegadas ----------
  await ev(() => {
    const D = window.__deriva;
    T.toClient = (x, y) => { const G = D.Game, R = D.Renderer, v = G.worldToView(x, y), k = R.scale * PX; return { x: (R.offset[0] + v.x * k) / R.dpr, y: (R.offset[1] + v.y * k) / R.dpr }; };
    T.click = (x, y, hold) => { const c = T.toClient(x, y); D.mouseAt(c.x, c.y); D.tap('Mouse0'); if (hold) D.hold('Mouse0', true); };
    T.clean = () => { Input.down.clear(); Input.pressedRaw.clear(); Input.lastDevice = 'kb'; D.Game.hitStop = 0; };
    T.fresh = (biome) => {
      const G = D.Game; T.clean(); D.HUD.clearMenus(); G.newExpedition(777); D.HUD.hint = null;
      const isl = T.findIsland(biome, 150) || T.findIsland(biome); const info = T.landOn(isl);
      G.islandT = 0; D.step(1);
      G.activeEnemies.length = 0; for (const st of G.nearIslands) st.enemies = [];
      D.step(2); D.render(); info.isl = isl; return info;
    };
  });
  {
    const r = await ev(() => {
      const D = window.__deriva, G = D.Game;
      T.fresh(0); const p = G.player;
      // procura um ponto de chão livre a uns 50 px
      let tgt = null;
      for (let k = 0; k < 64 && !tgt; k++) { const a = k / 64 * Math.PI * 2, R = k % 2 ? 40 : 55, x = p.x + Math.cos(a) * R, y = p.y + Math.sin(a) * R; if (terrainAt(x, y).h > 0.6 && !World.blocked(x, y, 6)) { let ok = true; for (let f = 0.1; f < 1; f += 0.1) if (terrainAt(p.x + (x - p.x) * f, p.y + (y - p.y) * f).h < 0.3 || World.blocked(p.x + (x - p.x) * f, p.y + (y - p.y) * f, 5)) ok = false; if (ok) tgt = { x, y }; } }
      if (!tgt) return { skip: true, aboard: p.aboard, h: terrainAt(p.x, p.y).h };
      const d0 = Math.hypot(tgt.x - p.x, tgt.y - p.y);
      T.click(tgt.x, tgt.y); D.step(1);
      const marker = Naufrago.markers.length;
      D.step(90);
      return { d0, d1: Math.hypot(tgt.x - p.x, tgt.y - p.y), marker, moving: p.moving };
    });
    check('clique no chão anda até lá (com marca no chão)', r.skip || (r.d1 < 4 && r.marker > 0), JSON.stringify(r));
  }
  {
    const r = await ev(() => {
      const D = window.__deriva, G = D.Game;
      T.fresh(0); const p = G.player;
      const isl = World.island(terrainAt(p.x, p.y).island);
      // um rastejador parado a 45 px, num lugar livre
      let spot = null;
      for (let k = 0; k < 32 && !spot; k++) { const a = k / 32 * Math.PI * 2, x = p.x + Math.cos(a) * 45, y = p.y + Math.sin(a) * 45; if (terrainAt(x, y).h > 1 && !World.blocked(x, y, 6)) spot = { x, y }; }
      if (!spot) return { skip: true };
      World.spawnEnemies(isl); isl.enemies.length = 0;
      const e = makeEnemy('crawler', spot.x, spot.y, isl.isl.biome, Math.random); isl.enemies.push(e);
      D.step(1); D.render();
      const act = G.activeEnemies.indexOf(e);
      T.click(e.x, e.y - 1);
      const mw = G.mouseWorld(), dbg = { act, mw: [+(mw.x - e.x).toFixed(1), +(mw.y - e.y).toFixed(1)], mode: G.mode, hs: G.hitStop, inside: Input.mouse.inside, dev: Input.lastDevice, menu: !!D.HUD.menu };
      D.step(1);
      const hover = Click.hover === e, target = !!(Click.target && Click.target.enemy === e);
      let swung = false;
      for (let i = 0; i < 120; i++) { D.step(1); if (p.atkT >= 0) swung = true; if (e.hp < 3) break; }
      return { hover, target, swung, hp: e.hp, dist: Math.round(Math.hypot(e.x - p.x, e.y - p.y)), dbg };
    });
    check('clique no inimigo vai até ele e ataca', r.skip || (r.target && r.swung && r.hp < 3), JSON.stringify(r));
  }
  {
    const r = await ev(() => {
      const D = window.__deriva, G = D.Game;
      T.clean(); D.HUD.clearMenus(); G.newExpedition(778); D.step(2); D.render(); const p = G.player, b = G.boat;
      // ponto de mar aberto a 160 px, de lado para o vento (caminho todo em água funda)
      let tx = 0, ty = 0;
      const clear = a => { for (let d = 0; d <= 170; d += 6) if (heightAt(b.x + Math.cos(a) * d, b.y + Math.sin(a) * d) > -6) return false; return true; };
      for (const da of [0.9, -0.9, 0.6, -0.6, 1.2, -1.2, 0.4, -0.4]) if (clear(b.ang + da)) { tx = b.x + Math.cos(b.ang + da) * 160; ty = b.y + Math.sin(b.ang + da) * 160; break; }
      const a0 = b.ang;
      T.click(tx, ty); D.step(1);
      const course = !!b.course;
      D.step(240);
      const want = Math.atan2(ty - b.y, tx - b.x);
      return { course, sail: +b.sail.toFixed(2), turned: +(b.ang - a0).toFixed(2), err: +Math.abs(((want - b.ang + Math.PI * 3) % (Math.PI * 2)) - Math.PI).toFixed(2), left: !!b.course };
    });
    check('clique na água traça o rumo do barco', r.course && r.sail > 0.5 && Math.abs(r.turned) > 0.3, JSON.stringify(r));
  }
  {
    const r = await ev(() => {
      const D = window.__deriva, G = D.Game;
      const info = T.fresh(0); const p = G.player;
      Naufrago.prints.length = 0;
      D.hold('KeyW', true); D.step(30); D.hold('KeyW', false);
      D.hold('KeyA', true); D.step(30); D.hold('KeyA', false);
      const n = Naufrago.prints.length;
      // uma pegada na beira d'água some quando a água sobe
      const q = { x: info.boat.x, y: info.boat.y, ang: 0, side: 1, kind: 0, a: 1, t: 0, size: 1 };
      for (let f = 0; f <= 1; f += 0.02) { const x = info.p.x + (info.boat.x - info.p.x) * f, y = info.p.y + (info.boat.y - info.p.y) * f, h = heightAt(x, y); if (h > 0.1 && h < 0.35) { q.x = x; q.y = y; break; } }
      Naufrago.prints.push(q);
      let gone = false;
      for (let i = 0; i < 60 * 12 && !gone; i++) { D.step(1); if (Naufrago.prints.indexOf(q) < 0) gone = true; }
      return { n, gone, h: +heightAt(q.x, q.y).toFixed(2) };
    });
    check('pegadas aparecem na areia e a maré apaga', r.n >= 4 && r.gone, JSON.stringify(r));
  }
  {
    const r = await ev(() => {
      const D = window.__deriva, G = D.Game;
      T.fresh(0); const p = G.player;
      p.wet = 0; p.wetLow = 0; p.dirt = 0;
      G.wState = 2; G.wTimer = 1e9; D.step(60 * 20); const wetRain = p.wet; G.wState = 0;
      // anda para o meio da ilha (longe da água, que lava a sujeira)
      const isl = islandAt(Math.floor(p.x / CELL), Math.floor(p.y / CELL)) || T.findIsland(0);
      const dx = isl.cx - p.x, dy = isl.cy - p.y, key = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'KeyD' : 'KeyA') : (dy > 0 ? 'KeyS' : 'KeyW');
      D.hold(key, true); D.step(60 * 3); D.hold(key, false);
      return { wetRain: +wetRain.toFixed(2), dirt: +p.dirt.toFixed(2), type: p.dirtType };
    });
    check('chuva molha a roupa e a areia gruda', r.wetRain > 0.2 && r.dirt > 0.02, JSON.stringify(r));
  }
  {
    const r = await ev(() => {
      const D = window.__deriva, G = D.Game;
      T.fresh(0); const p = G.player;
      p.lantern = true; p.oct = 2; D.step(3);
      const F = G.buildFrame();
      const L = F.lights.find(l => l.pri === 5);
      const lan = F.sprites.find(s => s.def && s.def.name === 'lantern');
      const P = Naufrago.pose(p, G.boat, G.time), m = P.meta.handL;
      return { light: !!L, lan: !!lan, on: lan && lan.def === Sprites.get('lantern', 1), dx: L && +(L.x - (p.x + P.sx * m[0])).toFixed(1), z: L && +(L.z - p.z).toFixed(1) };
    });
    check('lanterna acesa vai na mão e a luz sai dela', r.light && r.lan && r.on && Math.abs(r.dx) < 3 && r.z > 4 && r.z < 16, JSON.stringify(r));
  }
  {
    const r = await ev(() => {
      const D = window.__deriva, G = D.Game;
      T.fresh(0); const p = G.player;
      const seen = new Set();
      for (let o = 0; o < 8; o++) { p.oct = o; const P = Naufrago.pose(p, G.boat, 0); seen.add(P.def.name + (P.flip ? 'f' : '')); }
      // animações: andar, golpe, esquiva, dano, morte e barco têm quadros
      const names = ['walk', 'atk0', 'atk1', 'atk2', 'dodge', 'hurt', 'death', 'helm', 'sail', 'row', 'tired', 'blink'];
      const miss = names.filter(a => !Sprites.count('pc_' + a + '_0'));
      return { dirs: seen.size, miss };
    });
    check('náufrago tem 8 direções e todas as animações', r.dirs === 8 && r.miss.length === 0, JSON.stringify(r));
  }
  {
    const r = await ev(async () => {
      const D = window.__deriva, G = D.Game;
      D.HUD.clearMenus(); G.setupTitle(); D.step(2);
      const items = D.HUD.menu.items.map(i => i.label);
      D.HUD.activate(D.HUD.menu.items[items.indexOf('Náufrago')], 1);
      const m = D.HUD.menu, before = Character.style.hair;
      const it = m.items.find(i => i.label === 'Cabelo'); it.change(1);
      const vis = m.items.find(i => i.label === 'Visual').value();
      D.render();
      const t0 = performance.now();
      D.HUD.activate(m.items.find(i => i.label === 'Pronto'), 1);
      await new Promise(res => setTimeout(res, 120));   // o redesenho roda logo depois de o menu fechar
      const ms = performance.now() - t0;
      const saved = JSON.parse(localStorage.getItem('deriva:naufrago') || 'null');
      D.render();
      return { title: m.title, vis, changed: Character.style.hair !== before, saved: !!(saved && saved.style && saved.style.hair === Character.style.hair), ms: Math.round(ms), back: D.HUD.menu && D.HUD.menu.items[0].label };
    });
    check('criador do náufrago muda, salva e redesenha', r.title === 'NÁUFRAGO' && r.changed && r.saved && r.vis === 'Personalizado', JSON.stringify(r));
  }

  // ---------- 1.5: o que o Juiz e o RH acharam (cada um vira um teste) ----------
  {
    const r = await ev(() => {
      const D = window.__deriva, G = D.Game;
      T.fresh(0); const p = G.player;
      const isl = World.island(terrainAt(p.x, p.y).island);
      let spot = null;
      for (let k = 0; k < 32 && !spot; k++) { const a = k / 32 * Math.PI * 2, x = p.x + Math.cos(a) * 13, y = p.y - 8 + Math.sin(a) * 13; if (terrainAt(x, y).h > 1 && !World.blocked(x, y, 6)) spot = { x, y }; }
      if (!spot) return { skip: true };
      World.spawnEnemies(isl); isl.enemies.length = 0;
      const e = makeEnemy('crawler', spot.x, spot.y, isl.isl.biome, Math.random); e.hp = e.maxHp = 99; isl.enemies.push(e);
      D.step(1); D.render();
      // clique de verdade: o botão fica apertado 6 passos (100 ms)
      const c = T.toClient(e.x, e.y - 1); D.mouseAt(c.x, c.y); D.hold('Mouse0', true);
      let swings = 0, prev = p.atkT;
      const count = () => { if (p.atkT >= 0 && (prev < 0 || p.atkT < prev)) swings++; prev = p.atkT; };
      for (let i = 0; i < 6; i++) { D.step(1); count(); }
      D.hold('Mouse0', false);
      for (let i = 0; i < 70; i++) { D.step(1); count(); }
      const one = swings;
      // segurando (com o cursor em cima dele): o combo continua
      const c2 = T.toClient(e.x, e.y - 1); D.mouseAt(c2.x, c2.y); D.hold('Mouse0', true); swings = 0;
      for (let i = 0; i < 70; i++) { D.step(1); count(); const c3 = T.toClient(e.x, e.y - 1); D.mouseAt(c3.x, c3.y); }
      D.hold('Mouse0', false); D.step(40);
      return { one, held: swings };
    });
    check('um clique no inimigo = um golpe; segurando, o combo continua', r.skip || (r.one === 1 && r.held >= 3), JSON.stringify(r));
  }
  {
    const r = await ev(() => {
      const D = window.__deriva, G = D.Game;
      T.fresh(0); const p = G.player;
      const freeAt = (x, y) => terrainAt(x, y).h > 0.8 && !World.blocked(x, y, 6);
      let a = null, b2 = null;
      for (let k = 0; k < 48 && !b2; k++) {
        const t = k / 48 * Math.PI * 2, x = p.x + Math.cos(t) * 30, y = p.y + Math.sin(t) * 30;
        if (!freeAt(x, y)) continue;
        const x2 = x + Math.cos(t + 1.6) * 26, y2 = y + Math.sin(t + 1.6) * 26;
        if (freeAt(x2, y2)) { a = { x, y }; b2 = { x: x2, y: y2 }; }
      }
      if (!b2) return { skip: true };
      T.click(a.x, a.y, true); D.step(90);
      const d1 = Math.hypot(p.x - a.x, p.y - a.y), still = !!Click.target;
      const c = T.toClient(b2.x, b2.y); D.mouseAt(c.x, c.y); D.step(90);
      const d2 = Math.hypot(p.x - b2.x, p.y - b2.y);
      D.hold('Mouse0', false); D.step(2);
      return { d1: +d1.toFixed(1), still, d2: +d2.toFixed(1) };
    });
    check('segurando o clique, segue o cursor mesmo depois de chegar', r.skip || (r.d1 < 5 && r.still && r.d2 < 5), JSON.stringify(r));
  }
  {
    const r = await ev(() => {
      const D = window.__deriva, G = D.Game;
      T.fresh(0); const p = G.player;
      // uma pedra ou árvore entre o náufrago e o ponto clicado: dá a volta
      const isl = World.island(terrainAt(p.x, p.y).island);
      let pick = null;
      for (const pr of isl.props) {
        if (!pr.def.solid || pr.def.r < 3) continue;
        for (let k = 0; k < 16 && !pick; k++) {
          const a = k / 16 * Math.PI * 2, R = pr.def.r + 14;
          const s0 = { x: pr.x + Math.cos(a) * R, y: pr.y + Math.sin(a) * R }, s1 = { x: pr.x - Math.cos(a) * R, y: pr.y - Math.sin(a) * R };
          const ok = q => { const t = terrainAt(q.x, q.y); return t.h > 1 && t.lava < 0.01 && !World.blocked(q.x, q.y, 6); };
          if (ok(s0) && ok(s1)) pick = { s0, s1, r: pr.def.r };
        }
        if (pick) break;
      }
      if (!pick) return { skip: true };
      p.x = pick.s0.x; p.y = pick.s0.y; G.cam.x = p.x; G.cam.y = p.y - 8; D.step(2); D.render();
      T.click(pick.s1.x, pick.s1.y); D.step(150);
      return { d: +Math.hypot(p.x - pick.s1.x, p.y - pick.s1.y).toFixed(1), r: pick.r };
    });
    check('clique do outro lado de uma pedra ou árvore dá a volta e chega', r.skip || r.d < 5, JSON.stringify(r));
  }
  {
    const r = await ev(() => {
      const D = window.__deriva, G = D.Game;
      T.fresh(3); const p = G.player;
      // ponto de lava com chão firme por perto
      const isl = World.island(terrainAt(p.x, p.y).island).isl;
      let lava = null, safe = null;
      for (let k = 0; k < 4000 && !safe; k++) {
        const x = isl.cx + (Math.random() * 2 - 1) * isl.r, y = isl.cy + (Math.random() * 2 - 1) * isl.r;
        if (terrainAt(x, y).lava < 0.7) continue;
        for (let j = 0; j < 16 && !safe; j++) {
          const a = j / 16 * Math.PI * 2, sx = x + Math.cos(a) * 34, sy = y + Math.sin(a) * 34, t = terrainAt(sx, sy);
          if (t.h > 1 && t.lava < 0.01 && !World.blocked(sx, sy, 6) && farFromLava(sx, sy)) { lava = { x, y }; safe = { x: sx, y: sy }; }
        }
      }
      if (!safe) return { skip: true };
      p.x = safe.x; p.y = safe.y; p.lastSafe = { x: p.x, y: p.y }; p.hp = 6; G.cam.x = p.x; G.cam.y = p.y - 8; D.step(2); D.render();
      T.click(lava.x, lava.y); D.step(240);
      const hpClick = p.hp;
      // pisou na lava: queima 1 coração, cai, levanta no último lugar seguro e não é empurrado de volta
      p.hp = 6; p.inv = 0; const ls = { x: p.lastSafe.x, y: p.lastSafe.y };
      D.mouseAt(-1, -1); Input.mouse.inside = false;
      p.x = lava.x; p.y = lava.y; D.step(1);
      const firstHp = p.hp, down = p.downT > 0, back = +Math.hypot(p.x - ls.x, p.y - ls.y).toFixed(1);
      D.step(80);
      return { hpClick, firstHp, down, back, dead: p.dead, inLava: terrainAt(p.x, p.y).lava > 0.45, kx: +p.kx.toFixed(1) };
    });
    check('clique na lava para na beira; pisar nela queima, derruba e devolve ao lugar seguro', r.skip || (r.hpClick === 6 && r.firstHp === 4 && r.down && r.back < 1 && !r.dead && !r.inLava), JSON.stringify(r));
  }
  {
    const r = await ev(() => {
      const D = window.__deriva, G = D.Game;
      T.clean(); D.HUD.clearMenus(); G.newExpedition(778); D.step(2); D.render(); const p = G.player, b = G.boat;
      // barco em mar aberto a uns 200 px da praia de uma ilha; clique em terra firme logo depois da areia
      const isl = islandAt(0, 0);
      let tgt = null;
      for (let k = 0; k < 24 && !tgt; k++) {
        const a = k / 24 * Math.PI * 2 + 0.2;
        let shore = null;
        for (let r = isl.r * 2; r > 0; r -= 3) if (heightAt(isl.cx + Math.cos(a) * r, isl.cy + Math.sin(a) * r) > 2) { shore = r; break; }
        if (shore == null) continue;
        const bx = isl.cx + Math.cos(a) * (shore + 210), by = isl.cy + Math.sin(a) * (shore + 210);
        let deep = true;
        for (let r = shore + 60; r <= shore + 240; r += 6) if (heightAt(isl.cx + Math.cos(a) * r, isl.cy + Math.sin(a) * r) > -6) deep = false;
        const lx = isl.cx + Math.cos(a) * (shore - 8), ly = isl.cy + Math.sin(a) * (shore - 8);
        if (deep && heightAt(lx, ly) > 1.5 && terrainAt(lx, ly).lava < 0.01) { tgt = { x: lx, y: ly, d: 218 }; b.x = bx; b.y = by; b.ang = a + Math.PI / 2; b.v = 0; b.sail = 0; G.seatPlayer(); }
      }
      if (!tgt) return { skip: true };
      G.cam.x = (b.x + tgt.x) / 2; G.cam.y = (b.y + tgt.y) / 2; D.step(1); D.render();
      T.click(tgt.x, tgt.y); D.step(1);
      const course = !!b.course;
      let landed = false, maxV = 0;
      for (let i = 0; i < 60 * 40 && !landed; i++) { D.step(1); maxV = Math.max(maxV, Math.abs(b.v)); if (!p.aboard) landed = true; G.cam.x = b.x; G.cam.y = b.y; }
      for (let i = 0; i < 60 * 6; i++) D.step(1);
      return { d: Math.round(tgt.d), course, landed, hull: +b.hull.toFixed(1), maxV: +maxV.toFixed(1), walk: +Math.hypot(p.x - tgt.x, p.y - tgt.y).toFixed(1) };
    });
    check('clique na terra longe: navega até a beira, não bate o casco e desembarca', r.skip || (r.course && r.landed && r.hull >= 99.9), JSON.stringify(r));
  }
  {
    const r = await ev(() => {
      const D = window.__deriva, G = D.Game;
      // rumo bem contra o vento: bordeja e chega (ou termina), nunca fica parado batendo a vela
      let out = null;
      for (const seed of [778, 779, 780]) {
        T.clean(); D.HUD.clearMenus(); G.newExpedition(seed); D.step(2); const b = G.boat, W = G.wind;
        const sea = T.openSea(330); if (!sea) continue;
        b.x = sea.x; b.y = sea.y; b.v = 0; b.sail = 0;
        const up = Math.atan2(-W.y, -W.x);
        b.ang = up + Math.PI / 2; G.seatPlayer();
        const tx = b.x + Math.cos(up) * 220, ty = b.y + Math.sin(up) * 220;
        G.cam.x = b.x; G.cam.y = b.y; D.step(1); D.render();
        const d0 = Math.hypot(tx - b.x, ty - b.y);
        b.course = { x: tx, y: ty };
        let tacks = 0, lastTack = 0;
        for (let i = 0; i < 60 * 60 && b.course; i++) { D.step(1); if (b.course && b.course.tack && b.course.tack !== lastTack) { tacks++; lastTack = b.course.tack; } }
        out = { seed, d0: Math.round(d0), d1: Math.round(Math.hypot(tx - b.x, ty - b.y)), ended: !b.course, tacks, hull: b.hull };
        break;
      }
      return out || { skip: true };
    });
    check('rumo contra o vento bordeja e chega perto', r.skip || (r.ended && r.d1 < 60 && r.tacks >= 2 && r.hull >= 99.9), JSON.stringify(r));
  }
  {
    const r = await ev(() => {
      const D = window.__deriva, G = D.Game;
      T.clean(); D.HUD.clearMenus(); G.newExpedition(778); D.step(2); const b = G.boat, W = G.wind;
      const res = [];
      // vento pelos dois lados: a vela sempre vai para o lado para onde o vento sopra
      for (const off of [Math.PI / 2, -Math.PI / 2]) {
        b.ang = Math.atan2(W.y, W.x) + off; b.boom = 0; b.sail = 1;
        D.hold('KeyW', true); D.step(90); D.hold('KeyW', false);
        const hx = Math.cos(b.ang), hy = Math.sin(b.ang);
        const bx = -Math.cos(b.ang + b.boom), by = -Math.sin(b.ang + b.boom);   // retranca aponta para trás, girada
        res.push(Math.sign(hx * by - hy * bx) === Math.sign(hx * W.y - hy * W.x));
      }
      return { ok: res };
    });
    check('vela fica do lado para onde o vento sopra', r.ok.every(Boolean), JSON.stringify(r));
  }
  {
    const r = await ev(() => {
      // corpo deitado (morte, queda) tem altura de corpo, não uma tira de 1 ou 2 pixels
      const out = [];
      for (const f of [2, 3]) {
        const def = Sprites.get('pc_death_0', f), A = Sprites.A, S = Sprites.size;
        let minY = 1e9, maxY = -1;
        for (let y = 0; y < def.h; y++) for (let x = 0; x < def.w; x++) if (A[((def.y + y) * S + def.x + x) * 4 + 3]) { minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
        out.push(+((maxY - minY + 1) / Sprites.K).toFixed(1));
      }
      return { tall: out };
    });
    check('corpo deitado tem volume (não fica achatado)', r.tall.every(h => h >= 5), JSON.stringify(r));
  }
  {
    const r = await ev(async () => {
      const D = window.__deriva, G = D.Game;
      D.HUD.clearMenus(); G.setupTitle(); D.step(2);
      const items = D.HUD.menu.items.map(i => i.label);
      D.HUD.activate(D.HUD.menu.items[items.indexOf('Náufrago')], 1);
      const m = D.HUD.menu, before = JSON.stringify(Character.style);
      m.items.find(i => i.label === 'Pele').change(1);
      // sem colete, a cor do colete fica apagada
      const vest = m.items.find(i => i.label === 'Colete'), vc = m.items.find(i => i.label === 'Cor do colete');
      for (let i = 0; i < 3 && vest.value() !== 'Sem colete'; i++) vest.change(1);
      const off = vc.disabled;
      D.tap('Escape'); D.step(1);
      await new Promise(res => setTimeout(res, 120));
      return { off, same: JSON.stringify(Character.style) === before, menu: D.HUD.menu ? D.HUD.menu.items.map(i => i.label).join('|') : '' };
    });
    check('criador: Esc sai sem mudar e a cor do colete apaga sem colete', r.off && r.same && r.menu.split('|').includes('Nova expedição'), JSON.stringify(r));
  }

  // ---------- raças: desenho, vantagem e ponto fraco de cada uma, criador ----------
  if (want('racas')) {
    const r = await ev(() => {
      const keep = Object.assign({}, Character.style), out = [];
      let worst = 0;
      for (let ri = 0; ri < CH.races.length; ri++) {
        const st = Object.assign({}, keep, { race: ri, hat: CH.races[ri].hat ? 2 : 0 });
        const t0 = performance.now();
        Character.rebuild(st);
        worst = Math.max(worst, performance.now() - t0);
        // quadros com pixels de verdade (parado, esquiva, deitado), dentro da região do atlas
        let empty = 0;
        for (const nm of ['pc_idle_0', 'pc_dodge_2', 'pc_death_4', 'pc_walk_2', 'pc_helm_1']) {
          const d = Sprites.get(nm, 1 % Sprites.count(nm)), S = Sprites.size;
          let n = 0;
          for (let y = 0; y < d.h; y++) for (let x = 0; x < d.w; x++) if (Sprites.A[((d.y + y) * S + d.x + x) * 4 + 3]) n++;
          if (n < 40) empty++;
        }
        out.push(CH.races[ri].id + (empty ? ':vazio' + empty : ''));
      }
      Character.rebuild(keep);
      return { out, worst: Math.round(worst) };
    });
    check('as 11 raças desenham todos os quadros', r.out.every(s => s.indexOf(':') < 0) && r.out.length === 11, JSON.stringify(r));
  }
  if (want('racas')) {
    const r = await ev(() => {
      const D = window.__deriva, G = D.Game;
      D.HUD.clearMenus(); G.newExpedition(4242); D.step(2); D.render();
      const p = G.player, isl = T.findIsland(0, 90) || T.findIsland(2, 90);
      T.landOn(isl);
      for (const st of G.nearIslands) st.enemies = [];
      const set = id => { p.race = id; const R = raceRules(p); p.maxHp = R.maxHp || 6; p.hp = p.maxHp; p.shield = false; p.shieldT = 0; p.livesLeft = R.lives || 0; p.burnT = 0; p.dead = false; p.inv = 0; p.kx = p.ky = 0; p.downT = 0; p.wet = 0; p.clickMv = null; p.atkT = -1; p.dodgeT = 0; };
      const home = { x: p.x, y: p.y };
      const res = {};
      // velocidade: humano x goblin andando 0,5 s na mesma reta
      const inl = Math.atan2(isl.cy - home.y, isl.cx - home.x);   // para dentro da ilha (sem água no caminho)
      const walk = id => { set(id); p.x = home.x; p.y = home.y; p.inv = 99; Input.move = { x: Math.cos(inl), y: Math.sin(inl) }; for (let i = 0; i < 30; i++) updatePlayer(p, 1 / 60); Input.move = { x: 0, y: 0 }; const d = Math.hypot(p.x - home.x, p.y - home.y); p.x = home.x; p.y = home.y; return d; };
      res.goblin = +(walk('goblin') / walk('humano')).toFixed(2);
      // fatores de velocidade (chuva, noite, molhado)
      set('alado'); G.weather.rain = 1; res.aladoChuva = +raceSpeed(p).toFixed(2); G.weather.rain = 0;
      set('sapo'); const n0 = G.env.night; G.env.night = 1; res.sapoNoite = +raceSpeed(p).toFixed(2); G.env.night = n0;
      set('automato'); p.wet = 1; res.automatoMolhado = +raceSpeed(p).toFixed(2); p.wet = 0;
      // fome em 60 s parado em terra
      const food = id => { set(id); p.x = home.x; p.y = home.y; p.food = 100; p.foodT = 0; p.inv = 99; for (let i = 0; i < 3600; i++) updatePlayer(p, 1 / 60); return 100 - p.food; };
      res.fome = { humano: food('humano'), esqueleto: food('esqueleto'), tubarao: food('tubarao') };
      { const keepS = Character.style;
        Character.style = Object.assign({}, keepS, { race: 1 }); applyRace(p); res.esqueletoVida = p.maxHp;
        Character.style = Object.assign({}, keepS, { race: 9 }); applyRace(p); res.automatoComeca = p.shield;
        Character.style = Object.assign({}, keepS, { race: 10 }); applyRace(p); res.gatoComeca = p.livesLeft;
        Character.style = keepS; }
      // dano: golpe final do goblin, tubarão na água rasa
      const realHit = window.hitEnemy; let got = 0;
      window.hitEnemy = (e, dmg) => { got = dmg; };
      const fake = { x: p.x + 8, y: p.y - 7, r: 6, kind: 'crawler', dead: false };
      G.activeEnemies.length = 0; G.activeEnemies.push(fake);
      const swing = (id, combo, wading) => { set(id); p.aim = Math.atan2(fake.y - 2 - (p.y - 9), fake.x - p.x); p.combo = combo; p.hitSet = new Set(); p.wading = !!wading; got = 0; swingHits(p); return got; };
      res.dano = { humanoFinal: swing('humano', 2), goblinFinal: swing('goblin', 2), tubaraoRaso: swing('tubarao', 0, true), humanoRaso: swing('humano', 0, true) };
      // goblin: braço curto (inimigo a 25: o humano alcança, o goblin não)
      fake.x = playerCenter(p).x + 25; fake.y = playerCenter(p).y + 2;
      res.dano.humanoLonge = swing('humano', 0); res.dano.goblinLonge = swing('goblin', 0);
      window.hitEnemy = realHit; G.activeEnemies.length = 0; p.wading = false;
      // polvo: combo mais rápido e empurrão em dobro
      set('polvo'); startSwing(p, 0); res.polvoGolpe = +p.atkDur.toFixed(3); p.atkT = -1;
      set('polvo'); hurtPlayer(p, 1, p.x - 10, p.y); res.polvoEmpurrao = Math.round(Math.hypot(p.kx, p.ky));
      set('humano'); hurtPlayer(p, 1, p.x - 10, p.y); res.humanoEmpurrao = Math.round(Math.hypot(p.kx, p.ky));
      // autômato: escudo pronto em 12 s segura um golpe
      set('automato'); p.inv = 0; for (let i = 0; i < 60 * 12.2; i++) { updatePlayer(p, 1 / 60); p.inv = 99; } p.inv = 0;
      const ready = p.shield, hp0 = p.hp; hurtPlayer(p, 1, p.x - 10, p.y);
      res.escudo = { ready, segurou: p.hp === hp0, gastou: !p.shield };
      // gato: volta uma vez com 1 coração; na segunda, cai de vez
      set('gato'); p.hp = 1; p.inv = 0; hurtPlayer(p, 2, p.x - 10, p.y); const vivo = !p.dead && p.hp === 2;
      p.inv = 0; p.downT = 0; hurtPlayer(p, 2, p.x - 10, p.y); res.gato = { voltou: vivo, segunda: p.dead };
      set('humano'); p.dead = false; p.hp = 6; G.deathReason = '';
      res.cogumeloLuz = (() => { set('cogumelo'); const ground = [], lights = [], cas = []; Naufrago.emit(p, G.boat, ground, lights, cas, G.time); return lights.some(l => l.r === 74 && l.c[1] > l.c[0]); })();
      set('humano');
      return res;
    });
    check('raça: goblin 12% mais rápido', Math.abs(r.goblin - 1.12) < 0.03, JSON.stringify({ goblin: r.goblin }));
    check('raça: chuva no alado, noite no sapo e molhado no autômato deixam mais lento', r.aladoChuva === 0.8 && r.sapoNoite === 0.8 && r.automatoMolhado === 0.75, JSON.stringify({ a: r.aladoChuva, s: r.sapoNoite, m: r.automatoMolhado }));
    check('raça: fome do esqueleto na metade e do tubarão 40% maior em terra', r.fome.esqueleto <= r.fome.humano / 2 + 1 && r.fome.tubarao >= Math.floor(r.fome.humano * 1.4) - 1 && r.esqueletoVida === 4, JSON.stringify({ fome: r.fome, vida: r.esqueletoVida }));
    check('raça: goblin alcança 25% menos e tubarão bate +1 na água rasa', r.dano.humanoFinal === 2 && r.dano.goblinFinal === 2 && r.dano.humanoLonge === 1 && r.dano.goblinLonge === 0 && r.dano.tubaraoRaso === 2 && r.dano.humanoRaso === 1, JSON.stringify(r.dano));
    check('raça: polvo golpeia 25% mais rápido e é empurrado o dobro', Math.abs(0.28 / r.polvoGolpe - 1.25) < 0.01 && r.polvoEmpurrao === 2 * r.humanoEmpurrao, JSON.stringify({ g: r.polvoGolpe, e: r.polvoEmpurrao, h: r.humanoEmpurrao }));
    check('raça: autômato já começa com escudo e o gato com a vida extra', r.automatoComeca === true && r.gatoComeca === 1, JSON.stringify({ a: r.automatoComeca, g: r.gatoComeca }));
    check('raça: escudo do autômato fica pronto em 12 s e segura um golpe', r.escudo.ready && r.escudo.segurou && r.escudo.gastou, JSON.stringify(r.escudo));
    check('raça: gato volta uma vez com 1 coração', r.gato.voltou && r.gato.segunda, JSON.stringify(r.gato));
    check('raça: gente-cogumelo tem luz própria', r.cogumeloLuz, String(r.cogumeloLuz));
  }
  if (want('racas')) {
    const r = await ev(() => {
      const D = window.__deriva, G = D.Game, p = G.player, res = {};
      const set = id => { p.race = id; const R = raceRules(p); p.maxHp = R.maxHp || 6; p.hp = p.maxHp; p.dead = false; p.inv = 0; p.kx = p.ky = 0; p.downT = 0; p.burnT = 0; p.dodgeT = 0; p.dodgeCd = 0; p.atkT = -1; p.clickMv = null; p.wet = 0; };
      for (const st of G.nearIslands) st.enemies = [];
      // água rasa perto da praia (para tubarão, gato e brasa)
      const isl = T.findIsland(0, 90) || T.findIsland(2, 90), b = T.landOn(isl);
      let wade = null;
      for (let u = 0; u <= 1 && !wade; u += 0.02) { const x = b.p.x + (b.boat.x - b.p.x) * u, y = b.p.y + (b.boat.y - b.p.y) * u, h = terrainAt(x, y).h; if (h < -1.2 && h > -3.2) wade = { x, y }; }
      res.temRaso = !!wade;
      if (wade) {
        const dir = { x: -(b.boat.y - b.p.y), y: b.boat.x - b.p.x }, dl = Math.hypot(dir.x, dir.y);
        const vel = id => { set(id); p.aboard = false; p.x = wade.x; p.y = wade.y; p.inv = 99; p.kx = p.ky = 0; const x0 = p.x, y0 = p.y; Input.move = { x: dir.x / dl, y: dir.y / dl }; updatePlayer(p, 1 / 60); Input.move = { x: 0, y: 0 }; const d = Math.hypot(p.x - x0, p.y - y0) * 60; p.x = x0; p.y = y0; return d; };
        res.raso = { humano: Math.round(vel('humano')), tubarao: Math.round(vel('tubarao')), gato: Math.round(vel('gato')) };
        // brasa: 3 s na água rasa tiram meio coração
        set('brasa'); p.x = wade.x; p.y = wade.y; const hp0 = p.hp;
        for (let i = 0; i < 60 * 3.2; i++) { updatePlayer(p, 1 / 60); p.x = wade.x; p.y = wade.y; }
        res.brasaAgua = hp0 - p.hp;
        // a queima não empurra; com invencibilidade espera e queima logo depois; no barco o calor volta aos poucos
        set('brasa'); p.x = wade.x; p.y = wade.y; p.burnT = 2.99; updatePlayer(p, 1 / 60);
        const q1 = { queimou: p.hp === p.maxHp - 1, empurrao: Math.round(Math.hypot(p.kx, p.ky)), zerou: p.burnT < 0.1 };
        set('brasa'); p.x = wade.x; p.y = wade.y; p.burnT = 2.99; p.inv = 0.4; updatePlayer(p, 1 / 60);
        const guardou = p.burnT >= 3 && p.hp === p.maxHp;
        for (let i = 0; i < 30; i++) { updatePlayer(p, 1 / 60); p.x = wade.x; p.y = wade.y; }
        const depois = p.hp === p.maxHp - 1;
        set('brasa'); p.aboard = true; p.burnT = 2.5; for (let i = 0; i < 60; i++) updatePlayer(p, 1 / 60); const seca = +p.burnT.toFixed(2); p.aboard = false;
        res.brasaQueima = Object.assign(q1, { guardou, depois, seca });
        // tubarão: na água rasa a fome é a normal (a de terra é 40% maior)
        const foodAt = (id, pos) => { set(id); p.aboard = false; p.food = 100; p.foodT = 0; p.inv = 99; for (let i = 0; i < 3600; i++) { updatePlayer(p, 1 / 60); p.x = pos.x; p.y = pos.y; } return 100 - p.food; };
        res.fomeAgua = { tubarao: foodAt('tubarao', wade), humano: foodAt('humano', wade) };
      }
      // brasa na lava: não queima nem volta; humano queima
      const vol = T.findIsland(3, 60);
      let lava = null;
      if (vol) for (let r = 0; r < vol.r && !lava; r += 2) for (let a = 0; a < 24 && !lava; a++) { const x = vol.cx + Math.cos(a / 24 * 6.283) * r, y = vol.cy + Math.sin(a / 24 * 6.283) * r; if (terrainAt(x, y).lava > 0.7 && terrainAt(x, y).h > -4) lava = { x, y }; }
      res.temLava = !!lava;
      if (lava) {
        const onLava = id => { set(id); p.aboard = false; p.x = lava.x; p.y = lava.y; p.lastSafe = { x: lava.x + 300, y: lava.y }; const hp0 = p.hp; updatePlayer(p, 1 / 60); return { dano: hp0 - p.hp, voltou: Math.hypot(p.x - lava.x, p.y - lava.y) > 50 }; };
        res.lava = { brasa: onLava('brasa'), humano: onLava('humano') };
        set('brasa'); res.cliqueLava = Click.free(lava.x, lava.y);
        set('humano'); res.cliqueLavaHumano = Click.free(lava.x, lava.y);
      }
      // alado: a esquiva vai 60% mais longe (mar aberto não serve; mede só a velocidade da esquiva)
      const dodge = id => { set(id); T.landOn(isl); p.inv = 99; const x0 = p.x, y0 = p.y; p.aim = Math.atan2(isl.cy - p.y, isl.cx - p.x); Input.pressedRaw.add('Space'); Input.poll(); Input.move = { x: 0, y: 0 }; updatePlayer(p, 1 / 60); const v = Math.hypot(p.x - x0, p.y - y0) * 60; return v; };
      res.esquiva = { humano: Math.round(dodge('humano')), alado: Math.round(dodge('alado')) };
      // goblin: esquiva recarrega em 0,42 s (a esquiva dura 0,3 s: sempre sobra uma brecha)
      set('goblin'); Input.pressedRaw.add('Space'); Input.poll(); Input.move = { x: 0, y: 0 }; updatePlayer(p, 1 / 60); res.goblinRecarga = +p.dodgeCd.toFixed(2);
      // sapo: pega fruta a 25 de distância; humano não
      const fruit = id => {
        set(id); T.landOn(isl); p.food = 50; D.step(1);
        const st = G.nearIslands.find(s => s.isl === isl) || G.nearIslands[0];
        st.fruits.push({ id: 'teste' + id + Math.random(), x: p.x + 25, y: p.y, v: 0, z: 0, bob: 0, pop: 0 });
        D.step(1); return p.food > 50;
      };
      res.fruta = { sapo: fruit('sapo'), humano: fruit('humano') };
      { const keepDown = p.downT; set('sapo'); T.landOn(isl); p.food = 50; p.downT = 0.5; D.step(1);
        const st = G.nearIslands.find(s => s.isl === isl) || G.nearIslands[0];
        st.fruits.push({ id: 'testeCaido' + Math.random(), x: p.x + 25, y: p.y, v: 0, z: 0, bob: 0, pop: 0 });
        D.step(1); res.fruta.sapoCaido = p.food > 50; p.downT = keepDown; }
      // linha de visão: uma árvore ou pedra no meio corta a língua
      { let sol = null; World.forSolids(isl.cx, isl.cy, isl.r, q => { if (!sol && q.def.r >= 2) sol = q; });
        res.fruta.temSolido = !!sol;
        if (sol) {
          res.fruta.atravessa = G.clearLine(sol.x - sol.def.r - 14, sol.y, sol.x + sol.def.r + 14, sol.y);
          // perto dela, pelo menos um caminho curto sem nada no meio
          let livre = false;
          for (let k = 0; k < 8 && !livre; k++) { const a = k * Math.PI / 4, x0 = sol.x + Math.cos(a) * (sol.def.r + 10), y0 = sol.y + Math.sin(a) * (sol.def.r + 10); livre = G.clearLine(x0, y0, x0 + Math.cos(a + Math.PI / 2) * 16, y0 + Math.sin(a + Math.PI / 2) * 16); }
          res.fruta.livre = livre;
        } }
      // rabo do gato: de lado ele sai para trás e sobe
      { const keepS = Object.assign({}, Character.style); Character.rebuild(Object.assign({}, keepS, { race: 10, skin: 0 }));   // quadros do gato (o ponto do rabo vem deles)
        set('gato'); T.landOn(isl); Input.mouse.inside = false; p.aim = 0; p.oct = 0; p.moving = false; D.step(60); p.aim = 0; p.oct = 0; D.step(30);
        const ch = p.ctail || [], tip = ch[ch.length - 1] || { x: p.x, h: 0 }, root = ch[0] || { x: p.x, h: 0 };
        res.rabo = { n: ch.length, oct: p.oct, atras: +Math.max(...ch.map(q => p.x - q.x)).toFixed(1), sobe: +(tip.h - root.h).toFixed(1) };
        Character.rebuild(keepS); }
      set('humano'); T.landOn(isl);
      return res;
    });
    check('raça: na água rasa o tubarão anda normal e o gato atola', r.temRaso && r.raso.tubarao > r.raso.humano * 1.7 && r.raso.gato < r.raso.humano * 0.65, JSON.stringify(r.raso || r));
    check('raça: filho da brasa perde meio coração a cada 3 s na água rasa', r.temRaso && r.brasaAgua === 1, String(r.brasaAgua));
    check('raça: filho da brasa pisa na lava sem queimar (e o clique deixa ir)', r.temLava && r.lava.brasa.dano === 0 && !r.lava.brasa.voltou && r.lava.humano.dano > 0 && r.cliqueLava && !r.cliqueLavaHumano, JSON.stringify({ lava: r.lava, c: r.cliqueLava, ch: r.cliqueLavaHumano }));
    check('raça: alado plana 60% mais longe e goblin esquiva de novo em 0,42 s (com brecha)', Math.abs(r.esquiva.alado / r.esquiva.humano - 1.6) < 0.05 && r.goblinRecarga === 0.42, JSON.stringify({ e: r.esquiva, g: r.goblinRecarga }));
    check('raça: a língua do sapo pega fruta de longe, mas não caído nem através de árvore', r.fruta.sapo && !r.fruta.humano && !r.fruta.sapoCaido && r.fruta.temSolido && r.fruta.atravessa === false && r.fruta.livre === true, JSON.stringify(r.fruta));
    check('raça: queima da brasa não empurra, espera a invencibilidade e esfria no barco', r.temRaso && r.brasaQueima.queimou && r.brasaQueima.empurrao === 0 && r.brasaQueima.zerou && r.brasaQueima.guardou && r.brasaQueima.depois && r.brasaQueima.seca <= 2.05, JSON.stringify(r.brasaQueima || r));
    check('raça: fome do tubarão na água rasa é a normal', r.temRaso && Math.abs(r.fomeAgua.tubarao - r.fomeAgua.humano) <= 1, JSON.stringify(r.fomeAgua || r));
    check('raça: rabo do gato sai para trás e sobe (de lado)', r.rabo.n === 7 && r.rabo.atras >= 3.5 && r.rabo.sobe >= 3.5, JSON.stringify(r.rabo));
  }
  if (want('racas')) {
    const r = await ev(async () => {
      const D = window.__deriva, G = D.Game;
      const keep = Object.assign({}, Character.style);
      D.HUD.clearMenus(); G.setupTitle(); D.step(2);
      const items = D.HUD.menu.items.map(i => i.label);
      D.HUD.activate(D.HUD.menu.items[items.indexOf('Náufrago')], 1);
      const m = D.HUD.menu, by = l => m.items.find(i => i.label === l);
      const race = by('Raça');
      while (race.value() !== 'Esqueleto') race.change(1);
      const off = { cabelo: by('Cabelo').disabled, barba: by('Barba').disabled, pele: !!by('Osso') };
      D.render();
      by('A cada expedição').change(1);
      D.HUD.activate(by('Pronto'), 1);
      await new Promise(res => setTimeout(res, 150));
      const saved = JSON.parse(localStorage.getItem('deriva:naufrago') || 'null');
      const titulo = G.player.race;   // o náufrago da tela de título já virou a raça nova
      // voltar ao título não sorteia (só Nova expedição sorteia)
      G.setupTitle(); D.step(2); const naoSorteou = Character.style.race === 1;
      // nova expedição: sorteia outra raça, avisa e o náufrago já sai com ela
      D.HUD.clearMenus(); G.newExpedition(777); D.step(2); D.render();
      const R = CH.races[Character.style.race], t0 = D.HUD.toasts[0] || {};
      const after = { race: Character.style.race, id: R.id, player: G.player.race, toast: t0.title || '', linhas: Array.isArray(t0.sub) && t0.sub.length === 2 && t0.sub[0] === '+ ' + R.good.join(' ') && t0.sub[1] === '- ' + R.bad.join(' ') };
      Character.save(keep); Character.rebuild(keep); G.player.race = raceOf(keep).id;
      // chapéu de palha: no goblin (menor) a aba fica na cabeça, como no humano (não flutua)
      const top = st => { const im = drawCharFrame(st, 'idle', 0, 0).img; for (let y = 0; y < im.h; y++) for (let x = 0; x < im.w; x++) if (im.A[(y * im.w + x) * 4 + 3]) return y; return -1; };
      const aba = race => { const base = Object.assign({}, CH.presets[0], { race }); return top(Object.assign({}, base, { hat: 2 })) - top(Object.assign({}, base, { hat: 1 })); };
      const chapeu = { humano: aba(0), goblin: aba(2) };
      return { off, saved: saved && saved.style, after, titulo, naoSorteou, chapeu };
    });
    check('criador: escolhe a raça e apaga o que ela não usa', r.off.cabelo && r.off.barba && r.off.pele, JSON.stringify(r.off));
    check('criador: "sortear raça a cada expedição" sorteia só na nova expedição e avisa com o texto inteiro', r.saved && r.saved.race === 1 && r.saved.raceMode === 1 && r.naoSorteou && r.after.race !== 1 && r.after.player === r.after.id && /Raça sorteada/.test(r.after.toast) && r.after.linhas, JSON.stringify({ s: r.saved && [r.saved.race, r.saved.raceMode], t: r.naoSorteou, a: r.after }));
    check('criador: Pronto já troca a raça do náufrago da tela de título', r.titulo === 'esqueleto', String(r.titulo));
    check('raça: chapéu de palha do goblin fica na cabeça (aba não flutua)', Math.abs(r.chapeu.goblin - r.chapeu.humano) <= 2, JSON.stringify(r.chapeu));
  }

  // ---------- salvar e sair ----------
  if (want('salvar')) {
    const r = await ev(() => {
      const D = window.__deriva, G = D.Game, S = D.Save;
      S.clear(); S.clear(2); S.clear(3);
      D.HUD.clearMenus(); G.newExpedition(424242); D.step(5);
      const isl = T.findIsland(2) || T.findIsland(0); T.landOn(isl); D.step(40);   // dá tempo de descobrir a ilha antes de salvar
      const p = G.player;
      p.hp = 3; p.food = 61; p.lantern = true; G.elapsed += 150; G.stats.kills = 4;
      World.collected.add('teste:fruta'); D.step(2);
      const antes = { seed: WORLD_SEED, x: p.x, y: p.y, hp: p.hp, food: p.food, aboard: p.aboard, lantern: p.lantern, day: G.day(), kills: G.stats.kills, islands: G.stats.islands, visited: World.visited.size };
      // Pausa > Salvar e sair
      G.openPause();
      const itens = D.HUD.menu.items.map(i => i.label);
      D.HUD.menu.items.find(i => i.label === 'Salvar e sair').action(); D.step(2);
      const noTitulo = G.mode === 'title';
      const primeiro = D.HUD.menu && D.HUD.menu.items[0].label;
      // continuar: mesma semente, mesmo lugar, mesma vida, mesmo dia, frutas pegas e ilhas achadas
      D.HUD.menu.items[0].action(); D.step(2);
      const q = G.player;
      const depois = { seed: WORLD_SEED, x: q.x, y: q.y, hp: q.hp, food: q.food, aboard: q.aboard, lantern: q.lantern, day: G.day(), kills: G.stats.kills, islands: G.stats.islands, visited: World.visited.size };
      const fruta = World.collected.has('teste:fruta');
      // salvamento automático a cada 2 minutos
      S.clear(); S.autoT = 119.95; D.step(6); const auto = S.has();
      // nova expedição com salvamento: pergunta antes de apagar
      G.setupTitle(); D.step(1);
      D.HUD.menu.items.find(i => i.label === 'Nova expedição').action();
      D.HUD.menu.items[0].action();   // Sozinho
      const pergunta = D.HUD.menu && D.HUD.menu.title === 'NOVA EXPEDIÇÃO' && D.HUD.menu.items[0].label === 'Começar outra';
      D.HUD.menu.items[1].action();   // Voltar
      const aindaSalvo = S.has();
      // morrer apaga o salvamento (recomeça do zero)
      D.HUD.menu.items[0].action(); D.step(2);
      const P = G.player; P.inv = 0; P.hp = 1; hurtPlayer(P, 2, P.x + 5, P.y, 'combate'); D.step(2);
      const apagou = !S.has();
      // desistir: confirma e não deixa salvamento
      D.HUD.clearMenus(); G.newExpedition(99); D.step(2); S.write(G, 'auto');
      G.openPause(); D.HUD.menu.items.find(i => i.label === 'Desistir da expedição').action();
      D.HUD.menu.items[0].action(); D.step(1);
      const desistiu = !S.has() && G.mode === 'title';
      return { itens, noTitulo, primeiro, antes, depois, fruta, auto, pergunta, aindaSalvo, apagou, desistiu };
    });
    const a = r.antes, d = r.depois;
    check('salvar: pausa tem Salvar e sair e Desistir da expedição', r.itens.includes('Salvar e sair') && r.itens.includes('Desistir da expedição'), r.itens.join(' | '));
    check('salvar: Salvar e sair volta ao menu com Continuar expedição em primeiro', r.noTitulo && r.primeiro === 'Continuar expedição', String(r.primeiro));
    check('salvar: continuar traz a mesma semente, lugar, vida, comida, lanterna, dia e contagens',
      d.seed === a.seed && Math.hypot(d.x - a.x, d.y - a.y) < 0.01 && d.hp === a.hp && d.food === a.food && d.aboard === a.aboard && d.lantern === a.lantern && d.day === a.day && d.kills === a.kills && d.islands === a.islands && d.visited === a.visited && r.fruta,
      JSON.stringify({ a, d, fruta: r.fruta }));
    check('salvar: salvamento automático a cada 2 minutos', r.auto, String(r.auto));
    check('salvar: nova expedição pergunta antes de apagar a salva', r.pergunta && r.aindaSalvo, JSON.stringify({ pergunta: r.pergunta, aindaSalvo: r.aindaSalvo }));
    check('salvar: morrer apaga o salvamento (recomeça do zero)', r.apagou, String(r.apagou));
    check('salvar: desistir confirma e não deixa salvamento', r.desistiu, String(r.desistiu));
  }

  // ---------- gráficos, opções e extras (entrega 1) ----------
  if (want('graficos')) {
    // utilidades: imagem pronta do jogo (sem HUD) e brilho médio de um retângulo da vista
    await ev(() => {
      window.T.view = () => { const v = window.__deriva.Renderer.readView(); return v; };
      window.T.lum = (v, x0, y0, w, h) => {
        const K = PX; let s = 0, n = 0;
        for (let y = Math.round(y0 * K); y < Math.round((y0 + h) * K); y++) for (let x = Math.round(x0 * K); x < Math.round((x0 + w) * K); x++) {
          const i = ((v.h - 1 - y) * v.w + x) * 4; s += v.data[i] * 0.299 + v.data[i + 1] * 0.587 + v.data[i + 2] * 0.114; n++;
        }
        return s / Math.max(1, n);
      };
      window.T.diff = (a, b, x0, y0, w, h) => {
        const K = PX; let s = 0, n = 0;
        for (let y = Math.round(y0 * K); y < Math.round((y0 + h) * K); y++) for (let x = Math.round(x0 * K); x < Math.round((x0 + w) * K); x++) {
          const i = ((a.h - 1 - y) * a.w + x) * 4; s += Math.abs(a.data[i] - b.data[i]) + Math.abs(a.data[i + 1] - b.data[i + 1]) + Math.abs(a.data[i + 2] - b.data[i + 2]); n++;
        }
        return s / Math.max(1, n) / 3;
      };
      window.T.calmSea = () => {
        const D = window.__deriva, G = D.Game;
        D.HUD.clearMenus(); G.newExpedition(5150);
        const b = G.boat, o = T.openSea(160);
        Object.assign(b, { x: o.x, y: o.y, ang: 0, v: 0, sail: 0 }); G.seatPlayer();
        G.wState = 0; G.wTimer = 1e9; G.windSpd = 2; G.windAng0 = 0.3; Object.assign(G.weather, { cloud: 0, rain: 0, storm: 0, fog: 0, flash: 0 });
        G.tod = 0.45; G.elapsed = (0.45 - 0.32) * DAY_LENGTH; G.lightning = 0;
        D.step(240); G.cam.x = b.x; G.cam.y = b.y; G.renderCam = { x: b.x, y: b.y };
        return o;
      };
    });

    // 1. abas, predefinição, personalizado e migração da configuração antiga
    let r = await ev(() => {
      const D = window.__deriva, G = D.Game, S = Settings, d = S.data;
      G.setupTitle(); D.step(1);
      D.HUD.menu.items.find(i => i.label === 'Opções').action();
      const m = D.HUD.menu, abas = [m.tab];
      D.tap('Digit2'); D.step(1); abas.push(D.HUD.menu.tab);
      D.HUD.menu.index = 0; D.tap('ArrowRight'); D.step(1); abas.push(D.HUD.menu.tab);
      D.tap('Digit4'); D.step(1); abas.push(D.HUD.menu.tab);
      const titulo = D.HUD.menu.title, linhas4 = D.HUD.menu.items.map(i => i.label).join('|');
      // predefinição Baixo ajusta todos os grupos; mexer em um vira Personalizado
      D.tap('Digit2'); D.step(1);
      const mm = D.HUD.menu, pre = mm.items.findIndex(i => i.label === 'Predefinição');
      mm.index = pre; for (let k = 0; k < 5; k++) { D.tap('ArrowLeft'); D.step(1); }
      const baixo = { preset: d.preset, lv: Object.assign({}, d.lv) };
      const sombras = mm.items.findIndex(i => i.label === 'Sombras');
      mm.index = sombras; D.tap('ArrowRight'); D.step(1);
      const pers = d.preset, sombrasLv = d.lv.sombras;
      const salvo = JSON.parse(localStorage.getItem('deriva:config'));
      S.applyPreset('ultra'); S.save();
      // configuração da versão 1.5 (qualidade, tremer) vira a nova
      const keep = localStorage.getItem('deriva:config');
      localStorage.setItem('deriva:config', JSON.stringify({ v: 1, data: { quality: 0, shake: false, scale: '2', px: 2 } }));
      S.load(); const mig = { preset: d.preset === undefined ? S.data.preset : S.data.preset, tremor: S.data.tremor, scale: S.data.scale, calibrado: S.data.calibrado };
      localStorage.setItem('deriva:config', keep); S.load();
      D.HUD.clearMenus();
      return { abas, titulo, linhas4, baixo, pers, sombrasLv, salvo: salvo && salvo.v, mig, volta: S.data.preset };
    });
    check('opções: abas trocam com 1 a 4 e com as setas na linha das abas', JSON.stringify(r.abas) === '[0,1,2,3]' && r.titulo === 'OPÇÕES' && r.linhas4.includes('Vibração do controle'), JSON.stringify(r));
    check('opções: predefinição Baixo ajusta os grupos e mexer em um vira Personalizado (salvo na versão 2)', r.baixo.preset === 'baixo' && r.baixo.lv.reflexos === 0 && r.baixo.lv.sombras === 1 && r.pers === 'personalizado' && r.sombrasLv === 2 && r.salvo === 2, JSON.stringify({ b: r.baixo, p: r.pers, s: r.sombrasLv, v: r.salvo }));
    check('opções: configuração antiga (qualidade baixa, sem tremor) vira Baixo e tremor 0', r.mig.preset === 'baixo' && r.mig.tremor === 0 && r.mig.scale === '2' && r.volta === 'ultra', JSON.stringify(r.mig));

    // 2. ajuste automático e limite de FPS
    r = await ev(() => {
      const D = window.__deriva, S = Settings.data, Dyn = D.Dyn, Gfx = D.Gfx;
      const auto0 = S.auto; S.auto = true; Settings.applyPreset('ultra');
      Dyn.reset(); Dyn.refresh = 60; Dyn.samples = new Array(90).fill(1 / 60);
      const run = (fpsFn, secs) => { let t = 0; while (t < secs) { const f = fpsFn(); Dyn.frame(1 / f, true); t += 1 / f; } };
      run(() => 30 + Dyn.level * 5, 6);
      const caiu = Dyn.level, primeiro = DYN_STEPS[0].cap && DYN_STEPS[0].cap[0], reflCap = Gfx.lv('reflexos');
      run(() => 60, 40);
      const voltou = Dyn.level;
      Dyn.reset(); run(() => 45, 20);       // gargalo no processador: cortar não ajuda, nada fica cortado
      const preso = Dyn.level;
      Dyn.reset(); Dyn.refresh = 144; run(() => 100, 20);   // tela de 144 Hz a 100 FPS: nada a cortar
      const t144 = Dyn.level;
      const menu = Dyn.frame.length;
      S.auto = auto0; Dyn.reset();
      // limite: tela de 60 Hz com limite 30 desenha 1 de cada 2; 60 e 120 desenham todos
      const FL = D.FrameLimit, conta = lim => { FL.next = 0; let n = 0; for (let i = 0; i < 120; i++) if (FL.allow(1000 + i * 1000 / 60 + (i % 3 - 1) * 0.6, lim)) n++; return n; };
      return { caiu, primeiro, reflCap, voltou, preso, t144, l30: conta(30), l60: conta(60), l120: conta(120), l0: conta(0) };
    });
    check('ajuste automático: corta primeiro o reflexo, devolve quando melhora, desfaz corte inútil e não corta a 100 FPS em 144 Hz', r.caiu >= 1 && r.primeiro === 'reflexos' && r.reflCap <= 3 && r.voltou < r.caiu && r.preso === 0 && r.t144 === 0, JSON.stringify(r));
    check('limite de FPS: 30 desenha metade dos quadros de uma tela de 60 Hz; 60, 120 e sem limite desenham todos', Math.abs(r.l30 - 60) <= 2 && r.l60 === 120 && r.l120 === 120 && r.l0 === 120, JSON.stringify(r));

    // 3. calibrar o brilho na primeira vez
    r = await ev(() => {
      const D = window.__deriva, G = D.Game, S = Settings.data;
      S.calibrado = false; G.setupTitle(); G.openCalibration(true); D.step(1);
      const tela = D.HUD.menu.items.map(i => i.label).join('|'), cal = !!G.calibrating;
      // brilho maior clareia o desenho do meio
      D.render(0); const v1 = T.view(); const a = T.lum(v1, 232, 120, 16, 16);
      S.brilho = 85; D.render(0); const v2 = T.view(); const b = T.lum(v2, 232, 120, 16, 16);
      S.brilho = 50;
      D.tap('Enter'); D.step(2);
      return { tela, cal, a, b, depois: D.HUD.menu && D.HUD.menu.items.map(i => i.label).join('|'), salvou: S.calibrado, fim: !!G.calibrating };
    });
    check('calibrar: na primeira vez abre a tela do brilho, o brilho clareia os escuros e Pronto leva ao menu', r.tela === 'Brilho|Pronto' && r.cal && r.b > r.a + 5 && r.salvou && !r.fim && /Nova expedição/.test(r.depois || ''), JSON.stringify(r));

    // 4. reflexo de verdade: barco e náufrago aparecem na água calma embaixo do barco
    r = await ev(() => {
      const D = window.__deriva, G = D.Game, S = Settings.data;
      T.calmSea(); const p = G.player; G.boat.sail = 1;
      S.efx.reflexo = true; D.render(0); const a = T.view();
      S.efx.reflexo = false; D.render(0); const b = T.view();
      S.efx.reflexo = true;
      const s = G.worldToView(G.boat.x, G.boat.y);
      return { d: T.diff(a, b, s.x - 14, s.y + 6, 28, 30), longe: T.diff(a, b, 20, 20, 60, 40), wave: G.waveAmp };
    });
    check('reflexo: barco e náufrago aparecem espelhados na água calma (e só ali)', r.d > 2.5 && r.longe < 0.5, JSON.stringify(r));

    // 5. espuma que fica: a esteira deixa espuma que some devagar; chuva não deixa
    //    (gráficos no mínimo, só a água em Médio: o SwiftShader é lento e aqui só importa a simulação)
    r = await ev(() => {
      const D = window.__deriva, G = D.Game, R = D.Renderer, gl = R.gl, S = Settings;
      const keepLv = Object.assign({}, S.data.lv), keepVida = S.data.efx.vida;
      for (const g of FX_GROUPS) S.data.lv[g] = g === 'agua' ? 2 : (FX_MIN[g] || 0);
      S.data.efx.vida = false; D.Vida.reset();   // peixe pulando também faz espuma: fora desta medida
      const foam = () => {
        const buf = new Float32Array(256 * 256 * 4);
        gl.bindFramebuffer(gl.FRAMEBUFFER, R.fSim[R.simPing]); gl.readPixels(0, 0, 256, 256, gl.RGBA, gl.FLOAT, buf); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        let m = 0, n = 0; for (let i = 2; i < buf.length; i += 4) { if (buf[i] > m) m = buf[i]; if (buf[i] > 0.05) n++; } return { m: +m.toFixed(3), n };
      };
      const run = (n, fn) => { for (let i = 0; i < n; i++) { if (fn) fn(); D.step(1); D.render(1); } };
      T.calmSea(); const b = G.boat; b.sail = 1; G.windSpd = 22;
      run(70, () => { b.v = 40; });
      const andando = foam();
      b.sail = 0; run(90, () => { b.v = 0; });
      const depois = foam();
      // chuva: só ondinhas, sem espuma
      T.calmSea(); run(60);
      const limpo = foam();
      G.wState = 2; Object.assign(G.weather, { rain: 1, cloud: 0.9 });
      run(50);
      const chuva = foam();
      G.wState = 0; Object.assign(G.weather, { rain: 0, cloud: 0 }); G.rain.length = 0;
      S.data.lv = keepLv; S.data.efx.vida = keepVida;
      return { andando, depois, limpo, chuva };
    });
    check('espuma: a esteira do barco deixa espuma que some devagar; gota de chuva não deixa', r.andando.m > 0.2 && r.andando.n > 40 && r.depois.m < r.andando.m * 0.6 && r.chuva.n <= r.limpo.n + 5, JSON.stringify(r));

    // 6. realce, golpe forte com número de dano e morte em câmera lenta
    r = await ev(() => {
      const D = window.__deriva, G = D.Game, S = Settings.data;
      D.HUD.clearMenus(); G.newExpedition(424242); D.step(2);
      const isl = T.findIsland(2) || T.findIsland(0); T.landOn(isl); D.step(20);
      const p = G.player, st = G.nearIslands[0];
      st.fruits.push({ id: 'teste-realce', x: p.x + 20, y: p.y, v: 0, z: Math.max(0, heightAt(p.x + 20, p.y)), bob: 0, pop: 0 });
      const conta = () => { const F = G.buildFrame(); return (F.ground || F.sprites || []).filter(s => s.flash === 1 && s.alpha != null).length; };
      S.realce = true; const com = conta(); S.realce = false; const sem = conta(); S.realce = true;
      st.fruits.pop();
      // golpe forte: congela mais e mostra o número
      S.danoNum = true; D.HUD.popups.length = 0;
      const e = makeEnemy('crawler', p.x + 10, p.y, isl.biome, Math.random); e.hp = 9;
      hitEnemy(e, 1, 1, 0, false); const leve = G.hitStop;
      hitEnemy(e, 2, 1, 0, true); const forte = G.hitStop;
      const nums = D.HUD.popups.map(q => q.text).join(',');
      S.danoNum = false;
      // morte: o mundo desacelera, a cor some e a câmera chega perto
      p.inv = 0; p.hp = 1; hurtPlayer(p, 2, p.x + 5, p.y, 'combate');
      const t0 = G.time; D.step(30); const dtMundo = G.time - t0;
      const F = G.buildFrame();
      return { com, sem, leve, forte, nums, dtMundo: +dtMundo.toFixed(3), death: F.image && F.image.death, zoom: F.zoom, mode: G.mode };
    });
    check('realce: fruta perto ganha contorno claro (desliga no menu)', r.com >= 4 && r.sem === 0, JSON.stringify({ com: r.com, sem: r.sem }));
    check('golpe: o forte congela o dobro e os números de dano aparecem', r.forte >= r.leve * 1.9 && r.nums === '-1,-2', JSON.stringify({ leve: r.leve, forte: r.forte, nums: r.nums }));
    check('morte: câmera lenta, a cor some e a câmera chega perto antes da tela do fim', r.dtMundo < 0.3 && r.death > 0.1 && r.zoom > 1.02, JSON.stringify({ dt: r.dtMundo, death: r.death, zoom: r.zoom, mode: r.mode }));

    // 7. modo foto: PNG ampliado sem borrar, filtro trocando e volta para a pausa
    r = await ev(async () => {
      const D = window.__deriva, G = D.Game;
      D.HUD.clearMenus(); G.newExpedition(31337); D.step(5);
      let blob = null; const orig = URL.createObjectURL; URL.createObjectURL = b => { blob = b; return orig.call(URL, b); };
      G.openPause(); D.HUD.menu.items.find(i => i.label === 'Modo foto').action(); D.step(1);
      const modo = G.mode, f0 = G.photo.filter;
      D.tap('KeyE'); D.step(1); const f1 = G.photo.filter;
      D.hold('KeyD', true); D.step(30); D.hold('KeyD', false);
      const moveu = Math.round(G.cam.x - G.player.x);
      D.render(0); D.tap('Enter'); D.step(1);
      await new Promise(res => setTimeout(res, 400));
      URL.createObjectURL = orig;
      const foto = G.lastPhoto, tipo = blob && blob.type, tam = blob && blob.size;
      D.tap('Escape'); D.step(1);
      return { modo, f0, f1, moveu, foto, tipo, tam, depois: G.mode, menu: D.HUD.menu && D.HUD.menu.title, cam: Math.round(G.cam.x - G.player.x) };
    });
    check('modo foto: câmera solta, filtro troca, salva PNG ampliado (1920 de largura) e Esc volta à pausa',
      r.modo === 'photo' && r.f1 === (r.f0 + 1) % 6 && r.moveu > 40 && r.foto && r.foto.w === 1920 && r.tipo === 'image/png' && r.tam > 10000 && r.depois === 'pause' && r.menu === 'PAUSA' && Math.abs(r.cam) < 60, JSON.stringify(r));

    // 8. HUD: tamanho, escondida, daltônico e efeitos um por um
    r = await ev(() => {
      const D = window.__deriva, G = D.Game, S = Settings.data, H = D.HUD;
      D.HUD.clearMenus(); G.newExpedition(31337); D.step(5); G.mode = 'play';
      // o coração fica entre x 8 e 16, y 8 e 16: soma a opacidade da área
      const px = () => { const k = H.k || 1, d = H.g.getImageData(8 * k, 8 * k, 8 * k, 8 * k).data; let s = 0; for (let i = 3; i < d.length; i += 4) s += d[i]; return s; };
      S.hud = 1; D.render(0); const normal = px();
      S.hud = 3; D.render(0); const escondida = px();
      S.hud = 2; D.render(0); const maior = H.sc;
      S.hud = 1; D.render(0);
      S.daltonico = 2; applyHudFilter(); const filtro = document.getElementById('hud').style.filter;
      D.render(0); const a = T.view(); S.daltonico = 0; applyHudFilter(); D.render(0); const b = T.view();
      const dalt = T.diff(a, b, 0, 0, 480, 270);
      // desligar "mais vida" tira peixes, caranguejos e borboletas; desligar "plantas" deixa as moitas paradas
      S.efx.vida = false; D.step(2); const vidaOff = Vida.crabs.length + Vida.flies.length + Vida.shoals.length + Vida.jumps.length;
      S.efx.vida = true;
      return { normal, escondida, maior, filtro, dalt: +dalt.toFixed(2), vidaOff };
    });
    check('HUD: escondida some, maior cresce sem quebrar o pixel', r.normal > 0 && r.escondida === 0 && r.maior > 1, JSON.stringify(r));
    check('modo daltônico: muda as cores do jogo e a HUD recebe o mesmo filtro', /derivaDalt/.test(r.filtro) && r.dalt > 1, JSON.stringify(r));
    check('efeitos um por um: desligar "mais vida no cenário" tira os bichos', r.vidaOff === 0, JSON.stringify(r));

    // 9. mundo: lua com fases, chuva encharca e seca, neblina da manhã muda por dia, vida aparece na praia
    r = await ev(() => {
      const D = window.__deriva, G = D.Game, W = G.weather;
      D.HUD.clearMenus(); G.newExpedition(424242); D.step(2);
      const fases = []; for (let d = 0; d < 8; d++) { G.elapsed = d * DAY_LENGTH; fases.push(G.moonPhase()); }
      const luz = []; for (let d = 0; d < 8; d++) { G.elapsed = d * DAY_LENGTH; luz.push(+G.moonLight().toFixed(2)); }
      G.elapsed = 0;
      // chuva: chão encharca aos poucos e seca devagar
      W.wet = 0; G.wState = 2; G.wTimer = 1e9; Object.assign(W, { rain: 0.8, cloud: 0.9 });
      for (let i = 0; i < 60 * 20; i++) G.updateWeather(1 / 60);
      const molhado = W.wet;
      G.wState = 0; Object.assign(W, { rain: 0, cloud: 0.1 });
      for (let i = 0; i < 60 * 20; i++) G.updateWeather(1 / 60);
      const secando = W.wet;
      // neblina da manhã: dias diferentes, manhãs diferentes
      const manhas = []; for (let d = 0; d < 6; d++) { G.elapsed = d * DAY_LENGTH + (0.28 - 0.32) * DAY_LENGTH + DAY_LENGTH; G.tod = 0.28; G.updateWeather(0); manhas.push(+W.fogLow.toFixed(2)); }
      // praia: caranguejos, peixes e borboletas aparecem perto
      G.newExpedition(1337); G.wState = 0; Object.assign(W, { rain: 0, cloud: 0.1, storm: 0 }); G.tod = 0.45; G.elapsed = (0.45 - 0.32) * DAY_LENGTH;
      const isl = T.findIsland(0) || T.findIsland(2); T.landOn(isl);
      for (let i = 0; i < 600; i++) D.step(1);
      const vida = { caranguejos: Vida.crabs.length, cardumes: Vida.shoals.length, borboletas: Vida.flies.length, pulos: Vida.jumps.length };
      return { fases, luz, molhado: +molhado.toFixed(2), secando: +secando.toFixed(2), manhas, vida };
    });
    check('noite: a lua muda de fase com os dias (cheia clareia, nova escurece)', new Set(r.fases).size === 8 && Math.max(...r.luz) > 0.9 && Math.min(...r.luz) < 0.2, JSON.stringify({ f: r.fases, l: r.luz }));
    check('chuva: o chão encharca aos poucos e seca devagar depois', r.molhado > 0.3 && r.secando < r.molhado && r.secando > r.molhado - 0.3, JSON.stringify({ m: r.molhado, s: r.secando }));
    check('neblina da manhã: cada dia tem a sua', new Set(r.manhas).size >= 4, JSON.stringify(r.manhas));
    check('vida: caranguejos, cardumes e borboletas aparecem perto da praia', r.vida.caranguejos + r.vida.cardumes + r.vida.borboletas >= 2, JSON.stringify(r.vida));

    // 10. menu com mouse: arrastar a barra do ajuste muda o valor
    r = await ev(() => {
      const D = window.__deriva, G = D.Game, S = Settings.data, H = D.HUD, R = D.Renderer;
      G.setupTitle(); D.step(1); H.openMenu(G.optionsMenu()); D.step(1);
      const m = H.menu, i = m.items.findIndex(x => x.label === 'Contraste'), L = H.menuLayout(m)[i], tr = H.sliderTrack(L);
      const toClient = (vx, vy) => [(R.offset[0] + vx * R.scale * PX) / R.dpr, (R.offset[1] + vy * R.scale * PX) / R.dpr];
      const before = S.contraste;
      let c = toClient(tr.x + tr.w * 0.9, L.y + 3); D.mouseAt(c[0], c[1]); D.hold('Mouse0', true); D.step(1);
      c = toClient(tr.x + tr.w * 0.2, L.y + 3); D.mouseAt(c[0], c[1]); D.step(1);
      const meio = S.contraste; D.hold('Mouse0', false); D.step(1);
      S.contraste = 50; Settings.save(); H.clearMenus();
      return { before, meio };
    });
    check('menu: arrastar a barra com o mouse muda o valor', r.before === 50 && r.meio === 20, JSON.stringify(r));
  }

  console.log('\nRESUMO:', results.filter(r => r.ok).length + '/' + results.length + ' ok');
  const errs = logs.filter(l => !/GPU stall|swiftshader|Automatic fallback|WebGL: too many errors|willReadFrequently/i.test(l));   // o último vem da leitura da HUD feita pelo próprio teste
  console.log('ERROS NO CONSOLE:', errs.length);
  console.log(errs.slice(0, 20).join('\n'));
  await browser.close();
})();

function angDiffJS(a, b) { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; }
