// ============================================================
// VIDA E AMBIENTE: peixes pulando, cardumes, caranguejos, borboletas,
// mariposas na lanterna, olhos no mato à noite, plantas que reagem,
// fogo em camadas e o relâmpago desenhado.
// Tudo aqui é enfeite do mundo: nada muda as regras do jogo.
// ============================================================
const Vida = {
  jumps: [], shoals: [], crabs: [], flies: [], moths: [], eyes: [],
  jumpT: 3, spawnT: 0, eyeT: 0,

  reset() {
    this.jumps.length = 0; this.shoals.length = 0; this.crabs.length = 0; this.flies.length = 0; this.moths.length = 0; this.eyes.length = 0;
    this.jumpT = 3; this.spawnT = 0; this.eyeT = 0;
  },

  // ponto ao acaso na vista que satisfaz a condição (poucas tentativas)
  pick(cam, test, tries, margin) {
    for (let i = 0; i < (tries || 10); i++) {
      const x = cam.x + (Math.random() - 0.5) * (VIEW_W - (margin || 40)), y = cam.y + (Math.random() - 0.5) * (VIEW_H - (margin || 40));
      const t = terrainAt(x, y);
      if (test(t, x, y)) return { x, y, t };
    }
    return null;
  },

  update(dt, G) {
    const cam = G.cam, p = G.player, env = G.env || { night: 0 }, day = env.night < 0.35;
    const vidaOn = Gfx.on('vida');
    if (!vidaOn) { this.jumps.length = 0; this.shoals.length = 0; this.crabs.length = 0; this.flies.length = 0; this.moths.length = 0; }
    const far = (o, r) => Math.abs(o.x - cam.x) > (r || 340) || Math.abs(o.y - cam.y) > (r || 340) * 0.75;
    this.spawnT -= dt;
    const spawn = this.spawnT <= 0;
    if (spawn) this.spawnT = 0.5;

    if (vidaOn) {
      // peixe pulando no mar aberto ou fundo
      this.jumpT -= dt;
      if (this.jumpT <= 0 && G.weather.storm < 0.7) {
        this.jumpT = 2.5 + Math.random() * 5;
        const s = this.pick(cam, t => t.h < -5);
        if (s) {
          const j = { x0: s.x, y0: s.y, ang: Math.random() * Math.PI * 2, len: 14 + Math.random() * 10, hgt: 7 + Math.random() * 6, t: 0, dur: 0.62 + Math.random() * 0.2, end: false };
          this.jumps.push(j);
          G.splat(s.x, s.y, 2.2, 0.5);
          Particles.burst(s.x, s.y, 1, 6, { c: [0.85, 0.92, 1, 0.9], speed: 25, up: 30, grav: 120, life: 0.4, lit: true });
        }
      }
      for (let i = this.jumps.length - 1; i >= 0; i--) {
        const j = this.jumps[i];
        j.t += dt;
        if (j.t >= j.dur) {
          const x = j.x0 + Math.cos(j.ang) * j.len, y = j.y0 + Math.sin(j.ang) * j.len;
          G.splat(x, y, 2.6, 0.6);
          Particles.burst(x, y, 1, 9, { c: [0.85, 0.92, 1, 0.9], speed: 30, up: 40, grav: 130, life: 0.5, lit: true });
          this.jumps.splice(i, 1);
        }
      }

      // cardumes na água rasa: nadam juntos e fogem de quem chega perto
      if (spawn && this.shoals.length < 3) {
        const s = this.pick(cam, t => t.h < -1.6 && t.h > -7, 8);
        if (s) {
          const n = 7 + Math.floor(Math.random() * 6), fish = [];
          for (let k = 0; k < n; k++) fish.push({ a: Math.random() * Math.PI * 2, r: 2 + Math.random() * 7, ph: Math.random() * 10, sp: 0.6 + Math.random() * 0.8 });
          this.shoals.push({ x: s.x, y: s.y, hd: Math.random() * Math.PI * 2, v: 12, flee: 0, fish, turnT: 1 });
        }
      }
      for (let i = this.shoals.length - 1; i >= 0; i--) {
        const s = this.shoals[i];
        const threat = p.aboard ? G.boat : p;
        const dx = s.x - threat.x, dy = s.y - threat.y, d = Math.hypot(dx, dy);
        if (d < (p.aboard ? 46 : 32) && s.flee <= 0) { s.flee = 1.6; s.hd = Math.atan2(dy, dx) + (Math.random() - 0.5) * 0.6; }
        s.flee -= dt; s.turnT -= dt;
        if (s.turnT <= 0) { s.turnT = 0.8 + Math.random() * 1.5; s.hd += (Math.random() - 0.5) * 1.2; }
        const v = s.flee > 0 ? 46 : 12;
        s.v += (v - s.v) * (1 - Math.exp(-4 * dt));
        const nx = s.x + Math.cos(s.hd) * s.v * dt, ny = s.y + Math.sin(s.hd) * s.v * dt, h = heightAt(nx, ny);
        if (h > -1.4 || h < -9) s.hd += Math.PI * (0.6 + Math.random() * 0.4); else { s.x = nx; s.y = ny; }
        for (const f of s.fish) f.ph += dt * (s.flee > 0 ? 14 : 6) * f.sp;
        if (far(s, 420)) this.shoals.splice(i, 1);
      }

      // caranguejos na areia: andam de lado e correm para a água
      const isl = G.nearIslands && G.nearIslands.length;
      if (spawn && isl && this.crabs.length < 5) {
        const s = this.pick(cam, t => t.h > 0.45 && t.h < 1.5 && t.lava < 0.01 && t.island, 8);
        if (s && Math.hypot(s.x - p.x, s.y - p.y) > 50) this.crabs.push({ x: s.x, y: s.y, ang: Math.random() * Math.PI * 2, dir: 1, t: 1 + Math.random() * 2, anim: 0, flee: false, biome: s.t.island.biome, z: s.t.h });
      }
      for (let i = this.crabs.length - 1; i >= 0; i--) {
        const c = this.crabs[i];
        const d = Math.hypot(c.x - p.x, c.y - p.y);
        if (!p.aboard && !p.dead && d < 28) c.flee = true;
        let mvx, mvy, sp;
        if (c.flee) {
          // desce a praia: vai para onde o chão é mais baixo (o mar)
          const e = 3, gx = heightAt(c.x + e, c.y) - heightAt(c.x - e, c.y), gy = heightAt(c.x, c.y + e) - heightAt(c.x, c.y - e);
          const gl = Math.hypot(gx, gy) || 1;
          mvx = -gx / gl; mvy = -gy / gl; sp = 42;
          if (Math.hypot(mvx, mvy) < 0.1) { mvx = (c.x - p.x) / (d || 1); mvy = (c.y - p.y) / (d || 1); }
        } else {
          c.t -= dt;
          if (c.t <= 0) { c.t = 0.8 + Math.random() * 2.2; c.dir = -c.dir; if (Math.random() < 0.3) c.ang += (Math.random() - 0.5) * 1.5; }
          mvx = Math.cos(c.ang) * c.dir; mvy = Math.sin(c.ang) * c.dir; sp = 9;
        }
        const nx = c.x + mvx * sp * dt, ny = c.y + mvy * sp * dt, h = heightAt(nx, ny);
        if (c.flee || (h > 0.35 && h < 2.2 && !World.blocked(nx, ny, 2))) { c.x = nx; c.y = ny; c.z = Math.max(0, h); }
        else { c.dir = -c.dir; c.t = 1; }
        c.anim += dt * (c.flee ? 18 : 7);
        if (c.flee && h < 0.05) { G.splat(c.x, c.y, 1.6, 0.6); this.crabs.splice(i, 1); continue; }
        if (far(c)) this.crabs.splice(i, 1);
      }

      // borboletas de dia sobre a mata e as dunas
      const tc = terrainAt(cam.x, cam.y), bi = tc.island ? tc.island.biome : -1;
      if (spawn && day && (bi === 0 || bi === 2) && this.flies.length < 6 && G.weather.rain < 0.3) {
        const s = this.pick(cam, t => t.h > 2 && t.lava < 0.01, 6);
        if (s) this.flies.push({ x: s.x, y: s.y, z: 5 + Math.random() * 5, tx: s.x, ty: s.y, v: Math.floor(Math.random() * 4), t: 0, ph: Math.random() * 10 });
      }
      for (let i = this.flies.length - 1; i >= 0; i--) {
        const f = this.flies[i];
        f.t -= dt; f.ph += dt;
        if (f.t <= 0) { f.t = 0.6 + Math.random() * 1.4; f.tx = f.x + (Math.random() - 0.5) * 40; f.ty = f.y + (Math.random() - 0.5) * 30; }
        const dx = f.tx - f.x, dy = f.ty - f.y, dd = Math.hypot(dx, dy) || 1;
        f.x += dx / dd * Math.min(dd, 16 * dt); f.y += dy / dd * Math.min(dd, 16 * dt) + Math.sin(f.ph * 7) * 6 * dt;
        f.z = 5 + Math.sin(f.ph * 2.3) * 2.5;
        if (far(f) || !day) this.flies.splice(i, 1);
      }

      // mariposas em volta da lanterna acesa à noite
      const lamp = !p.dead && p.lantern && env.night > 0.45 && G.lanternPos;
      if (lamp && this.moths.length < 4 && Math.random() < dt * 0.8) this.moths.push({ a: Math.random() * 6.28, r: 4 + Math.random() * 6, w: (Math.random() < 0.5 ? -1 : 1) * (2 + Math.random() * 2), ph: Math.random() * 10, z: 0 });
      if (!lamp) this.moths.length = 0;
      for (const m of this.moths) { m.ph += dt; m.a += m.w * dt + Math.sin(m.ph * 5) * dt * 2; m.r = clamp(m.r + (Math.random() - 0.5) * 30 * dt, 3, 11); }
    }

    // olhos de bicho brilhando no mato (noite de verdade)
    const eyesOn = Gfx.on('noite') && env.night > 0.6 && G.nearIslands && G.nearIslands.length;
    if (!eyesOn) this.eyes.length = 0;
    else {
      this.eyeT -= dt;
      if (this.eyeT <= 0 && this.eyes.length < 4) {
        this.eyeT = 1.5 + Math.random() * 3;
        // perto de árvores, samambaias e moitas, longe do náufrago
        const props = [];
        for (const st of G.nearIslands) for (const pr of st.props) {
          if (!(pr.kind === 'tree_mata' || pr.kind === 'fern' || pr.kind === 'shrub' || pr.kind === 'palm')) continue;
          if (Math.abs(pr.x - cam.x) > VIEW_W / 2 - 20 || Math.abs(pr.y - cam.y) > VIEW_H / 2 - 20) continue;
          const d = Math.hypot(pr.x - p.x, pr.y - p.y);
          if (d > 70 && d < 240) props.push(pr);
        }
        if (props.length) {
          const pr = props[Math.floor(Math.random() * props.length)];
          const red = Math.random() < 0.25;
          this.eyes.push({ x: pr.x + (Math.random() - 0.5) * 8, y: pr.y + 3 + Math.random() * 4, z: pr.z, t: 0, life: 3 + Math.random() * 4, blink: 1 + Math.random() * 2, c: red ? [2.4, 0.5, 0.25] : [1.7, 2.0, 0.7] });
        }
      }
      const lantR = p.lantern ? 85 : 40;
      for (let i = this.eyes.length - 1; i >= 0; i--) {
        const e = this.eyes[i];
        e.t += dt; e.blink -= dt;
        if (e.blink < -0.14) e.blink = 1 + Math.random() * 2.5;
        if (e.t > e.life || Math.hypot(e.x - p.x, e.y - p.y) < lantR) this.eyes.splice(i, 1);
      }
    }
  },

  // sprites e partículas deste quadro
  emit(G, ground, top, casters, parts) {
    const t = G.time, inView = G.inViewFn;
    for (const j of this.jumps) {
      const u = j.t / j.dur, x = j.x0 + Math.cos(j.ang) * j.len * u, y = j.y0 + Math.sin(j.ang) * j.len * u, z = 4 * j.hgt * u * (1 - u);
      if (!inView(x, y)) continue;
      // o peixe gira para baixo na descida
      top.push({ def: Sprites.get('fish', 0), x, y: y - z, z: z + 1, rot: j.ang + Math.PI / 2 });
      casters.push({ x, y, rx: 1.5, ry: 1, ground: 0, h: z + 1 });
    }
    for (const s of this.shoals) {
      if (!inView(s.x, s.y)) continue;
      const c = Math.cos(s.hd), sn = Math.sin(s.hd);
      for (const f of s.fish) {
        const ox = Math.cos(f.a) * f.r, oy = Math.sin(f.a) * f.r * 0.6;
        const x = s.x + ox * c - oy * sn, y = s.y + ox * sn + oy * c;
        ground.unshift({ k: -1e9, def: Sprites.get('fishs', 0), x, y, z: 0, rot: s.hd + Math.PI / 2 + Math.sin(f.ph) * 0.35, under: true });
      }
    }
    const crabTint = [[1, 0.95, 0.9], [1.05, 0.75, 0.7], [0.95, 1, 0.9], [0.55, 0.5, 0.5], [0.85, 0.95, 0.9], [1.1, 0.8, 0.7], [0.8, 0.7, 0.95], [0.7, 0.7, 0.7]];
    for (const c of this.crabs) {
      if (!inView(c.x, c.y)) continue;
      ground.push({ k: c.y, def: Sprites.get('crab', Math.floor(c.anim) % 2), x: c.x, y: c.y, z: c.z, rot: c.ang, tint: crabTint[c.biome] || null });
    }
    for (const f of this.flies) {
      if (!inView(f.x, f.y)) continue;
      top.push({ def: Sprites.get('butterfly', f.v * 2 + (Math.floor(f.ph * 14) % 2)), x: f.x, y: f.y - f.z, z: f.z + heightAt(f.x, f.y), rot: Math.sin(f.ph) * 0.6 });
      casters.push({ x: f.x, y: f.y, rx: 0.8, ry: 0.6, ground: Math.max(0, heightAt(f.x, f.y)), h: f.z });
    }
    if (this.moths.length && G.lanternPos) {
      const L = G.lanternPos;
      for (const m of this.moths) {
        const x = L.x + Math.cos(m.a) * m.r, y = L.y + Math.sin(m.a) * m.r * 0.6 - 2 + Math.sin(m.ph * 3) * 2;
        top.push({ def: Sprites.get('moth', Math.floor(m.ph * 18) % 2), x, y, z: L.z + 2, rot: m.a });
      }
    }
    for (const e of this.eyes) {
      if (e.blink < 0) continue;
      const a = Math.min(1, e.t / 0.6, (e.life - e.t) / 0.6);
      for (const sx of [-0.9, 0.9]) parts.push({ x: e.x + sx, y: e.y - 1, w: 1 / PX, h: 1 / PX, c: [e.c[0], e.c[1], e.c[2], a], add: true });
    }
  },
};

