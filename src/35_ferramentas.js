// ============================================================
// FERRAMENTAS EM TERRA: bombas, arco, gancho e pá (F usa a que está
// na mão, Q troca). ARMAS DO BARCO: arpão de proa e canhões (J ou
// botão direito no barco). Lanterna de proa à noite. E o efeito das
// relíquias que vale o tempo todo (Esporo-mãe cura, Olho da Matriarca
// enxerga no escuro, Brasa Eterna pisa na lava).
// ============================================================
const Ferramentas = {
  shots: [], bombs: [], hook: null, cd: 0, boatCd: 0, healT: 0,
  reset() { this.shots.length = 0; this.bombs.length = 0; this.hook = null; this.cd = 0; this.boatCd = 0; this.healT = 0; },

  // ---------- em terra ----------
  use(p) {
    const d = Inv.d, G = Game;
    if (this.cd > 0 || p.dead || p.downT > 0) return;
    const a = p.aim, ca = Math.cos(a), sa = Math.sin(a);
    G.showHint('ferramenta');
    if (d.tool === 'bombas') {
      if (d.bombas <= 0) { HUD.toast('Sem bombas', 'Compre mais no mercado do porto'); tocarSom('nada'); return; }
      d.bombas--; this.cd = 0.45;
      this.bombs.push({ x: p.x + ca * 8, y: p.y + sa * 8, vx: ca * 95, vy: sa * 95, z: 8, vz: 46, t: 0, fuse: 1.5, own: true });
      tocarSom('pavio');
    } else if (d.tool === 'arco') {
      if (d.flechas <= 0) { HUD.toast('Sem flechas', 'Compre mais no mercado do porto'); tocarSom('nada'); return; }
      d.flechas--; this.cd = 0.42;
      this.shots.push({ kind: 'flecha', x: p.x + ca * 8, y: p.y + sa * 8, z: 9, vx: ca * 290, vy: sa * 290, t: 0, life: 0.8, dmg: 2, own: true });
      tocarSom('flecha');
    } else if (d.tool === 'gancho') {
      if (this.hook) return;
      this.cd = 0.5;
      this.hook = { x: p.x, y: p.y, dx: ca, dy: sa, d: 0, state: 'vai', t: 0 };
      tocarSom('gancho');
    } else if (d.tool === 'pa') {
      this.cd = 0.6;
      this.dig(p);
    }
  },
  dig(p) {
    const G = Game, d = Inv.d;
    tocarSom('cavar');
    const c = G.dustColor(p.x, p.y);
    Particles.burst(p.x, p.y + 4, 4, 12, { c, speed: 50, up: 50, grav: 150, life: 0.6, lit: true, w: 2, h: 1 });
    const t = terrainAt(p.x, p.y);
    if (t.h < 0.5) { HUD.popup('ÁGUA DEMAIS', p.x, p.y - 22, '#9fb8c8'); return; }
    const X = d.mapas.find(m => !m.dug && Math.hypot(m.x - p.x, m.y - p.y) < 18);
    if (X) {
      X.dug = true;
      tocarSom('bau'); G.shake(2, 0.2);
      const n = 80 + Math.floor(Math.random() * 100);
      Inv.add('conchas', null, n, p.x, p.y - 26);
      if (Math.random() < 0.6) Inv.add('tes', ['perola', 'moeda', 'idolo', 'coral'][Math.floor(Math.random() * 4)], 1 + Math.floor(Math.random() * 2), p.x, p.y - 36);
      const falta = Object.keys(PLANTA_NAMES).filter(k => d.plantas.indexOf(k) < 0);
      if (falta.length && Math.random() < 0.35) { const k = falta[Math.floor(Math.random() * falta.length)]; d.plantas.push(k); HUD.toast('Tesouro: ' + PLANTA_NAMES[k], 'Leve ao estaleiro'); }
      else HUD.toast('Tesouro desenterrado', '+' + n + ' conchas');
      return;
    }
    if (Math.random() < 0.08) Inv.add('conchas', null, 3 + Math.floor(Math.random() * 8), p.x, p.y - 26);
    else HUD.popup('NADA AQUI', p.x, p.y - 22, '#cfc8b8');
  },
  // acerta inimigos num ponto (flecha, bomba, arpão, bala); devolve se acertou alguém
  hitEnemiesAt(x, y, r, dmg, dx, dy, heavy, from) {
    let hit = false;
    for (const e of Game.activeEnemies) {
      if (e.dead) continue;
      const ey = e.y - (e.kind === 'ember' ? 9 : 2);
      if (Math.hypot(e.x - x, ey - y) > r + e.r) continue;
      hit = true;
      if (from && enemyBlocks(e, from.x, from.y)) continue;
      hitEnemy(e, dmg, dx, dy, heavy);
      if (e.net) Net.hitRemote(e, dmg, dx, dy, heavy);
    }
    return hit;
  },
  explode(B) {
    const G = Game, p = G.player;
    tocarSom('bomba'); G.shake(5, 0.35); Input.rumble(0.7, 250);
    G.flashLights.push({ x: B.x, y: B.y, z: 12, r: 140, c: [3, 1.8, 0.7], t: 0, life: 0.3 });
    Particles.burst(B.x, B.y, 6, 30, { c: [3.2, 1.6, 0.4, 1], add: true, speed: 110, up: 70, grav: 90, life: 0.5 });
    Particles.burst(B.x, B.y, 8, 18, { c: [0.3, 0.28, 0.26, 0.8], speed: 50, up: 40, grav: -10, life: 1.4, lit: true, w: 3, h: 3, drag: 1.2 });
    if (terrainAt(B.x, B.y).h < 0) G.splat(B.x, B.y, 20, 3);
    for (const e of G.activeEnemies) {
      if (e.dead) continue;
      const d = Math.hypot(e.x - B.x, e.y - B.y);
      if (d < 34) { const l = d || 1; hitEnemy(e, 3, (e.x - B.x) / l, (e.y - B.y) / l, true, true); if (e.net) Net.hitRemote(e, 3, (e.x - B.x) / l, (e.y - B.y) / l, true); }
    }
    if (typeof Kraken !== 'undefined') Kraken.hitAt(B.x, B.y, 30, 3);
    if (B.own && !p.aboard && !p.dead && Math.hypot(p.x - B.x, p.y - B.y) < 26) hurtPlayer(p, 2, B.x, B.y, 'combate');
  },

  // ---------- no barco: arpão de proa e canhões ----------
  boatAim(G, b) {
    if (Input.lastDevice === 'pad') { const s = Input.aimStick; return Math.hypot(s.x, s.y) > 0.3 ? Math.atan2(s.y, s.x) : b.ang; }
    const m = G.mouseWorld(); return Math.atan2(m.y - b.y, m.x - b.x);
  },
  boatFire(G, p, b) {
    if (this.boatCd > 0) return;
    // tentáculo do Kraken no casco: clique nele corta com a espada
    if (typeof Kraken !== 'undefined' && Kraken.f) {
      const aim = Input.lastDevice === 'pad' ? null : G.mouseWorld();
      if (Kraken.tryCut(G, aim)) { this.boatCd = 0.35; return; }
    }
    const a = this.boatAim(G, b), rel = angDiff(b.ang, a);
    const cannons = Inv.lv('canhoes') > 0 && Inv.d.balas > 0 && Math.abs(Math.abs(rel) - Math.PI / 2) < 0.95;
    if (cannons) {
      // canhão do lado do cursor: bala para fora do casco (nível 2: dois tiros)
      const side = rel > 0 ? 1 : -1, sa = b.ang + side * Math.PI / 2 + clamp(rel - side * Math.PI / 2, -0.3, 0.3);
      const n = Inv.lv('canhoes') >= 2 ? 2 : 1;
      for (let i = 0; i < n && Inv.d.balas > 0; i++) {
        Inv.d.balas--;
        const off = (i - (n - 1) / 2) * 14;
        const sx = b.x + Math.cos(sa) * 10 + Math.cos(b.ang) * off, sy = b.y + Math.sin(sa) * 10 + Math.sin(b.ang) * off;
        this.shots.push({ kind: 'bala', x: sx, y: sy, z: 8, vx: Math.cos(sa) * 320 + Math.cos(b.ang) * b.v * 0.5, vy: Math.sin(sa) * 320 + Math.sin(b.ang) * b.v * 0.5, t: 0, life: 0.85, dmg: 5, own: true });
        Particles.burst(sx, sy, 8, 14, { c: [0.7, 0.68, 0.66, 0.8], speed: 40, up: 20, grav: -8, life: 1.2, lit: true, w: 3, h: 3, drag: 1.5 });
      }
      G.flashLights.push({ x: b.x, y: b.y, z: 10, r: 90, c: [2.6, 1.6, 0.6], t: 0, life: 0.15 });
      tocarSom('canhao'); G.shake(3, 0.25);
      this.boatCd = Inv.lv('canhoes') >= 2 ? 1.4 : 2.2;
      G.showHint('canhao');
      return;
    }
    if (Inv.lv('arpao') > 0) {
      const sx = b.x + Math.cos(b.ang) * 22, sy = b.y + Math.sin(b.ang) * 22;
      this.shots.push({ kind: 'arpao', x: sx, y: sy, z: 9, vx: Math.cos(a) * 340, vy: Math.sin(a) * 340, t: 0, life: 0.7, dmg: (Inv.lv('arpao') >= 2 ? 6 : 3) + (Inv.hasRelic('kraken') ? 2 : 0), own: true, ox: sx, oy: sy });
      tocarSom('arpao');
      this.boatCd = 1.1;
      return;
    }
    if (Inv.lv('canhoes') > 0 && Inv.d.balas <= 0) HUD.toast('Sem balas', 'Compre no mercado do porto');
    else HUD.toast('O barco não tem arma', 'Arpão de proa e canhões no estaleiro');
    this.boatCd = 1;
  },

  // ---------- a cada passo ----------
  update(dt, G) {
    const p = G.player, b = G.boat;
    if (this.cd > 0) this.cd -= dt;
    if (this.boatCd > 0) this.boatCd -= dt;
    // relíquia Esporo-mãe: meio coração a cada 40 s
    if (Inv.hasRelic('esporos') && !p.dead && !p.downed && p.hp < p.maxHp) {
      if ((this.healT += dt) >= 40) { this.healT = 0; p.hp = Math.min(p.maxHp, p.hp + 1); HUD.popup('+1/2', p.x, p.y - 26, '#a9c98a'); tocarSom('fruta'); }
    } else this.healT = 0;
    if (G.scene !== 'mar') return;
    if (p.aboard && !p.dead && !b.sunk && G.mode === 'play' && (Input.wasPressed('attack') || Input.wasPressed('attackHere'))) {
      Input.consume('attack'); Input.consume('attackHere');
      this.boatFire(G, p, b);
    }
    // tiros (flecha, bala, arpão)
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i];
      s.t += dt;
      const steps = 3;
      let done = s.t >= s.life;
      for (let k = 0; k < steps && !done; k++) {
        s.x += s.vx * dt / steps; s.y += s.vy * dt / steps;
        const l = Math.hypot(s.vx, s.vy) || 1, dx = s.vx / l, dy = s.vy / l;
        const from = { x: s.x - dx * 20, y: s.y - dy * 20 };
        if (typeof Kraken !== 'undefined' && Kraken.hitAt(s.x, s.y, s.kind === 'bala' ? 8 : 5, s.dmg)) { done = true; break; }
        if (s.kind === 'bala' && Ilhas.ghost && Ilhas.ghost.alpha > 0.45 && Math.hypot(Ilhas.ghost.x - s.x, Ilhas.ghost.y - s.y) < 26) { this.hitGhost(G); done = true; break; }
        if (this.hitEnemiesAt(s.x, s.y, 3, s.dmg, dx, dy, s.kind !== 'flecha', from)) { done = true; break; }
        if (s.kind === 'flecha' && World.blocked(s.x, s.y, 1)) { done = true; Particles.burst(s.x, s.y, 4, 4, { c: [0.6, 0.45, 0.3, 1], speed: 30, up: 20, grav: 100, life: 0.3, lit: true }); break; }
      }
      if (done || s.t >= s.life) {
        if (s.kind === 'bala' && terrainAt(s.x, s.y).h < 0) { G.splat(s.x, s.y, 10, 2.5); Particles.burst(s.x, s.y, 2, 10, { c: [0.85, 0.92, 1, 0.9], speed: 40, up: 60, grav: 140, life: 0.7, lit: true }); tocarSom('respingo'); }
        this.shots.splice(i, 1);
      }
    }
    // bombas: voam em arco, quicam e estouram
    for (let i = this.bombs.length - 1; i >= 0; i--) {
      const B = this.bombs[i];
      B.t += dt; B.vz -= 260 * dt; B.z += B.vz * dt;
      const gz = Math.max(0, terrainAt(B.x, B.y).h);
      if (B.z <= gz) { B.z = gz; B.vz = Math.abs(B.vz) > 40 ? -B.vz * 0.35 : 0; B.vx *= 0.5; B.vy *= 0.5; }
      const nx = B.x + B.vx * dt, ny = B.y + B.vy * dt;
      if (!World.blocked(nx, ny, 2)) { B.x = nx; B.y = ny; } else { B.vx *= -0.4; B.vy *= -0.4; }
      if (Math.random() < dt * 30) Particles.add({ x: B.x, y: B.y, z: B.z + 6, vz: 18, life: 0.25, c: [3, 2, 0.6, 1], add: true, drag: 1 });
      if (B.t >= B.fuse) { this.explode(B); this.bombs.splice(i, 1); }
    }
    // gancho: vai, prende (inimigo vem, objeto puxa você) e volta
    const H = this.hook;
    if (H) {
      H.t += dt;
      if (p.aboard || p.dead) { this.hook = null; return; }
      if (H.state === 'vai') {
        H.d += 380 * dt;
        H.x = p.x + H.dx * H.d; H.y = p.y + H.dy * H.d;
        let got = null;
        for (const e of G.activeEnemies) if (!e.dead && Math.hypot(e.x - H.x, e.y - 2 - H.y) < e.r + 4) { got = e; break; }
        if (got) {
          if (!enemyBlocks(got, p.x, p.y)) { got.state = 'stun'; got.t = 1.3; const l = Math.hypot(p.x - got.x, p.y - got.y) || 1; got.kx = (p.x - got.x) / l * 330; got.ky = (p.y - got.y) / l * 330; tocarSom('acerto'); if (got.net) Net.hitRemote(got, 0, (p.x - got.x) / l, (p.y - got.y) / l, false); }
          H.state = 'volta';
        } else if (World.blocked(H.x, H.y, 2)) {
          H.state = 'puxa'; H.px = H.x; H.py = H.y; tocarSom('gancho');
        } else if (H.d > 135) H.state = 'volta';
      } else if (H.state === 'puxa') {
        // puxa o náufrago até o objeto (passa por cima de água rasa e buracos)
        const dx = H.px - p.x, dy = H.py - p.y, d = Math.hypot(dx, dy);
        if (d < 12 || H.t > 1.6) { this.hook = null; p.kx = 0; p.ky = 0; return; }
        p.kx = dx / d * 320; p.ky = dy / d * 320; p.inv = Math.max(p.inv, 0.1);
        H.x = H.px; H.y = H.py;
      } else {
        H.d -= 520 * dt;
        H.x = p.x + H.dx * Math.max(0, H.d); H.y = p.y + H.dy * Math.max(0, H.d);
        if (H.d <= 0) this.hook = null;
      }
    }
  },
  hitGhost(G) {
    const S = Ilhas.ghost;
    tocarSom('casco'); G.shake(2, 0.2);
    Particles.burst(S.x, S.y, 8, 20, { c: [0.6, 0.9, 1.2, 0.8], add: true, speed: 70, up: 40, grav: 30, life: 0.9 });
    S.hp = (S.hp == null ? 3 : S.hp) - 1;
    if (S.hp <= 0) {
      // afundou por um tempo: deixa o que levava
      S.t = -20; S.alpha = 0; S.hp = 3;
      Inv.add('conchas', null, 60, S.x, S.y - 20);
      HUD.toast('O navio fantasma sumiu', 'Volta quando a névoa voltar');
    }
  },

  // ---------- desenho ----------
  emit(G, ground, top, casters, lights, inView) {
    for (const s of this.shots) {
      if (!inView(s.x, s.y)) continue;
      const a = Math.atan2(s.vy, s.vx);
      if (s.kind === 'flecha') ground.push({ k: s.y, def: Sprites.get('flecha', 0), x: s.x, y: s.y, z: s.z, rot: a });
      else if (s.kind === 'arpao') {
        ground.push({ k: s.y, def: Sprites.get('flecha', 0), x: s.x, y: s.y, z: s.z, rot: a, tint: [0.7, 0.75, 0.85] });
        const n = Math.floor(Math.hypot(s.x - s.ox, s.y - s.oy) / 6);
        for (let i = 1; i < n; i++) ground.push({ k: s.y, def: Sprites.get('elo', 0), x: s.ox + (s.x - s.ox) * i / n, y: s.oy + (s.y - s.oy) * i / n, z: 8 });
      } else ground.push({ k: s.y, def: Sprites.get('bomba', 0), x: s.x, y: s.y, z: s.z, rot: 0, tint: [0.6, 0.6, 0.6] });
    }
    for (const B of this.bombs) if (inView(B.x, B.y)) {
      ground.push({ k: B.y, def: Sprites.get('bomba', 0), x: B.x, y: B.y, z: B.z, rot: 0, flash: B.fuse - B.t < 0.5 && Math.floor(B.t * 16) % 2 ? 0.7 : 0 });
      lights.push({ x: B.x, y: B.y, z: B.z + 5, r: 22, c: [1.6, 1, 0.3], pri: 0 });
    }
    const H = this.hook, p = G.player;
    if (H) {
      const n = Math.max(1, Math.floor(Math.hypot(H.x - p.x, H.y - p.y) / 5));
      for (let i = 1; i < n; i++) ground.push({ k: p.y, def: Sprites.get('elo', 0), x: p.x + (H.x - p.x) * i / n, y: p.y + (H.y - p.y) * i / n, z: 8 });
      ground.push({ k: H.y, def: Sprites.get('gancho', 0), x: H.x, y: H.y, z: 8, rot: Math.atan2(H.dy, H.dx) });
    }
    // lanterna de proa (melhoria do estaleiro): luz forte na frente do barco à noite
    const b = G.boat, lv = Inv.lv('lanterna');
    if (lv > 0 && !b.sunk && G.env && G.env.night > 0.15) {
      const a = smoothstep(0.15, 0.6, G.env.night);
      lights.push({ x: b.x + Math.cos(b.ang) * 26, y: b.y + Math.sin(b.ang) * 26, z: 12, r: lv >= 2 ? 160 : 100, c: [2.2 * a, 1.9 * a, 1.3 * a], shadow: true, pri: 1 });
    }
  },
};
Mundo2.add('ferramentas', Ferramentas);
