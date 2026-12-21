// ============================================================
// INÍCIO: carrega tudo, roda o laço (lógica a 60 passos fixos por
// segundo, desenho a cada quadro da tela) e expõe ganchos de teste.
// ============================================================
(function boot() {
  const msg = document.getElementById('msg');
  const fail = (e) => {
    msg.hidden = false;
    msg.textContent = 'Não foi possível iniciar o DERIVA. ' + (e && e.message ? e.message : e);
    window.__err = String(e && e.message ? e.message : e);
    console.error(e);
  };
  const STEP = 1 / 60;
  let last = performance.now(), acc = 0, running = true;
  try {
    Settings.load();
    const canvas = document.getElementById('gl');
    // placa de vídeo reiniciou: para o jogo (nada acontece sem você ver) e esconde o HUD
    canvas.addEventListener('webglcontextlost', ev => {
      ev.preventDefault();
      running = false;
      if (Game.mode === 'play') Game.mode = 'pause';
      document.getElementById('hud').style.visibility = 'hidden';
      msg.hidden = false;
      msg.textContent = 'A placa de vídeo reiniciou. Recarregue a página (F5) para voltar a jogar.';
    });
    Input.init(canvas);
    Remap.load();
    const atlas = Sprites.build(PX);
    Renderer.init(canvas, atlas);
    HUD.init(document.getElementById('hud'));
    HUD.place();
    Cena.init(); Cena.place();
    Registro.load(); Inv.reset(); Mundo2.reset();
    window.addEventListener('resize', () => { Renderer.resize(); HUD.place(); Cena.place(); });
    document.addEventListener('fullscreenchange', () => { Renderer.resize(); HUD.place(); Cena.place(); });
    Dyn.reset();
    Game.setupTitle();
    // primeira vez: calibrar o brilho antes do menu
    if (!Settings.data.calibrado) Game.openCalibration(true);
    applyHudFilter();
    msg.hidden = true;

    const render = (steps) => {
      // cenas desenhadas em 2D (porto, fundo do mar, selva): o WebGL não desenha nada por baixo
      Cena.draw();
      if (Cena.is2D()) { if (steps > 0) Game.splats.length = 0; HUD.draw(); return; }
      const F = Game.buildFrame();
      // a água (ondulações) avança junto com a lógica, não com a taxa de quadros da tela
      F.simSteps = Game.mode === 'pause' ? 0 : steps;
      Renderer.render(F);
      if (steps > 0) Game.splats.length = 0;
      HUD.draw();
    };
    const frame = (now) => {
      if (!running) return;
      requestAnimationFrame(frame);
      // limite de FPS: pula quadros da tela até a hora do próximo
      if (!FrameLimit.allow(now, Settings.data.fpsMax)) return;
      let dt = (now - last) / 1000; last = now;
      Dyn.frame(dt, Game.mode === 'play');
      if (dt > 0.25) dt = 0.25;
      try { Som.update(dt); } catch (e) { }
      acc += dt;
      let n = 0;
      try {
        while (acc >= STEP && n < 5) { Input.poll(); Game.update(STEP); acc -= STEP; n++; }
        if (n >= 5) acc = 0;
        render(n);
      } catch (e) { running = false; fail(e); }
    };
    requestAnimationFrame(frame);

    // pausa sozinho quando a janela perde o foco
    // e guarda a expedição (se o navegador fechar, não perde)
    document.addEventListener('visibilitychange', () => { if (document.hidden && (Game.mode === 'play' || Game.mode === 'pause') && Net.role !== 'guest') Save.write(Game, 'auto'); if (document.hidden && Game.mode === 'play') Game.openPause(); });
    window.addEventListener('pagehide', () => { if ((Game.mode === 'play' || Game.mode === 'pause') && Net.role !== 'guest') Save.write(Game, 'auto'); Net.close(); });
    window.addEventListener('blur', () => { if (Game.mode === 'play') Game.openPause(); });

    // ganchos para testes automáticos (não mudam o jogo normal)
    window.__deriva = {
      Game, World, Renderer, Input, HUD, Particles, Save, Settings, Gfx, Dyn, Vida, Plantas, FrameLimit, Net, Signal, Character,
      Inv, Registro, Mar, Porto, Cena, Som, Mundo2, Carta, Masmorra, Ilhas, Ferramentas, Selva, Kraken, Olho,
      stopLoop() { running = false; },
      step(n) { for (let i = 0; i < (n || 1); i++) { Input.poll(); Game.update(STEP); } },
      render(n) { render(n == null ? 1 : n); },
      hold(code, on) { if (on) { Input.down.add(code); Input.pressedRaw.add(code); } else Input.down.delete(code); },
      press(code) { Input.pressedRaw.add(code); Input.down.add(code); setTimeout(() => Input.down.delete(code), 0); },
      tap(code) { Input.pressedRaw.add(code); },
      release(code) { Input.down.delete(code); },
      mouseAt(x, y) { Input.mouse.x = x; Input.mouse.y = y; Input.mouse.inside = true; Input.mouse.moved = true; },
    };
    window.__ready = true;
  } catch (e) { fail(e); }
})();