// ---------- plantas que reagem (moitas e samambaias desenhadas como sprites) ----------
// cada planta tem uma inclinação com mola: quem passa empurra, o golpe chicoteia, o vento balança
const Plantas = {
  update(dt, G) {
    if (!Gfx.on('plantas')) return;
    const D = G.disturbers || [];
    const cam = G.cam, ws = Math.hypot(G.wind.x, G.wind.y);
    const windK = clamp(ws / 25, 0.3, 2.2) * (1 + G.weather.storm);
    const wdx = G.wind.x / (ws || 1), wdy = G.wind.y / (ws || 1);
    for (const st of G.nearIslands) {
      for (const pr of st.props) {
        if (!(pr.kind === 'shrub' || pr.kind === 'fern' || pr.kind === 'glowshroom')) continue;
        if (Math.abs(pr.x - cam.x) > 300 || Math.abs(pr.y - cam.y) > 200) continue;
        if (pr.lx == null) { pr.lx = 0; pr.ly = 0; pr.vx = 0; pr.vy = 0; }
        const sway = 0.25 * windK * Math.sin(G.time * 2 + pr.seed * 30);
        let tx = wdx * sway, ty = wdy * sway;
        for (const d of D) {
          const dx = pr.x - d.x, dy = pr.y - d.y, dl = Math.hypot(dx, dy), R = d.r + 5;
          if (dl < R) { const k = d.s * (1 - dl / R) / (dl || 1); tx += dx * k; ty += dy * k; }
        }
        // mola: chega na inclinação pedida, passa um pouco e volta
        pr.vx += ((tx - pr.lx) * 60 - pr.vx * 7) * dt; pr.vy += ((ty - pr.ly) * 60 - pr.vy * 7) * dt;
        pr.lx = clamp(pr.lx + pr.vx * dt, -1.4, 1.4); pr.ly = clamp(pr.ly + pr.vy * dt, -1.4, 1.4);
      }
    }
  },
  // golpe de espada que pega na planta solta folhinhas
  swingLeaves(cx, cy, aim, reach) {
    if (!Gfx.on('plantas')) return;
    for (const st of Game.nearIslands) for (const pr of st.props) {
      if (!(pr.kind === 'shrub' || pr.kind === 'fern')) continue;
      const dx = pr.x - cx, dy = pr.y - cy, d = Math.hypot(dx, dy);
      if (d > reach + 6 || Math.abs(angDiff(aim, Math.atan2(dy, dx))) > 1.3) continue;
      const green = pr.kind === 'fern' ? [0.32, 0.5, 0.18, 1] : [0.42, 0.48, 0.2, 1];
      Particles.burst(pr.x, pr.y, 4, 5, { c: green, speed: 40, up: 25, grav: 40, drag: 2, life: 0.9, lit: true, w: 1.5, h: 1 });
    }
  },
};

