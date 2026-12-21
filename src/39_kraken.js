// ============================================================
// ETAPAS 5 E 6: O KRAKEN E O OLHO DO MAR
// Fossa do Kraken: um ponto fixo de mar aberto, com uma caveira na
// carta desde o começo. Chegando de barco, ele acorda: tentáculos saem
// da água e balançam (dá para acertar), agarram o casco (o barco quase
// para e o casco racha: clique no tentáculo para cortar com a espada)
// ou sobem e batem (a sombra na água avisa: saia de baixo). O olho
// aparece na superfície de tempos em tempos: arpão ou canhão no olho.
// Olho do Mar (zerar): com as 8 relíquias, um redemoinho aparece na
// carta. No meio mora o Kraken ancião: 3 fases e o redemoinho puxa o
// barco. Vencer = tela final, e o mar continua aberto.
// ============================================================
const KR_ARENA = 760;
function krSpot(seed, dmin, dmax) {
  const r = makeRng(seed);
  for (let k = 0; k < 300; k++) {
    const a = r() * Math.PI * 2, d = dmin + r() * (dmax - dmin);
    const ci = Math.round(Math.cos(a) * d), cj = Math.round(Math.sin(a) * d);
    if (islandAt(ci, cj)) continue;
    const x = (ci + 0.5) * CELL, y = (cj + 0.5) * CELL;
    let deep = true;
    for (let rr = 0; rr <= 440 && deep; rr += 110) for (let q = 0; q < 16; q++) { const aa = q / 16 * Math.PI * 2; if (terrainAt(x + Math.cos(aa) * rr, y + Math.sin(aa) * rr).h > -3) { deep = false; break; } }
    if (deep) return { x, y };
  }
  return { x: (Math.round(dmax) + 0.5) * CELL, y: 0.5 * CELL };
}
const Kraken = {
  f: null, lair: null, relic: null,
  reset() { this.f = null; this.relic = null; this.lair = krSpot(WORLD_SEED + 4141, 3, 5.2); },
  name() { return this.f && this.f.kind === 'anciao' ? 'KRAKEN ANCIÃO' : 'KRAKEN'; },

  // ---------- começo e fim da luta ----------
  start(kind, at) {
    const anc = kind === 'anciao';
    this.f = {
      kind, x: at.x, y: at.y, hp: anc ? 60 : 30, max: anc ? 60 : 30, phase: 1, t: 0,
      tents: [], spawnT: 1.2, eye: { st: 'fundo', t: 3, x: at.x, y: at.y, flash: 0 }, ink: 0, pull: 0,
      guards: [], boltT: 4, grabSnd: 0, intro: 2.2,
    };
    tocarSom('rugido'); Game.shake(6, 2.2); Input.rumble(0.8, 900);
    HUD.toast(anc ? 'O KRAKEN ANCIÃO' : 'O KRAKEN', anc ? 'O Olho do Mar acordou' : BESTIARIO.kraken[1]);
    Registro.bicho('kraken', 1);
    Game.showHint('kraken');
    if (Inv.lv('arpao') <= 0 && Inv.lv('canhoes') <= 0) HUD.toast('Sem arpão nem canhão', 'Dá para cortar tentáculos, mas o olho fica longe: o estaleiro vende o arpão');
  },
  retreat() {
    if (!this.f) return;
    HUD.toast(this.f.kind === 'anciao' ? 'O ancião voltou para o fundo' : 'O Kraken voltou para o fundo', 'Volte quando estiver pronto');
    this.f = null;
  },

  // ---------- a cada passo no mar ----------
  update(dt, G) {
    if (G.scene !== 'mar') return;
    const p = G.player, b = G.boat;
    this.updateRelic(dt, G, p, b);
    if (!this.f) {
      if (p.aboard && !b.sunk && !p.dead && G.mode === 'play') {
        const L = this.lair, O = Olho.pos;
        if (L && Inv.d.chefes.indexOf('kraken') < 0 && Math.hypot(b.x - L.x, b.y - L.y) < 340) this.start('kraken', L);
        else if (O && Olho.open() && !Inv.d.zerou && Math.hypot(b.x - O.x, b.y - O.y) < 420) this.start('anciao', O);
      }
      return;
    }
    const F = this.f, anc = F.kind === 'anciao';
    F.t += dt;
    if (F.intro > 0) F.intro -= dt;
    const ref = p.aboard ? b : p;
    if (b.sunk || p.dead || Math.hypot(ref.x - F.x, ref.y - F.y) > KR_ARENA + 260) { this.retreat(); return; }
    // fases
    const frac = F.hp / F.max;
    const want = anc ? (frac > 0.67 ? 1 : frac > 0.34 ? 2 : 3) : (frac > 0.5 ? 1 : 2);
    if (want > F.phase) this.nextPhase(F, want);
    // redemoinho do ancião: puxa e gira o barco
    if (anc) {
      const dx = F.x - b.x, dy = F.y - b.y, l = Math.hypot(dx, dy) || 1;
      F.pull = [0, 12, 20, 30][F.phase] * clamp(l / 300, 0.4, 1.2);
      if (!b.sunk) { b.x += (dx / l * F.pull + -dy / l * F.pull * 0.7) * dt; b.y += (dy / l * F.pull + dx / l * F.pull * 0.7) * dt; }
      // braços de espuma girando para o centro
      for (let k = 0; k < 4; k++) {
        const arm = k % 3, rr = 30 + ((F.t * 70 + k * 83) % 340), a = -F.t * 0.8 + arm * Math.PI * 2 / 3 + rr * 0.02;
        if (Game.renderCam && Math.abs(F.x + Math.cos(a) * rr - b.x) < 300) G.splat(F.x + Math.cos(a) * rr, F.y + Math.sin(a) * rr, 3, 0.35);
      }
      if (F.phase === 3) {
        F.boltT -= dt;
        if (F.boltT <= 0) { F.boltT = 2.5 + Math.random() * 3; tocarSom('trovao'); G.flashLights.push({ x: b.x + (Math.random() - 0.5) * 300, y: b.y + (Math.random() - 0.5) * 200, z: 80, r: 420, c: [2.2, 2.3, 2.8], t: 0, life: 0.18 }); }
      }
    }
    F.ink = Math.max(0, F.ink - dt * 0.08);
    this.updateEye(dt, G, F, b, anc);
    this.updateTents(dt, G, F, b, anc);
    // guardiões do olho (ancião, fase 2): enquanto houver um em pé, o olho fica fechado
    HUD.bossBar(this.name(), F.hp / F.max, this.eyeOpen() ? '#f0c46a' : '#b0402a');
  },
  nextPhase(F, n) {
    F.phase = n;
    tocarSom('chefe_fase'); tocarSom('rugido'); Game.shake(6, 1.4);
    if (F.kind === 'anciao') {
      if (n === 2) {
        HUD.toast('FASE 2', 'Quatro tentáculos guardam o olho: corte todos');
        F.guards = [0, 1, 2, 3].map(i => this.makeTent(F, F.x + Math.cos(i * Math.PI / 2 + 0.4) * 70, F.y + Math.sin(i * Math.PI / 2 + 0.4) * 70, 'guarda'));
        F.tents.push(...F.guards);
        F.eye.st = 'fundo'; F.eye.t = 99;
      }
      if (n === 3) { HUD.toast('FASE 3', 'Tempestade: o redemoinho puxa forte'); F.eye.st = 'fundo'; F.eye.t = 1.5; }
    } else HUD.toast('O KRAKEN FICOU FURIOSO', 'Tinta na água e mais tentáculos');
  },
  eyeOpen() { const E = this.f && this.f.eye; return !!E && (E.st === 'aberto' || E.st === 'sobe'); },

  // ---------- o olho ----------
  updateEye(dt, G, F, b, anc) {
    const E = F.eye;
    if (E.flash > 0) E.flash -= dt;
    E.t -= dt;
    if (anc && F.phase === 2) {
      // abre no meio do redemoinho quando os guardiões caem
      if (F.guards.every(g => g.dead)) {
        if (E.st === 'fundo') { E.st = 'sobe'; E.t = 0.6; E.x = F.x; E.y = F.y; tocarSom('rugido'); HUD.toast('O olho abriu', 'Agora: arpão ou canhão'); }
        else if (E.st === 'aberto' && E.t <= 0) {
          E.st = 'desce'; E.t = 0.6;
          F.guards = [0, 1, 2, 3].map(i => this.makeTent(F, F.x + Math.cos(i * Math.PI / 2 + F.t) * 70, F.y + Math.sin(i * Math.PI / 2 + F.t) * 70, 'guarda'));
          F.tents.push(...F.guards);
        }
      }
      if (E.st === 'sobe' && E.t <= 0) { E.st = 'aberto'; E.t = 5.5; }
      if (E.st === 'desce' && E.t <= 0) { E.st = 'fundo'; E.t = 99; }
      return;
    }
    if (E.st === 'fundo' && E.t <= 0) {
      // sobe longe o bastante para mirar, perto o bastante para acertar
      for (let k = 0; k < 20; k++) {
        const a = Math.random() * Math.PI * 2, d = 90 + Math.random() * 70;
        const x = b.x + Math.cos(a) * d, y = b.y + Math.sin(a) * d;
        if (terrainAt(x, y).h < -2 && Math.hypot(x - F.x, y - F.y) < KR_ARENA) { E.x = x; E.y = y; break; }
      }
      E.st = 'sobe'; E.t = 0.6; tocarSom('bolhas');
      for (let k = 0; k < 4; k++) G.splat(E.x + (Math.random() - 0.5) * 30, E.y + (Math.random() - 0.5) * 20, 5, 0.8);
    } else if (E.st === 'sobe' && E.t <= 0) { E.st = 'aberto'; E.t = anc ? (F.phase === 3 ? 2.2 : 3.2) : (F.phase === 2 ? 2.8 : 3.6); }
    else if (E.st === 'aberto' && E.t <= 0) { E.st = 'desce'; E.t = 0.6; }
    else if (E.st === 'desce' && E.t <= 0) { E.st = 'fundo'; E.t = anc ? (F.phase === 3 ? 3 : 4.5) : (F.phase === 2 ? 4.5 : 6); }
  },

  // ---------- tentáculos ----------
  makeTent(F, x, y, mode) {
    return { x, y, mode, st: 'sobe', t: 0, life: 0.8, hp: mode === 'guarda' ? 6 : F.kind === 'anciao' ? 7 : 5, max: 0, ph: Math.random() * 6.28, h: 0, flash: 0, dead: false, tx: x, ty: y };
  },
  updateTents(dt, G, F, b, anc) {
    const maxT = anc ? [0, 4, 4, 6][F.phase] : [0, 3, 4][F.phase];
    const alive = F.tents.filter(t => !t.dead && t.mode !== 'guarda').length;
    F.spawnT -= dt;
    if (F.intro <= 0 && F.spawnT <= 0 && alive < maxT) {
      F.spawnT = anc ? 1.6 : 2.4;
      const a = Math.random() * Math.PI * 2, d = 60 + Math.random() * 60;
      const x = b.x + Math.cos(a) * d, y = b.y + Math.sin(a) * d;
      if (terrainAt(x, y).h < -2) { F.tents.push(this.makeTent(F, x, y, 'livre')); tocarSom('tentaculo'); G.splat(x, y, 6, 1); }
    }
    let grabbing = 0;
    for (let i = F.tents.length - 1; i >= 0; i--) {
      const T = F.tents[i];
      T.t += dt; if (T.flash > 0) T.flash -= dt;
      if (T.dead) { T.h = Math.max(0, T.h - dt * 80); if (T.h <= 0) F.tents.splice(i, 1); continue; }
      const full = T.mode === 'guarda' ? 40 : 46;
      if (T.st === 'sobe') { T.h = full * Math.min(1, T.t / 0.8); if (T.t >= 0.8) { T.st = 'balanca'; T.t = 0; T.life = T.mode === 'guarda' ? 1e9 : 1.6 + Math.random() * 2; } }
      else if (T.st === 'balanca') {
        T.h = full;
        if (T.t >= T.life) {
          const d = Math.hypot(b.x - T.x, b.y - T.y);
          if (d < 95 && Math.random() < 0.55) { T.st = 'agarra'; T.t = 0; T.life = anc ? 9 : 7; tocarSom('tentaculo'); }
          else {
            // bate: mira onde o barco vai estar
            T.st = 'prepara'; T.t = 0; T.life = anc && F.phase === 3 ? 0.9 : 1.25;
            T.tx = b.x + Math.cos(b.ang) * b.v * 0.9; T.ty = b.y + Math.sin(b.ang) * b.v * 0.9;
          }
        }
      } else if (T.st === 'agarra') {
        grabbing++;
        // o tentáculo cruza o convés: o barco quase para e o casco racha
        const side = angDiff(b.ang, Math.atan2(T.y - b.y, T.x - b.x)) > 0 ? 1 : -1;
        const gx = b.x + Math.cos(b.ang + side * Math.PI / 2) * 24, gy = b.y + Math.sin(b.ang + side * Math.PI / 2) * 24;
        T.x += (gx - T.x) * Math.min(1, dt * 4); T.y += (gy - T.y) * Math.min(1, dt * 4);
        T.h = 26;
        b.v *= Math.exp(-2.5 * dt);
        b.hull = Math.max(0, b.hull - (anc ? 4 : 3) * dt);
        if (Math.random() < dt * 3) G.shake(1.5, 0.15);
        if (T.t >= T.life) { T.st = 'desce'; T.t = 0; }
      } else if (T.st === 'prepara') {
        T.h = full + 18 * Math.min(1, T.t / T.life);
        if (Math.random() < dt * 14) G.splat(T.tx + (Math.random() - 0.5) * 50, T.ty + (Math.random() - 0.5) * 30, 4, 0.4, true);
        if (T.t >= T.life) {
          T.st = 'bate'; T.t = 0;
          tocarSom('casco'); G.shake(5, 0.4);
          for (let k = 0; k < 5; k++) G.splat(T.tx + (Math.random() - 0.5) * 36, T.ty + (Math.random() - 0.5) * 22, 8, 1.4);
          Particles.burst(T.tx, T.ty, 4, 30, { c: [0.85, 0.92, 1, 0.9], speed: 70, up: 120, grav: 160, life: 0.9, lit: true });
          if (Math.hypot(b.x - T.tx, b.y - T.ty) < 38) {
            const dmg = anc ? 18 : 14;
            b.hull = Math.max(0, b.hull - dmg); b.water = Math.min(100, (b.water || 0) + 8);
            HUD.toast('O tentáculo bateu no barco', '-' + dmg + ' de casco');
            Input.rumble(1, 400);
          }
        }
      } else if (T.st === 'bate') {
        T.h = Math.max(0, 50 - T.t * 200);
        if (T.t > 0.5) { T.st = 'desce'; T.t = 0; }
      } else if (T.st === 'desce') {
        T.h = Math.max(0, T.h - dt * 60);
        if (T.h <= 0) F.tents.splice(i, 1);
      }
    }
    if (grabbing) {
      F.grabSnd -= dt;
      if (F.grabSnd <= 0) { F.grabSnd = 1.4; tocarSom('casco_raspa'); }
    }
    if (b.hull <= 0 && !b.sunk) G.onShipwreck();
  },
  // pontos do tentáculo (para desenhar e para acertar)
  segs(T, t) {
    const out = [], n = 10, b = Game.boat;
    for (let i = 0; i < n; i++) {
      const s = i / (n - 1);
      let x = T.x, y = T.y, z;
      if (T.st === 'agarra') {
        // arco por cima do casco
        const cx = b.x, cy = b.y;
        x = T.x + (cx - T.x) * s * 1.2; y = T.y + (cy - T.y) * s * 1.2;
        z = Math.sin(s * Math.PI) * T.h + 2;
      } else if (T.st === 'prepara' || T.st === 'bate') {
        const lean = T.st === 'bate' ? 1 : 0.15 * Math.min(1, T.t / T.life);
        x = T.x + (T.tx - T.x) * s * lean; y = T.y + (T.ty - T.y) * s * lean;
        z = s * T.h;
      } else {
        const sw = Math.sin(t * 2.2 + T.ph + s * 3) * 9 * s;
        x = T.x + sw; y = T.y + Math.cos(t * 1.7 + T.ph + s * 2) * 3 * s;
        z = s * T.h;
      }
      out.push({ x, y, z, v: s < 0.4 ? 0 : s < 0.75 ? 1 : 2, r: [7, 5, 3.4][s < 0.4 ? 0 : s < 0.75 ? 1 : 2] });
    }
    return out;
  },
  // tiros, bombas e espada chamam aqui: true se acertou o Kraken
  hitAt(x, y, r, dmg) {
    const F = this.f;
    if (!F) return false;
    const E = F.eye;
    if ((E.st === 'aberto' || E.st === 'sobe') && Math.hypot(E.x - x, E.y - y) < 13 + r) {
      F.hp = Math.max(0, F.hp - dmg); E.flash = 0.25;
      tocarSom('acerto_forte'); Game.shake(4, 0.3); Input.rumble(0.8, 200);
      HUD.popup('-' + dmg, E.x, E.y - 20, '#f0c46a');
      Particles.burst(E.x, E.y, 4, 16, { c: [0.6, 0.15, 0.25, 1], speed: 60, up: 60, grav: 120, life: 0.6, lit: true });
      if (F.phase >= 2) F.ink = Math.min(0.55, F.ink + 0.3);
      // dói: os tentáculos soltam o barco
      for (const T of F.tents) if (T.st === 'agarra') { T.st = 'desce'; T.t = 0; }
      if (E.st === 'aberto') E.t = Math.min(E.t, 0.6);
      if (F.hp <= 0) this.defeat();
      return true;
    }
    for (const T of F.tents) {
      if (T.dead || T.h < 8) continue;
      for (const s of this.segs(T, Game.time)) {
        if (s.z < 4) continue;
        if (Math.hypot(s.x - x, s.y - s.z * 0.5 - y) < s.r + r + 2 || Math.hypot(s.x - x, s.y - y) < s.r + r) { this.hitTent(T, dmg); return true; }
      }
    }
    return false;
  },
  hitTent(T, dmg) {
    T.hp -= dmg; T.flash = 0.18;
    tocarSom('acerto'); Game.shake(2, 0.15);
    if (T.hp <= 0) {
      T.dead = true; tocarSom('inimigo_morre');
      for (let k = 0; k < 3; k++) Game.splat(T.x + (Math.random() - 0.5) * 20, T.y + (Math.random() - 0.5) * 12, 6, 1);
      HUD.popup(T.mode === 'guarda' ? 'GUARDIÃO CORTADO' : 'CORTADO', T.x, T.y - 30, '#e0b0a0');
    }
  },
  // no barco: clique perto de um tentáculo que agarra (ou ataque sem mira) corta com a espada
  tryCut(G, aim) {
    const F = this.f;
    if (!F) return false;
    const b = G.boat;
    let best = null, bd = 1e9;
    for (const T of F.tents) {
      if (T.dead || !(T.st === 'agarra' || Math.hypot(T.x - b.x, T.y - b.y) < 40)) continue;
      const d = aim ? Math.hypot(aim.x - T.x, aim.y - T.y) : 0;
      if (d < bd) { bd = d; best = T; }
    }
    if (!best || (aim && bd > 60)) return false;
    tocarSom('espada');
    this.hitTent(best, 1 + Math.max(0, Inv.swordDmg() - 1) + 1);
    return true;
  },
  defeat() {
    const F = this.f, G = Game;
    tocarSom('chefe_vence'); G.shake(8, 2); Input.rumble(1, 900);
    for (const T of F.tents) T.dead = true;
    for (let k = 0; k < 12; k++) G.splat(F.eye.x + (Math.random() - 0.5) * 120, F.eye.y + (Math.random() - 0.5) * 80, 8, 1.4);
    Registro.bicho('kraken', 2);
    Registro.best('chefes', (Registro.d.best.chefes || 0) + 1);
    G.stats.kills++;
    if (F.kind === 'anciao') { this.f = null; Olho.win(); return; }
    Registro.unlock('kraken');
    if (Inv.d.chefes.indexOf('kraken') < 0) Inv.d.chefes.push('kraken');
    // a relíquia boia: passe de barco por cima para pegar
    this.relic = { x: F.eye.x, y: F.eye.y, t: 0, id: Inv.hasRelic('kraken') ? null : 'kraken' };
    HUD.toast('O KRAKEN AFUNDOU', this.relic.id ? 'A Tinta do Kraken boia: passe por cima' : 'Um baú boia: passe por cima');
    this.f = null;
  },
  updateRelic(dt, G, p, b) {
    const R = this.relic;
    if (!R) return;
    R.t += dt;
    const ref = p.aboard ? b : p;
    if (Math.hypot(ref.x - R.x, ref.y - R.y) < 28) {
      tocarSom('achado');
      if (R.id) { Inv.d.reliquias.push(R.id); HUD.toast(RELIQUIAS[R.id][0], RELIQUIAS[R.id][1]); b.hullMax = Inv.hullMax(); Olho.check(); }
      else { Inv.add('conchas', null, 150); HUD.toast('Tesouro do Kraken', '+150 conchas'); }
      this.relic = null;
    }
  },

  // ---------- desenho ----------
  emit(G, ground, top, casters, lights, inView) {
    const R = this.relic, t = G.time;
    if (R && inView(R.x, R.y)) {
      ground.push({ k: R.y, def: Sprites.get(R.id ? 'kraken_olho' : 'bau', 0), x: R.x, y: R.y + Math.sin(t * 1.5) * 1, z: 0.5, rot: Math.sin(t) * 0.2, emissive: 2 });
      lights.push({ x: R.x, y: R.y, z: 10, r: 60, c: [1.6, 1.2, 0.5], pri: 2 });
    }
    const F = this.f;
    if (!F) return;
    // corpo escuro debaixo da água (em volta do olho quando ele sobe)
    const E = F.eye;
    const bodyA = E.st === 'fundo' ? 0.18 : 0.38;
    const bx = E.st === 'fundo' ? F.x + Math.cos(t * 0.3) * 90 : E.x, by = E.st === 'fundo' ? F.y + Math.sin(t * 0.3) * 60 : E.y;
    if (inView(bx, by)) for (let k = 0; k < 12; k++) {
      const a = k / 12 * Math.PI * 2 + t * 0.1, rr = 26 + (k % 3) * 8;
      ground.push({ k: -1e8, def: Sprites.get('tent', 0), x: bx + Math.cos(a) * rr, y: by + Math.sin(a) * rr * 0.7, z: -6, rot: a, alpha: bodyA, tint: [0.25, 0.18, 0.22] });
    }
    if (E.st !== 'fundo' && inView(E.x, E.y)) {
      const u = E.st === 'sobe' ? 1 - E.t / 0.6 : E.st === 'desce' ? E.t / 0.6 : 1;
      ground.push({ k: E.y, def: Sprites.get('kraken_olho', 0), x: E.x, y: E.y, z: -2 + u * 3, rot: 0, alpha: clamp(u, 0, 1), emissive: 2, flash: E.flash > 0 ? 1 : 0 });
      lights.push({ x: E.x, y: E.y, z: 8, r: 70, c: [1.4 * u, 1.1 * u, 0.3 * u], pri: 3 });
    }
    for (const T of F.tents) {
      if (T.h < 0.5 || !inView(T.x, T.y)) continue;
      const S = this.segs(T, t);
      for (const s of S) ground.push({ k: T.y + 1 + s.z * 0.01, def: Sprites.get('tent', s.v), x: s.x, y: s.y, z: s.z, rot: 0, flash: T.flash > 0 ? 1 : 0, alpha: T.dead ? 0.8 : 1 });
      if (T.st === 'prepara') {
        // sombra na água onde vai bater
        const u = Math.min(1, T.t / T.life);
        for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 2; ground.push({ k: -1e8, def: Sprites.get('tent', 1), x: T.tx + Math.cos(a) * 30 * (1.2 - u * 0.2), y: T.ty + Math.sin(a) * 18 * (1.2 - u * 0.2), z: -4, rot: a, alpha: 0.25 + 0.3 * u, tint: [0.15, 0.1, 0.12] }); }
      }
    }
  },
  fogExtra(G) { return this.f ? this.f.ink + (this.f.kind === 'anciao' && this.f.phase === 3 ? 0.2 : 0) : 0; },
  drawHud(hud, g, W, H, ty) {
    const F = this.f;
    if (!F || Game.scene !== 'mar') return ty;
    let txt = '';
    if (F.kind === 'anciao' && F.phase === 2 && F.guards.some(x => !x.dead)) txt = 'GUARDIÕES: ' + F.guards.filter(x => !x.dead).length;
    else if (this.eyeOpen()) txt = 'O OLHO ESTÁ ABERTO';
    else if (F.tents.some(T => T.st === 'agarra' && !T.dead)) txt = 'TENTÁCULO NO CASCO: CLIQUE NELE';
    if (txt) { hud.stext(txt, W - 8, ty + 2, '#e7b0a6', 1, 'right'); ty += 10; }
    return ty;
  },
  mapMarks(C, g) {
    if (this.lair && Inv.d.chefes.indexOf('kraken') < 0) { const p = C.toMap(this.lair.x, this.lair.y); C.glyph(g, 'chefe', p.x, p.y); }
    if (Olho.pos && Olho.open() && !Inv.d.zerou) { const p = C.toMap(Olho.pos.x, Olho.pos.y); C.glyph(g, 'olho', p.x, p.y); }
  },
};

