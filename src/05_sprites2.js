// ============================================================
// SPRITES NOVOS (etapas 2 a 6): mar, porto, barcos, coleta,
// criaturas, masmorras e chefes. Mesmo jeito dos outros: forma,
// relevo (vira luz de verdade), brilho e emissão por pixel.
// ============================================================
Object.assign(Sprites, {
  buildExtra(rng) {
    const S = this;
    const add = (n, b, s, px, py, foot) => S.add(n, b.finish(s || 1), px == null ? 0.5 : px, py == null ? 0.5 : py, true, foot || 0);
    const N = (ux, uy, s, f) => vnoise(ux / (f || 2), uy / (f || 2), s);

    // ---------- recifes: pedra escura com alga, metade dentro da água ----------
    for (let v = 0; v < 3; v++) {
      const w = 16 + v * 4, h = 12 + v * 3, b = new SB(w, h);
      const n = 4 + v;
      for (let i = 0; i < n; i++) {
        const rx = 2.4 + rng() * 3.5, ry = 2 + rng() * 3, cx = rx + rng() * (w - 2 * rx), cy = ry + rng() * (h - 2 * ry);
        const peak = 2.5 + rng() * 3.5;
        b.ell(cx, cy, rx, ry, peak, -1.2, (x, y, d2, z, ux, uy) => {
          let c = mixc(hex(0x2d3436), hex(0x515a57), N(ux, uy, 400 + v, 1.4));
          if (z < 0.6) c = mixc(c, hex(0x2e5a46), 0.55);                 // alga na linha d'água
          if (z > 2.6 && N(ux, uy, 410, 0.8) > 0.62) c = mixc(c, hex(0xd8d4c8), 0.5);  // craca branca
          return mulc(c, 0.85 + 0.2 * hash3(x, y, 401 + i));
        }, { sp: 0.35 });
      }
      for (let i = 0; i < b.w * b.h; i++) if (b.z[i] > -1e8) b.z[i] = Math.round(b.z[i] * 2) / 2;
      add('recife', b, 1.3);
    }
    // ---------- boias (vermelha e verde) com luz no topo ----------
    for (let v = 0; v < 2; v++) {
      const b = new SB(7, 7), c0 = v ? hex(0x2f8a4a) : hex(0xb8322a);
      b.ell(3.5, 3.5, 3.2, 3.2, 2.2, 0.5, (x, y, d2, z, ux, uy) => {
        const band = Math.floor((Math.atan2(uy - 3.5, ux - 3.5) + Math.PI) / (Math.PI / 3)) % 2;
        return mulc(band ? c0 : hex(0xe8e2d0), 0.82 + 0.25 * (1 - d2));
      }, { sp: 0.5 });
      b.ell(3.5, 3.5, 1.1, 1.1, 1.4, 3.2, v ? [0.6, 1, 0.65] : [1, 0.6, 0.5], { sp: 0.9, em: v ? [0.4, 1.6, 0.5] : [1.6, 0.4, 0.3] });
      add('boia', b, 1.0);
    }
    // ---------- garrafa com mensagem (boiando) ----------
    {
      const b = new SB(9, 4);
      b.area(0, 0, 9, 4, (ux, uy, ix, iy) => {
        const dx = ux - 4.2, dy = uy - 2;
        const r = ux < 6.4 ? 1.5 : 0.8;
        if (Math.abs(dy) > r || ux < 0.6 || ux > 8.4) return;
        const glass = mixc(hex(0x3f7a5a), hex(0xb8e0c8), 0.3 + 0.7 * (dy < -0.4 ? 1 : 0));
        const paper = ux > 1.6 && ux < 5.8 && Math.abs(dy) < 0.8;
        const cork = ux > 7.6;
        b.px(ix, iy, 1.5 + Math.sqrt(Math.max(0, 1 - dy * dy / (r * r))) * 1.3, cork ? hex(0xa07040) : paper ? mixc(hex(0xe8dcc0), glass, 0.3) : glass, { sp: cork ? 0.1 : 0.85 });
      });
      add('garrafa', b, 1.0);
    }
    // ---------- curiosidades (concha espiral, leque, estrela) ----------
    for (let v = 0; v < 3; v++) {
      const b = new SB(7, 7);
      if (v === 0) b.area(0, 0, 7, 7, (ux, uy, ix, iy) => {
        const dx = ux - 3.5, dy = uy - 3.5, r = Math.hypot(dx, dy); if (r > 3.2) return;
        const a = Math.atan2(dy, dx), sp = (a / (Math.PI * 2) + r / 1.6) % 1;
        b.px(ix, iy, 2.4 * (1 - r / 3.4) + 0.6, mixc(hex(0xf0d6b0), hex(0xa8603a), sp > 0.5 ? 0.6 : 0.1), { sp: 0.7 });
      });
      else if (v === 1) b.area(0, 0, 7, 7, (ux, uy, ix, iy) => {
        const dx = ux - 3.5, dy = uy - 5.6, r = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
        if (r > 4.6 || dy > 0.2 || a > -0.35 || a < -2.8) return;
        const rib = Math.abs(Math.sin(a * 7)) > 0.5;
        b.px(ix, iy, 1 + (rib ? 0.7 : 0.2) + (1 - r / 4.6), mixc(hex(0xf2b8a0), hex(0xd06a50), rib ? 0.2 : 0.6), { sp: 0.5 });
      });
      else b.area(0, 0, 7, 7, (ux, uy, ix, iy) => {
        const dx = ux - 3.5, dy = uy - 3.5, r = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
        const arm = 1.0 + 2.4 * Math.pow(Math.abs(Math.cos(a * 2.5)), 3);
        if (r > arm) return;
        b.px(ix, iy, 1.4 * (1 - r / arm) + 0.5, mulc(hex(0xe07a3a), 0.85 + 0.3 * hash3(ix, iy, 77)), { sp: 0.25 });
      });
      add('curio', b, 1.0);
    }
    // ---------- baú: fechado e aberto ----------
    for (let v = 0; v < 2; v++) {
      const b = new SB(12, 9);
      const wood = hex(0x7a4a26), iron = hex(0x3a3634), gold = hex(0xe0b84a);
      b.box(0.5, 1, 11, 8, v ? 3 : 5, (x, y, d2, z, ux, uy) => {
        let c = mulc(wood, 0.85 + 0.18 * N(ux * 3, uy * 0.6, 420));
        if (Math.abs(ux - 3) < 0.6 || Math.abs(ux - 8.5) < 0.6) c = iron;
        if (v && ux > 1.5 && ux < 10 && uy > 2 && uy < 7) c = mixc(gold, hex(0xfff0b0), N(ux * 2, uy * 2, 421));
        return c;
      }, { sp: 0.3 });
      if (!v) b.ell(5.75, 4.5, 0.9, 0.9, 0.6, 5.2, gold, { sp: 0.9 });
      else b.box(0.5, 0, 11, 1.2, 9, x => mulc(wood, 0.8), { sp: 0.2 });
      add('bau', b, 1.2);
    }
    // ---------- materiais soltos para pegar ----------
    {
      // madeira: tábuas amarradas
      let b = new SB(10, 6);
      for (let i = 0; i < 3; i++) b.box(0.5, 0.6 + i * 1.7, 9.5, 1.9 + i * 1.7, 2.2 + (i === 1 ? 0.5 : 0), (x, y, d, z, ux, uy) => mulc(hex(0xa8743e), 0.85 + 0.2 * N(ux * 0.5, uy * 4 + i, 430)), { sp: 0.1 });
      b.box(2.5, 0.4, 3.2, 5.6, 3.1, hex(0x8f7a55)); b.box(7, 0.4, 7.7, 5.6, 3.1, hex(0x8f7a55));
      add('mat', b, 1.0);
      // metal: chapa e engrenagem
      b = new SB(9, 8);
      b.box(0.5, 1.5, 6.5, 6.5, 1.6, (x, y, d, z, ux, uy) => mixc(hex(0x6c7276), hex(0x8a5a3a), N(ux, uy, 431) > 0.6 ? 0.6 : 0), { sp: 0.7 });
      b.area(3, 1, 9, 7, (ux, uy, ix, iy) => { const r = Math.hypot(ux - 6, uy - 4), a = Math.atan2(uy - 4, ux - 6); const R = 2.6 + (Math.cos(a * 8) > 0.3 ? 0.5 : 0); if (r > R || r < 0.8) return; b.px(ix, iy, 2.6, mulc(hex(0x9aa0a4), 0.8 + 0.3 * (1 - r / R)), { sp: 0.85 }); });
      add('mat', b, 1.0);
      // lona: rolo de pano
      b = new SB(10, 6);
      b.area(0.5, 1, 9.5, 5, (ux, uy, ix, iy) => { const dy = (uy - 3) / 2; if (Math.abs(dy) > 1) return; b.px(ix, iy, 1 + 1.8 * Math.sqrt(1 - dy * dy), mulc(hex(0xe0d6bc), 0.8 + 0.2 * (Math.sin(ux * 6) * 0.5 + 0.5)), { sp: 0.1 }); });
      add('mat', b, 1.0);
      // corda: rolo
      b = new SB(8, 8);
      b.area(0, 0, 8, 8, (ux, uy, ix, iy) => { const r = Math.hypot(ux - 4, uy - 4); if (r > 3.6 || r < 1.1) return; const tw = Math.sin(Math.atan2(uy - 4, ux - 4) * 9 + r * 4); b.px(ix, iy, 1.5 + tw * 0.4 + (1 - Math.abs(r - 2.4)), mulc(hex(0xc9a870), 0.8 + 0.25 * tw), { sp: 0.05 }); });
      add('mat', b, 1.0);
    }
    // ---------- boia de pesca ----------
    {
      const b = new SB(4, 4);
      b.ell(2, 2, 1.5, 1.5, 1.2, 0.4, (x, y, d2, z, ux, uy) => uy < 2 ? hex(0xd03a2a) : hex(0xf0ece0), { sp: 0.6 });
      add('flutuador', b, 1.0);
    }
    // ---------- farol (visto de cima): torre redonda listrada com a lanterna ----------
    {
      const b = new SB(20, 20);
      b.ell(10, 10, 9.5, 9.5, 3, 0, (x, y, d2, z, ux, uy) => mulc(hex(0x8a8478), 0.8 + 0.25 * N(ux, uy, 440, 1.2)), { sp: 0.1 });  // base de pedra
      b.ell(10, 10, 6.5, 6.5, 22, 3, (x, y, d2, z, ux, uy) => {
        const band = Math.floor(z / 4) % 2;
        return mulc(band ? hex(0xb8322a) : hex(0xeeeae0), 0.75 + 0.3 * (1 - d2));
      }, { sp: 0.3 });
      b.ell(10, 10, 4, 4, 3, 25, [0.95, 0.9, 0.7], { sp: 0.9, em: [3.2, 2.7, 1.5] });
      b.ell(10, 10, 2.2, 2.2, 2, 28, hex(0x2a2826), { sp: 0.6 });
      add('farol', b, 1.0);
    }
    // ---------- píer de madeira ----------
    {
      const W = 12, H = 44, b = new SB(W, H);
      b.area(0, 0, W, H, (ux, uy, ix, iy) => {
        const plank = Math.floor(uy / 1.6), fr = uy / 1.6 - plank;
        let c = mulc(hex(0x8f6236), 0.8 + 0.25 * hash3(plank, 3, 450));
        if (fr < 0.18) c = mulc(c, 0.55);
        if (ux < 1 || ux > W - 1) c = hex(0x5a3a20);
        b.px(ix, iy, 3 + (ux < 1 || ux > W - 1 ? 0.6 : 0), mulc(c, 0.9 + 0.15 * N(ux * 3, uy * 0.3, 451)), { sp: 0.08 });
      });
      for (const yy of [6, 20, 34]) for (const xx of [0.8, W - 0.8]) b.ell(xx, yy, 1.1, 1.1, 1.6, 3.2, hex(0x4a2e18));
      add('pier', b, 1.0, 0.5, 0.0);
    }
    // ---------- casas do porto (telhado visto de cima) ----------
    for (let v = 0; v < 3; v++) {
      const W = 22 + v * 4, H = 16 + v * 2, b = new SB(W, H);
      const roof = [hex(0xa84a32), hex(0x6b5a48), hex(0x3e5a6a)][v];
      b.area(0, 0, W, H, (ux, uy, ix, iy) => {
        if (ux < 0.5 || ux > W - 0.5 || uy < 0.5 || uy > H - 0.5) return;
        const ridge = 1 - Math.abs(uy - H / 2) / (H / 2);
        const tile = Math.floor(ux / 2) + Math.floor(uy / 1.5) * 7;
        let c = mulc(roof, 0.75 + 0.35 * ridge + 0.1 * hash3(tile, v, 460));
        if ((uy / 1.5) % 1 < 0.2) c = mulc(c, 0.7);
        b.px(ix, iy, 8 + ridge * 6, c, { sp: 0.15 });
      });
      b.box(W * 0.7, H * 0.2, W * 0.7 + 2, H * 0.2 + 2, 16, hex(0x6a6058));   // chaminé
      add('casa', b, 1.0);
    }
    // ---------- barco mercante (casco maior com carga) ----------
    {
      const W = 58, H = 24, b = new SB(W, H), cy = H / 2;
      const half = x => x >= 24 ? 10.6 * Math.sqrt(Math.max(0, 1 - Math.pow((x - 24) / 33, 2))) : 10.6 * Math.pow(Math.max(0, 1 - Math.pow((24 - x) / 25, 4)), 0.5);
      b.area(0, 0, W, H, (ux, uy, ix, iy) => {
        const hw = half(ux), dy = Math.abs(uy - cy); if (dy > hw) return;
        const edge = hw - dy;
        if (edge < 1.6) { b.px(ix, iy, 5.5, mulc(hex(0x3e2a1c), 0.95 + 0.1 * hash3(ix, iy, 470)), { sp: 0.15 }); return; }
        const pl = Math.floor((uy + 50) / 3);
        b.px(ix, iy, 3.2, mulc(hex(0x6e4c32), 0.88 + 0.14 * hash3(pl, 1, 471) + 0.1 * N(ux * 0.4 + pl, uy * 2, 472)), { sp: 0.1 });
      });
      for (const [x0, y0] of [[8, 6], [8, 13], [15, 9], [38, 7]]) b.box(x0, y0, x0 + 5, y0 + 4, 9, (x, y, d, z, ux, uy) => mulc(hex(0xa07a4a), 0.85 + 0.2 * ((Math.floor(ux) + Math.floor(uy)) % 2)), { sp: 0.1 });
      b.ell(30, 12, 1.8, 1.8, 5, 6, hex(0x4a3020));
      add('barco_npc', b, 1.0, 30 / W, 12 / H);
    }
    // ---------- barcos novos: saveiro e escuna ----------
    const hull = (name, W, H, mast, cargo) => {
      const b = new SB(W, H), cy = H / 2, R = H / 2 - 1.2, bow = W * 0.42;
      const half = x => x >= bow ? R * Math.sqrt(Math.max(0, 1 - Math.pow((x - bow) / (W - bow - 0.5), 2))) : R * Math.pow(Math.max(0, 1 - Math.pow((bow - x) / (bow + 1), 4)), 0.5);
      b.area(0, 0, W, H, (ux, uy, ix, iy) => {
        const hw = half(ux), dy = Math.abs(uy - cy); if (dy > hw) return;
        const edge = hw - dy;
        if (edge < 1.7) { b.px(ix, iy, 6, mulc(hex(0x5a3a22), 0.9 + 0.15 * hash3(ix, iy, 480) + (edge > 0.9 ? 0.15 : 0)), { sp: 0.2 }); return; }
        const pf = (uy - cy + 50) / 3, pl = Math.floor(pf), fr = (pf - pl) * 3;
        let c = mulc(hex(0xb5824e), 0.9 + 0.12 * hash3(pl, 7, 481));
        if (fr < 0.45) c = mixc(c, hex(0x5a381f), 0.6);
        b.px(ix, iy, 3.4 + 0.5 * Math.cos((uy - cy) / hw * 1.4), mulc(c, 0.9 + 0.14 * N(ux * 0.35 + pl * 7, uy * 2.6, 482)), { sp: 0.1 });
      });
      for (const m of mast) b.ell(m, cy, 1.8, 1.8, 5, 6, hex(0x5a3a20), { sp: 0.2 });
      for (const [x0, y0, w, h] of cargo) b.box(x0, y0, x0 + w, y0 + h, 6, (x, y, d, z, ux, uy) => mixc(hex(0x8a5a33), hex(0x5a381f), (Math.floor(ux) % 2) * 0.3), { sp: 0.1 });
      b.ell(3, cy, 1.4, 1.4, 1.5, 5.5, hex(0x2e2a26), { sp: 0.6 });
      return b;
    };
    add('saveiro', hull('saveiro', 58, 24, [30], [[10, 8, 6, 8], [40, 9, 4, 6]]), 1.0, 30 / 58, 12 / 24);
    add('escuna', hull('escuna', 74, 28, [24, 46], [[8, 9, 7, 10], [33, 10, 6, 8], [56, 11, 5, 6]]), 1.0, 36 / 74, 14 / 28);
    // figura de proa (pequena, vai na ponta) e bandeira
    for (let v = 0; v < 3; v++) {
      const b = new SB(6, 5);
      const c = [hex(0xd8b48a), hex(0x3a7a4a), hex(0x8a6a4a)][v];
      b.ell(3, 2.5, 2.6, 1.8, 3, 4, (x, y, d2) => mulc(c, 0.8 + 0.3 * (1 - d2)), { sp: 0.6 });
      add('figura', b, 1.0);
    }
    for (let v = 0; v < 4; v++) {
      const b = new SB(8, 5);
      b.area(0, 0, 8, 5, (ux, uy, ix, iy) => {
        let c = [hex(0x1e2a4a), hex(0x151515), hex(0xd8a23a), hex(0x2a4a8a)][v];
        const cx = ux - 4, cy2 = uy - 2.5;
        if (v === 0 && (Math.abs(cx) < 0.5 && Math.abs(cy2) < 1.8 || Math.abs(cy2 - 1.2) < 0.4 && Math.abs(cx) < 1.6)) c = hex(0xe8e2d0);
        if (v === 1 && Math.hypot(cx, cy2 + 0.3) < 1.3) c = hex(0xe8e2d0);
        if (v === 2 && Math.hypot(cx, cy2) < 1.4) c = hex(0xf6e6a0);
        if (v === 3 && Math.abs(cx) + Math.abs(cy2) < 1.6) c = hex(0xf0f0f0);
        b.px(ix, iy, 18 + Math.sin(ux * 1.3) * 0.6, c, { sp: 0.1 });
      });
      add('bandeira', b, 1.0, 0, 0.5);
    }
    if (this.buildExtra2) this.buildExtra2(rng);
  },
});
