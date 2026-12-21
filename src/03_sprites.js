// ============================================================
// PIXEL ART DESENHADA PELO CÓDIGO
// Cada sprite tem cor, relevo (vira mapa de normais para a luz
// dinâmica), brilho especular e emissão. Tudo vai para um atlas.
// ============================================================
function hex(c) { return [((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255]; }
function mixc(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
function mulc(a, k) { return [a[0] * k, a[1] * k, a[2] * k]; }

// Desenha em "unidades do mundo"; cada unidade vira K x K pixels (K = densidade PX).
// As formas (elipses, cilindros, linhas) são calculadas por pixel, então ficam mais
// lisas e detalhadas em 960x540. As funções de cor recebem a unidade (inteira) e,
// como 5º e 6º argumentos, a posição fina, para quem quiser detalhe por pixel.
class SB {
  constructor(w, h, K) {
    this.K = K || SB.K || 1;
    this.uw = w; this.uh = h;
    this.w = Math.ceil(w * this.K); this.h = Math.ceil(h * this.K);
    const n = this.w * this.h;
    this.col = new Float32Array(n * 3);
    this.z = new Float32Array(n).fill(-1e9);
    this.em = new Float32Array(n * 3);
    this.sp = new Float32Array(n);
  }
  // um pixel de verdade (coordenadas em pixels)
  px(ix, iy, z, c, o) {
    if (ix < 0 || iy < 0 || ix >= this.w || iy >= this.h) return;
    const i = iy * this.w + ix;
    if (z < this.z[i]) return;
    this.z[i] = z;
    this.col[i * 3] = c[0]; this.col[i * 3 + 1] = c[1]; this.col[i * 3 + 2] = c[2];
    const e = o && o.em; this.em[i * 3] = e ? e[0] : 0; this.em[i * 3 + 1] = e ? e[1] : 0; this.em[i * 3 + 2] = e ? e[2] : 0;
    this.sp[i] = o && o.sp != null ? o.sp : 0.05;
  }
  // uma unidade inteira (K x K pixels)
  put(x, y, z, c, o) {
    const K = this.K, x0 = Math.floor(x * K + 1e-6), y0 = Math.floor(y * K + 1e-6);
    for (let j = 0; j < K; j++) for (let i = 0; i < K; i++) this.px(x0 + i, y0 + j, z, c, o);
  }
  // percorre os pixels de um retângulo (em unidades): fn(ux, uy, ix, iy), centro do pixel em unidades
  area(x0, y0, x1, y1, fn) {
    const K = this.K;
    for (let iy = Math.floor(y0 * K); iy < Math.ceil(y1 * K); iy++)
      for (let ix = Math.floor(x0 * K); ix < Math.ceil(x1 * K); ix++) fn((ix + 0.5) / K, (iy + 0.5) / K, ix, iy);
  }
  has(x, y) { return x >= 0 && y >= 0 && x < this.w && y < this.h && this.z[y * this.w + x] > -1e8; }
  // elipsoide: relevo arredondado (cabeças, pedras, copas)
  ell(cx, cy, rx, ry, rz, z0, cf, o) {
    const K = this.K, fn = typeof cf === 'function';
    for (let py = Math.floor((cy - ry) * K); py <= Math.ceil((cy + ry) * K); py++)
      for (let pxx = Math.floor((cx - rx) * K); pxx <= Math.ceil((cx + rx) * K); pxx++) {
        const ux = (pxx + 0.5) / K, uy = (py + 0.5) / K;
        const dx = (ux - cx) / rx, dy = (uy - cy) / ry, d2 = dx * dx + dy * dy;
        if (d2 > 1) continue;
        const z = z0 + rz * Math.sqrt(1 - d2);
        const r = fn ? cf(Math.floor(ux), Math.floor(uy), d2, z, ux, uy, pxx, py) : cf;
        // a cor pode vir com material próprio ({ c, o }): brilho e emissão pixel a pixel (brasa, cogumelo)
        if (r && r.c) this.px(pxx, py, z, r.c, r.o || o); else this.px(pxx, py, z, r, o);
      }
  }
  // cilindro vertical (tronco, braços, pernas vistos de frente), unidades x0..x1 e y0..y1 inclusive
  cyl(x0, y0, x1, y1, rz, z0, cf, o) {
    const K = this.K, fn = typeof cf === 'function';
    const cx = (x0 + x1 + 1) / 2, rx = (x1 - x0 + 1) / 2;
    for (let py = Math.floor(y0 * K); py < Math.ceil((y1 + 1) * K); py++)
      for (let pxx = Math.floor(x0 * K); pxx < Math.ceil((x1 + 1) * K); pxx++) {
        const ux = (pxx + 0.5) / K, uy = (py + 0.5) / K;
        const dx = (ux - cx) / rx;
        const z = z0 + rz * Math.sqrt(Math.max(0, 1 - dx * dx));
        this.px(pxx, py, z, fn ? cf(Math.floor(ux), Math.floor(uy), dx, z, ux, uy, pxx, py) : cf, o);
      }
  }
  box(x0, y0, x1, y1, z, cf, o) {
    const K = this.K, fn = typeof cf === 'function';
    for (let py = Math.floor(y0 * K); py < Math.ceil((y1 + 1) * K); py++)
      for (let pxx = Math.floor(x0 * K); pxx < Math.ceil((x1 + 1) * K); pxx++) {
        const ux = (pxx + 0.5) / K, uy = (py + 0.5) / K;
        this.px(pxx, py, z, fn ? cf(Math.floor(ux), Math.floor(uy), 0, z, ux, uy, pxx, py) : cf, o);
      }
  }
  line(x0, y0, x1, y1, z0, z1, cf, o, thick) {
    const K = this.K;
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 1.5 * K));
    for (let i = 0; i <= n; i++) {
      const t = i / n, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t, z = z0 + (z1 - z0) * t;
      const c = typeof cf === 'function' ? cf(t, x, y) : cf;
      if (thick && thick > 1) this.ell(x, y, thick / 2, thick / 2, 0.8, z, c, o);
      else if (K === 1) this.put(x, y, z, c, o);
      else { const r = Math.max(0.56 / K, 0.62 * (thick || 1)); this.ell(x, y, r, r, 0.3, z, c, o); }
    }
  }
  // relevo fino por pixel (folhas, pedra): a luz dinâmica mostra a textura
  bump(amount, scale, seed) {
    const K = this.K;
    for (let iy = 0; iy < this.h; iy++) for (let ix = 0; ix < this.w; ix++) {
      const i = iy * this.w + ix;
      if (this.z[i] < -1e8) continue;
      this.z[i] += (vnoise((ix + 0.5) / K / scale, (iy + 0.5) / K / scale, seed) - 0.5) * amount;
    }
  }
  finish(strength) {
    const { w, h, K } = this, A = new Uint8Array(w * h * 4), N = new Uint8Array(w * h * 4), E = new Uint8Array(w * h * 4);
    const k = strength || 1;
    const zat = (x, y, zc) => this.has(x, y) ? this.z[y * w + x] : zc - 2.2 / K;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (this.z[i] < -1e8) continue;
      const zc = this.z[i];
      // inclinação por unidade do mundo (a diferença entre pixels vizinhos vale 1/K unidade)
      const dx = (zat(x + 1, y, zc) - zat(x - 1, y, zc)) * 0.5 * K;
      const dy = (zat(x, y + 1, zc) - zat(x, y - 1, zc)) * 0.5 * K;
      let nx = -dx * k, ny = -dy * k, nz = 1;
      const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l;
      const srgb = v => Math.max(0, Math.min(255, Math.round(v * 255)));
      A[i * 4] = srgb(this.col[i * 3]); A[i * 4 + 1] = srgb(this.col[i * 3 + 1]); A[i * 4 + 2] = srgb(this.col[i * 3 + 2]); A[i * 4 + 3] = 255;
      N[i * 4] = srgb(nx * 0.5 + 0.5); N[i * 4 + 1] = srgb(ny * 0.5 + 0.5); N[i * 4 + 2] = srgb(Math.max(0, zc) / 32); N[i * 4 + 3] = srgb(this.sp[i]);
      E[i * 4] = srgb(this.em[i * 3] / 8); E[i * 4 + 1] = srgb(this.em[i * 3 + 1] / 8); E[i * 4 + 2] = srgb(this.em[i * 3 + 2] / 8); E[i * 4 + 3] = 255;
    }
    return { w, h, A, N, E };
  }
}
SB.K = 1;

