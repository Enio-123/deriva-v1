// Teste rápido do Kraken e do Olho do Mar. uso: node tools/smoke2.js tools/smoke_kraken.js
module.exports = async ({ page, ev, shot, steps, check, logs }) => {
  const t0 = Date.now();
  await ev(() => window.__deriva.Game.newExpedition(12345));
  console.log('nova expedição em', Date.now() - t0, 'ms');
  await steps(20);
  const lair = await ev(() => window.__deriva.Kraken.lair);
  check('Fossa do Kraken existe', !!lair, JSON.stringify(lair));
  // leva o barco até perto da fossa
  await ev(L => { const D = window.__deriva, G = D.Game, b = G.boat, p = G.player; b.x = L.x + 300; b.y = L.y; b.v = 0; b.ang = Math.PI; G.cam.x = b.x; G.cam.y = b.y; p.aboard = true; G.seatPlayer(); D.step(20); }, lair);
  check('Kraken acordou', await ev(() => !!window.__deriva.Kraken.f));
  await steps(240);
  check('tentáculos saíram', await ev(() => window.__deriva.Kraken.f && window.__deriva.Kraken.f.tents.length > 0), await ev(() => window.__deriva.Kraken.f && window.__deriva.Kraken.f.tents.map(t => t.st).join(',')));
  await shot('kraken_tentaculos');
  // agarra: o barco quase para e o casco cai
  const grab = await ev(() => {
    const D = window.__deriva, K = D.Kraken, F = K.f, b = D.Game.boat;
    b.hull = b.hullMax; b.v = 30;
    const T = K.makeTent(F, b.x + 40, b.y, 'livre'); T.st = 'agarra'; T.t = 0; T.life = 20; T.h = 26; F.tents.push(T);
    const h0 = b.hull; D.step(90);
    return { h0, h1: b.hull, v: b.v, st: T.st, T };
  });
  check('tentáculo agarrou o casco', grab.h1 < grab.h0 && grab.v < 10, JSON.stringify({ h0: grab.h0, h1: grab.h1, v: grab.v }));
  await shot('kraken_agarra');
  // corta com a espada (clique perto do tentáculo)
  const cut = await ev(() => {
    const D = window.__deriva, K = D.Kraken, F = K.f, G = D.Game;
    const T = F.tents.find(t => t.st === 'agarra' && !t.dead);
    let n = 0; while (T && !T.dead && n < 10) { D.Ferramentas.boatCd = 0; K.tryCut(G, { x: T.x, y: T.y }); n++; }
    return { dead: T ? T.dead : null, n };
  });
  check('cortou o tentáculo', cut.dead === true, JSON.stringify(cut));
  // bate: a sombra avisa e o casco leva
  const slam = await ev(() => {
    const D = window.__deriva, K = D.Kraken, F = K.f, b = D.Game.boat;
    for (const t of F.tents) t.dead = true;
    b.hull = b.hullMax; b.v = 0;
    const T = K.makeTent(F, b.x + 50, b.y + 20, 'livre'); T.st = 'prepara'; T.t = 0; T.life = 1.2; T.tx = b.x; T.ty = b.y; T.h = 46; F.tents.push(T);
    F.spawnT = 99;
    D.step(40); return { h: b.hull };
  });
  await shot('kraken_sombra');
  await steps(60);
  check('tentáculo bateu no casco', await ev(() => window.__deriva.Game.boat.hull <= window.__deriva.Game.boat.hullMax - 14), await ev(() => window.__deriva.Game.boat.hull));
  // olho: arpão pelo controle (mira com o analógico)
  await ev(() => { const D = window.__deriva, K = D.Kraken, F = K.f, b = D.Game.boat; D.Inv.d.up.arpao = 1; b.hull = b.hullMax; const E = F.eye; E.st = 'aberto'; E.t = 5; E.x = b.x + 120; E.y = b.y; F.spawnT = 99; for (const t of F.tents) t.dead = true; D.step(2); });
  await shot('kraken_olho');
  const hp0 = await ev(() => window.__deriva.Kraken.f.hp);
  await ev(() => { const D = window.__deriva, G = D.Game, E = D.Kraken.f.eye; D.render(1); const v = G.worldToView(E.x, E.y); D.mouseAt(v.x * 2, v.y * 2); D.Input.lastDevice = 'kb'; D.Ferramentas.boatCd = 0; D.tap('KeyJ'); D.step(1); D.step(40); });
  check('arpão acertou o olho', await ev(h => window.__deriva.Kraken.f && window.__deriva.Kraken.f.hp < h, hp0), await ev(() => window.__deriva.Kraken.f && window.__deriva.Kraken.f.hp));
  // vence
  await ev(() => { const D = window.__deriva, K = D.Kraken, F = K.f, b = D.Game.boat; F.hp = 2; const E = F.eye; E.st = 'aberto'; E.t = 5; E.x = b.x + 60; E.y = b.y; K.hitAt(E.x, E.y, 5, 5); D.step(10); });
  check('Kraken afundou', await ev(() => !window.__deriva.Kraken.f && !!window.__deriva.Kraken.relic));
  await shot('kraken_venceu');
  await ev(() => { const D = window.__deriva, K = D.Kraken, b = D.Game.boat; b.x = K.relic.x; b.y = K.relic.y; D.step(3); });
  check('pegou a Tinta do Kraken', await ev(() => window.__deriva.Inv.hasRelic('kraken')));
  // Olho do Mar: 8 relíquias
  await ev(() => { const D = window.__deriva; D.Inv.d.reliquias = ['engolidor', 'zelador', 'matriarca', 'coroa', 'esporos', 'brasa', 'capitao', 'kraken']; D.Olho.check(); D.step(2); });
  check('Olho do Mar abriu', await ev(() => window.__deriva.Inv.d.olhoAberto === true));
  await ev(() => { window.__deriva.tap('Tab'); window.__deriva.step(2); });
  await shot('carta_olho');
  await ev(() => { window.__deriva.HUD.clearMenus(); window.__deriva.step(2); });
  const O = await ev(() => window.__deriva.Olho.pos);
  await ev(O => { const D = window.__deriva, G = D.Game, b = G.boat; b.x = O.x + 380; b.y = O.y; b.v = 0; b.hull = b.hullMax = 400; G.cam.x = b.x; G.cam.y = b.y; D.step(20); }, O);
  check('Kraken ancião acordou', await ev(() => window.__deriva.Kraken.f && window.__deriva.Kraken.f.kind === 'anciao'));
  await steps(200);
  await shot('anciao_fase1');
  check('redemoinho puxa o barco', await ev(O => Math.hypot(window.__deriva.Game.boat.x - O.x, window.__deriva.Game.boat.y - O.y) < 380, O), await ev(O => Math.round(Math.hypot(window.__deriva.Game.boat.x - O.x, window.__deriva.Game.boat.y - O.y)), O));
  // fase 2: guardiões
  await ev(() => { const D = window.__deriva, F = D.Kraken.f; F.hp = 39; D.Game.boat.hull = 400; D.step(30); });
  check('fase 2 com guardiões', await ev(() => window.__deriva.Kraken.f.phase === 2 && window.__deriva.Kraken.f.guards.length === 4));
  await ev(() => { const D = window.__deriva, F = D.Kraken.f; const b = D.Game.boat; b.x = F.x + 160; b.y = F.y; D.Game.cam.x = F.x + 60; D.Game.cam.y = F.y; D.step(30); });
  await shot('anciao_fase2');
  await ev(() => { const D = window.__deriva, K = D.Kraken, F = K.f; for (const g of F.guards) K.hitTent(g, 99); D.step(60); });
  check('olho abre sem guardiões', await ev(() => window.__deriva.Kraken.eyeOpen()), await ev(() => window.__deriva.Kraken.f.eye.st));
  // fase 3 e vitória
  await ev(() => { const D = window.__deriva, K = D.Kraken, F = K.f; F.hp = 19; D.Game.boat.hull = 400; D.step(30); });
  check('fase 3', await ev(() => window.__deriva.Kraken.f && window.__deriva.Kraken.f.phase === 3));
  await steps(60);
  await shot('anciao_fase3');
  await ev(() => { const D = window.__deriva, K = D.Kraken, F = K.f, b = D.Game.boat; F.hp = 1; const E = F.eye; E.st = 'aberto'; E.t = 5; E.x = b.x + 60; E.y = b.y; K.hitAt(E.x, E.y, 5, 5); D.step(5); });
  check('zerou: tela final', await ev(() => window.__deriva.Inv.d.zerou && window.__deriva.HUD.menu && window.__deriva.HUD.menu.title === 'O MAR ESTÁ ABERTO'));
  await shot('final');
  await ev(() => { window.__deriva.tap('Enter'); window.__deriva.step(3); });
  check('continua no mar depois de zerar', await ev(() => !window.__deriva.HUD.menu && window.__deriva.Game.scene === 'mar' && window.__deriva.Game.mode === 'play'));
};