// ---------- fogo de verdade: chama em camadas, fumaça levada pelo vento e brasas que caem ----------
const Fogo = {
  flame(x, y, z, k, wind) {
    const K = Gfx.lv('particulas') >= 4 ? 1 : 0.7;
    if (Math.random() > k * K) return;
    const wx = wind.x * 0.18, wy = wind.y * 0.18;
    // núcleo amarelo e língua laranja que sobe, encolhe e avermelha
    Particles.add({ x: x + (Math.random() - 0.5) * 2.5, y, z, vz: 16 + Math.random() * 10, vx: wx, vy: wy, drag: 1, life: 0.35 + Math.random() * 0.25, c: [3.4, 2.4, 0.9, 1], c2: [2.6, 0.6, 0.12, 0.6], w: 2, h: 3, w2: 1, h2: 1.5, add: true });
    Particles.add({ x: x + (Math.random() - 0.5) * 4, y, z, vz: 12 + Math.random() * 8, vx: wx * 1.3, vy: wy * 1.3, drag: 1, life: 0.55 + Math.random() * 0.35, c: [2.8, 1.0, 0.2, 0.9], c2: [0.9, 0.12, 0.04, 0], w: 3, h: 4, w2: 1, h2: 2, add: true });
    if (Math.random() < 0.35) Particles.add({ x, y, z: z + 6, vz: 9 + Math.random() * 5, vx: wind.x * 0.55, vy: wind.y * 0.55, drag: 0.3, life: 2.4 + Math.random() * 1.6, c: [0.24, 0.23, 0.22, 0.32], c2: [0.42, 0.41, 0.4, 0], w: 3, h: 3, w2: 9, h2: 8, lit: true });
    if (Math.random() < 0.2) Particles.add({ x: x + (Math.random() - 0.5) * 3, y, z: z + 3, vz: 22 + Math.random() * 14, vx: wind.x * 0.3 + (Math.random() - 0.5) * 10, vy: wind.y * 0.3, grav: 26, drag: 0.4, life: 1.2 + Math.random() * 1.0, c: [3.4, 1.4, 0.3, 1], c2: [1.2, 0.2, 0.05, 0], add: true, ground: true });
  },
};

