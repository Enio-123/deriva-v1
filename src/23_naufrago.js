// ============================================================
// NÁUFRAGO NO JOGO
// Escolhe o quadro certo (8 direções e todas as animações), põe a
// lanterna na mão (a luz sai dela), balança o lenço e o rabo de cavalo
// com o mesmo vento das velas, molha e suja a roupa, deixa pegadas que
// a maré apaga e anda clicando com o mouse.
// ============================================================

// direções da tela (0 leste, 1 sudeste, 2 sul... sentido horário, y para baixo) -> desenho (0..4) e espelho
const OCTANTS = [[2, false], [1, false], [0, false], [1, true], [2, true], [3, true], [4, false], [3, false]];
const HOVER_TINT = [1.35, 0.85, 0.8];   // inimigo sob o cursor fica avermelhado (dá para clicar nele)

const Naufrago = {
  prints: [], markers: [], eraseT: 0,

  reset() { this.prints.length = 0; this.markers.length = 0; Click.reset(); },

  // vira o corpo para um ângulo; só troca de direção depois de passar um pouco da divisa (não treme)
  face(p, ang) {
    const step = Math.PI / 4, cur = p.oct == null ? 2 : p.oct;
    if (Math.abs(angDiff(cur * step, ang)) > step * 0.5 + 0.1) p.oct = ((Math.round(ang / step) % 8) + 8) % 8;
  },

  // qual animação e quadro desenhar agora
  pose(p, b, t) {
    const o = OCTANTS[p.oct == null ? 2 : p.oct];
    let a = 'idle', f = 0;
    if (p.dead && !p.aboard) { a = 'death'; f = Math.min(3, Math.floor(p.deadT / 0.13)); }
    else if (p.downT > 0 && !p.aboard) {
      // derrubado: cai até deitar, fica um instante no chão e levanta (os mesmos quadros, de volta)
      a = 'death';
      const u = 1 - p.downT / KNOCK_T;
      f = clamp(u < 0.24 ? 1 + Math.floor(u / 0.08) : u < 0.5 ? 3 : 3 - Math.floor((u - 0.5) / 0.125), 0, 3);
    }
    else if (p.aboard && p.crew) {
      // tripulante (online): rema quando aperta, senão fica sentado no banco
      if (p.rowT > 0) { a = 'row'; f = clamp(Math.floor((0.6 - p.rowT) / 0.15), 0, 3); }
      else { a = 'helm'; f = 0; }
    }
    else if (p.aboard) {
      if (b.rowT > 0) { a = 'row'; f = clamp(Math.floor((0.6 - b.rowT) / 0.15), 0, 3); }
      else if (b.sailDir) { a = 'sail'; f = Math.floor(t * 5) % 2; }
      else { a = 'helm'; f = b.turn < -0.12 ? 1 : b.turn > 0.12 ? 2 : 0; }
    }
    else if (p.dodgeT > 0) { a = 'dodge'; f = clamp(Math.floor((0.3 - p.dodgeT) / 0.075), 0, 3); }
    else if (p.atkT >= 0) { a = 'atk' + p.combo; f = Math.min(2, Math.floor(p.atkT / p.atkDur * 3)); }
    else if (p.hurtT > 0.1) a = 'hurt';
    else if (p.moving) { a = 'walk'; f = Math.floor(p.anim) % 8; }
    else if (p.hp <= 2 || p.food <= 15) { a = 'tired'; f = Math.floor(t * 1.4) % 2; }
    else if (p.blinkT < 0) a = 'blink';
    else f = Math.floor(t * 2.2) % 4;
    const def = Sprites.get((p.sprPre || 'pc') + '_' + a + '_' + o[0], f);
    return { a, f, def, flip: o[1], sx: o[1] ? -1 : 1, meta: def.meta || {} };
  },

  // ponto do desenho -> mundo: x e y no chão e altura acima do pé (a tela mostra y - altura)
  anchor(p, m, sx, sub) {
    return { x: p.x + sx * m[0], y: p.y + m[2] * CH.kD, h: m[1] + m[2] * CH.kD - sub };
  },
  wadeSub(p) { if (p.swim && !p.aboard) return 19 + Math.sin(Game.time * 2.2) * 0.8; return p.wading && !p.aboard ? clamp(-heightAt(p.x, p.y) * 1.6, 0, 7) : 0; },

  // ---------- passo fixo (60 por segundo) ----------
  update(p, b, dt) {
    // piscar de vez em quando
    p.blinkT -= dt;
    if (p.blinkT < -0.13) p.blinkT = 2.4 + Math.random() * 3.2;
    if (p.aboard) this.face(p, b.ang);
    this.updateBody(p, dt);
    this.updatePrints(p, dt);
    for (let i = this.markers.length - 1; i >= 0; i--) { const q = this.markers[i]; q.t += dt; if (q.t > q.life) this.markers.splice(i, 1); }
    this.updateCloth(p, b, dt);
  },
  // lenço, rabo de cavalo, barra da camisa e pontas da bandana: o mesmo vento das velas
  // (também nos náufragos dos amigos, cada um com o visual dele)
  updateCloth(p, b, dt) {
    const P = this.pose(p, b, Game.time), sub = this.wadeSub(p), m = P.meta;
    const st = effStyle(p.style || Character.style || CH.DEFAULTS);
    // sem ponto de apoio no quadro (rolando) a corrente segue o meio do corpo; só não é desenhada
    const body = { x: p.x, y: p.y, h: 9 - sub };
    const fallen = P.a === 'death' && P.f >= 1;    // caindo ou deitado: as correntes ficam junto do corpo e escondidas
    const rootOf = k => m[k] && !fallen ? this.anchor(p, m[k], P.sx, sub) : body;
    p.scarf = this.stepChain(p.scarf, rootOf('scarf'), 5, 1.05, dt, 5.0, 120, p);
    p.tail = st.hair === 1 && st.hat !== 3 ? this.stepChain(p.tail, rootOf('tail'), 4, 1.05, dt, 1.4, 130, p) : null;
    p.hemL = this.stepChain(p.hemL, rootOf('hemL'), 3, 1.0, dt, 3.2, 105, p);
    p.hemR = this.stepChain(p.hemR, rootOf('hemR'), 3, 1.0, dt, 3.2, 105, p);
    p.knot = st.hat === 4 ? this.stepChain(p.knot, rootOf('knot'), 3, 0.95, dt, 4.0, 115, p) : null;
    // rabo do gato: mola puxa para a forma em pé (para trás e para cima); andar e vento só balançam
    if (p.race === 'gato') {
      const fa = (p.oct == null ? 2 : p.oct) * Math.PI / 4;
      p.ctail = this.stepChain(p.ctail, rootOf('ctail'), CAT_TAIL.length, 1.3, dt, 0.35, 0, p, { bx: -Math.cos(fa), by: -Math.sin(fa), k: 110, pts: CAT_TAIL });
    } else p.ctail = null;
    // lanterna balança na mão
    const lm = this.lanternAnchor(p, P);
    const hx = p.x + P.sx * lm[0];
    const vx = p.lanPrevX == null ? 0 : (hx - p.lanPrevX) / dt;
    const ax = p.lanPrevV == null ? 0 : clamp((vx - p.lanPrevV) / dt, -4000, 4000);
    p.lanPrevX = hx; p.lanPrevV = vx;
    p.lanSwV += (-55 * p.lanSw - 5 * p.lanSwV - ax * 0.0035) * dt;
    p.lanSw = clamp(p.lanSw + p.lanSwV * dt, -0.7, 0.7);
  },

  // corrente de pontos (verlet): a raiz segue o corpo, o resto sente vento, gravidade e o corpo
  // shape (opcional): mola que puxa cada ponto para uma forma, em [atrás, acima] da raiz (rabo do gato)
  stepChain(ch, root, n, L, dt, drag, grav, p, shape) {
    if (!ch || Math.hypot(ch[0].x - root.x, ch[0].y - root.y) > 30) {
      ch = [];
      for (let i = 0; i < n; i++) { const h = Math.max(0.6, root.h - i * L); ch.push({ x: root.x, y: root.y - i * 0.2, h, ox: root.x, oy: root.y - i * 0.2, oh: h }); }
    }
    const W = Game.wind, ws = Math.hypot(W.x, W.y) || 1, t = Game.time;
    const r0 = ch[0];
    r0.ox = r0.x; r0.oy = r0.y; r0.oh = r0.h; r0.x = root.x; r0.y = root.y; r0.h = root.h;
    for (let i = 1; i < n; i++) {
      const q = ch[i], tip = i / (n - 1);
      const vx = (q.x - q.ox) / dt, vy = (q.y - q.oy) / dt, vh = (q.h - q.oh) / dt;
      const gust = 0.7 + 0.6 * vnoise(t * 1.7 + i * 0.4, 3.1, 931);
      const flut = (vnoise(t * 8.5 + i * 1.3, 7.7, 932) - 0.5) * 2;
      // vento que o pano sente = vento menos a velocidade dele (no barco andando, vira vento aparente)
      let ax = (W.x * 1.6 * gust - vx) * drag, ay = (W.y * 1.6 * gust - vy) * drag, ah = -vh * drag * 0.5 - grav;
      if (shape) {
        const sp = shape.pts[i], tx = r0.x + shape.bx * sp[0], ty = r0.y + shape.by * sp[0], th = r0.h + sp[1];
        ax += (tx - q.x) * shape.k; ay += (ty - q.y) * shape.k; ah += (th - q.h) * shape.k;
      }
      // tremular: pano solto tremula muito; o rabo do gato (com forma) só balança um pouco
      const fs = shape ? 0.3 : 1, fk = ws * drag * 0.55 * tip * flut * fs;
      ax += -W.y / ws * fk; ay += W.x / ws * fk; ah += ws * flut * 1.2 * tip * fs;
      q.ox = q.x; q.oy = q.y; q.oh = q.h;
      q.x += vx * dt * 0.99 + ax * dt * dt; q.y += vy * dt * 0.99 + ay * dt * dt; q.h += vh * dt * 0.99 + ah * dt * dt;
    }
    const topH = (p.aboard ? 19 : 26) - this.wadeSub(p);
    for (let it = 0; it < 4; it++) {
      for (let i = 1; i < n; i++) {
        const a = ch[i - 1], q = ch[i];
        const dx = q.x - a.x, dy = q.y - a.y, dh = q.h - a.h;
        const d = Math.hypot(dx, dy, dh) || 1e-6, k = (d - L) / d;
        if (i === 1) { q.x -= dx * k; q.y -= dy * k; q.h -= dh * k; }
        else { q.x -= dx * k * 0.5; q.y -= dy * k * 0.5; q.h -= dh * k * 0.5; a.x += dx * k * 0.5; a.y += dy * k * 0.5; a.h += dh * k * 0.5; }
      }
      for (let i = 1; i < n; i++) {
        const q = ch[i];
        if (q.h < 0.5) q.h = 0.5;
        // corpo: elipse no chão em volta do náufrago (ombros largos, pouca profundidade)
        if (q.h < topH && q.h > 1.5) {
          const ex = (q.x - p.x) / 3.0, ey = (q.y - p.y) / 1.35, e = Math.hypot(ex, ey);
          if (e < 1) {
            if (e < 1e-4) { q.y = p.y - 1.35; continue; }
            q.x = p.x + ex / e * 3.0; q.y = p.y + ey / e * 1.35;
          }
        }
      }
    }
    return ch;
  },

  // ---------- roupa molhada e suja ----------
  updateBody(p, dt) {
    const W = Game.weather;
    const t = terrainAt(p.x, p.y);
    const sun = Game.env && Game.env.sunL ? Math.max(0, Game.env.sunL[2]) : 0.5;
    if (W.rain > 0.05) p.wet = Math.min(1, p.wet + W.rain * dt / 28);
    else p.wet = Math.max(0, p.wet - dt / 150 * (0.5 + sun));    // seca devagar: uns 100 s ao sol do meio-dia
    if (p.aboard && W.storm > 0.3) p.wet = Math.min(1, p.wet + W.storm * dt / 16);    // borrifos das ondas
    if (!p.aboard && !p.dead && p.wading) {
      // a água marca a roupa até onde chegou e lava a sujeira
      p.wetLow = Math.max(p.wetLow, clamp(-t.h * 1.6, 0, 7) + 2.6);
      p.dirt = Math.max(0, p.dirt - dt * 0.6);
    } else if (W.rain < 0.05) p.wetLow = Math.max(0, p.wetLow - dt * (0.06 + sun * 0.12));
    if (!p.aboard && p.moving && !p.wading && t.island && t.h > 0.3) {
      const bi = t.island.biome;
      const type = bi === 0 ? 0 : bi === 3 ? 1 : bi === 1 ? 2 : (t.h < 1.7 ? 0 : 3);    // areia, cinza, poeira vermelha, terra da mata
      if (type !== p.dirtType && p.dirt > 0.06) p.dirt = Math.max(0, p.dirt - dt * 0.12);   // a sujeira velha sai antes
      else { p.dirtType = type; p.dirt = Math.min(0.75, p.dirt + dt * (p.wetLow > 1 || p.wet > 0.3 ? 0.09 : 0.05)); }   // molhado gruda mais
    }
    if (W.rain > 0.3) p.dirt = Math.max(0, p.dirt - dt * 0.012 * W.rain);
  },

  // ---------- pegadas ----------
  marks(t) {
    if (!t.island || t.h < 0.08 || t.lava > 0.2) return false;
    const bi = t.island.biome;
    return bi !== 2 || t.h < 1.7;   // na mata só a praia marca
  },
  updatePrints(p, dt) {
    if (p.lpx == null) { p.lpx = p.x; p.lpy = p.y; }
    const step = Math.hypot(p.x - p.lpx, p.y - p.lpy);
    p.lpx = p.x; p.lpy = p.y;
    if (!p.aboard && !p.dead && p.moving && p.dodgeT <= 0 && !p.wading && step < 8) {
      p.stride += step;
      if (p.stride > 6.8) {
        p.stride = 0; p.footSide = -p.footSide;
        const t = terrainAt(p.x, p.y);
        if (this.marks(t)) {
          const ang = p.moveAng, s = p.footSide;
          const st = Character.style || CH.presets[0];
          this.prints.push({ x: p.x - Math.sin(ang) * 1.05 * s, y: p.y + Math.cos(ang) * 1.05 * s, ang, side: s, kind: st.boots === 1 ? 1 : 0, a: 1, t: 0, size: 1.2 });
          if (this.prints.length > 170) this.prints.shift();
        }
      }
    }
    // a maré sobe e apaga; o resto some devagar com o tempo
    this.eraseT -= dt;
    const chk = this.eraseT <= 0;
    if (chk) this.eraseT = 0.2;
    for (let i = this.prints.length - 1; i >= 0; i--) {
      const q = this.prints[i];
      q.t += dt;
      if (chk && !q.gone) {
        const h = heightAt(q.x, q.y);
        if (h < 1.9 && h < this.tideAt(q.x, q.y)) q.gone = true;
      }
      if (q.gone) q.a -= dt * 1.4;
      else if (q.t > 100) q.a = Math.min(q.a, 1 - (q.t - 100) / 40);
      if (q.a <= 0) this.prints.splice(i, 1);
    }
  },
  // mesma conta do shader de luz (água que sobe e desce na praia)
  tideAt(x, y) {
    const nn = fbm(x / 55, y / 55, WORLD_SEED + 521, 2);
    return (0.15 + 0.55 * (0.5 + 0.5 * Math.sin(Game.time * 0.85 + nn * 10))) * (0.6 + Game.waveAmp * 0.4);
  },
  marker(x, y) { this.markers.push({ x, y, t: 0, life: 0.9 }); if (this.markers.length > 4) this.markers.shift(); },
  decals() {
    const out = [];
    for (const q of this.prints) out.push(q);
    for (const q of this.markers) out.push({ x: q.x, y: q.y, ang: 0, a: 1 - q.t / q.life, side: 1, kind: 2, size: 1 });
    return out;
  },

  // ---------- desenho: corpo, lanterna, lenço e cabelo ----------
  lanternAnchor(p, P) {
    const m = P.meta;
    const inHand = p.lantern && !p.aboard && P.a !== 'dodge' && P.a !== 'death' && P.a !== 'atk2' && m.handL;
    return (inHand ? m.handL : m.hip) || [3, 12, 0];
  },
  emit(p, b, out, lights, casters, t) {
    const P = this.pose(p, b, t), sub = this.wadeSub(p), m = P.meta;
    const st = effStyle(p.style || Character.style || CH.DEFAULTS);
    const baseK = p.aboard ? b.y - 29 : p.y;
    const kOf = gy => p.aboard ? baseK + (gy - p.y) * 0.01 : gy;
    const dim = p.inv > 0 && Math.floor(t * 18) % 2 === 0;
    const wetS = { wet: p.wet, dirt: p.dirt, dirtType: p.dirtType, wetLow: p.wetLow };
    out.push(Object.assign({ k: baseK, def: P.def, x: p.x, y: p.y + sub, z: p.z, flip: P.flip, alpha: dim ? 0.45 : 1, sub, ground: p.z, flash: p.hurtT > 0.25 ? 1 : 0 }, wetS));
    if (!(p.aboard && b.sunk)) {
      const h = P.a === 'death' ? 6 : P.a === 'dodge' ? 12 : p.aboard ? 19 : 26;
      casters.push({ x: p.x, y: p.y, rx: 3.5, ry: 2.2, ground: p.z, h: Math.max(4, h - sub) });
    }
    // lenço, cabelo, barra e bandana: bolinhas de pano/cabelo ao longo da corrente, mais finas na ponta
    // (molham com a chuva, mas a sujeira das pernas não sobe nelas)
    const chain = (ch, name, col, r0, r1) => {
      if (!ch) return;
      const n = ch.length;
      for (let i = 1; i < n; i++) {
        const a = ch[i - 1], q = ch[i];
        const seg = Math.hypot(q.x - a.x, q.y - a.y, q.h - a.h), steps = Math.max(1, Math.ceil(seg / 0.5));
        for (let s = i === 1 ? 0 : 1; s <= steps; s++) {
          const u = s / steps, x = a.x + (q.x - a.x) * u, y = a.y + (q.y - a.y) * u, h = a.h + (q.h - a.h) * u;
          const r = r0 + (r1 - r0) * ((i - 1 + u) / (n - 1));
          const def = Sprites.get(name, r > 0.93 ? 0 : r > 0.7 ? 1 : 2);
          out.push(Object.assign({ k: kOf(y) - 0.02, def, x, y: y - h, z: p.z + Math.max(0, h - r), ground: p.z, tint: col, alpha: dim ? 0.45 : 1 }, wetS, { dirt: 0, wetLow: 0 }));
        }
      }
    };
    const fallen = P.a === 'death' && P.f >= 1;
    if (P.a !== 'dodge' && !fallen) {
      const hemC = hex(st.vest ? CH.cloth[st.vestC] : CH.cloth[st.shirtC]);
      chain(p.hemL, 'cloth', hemC, 0.72, 0.5);
      chain(p.hemR, 'cloth', hemC, 0.72, 0.5);
      chain(p.scarf, 'cloth', hex(CH.cloth[st.scarfC]), 0.8, 0.5);
      chain(p.tail, 'hairb', hex(CH.hairs[st.hairC]), 0.9, 0.6);
      chain(p.knot, 'cloth', hex(CH.cloth[st.hatC]), 0.62, 0.45);
      chain(p.ctail, 'hairb', hex(raceOf(st).skins[st.skin]), 1.05, 0.62);
    }
    // gente-cogumelo: luz própria, fraca de dia e forte à noite (sai do chapéu)
    if (raceRules(p).glow && !(p.dead && p.aboard)) {
      const night = Game.env ? Game.env.night : 0, k = 0.3 + 0.9 * night;
      const hm = m.head && !fallen ? this.anchor(p, m.head, P.sx, sub) : { x: p.x, y: p.y, h: 8 };
      lights.push({ x: hm.x, y: hm.y + 1, z: p.z + Math.max(3, hm.h + 2), r: 74, c: [0.32 * k, 0.95 * k, 0.78 * k], shadow: false, pri: 4 });
    }
    // lanterna: na mão quando acesa, presa no cinto quando apagada; rolando some com o corpo;
    // caído, fica deitada no chão ao lado dos pés
    if (!p.dead || !p.aboard) {
      const on = p.lantern && !p.dead;
      const fl = 0.93 + 0.07 * vnoise(t * 7, 1.3, 77);
      const lc = [2.0 * fl, 1.32 * fl, 0.68 * fl];
      if (P.a === 'dodge') {
        if (on) lights.push({ x: p.x, y: p.y + 2.8, z: p.z + 7, r: 128, c: lc, shadow: 'soft', pri: 5 });
      } else if (P.a === 'death' && P.f >= 1) {
        const gy = p.y + 1.5, lx = p.x - P.sx * 2;
        out.push({ k: gy, def: Sprites.get('lantern', on ? 1 : 0), x: lx, y: gy - 2.6, z: p.z, ground: p.z, rot: P.sx * Math.PI / 2, alpha: dim ? 0.45 : 1, emissive: on ? 1 : 0 });
        if (on) lights.push({ x: lx - P.sx * 3.5, y: gy + 0.5, z: p.z + 2.5, r: 128, c: lc, shadow: 'soft', pri: 5 });
      } else {
        const lm = this.lanternAnchor(p, P), A = this.anchor(p, lm, P.sx, sub);
        // de lado do corpo ela aparece na frente (só some quando a mão está bem atrás do corpo)
        const lk = (Math.abs(lm[0]) > 2.2 || lm[2] > 0) ? baseK + 0.05 : kOf(A.y) + 0.05;
        out.push({ k: lk, def: Sprites.get('lantern', on ? 1 : 0), x: A.x, y: A.y - A.h + 0.2, z: p.z + Math.max(0, A.h - 6.6), ground: p.z, rot: p.lanSw, alpha: dim ? 0.45 : 1, emissive: on ? 1 : 0 });
        if (on) {
          // a luz sai da lanterna; fica fora da coluna de sombra do próprio corpo
          let lx = A.x, ly = A.y - 0.6;
          const ex = (lx - p.x) / 4.0, ey = (ly - p.y) / 2.7, e = Math.hypot(ex, ey);
          if (e < 1) {
            if (e < 1e-3) { const o = OCTANTS[p.oct || 0]; lx = p.x + (o[1] ? -4 : 4); }
            else { lx = p.x + ex / e * 4.0; ly = p.y + ey / e * 2.7; }
          }
          lights.push({ x: lx, y: ly, z: p.z + Math.max(2, A.h - 3.6), r: 128, c: lc, shadow: 'soft', pri: 5 });
        }
      }
    }
  },
};

