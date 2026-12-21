// Teste do online com 2 jogadores (anfitrião A e amigo B) no Chromium sem tela, com o servidor de sinal falso.
// uso: node tools/coop_test.js [relay]   (relay = força as mensagens pelo servidor, sem conexão direta)
const { chromium } = require('playwright');
const path = require('path');
const { start } = require('./sinal_falso');
const file = path.resolve(__dirname, '..', 'dist', 'index.html');
const outDir = path.resolve(__dirname, '..', 'shots');
const relay = process.argv.includes('relay');
const PORT = 4000 + Math.floor(Math.random() * 900) + 50;
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const srv = start(PORT);
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-features=WebRtcHideLocalIpsWithMdns'] });
  const logs = [];
  const open = async (name, race) => {
    const ctx = await browser.newContext({ viewport: { width: 960, height: 540 }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    await page.addInitScript(([race]) => {
      if (!localStorage.getItem('deriva:config')) localStorage.setItem('deriva:config', JSON.stringify({ v: 2, data: { calibrado: true, auto: false, px: 2 } }));
      if (race != null && !localStorage.getItem('deriva:naufrago')) localStorage.setItem('deriva:naufrago', JSON.stringify({ v: 1, style: { race } }));
    }, [race]);
    page.on('console', m => { if ((m.type() === 'error' || m.type() === 'warning') && !/willReadFrequently|GL Driver Message/.test(m.text())) logs.push(name + ' ' + m.type() + ': ' + m.text().slice(0, 400)); });
    page.on('pageerror', e => logs.push(name + ' pageerror: ' + e.message + '\n' + (e.stack || '').slice(0, 600)));
    await page.goto('file://' + file + '#sinal=' + encodeURIComponent('ws://127.0.0.1:' + PORT) + (relay ? '&relay=1' : ''));
    await page.waitForFunction(() => window.__ready || window.__err, null, { timeout: 90000 });
    const err = await page.evaluate(() => window.__err || null);
    if (err) throw new Error(name + ' não abriu: ' + err);
    await page.evaluate(() => {
      window.__deriva.stopLoop();
      const D = window.__deriva;
      window.T = {
        landSpot(cx, cy, rMax) {
          for (let r = 0; r < rMax; r += 4) for (let k = 0; k < 16; k++) {
            const a = k / 16 * Math.PI * 2, x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r, t = terrainAt(x, y);
            if (t.h > 1.6 && t.lava < 0.01 && !World.blocked(x, y, 7)) return { x, y };
          }
          return null;
        },
        island() {
          const b = D.Game.boat;
          let best = null, bd = 1e9;
          for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
            const isl = islandAt(Math.floor(b.x / CELL) + i, Math.floor(b.y / CELL) + j);
            if (!isl || isl.biome === 3) continue;
            const d = Math.hypot(isl.cx - b.x, isl.cy - b.y);
            if (d < bd) { bd = d; best = isl; }
          }
          return best;
        },
        put(x, y) { const p = D.Game.player; p.aboard = false; p.x = x; p.y = y; p.z = Math.max(0, heightAt(x, y)); p.lastSafe = { x, y }; p.vx = 0; p.vy = 0; p.clickMv = null; },
      };
    });
    return page;
  };
  const A = await open('A', null), B = await open('B', 3);   // B joga de tubarão (outro visual)
  const results = [];
  const check = (name, ok, info) => { results.push({ name, ok }); console.log((ok ? 'OK   ' : 'FALHA') + ' ' + name + (info ? ' -> ' + info : '')); };
  const evA = (fn, arg) => A.evaluate(fn, arg), evB = (fn, arg) => B.evaluate(fn, arg);
  const both = async (n, wait) => { for (let i = 0; i < n; i++) { await evA(() => window.__deriva.step(1)); await evB(() => window.__deriva.step(1)); await sleep(wait == null ? 3 : wait); } };
  const until = async (cond, maxSteps) => { for (let i = 0; i < (maxSteps || 1500); i++) { if (await cond()) return i; await both(1); } return -1; };

  console.log('modo', relay ? 'servidor (relay)' : 'direto (WebRTC)');
  // 1. anfitrião cria a sala
  const code = await evA(() => { const D = window.__deriva; D.Game.startNew(true); return D.Net.code; });
  await until(async () => evA(() => window.__deriva.Signal.ready), 600);
  check('anfitrião abre sala com código de 5 letras', /^[A-HJ-NP-Z2-9]{5}$/.test(code) && await evA(() => window.__deriva.Signal.ready), code);
  // 2. amigo digita o código (teclado de verdade) e entra
  await evB(() => window.__deriva.Game.openJoin());
  await B.keyboard.type(code.toLowerCase());
  const typed = await evB(() => window.__deriva.Net.typed);
  await B.keyboard.press('Enter');
  const t0 = Date.now();
  const n = await until(async () => evB(() => window.__deriva.Net.joined) && await evA(() => window.__deriva.Net.players.size === 1), 2500);
  const conn = await evA(() => { const p = [...window.__deriva.Net.peers.values()][0]; return p ? (p.relay ? 'servidor' : 'direto') : 'nenhuma'; });
  check('amigo digita o código e entra na expedição', typed === code && n >= 0, 'código ' + typed + ', ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s, conexão ' + conn);
  check('tipo de conexão esperado', conn === (relay ? 'servidor' : 'direto'), conn);
  const seeds = [await evA(() => WORLD_SEED), await evB(() => WORLD_SEED)];
  check('os dois no mesmo mundo (mesma semente)', seeds[0] === seeds[1], seeds.join(' / '));
  await both(40);
  const looks = await evA(() => { const pl = [...window.__deriva.Net.players.values()][0]; return pl && { race: pl.race, pre: pl.sprPre, placed: pl.placed }; });
  const looksB = await evB(() => { const pl = [...window.__deriva.Net.players.values()][0]; return pl && { race: pl.race, pre: pl.sprPre, placed: pl.placed }; });
  check('cada um vê o outro com o visual dele (raça própria)', looks && looks.race === 'tubarao' && looks.pre !== 'pc' && looksB && looksB.race === 'humano' && looksB.pre !== 'pc', JSON.stringify([looks, looksB]));

  // 3. barco único: A no leme, B tripulante; A veleja e o barco do B acompanha
  const seat = await evB(() => { const N = window.__deriva.Net; return { order: N.order.length, driver: N.amDriver(), seat: N.seatIndex(N.id), crew: window.__deriva.Game.player.crew }; });
  check('barco único: anfitrião no leme, amigo no banco de tripulante', seat.order === 2 && !seat.driver && seat.seat === 1 && seat.crew, JSON.stringify(seat));
  await evA(() => window.__deriva.hold('KeyW', true));
  await both(150);
  await evA(() => window.__deriva.hold('KeyW', false));
  await evB(() => window.__deriva.hold('Space', true));
  let rowSeen = 0;
  for (let i = 0; i < 60; i++) { await both(1); if (await evA(() => window.__deriva.Net.crewRowing())) rowSeen++; }
  await evB(() => window.__deriva.hold('Space', false));
  await both(10);
  const boats = [await evA(() => { const b = window.__deriva.Game.boat; return [b.x, b.y, b.v]; }), await evB(() => { const b = window.__deriva.Game.boat; return [b.x, b.y, b.v]; })];
  const bd = Math.hypot(boats[0][0] - boats[1][0], boats[0][1] - boats[1][1]);
  check('o barco anda igual nas duas telas', boats[0][2] > 8 && bd < 8, 'velocidade ' + boats[0][2].toFixed(1) + ', diferença ' + bd.toFixed(1));
  check('tripulante remando ajuda o barco (o leme vê)', rowSeen > 10, rowSeen + ' passos remando');

  // 4. terra: os dois numa ilha; inimigos do anfitrião aparecem no amigo no mesmo lugar
  const land = await evA(() => {
    const isl = T.island();
    const a = T.landSpot(isl.cx, isl.cy, isl.r);
    const b = T.landSpot(a.x + 26, a.y, 40) || a;
    const G = window.__deriva.Game;
    G.boat.x = isl.cx + isl.r * 1.5; G.boat.v = 0; G.boat.sail = 0;
    T.put(a.x, a.y);
    return { a, b, isl: { cx: isl.cx, cy: isl.cy, r: isl.r } };
  });
  await evB(l => T.put(l.b.x, l.b.y), land);
  const nE = await until(async () => (await evB(() => window.__deriva.Net.enemies.size)) > 0, 400);
  await both(30);
  const enemyCmp = await evA(() => window.__deriva.Game.activeEnemies.map(e => [e.id, e.x, e.y]));
  const enemyB = await evB(() => [...window.__deriva.Net.enemies.values()].map(e => [e.id, e.x, e.y]));
  let worst = 0, matched = 0;
  for (const e of enemyB) { const a = enemyCmp.find(x => x[0] === e[0]); if (a) { matched++; worst = Math.max(worst, Math.hypot(a[1] - e[1], a[2] - e[2])); } }
  check('inimigos do anfitrião aparecem no amigo no mesmo lugar', nE >= 0 && matched > 0 && worst < 14, matched + ' inimigos, maior diferença ' + worst.toFixed(1));
  const playersCmp = [await evA(() => { const pl = [...window.__deriva.Net.players.values()][0]; return [pl.x, pl.y, pl.aboard]; }), await evB(() => { const p = window.__deriva.Game.player; return [p.x, p.y, p.aboard]; })];
  check('o anfitrião vê o amigo onde ele está', Math.hypot(playersCmp[0][0] - playersCmp[1][0], playersCmp[0][1] - playersCmp[1][1]) < 6 && !playersCmp[0][2], JSON.stringify(playersCmp.map(v => v.map(x => typeof x === 'number' ? Math.round(x) : x))));

  // 5. golpe do amigo tira vida do inimigo de verdade (no anfitrião)
  const target = await evA(() => {
    const D = window.__deriva, G = D.Game, pl = [...D.Net.players.values()][0];
    for (const st of G.nearIslands) if (st.enemies) for (const e of st.enemies) if (!e.dead) { e.x = pl.x + 13; e.y = pl.y - 3; e.state = 'stun'; e.t = 99; e.kx = 0; e.ky = 0; return { id: e.id, hp: e.hp }; }
    return null;
  });
  await both(25);
  await evB(id => { const D = window.__deriva, p = D.Game.player, e = D.Net.enemies.get(id); D.Input.mouse.inside = false; if (e) p.aim = Math.atan2(e.y - 2 - (p.y - 9), e.x - p.x); D.hold('KeyJ', true); }, target && target.id);
  await both(2);
  await evB(() => window.__deriva.hold('KeyJ', false));
  await both(30);
  const hpAfter = await evA(id => { for (const st of window.__deriva.Game.nearIslands) if (st.enemies) for (const e of st.enemies) if (e.id === id) return e.hp; return null; }, target && target.id);
  check('golpe do amigo tira vida do inimigo no anfitrião', target && hpAfter != null && hpAfter < target.hp, target ? target.hp + ' -> ' + hpAfter : 'sem inimigo');
  // limpa os inimigos para o resto do teste
  await evA(() => { for (const st of window.__deriva.Game.nearIslands) st.enemies = []; });
  await both(70);

  // 6. inimigo do anfitrião acerta o amigo
  const hp0 = await evB(() => { const p = window.__deriva.Game.player; p.inv = 0; return p.hp; });
  await evA(() => { const pl = [...window.__deriva.Net.players.values()][0]; pl.inv = 0; hurtPlayer(pl, 1, pl.x - 10, pl.y, 'combate'); });
  await both(20);
  const hp1 = await evB(() => window.__deriva.Game.player.hp);
  check('ataque de inimigo chega no amigo', hp1 === hp0 - 1, hp0 + ' -> ' + hp1);

  // 7. amigo cai e o anfitrião levanta segurando E
  await both(70);
  await evB(() => { const p = window.__deriva.Game.player; p.hp = 1; p.inv = 0; hurtPlayer(p, 1, p.x - 5, p.y, 'combate'); });
  await both(25);
  const downSeen = await evA(() => [...window.__deriva.Net.players.values()][0].downed);
  const dead0 = await evB(() => window.__deriva.Game.player.dead);
  await evA(() => { const D = window.__deriva, pl = [...D.Net.players.values()][0]; T.put(pl.x + 9, pl.y + 1); D.hold('KeyE', true); });
  let prompt = null;
  for (let i = 0; i < 115; i++) { await both(1); if (i === 40) prompt = await evA(() => [window.__deriva.Game.prompt, window.__deriva.Game.promptK]); }
  await evA(() => window.__deriva.hold('KeyE', false));
  await both(20);
  const up = await evB(() => { const p = window.__deriva.Game.player; return { downed: p.downed, hp: p.hp, dead: p.dead }; });
  check('amigo cai (não morre) e o anfitrião vê', downSeen && !dead0, 'caído no anfitrião: ' + downSeen);
  check('segurar E perto levanta o amigo com 1 coração', !up.downed && up.hp === 2 && !up.dead && prompt && /LEVANTAR/.test(prompt[0]) && prompt[1] > 0.2, JSON.stringify({ up, prompt }));

  // foto da tela do amigo com o anfitrião perto (para conferir o visual)
  await evB(() => { const D = window.__deriva; D.Game.cam.x = D.Game.player.x; D.Game.cam.y = D.Game.player.y; D.render(1); });
  await B.screenshot({ path: path.join(outDir, 'coop_amigo' + (relay ? '_relay' : '') + '.png') });

  // 8. todos caídos: acaba para os dois
  await both(100);
  await evB(() => { const p = window.__deriva.Game.player; p.hp = 1; p.inv = 0; hurtPlayer(p, 1, p.x - 5, p.y, 'combate'); });
  await evA(() => { const p = window.__deriva.Game.player; p.hp = 1; p.inv = 0; hurtPlayer(p, 1, p.x - 5, p.y, 'combate'); });
  await until(async () => (await evB(() => window.__deriva.Game.mode)) === 'dead', 200);
  const endS = [await evA(() => [window.__deriva.Game.mode, window.__deriva.Game.deathReason]), await evB(() => [window.__deriva.Game.mode, window.__deriva.Game.deathReason])];
  check('todos caídos: fim da expedição para os dois', endS[0][0] === 'dead' && endS[1][0] === 'dead' && endS[1][1] === 'TODOS CAÍRAM', JSON.stringify(endS));

  // 9. anfitrião começa outra expedição com o amigo
  const seedOld = await evA(() => WORLD_SEED);
  await evA(() => window.__deriva.Game.restartCoop());
  await until(async () => (await evB(() => window.__deriva.Game.mode)) === 'play', 300);
  await both(20);
  const re = [await evA(() => [WORLD_SEED, window.__deriva.Game.mode]), await evB(() => [WORLD_SEED, window.__deriva.Game.mode, window.__deriva.Game.player.downed])];
  check('nova expedição com os amigos (mesma sala, mundo novo)', re[0][0] !== seedOld && re[0][0] === re[1][0] && re[1][1] === 'play' && !re[1][2], JSON.stringify(re));

  // 10. fruta pega por um some para o outro
  const fr = await evA(() => {
    const G = window.__deriva.Game;
    World.islandsAround(G.player.x, G.player.y, G.nearIslands);
    for (const st of G.nearIslands) for (const f of st.fruits) if (!World.collected.has(f.id)) { T.put(f.x, f.y); return f.id; }
    return null;
  });
  await evB(id => { const G = window.__deriva.Game; World.islandsAround(G.player.x, G.player.y, G.nearIslands); }, fr);
  await both(30);
  const frB = await evB(id => World.collected.has(id) && ![...World.islands.values()].some(st => st.fruits.some(f => f.id === id)), fr);
  check('fruta pega pelo anfitrião some para o amigo', fr && frB, fr);

  // 11. pausa online não congela o mundo
  const tA0 = await evA(() => window.__deriva.Game.elapsed);
  await evA(() => window.__deriva.Game.openPause());
  await both(60);
  const pz = await evA(() => [window.__deriva.Game.mode, window.__deriva.Game.elapsed]);
  check('pausa online não congela o jogo', pz[0] === 'pause' && pz[1] - tA0 > 0.9, JSON.stringify(pz));
  await evA(() => { window.__deriva.HUD.clearMenus(); window.__deriva.Game.mode = 'play'; });

  // 12. amigo entra numa masmorra (cena só dele): some do mar do anfitrião com aviso, não cai da sala e volta
  const mzIn = await evB(() => {
    const D = window.__deriva, G = D.Game;
    for (let r = 1; r < 7; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
      const isl = islandAt(i, j); if (!isl || !isl.dungeon) continue;
      const st = D.World.island(isl); if (!st || !st.door) continue;
      G.player.aboard = false; D.Masmorra.enter(isl, st); return isl.id;
    }
    return null;
  });
  await both(60);
  const awayIn = await evA(() => { const pl = [...window.__deriva.Net.players.values()][0]; return pl ? [pl.away, NET_AWAY_TXT[pl.away]] : null; });
  const sceneB = await evB(() => window.__deriva.Game.scene);
  await both(240);
  const still = await evA(() => window.__deriva.Net.players.size);
  await evB(() => window.__deriva.Masmorra.exit());
  await both(60);
  const awayOut = await evA(() => { const pl = [...window.__deriva.Net.players.values()][0]; return pl ? pl.away : null; });
  check('amigo na masmorra some do mar do anfitrião com aviso, segue na sala e volta', !!mzIn && sceneB === 'masmorra' && awayIn && awayIn[0] === 1 && awayIn[1] === 'NA MASMORRA' && still === 1 && awayOut === 0, JSON.stringify({ mzIn, sceneB, awayIn, still, awayOut }));
  await evA(() => { window.__deriva.HUD.clearMenus(); window.__deriva.Game.mode = 'play'; });

  // 12. amigo sai: some do anfitrião
  await evB(() => window.__deriva.Game.toTitle());
  await both(30);
  const left = await evA(() => window.__deriva.Net.players.size);
  check('amigo sai da sala e some para o anfitrião', left === 0, 'jogadores restantes: ' + left);

  check('sem erros no console', logs.length === 0, logs.slice(0, 6).join(' | '));
  const ok = results.filter(r => r.ok).length;
  console.log('RESUMO: ' + ok + '/' + results.length + ' ok · sinal: ' + srv.stats.joins + ' entradas, ' + srv.stats.broadcasts + ' mensagens');
  if (logs.length) console.log(logs.join('\n'));
  await browser.close(); await srv.close();
  process.exit(ok === results.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