// ruído de folhagem: cachos grandes + folhas pequenas (unidades do mundo)
function leafN(ux, uy, s) { return vnoise(ux / 1.15, uy / 1.15, s) * 0.6 + vnoise(ux / 0.5, uy / 0.5, s + 1) * 0.4; }

const Sprites = {
  size: 1024, h: 1024, K: 1, defs: {},
  _x: 1, _y: 1, _row: 0, A: null, N: null, E: null,

  add(name, img, px, py, flat, foot) {
    if (this._x + img.w + 1 > this.size) { this._x = 1; this._y += this._row + 1; this._row = 0; }
    if (this._y + img.h + 1 > this.h) throw new Error('Atlas cheio');
    const ox = this._x, oy = this._y;
    for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) {
      const si = (y * img.w + x) * 4, di = ((oy + y) * this.size + ox + x) * 4;
      for (let c = 0; c < 4; c++) { this.A[di + c] = img.A[si + c]; this.N[di + c] = img.N[si + c]; this.E[di + c] = img.E[si + c]; }
    }
    this._x += img.w + 1; this._row = Math.max(this._row, img.h);
    const def = { name, x: ox, y: oy, w: img.w, h: img.h, px, py, flat: !!flat, foot: foot || 0 };
    (this.defs[name] = this.defs[name] || []).push(def);
    return def;
  },
  get(name, i) { const l = this.defs[name]; if (!l) throw new Error('Sprite inexistente: ' + name); return l[((i || 0) % l.length + l.length) % l.length]; },
  count(name) { return (this.defs[name] || []).length; },

  build(K) {
    // densidade dos sprites = densidade da tela (2 em 960x540)
    this.K = SB.K = K || 1;
    this.size = 1024 * this.K;
    // altura folgada para montar; no fim corta no que foi usado (faixas dos amigos vão por último)
    this.h = 2300 * this.K;
    this.defs = {}; this._x = 1; this._y = 1; this._row = 0;
    const S = this.size;
    let H = this.h;
    this.A = new Uint8Array(S * H * 4); this.N = new Uint8Array(S * H * 4); this.E = new Uint8Array(S * H * 4);
    const rng = makeRng(90210);
    // o náufrago primeiro: a faixa dele no atlas fica reservada para trocar de visual sem refazer o resto
    Character.build(Character.load());
    this.buildGear();
    this.buildBoat();
    this.buildProps(rng);
    this.buildEnemies();
    this.buildPickups();
    this.buildLife();
    this.buildExtra(rng);
    Character.reserveSlots(3);
    // náufrago dos contratos de resgate: um visual fixo (barba, roupa gasta), só os quadros parados de frente
    {
      const st = Object.assign({ race: 0, raceMode: 0 }, CH.presets[0], { skin: 1, hairC: 0, beard: 1, hat: 0, vest: 0, shirtC: 6, pantsC: 1 });
      const A = CH.ANIMS.idle4 || CH.ANIMS[CH.ANIM_ORDER[0]], an = CH.ANIMS.idle4 ? 'idle4' : CH.ANIM_ORDER[0];
      for (let f = 0; f < A.n; f++) { const r = drawCharFrame(st, an, f, 0); const d = this.add('npc_naufrago', r.img, A.px / A.w, 1, false, 4); d.meta = r.meta; }
    }
    // corta a parte que sobrou (menos memória na placa de vídeo)
    const used = Math.ceil((this._y + this._row + 2) / 8) * 8;
    if (used < H) {
      H = this.h = used;
      this.A = this.A.slice(0, S * H * 4); this.N = this.N.slice(0, S * H * 4); this.E = this.E.slice(0, S * H * 4);
    }
    return { size: S, h: H, a: this.A, n: this.N, e: this.E };
  },

  // ---------- lanterna de mão e pedaços de pano e cabelo (balançam no jogo) ----------
  buildGear() {
    // lanterna: [0] apagada, [1] acesa. Pendurada pela alça (ponto no topo).
    for (let on = 0; on < 2; on++) {
      const W = 5, H = 7, b = new SB(W, H), cx = W / 2;
      const metal = hex(0x2c2824), brass = hex(0x8a6a34);
      // alça
      for (let a = 0; a <= 12; a++) {
        const t = a / 12 * Math.PI;
        b.ell(cx + Math.cos(t) * 1.0, 1.05 - Math.sin(t) * 0.8, 0.28, 0.28, 0.3, 4.2, metal, { sp: 0.5 });
      }
      // tampa e base de latão
      b.ell(cx, 1.6, 1.75, 0.55, 0.9, 3.4, (x, y, d2) => mulc(brass, 1.05 - d2 * 0.35), { sp: 0.7 });
      b.ell(cx, 6.2, 1.85, 0.6, 0.9, 3.3, (x, y, d2) => mulc(brass, 0.95 - d2 * 0.35), { sp: 0.7 });
      // vidro com a chama
      b.area(cx - 1.45, 1.9, cx + 1.45, 6.0, (ux, uy, ix, iy) => {
        const dx = (ux - cx) / 1.45, dy = (uy - 3.95) / 2.1;
        if (dx * dx > 1) return;
        const z = 3.0 + Math.sqrt(1 - dx * dx) * 1.2;
        const fl = Math.exp(-((ux - cx) * (ux - cx) * 2.2 + (uy - 4.1) * (uy - 4.1) * 0.9));
        if (on) {
          const c = mixc([1.0, 0.72, 0.38], [1.0, 0.95, 0.75], fl);
          b.px(ix, iy, z, c, { sp: 0.8, em: [3.4 * (0.45 + fl), 2.1 * (0.4 + fl), 0.8 * (0.3 + fl)] });
        } else {
          const c = mixc([0.24, 0.26, 0.25], [0.5, 0.52, 0.48], Math.max(0, -dx) * 0.6 + (dy < -0.6 ? 0.3 : 0));
          b.px(ix, iy, z, c, { sp: 0.9 });
        }
      });
      // grades de metal na frente do vidro
      for (const gx of [-0.8, 0.8]) b.area(cx + gx - 0.18, 2.0, cx + gx + 0.18, 5.9, (ux, uy, ix, iy) => b.px(ix, iy, 4.6, metal, { sp: 0.5 }));
      this.add('lantern', b.finish(1.0), 0.5, 0, false, 0);
    }
    // pedaços redondos de pano (lenço) e de cabelo (rabo de cavalo), brancos para tingir no jogo
    [1.05, 0.82, 0.6].forEach((r, i) => {
      const S = Math.ceil(r * 2 + 0.6), b = new SB(S, S), c = S / 2;
      b.ell(c, c, r, r, r, 0, (x, y, d2, z, ux, uy, ix, iy) => mulc([0.96, 0.95, 0.93], 0.86 + 0.14 * hash3(ix, iy, 611 + i)), { sp: 0.08 });
      this.add('cloth', b.finish(1.0), 0.5, 0.5, false, 0);
      const h = new SB(S, S);
      h.ell(c, c, r, r, r, 0, (x, y, d2, z, ux, uy, ix, iy) => mulc([0.96, 0.95, 0.93], 0.78 + 0.3 * vnoise(ux * 3.2, uy * 0.9, 612 + i)), { sp: 0.3 });
      this.add('hairb', h.finish(1.0), 0.5, 0.5, false, 0);
    });
  },

  // ---------- barco (visto de cima) e vela ----------
  buildBoat() {
    const W = 48, H = 22, b = new SB(W, H);
    const cy = H / 2;
    const half = x => {
      if (x >= 20) return 9.6 * Math.sqrt(Math.max(0, 1 - Math.pow((x - 20) / 27.5, 2)));
      return 9.6 * Math.pow(Math.max(0, 1 - Math.pow((20 - x) / 21, 4)), 0.5);
    };
    const wood = hex(0x8a5a33), plank = hex(0xb07a48), seam = hex(0x5a381f), rim = hex(0x6b4426);
    const K = b.K, fine = K > 1;
    b.area(0, 0, W, H, (ux, uy, ix, iy) => {
      const hw = half(ux), dy = Math.abs(uy - cy);
      if (dy > hw) return;
      const edge = hw - dy;
      if (edge < 1.6) {
        // borda (alcatrate): faixa escura com brilho no topo
        const top = fine && edge > 0.9 && edge < 1.25;
        b.px(ix, iy, 5.5 - (1.6 - edge) * 0.8, top ? mulc(rim, 1.25) : mulc(rim, 0.95 + 0.1 * hash3(ix, iy, 71)), { sp: top ? 0.3 : 0.15 });
        return;
      }
      const pf = (uy - cy + 50) / 3, pl = Math.floor(pf), fr = (pf - pl) * 3;
      let c = mulc(plank, 0.93 + 0.1 * hash3(pl, 3, 91));          // cada tábua com seu tom
      if (fr < (fine ? 0.5 : 1)) c = mixc(plank, seam, 0.6);       // junta entre tábuas
      else if (fine && fr < 1.0) c = mulc(c, 1.07);                 // quina iluminada da tábua
      const xi = Math.floor(ux / 2), jt = (xi * 7 + pl * 13) % 23 === 0;
      if (jt && (ux / 2 - xi) < (fine ? 0.25 : 0.5)) c = mixc(c, seam, 0.45);   // emenda de topo
      if (fine && jt && Math.abs(ux / 2 - xi - 0.4) < 0.13 && Math.abs(fr - 1.8) < 0.3) c = hex(0x3a3330); // prego
      const grain = vnoise(ux * 0.35 + pl * 7.3, uy * 2.6, 77);   // veio ao longo da tábua
      c = mulc(c, 0.9 + 0.16 * grain + (fine ? 0.05 * (hash3(ix, iy, 77) - 0.5) : 0.08 * hash3(ix, iy, 77)));
      b.px(ix, iy, 3.2 + 0.5 * Math.cos((uy - cy) / hw * 1.4) - (fr < (fine ? 0.5 : 1) ? 0.25 : 0), c, { sp: 0.1 });
    });
    // escotilha, bancos, rolo de corda, mastro
    b.box(9, 8, 14, 13, 5.2, x => mixc(wood, seam, ((x % 2) ? 0.2 : 0)), { sp: 0.1 });
    b.box(30, 4, 31, 17, 4.6, wood, { sp: 0.1 });
    b.ell(19, 15, 2.2, 2.2, 1.2, 4.0, (x, y, d2) => d2 > 0.35 ? hex(0xc9b48a) : hex(0x8f7a55), { sp: 0.05 });
    b.ell(26, 11, 1.6, 1.6, 4, 6, hex(0x5a3a20), { sp: 0.2 });
    b.ell(2.5, 11, 1.4, 1.4, 1.5, 5.5, hex(0x2e2a26), { sp: 0.6 }); // gancho da lanterna
    this.add('boat', b.finish(1.0), 26 / W, 11 / H, true, 0);
    // vela: lona curva vista de cima (barriga cheia de vento)
    for (let v = 0; v < 2; v++) {
      const sw = 11, sh = 32, s = new SB(sw, sh);
      const deep = v ? 7.0 : 4.6;
      const fine = s.K > 1;
      s.area(0, 0, sw, sh, (ux, uy, ix, iy) => {
        const t = Math.min(1, (uy - 0.5) / (sh - 1));
        const belly = Math.sin(Math.min(1, Math.max(0, t) * 1.08) * Math.PI) * deep * (1 - 0.25 * t);
        const xx = ux - 1.5;
        if (xx < -0.4 || xx > belly + 0.6) return;
        const edge = xx > belly - (fine ? 0.35 : 0.6);
        let c = mixc(hex(0xf1eadb), hex(0xd6ccb4), xx / (deep + 1) * 0.6);
        const sy = (uy % 7);
        if (sy >= 3 && sy < (fine ? 3.5 : 4)) c = mixc(c, hex(0xb8ad94), 0.5);   // costura dos panos
        if (edge) c = mulc(c, 0.86);
        c = mulc(c, 0.96 + 0.06 * hash3(ix, iy, 5 + v));
        s.px(ix, iy, 13 + 9 * (1 - t) + Math.sin(Math.min(1, Math.max(0, xx) / (belly + 0.01)) * Math.PI * 0.5) * 2.4, c, { sp: 0.06 });
      });
      for (let y = 0; y < sh; y++) s.put(1, y, 12 + 9 * (1 - y / (sh - 1)), hex(0x6b4426), { sp: 0.15 }); // retranca
      this.add('sail', s.finish(0.9), 1.5 / sw, 0, true, 0).mp = true;   // espelhada, gira no mesmo mastro
    }
  },

  // ---------- objetos das ilhas ----------
  buildProps(rng) {
    const rock = (name, base, size, zmax, n) => {
      for (let v = 0; v < n; v++) {
        const w = size + Math.floor(rng() * 6), h = Math.floor(w * 0.8), b = new SB(w, h);
        const blobs = 3 + Math.floor(rng() * 3);
        for (let i = 0; i < blobs; i++) {
          const rx = w * (0.22 + rng() * 0.18), ry = h * (0.22 + rng() * 0.18);
          const cx = rx + rng() * (w - 2 * rx), cy = ry + rng() * (h - 2 * ry);
          const zz = zmax * (0.55 + rng() * 0.45);
          b.ell(cx, cy, rx, ry, zz, 0, (x, y, d2, z, ux, uy, ix, iy) => {
            const k = 0.85 + 0.12 * hash3(x, y, v * 31 + i) + 0.13 * hash3(ix, iy, v * 31 + i + 5) - (z < 1.5 ? 0.15 : 0)
              + 0.1 * (vnoise(ux / 2.2, uy / 2.2, 300 + v) - 0.5);
            return mulc(base, k);
          }, { sp: 0.08 });
        }
        // facetas (aparência lascada)
        for (let i = 0; i < b.w * b.h; i++) if (b.z[i] > -1e8) b.z[i] = Math.round(b.z[i] * 1.5) / 1.5;
        if (b.K > 1) b.bump(0.9, 1.6, 310 + v);
        this.add(name, b.finish(1.1), 0.5, 0.5, true, 0);
      }
    };
    rock('rock_dunas', hex(0x9c7c5c), 12, 8, 4);
    rock('boulder_dunas', hex(0x8f7155), 22, 14, 2);
    rock('rock_vermelha', hex(0x7a3a22), 12, 9, 4);
    rock('boulder_vermelha', hex(0x6a3220), 22, 15, 2);
    rock('rock_mata', hex(0x6d6d62), 12, 8, 3);
    rock('rock_vulcanica', hex(0x2b2828), 12, 9, 3);

    // arbusto seco
    for (let v = 0; v < 3; v++) {
      const b = new SB(14, 14);
      for (let i = 0; i < 9; i++) {
        const a = rng() * Math.PI * 2, l = 3 + rng() * 4;
        b.line(7, 7, 7 + Math.cos(a) * l, 7 + Math.sin(a) * l, 4, 1, t => mixc(hex(0x7a6440), hex(0xa48a5a), t), { sp: 0.03 });
      }
      this.add('shrub', b.finish(0.8), 0.5, 0.5, true, 0);
    }
    // palmeira (copa vista de cima, alta): folhas arqueadas com folíolos
    for (let v = 0; v < 2; v++) {
      const S = 40, b = new SB(S, S), c = S / 2;
      const fr = 11 + v;
      for (let i = 0; i < fr; i++) {
        const a = i / fr * Math.PI * 2 + (rng() - 0.5) * 0.35, L = 15 + rng() * 3;
        const curl = (rng() - 0.5) * 0.5;
        for (let t = 0; t <= 1.001; t += 0.025) {
          const aa = a + curl * t * t;
          const x = c + Math.cos(aa) * L * t, y = c + Math.sin(aa) * L * t;
          const z = 27 + 4 * Math.sin(Math.min(1, t * 1.6) * Math.PI * 0.5) - 13 * t * t;
          const dark = 0.62 + 0.38 * Math.sin(Math.min(1, t * 1.3) * Math.PI * 0.6);
          const rib = mulc(mixc(hex(0x6b7a34), hex(0x8f9a4a), t), dark);
          b.put(x, y, z + 0.6, rib, { sp: 0.15 });
          const side = Math.sin(Math.min(1, t * 1.15) * Math.PI) * (4.2 - t * 1.2);
          if (t > 0.12) for (const sg of [-1, 1]) {
            const la = aa + sg * (1.05 - t * 0.25);
            const px = x + Math.cos(la) * side, py = y + Math.sin(la) * side;
            const leaf = mulc(mixc(hex(0x3f6b25), hex(0x76a03f), 0.25 + 0.6 * hash3(i * 31 + (sg > 0 ? 1 : 0), Math.floor(t * 40), 9)), dark);
            b.line(x, y, px, py, z, z - 2.2, leaf, { sp: 0.14 });
          }
        }
      }
      // cocos e base das folhas
      b.ell(c, c, 3.2, 3.2, 1.8, 29.5, hex(0x5a4020), { sp: 0.1 });
      for (let i = 0; i < 5; i++) b.ell(c + Math.cos(i * 1.26 + v) * 2.6, c + Math.sin(i * 1.26 + v) * 2.6, 1.4, 1.4, 1.2, 30.2, mixc(hex(0x6b4a22), hex(0x8a6a2a), hash3(i, v, 4)), { sp: 0.3 });
      this.add('palm', b.finish(1.0), 0.5, 0.5, true, 0);
    }
    // árvore da mata (copa grande feita de tufos)
    for (let v = 0; v < 3; v++) {
      const S = 46 + v * 4, b = new SB(S, S), c = S / 2;
      const base = [hex(0x2f5a22), hex(0x3a6b28), hex(0x25481c)][v];
      const n = 16 + v * 3;
      for (let i = 0; i < n; i++) {
        const a = rng() * Math.PI * 2, r = Math.sqrt(rng()) * (S / 2 - 7);
        const rr = 5 + rng() * 4;
        const tint = 0.85 + rng() * 0.3;
        b.ell(c + Math.cos(a) * r, c + Math.sin(a) * r, rr, rr, 2.2 + rng() * 2, 26 + (1 - r / (S / 2)) * 6, (x, y, d2, z, ux, uy, ix, iy) => {
          const L = leafN(ux, uy, 400 + v);                                  // cachos de folhas
          const leaf = hash3(ix, iy, i * 7 + v) > 0.8 ? 1.12 : 1.0;
          return mulc(base, tint * leaf * (0.62 + 0.62 * L) * (d2 > 0.8 ? 0.85 : 1));
        }, { sp: 0.03 });
      }
      // relevo das folhas: o mesmo ruído da cor, para a luz bater nos cachos
      for (let iy = 0; iy < b.h; iy++) for (let ix = 0; ix < b.w; ix++) {
        const k = iy * b.w + ix; if (b.z[k] < -1e8) continue;
        b.z[k] += (leafN((ix + 0.5) / b.K, (iy + 0.5) / b.K, 400 + v) - 0.5) * 4.0;
      }
      this.add('tree_mata', b.finish(1.0), 0.5, 0.5, true, 0);
    }
    // samambaia
    for (let v = 0; v < 3; v++) {
      const b = new SB(16, 16);
      for (let i = 0; i < 7; i++) {
        const a = i / 7 * Math.PI * 2 + rng() * 0.4, L = 6 + rng() * 2;
        for (let t = 0; t <= 1; t += 0.06) {
          const x = 8 + Math.cos(a) * L * t, y = 8 + Math.sin(a) * L * t;
          b.put(x, y, 5 * (1 - t) + 1, mixc(hex(0x2e5d24), hex(0x58913a), t), { sp: 0.1 });
          if (((t * 100) | 0) % 18 < 9) {
            b.put(x + Math.cos(a + 1.5), y + Math.sin(a + 1.5), 4.6 * (1 - t) + 1, hex(0x4a8232), { sp: 0.1 });
            b.put(x + Math.cos(a - 1.5), y + Math.sin(a - 1.5), 4.6 * (1 - t) + 1, hex(0x3f7a2c), { sp: 0.1 });
          }
        }
      }
      this.add('fern', b.finish(0.7), 0.5, 0.5, true, 0);
    }
    // cogumelos luminosos
    for (let v = 0; v < 2; v++) {
      const b = new SB(10, 9);
      for (let i = 0; i < 3; i++) {
        const x = 2 + i * 3 + rng(), y = 3 + rng() * 3, r = 1.4 + rng();
        b.ell(x, y, r, r * 0.8, 1.5, 1.5, hex(0x7fd6c0), { sp: 0.3, em: [0.15, 0.9, 0.75] });
      }
      this.add('glowshroom', b.finish(0.8), 0.5, 0.5, true, 0);
    }
    // cristais de sal
    for (let v = 0; v < 3; v++) {
      const b = new SB(14, 12);
      for (let i = 0; i < 5; i++) {
        const x = 3 + rng() * 8, y = 3 + rng() * 6, r = 1.5 + rng() * 1.5, zz = 4 + rng() * 6;
        b.area(x - 3.5, y - 3.5, x + 3.5, y + 3.5, (ux, uy, ix, iy) => {
          const xx = ux - x - 0.5, yy = uy - y - 0.5;
          const d = Math.abs(xx) / r + Math.abs(yy) / (r * 0.8);
          if (d > 1) return;
          b.px(ix, iy, zz * (1 - d) + 1, mixc(hex(0xf2f6f7), hex(0xb9e4ea), (xx + yy + 6) / 12), { sp: 0.95, em: [0.05, 0.35, 0.42] });
        });
      }
      this.add('crystal', b.finish(1.3), 0.5, 0.5, true, 0);
    }
    // ossada gigante (costelas)
    {
      const b = new SB(56, 30);
      const bone = hex(0xe2d6bd);
      b.line(4, 15, 50, 15, 3, 3, (t) => mulc(bone, 0.9 + 0.1 * Math.sin(t * 40)), { sp: 0.2 }, 3);
      for (let i = 0; i < 7; i++) {
        const x = 10 + i * 5.6;
        for (const sg of [-1, 1]) {
          for (let t = 0; t <= 1; t += 0.05) {
            const px = x + Math.sin(t * 1.6) * 3 * (1 - i / 9), py = 15 + sg * t * 12;
            b.ell(px, py, 1.1, 1.1, 1.2, 4 + Math.sin(t * Math.PI) * 4, mulc(bone, 0.85 + 0.15 * (1 - t)), { sp: 0.2 });
          }
        }
      }
      b.ell(51, 15, 4, 3.4, 3, 2, (x, y) => (x === 52 && (y === 14 || y === 16)) ? hex(0x2a221a) : bone, { sp: 0.2 });
      this.add('bones', b.finish(1.0), 0.5, 0.5, true, 0);
    }
    // destroços de metal (Ilha Vermelha)
    for (let v = 0; v < 2; v++) {
      const b = new SB(20, 14);
      const K = b.K;
      b.box(1, 2, 18, 11, 3, (x, y, _, z, ux, uy) => {
        const rust = vnoise(ux / 3 + v * 9, uy / 3, 44) > 0.6;
        let c = rust ? mixc(hex(0x8a4b2a), hex(0x6a3418), vnoise(ux * 1.5, uy * 1.5, 45) * 0.6) : hex(0x7c8790);
        const sx = ux % 6, sy = uy - 6;
        if (sx < 1 / K || (sy >= 0 && sy < 1 / K)) c = mulc(c, 0.7);
        return mulc(c, 0.9 + 0.15 * hash3(Math.floor(ux * K), Math.floor(uy * K), v));
      }, { sp: 0.7 });
      for (let i = 0; i < 6; i++) b.put(3 + i * 3, 3, 3.6, hex(0x3a3f44), { sp: 0.9 });
      this.add('debris', b.finish(1.0), 0.5, 0.5, true, 0);
    }
    // colunas de basalto
    for (let v = 0; v < 3; v++) {
      const b = new SB(26, 24);
      const cols = 7 + Math.floor(rng() * 4);
      for (let i = 0; i < cols; i++) {
        const cx = 5 + rng() * 16, cy = 5 + rng() * 14, r = 2.6 + rng() * 1.4, zz = 5 + rng() * 12;
        const rim = b.K > 1 ? 0.55 : 0.8;
        b.area(cx - 4.5, cy - 4.5, cx + 4.5, cy + 4.5, (ux, uy, ix, iy) => {
          const ax = Math.abs(ux - cx), ay = Math.abs(uy - cy);
          const hx = Math.max(ax * 0.866 + ay * 0.5, ay);
          if (hx > r) return;
          const edge = r - hx, crack = b.K > 1 && hash3(ix, iy, 33 + i) > 0.93;
          b.px(ix, iy, zz - (edge < rim ? 0.6 : 0) - (crack ? 0.3 : 0), mulc(hex(0x3a3634), 0.8 + 0.3 * (zz / 17) + (edge < rim ? -0.15 : 0) + (crack ? -0.12 : 0.04 * hash3(ix, iy, 7))), { sp: 0.25 });
        });
      }
      this.add('basalt', b.finish(1.2), 0.5, 0.5, true, 0);
    }
    // obsidiana
    for (let v = 0; v < 2; v++) {
      const b = new SB(12, 10);
      for (let i = 0; i < 3; i++) {
        const x = 3 + rng() * 6, y = 3 + rng() * 4, zz = 3 + rng() * 5;
        b.area(x - 3, y - 3, x + 4, y + 4, (ux, uy, ix, iy) => {
          const xx = ux - x - 0.5, yy = uy - y - 0.5;
          const d = Math.abs(xx) / 2.4 + Math.abs(yy) / 1.8;
          if (d > 1) return;
          b.px(ix, iy, zz * (1 - d), mixc(hex(0x15121a), hex(0x3b3046), (xx + 3) / 6), { sp: 1.0 });
        });
      }
      this.add('obsidian', b.finish(1.4), 0.5, 0.5, true, 0);
    }
    // respiradouro de brasas
    {
      const b = new SB(18, 16);
      b.ell(9, 8, 8, 7, 3.5, 0, (x, y, d2, z, ux, uy, ix, iy) => d2 < 0.3 ? hex(0x1a0f0a) : mulc(hex(0x2b2624), 0.8 + 0.3 * hash3(ix, iy, 3)), { sp: 0.2 });
      b.ell(9, 8, 3.2, 2.6, 0.5, 1.0, (x, y, d2) => mixc(hex(0xffc860), hex(0xff5a10), d2), { sp: 0.1, em: [3.5, 1.2, 0.2] });
      this.add('vent', b.finish(1.0), 0.5, 0.5, true, 0);
    }
    // tronco (aparece quando a copa some perto do jogador)
    for (let v = 0; v < 2; v++) {
      const b = new SB(9, 9);
      b.ell(4.5, 4.5, 3.4 - v * 0.6, 3.4 - v * 0.6, 2.2, 21, (x, y, d2, z, ux, uy, ix, iy) => {
        const ring = Math.floor(Math.sqrt(d2) * 4) % 2;
        return mulc(v ? hex(0x7a5a34) : hex(0x5a3f26), 0.8 + 0.25 * hash3(ix, iy, 21 + v) + ring * 0.06);
      }, { sp: 0.06 });
      this.add('trunk', b.finish(1.0), 0.5, 0.5, true, 0);
    }
    // gaivota (vista de cima, 2 quadros de asa)
    for (let f = 0; f < 2; f++) {
      const b = new SB(15, 9);
      const span = f ? 6.5 : 7;
      for (const sg of [-1, 1]) {
        for (let t = 0; t <= 1; t += 0.08) {
          const x = 7 + sg * span * t, y = 4 + (f ? -1.5 : 1.2) * t * t + t * 0.6;
          b.put(x, y, 2.4 - t * (f ? 0.2 : 1.2), t > 0.75 ? hex(0x2b2b2e) : mixc(hex(0xd9dcdf), hex(0x9aa0a6), t * 0.7), { sp: 0.2 });
          b.put(x, y + 1, 2.2 - t, mixc(hex(0xc9ccd0), hex(0x8a9096), t), { sp: 0.2 });
        }
      }
      b.ell(7, 4.5, 1.4, 2.6, 1.6, 2, hex(0xf2f3f4), { sp: 0.25 });
      b.put(7, 2, 3.4, hex(0xe0b13a), { sp: 0.3 });
      this.add('gull', b.finish(0.8), 0.5, 0.5, true, 0);
    }
  },

  // ---------- inimigos ----------
  buildEnemies() {
    // Rastejador: visto de cima, carapaça segmentada, 6 patas (2 quadros)
    const pal = [[0xb89a6a, 0x7d6544], [0x8a3c22, 0x4e1f12], [0x4f6b2c, 0x2b3c18], [0x2c2626, 0x161212],
      [0x6a8a86, 0x2e4644], [0xd88a6a, 0x7a3a2a], [0x8a6a9a, 0x3a2a48], [0xc8c4b4, 0x5a5650]];   // 4 afogado, 5 caranguejo, 6 esporado, 7 fantasma
    pal.forEach((pc, bi) => {
      for (let fr = 0; fr < 2; fr++) {
        const W = 20, H = 16, b = new SB(W, H);
        const shell = hex(pc[0]), dark = hex(pc[1]);
        // patas
        for (let i = 0; i < 3; i++) {
          const x = 7 + i * 3.5, sw = ((i + fr) % 2 ? 1.5 : -1.5);
          for (const sg of [-1, 1]) b.line(x, 8, x + sw, 8 + sg * 7, 2.5, 0.5, dark, { sp: 0.2 });
        }
        // pinças
        for (const sg of [-1, 1]) { b.line(15, 8 + sg * 2, 19, 8 + sg * 3.5, 2.5, 2, dark, { sp: 0.3 }); b.put(19, 8 + sg * 4.5, 2, dark, { sp: 0.3 }); }
        // corpo segmentado
        for (let s = 0; s < 4; s++) b.ell(5 + s * 3, 8, 3.2, 3.6 - Math.abs(s - 1.5) * 0.4, 3.2, 1.5, (x, y, d2) => mulc(s % 2 ? shell : mixc(shell, dark, 0.25), d2 > 0.7 ? 0.75 : 1), { sp: 0.45 });
        b.ell(16, 8, 2.4, 2.6, 2.4, 2, shell, { sp: 0.5 });
        // olhos (brilham no aviso de ataque)
        b.put(17, 7, 4.6, hex(0x200808), { sp: 0.9, em: [2.2, 0.15, 0.05] });
        b.put(17, 9, 4.6, hex(0x200808), { sp: 0.9, em: [2.2, 0.15, 0.05] });
        this.add('crawler' + bi, b.finish(1.1), 0.5, 0.5, true, 0);
      }
    });
    // Brasa: orbe flutuante de crosta com núcleo em chamas
    for (let fr = 0; fr < 3; fr++) {
      const b = new SB(14, 16);
      b.ell(7, 7, 5.2, 5.2, 4.5, 0, (x, y, d2, z, ux, uy, ix, iy) => {
        const crack = vnoise(ux / 1.6 + fr * 3, uy / 1.6, 12) > 0.62;
        return crack ? hex(0xffb347) : mulc(hex(0x2a1a14), 0.8 + 0.3 * hash3(ix, iy, fr));
      }, { sp: 0.3 });
      for (let i = 0; i < b.w * b.h; i++) {
        if (b.z[i] < -1e8) continue;
        const c = [b.col[i * 3], b.col[i * 3 + 1], b.col[i * 3 + 2]];
        if (c[0] > 0.9) { b.em[i * 3] = 4; b.em[i * 3 + 1] = 1.6 + fr * 0.2; b.em[i * 3 + 2] = 0.25; }
      }
      b.ell(7, 13.5, 2, 1.2, 0.5, 0, hex(0xff7a20), { em: [3, 0.9, 0.1] });
      this.add('ember', b.finish(0.9), 0.5, 1, false, 4);
    }
  },

  // ---------- vida no cenário (vistos de cima, cabeça para cima) ----------
  buildLife() {
    // peixe que pula: prateado, dorso azulado
    {
      const b = new SB(5, 10);
      b.ell(2.5, 4.2, 1.45, 3.4, 1.4, 1, (x, y, d2, z, ux) => mixc(hex(0xdfe8ee), hex(0x3d5a70), Math.max(0, 1 - Math.abs(ux - 2.5) * 1.6) * 0.8), { sp: 0.8 });
      for (let t = 0; t <= 1; t += 0.1) for (const sg of [-1, 1]) b.put(2.5 + sg * t * 1.4, 7.6 + t * 1.6, 1.2, hex(0x8ea4b4), { sp: 0.6 });
      b.put(2, 1.6, 2.6, hex(0x101418), { sp: 0.9 }); b.put(3, 1.6, 2.6, hex(0x101418), { sp: 0.9 });
      this.add('fish', b.finish(0.9), 0.5, 0.5, true, 0);
    }
    // peixinho do cardume (fica debaixo d'água: cor do dorso escuro)
    {
      const b = new SB(3, 6);
      b.ell(1.5, 2.4, 0.85, 2.0, 0.8, 0, (x, y, d2) => mixc(hex(0x2b3a3c), hex(0x4f6466), d2), { sp: 0.2 });
      b.put(1, 4.6, 0.5, hex(0x2b3a3c)); b.put(2, 4.6, 0.5, hex(0x2b3a3c));
      this.add('fishs', b.finish(0.6), 0.5, 0.5, true, 0);
    }
    // caranguejo: carapaça, quatro patas de cada lado (2 quadros) e as pinças na frente
    for (let f = 0; f < 2; f++) {
      const b = new SB(10, 8), shell = hex(0xd5652e), dark = hex(0x8a3418);
      for (let i = 0; i < 4; i++) for (const sg of [-1, 1]) {
        const y = 3.4 + i * 0.85, sw = ((i + f) % 2 ? 0.7 : -0.5);
        b.line(5 + sg * 1.8, y, 5 + sg * 4.2, y + sw, 1.2, 0.4, dark, { sp: 0.3 });
      }
      for (const sg of [-1, 1]) { b.line(5 + sg * 1.2, 2.6, 5 + sg * 2.4, 1.0, 1.4, 1.4, dark, { sp: 0.4 }); b.ell(5 + sg * 2.6, 0.9, 0.8, 0.65, 0.8, 1.2, shell, { sp: 0.5 }); }
      b.ell(5, 4.4, 2.5, 1.8, 1.6, 0.8, (x, y, d2) => mulc(shell, 1.05 - d2 * 0.35), { sp: 0.55 });
      b.put(4, 2.7, 2.6, hex(0x141010), { sp: 0.9 }); b.put(6, 2.7, 2.6, hex(0x141010), { sp: 0.9 });
      this.add('crab', b.finish(1.0), 0.5, 0.5, true, 0);
    }
    // borboletas: 4 cores, asas abertas e fechando
    const wings = [[0xf2c93a, 0x2a2010], [0xf4f1e6, 0x6a6a64], [0x4a8ee0, 0x15233a], [0xe8782a, 0x2a1608]];
    wings.forEach(wc => {
      for (let f = 0; f < 2; f++) {
        const b = new SB(8, 7), c1 = hex(wc[0]), c2 = hex(wc[1]), sx = f ? 0.45 : 1;
        for (const sg of [-1, 1]) {
          b.ell(4 + sg * 1.9 * sx, 2.4, 1.8 * sx + 0.15, 1.7, 0.5, 2, (x, y, d2) => d2 > 0.62 ? c2 : c1, { sp: 0.25 });
          b.ell(4 + sg * 1.4 * sx, 4.6, 1.2 * sx + 0.15, 1.3, 0.5, 2, (x, y, d2) => d2 > 0.6 ? c2 : mulc(c1, 0.9), { sp: 0.25 });
        }
        b.box(3.6, 1.2, 4.2, 5.6, 2.9, hex(0x1a1612), { sp: 0.3 });
        this.add('butterfly', b.finish(0.6), 0.5, 0.5, true, 0);
      }
    });
    // mariposa (clara, para aparecer na luz da lanterna)
    for (let f = 0; f < 2; f++) {
      const b = new SB(6, 5), c = hex(0xd8cdb4), sx = f ? 0.55 : 1;
      for (const sg of [-1, 1]) b.ell(3 + sg * 1.4 * sx, 2.4, 1.4 * sx + 0.1, 1.5, 0.4, 1.5, (x, y, d2) => mulc(c, 1 - d2 * 0.3), { sp: 0.2 });
      b.box(2.7, 1, 3.2, 4, 2, hex(0x5a4e3e), { sp: 0.2 });
      this.add('moth', b.finish(0.6), 0.5, 0.5, true, 0);
    }
  },

  buildPickups() {
    const fruits = [[0xd6572a, 0x8a2a14], [0xe7a13a, 0x9a5a12], [0x7a3a8a, 0x3e1a48]];
    fruits.forEach(f => {
      const b = new SB(7, 7);
      b.ell(3.5, 3.8, 2.6, 2.4, 2.4, 0.5, (x, y, d2) => mixc(hex(f[0]), hex(f[1]), d2 * 0.8), { sp: 0.5 });
      b.put(3, 1, 3.2, hex(0x4a7a2a), { sp: 0.2 }); b.put(4, 1, 3.2, hex(0x5f9a34), { sp: 0.2 });
      this.add('fruit', b.finish(0.9), 0.5, 0.5, true, 0);
    });
  },
};