// ---------- Olho do Mar: o jeito de zerar ----------
const Olho = {
  pos: null,
  reset() { this.pos = krSpot(WORLD_SEED + 5151, 6, 8.5); },
  open() { return !!Inv.d.olhoAberto; },
  check() {
    if (Inv.d.olhoAberto || Inv.d.reliquias.length < 8) return;
    Inv.d.olhoAberto = true;
    tocarSom('rugido'); Game.shake(4, 1.5);
    HUD.toast('O OLHO DO MAR SE ABRIU', 'A bússola aponta o redemoinho (também na carta)');
    if (this.pos) Mar.waypoint = { x: this.pos.x, y: this.pos.y };
    Game.showHint('olho');
  },
  win() {
    const G = Game;
    Inv.d.zerou = true;
    Registro.best('zerou', (Registro.d.best.zerou || 0) + 1);
    Registro.unlock('olho');
    HUD.toast('O OLHO DO MAR SE FECHOU', 'O mar continua aberto');
    const days = G.day(), km = (Inv.d.km || 0).toFixed(1).replace('.', ',');
    const lines = [
      'O Kraken ancião voltou para o fundo e o redemoinho parou.',
      'As oito relíquias brilham no porão.',
      '',
      'Dias no mar: ' + days + '   ·   Distância: ' + km + ' km',
      'Chefes vencidos: ' + Inv.d.chefes.length + '   ·   Masmorras: ' + Inv.d.masmorras.length,
      'Vezes que você zerou: ' + Registro.d.best.zerou,
      '',
      'O mar continua: ilhas novas, garrafas, peixes raros e conquistas.',
    ];
    HUD.openMenu({
      title: 'O MAR ESTÁ ABERTO', titleAt: [92, 52], box: [72, 40, 336, 204, 0.92], dim: 0.55,
      top: 200, lh: 14, width: 150, cx: 240,
      items: [
        { label: 'Continuar navegando', action: () => HUD.clearMenus() },
        { label: 'Créditos', action: () => HUD.showPage('DERIVA', 'Um jogo feito do zero, código e arte gerados no próprio jogo: luz, água, personagem, sons e mundo. Ideia, escolhas e testes: Enio. Construção: Claude. Obrigado por jogar.', 'Enter fecha') },
      ],
      back: () => HUD.clearMenus(),
      draw: () => { let y = 72; lines.forEach((l, i) => { for (const w of (l ? HUD.wrap(l, 300) : [''])) { HUD.stext(w, 88, y, i < 2 ? '#ece6d8' : '#cfc8b8', 1); y += 11; } }); },
    });
    tocarSom('fim');
  },
};
Mundo2.add('kraken', {
  reset() { Kraken.reset(); Olho.reset(); },
  update: (dt, G) => Kraken.update(dt, G),
  emit: (G, ground, top, casters, lights, inView) => Kraken.emit(G, ground, top, casters, lights, inView),
  fogExtra: G => Kraken.fogExtra(G),
  drawHud: (h, g, W, H, ty) => Kraken.drawHud(h, g, W, H, ty),
  mapMarks: (C, g) => Kraken.mapMarks(C, g),
});
