// ============================================================
// CARTA NÁUTICA (Tab): mapa do que você já viu, porão, coleção e
// conquistas. A carta é desenhada em papel: ilhas vistas com a forma
// de verdade (amostrada do terreno), portos, masmorras, X dos mapas
// do tesouro, contratos e o ponto marcado na bússola.
// Clique na carta marca um ponto; arrastar move a carta; botão
// direito tira a marca. No controle, o analógico direito move e A
// marca o centro.
// ============================================================
const CARTA_ZOOMS = [20, 40, 80];   // unidades do mundo por pixel da carta
const CARTA_TABS = ['CARTA', 'PORÃO', 'COLEÇÃO', 'CONQUISTAS'];
const CARTA_RECT = { x: 20, y: 44, w: 308, h: 208 };
const BIOME_INK = [[0.79, 0.64, 0.36], [0.63, 0.32, 0.23], [0.31, 0.42, 0.22], [0.29, 0.27, 0.25], [0.45, 0.55, 0.6], [0.5, 0.62, 0.56], [0.52, 0.45, 0.58], [0.4, 0.42, 0.44]];

const Carta = {
  zoom: 1, pan: { x: 0, y: 0 }, imgs: new Map(), drag: null,
  open(tab) {
    if (HUD.menu && HUD.menu.carta) return;
    this.pan.x = 0; this.pan.y = 0;
    HUD.openMenu(this.menu(tab || 0));
    tocarSom('menu_ok');
    if (!Game.hintsShown.carta) Game.showHint('carta');
  },
  ref() { const G = Game, p = G.player; return p.aboard ? G.boat : p; },
  center() { const r = this.ref(); return { x: r.x + this.pan.x, y: r.y + this.pan.y }; },
  // mundo -> pixel da carta
  toMap(x, y) { const c = this.center(), s = CARTA_ZOOMS[this.zoom], R = CARTA_RECT; return { x: R.x + R.w / 2 + (x - c.x) / s, y: R.y + R.h / 2 + (y - c.y) / s }; },
  toWorld(mx, my) { const c = this.center(), s = CARTA_ZOOMS[this.zoom], R = CARTA_RECT; return { x: c.x + (mx - R.x - R.w / 2) * s, y: c.y + (my - R.y - R.h / 2) * s }; },
  menu(tab) {
    const self = this;
    const m = {
      carta: true, title: 'CARTA NÁUTICA', titleAt: [24, 14], box: [12, 8, 456, 254, 0.92], dim: 0.45,
      top: 46, lh: 12, width: 124, cx: 400, descAt: [340, 214, 120], descLines: 4,
      tabNames: CARTA_TABS, tab, index: 1, tabCx: 332, tabW: 264,
      setTab(t) { const n = CARTA_TABS.length; this.tab = (t + n) % n; this.items = this.build(); this.index = Math.min(Math.max(1, this.index), this.items.length - 1); self.layout(this); },
      build() {
        return [{
          tabs: true, label: '', value: () => '', repeat: false,
          change: d => m.setTab(m.tab + d), clickAt: vx => { const i = HUD.tabAt(m, vx); if (i >= 0) m.setTab(i); },
          desc: 'Setas para os lados, LB e RB ou 1 a 4 trocam a aba.',
        }].concat(self['tab' + m.tab](m), [{ label: 'Fechar', action: () => HUD.closeMenu(), desc: 'Tab também fecha.' }]);
      },
      back: () => HUD.closeMenu(),
      tick: dt => self.tick(m, dt),
      draw: g => self.draw(m, g),
    };
    m.items = m.build();
    this.layout(m);
    return m;
  },
  // abas com lista do lado direito (carta, porão, coleção) ou lista larga (conquistas)
  layout(m) {
    if (m.tab === 3) { m.cx = 240; m.width = 428; m.top = 46; m.maxRows = 14; m.descAt = [28, 232, 420]; }
    else { m.cx = 400; m.width = 124; m.top = 46; m.maxRows = 12; m.descAt = [340, 206, 120]; }
  },
  // ---------- abas ----------
  tab0() {
    return [
      { label: 'Zoom', value: () => ['Perto', 'Médio', 'Longe'][this.zoom], change: d => { this.zoom = clamp(this.zoom + d, 0, 2); }, repeat: false, desc: 'Quanto da carta aparece.' },
      { label: 'Marcar o centro', action: () => { const c = this.center(); this.mark(c.x, c.y); }, desc: 'Marca o meio da carta na bússola. Clique também marca.' },
      { label: 'Tirar a marca', get disabled() { return !Mar.waypoint; }, action: () => { Mar.waypoint = null; tocarSom('menu_voltar'); }, desc: 'Apaga o ponto da bússola.' },
      { label: 'Voltar para mim', action: () => { this.pan.x = 0; this.pan.y = 0; }, desc: 'Centraliza a carta em você.' },
    ];
  },
  tab1() {
    const fish = () => { let best = null; for (const k in Inv.d.peixes) if (Inv.d.peixes[k] > 0 && (!best || PEIXE[k].v < PEIXE[best].v)) best = k; return best; };
    return [
      { label: 'Comer um peixe', get disabled() { return !fish(); }, action: () => {
        const k = fish(); if (!k) return;
        const p = Game.player;
        Inv.d.peixes[k]--; p.food = Math.min(100, p.food + PEIXE[k].food);
        if (k === 'baiacu') { p.hp = Math.max(1, p.hp - 1); HUD.toast('Baiacu cru', 'Fez mal: -meio coração'); }
        tocarSom('fruta');
      }, desc: 'Come o peixe mais barato: enche os mantimentos. Baiacu faz mal.' },
    ];
  },
  tab2() {
    const R = Registro.d;
    const list = (title, n, total, rows) => ({ label: title, value: () => n() + '/' + total, action: () => HUD.openMenu(this.listMenu(title, rows())), desc: 'Abre a lista.' });
    return [
      list('Diário do Albatroz', () => R.diario.length, DIARIO.length, () => DIARIO.map((t, i) => R.diario.indexOf(i) >= 0
        ? { label: 'Página ' + (i + 1), action: () => HUD.showPage('DIÁRIO: PÁGINA ' + (i + 1), t, ''), desc: t.slice(0, 60) + '...' }
        : { label: 'Página ' + (i + 1) + ': ???', disabled: true })),
      list('Curiosidades', () => R.curio.length, CURIO_NAMES.length, () => CURIO_NAMES.map((n, i) => ({ label: R.curio.indexOf(i) >= 0 ? n : '???', info: true }))),
      list('Peixes', () => Object.keys(R.peixes).length, PEIXE_DEF.length, () => PEIXE_DEF.map(f => R.peixes[f[0]]
        ? { label: f[1], value: () => R.peixes[f[0]] + ' pescados', info: true, desc: 'Vale ' + f[2] + ' conchas. ' + ({ raso: 'Água rasa.', fundo: 'Mar fundo.', noite: 'De noite.' }[f[4]] || '') }
        : { label: '???', info: true })),
      list('Bestiário', () => Object.keys(R.bich).filter(k => BESTIARIO[k]).length, Object.keys(BESTIARIO).length, () => Object.keys(BESTIARIO).map(k => {
        const lv = R.bich[k] || 0, b = BESTIARIO[k];
        return lv ? { label: b[0], value: () => lv >= 2 ? 'Vencido' : 'Visto', desc: lv >= 2 ? 'Ponto fraco: ' + b[1] : 'Vença para descobrir o ponto fraco.' } : { label: '???', info: true };
      })),
    ];
  },
  tab3() {
    return CONQUISTAS.map(c => {
      const done = !!Registro.d.conq[c[0]];
      return { label: done || !c[3] ? c[1] : '???', value: () => done ? 'Feita' : '-', desc: done || !c[3] ? c[2] : 'Conquista secreta.' };
    });
  },
  listMenu(title, rows) {
    return {
      title: title.toUpperCase(), titleAt: [24, 14], box: [12, 8, 456, 254, 0.94], dim: 0,
      top: 40, lh: 11, width: 428, cx: 240, maxRows: 16, descAt: [28, 232, 420],
      items: rows.concat([{ label: 'Voltar', action: () => HUD.closeMenu() }]),
      back: () => HUD.closeMenu(),
      index: Math.max(0, rows.findIndex(r => !r.disabled && !r.info)),
    };
  },
  mark(x, y) {
    Mar.waypoint = { x: Math.round(x), y: Math.round(y), label: 'Marca' };
    tocarSom('menu_ok');
  },
  // ---------- mouse e controle na carta ----------
  tick(m, dt) {
    if (Input.wasPressed('map') && m.age > 0.15) { Input.consume('map'); HUD.closeMenu(); return; }
    if (m.tab !== 0) return;
    // analógico direito move a carta
    const as = Input.aimStick, s = CARTA_ZOOMS[this.zoom];
    if (Math.hypot(as.x, as.y) > 0.25) { this.pan.x += as.x * s * 160 * dt; this.pan.y += as.y * s * 160 * dt; }
    if (!Input.mouse.inside) return;
    const v = Renderer.clientToView(Input.mouse.x, Input.mouse.y), R = CARTA_RECT;
    const inside = v[0] >= R.x && v[0] < R.x + R.w && v[1] >= R.y && v[1] < R.y + R.h;
    if (Input.pressed.has('Mouse0') && inside) { this.drag = { x: v[0], y: v[1], px: this.pan.x, py: this.pan.y, moved: false }; Input.pressed.delete('Mouse0'); }
    if (this.drag) {
      const D = this.drag;
      if (Input.down.has('Mouse0')) {
        if (Math.hypot(v[0] - D.x, v[1] - D.y) > 3) D.moved = true;
        if (D.moved) { this.pan.x = D.px - (v[0] - D.x) * s; this.pan.y = D.py - (v[1] - D.y) * s; }
      } else {
        if (!D.moved) { const w = this.toWorld(D.x, D.y); this.mark(w.x, w.y); }
        this.drag = null;
      }
    }
    if (Input.pressed.has('Mouse2') && inside) { Input.pressed.delete('Mouse2'); Mar.waypoint = null; tocarSom('menu_voltar'); }
  },
  // ---------- desenho ----------
  draw(m, g) {
    if (m.tab === 0) this.drawMap(g);
    else if (m.tab === 1) this.drawHold(g);
    else if (m.tab === 2) this.drawCollection(g);
  },
  // forma da ilha vista de cima, em tinta sobre papel (feita uma vez por zoom)
  islandImg(isl) {
    const key = isl.id + ':' + this.zoom + ':' + WORLD_SEED;
    let c = this.imgs.get(key);
    if (c) return c;
    const s = CARTA_ZOOMS[this.zoom], R = isl.r * 1.6, n = Math.max(4, Math.ceil(R * 2 / s));
    const land = new Uint8Array(n * n), shal = new Uint8Array(n * n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const h = terrainAt(isl.cx - R + (i + 0.5) * s, isl.cy - R + (j + 0.5) * s).h;
      land[j * n + i] = h > 0 ? 1 : 0; shal[j * n + i] = h > -7 ? 1 : 0;
    }
    c = document.createElement('canvas'); c.width = n; c.height = n;
    const cg = c.getContext('2d'), id = cg.createImageData(n, n), d = id.data, ink = BIOME_INK[isl.biome] || BIOME_INK[0];
    const at = (A, i, j) => i >= 0 && j >= 0 && i < n && j < n ? A[j * n + i] : 0;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const k = (j * n + i) * 4;
      let col = null;
      if (land[j * n + i]) {
        const edge = !at(land, i - 1, j) || !at(land, i + 1, j) || !at(land, i, j - 1) || !at(land, i, j + 1);
        col = edge ? [0.33, 0.24, 0.17] : mulc(ink, 0.92 + 0.12 * hash3(i, j, 77));
      } else if (shal[j * n + i]) col = [0.72, 0.78, 0.7];
      if (!col) continue;
      d[k] = col[0] * 255; d[k + 1] = col[1] * 255; d[k + 2] = col[2] * 255; d[k + 3] = 255;
    }
    cg.putImageData(id, 0, 0);
    c.R = R;
    if (this.imgs.size > 300) this.imgs.clear();
    this.imgs.set(key, c);
    return c;
  },
  drawMap(g) {
    const R = CARTA_RECT, s = CARTA_ZOOMS[this.zoom], G = Game;
    g.save();
    g.beginPath(); g.rect(R.x, R.y, R.w, R.h); g.clip();
    // papel
    g.fillStyle = '#d6c69e'; g.fillRect(R.x, R.y, R.w, R.h);
    const c = this.center();
    // grade a cada pedaço de mar
    g.fillStyle = 'rgba(120,95,60,0.18)';
    const x0 = Math.floor((c.x - R.w / 2 * s) / CELL) * CELL, y0 = Math.floor((c.y - R.h / 2 * s) / CELL) * CELL;
    for (let x = x0; x < c.x + R.w / 2 * s; x += CELL) { const p = this.toMap(x, 0); g.fillRect(Math.round(p.x), R.y, 1, R.h); }
    for (let y = y0; y < c.y + R.h / 2 * s; y += CELL) { const p = this.toMap(0, y); g.fillRect(R.x, Math.round(p.y), R.w, 1); }
    // correntes fortes viram setinhas azuis na carta
    g.fillStyle = 'rgba(60,84,120,0.3)';
    for (let j = 8; j < R.h; j += 20) for (let i = 8 + (j / 20 % 2) * 10; i < R.w; i += 20) {
      const w = this.toWorld(R.x + i, R.y + j);
      const cu = Mar.current(w.x, w.y);
      if (cu.s > 5) { const a = Math.atan2(cu.y, cu.x); for (let k = -3; k <= 3; k++) g.fillRect(Math.round(R.x + i + Math.cos(a) * k), Math.round(R.y + j + Math.sin(a) * k), 1, 1); g.fillRect(Math.round(R.x + i + Math.cos(a) * 2 - Math.sin(a)), Math.round(R.y + j + Math.sin(a) * 2 + Math.cos(a)), 1, 1); }
    }
    // ilhas vistas
    for (const e of Mar.seen.values()) {
      const p = this.toMap(e.cx, e.cy), rr = e.r * 1.6 / s;
      if (p.x + rr < R.x || p.x - rr > R.x + R.w || p.y + rr < R.y || p.y - rr > R.y + R.h) continue;
      const ij = e.id.split(',').map(Number), isl = islandAt(ij[0], ij[1]);
      if (!isl) continue;
      const im = this.islandImg(isl);
      g.drawImage(im, Math.round(p.x - im.width / 2), Math.round(p.y - im.height / 2));
      if (isl.port) this.glyph(g, 'porto', p.x, p.y);
      else if (isl.dungeon && (Mundo2.knownDungeon ? Mundo2.knownDungeon(isl) : false)) this.glyph(g, 'masmorra', p.x, p.y);
    }
    // mapas do tesouro, contratos
    for (const t of Inv.d.mapas) if (!t.dug) { const p = this.toMap(t.x, t.y); this.glyph(g, 'x', p.x, p.y); }
    for (const k of Inv.d.contratos) if (!k.done && k.tx != null) { const p = this.toMap(k.tx, k.ty); this.glyph(g, 'contrato', p.x, p.y); }
    if (Mundo2.mapMarks) Mundo2.mapMarks(this, g);
    // marca da bússola
    const wp = Mar.waypoint;
    if (wp) { const p = this.toMap(wp.x, wp.y); this.glyph(g, 'marca', p.x, p.y); }
    // você (seta na direção do barco ou de onde anda)
    const r = this.ref(), me = this.toMap(r.x, r.y), a = G.player.aboard ? G.boat.ang : (G.player.aim || 0);
    g.fillStyle = '#7a1f14';
    for (let k = -3; k <= 4; k++) for (let w = -Math.floor((4 - k) / 2.5); w <= Math.floor((4 - k) / 2.5); w++) g.fillRect(Math.round(me.x + Math.cos(a) * k - Math.sin(a) * w), Math.round(me.y + Math.sin(a) * k + Math.cos(a) * w), 1, 1);
    // rosa dos ventos
    const rx = R.x + 16, ry = R.y + R.h - 16;
    g.fillStyle = 'rgba(90,64,40,0.7)';
    for (let k = -8; k <= 8; k++) { g.fillRect(rx + k, ry, 1, 1); g.fillRect(rx, ry + k, 1, 1); }
    HUD.text('N', rx, ry - 17, '#5a4028', 1, 'center');
    g.restore();
    // moldura
    g.fillStyle = '#5a4028'; g.fillRect(R.x - 1, R.y - 1, R.w + 2, 1); g.fillRect(R.x - 1, R.y + R.h, R.w + 2, 1); g.fillRect(R.x - 1, R.y, 1, R.h); g.fillRect(R.x + R.w, R.y, 1, R.h);
    // informações embaixo da lista
    const hours = (G.tod * 24) % 24, hh = Math.floor(hours), mm = Math.floor((hours - hh) * 6) * 10;
    let y = 120;
    const line = (t, col) => { HUD.stext(t, 340, y, col || '#cfc8b8', 1); y += 10; };
    line('DIA ' + G.day() + '  ' + String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0'), '#ece6d8');
    let ports = 0; for (const e of Mar.seen.values()) if (e.port) ports++;
    line('ILHAS VISTAS ' + Mar.seen.size);
    line('PORTOS ' + ports);
    line('RELÍQUIAS ' + Inv.d.reliquias.length + '/8', '#e0a84a');
    line('1 PIXEL = ' + s + ' M', '#8c8676');
  },
  glyph(g, kind, x, y) {
    x = Math.round(x); y = Math.round(y);
    if (kind === 'porto') { g.fillStyle = '#2a2018'; g.fillRect(x - 1, y - 3, 3, 1); g.fillRect(x, y - 3, 1, 6); g.fillRect(x - 2, y + 2, 5, 1); g.fillRect(x - 2, y + 1, 1, 1); g.fillRect(x + 2, y + 1, 1, 1); }
    if (kind === 'masmorra') { g.fillStyle = '#2a2018'; g.fillRect(x - 2, y - 2, 5, 5); g.fillStyle = '#d6c69e'; g.fillRect(x - 1, y - 1, 3, 4); }
    if (kind === 'x') { g.fillStyle = '#a3261a'; for (let k = -2; k <= 2; k++) { g.fillRect(x + k, y + k, 1, 1); g.fillRect(x + k, y - k, 1, 1); } }
    if (kind === 'contrato') { g.fillStyle = '#8a5a10'; g.fillRect(x - 1, y - 2, 3, 5); g.fillRect(x - 2, y - 1, 5, 3); }
    if (kind === 'marca') { g.fillStyle = '#b8860b'; for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2; g.fillRect(Math.round(x + Math.cos(a) * 4), Math.round(y + Math.sin(a) * 4), 1, 1); } g.fillRect(x, y, 1, 1); }
    if (kind === 'chefe') { g.fillStyle = '#5a1010'; g.fillRect(x - 2, y - 2, 5, 3); g.fillRect(x - 1, y + 1, 3, 2); g.fillStyle = '#d6c69e'; g.fillRect(x - 1, y - 1, 1, 1); g.fillRect(x + 1, y - 1, 1, 1); }
    if (kind === 'olho') { g.fillStyle = '#1a2a4a'; for (let k = 0; k < 20; k++) { const a = k / 20 * Math.PI * 2; g.fillRect(Math.round(x + Math.cos(a) * 5), Math.round(y + Math.sin(a) * 3), 1, 1); } g.fillRect(x - 1, y - 1, 3, 3); }
  },
  drawHold(g) {
    const d = Inv.d, W = 296;
    let y = 46;
    const head = t => { HUD.stext(t, 24, y, '#e0a84a', 1); y += 10; };
    const body = t => { for (const l of HUD.wrap(t, W)) { HUD.stext(l, 24, y, '#ece6d8', 1); y += 9; } y += 4; };
    HUD.stext('PORÃO ' + Inv.used() + '/' + Inv.cap(), 24, y, '#ece6d8', 1); HUD.stext('CONCHAS ' + d.conchas, 320, y, '#f0d68a', 1, 'right'); y += 14;
    head('MATERIAIS');
    body(Object.keys(MAT_NAMES).map(k => MAT_NAMES[k] + ' ' + (d.mat[k] || 0)).join('  ·  '));
    const fish = Object.keys(d.peixes).filter(k => d.peixes[k] > 0);
    head('PEIXES'); body(fish.length ? fish.map(k => PEIXE[k].n + ' ' + d.peixes[k]).join('  ·  ') : 'Nenhum. Pesque com ' + Input.label('fish') + '.');
    const tes = Object.keys(d.tes).filter(k => d.tes[k] > 0);
    head('TESOUROS'); body(tes.length ? tes.map(k => TESOURO_DEF[k][0] + ' ' + d.tes[k]).join('  ·  ') : 'Nenhum.');
    head('FERRAMENTAS'); body(d.tools.map(t => TOOL_NAMES[t] + (t === 'bombas' ? ' (' + d.bombas + ')' : t === 'arco' ? ' (' + d.flechas + ' flechas)' : '')).join('  ·  ') + (Inv.lv('canhoes') ? '  ·  Canhões (' + d.balas + ' balas)' : '') + (d.chaves ? '  ·  Chaves ' + d.chaves : ''));
    head('PLANTAS DE MELHORIA'); body(d.plantas.length ? d.plantas.map(k => PLANTA_NAMES[k]).join('  ·  ') : 'Nenhuma. Ache em masmorras e naufrágios.');
    head('RELÍQUIAS'); body(d.reliquias.length ? d.reliquias.map(k => RELIQUIAS[k][0] + ': ' + RELIQUIAS[k][1]).join('  ') : 'Nenhuma. Cada chefe guarda uma.');
    if (d.mapas.some(t => !t.dug)) { head('MAPAS DO TESOURO'); body(d.mapas.filter(t => !t.dug).length + ' X na carta. Cave com a pá.'); }
  },
  drawCollection(g) {
    const R = Registro.d, B = R.best;
    let y = 46;
    const row = (t, n, total) => {
      HUD.stext(t, 24, y, '#ece6d8', 1);
      HUD.stext(n + '/' + total, 320, y, '#cfc8b8', 1, 'right');
      g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(24, y + 9, 296, 3);
      g.fillStyle = '#d9a441'; g.fillRect(24, y + 9, Math.round(296 * n / total), 3);
      y += 18;
    };
    HUD.stext('GUARDADO ENTRE EXPEDIÇÕES (MORRER NÃO APAGA)', 24, y, '#e0a84a', 1); y += 14;
    row('DIÁRIO DO ALBATROZ', R.diario.length, DIARIO.length);
    row('CURIOSIDADES', R.curio.length, CURIO_NAMES.length);
    row('PEIXES', Object.keys(R.peixes).length, PEIXE_DEF.length);
    row('BESTIÁRIO', Object.keys(R.bich).filter(k => BESTIARIO[k]).length, Object.keys(BESTIARIO).length);
    row('CONQUISTAS', Registro.count(), CONQUISTAS.length);
    y += 4;
    HUD.stext('RECORDES', 24, y, '#e0a84a', 1); y += 11;
    HUD.stext('Maior viagem: ' + (B.km || 0).toFixed(1).replace('.', ',') + ' km  ·  Mais dias: ' + (B.dias || 0), 24, y, '#cfc8b8', 1); y += 10;
    HUD.stext('Chefes vencidos: ' + (B.chefes || 0) + '  ·  Zerou: ' + (B.zerou || 0) + (B.zerou === 1 ? ' vez' : ' vezes') + '  ·  Salas secretas: ' + R.secretas, 24, y, '#cfc8b8', 1);
  },
};
