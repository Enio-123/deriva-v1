// Teste rápido da mata fechada (primeira pessoa) e da Matriarca. uso: node tools/smoke2.js tools/smoke_selva.js
module.exports = async ({ page, ev, shot, steps, check, logs }) => {
  await ev(() => window.__deriva.Game.newExpedition(12345));
  await steps(30);
  const w = await ev(() => { for (let r = 1; r < 12; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue; const isl = islandAt(i, j); if (isl && isl.wild) return { i, j }; } return null; });
  check('tem ilha selvagem', !!w, JSON.stringify(w));
  const tr = await ev(f => {
    const D = window.__deriva, G = D.Game, p = G.player;
    const isl = islandAt(f.i, f.j), st = D.World.island(isl);
    if (!st.trail) return null;
    p.aboard = false; p.swim = false; p.x = st.trail.x; p.y = st.trail.y + 8; p.z = heightAt(p.x, p.y);
    G.cam.x = p.x; G.cam.y = p.y; G.islandT = 0; D.step(30);
    return { trail: st.trail, prompt: G.prompt };
  }, w);
  check('trilha da mata', tr && tr.prompt === 'ENTRAR NA MATA FECHADA', JSON.stringify(tr));
  await shot('trilha');
  await ev(() => { window.__deriva.tap('KeyE'); window.__deriva.step(1); window.__deriva.step(50); });
  check('entrou na mata', await ev(() => window.__deriva.Game.scene === 'selva'));
  await shot('selva_entrada');
  // anda para a frente 2 s
  await ev(() => { const D = window.__deriva; D.hold('KeyW', true); D.step(120); D.hold('KeyW', false); D.step(5); });
  const pos = await ev(() => { const P = window.__deriva.Selva.d.p; return P.x.toFixed(2) + ',' + P.y.toFixed(2); });
  console.log('posição depois de andar', pos);
  await shot('selva_andou');
  // lanterna acesa
  await ev(() => { const D = window.__deriva; D.Inv.d.tool = 'lanterna'; D.tap('KeyF'); D.step(3); });
  check('lanterna acendeu', await ev(() => window.__deriva.Game.player.lantern));
  await shot('selva_lanterna');
  // a Matriarca acorda (força o tempo lá dentro)
  await ev(() => { const S = window.__deriva.Selva; S.d.t = 45; window.__deriva.step(2); });
  check('Matriarca apareceu', await ev(() => !!window.__deriva.Selva.d.mat));
  // espera ela surgir e olhar
  let st = '';
  for (let k = 0; k < 40; k++) { st = await ev(() => { window.__deriva.step(6); const M = window.__deriva.Selva.d.mat; return M.state; }); if (st === 'olha') break; }
  check('ela olha do escuro', st === 'olha', st);
  await shot('matriarca_olha_luz');
  await ev(() => { const D = window.__deriva; D.tap('KeyF'); D.step(3); });
  await shot('matriarca_olha_escuro');
  await ev(() => { const D = window.__deriva; D.tap('KeyF'); D.step(1); });
  // bote: põe ela a 3 células na frente e manda pular
  const hp0 = await ev(() => window.__deriva.Selva.d.mat.hp);
  await ev(() => {
    const S = window.__deriva.Selva, D = S.d, P = D.p, M = D.mat;
    // vira para um corredor livre
    let best = 0, ba = P.a; for (let a = 0; a < 6.28; a += 0.1) { let wd = 0; while (wd < 6 && !S.wall(P.x + Math.cos(a) * wd, P.y + Math.sin(a) * wd)) wd += 0.1; if (wd > best) { best = wd; ba = a; } }
    P.a = ba; const d = Math.min(3, best - 0.5);
    M.x = P.x + Math.cos(ba) * d; M.y = P.y + Math.sin(ba) * d; M.vis = 1; M.state = 'prepara'; M.t = 0.05; M.feint = false;
    window.__deriva.step(4);
  });
  let hit = false;
  for (let k = 0; k < 40; k++) {
    const r = await ev(() => { const S = window.__deriva.Selva, D = S.d, P = D.p, M = D.mat; const d = Math.hypot(M.x - P.x, M.y - P.y); if (M.state === 'bote' && d < 1.4) { window.__deriva.tap('KeyJ'); } window.__deriva.step(1); return { s: M.state, d }; });
    if (r.s === 'tonta') { hit = true; break; }
  }
  await shot('matriarca_tonta');
  check('golpe na hora certa deixa ela tonta', hit);
  check('tirou vida', await ev(h => window.__deriva.Selva.d.mat.hp < h, hp0), await ev(() => window.__deriva.Selva.d.mat.hp));
  // bote sem golpe: machuca
  await ev(() => { const P = window.__deriva.Game.player; P.inv = 0; P.hp = 3; });
  await ev(() => { const S = window.__deriva.Selva, D = S.d, P = D.p, M = D.mat; M.x = P.x + Math.cos(P.a) * 2.5; M.y = P.y + Math.sin(P.a) * 2.5; M.state = 'prepara'; M.t = 0.05; M.feint = false; window.__deriva.step(80); });
  check('bote sem golpe machuca', await ev(() => window.__deriva.Game.player.hp === 2), await ev(() => window.__deriva.Game.player.hp));
  // vence
  await ev(() => { const S = window.__deriva.Selva, D = S.d, M = D.mat; M.hp = 0; S.matDown(D, M); window.__deriva.step(10); });
  await shot('matriarca_caiu');
  await ev(() => { const S = window.__deriva.Selva, D = S.d; D.p.x = D.relic.x - 0.3; D.p.y = D.relic.y; window.__deriva.step(2); window.__deriva.tap('KeyE'); window.__deriva.step(2); });
  check('pegou o Olho da Matriarca', await ev(() => window.__deriva.Inv.hasRelic('matriarca')));
  // sai pelo poste
  await ev(() => { const S = window.__deriva.Selva, D = S.d, q = D.sprites.find(s => s.kind === 'poste'); D.p.x = q.x; D.p.y = q.y - 0.4; window.__deriva.step(2); });
  check('aviso de sair', await ev(() => window.__deriva.Game.prompt === 'SAIR DA MATA'), await ev(() => window.__deriva.Game.prompt));
  await ev(() => { window.__deriva.tap('KeyE'); window.__deriva.step(1); window.__deriva.step(50); });
  check('saiu da mata', await ev(() => window.__deriva.Game.scene === 'mar' && !window.__deriva.Game.player.away));
  await shot('saiu_mata');
};