// ============================================================
// ANDAR E ATACAR CLICANDO (padrão dos RPGs de ação vistos de cima)
// Clique no chão: anda até lá, desviando de pedra, árvore, lava e mar
// fundo. Segurar: segue o cursor. Clique num inimigo: vai até ele e
// dá um golpe (segurando, continua o combo).
// Botão direito ou Shift + clique: ataca parado na direção do cursor.
// No barco: clique na água traça o rumo; clique na terra perto
// desembarca; na terra longe, navega até a beira e desembarca lá.
// ============================================================
const Click = {
  target: null, holdT: 0, rHoldT: 0, hover: null, stuckT: 0, bestD: 1e9, wantBoard: false, wantLand: null, side: 1,
  reset() { this.target = null; this.hover = null; this.wantBoard = false; this.wantLand = null; this.holdT = 0; this.rHoldT = 0; },
  shift() { return Input.down.has('ShiftLeft') || Input.down.has('ShiftRight'); },
  enemyAt(x, y) {
    let best = null, bd = 11;
    for (const e of Game.activeEnemies) {
      if (e.dead) continue;
      const d = Math.hypot(e.x - x, (e.kind === 'ember' ? e.y - 7 : e.y - 1) - y);
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  },
  // dá para pisar aqui? (terra ou raso, longe da lava, sem pedra ou árvore)
  free(x, y) {
    const t = terrainAt(x, y);
    const lavaOk = Game.player && (raceRules(Game.player).lavaOk || Inv.hasRelic('brasa'));   // filho da brasa pisa na lava
    return t.h > -4 && (lavaOk || t.lava < 0.2) && !World.blocked(x, y, 3.5);
  },
  // clique onde não dá para pisar (lava, mar fundo, pedra): o alvo vira o ponto livre mais perto no caminho
  reach(p, x, y) {
    if (this.free(x, y)) return { x, y };
    const dx = p.x - x, dy = p.y - y, d = Math.hypot(dx, dy);
    for (let s = 3; s < d; s += 3) {
      const qx = x + dx / d * s, qy = y + dy / d * s;
      if (this.free(qx, qy)) return { x: qx, y: qy };
    }
    return null;
  },
  goTo(p, x, y, mark) {
    const r = this.reach(p, x, y);
    if (!r) { if (mark) this.target = null; return; }
    if (this.target && this.target.x != null) { this.target.x = r.x; this.target.y = r.y; }
    else this.target = { x: r.x, y: r.y };
    if (mark) Naufrago.marker(r.x, r.y);
  },
  // direção para andar: reta quando o caminho está livre; se não, abre para um lado (e mantém esse lado)
  steer(p, ang, d) {
    const L = Math.min(9, Math.max(3, d)), sd = this.side;
    for (const o of [0, 0.45, 0.9, 1.35, 1.8]) {
      for (const sg of o ? [sd, -sd] : [1]) {
        const a = ang + o * sg, ca = Math.cos(a), sa = Math.sin(a);
        if (this.free(p.x + ca * L, p.y + sa * L) && this.free(p.x + ca * L * 0.5, p.y + sa * L * 0.5)) {
          if (o) this.side = sg;
          return a;
        }
      }
    }
    return null;
  },
  // no barco: água = rumo; terra perto = desembarca; terra longe = navega até a beira e desembarca lá
  boatClick(b, w) {
    if (heightAt(w.x, w.y) > -1.5) {
      if (Game.landCache && Math.hypot(w.x - b.x, w.y - b.y) < 120) { this.wantLand = { x: w.x, y: w.y }; return; }
      const dx = w.x - b.x, dy = w.y - b.y, d = Math.hypot(dx, dy);
      let ex = null, ey = null;
      for (let s = 0; s < d; s += 3) {
        const qx = w.x - dx / d * s, qy = w.y - dy / d * s;
        if (heightAt(qx, qy) < -1.5) { ex = qx; ey = qy; break; }
      }
      if (ex == null) return;
      // para um pouco antes da beira, com a proa ainda na água; recife ali = outro ponto da beira perto
      const back = Math.min(26, Math.hypot(ex - b.x, ey - b.y));
      let cx = ex - dx / d * back, cy = ey - dy / d * back;
      if (this.reefAt(cx, cy)) { const alt = this.shoreFree(w, b); if (alt) { cx = alt.x; cy = alt.y; } }
      b.course = { x: cx, y: cy, land: { x: w.x, y: w.y } };
    } else b.course = { x: w.x, y: w.y };
    b.furl = false;
    Naufrago.marker(w.x, w.y);
  },
  // pedra de recife perto deste ponto da água
  reefAt(x, y) {
    if (typeof Mar === 'undefined') return false;
    return Mar.rocksNear(x, y, 34).some(r => Math.hypot(r.x - x, r.y - y) < r.r + 24);
  },
  // ponto da beira perto do clique, de frente para o barco, sem pedra de recife na chegada
  shoreFree(w, b) {
    const a0 = Math.atan2(b.y - w.y, b.x - w.x);
    for (let k = 1; k <= 14; k++) for (const sg of [1, -1]) {
      const a = a0 + sg * k * 0.12, ca = Math.cos(a), sa = Math.sin(a);
      let ex = null, ey = null;
      for (let s = 0; s < 300; s += 3) { const qx = w.x + ca * s, qy = w.y + sa * s; if (heightAt(qx, qy) < -1.5) { ex = qx; ey = qy; break; } }
      if (ex == null) continue;
      const x = ex + ca * 26, y = ey + sa * 26;
      if (heightAt(x, y) > -2.5 || this.reefAt(x, y)) continue;
      return { x, y };
    }
    return null;
  },
  update(p, b, dt) {
    p.clickMv = null; p.clickAtk = false; p.aimLock = null;
    this.wantBoard = false; this.wantLand = null;
    const mouse = Input.lastDevice === 'kb' && Input.mouse.inside;
    const held = mouse && Input.isDown('click');
    this.holdT = held ? this.holdT + dt : 0;
    this.rHoldT = mouse && Input.isDown('attackHere') ? this.rHoldT + dt : 0;
    if (!mouse || p.dead || p.downT > 0) { this.target = null; this.hover = null; return; }
    const w = Game.mouseWorld();
    this.hover = p.aboard ? null : this.enemyAt(w.x, w.y);
    if (Input.move.x || Input.move.y) this.target = null;    // teclado manda
    if (p.aboard) {
      if (Input.wasPressed('click')) this.boatClick(b, w);
      return;
    }
    if (Input.wasPressed('attackHere') || (Input.wasPressed('click') && this.shift())) {
      p.clickAtk = true; this.target = null;
    } else if (Input.wasPressed('click')) {
      if (this.hover) this.target = { enemy: this.hover };
      else if (!b.sunk && Math.hypot(w.x - b.x, w.y - b.y) < 22) this.target = { boat: true };
      else { this.target = null; this.goTo(p, w.x, w.y, true); }
      this.stuckT = 0; this.bestD = 1e9;
    } else if (this.target && this.target.x != null) {
      // segurando: o alvo segue o cursor e não acaba ao chegar
      if (held && this.holdT > 0.2) { this.goTo(p, w.x, w.y, false); this.target.follow = true; }
      else this.target.follow = false;
    }
    // segurando o botão direito (ou Shift + clique): golpes seguidos na direção do cursor
    if (this.rHoldT > 0.25 || (held && this.holdT > 0.25 && !this.target && this.shift())) p.clickAtk = true;
    const T = this.target;
    if (!T) return;
    let tx, ty, range;
    if (T.enemy) {
      if (T.enemy.dead || Game.activeEnemies.indexOf(T.enemy) < 0) { this.target = null; return; }
      tx = T.enemy.x; ty = T.enemy.kind === 'ember' ? T.enemy.y - 7 : T.enemy.y - 1; range = 19;
    } else if (T.boat) { tx = b.x; ty = b.y; range = 34; }
    else { tx = T.x; ty = T.y; range = T.follow ? 3 : 2.2; }
    const c = T.enemy ? playerCenter(p) : p;
    const dx = tx - c.x, dy = ty - c.y, d = Math.hypot(dx, dy);
    if (d <= range) {
      if (T.enemy) {
        p.aimLock = Math.atan2(dy, dx);
        // um clique = um golpe; segurando, o combo continua
        const canAtk = p.dodgeT <= 0 && (p.atkT < 0 || p.atkT > p.atkDur * 0.12);
        if (!T.hit) { if (canAtk) { p.clickAtk = true; T.hit = true; } }
        else if (held && this.holdT > 0.25) p.clickAtk = true;
        else if (p.atkT < 0) this.target = null;
      } else if (T.boat) { this.wantBoard = true; this.target = null; }
      else if (!T.follow) this.target = null;
      return;
    }
    const a = this.steer(p, Math.atan2(ty - p.y, tx - p.x), Math.hypot(tx - p.x, ty - p.y));
    if (a != null) p.clickMv = { x: Math.cos(a), y: Math.sin(a) };
    // preso: desiste depois de um tempo sem chegar mais perto (seguindo o cursor, só espera)
    if (d < this.bestD - 1.5) { this.bestD = d; this.stuckT = 0; }
    else if ((this.stuckT += dt) > 1.0 && !T.follow) this.target = null;
  },
};
