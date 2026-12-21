// Teste rápido da etapa 5: ilhas novas e masmorra. uso: node tools/smoke2.js tools/smoke_mz.js
module.exports = async ({ page, ev, shot, steps, check, logs }) => {
  await ev(() => window.__deriva.Game.newExpedition(12345));
  await steps(30);
  // ilhas por bioma perto do começo
  const found = await ev(() => {
    const out = {};
    for (let r = 1; r < 12; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
      if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;
      const isl = islandAt(i, j); if (!isl) continue;
      const k = 'b' + isl.biome; if (!out[k]) out[k] = { i, j, cx: isl.cx, cy: isl.cy, r: isl.r, dungeon: !!isl.dungeon, wild: !!isl.wild };
      if (isl.dungeon && !out['mz' + isl.biome]) out['mz' + isl.biome] = { i, j, cx: isl.cx, cy: isl.cy, r: isl.r, biome: isl.biome };
      if (isl.wild && !out.wild) out.wild = { i, j, cx: isl.cx, cy: isl.cy, r: isl.r };
    }
    return out;
  });
  console.log(JSON.stringify(found));
  for (const b of [4, 5, 6, 7]) check('tem ilha do bioma ' + b, !!found['b' + b]);
  // foto de cada ilha nova, a pé na praia
  for (const b of [4, 5, 6, 7]) {
    const f = found['b' + b]; if (!f) continue;
    await ev(f => {
      const D = window.__deriva, G = D.Game, p = G.player, b = G.boat;
      const isl = islandAt(f.i, f.j); D.World.island(isl);
      // ponto de terra perto da borda
      let best = null;
      for (let a = 0; a < 6.28; a += 0.2) for (let rr = f.r * 0.9; rr > 20; rr -= 8) { const x = f.cx + Math.cos(a) * rr, y = f.cy + Math.sin(a) * rr; if (heightAt(x, y) > 2.5) { if (!best || rr > best.rr) best = { x, y, rr }; break; } }
      if (!best) best = { x: f.cx, y: f.cy };
      p.aboard = false; p.swim = false; p.x = best.x; p.y = best.y; p.z = heightAt(p.x, p.y);
      b.x = best.x + 60; b.y = best.y; b.anchored = true;
      G.cam.x = p.x; G.cam.y = p.y; G.islandT = 0;
      D.step(40);
    }, f);
    await shot('bioma' + b);
  }
  // masmorra: a mais perto
  const mzKey = Object.keys(found).filter(k => k.startsWith('mz'))[0];
  check('tem masmorra perto', !!mzKey, mzKey);
  if (!mzKey) return;
  const mz = found[mzKey];
  const door = await ev(f => {
    const D = window.__deriva, G = D.Game, p = G.player;
    const isl = islandAt(f.i, f.j), st = D.World.island(isl);
    if (!st.door) return null;
    p.aboard = false; p.swim = false; p.x = st.door.x; p.y = st.door.y + 10; p.z = heightAt(p.x, p.y);
    G.cam.x = p.x; G.cam.y = p.y; G.islandT = 0;
    D.step(30);
    return { door: st.door, prompt: G.prompt, h: heightAt(st.door.x, st.door.y) };
  }, mz);
  check('porta da masmorra', door && door.prompt === 'ENTRAR NA MASMORRA', JSON.stringify(door));
  await shot('porta_masmorra');
  await ev(() => { window.__deriva.tap('KeyE'); window.__deriva.step(1); window.__deriva.step(50); });
  check('entrou na masmorra', await ev(() => window.__deriva.Game.scene === 'masmorra'));
  const info = await ev(() => {
    const M = window.__deriva.Masmorra, D = M.d;
    if (!D) return null;
    return { theme: D.theme.name, boss: D.theme.boss, rooms: [...D.rooms.values()].map(R => R.gx + ',' + R.gy + ':' + R.type + (R.chest ? '/' + R.chest.item : '') + (R.dark ? '/escura' : '') + ' portas=' + Object.keys(R.doors).map(k => k + R.doors[k].type).join('')) };
  });
  console.log(JSON.stringify(info, null, 1));
  await shot('masmorra_inicio');
  // anda pela primeira porta (segura a seta para cima na direção de uma porta)
  const firstDoor = await ev(() => { const D = window.__deriva.Masmorra.d; return Object.keys(D.cur.doors)[0]; });
  const keyFor = { n: 'KeyW', s: 'KeyS', e: 'KeyD', w: 'KeyA' };
  await ev(k => { const D = window.__deriva; D.hold(k, true); D.step(90); D.hold(k, false); D.step(30); }, keyFor[firstDoor]);
  const moved = await ev(() => { const D = window.__deriva.Masmorra.d; return D.cur.gx + ',' + D.cur.gy + ' ' + D.cur.type + ' trans=' + !!D.trans + ' p=' + Math.round(D.p.x - D.cur.x0) + ',' + Math.round(D.p.y - D.cur.y0); });
  console.log('depois de andar:', moved);
  await shot('masmorra_sala2');
  // foto de cada tipo de sala
  const types = await ev(() => [...new Set([...window.__deriva.Masmorra.d.rooms.values()].map(R => R.type))]);
  for (const t of types) {
    if (t === 'boss' || t === 'start') continue;
    await ev(t => { const M = window.__deriva.Masmorra, D = M.d; const R = [...D.rooms.values()].find(R => R.type === t); D.cur = R; D.p.x = R.x0 + 13.5 * 16; D.p.y = R.y0 + 11.5 * 16; M.cam(D, true); window.__deriva.step(10); }, t);
    await shot('sala_' + t);
  }
  // chefe
  await ev(() => { const M = window.__deriva.Masmorra, D = M.d; const R = [...D.rooms.values()].find(R => R.type === 'boss'); D.cur = R; D.p.x = R.x0 + 13.5 * 16; D.p.y = R.y0 + 11.5 * 16; M.cam(D, true); window.__deriva.step(40); });
  check('chefe acordou', await ev(() => !!window.__deriva.Masmorra.d.boss), await ev(() => { const B = window.__deriva.Masmorra.d.boss; return B && B.kind + ' ' + B.state + ' hp ' + B.hp; }));
  await steps(80);
  await shot('chefe');
  // a vida do jogador não pode acabar no teste
  await ev(() => { window.__deriva.Game.player.hp = 99; });
  await steps(200);
  await shot('chefe2');
  check('ainda vivo', await ev(() => !window.__deriva.Game.player.dead));
  // derruba o chefe
  await ev(() => { const M = window.__deriva.Masmorra, B = M.d.boss; B.hp = 0; M.bossDown(B); window.__deriva.step(120); });
  const rel = await ev(() => { const D = window.__deriva.Masmorra.d; return D.relic ? { x: D.relic.x, y: D.relic.y, id: D.relic.id } : null; });
  check('relíquia caiu', !!rel, JSON.stringify(rel));
  await shot('chefe_vencido');
  if (rel) {
    await ev(r => { const M = window.__deriva.Masmorra, D = M.d; D.p.x = r.x; D.p.y = r.y + 4; window.__deriva.step(2); window.__deriva.tap('KeyE'); window.__deriva.step(3); }, rel);
    check('pegou a relíquia', await ev(() => window.__deriva.Inv.d.reliquias.length === 1), await ev(() => JSON.stringify(window.__deriva.Inv.d.reliquias)));
  }
  await steps(20);
  const ex = await ev(() => { const M = window.__deriva.Masmorra, D = M.d, R = D.cur; return { tile: R.tiles[11 * 27 + 13], exitOpen: R.exitOpen }; });
  check('saída aberta', ex.tile === 12, JSON.stringify(ex));
  await ev(() => { const M = window.__deriva.Masmorra, D = M.d, R = D.cur; D.p.x = R.x0 + 13.5 * 16; D.p.y = R.y0 + 11.5 * 16; window.__deriva.step(2); });
  check('aviso de sair', await ev(() => window.__deriva.Game.prompt), await ev(() => window.__deriva.Game.prompt));
  await ev(() => { window.__deriva.tap('KeyE'); window.__deriva.step(1); window.__deriva.step(50); });
  check('saiu da masmorra', await ev(() => window.__deriva.Game.scene === 'mar' && !window.__deriva.Game.player.away));
  await shot('saiu');
  // de novo: masmorra concluída não tem chefe
  await ev(() => { window.__deriva.step(10); });
};