// ---------- relâmpago: o raio aparece e uma luz forte faz sombra longa por um instante ----------
function strikeLightning(G) {
  const gentle = Settings.data.semClaroes;
  const sx = G.cam.x + (Math.random() - 0.5) * 360, sy = G.cam.y + (Math.random() - 0.5) * 200;
  // linha quebrada vinda de cima, com um galho
  const pts = [[sx - 40 + Math.random() * 80, sy - 190]];
  const n = 14;
  for (let i = 1; i <= n; i++) {
    const u = i / n, px = pts[0][0] + (sx - pts[0][0]) * u + (i < n ? (Math.random() - 0.5) * 22 : 0), py = pts[0][1] + (sy - pts[0][1]) * u;
    pts.push([px, py]);
  }
  const k = gentle ? 0.35 : 1;
  const seg = (a, b, w, life) => {
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]), m = Math.ceil(d / 1.2);
    for (let j = 0; j <= m; j++) {
      const u = j / m;
      Particles.add({ x: a[0] + (b[0] - a[0]) * u, y: a[1] + (b[1] - a[1]) * u, z: 0, life, drag: 0, c: [4.2 * k, 4.6 * k, 6.0 * k, 1], add: true, w, h: w, fade: true });
    }
  };
  for (let i = 0; i < pts.length - 1; i++) seg(pts[i], pts[i + 1], 1.4, 0.22);
  const bi = 4 + Math.floor(Math.random() * 5), b0 = pts[bi];
  let bp = b0;
  for (let i = 0; i < 5; i++) { const nb = [bp[0] + 6 + Math.random() * 10, bp[1] + 7 + Math.random() * 6]; seg(bp, nb, 1, 0.16); bp = nb; }
  G.flashLights.push({ x: sx, y: sy, z: 70, r: 320, c: [1.25 * k, 1.35 * k, 1.7 * k], t: 0, life: gentle ? 0.6 : 0.32, shadow: true });
  if (heightAt(sx, sy) < 0) for (let i = 0; i < 4; i++) G.splat(sx + (Math.random() - 0.5) * 12, sy + (Math.random() - 0.5) * 8, 4, 1.2);
  if (typeof Mar !== 'undefined') Mar.strike(sx, sy);
}
