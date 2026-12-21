// Teste rápido das etapas novas (mar, porto, carta, teclas). uso: node tools/smoke2.js
const { chromium } = require('playwright');
const path = require('path');
const file = path.resolve(__dirname, '..', 'dist', 'index.html');
const outDir = process.env.OUT || '/tmp/smoke';
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 960, height: 540 }, deviceScaleFactor: 1 });
  await page.addInitScript(() => { if (!localStorage.getItem('deriva:config')) localStorage.setItem('deriva:config', JSON.stringify({ v: 2, data: { calibrado: true, auto: false, px: 2 } })); });
  await page.addInitScript(seed => { let a = seed >>> 0; Math.random = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }, 777);
  const logs = [];
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') logs.push(m.type() + ': ' + m.text().slice(0, 400)); });
  page.on('pageerror', e => logs.push('pageerror: ' + e.message + '\n' + (e.stack || '').slice(0, 600)));
  await page.goto('file://' + file);
  await page.waitForFunction(() => window.__ready || window.__err, null, { timeout: 90000 });
  const err = await page.evaluate(() => window.__err || null);
  if (err) { console.log('ERRO AO INICIAR:', err); console.log(logs.join('\n')); await browser.close(); process.exit(1); }
  await page.evaluate(() => window.__deriva.stopLoop());
  const ev = (fn, a) => page.evaluate(fn, a);
  const shot = async n => { await ev(() => window.__deriva.render(1)); await page.screenshot({ path: path.join(outDir, n + '.png') }); console.log('foto', n); };
  const steps = n => ev(k => window.__deriva.step(k), n);
  const res = [];
  const check = (n, ok, info) => { res.push(ok); console.log((ok ? 'OK    ' : 'FALHA ') + n + (info ? ' -> ' + info : '')); };
  const script = process.argv[2];
  if (script) { await require(path.resolve(script))({ page, ev, shot, steps, check, logs }); }
  else {
    await ev(() => window.__deriva.Game.newExpedition(12345));
    await steps(60);
    await shot('mar');
    check('expedição começou', await ev(() => window.__deriva.Game.mode === 'play' && window.__deriva.Game.scene === 'mar'));
    // porto mais perto
    const port = await ev(() => { for (let r = 1; r < 6; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const isl = islandAt(i, j); if (isl && isl.port) return { i, j, cx: isl.cx, cy: isl.cy }; } return null; });
    check('tem porto perto', !!port, JSON.stringify(port));
    // leva o barco até o píer
    const pier = await ev(p => {
      const D = window.__deriva, G = D.Game, b = G.boat;
      b.x = p.cx + 600; b.y = p.cy; G.cam.x = b.x; G.cam.y = b.y; G.islandT = 0;
      D.step(30);
      const st = D.World.island(islandAt(p.i, p.j));
      if (!st.pier) return null;
      b.x = st.pier.end.x; b.y = st.pier.end.y; b.v = 0; b.sail = 0; G.cam.x = b.x; G.cam.y = b.y; G.islandT = 0;
      D.step(20);
      return { pier: st.pier.end, prompt: G.prompt };
    }, port);
    check('aviso de atracar', pier && pier.prompt === 'ATRACAR NO PORTO', JSON.stringify(pier));
    await shot('pier');
    await ev(() => { window.__deriva.tap('KeyE'); window.__deriva.step(1); window.__deriva.step(40); });
    check('entrou no porto', await ev(() => window.__deriva.Game.scene === 'porto'));
    await shot('porto');
    // anda até o estaleiro e abre
    await ev(() => { const P = window.__deriva.Porto; P.p.i = 10.5; P.p.j = 10.5; window.__deriva.step(2); });
    const pr = await ev(() => window.__deriva.Game.prompt);
    check('porta do estaleiro', pr === 'ENTRAR: ESTALEIRO', pr);
    await ev(() => { window.__deriva.tap('KeyE'); window.__deriva.step(2); });
    check('menu do estaleiro', await ev(() => window.__deriva.HUD.menu && window.__deriva.HUD.menu.title === 'ESTALEIRO'));
    await shot('estaleiro');
    await ev(() => { window.__deriva.Inv.d.conchas = 500; window.__deriva.Inv.d.mat.madeira = 20; const m = window.__deriva.HUD.menu; m.index = 1; window.__deriva.tap('Enter'); window.__deriva.step(2); });
    check('comprou casco nível 1', await ev(() => window.__deriva.Inv.lv('casco') === 1 && window.__deriva.Game.boat.hullMax === 150), await ev(() => window.__deriva.Inv.lv('casco') + ' ' + window.__deriva.Game.boat.hullMax));
    await ev(() => { window.__deriva.HUD.clearMenus(); window.__deriva.step(2); });
    // mercado, taverna
    await ev(() => { const P = window.__deriva.Porto; P.p.i = 9.5; P.p.j = 6.5; window.__deriva.step(2); window.__deriva.tap('KeyE'); window.__deriva.step(2); });
    check('mercado', await ev(() => window.__deriva.HUD.menu && window.__deriva.HUD.menu.title === 'MERCADO'));
    await shot('mercado');
    await ev(() => { window.__deriva.HUD.clearMenus(); const P = window.__deriva.Porto; P.p.i = 6.5; P.p.j = 5.5; window.__deriva.step(2); window.__deriva.tap('KeyE'); window.__deriva.step(2); });
    check('taverna', await ev(() => window.__deriva.HUD.menu && window.__deriva.HUD.menu.title === 'TAVERNA: CONTRATOS'));
    await shot('taverna');
    await ev(() => { window.__deriva.tap('Enter'); window.__deriva.step(2); });
    check('aceitou contrato', await ev(() => window.__deriva.Inv.d.contratos.length === 1), await ev(() => JSON.stringify(window.__deriva.Inv.d.contratos.map(c => c.kind))));
    await ev(() => { window.__deriva.HUD.clearMenus(); window.__deriva.step(2); });
    // carta
    await ev(() => { window.__deriva.tap('Tab'); window.__deriva.step(2); });
    check('carta abriu no porto', await ev(() => !!(window.__deriva.HUD.menu && window.__deriva.HUD.menu.carta)));
    await shot('carta');
    for (const t of [1, 2, 3]) { await ev(t => { window.__deriva.HUD.menu.setTab(t); window.__deriva.step(1); }, t); await shot('carta' + t); }
    await ev(() => { window.__deriva.HUD.clearMenus(); window.__deriva.step(2); });
    // zarpar
    await ev(() => { const P = window.__deriva.Porto; P.p.i = 6.5; P.p.j = 15.6; window.__deriva.step(2); window.__deriva.tap('KeyE'); window.__deriva.step(1); window.__deriva.step(40); });
    check('zarpou', await ev(() => window.__deriva.Game.scene === 'mar' && window.__deriva.Game.player.aboard));
    await steps(120);
    await shot('depois');
    // salvar e continuar
    const sv = await ev(() => { const D = window.__deriva; D.Save.write(D.Game, 'sair'); const d = D.Save.peek(); return d && d.ext && d.ext.inv.up.casco; });
    check('salvou com melhorias', sv === 1, String(sv));
    // opções: aba som
    await ev(() => { const D = window.__deriva; D.HUD.openMenu(D.Game.optionsMenu()); D.HUD.menu.setTab(4); D.step(1); });
    await shot('opcoes_som');
    await ev(() => { const D = window.__deriva; D.HUD.clearMenus(); D.HUD.openMenu(Remap.menu()); D.step(1); });
    await shot('teclas');
    await ev(() => { const D = window.__deriva; D.HUD.clearMenus(); D.HUD.showPage('GARRAFA COM MENSAGEM 1 DE 20', DIARIO[0], 'Página nova no diário'); D.step(1); });
    await shot('garrafa');
  }
  console.log(logs.length ? 'CONSOLE:\n' + logs.join('\n') : 'console limpo');
  console.log(res.filter(Boolean).length + '/' + res.length + ' ok');
  await browser.close();
})();
