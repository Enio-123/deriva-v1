// ============================================================
// SPRITES DA ETAPA 5: ilhas novas (Cidade Afundada, Recife das Ondas,
// Bosque de Esporos, Cemitério de Navios), entrada de masmorra,
// forja, estufa, verme das dunas, ferramentas e o Kraken.
// Mesmo jeito dos outros: forma, relevo, brilho e emissão por pixel.
// ============================================================
Object.assign(Sprites, {
  buildExtra2(rng) {
    const S = this;
    const add = (n, b, s, px, py) => S.add(n, b.finish(s || 1), px == null ? 0.5 : px, py == null ? 0.5 : py, true, 0);
    const N = (ux, uy, s, f) => vnoise(ux / (f || 2), uy / (f || 2), s);
    const moss = hex(0x3e6a4a);

    // ---------- entrada de masmorra: moldura de pedra e degraus descendo no escuro ----------
    {
      const W = 26, H = 22, b = new SB(W, H);
      b.area(0, 0, W, H, (ux, uy, ix, iy) => {
        const fx = Math.abs(ux - W / 2), fy = Math.abs(uy - H / 2);
        if (fx > W / 2 - 0.5 || fy > H / 2 - 0.5) return;
        if (fx < 7 && fy < 6) {
          const st = Math.floor((uy - (H / 2 - 6)) / 2);   // 0 (em cima) a 5 (fundo)
          const c = mulc(hex(0x5a544c), Math.max(0.06, 0.72 - st * 0.14));
          b.px(ix, iy, Math.max(0.2, 1.4 - st * 0.24), (uy - (H / 2 - 6)) % 2 < 0.45 ? mulc(c, 0.55) : c, { sp: 0.05 });
          return;
        }
        const row = Math.floor(uy / 3), bx = Math.floor((ux + (row % 2) * 2) / 4);
        let c = mulc(hex(0x8a8276), 0.78 + 0.25 * hash3(bx, row, 501) + 0.1 * N(ux, uy, 502, 1.3));
        const mortar = ((ux + (row % 2) * 2) % 4 < 0.45) || (uy % 3 < 0.45);
        if (mortar) c = mulc(c, 0.55);
        if (N(ux, uy, 503, 2.5) > 0.66) c = mixc(c, moss, 0.45);
        b.px(ix, iy, mortar ? 3.2 : 4 + hash3(bx, row, 504) * 0.8, c, { sp: 0.08 });
      });
      add('entrada', b, 1.1);
    }
    // ---------- trilha da mata selvagem: arco de cipós e folhas com o escuro no meio ----------
    {
      const W = 28, H = 22, b = new SB(W, H);
      b.area(0, 0, W, H, (ux, uy, ix, iy) => {
        const dx = (ux - W / 2) / (W / 2 - 0.5), dy = (uy - H / 2) / (H / 2 - 0.5), d = Math.hypot(dx, dy);
        if (d > 1) return;
        if (d < 0.42) { b.px(ix, iy, 0.3, mulc(hex(0x0c140a), 0.6 + 0.4 * N(ux, uy, 505, 1)), { sp: 0.02 }); return; }
        const leaf = leafN(ux, uy, 506);
        if (leaf < 0.32 && d > 0.8) return;
        b.px(ix, iy, 3 + 6 * (1 - Math.abs(d - 0.72) * 2.4) + leaf * 2, mulc(mixc(hex(0x1e3a14), hex(0x4a7a2a), leaf), 0.8 + 0.3 * (1 - d)), { sp: 0.12 });
      });
      for (let i = 0; i < 7; i++) { const x = 8 + rng() * 12; b.line(x, 6, x + (rng() - 0.5) * 3, 14 + rng() * 3, 5, 3, hex(0x2e4a1a), { sp: 0.1 }); }
      add('trilha', b, 1.1);
    }
    // ---------- Cidade Afundada: colunas quebradas e muros caídos ----------
    for (let v = 0; v < 2; v++) {
      const b = new SB(12, 12), hgt = v ? 14 : 7;
      b.ell(6, 6, 5.6, 5.6, 1.5, 0, (x, y, d2, z, ux, uy) => mulc(hex(0x6a665e), 0.8 + 0.25 * N(ux, uy, 509, 1.2)), { sp: 0.06 });
      b.ell(6, 6, 4.3, 4.3, 1.2, hgt, (x, y, d2, z, ux, uy) => {
        const a = Math.atan2(uy - 6, ux - 6);
        let c = mulc(hex(0xc8c0ae), 0.75 + 0.25 * N(ux, uy, 510 + v, 1.1));
        if (Math.cos(a * 8) > 0.6) c = mulc(c, 0.8);       // caneluras
        if (N(ux, uy, 512, 2) > 0.6) c = mixc(c, moss, 0.5);
        return c;
      }, { sp: 0.12 });
      add('coluna', b, 1.0);
    }
    for (let v = 0; v < 2; v++) {
      const W = 16 + v * 4, H = 7, b = new SB(W, H);
      b.area(0, 0.5, W, H - 0.5, (ux, uy, ix, iy) => {
        const top = 5 + 5 * N(ux, 0, 520 + v, 3.5);
        const row = Math.floor(uy / 2.3), sx = ux + (row % 2) * 1.5;
        let c = mulc(hex(0xa89c88), 0.7 + 0.3 * hash3(Math.floor(sx / 3), row, 521));
        if (sx % 3 < 0.4 || uy % 2.3 < 0.35) c = mulc(c, 0.6);
        if (N(ux, uy, 522, 2.2) > 0.62) c = mixc(c, moss, 0.5);
        b.px(ix, iy, top, c, { sp: 0.08 });
      });
      add('ruina', b, 1.0);
    }
    // ---------- Recife das Ondas: corais (rosa, laranja e roxo) ----------
    for (let v = 0; v < 3; v++) {
      const b = new SB(14, 12), base = [hex(0xe07a6a), hex(0xe8a040), hex(0x9a5ac8)][v];
      for (let i = 0; i < 9; i++) {
        const cx = 3 + rng() * 8, cy = 3 + rng() * 6, r = 1.2 + rng() * 1.8;
        b.ell(cx, cy, r, r, 1.5 + rng() * 2.5, 0.5, (x, y, d2, z, ux, uy) => mulc(mixc(base, hex(0xf4e0d0), z > 3 ? 0.25 : 0), N(ux * 3, uy * 3, 530 + v, 1) > 0.5 ? 1.08 : 0.82), { sp: 0.35 });
      }
      add('coral', b, 1.0);
    }
    // ---------- Bosque de Esporos: cogumelo gigante (copa) e o caule dele ----------
    for (let v = 0; v < 2; v++) {
      const R = 10 + v * 3, W = R * 2 + 2, b = new SB(W, W), cap = v ? hex(0x7a3a8a) : hex(0x2f6e7a);
      b.ell(W / 2, W / 2, R, R, 6, 14, (x, y, d2, z, ux, uy) => {
        const spot = hash3(Math.floor(ux / 2.5), Math.floor(uy / 2.5), 540 + v) > 0.8 && N(ux, uy, 541, 0.7) > 0.4;
        if (spot) return { c: hex(0xe8f0d0), o: { sp: 0.3, em: v ? [1.0, 0.4, 1.4] : [0.3, 1.3, 1.1] } };
        let c = mulc(cap, 0.7 + 0.45 * (1 - d2));
        if (d2 > 0.85) c = mulc(c, 0.7);
        return c;
      }, { sp: 0.3 });
      add('cogumelo', b, 1.0);
    }
    {
      const b = new SB(6, 6);
      b.ell(3, 3, 2.6, 2.6, 12, 0, (x, y, d2) => mulc(hex(0xd8d0c0), 0.75 + 0.3 * (1 - d2)), { sp: 0.2 });
      S.add('trunk', b.finish(1.0), 0.5, 0.5, true, 0);   // caule do cogumelo = tronco 2
    }
    // ---------- Cemitério de Navios: casco partido, cruz de madeira ----------
    for (let v = 0; v < 2; v++) {
      const W = 44, H = 18, b = new SB(W, H), cy = H / 2;
      const half = x => 7.5 * Math.sqrt(Math.max(0, 1 - Math.pow((x - 22) / 21.5, 2)));
      b.area(0, 0, W, H, (ux, uy, ix, iy) => {
        const hw = half(ux), dy = Math.abs(uy - cy); if (dy > hw) return;
        if (v === 0 && ux > 26 && ux < 30) return;
        const edge = hw - dy;
        if (N(ux, uy, 550 + v, 1.5) > 0.72 && edge > 2) return;
        const pl = Math.floor((uy + 40) / 2.4);
        const c = edge < 1.4 ? hex(0x3a322a) : mulc(hex(0x5e5246), 0.75 + 0.2 * hash3(pl, v, 551) + 0.15 * N(ux * 0.3 + pl, uy * 2, 552));
        b.px(ix, iy, edge < 1.4 ? 7 : 3 + v, c, { sp: 0.06 });
      });
      for (let x = 8; x < 40; x += 4) if (!(v === 0 && x > 25 && x < 31)) b.line(x, cy - half(x) + 1, x, cy + half(x) - 1, 5.5, 5.5, hex(0x4a4036), { sp: 0.06 });
      add('naufragio', b, 1.0);
    }
    {
      const b = new SB(7, 9);
      b.ell(3.5, 7.6, 3, 1.3, 1, 0, hex(0x4a4238));
      b.box(3, 0, 3.9, 8, 6, hex(0x5a4a3a), { sp: 0.06 });
      b.box(0.5, 2.4, 6.5, 3.3, 6.4, hex(0x6a5a48), { sp: 0.06 });
      add('lapide', b, 1.0);
    }
    // ---------- estação da Ilha Vermelha: estufa de vidro com plantas dentro ----------
    {
      const W = 32, H = 22, b = new SB(W, H);
      b.area(0, 0, W, H, (ux, uy, ix, iy) => {
        const dx = (ux - W / 2) / (W / 2 - 0.5), dy = (uy - H / 2) / (H / 2 - 0.5);
        if (Math.abs(dx) > 1 || Math.abs(dy) > 1) return;
        const ridge = 1 - Math.abs(dy);
        if (ux % 4 < 0.5 || Math.abs(dy) > 0.92 || Math.abs(dx) > 0.95) { b.px(ix, iy, 6 + ridge * 6, hex(0xd0d4d0), { sp: 0.5 }); return; }
        const plant = N(ux, uy, 560, 1.2) > 0.45;
        b.px(ix, iy, 6 + ridge * 6, plant ? mixc(hex(0x3a7a3a), hex(0x9ac8c8), 0.35) : mixc(hex(0x5a4030), hex(0x9ac8c8), 0.45), { sp: 0.95 });
      });
      add('estufa', b, 1.0);
    }
    // ---------- forja do vulcão: braseiro de pedra e bigorna ----------
    {
      const W = 22, H = 14, b = new SB(W, H);
      b.box(1, 1, 11, 12, 5, (x, y, d, z, ux, uy) => mulc(hex(0x4a4440), 0.75 + 0.3 * hash3(Math.floor(ux / 2), Math.floor(uy / 2), 570)), { sp: 0.08 });
      b.area(3, 3, 9.5, 10.5, (ux, uy, ix, iy) => { const f = N(ux * 2, uy * 2, 571, 1); b.px(ix, iy, 5.4, mixc(hex(0x3a1a10), hex(0xffa040), f), { sp: 0.3, em: [3.2 * f, 1.1 * f, 0.15 * f] }); });
      b.box(14, 4, 20, 6.5, 6, hex(0x2c2c30), { sp: 0.7 });
      b.box(15.5, 6.5, 18.5, 10, 4, hex(0x26262a), { sp: 0.6 });
      b.box(13, 10, 21, 12, 2, hex(0x302a26), { sp: 0.3 });
      add('forja', b, 1.0);
    }
    // ---------- verme das dunas: boca redonda com anel de dentes (sai da areia) ----------
    {
      const R = 15, W = R * 2 + 2, b = new SB(W, W), c0 = W / 2;
      b.area(0, 0, W, W, (ux, uy, ix, iy) => {
        const r = Math.hypot(ux - c0, uy - c0); if (r > R) return;
        const a = Math.atan2(uy - c0, ux - c0);
        if (r < 6) { b.px(ix, iy, 2 + r * 0.2, mulc(hex(0x3a0e10), 0.4 + r / 10), { sp: 0.5 }); return; }
        if (r < 8.5) { const tooth = Math.cos(a * 14) > 0.3; b.px(ix, iy, tooth ? 8 - (r - 6) : 5, tooth ? hex(0xe8e0c8) : hex(0x6a2a24), { sp: 0.6 }); return; }
        const seg = Math.floor(r / 2.2) % 2;
        b.px(ix, iy, 9 * Math.sqrt(Math.max(0, 1 - Math.pow((r - 8.5) / (R - 8.5), 2))), mulc(seg ? hex(0xb89a6a) : hex(0x9a7a50), 0.75 + 0.3 * N(ux, uy, 580, 1.5)), { sp: 0.3 });
      });
      add('verme', b, 1.0);
    }
    // ---------- ferramentas: flecha, bomba (pavio aceso), gancho e elo da corrente ----------
    {
      let b = new SB(11, 3);
      b.line(0.5, 1.5, 8.5, 1.5, 1.5, 1.5, hex(0x8a6a44), { sp: 0.1 });
      b.ell(9.6, 1.5, 1.3, 1.1, 1, 1.4, hex(0xb8bcc4), { sp: 0.8 });
      b.line(0.3, 0.4, 2.2, 1.5, 1.7, 1.7, hex(0xe8e0d0)); b.line(0.3, 2.6, 2.2, 1.5, 1.7, 1.7, hex(0xe8e0d0));
      add('flecha', b, 1.0);
      b = new SB(7, 7);
      b.ell(3.5, 3.9, 2.8, 2.8, 2.6, 0.3, (x, y, d2) => mulc(hex(0x2a2a30), 0.7 + 0.5 * (1 - d2)), { sp: 0.8 });
      b.put(3.5, 0.6, 4, hex(0xffd070), { em: [4, 2.6, 0.6] });
      add('bomba', b, 1.0);
      b = new SB(6, 6);
      b.ell(3, 3, 2.4, 2.4, 1.6, 1, hex(0x9aa0a8), { sp: 0.9 });
      b.line(1, 1, 5, 5, 2.2, 2.2, hex(0x6a7078), { sp: 0.9 }); b.line(5, 1, 1, 5, 2.2, 2.2, hex(0x6a7078), { sp: 0.9 });
      add('gancho', b, 1.0);
      b = new SB(3, 3);
      b.ell(1.5, 1.5, 1.2, 1.2, 0.8, 1, hex(0x8a9098), { sp: 0.8 });
      add('elo', b, 1.0);
    }
    // ---------- náufrago do contrato de resgate: visto de cima, acenando (2 quadros) ----------
    for (let f = 0; f < 2; f++) {
      const b = new SB(14, 14);
      const skin = hex(0xb07850), shirt = hex(0xd8cfb4), hair = hex(0x3a2a1c);
      b.ell(7, 8, 3.2, 2.3, 2.2, 5, (x, y, d2, z, ux, uy) => mulc(mixc(shirt, hex(0x9a927c), d2), N(ux * 3, uy * 3, 597, 1) > 0.72 ? 0.7 : 1), { sp: 0.1 });
      b.line(4.2, 8.4, 3.2, 10.6, 6, 5.5, skin, { sp: 0.15 }, 0.9);
      if (f === 0) b.line(9.8, 7.6, 12.2, 3.4, 7, 9.5, skin, { sp: 0.15 }, 0.9);
      else b.line(9.8, 7.6, 12.6, 6.2, 7, 9.5, skin, { sp: 0.15 }, 0.9);
      b.ell(7, 6.6, 1.8, 1.8, 1.6, 7.6, (x, y, d2) => mixc(hair, hex(0x1a120c), d2), { sp: 0.2 });
      add('naufrago', b, 1.0);
    }
    // ---------- Kraken: gomos de tentáculo (3 tamanhos, com ventosas) e o olho ----------
    for (let v = 0; v < 3; v++) {
      const R = [7, 5, 3.4][v], W = Math.ceil(R * 2 + 2), b = new SB(W, W), c0 = W / 2;
      b.ell(c0, c0, R, R, R * 0.9, 1, (x, y, d2, z, ux, uy) => {
        const sucker = Math.hypot((ux - c0) - R * 0.35, uy - c0 + R * 0.2) < R * 0.32;
        if (sucker) return mixc(hex(0xe8b0a0), hex(0x9a5a50), d2);
        return mulc(mixc(hex(0x7a2a3a), hex(0x3a1220), d2), 0.85 + 0.25 * N(ux * 2, uy * 2, 590 + v, 1));
      }, { sp: 0.55 });
      add('tent', b, 1.0);
    }
    {
      const W = 26, H = 18, b = new SB(W, H);
      b.ell(13, 9, 12.5, 8.5, 6, 1, (x, y, d2, z, ux, uy) => mulc(mixc(hex(0x6a2234), hex(0x2a0c16), d2), 0.85 + 0.2 * N(ux, uy, 595, 1.5)), { sp: 0.6 });
      b.ell(13, 9, 7, 6, 2, 6.5, hex(0xe8d870), { sp: 0.9, em: [2.4, 1.9, 0.4] });
      b.ell(13, 9, 1.4, 5, 1, 8.4, hex(0x100808), { sp: 0.9 });
      add('kraken_olho', b, 1.0);
    }
  },
});
