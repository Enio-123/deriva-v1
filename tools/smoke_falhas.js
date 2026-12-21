// Repete só os testes do gametest que falharam na 0.2.0. uso: node tools/smoke2.js tools/smoke_falhas.js
module.exports = async ({ page, ev, shot, steps, check, logs }) => {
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
      landOn(isl) {
        const G = D.Game, p = G.player, b = G.boat;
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
    };
    T.toClient = (x, y) => { const G = D.Game, R = D.Renderer, v = G.worldToView(x, y), k = R.scale * PX; return { x: (R.offset[0] + v.x * k) / R.dpr, y: (R.offset[1] + v.y * k) / R.dpr }; };
    T.click = (x, y, hold) => { const c = T.toClient(x, y); D.mouseAt(c.x, c.y); D.tap('Mouse0'); if (hold) D.hold('Mouse0', true); };
    T.clean = () => { Input.down.clear(); Input.pressedRaw.clear(); Input.lastDevice = 'kb'; D.Game.hitStop = 0; };
    D.Game.newExpedition(+(window.__SEEDX || 151461)); D.step(30);
  });
  {
    const r = await ev(() => {
      const D = window.__deriva, G = D.Game, p = G.player, b = G.boat;
      G.wState = 3; G.wTimer = 1e9; Object.assign(G.weather, { cloud: 1, rain: 1, storm: 1 }); G.windSpd = 38;
      T.landOn(islandAt(0, 0));
      p.aboard = false; b.v = 0; b.vl = 0; b.sail = 0;
      const bx = b.x, by = b.y;
      for (let i = 0; i < 60 * 180; i++) { D.step(1); p.food = 100; p.hp = p.maxHp; p.inv = 1; if (p.dead) break; }
      G.wState = 0; Object.assign(G.weather, { cloud: 0.1, rain: 0, storm: 0 }); G.windSpd = 17;
      return { moved: +Math.hypot(b.x - bx, b.y - by).toFixed(2), dead: p.dead, why: G.deathReason, water: +(b.water || 0).toFixed(1), hull: +b.hull.toFixed(1), sunk: !!b.sunk };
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
      return { pen0: +pen0.toFixed(2), pen1: +hullPen(b.x, b.y, b.ang).toFixed(2), moved: Math.round(Math.hypot(b.x - x0, b.y - y0)), sunk: !!b.sunk };
    });
    check('barco encalhado sai virando e remando', r.pen1 === 0 && r.moved > 15, JSON.stringify(r));
  }
  {
    const r = await ev(() => {
      const D = window.__deriva, G = D.Game, p = G.player;
      const isl = T.findIsland(2, 200); if (!isl) return { skip: true };
      T.landOn(isl);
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
      return { off, on, dead: p.dead, mode: G.mode, scene: G.scene };
    });
    check('lanterna ilumina debaixo das árvores à noite', r.skip || r.on > r.off * 1.25 + 4, JSON.stringify(r));
    await shot('falha_lanterna');
  }
  {
    const r = await ev(() => {
      const D = window.__deriva, G = D.Game, p = G.player;
      T.landOn(islandAt(0, 0)); p.food = 0; p.hp = 1; p.inv = 0;
      hurtPlayer(p, 1, p.x + 5, p.y, 'combate');
      D.step(100);
      const reason = G.deathReason;
      D.tap('Space'); D.step(1); D.tap('KeyE'); D.step(1);
      const still = G.mode;
      D.step(60); D.tap('Enter'); D.step(3);
      return { reason, still, after: G.mode };
    });
    check('causa da morte certa e tela de fim não é pulada', r.reason === 'VOCÊ CAIU EM COMBATE' && r.still === 'dead' && r.after === 'play', JSON.stringify(r));
  }
  {
    const r = await ev(() => {
      const D = window.__deriva, G = D.Game;
      T.clean(); D.HUD.clearMenus(); G.newExpedition(778); D.step(2); D.render(); const p = G.player, b = G.boat;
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
      const hull0 = b.hull, hmax0 = b.hullMax;
      G.cam.x = (b.x + tgt.x) / 2; G.cam.y = (b.y + tgt.y) / 2; D.step(1); D.render();
      T.click(tgt.x, tgt.y); D.step(1);
      const course = !!b.course;
      let landed = false, maxV = 0, log = [];
      let lastHull = b.hull;
      for (let i = 0; i < 60 * 40 && !landed; i++) { D.step(1); if (b.hull !== lastHull) { log.push(i + ':' + lastHull.toFixed(1) + '>' + b.hull.toFixed(1) + ' v' + b.v.toFixed(0)); lastHull = b.hull; } maxV = Math.max(maxV, Math.abs(b.v)); if (!p.aboard) landed = true; G.cam.x = b.x; G.cam.y = b.y; }
      for (let i = 0; i < 60 * 6; i++) { D.step(1); if (b.hull !== lastHull) { log.push('d' + i + ':' + lastHull.toFixed(1) + '>' + b.hull.toFixed(1)); lastHull = b.hull; } }
      return { d: Math.round(tgt.d), course, landed, hull0, hmax0, hull: +b.hull.toFixed(1), hmax: b.hullMax, maxV: +maxV.toFixed(1), walk: +Math.hypot(p.x - tgt.x, p.y - tgt.y).toFixed(1), log: log.slice(0, 12).join(' ') };
    });
    check('clique na terra longe: navega até a beira, não bate o casco e desembarca', r.skip || (r.course && r.landed && r.hull >= 99.9), JSON.stringify(r));
  }
  {
    const r = await ev(() => {
      const D = window.__deriva, G = D.Game, p = G.player;
      const isl = islandAt(0, 0);
      const set = id => { p.race = id; const R = raceRules(p); p.maxHp = R.maxHp || 6; p.hp = p.maxHp; p.dead = false; p.inv = 0; p.kx = p.ky = 0; p.downT = 0; p.burnT = 0; p.dodgeT = 0; p.dodgeCd = 0; p.atkT = -1; p.clickMv = null; p.wet = 0; };
      const keepS = Object.assign({}, Character.style); Character.rebuild(Object.assign({}, keepS, { race: 10, skin: 0 }));
      set('gato'); T.landOn(isl); Input.mouse.inside = false; p.aim = 0; p.oct = 0; p.moving = false; D.step(60); p.aim = 0; p.oct = 0; D.step(30);
      const ch = p.ctail || [], tip = ch[ch.length - 1] || { x: p.x, h: 0 }, root = ch[0] || { x: p.x, h: 0 };
      const res = { n: ch.length, oct: p.oct, atras: +Math.max(...ch.map(q => p.x - q.x)).toFixed(1), sobe: +(tip.h - root.h).toFixed(1), wind: [+G.wind.x.toFixed(1), +G.wind.y.toFixed(1)] };
      Character.rebuild(keepS); set('humano');
      return res;
    });
    check('raça: rabo do gato sai para trás e sobe (de lado)', r.n === 7 && r.atras >= 3.5 && r.sobe >= 3.5, JSON.stringify(r));
  }
  check('sem erros no console', logs.filter(l => !/GPU stall|GL Driver|Automatic fallback/.test(l)).length === 0, logs.slice(0, 3).join(' | '));
};
