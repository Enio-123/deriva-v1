// Teste rápido dos contratos de resgate e escolta. uso: node tools/smoke2.js tools/smoke_contratos.js
module.exports = async ({ page, ev, shot, steps, check, logs }) => {
  await ev(() => window.__deriva.Game.newExpedition(12345));
  await steps(20);
  // ilha alvo (não porto) e porto perto
  const tg = await ev(() => { for (let r = 1; r < 6; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const isl = islandAt(i, j); if (isl && !isl.port && !isl.start && isl.biome < 4) return { id: isl.id, i, j, cx: isl.cx, cy: isl.cy, r: isl.r }; } return null; });
  const port = await ev(() => { for (let r = 1; r < 6; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const isl = islandAt(i, j); if (isl && isl.port) return { id: isl.id, i, j, cx: isl.cx, cy: isl.cy, r: isl.r }; } return null; });
  check('ilha e porto', !!tg && !!port);
  // resgate
  await ev(t => { const D = window.__deriva; D.Inv.d.contratos.push({ id: 'cR', kind: 'resgate', to: t.id, tx: t.cx, ty: t.cy, reward: 99, n: 'Resgatar um náufrago', done: false }); }, tg);
  const cast = await ev(t => {
    const D = window.__deriva, G = D.Game, p = G.player, b = G.boat;
    p.aboard = false; p.x = t.cx; p.y = t.cy; G.cam.x = p.x; G.cam.y = p.y; b.x = t.cx + t.r + 80; b.y = t.cy; D.step(40);
    const st = D.World.island(islandAt(t.i, t.j)); const c = D.Porto.rescueTarget(st);
    return c ? { x: c.x, y: c.y } : null;
  }, tg);
  check('náufrago na praia', !!cast, JSON.stringify(cast));
  if (cast) {
    await ev(c => { const D = window.__deriva, G = D.Game, p = G.player; p.x = c.x + 14; p.y = c.y + 6; p.z = heightAt(p.x, p.y); G.cam.x = p.x; G.cam.y = p.y; D.step(10); }, cast);
    check('aviso de resgatar', await ev(() => window.__deriva.Game.prompt === 'RESGATAR O NÁUFRAGO'), await ev(() => window.__deriva.Game.prompt));
    await shot('naufrago');
    await ev(() => { window.__deriva.tap('KeyE'); window.__deriva.step(3); });
    check('resgatou', await ev(() => window.__deriva.Inv.d.contratos.find(c => c.id === 'cR').rescued === true));
    await ev(p => { const D = window.__deriva; D.Porto.contractArrive(islandAt(p.i, p.j)); }, port);
    check('pagou no porto', await ev(() => !window.__deriva.Inv.d.contratos.some(c => c.id === 'cR')));
  }
  // escolta
  await ev(p => { const D = window.__deriva, G = D.Game, b = G.boat, pl = G.player; pl.aboard = true; b.x = p.cx + 1400; b.y = p.cy; G.seatPlayer(); G.cam.x = b.x; G.cam.y = b.y; const c = { id: 'cE', kind: 'escolta', to: p.id, tx: p.cx, ty: p.cy, reward: 77, n: 'Escoltar um mercante', done: false }; D.Inv.d.contratos.push(c); D.Porto.startEscort(c); D.step(2); }, port);
  const m0 = await ev(() => { const m = window.__deriva.Mar.traffic.find(x => x.escort === 'cE'); return m && Math.round(m.prog); });
  await ev(() => { const D = window.__deriva, b = D.Game.boat; for (let k = 0; k < 20; k++) { const m = D.Mar.traffic.find(x => x.escort === 'cE'); if (!m) break; b.x = m.x + 60; b.y = m.y; D.step(30); } });
  const m1 = await ev(() => { const m = window.__deriva.Mar.traffic.find(x => x.escort === 'cE'); return m ? Math.round(Math.hypot(m.tx - m.x, m.ty - m.y)) : -1; });
  check('mercante segue para o porto', m1 >= 0 && m1 < m0 || m1 === -1, m0 + ' -> ' + m1);
  await shot('escolta');
  await ev(p => { const D = window.__deriva, m = D.Mar.traffic.find(x => x.escort === 'cE'); if (m) { m.x = p.cx + p.r + 60; m.y = p.cy; D.Game.boat.x = m.x + 80; D.Game.boat.y = m.y; } D.step(5); }, port);
  check('escolta paga quando chega', await ev(() => !window.__deriva.Inv.d.contratos.some(c => c.id === 'cE' && !c.done) && window.__deriva.Inv.d.conchas >= 77));
  // escolta perdida: longe 25 s
  await ev(p => { const D = window.__deriva, G = D.Game, b = G.boat; b.x = p.cx + 1400; b.y = p.cy; const c = { id: 'cF', kind: 'escolta', to: p.id, tx: p.cx, ty: p.cy, reward: 50, n: 'Escoltar outro', done: false }; D.Inv.d.contratos.push(c); D.Porto.startEscort(c); const m = D.Mar.traffic.find(x => x.escort === 'cF'); b.x = m.x + 900; b.y = m.y; D.step(26 * 60); }, port);
  check('escolta perdida longe', await ev(() => { const c = window.__deriva.Inv.d.contratos.find(c => c.id === 'cF'); return !c || c.failed; }));
};
