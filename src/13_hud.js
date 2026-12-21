// ============================================================
// INTERFACE: fonte em pixel, HUD, menus e avisos
// Desenhada num canvas 480x270 por cima do jogo, ampliado sem borrão.
// ============================================================
const FONT_ROWS = {
  A: [14, 17, 17, 31, 17, 17, 17], B: [30, 17, 17, 30, 17, 17, 30], C: [14, 17, 16, 16, 16, 17, 14], D: [28, 18, 17, 17, 17, 18, 28],
  E: [31, 16, 16, 30, 16, 16, 31], F: [31, 16, 16, 30, 16, 16, 16], G: [14, 17, 16, 23, 17, 17, 15], H: [17, 17, 17, 31, 17, 17, 17],
  I: [14, 4, 4, 4, 4, 4, 14], J: [7, 2, 2, 2, 2, 18, 12], K: [17, 18, 20, 24, 20, 18, 17], L: [16, 16, 16, 16, 16, 16, 31],
  M: [17, 27, 21, 21, 17, 17, 17], N: [17, 17, 25, 21, 19, 17, 17], O: [14, 17, 17, 17, 17, 17, 14], P: [30, 17, 17, 30, 16, 16, 16],
  Q: [14, 17, 17, 17, 21, 18, 13], R: [30, 17, 17, 30, 20, 18, 17], S: [15, 16, 16, 14, 1, 1, 30], T: [31, 4, 4, 4, 4, 4, 4],
  U: [17, 17, 17, 17, 17, 17, 14], V: [17, 17, 17, 17, 17, 10, 4], W: [17, 17, 17, 21, 21, 21, 10], X: [17, 17, 10, 4, 10, 17, 17],
  Y: [17, 17, 17, 10, 4, 4, 4], Z: [31, 1, 2, 4, 8, 16, 31],
  0: [14, 17, 19, 21, 25, 17, 14], 1: [4, 12, 4, 4, 4, 4, 14], 2: [14, 17, 1, 2, 4, 8, 31], 3: [31, 2, 4, 2, 1, 17, 14],
  4: [2, 6, 10, 18, 31, 2, 2], 5: [31, 16, 30, 1, 1, 17, 14], 6: [6, 8, 16, 30, 17, 17, 14], 7: [31, 1, 2, 4, 8, 8, 8],
  8: [14, 17, 17, 14, 17, 17, 14], 9: [14, 17, 17, 15, 1, 2, 12],
  '.': [0, 0, 0, 0, 0, 12, 12], ',': [0, 0, 0, 0, 12, 4, 8], ':': [0, 12, 12, 0, 12, 12, 0], '!': [4, 4, 4, 4, 4, 0, 4],
  '?': [14, 17, 1, 2, 4, 0, 4], '-': [0, 0, 0, 31, 0, 0, 0], '+': [0, 4, 4, 31, 4, 4, 0], '/': [0, 1, 2, 4, 8, 16, 0],
  '(': [2, 4, 8, 8, 8, 4, 2], ')': [8, 4, 2, 2, 2, 4, 8], '%': [24, 25, 2, 4, 8, 19, 3], '[': [14, 8, 8, 8, 8, 8, 14],
  ']': [14, 2, 2, 2, 2, 2, 14], ' ': [0, 0, 0, 0, 0, 0, 0], '<': [2, 4, 8, 16, 8, 4, 2], '>': [8, 4, 2, 1, 2, 4, 8],
  "'": [12, 4, 8, 0, 0, 0, 0], '·': [0, 0, 0, 12, 12, 0, 0], '=': [0, 0, 31, 0, 31, 0, 0], ';': [0, 12, 12, 0, 12, 4, 8],
};
// acentos: letra base + marca acima (2 linhas) ou cedilha abaixo
const FONT_ACC = {
  'Á': ['A', 'acute'], 'À': ['A', 'grave'], 'Â': ['A', 'circ'], 'Ã': ['A', 'tilde'], 'É': ['E', 'acute'], 'Ê': ['E', 'circ'],
  'Í': ['I', 'acute'], 'Ó': ['O', 'acute'], 'Ô': ['O', 'circ'], 'Õ': ['O', 'tilde'], 'Ú': ['U', 'acute'], 'Ç': ['C', 'ced'],
};
const FONT_MARK = { acute: [2, 4], grave: [8, 4], circ: [4, 10], tilde: [13, 22], ced: [4, 8] };

const Font = {
  cache: new Map(),
  // canvas com o texto já desenhado (cacheado por texto, cor e escala)
  render(str, color, scale) {
    str = String(str).toUpperCase();
    const key = str + '|' + color + '|' + scale;
    let c = this.cache.get(key);
    if (c) return c;
    if (this.cache.size > 400) this.cache.clear();
    const w = Math.max(1, str.length * 6 - 1), h = 11;
    c = document.createElement('canvas');
    c.width = w * scale; c.height = h * scale;
    const g = c.getContext('2d');
    g.fillStyle = color;
    let x = 0;
    for (const ch of str) {
      let base = ch, mark = null;
      if (FONT_ACC[ch]) { base = FONT_ACC[ch][0]; mark = FONT_ACC[ch][1]; }
      const rows = FONT_ROWS[base] || FONT_ROWS['?'];
      for (let r = 0; r < 7; r++) for (let b = 0; b < 5; b++) if (rows[r] & (16 >> b)) g.fillRect((x + b) * scale, (r + 2) * scale, scale, scale);
      if (mark) {
        const m = FONT_MARK[mark], y0 = mark === 'ced' ? 9 : 0;
        for (let r = 0; r < 2; r++) for (let b = 0; b < 5; b++) if (m[r] & (16 >> b)) g.fillRect((x + b) * scale, (y0 + r) * scale, scale, scale);
      }
      x += 6;
    }
    c.tw = w * scale; c.th = h * scale;
    this.cache.set(key, c);
    return c;
  },
  width(str, scale) { return (String(str).length * 6 - 1) * (scale || 1); },
};

// cores dos botões do controle Xbox nas dicas
const PAD_COLORS = { A: '#5fae3e', B: '#d2493a', X: '#3d7ad6', Y: '#e0b030' };

const HUD = {
  canvas: null, g: null,
  toasts: [], popups: [], hint: null,
  menu: null, menuStack: [],
  navT: 0, navDir: 0,
  hoverIndex: -1,

  init(canvas) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d');
    this.g.imageSmoothingEnabled = false;
  },

  place() {
    const R = Renderer;
    const c = this.canvas;
    c.style.left = (R.offset[0] / R.dpr) + 'px';
    c.style.top = (R.offset[1] / R.dpr) + 'px';
    // o HUD é desenhado na grade 480x270, num canvas com k pixels por unidade (k inteiro);
    // em escala quebrada o navegador reduz suavemente, sem pixels de tamanhos diferentes
    const ds = R.scale * PX, k = Math.max(1, Math.ceil(ds - 1e-6));
    if (c.width !== VIEW_W * k) { c.width = VIEW_W * k; c.height = VIEW_H * k; this.g.imageSmoothingEnabled = false; }
    this.k = k;
    c.style.imageRendering = Math.abs(ds - k) < 1e-6 ? 'pixelated' : 'auto';
    c.style.width = (VIEW_W * ds / R.dpr) + 'px';
    c.style.height = (VIEW_H * ds / R.dpr) + 'px';
  },

  text(str, x, y, color, scale, align) {
    const c = Font.render(str, color || '#ece6d8', scale || 1);
    let dx = x;
    if (align === 'center') dx = x - Math.floor(c.tw / 2);
    else if (align === 'right') dx = x - c.tw;
    this.g.drawImage(c, Math.round(dx), Math.round(y - 2 * (scale || 1)));
    return c.tw;
  },
  // texto com sombra de 1 px para ler sobre qualquer fundo
  stext(str, x, y, color, scale, align) {
    this.text(str, x + (scale || 1), y + (scale || 1), 'rgba(0,0,0,0.65)', scale, align);
    return this.text(str, x, y, color, scale, align);
  },
  panel(x, y, w, h, a) {
    const g = this.g;
    g.fillStyle = `rgba(9,11,15,${a == null ? 0.62 : a})`;
    g.fillRect(x, y, w, h);
    g.fillStyle = 'rgba(236,230,216,0.10)';
    g.fillRect(x, y, w, 1);
  },

  // avisos em fila (um de cada vez): um novo não apaga o que acabou de aparecer (raça sorteada e ilha nova)
  toast(title, sub) { this.toasts.push({ title, sub, t: 0, life: 4.2 }); if (this.toasts.length > 3) this.toasts.splice(0, this.toasts.length - 3); },
  popup(text, x, y, color) { this.popups.push({ text, x, y, t: 0, life: 1.1, color: color || '#ece6d8' }); },
  setHint(lines, life) { this.hint = { lines, t: 0, life: life || 12 }; },
  // página de texto (garrafa, conversa, diário): Enter, clique ou Esc fecha
  showPage(title, text, sub) {
    const lines = this.wrap(text, 296), ty = 84;
    const iy = ty + lines.length * 10 + (sub ? 18 : 6) + 6;
    this.openMenu({
      title, titleAt: [92, 58], box: [80, 46, 320, iy + 18 - 46, 0.9], dim: 0.35,
      top: iy, lh: 14, width: 120, cx: 240, page: true,
      items: [{ label: 'Fechar', action: () => this.closeMenu() }],
      back: () => this.closeMenu(),
      draw: () => {
        lines.forEach((l, i) => this.stext(l, 92, ty + i * 10, '#ece6d8', 1));
        if (sub) this.stext(sub, 92, ty + lines.length * 10 + 8, '#e0a84a', 1);
      },
    });
  },
  // conquista nova: aviso no canto de cima, em qualquer tela
  achievement(name) { (this.achs || (this.achs = [])).push({ name, t: 0 }); tocarSom('conquista'); },

  update(dt) {
    const cur = this.toasts[0];
    if (cur) {
      cur.t += dt;
      // outro esperando: o atual fica pelo menos 2 s e sai suave
      if (this.toasts.length > 1 && cur.t > 2.0) cur.life = Math.min(cur.life, cur.t + 0.8);
      if (cur.t >= cur.life) this.toasts.shift();
    }
    for (const p of this.popups) p.t += dt;
    this.popups = this.popups.filter(p => p.t < p.life);
    if (this.hint) { this.hint.t += dt; if (this.hint.t > this.hint.life) this.hint = null; }
    if (this.achs && this.achs.length) { this.achs[0].t += dt; if (this.achs[0].t > 4.5) this.achs.shift(); }
  },

  // ---------- desenho principal ----------
  draw() {
    const g = this.g, k = this.k || 1;
    g.setTransform(k, 0, 0, k, 0, 0);
    g.clearRect(0, 0, VIEW_W, VIEW_H);
    const G = Game;
    this.sizeHud();
    // calibrando o brilho: só os três desenhos e o menu do brilho
    // painel de opções aberto: a HUD do jogo sai de trás dele (volta só para mostrar o tamanho escolhido)
    const m = this.menu, boxed = m && m.box && !(m.items[m.index] || {}).hudPreview;
    if (!G.calibrating) {
      if ((G.mode === 'play' || G.mode === 'pause' || G.mode === 'dead') && !boxed) this.drawPlay();
      if (G.mode === 'title') this.drawTitle();
      if (G.mode === 'photo') this.drawPhoto();
      if (G.mode === 'join') this.drawJoin();
    }
    if (this.menu) this.drawMenu();
    this.drawAch();
    this.drawFps();
    Cena.drawTrans(g);
  },
  drawAch() {
    const a = this.achs && this.achs[0];
    if (!a) return;
    const g = this.g, w = Math.max(Font.width(a.name), Font.width('CONQUISTA')) + 20;
    const slide = Math.min(1, a.t * 4, (4.5 - a.t) * 3), x = Math.round(VIEW_W - 6 - w * slide), y = 74;
    this.panel(x, y, w, 26, 0.82);
    this.g.fillStyle = '#e0a84a'; this.g.fillRect(x, y, 2, 26);
    this.stext('CONQUISTA', x + 10, y + 5, '#e0a84a', 1);
    this.stext(a.name, x + 10, y + 15, '#ece6d8', 1);
    g.globalAlpha = 1;
  },
  // tamanho da HUD: Menor, Normal ou Maior sem quebrar o pixel (pixels inteiros na tela) ou Escondida
  sizeHud() {
    const k = this.k || 1, h = Settings.data.hud;
    let n = k;
    if (h === 0 && k > 1) n = Math.max(1, Math.min(k - 1, Math.round(k * 0.75)));
    if (h === 2) n = Math.max(k + 1, Math.round(k * 1.5));
    this.sc = n / k; this.W = VIEW_W / this.sc; this.H = VIEW_H / this.sc;
    this.hidden = h === 3;
  },
  drawFps() {
    if (!Settings.data.fpsShow) return;
    this.stext('FPS ' + Dyn.fps, VIEW_W - 8, VIEW_H - 10, '#cfc8b8', 1, 'right');
  },

  drawPlay() {
    const g = this.g, G = Game, p = G.player, S = Settings.data, k = this.k || 1;
    // vinheta vermelha quando leva dano ou está fraco (sem clarões: fica parada, sem pulsar)
    const low = p.hp <= 2 && !p.dead ? (S.semClaroes ? 0.3 : 0.25 + 0.15 * Math.sin(G.time * 5)) : 0;
    const hf = Math.max(G.hurtFlash, low);
    if (hf > 0.01) {
      const gr = g.createRadialGradient(240, 135, 90, 240, 135, 290);
      gr.addColorStop(0, 'rgba(140,10,8,0)');
      gr.addColorStop(1, `rgba(140,10,8,${0.55 * hf})`);
      g.fillStyle = gr; g.fillRect(0, 0, VIEW_W, VIEW_H);
    }
    // popups no mundo (+20, dano etc.)
    const sm = Cena.is2D() ? Cena.mod(G.scene) : null;
    for (const q of this.popups) {
      if (sm && !sm.toView) continue;
      const s = sm ? sm.toView(q.x, q.y - q.t * 14) : G.worldToView(q.x, q.y - q.t * 14);
      g.globalAlpha = 1 - Math.max(0, (q.t - 0.6) / 0.5);
      this.stext(q.text, s.x, s.y, q.color, 1, 'center');
      g.globalAlpha = 1;
    }
    if (Net.role && G.mode !== 'dead' && !Cena.is2D()) this.drawFriends();
    if (G.mode === 'dead') return;
    // daqui para baixo a HUD segue o tamanho escolhido (presa aos cantos)
    const sc = this.sc, W = this.W, H = this.H;
    g.setTransform(k * sc, 0, 0, k * sc, 0, 0);
    const paused = G.mode === 'pause';
    if (!this.hidden) {
      // corações
      for (let i = 0; i < p.maxHp / 2; i++) this.heart(8 + i * 11, 8, clamp(p.hp - i * 2, 0, 2));
      // mantimentos
      const fx = 8, fy = 21;
      this.icon('food', fx, fy);
      const fw = 46;
      g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(fx + 10, fy + 2, fw + 2, 5);
      const warn = p.food < 20 && (S.semClaroes || Math.floor(G.time * 3) % 2 === 0);
      g.fillStyle = warn ? '#d2493a' : '#d9a441';
      g.fillRect(fx + 11, fy + 3, Math.round(fw * p.food / 100), 3);
      // conchas (dinheiro do porto)
      this.icon('concha', fx + fw + 16, fy);
      this.stext(String(Inv.d.conchas), fx + fw + 26, fy + 1, '#e8d8a8', 1);
      // lanterna acesa
      if (p.lantern) { this.icon('lantern', fx, fy + 10); this.stext('LANTERNA', fx + 10, fy + 11, '#e0b25a', 1); }
      // raça: escudo do autômato, vida extra do gato, brasa apagando na água
      const ry = fy + (p.lantern ? 22 : 11);
      if (p.race === 'automato') {
        this.stext(p.shield ? 'ESCUDO PRONTO' : 'ESCUDO EM ' + Math.max(1, Math.ceil(RACE_RULES.automato.shield - p.shieldT)) + ' S', fx, ry, p.shield ? '#9cc8f0' : '#7d8a96', 1);
        if (!p.aboard && (p.wet > 0.35 || p.wading)) this.stext('MOLHADO: MAIS LENTO', fx, ry + 10, '#7d8a96', 1);   // vale até secar
      }
      else if (p.race === 'gato' && p.livesLeft > 0) this.stext('VIDA EXTRA', fx, ry, '#f0c46a', 1);
      else if (p.race === 'brasa' && p.wading && !p.aboard) this.stext('ÁGUA APAGA A BRASA', fx, ry, '#e08a6a', 1);

      // bússola do vento e relógio
      const cx = W - 22, cy = 22;
      g.fillStyle = 'rgba(9,11,15,0.5)';
      this.disc(cx, cy, 14);
      g.fillStyle = 'rgba(236,230,216,0.35)';
      this.ring(cx, cy, 13);
      this.text('N', cx, cy - 12, '#ece6d8', 1, 'center');
      const wa = Math.atan2(G.wind.y, G.wind.x), ws = Math.hypot(G.wind.x, G.wind.y);
      const len = 6 + Math.min(1, ws / 40) * 5;
      this.arrow(cx, cy, wa, len, '#e9e2cf');
      let ty = 41;
      this.stext('VENTO ' + Math.round(ws * 0.67) + ' NÓS', W - 8, ty, '#cfc8b8', 1, 'right'); ty += 10;
      const hours = (G.tod * 24) % 24, hh = Math.floor(hours), mm = Math.floor((hours - hh) * 60 / 10) * 10;
      const clock = 'DIA ' + G.day() + '  ' + String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0');
      this.stext(clock, W - 8, ty, '#cfc8b8', 1, 'right');
      // fase da lua (a noite fica mais clara ou mais escura com ela)
      if (Gfx.on('noite')) this.moon(Math.round(W - 8 - Font.width(clock) - 8), ty + 3, G.moonPhase());
      ty += 10;

      // barco: velocidade, vela e casco
      if (p.aboard && G.scene === 'mar') {
        const b = G.boat;
        const kn = Math.abs(b.v) * 0.1;
        this.stext('BARCO ' + kn.toFixed(1).replace('.', ',') + ' NÓS', W - 8, ty, '#ece6d8', 1, 'right'); ty += 10;
        this.bar(W - 58, ty, 50, b.sail, '#e9e2cf', 'VELA'); ty += 9;
        const hm = b.hullMax || 100;
        this.bar(W - 58, ty, 50, b.hull / hm, b.hull < hm * 0.35 ? '#d2493a' : '#a8794a', 'CASCO'); ty += 9;
        // água a bordo (pesa e afunda) e fogo
        if (b.water > 0.5) { this.bar(W - 58, ty, 50, b.water / 100, b.water > 70 ? '#d2493a' : '#5d8fd0', 'ÁGUA'); ty += 9; }
        if (b.fire > 0) { this.stext('FOGO A BORDO', W - 8, ty + 2, S.semClaroes || Math.floor(G.time * 4) % 2 ? '#ff9a5a' : '#e0a84a', 1, 'right'); ty += 10; }
        if (p.bailing) { this.stext('BALDEANDO', W - 8, ty + 2, '#9cc8f0', 1, 'right'); ty += 10; }
        else if (p.repairing) { this.stext('CONSERTANDO', W - 8, ty + 2, '#d9a441', 1, 'right'); ty += 10; }
        if (b.luff) { this.stext('CONTRA O VENTO', W - 8, ty + 2, '#e0a84a', 1, 'right'); ty += 10; }
      } else if (G.boat.hull < (G.boat.hullMax || 100) && G.scene === 'mar') {
        this.bar(W - 58, ty, 50, G.boat.hull / (G.boat.hullMax || 100), '#a8794a', 'CASCO'); ty += 9;
      }
      // ferramenta na mão (em terra, com mais de uma)
      if (!p.aboard && Inv.d.tools.length > 1) {
        const tl = Inv.d.tool, n = tl === 'bombas' ? ' ' + Inv.d.bombas : tl === 'arco' ? ' ' + Inv.d.flechas : '';
        this.stext('NA MÃO: ' + TOOL_NAMES[tl].toUpperCase() + n, W - 8, ty + 2, '#cfc8b8', 1, 'right'); ty += 10;
      }
      // ponto marcado na carta: risco dourado na bússola e a distância
      const wp = Mar.waypoint;
      if (wp && G.scene === 'mar') {
        const ref = p.aboard ? G.boat : p, a = Math.atan2(wp.y - ref.y, wp.x - ref.x), d = Math.hypot(wp.x - ref.x, wp.y - ref.y);
        g.fillStyle = '#f2c46b';
        for (let i = 9; i <= 15; i++) g.fillRect(Math.round(cx + Math.cos(a) * i), Math.round(cy + Math.sin(a) * i), 1, 1);
        this.stext('MARCA ' + (d < 1000 ? Math.round(d) + ' M' : (d / 1000).toFixed(1).replace('.', ',') + ' KM'), W - 8, ty + 2, '#f2c46b', 1, 'right'); ty += 10;
      }
      Mundo2.drawHud(this, g, W, H, ty);
      this.drawBoss();
    }

    // aviso de interação (fica mesmo com a HUD escondida: sem ele não dá para embarcar)
    const pr = G.prompt;
    if (pr && !p.dead && !paused) {
      const key = Input.label('interact');
      const kw = this.keyWidth(key), w = kw + 4 + Font.width(pr) + 12;
      const s = G.promptPos || G.worldToView(p.x, p.y);
      const px = clamp(Math.round(s.x / sc - w / 2), 4, Math.floor(W - w - 4)), py = clamp(Math.round(s.y / sc + 10), 4, Math.floor(H - 18));
      this.panel(px, py, w, 14);
      this.keyBadge(key, px + 6, py + 3);
      this.text(pr, px + 6 + kw + 4, py + 3, '#ece6d8', 1);
      // segurando para levantar um amigo: barra enchendo embaixo do aviso
      if (G.promptK > 0) { this.g.fillStyle = 'rgba(0,0,0,0.5)'; this.g.fillRect(px, py + 14, w, 3); this.g.fillStyle = '#9fd27a'; this.g.fillRect(px, py + 14, Math.round(w * Math.min(1, G.promptK)), 3); }
    }
    // online: caído esperando um amigo; código da sala no canto
    if (Net.role) {
      if (p.downed && !paused) {
        const l1 = 'VOCÊ CAIU', l2 = 'UM AMIGO LEVANTA VOCÊ SEGURANDO ' + Input.label('interact') + ' PERTO';
        const w = Math.max(Font.width(l1, 2), Font.width(l2)) + 20;
        this.panel(Math.round(W / 2 - w / 2), Math.round(H * 0.62), w, 34);
        this.text(l1, Math.round(W / 2), Math.round(H * 0.62) + 5, '#e7b0a6', 2, 'center');
        this.text(l2, Math.round(W / 2), Math.round(H * 0.62) + 23, '#ece6d8', 1, 'center');
      }
      const line = Net.status || ('SALA ' + Net.code + ' · ' + Net.count() + '/' + NET_MAX);
      this.stext(line, W - 8, H - (Settings.data.fpsShow ? 22 : 12), Net.status ? '#e0b25a' : '#cfc8b8', 1, 'right');
    }
    // dica de controles
    if (this.hint && !paused && !this.hidden) {
      const h = this.hint, a = Math.min(1, h.t * 2, (h.life - h.t) / 1.0);
      g.globalAlpha = Math.max(0, a);
      // HUD maior: linha longa quebra para caber na tela
      const lines = [];
      h.lines.forEach((l, i) => this.wrap(l, W - 28).forEach(x => lines.push([x, i === 0])));
      const w = Math.max(...lines.map(l => Font.width(l[0]))) + 12;
      this.panel(8, H - 12 - lines.length * 10, w, lines.length * 10 + 4);
      lines.forEach((l, i) => this.text(l[0], 14, H - 10 - lines.length * 10 + i * 10 + 2, l[1] ? '#e0a84a' : '#ece6d8', 1));
      g.globalAlpha = 1;
    }
    // aviso de ilha descoberta
    if (G.mode === 'play') this.drawToast(W / 2);
    g.setTransform(k, 0, 0, k, 0, 0);
  },
  // online: número e cor de cada amigo em cima da cabeça; fora da tela, uma seta na borda apontando para ele
  drawFriends() {
    const G = Game, g = this.g, cols = ['#e8d8a8', '#8fc7ff', '#ffb28f', '#a8e89a'];
    for (const pl of Net.players.values()) {
      if (!pl.placed) continue;
      const col = cols[pl.slot & 3], tag = 'J' + (pl.slot + 1) + (pl.downed ? ' CAÍDO' : pl.away ? ' ' + NET_AWAY_TXT[pl.away] : '');
      const s = G.worldToView(pl.x, pl.y - (pl.aboard ? 24 : 32));
      if (s.x > 6 && s.x < VIEW_W - 6 && s.y > 6 && s.y < VIEW_H - 6) { this.stext(tag, s.x, s.y, pl.downed ? '#e7b0a6' : col, 1, 'center'); continue; }
      const cx = VIEW_W / 2, cy = VIEW_H / 2, dx = s.x - cx, dy = s.y - cy;
      const k = Math.min((cx - 14) / Math.abs(dx || 1e-6), (cy - 14) / Math.abs(dy || 1e-6));
      const ax = cx + dx * k, ay = cy + dy * k, a = Math.atan2(dy, dx);
      g.fillStyle = 'rgba(0,0,0,0.55)';
      g.beginPath(); g.moveTo(ax + Math.cos(a) * 7, ay + Math.sin(a) * 7); g.lineTo(ax + Math.cos(a + 2.4) * 6, ay + Math.sin(a + 2.4) * 6); g.lineTo(ax + Math.cos(a - 2.4) * 6, ay + Math.sin(a - 2.4) * 6); g.fill();
      g.fillStyle = pl.downed ? '#e7b0a6' : col;
      g.beginPath(); g.moveTo(ax + Math.cos(a) * 6, ay + Math.sin(a) * 6); g.lineTo(ax + Math.cos(a + 2.4) * 5, ay + Math.sin(a + 2.4) * 5); g.lineTo(ax + Math.cos(a - 2.4) * 5, ay + Math.sin(a - 2.4) * 5); g.fill();
      this.stext(tag, clamp(ax - Math.cos(a) * 12, 16, VIEW_W - 16), clamp(ay - Math.sin(a) * 12 - 3, 4, VIEW_H - 10), pl.downed ? '#e7b0a6' : col, 1, 'center');
    }
  },
  // tela de entrar na sala: o código que o amigo mandou (5 letras e números)
  drawJoin() {
    const g = this.g, cx = VIEW_W / 2, y0 = 92;
    g.fillStyle = 'rgba(6,8,12,0.55)'; g.fillRect(0, 0, VIEW_W, VIEW_H);
    this.panel(cx - 130, y0, 260, 118, 0.78);
    this.text('ENTRAR NA SALA', cx, y0 + 10, '#ece6d8', 2, 'center');
    this.text('DIGITE O CÓDIGO QUE SEU AMIGO MANDOU', cx, y0 + 32, '#cfc8b8', 1, 'center');
    const code = Net.typed || '';
    for (let i = 0; i < 5; i++) {
      const bx = cx - 70 + i * 29, by = y0 + 46;
      g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(bx, by, 24, 26);
      g.fillStyle = i === code.length && Math.floor(Game.time * 2) % 2 === 0 && !Net.role ? '#e0a84a' : 'rgba(236,230,216,0.35)';
      g.fillRect(bx, by + 25, 24, 1);
      if (code[i]) this.text(code[i], bx + 12, by + 6, '#ece6d8', 2, 'center');
    }
    const st = Net.status || (code.length === 5 ? 'ENTER PARA ENTRAR' : 'CTRL+V COLA O CÓDIGO');
    this.wrap(st, 240).forEach((l, i) => this.text(l, cx, y0 + 80 + i * 10, Net.failed ? '#e7b0a6' : Net.role ? '#e0b25a' : '#cfc8b8', 1, 'center'));
    this.text('ENTER: ENTRAR   ESC: VOLTAR', cx, y0 + 104, '#8c8676', 1, 'center');
  },
  // botão do controle Xbox na cor dele (A verde, B vermelho, X azul, Y amarelo); no teclado, a tecla entre colchetes
  keyWidth(key) { return Input.lastDevice === 'pad' && PAD_COLORS[key] ? 9 : Font.width('[' + key + ']'); },
  keyBadge(key, x, y) {
    const g = this.g;
    if (Input.lastDevice === 'pad' && PAD_COLORS[key]) {
      g.fillStyle = PAD_COLORS[key];
      this.disc(x + 4, y + 3, 4);
      this.text(key, x + 4, y, '#10141a', 1, 'center');
      return 9;
    }
    return this.text('[' + key + ']', x, y, '#ece6d8', 1);
  },
  moon(cx, cy, phase) {
    const g = this.g, r = 3, t = Math.cos(phase * Math.PI * 2);
    g.fillStyle = 'rgba(0,0,0,0.45)'; this.disc(cx + 1, cy + 1, r);
    for (let y = -r; y <= r; y++) {
      const hw = Math.sqrt(Math.max(0, r * r + 0.8 - y * y));
      for (let x = -r; x <= r; x++) {
        if (x * x + y * y > r * r + 0.8) continue;
        const lit = phase < 0.5 ? x >= t * hw - 0.01 : x <= -t * hw + 0.01;
        g.fillStyle = lit ? '#e9e2cf' : 'rgba(150,150,160,0.35)';
        g.fillRect(cx + x, cy + y, 1, 1);
      }
    }
  },

  heart(x, y, v) {
    const g = this.g;
    const shape = [0b0110110, 0b1111111, 0b1111111, 0b1111111, 0b0111110, 0b0011100, 0b0001000];
    for (let r = 0; r < 7; r++) for (let b = 0; b < 7; b++) {
      if (!(shape[r] & (64 >> b))) continue;
      const fill = v >= 2 || (v >= 1 && b < 4);
      g.fillStyle = fill ? (r < 2 && b > 0 && b < 3 ? '#f07a6a' : '#d63c32') : 'rgba(30,20,20,0.7)';
      g.fillRect(x + b + 1, y + r + 1, 1, 1);
    }
    g.fillStyle = 'rgba(0,0,0,0.55)';
    for (let r = 0; r < 7; r++) for (let b = 0; b < 7; b++) {
      if (!(shape[r] & (64 >> b))) continue;
      const edge = !(shape[r] & (64 >> (b - 1))) || b === 0;
      if (edge) g.fillRect(x + b, y + r + 1, 1, 1);
    }
  },
  icon(kind, x, y) {
    const g = this.g;
    if (kind === 'lantern') {
      const rows = [0b0011100, 0b0100010, 0b0111110, 0b0101010, 0b0111110, 0b0101010, 0b0111110];
      for (let r = 0; r < 7; r++) for (let b = 0; b < 7; b++) if (rows[r] & (64 >> b)) {
        const glass = (r === 3 || r === 5) && b === 3;
        g.fillStyle = glass ? '#ffd27a' : (r < 2 ? '#8a7a62' : '#5a4a36');
        g.fillRect(x + b, y + r, 1, 1);
      }
      g.fillStyle = '#ffcf6e'; g.fillRect(x + 2, y + 3, 1, 1); g.fillRect(x + 4, y + 3, 1, 1); g.fillRect(x + 2, y + 5, 1, 1); g.fillRect(x + 4, y + 5, 1, 1);
    }
    if (kind === 'food') {
      const rows = [0b0011000, 0b0101100, 0b1111110, 0b1111111, 0b1111111, 0b0111110, 0b0011100];
      for (let r = 0; r < 7; r++) for (let b = 0; b < 7; b++) if (rows[r] & (64 >> b)) {
        g.fillStyle = r === 0 ? '#6fa043' : (r < 3 && b < 3 ? '#f0b65a' : '#d98a2e');
        g.fillRect(x + b, y + r, 1, 1);
      }
    }
    if (kind === 'concha') {
      // concha de leque: raios claros e escuros
      const rows = [0b0011100, 0b0111110, 0b1111111, 0b1111111, 0b0111110, 0b0011100, 0b0001000];
      for (let r = 0; r < 7; r++) for (let b = 0; b < 7; b++) if (rows[r] & (64 >> b)) {
        g.fillStyle = r === 6 ? '#b08a5a' : (b % 2 ? '#e8cfa0' : '#c99a62');
        g.fillRect(x + b, y + r, 1, 1);
      }
    }
  },
  bar(x, y, w, v, color, label) {
    const g = this.g;
    this.stext(label, x - 4, y, '#9c968a', 1, 'right');
    g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(x, y + 1, w + 2, 5);
    g.fillStyle = color; g.fillRect(x + 1, y + 2, Math.round(w * clamp(v, 0, 1)), 3);
  },
  disc(cx, cy, r) {
    const g = this.g;
    for (let y = -r; y <= r; y++) { const hw = Math.floor(Math.sqrt(r * r - y * y)); g.fillRect(cx - hw, cy + y, hw * 2 + 1, 1); }
  },
  ring(cx, cy, r) {
    const g = this.g;
    for (let a = 0; a < 96; a++) { const t = a / 96 * Math.PI * 2; g.fillRect(Math.round(cx + Math.cos(t) * r), Math.round(cy + Math.sin(t) * r), 1, 1); }
  },
  arrow(cx, cy, a, len, color) {
    const g = this.g; g.fillStyle = color;
    const dx = Math.cos(a), dy = Math.sin(a);
    for (let i = -len; i <= len; i++) g.fillRect(Math.round(cx + dx * i), Math.round(cy + dy * i), 1, 1);
    const tx = cx + dx * len, ty = cy + dy * len;
    for (let i = 1; i <= 3; i++) for (const s of [-1, 1]) {
      const b = a + Math.PI + s * 0.6;
      g.fillRect(Math.round(tx + Math.cos(b) * i), Math.round(ty + Math.sin(b) * i), 1, 1);
    }
  },

  drawTitle() {
    const g = this.g;
    g.fillStyle = 'rgba(6,8,12,0.28)'; g.fillRect(0, 0, VIEW_W, VIEW_H);
    // o logo e a versão somem quando Náufrago, Opções ou Controles estão abertos por cima
    if (this.menuStack.length === 0) {
      this.stext('DERIVA', 240, 52, '#ece6d8', 4, 'center');
      this.stext('UM MAR SEM FIM. ILHAS QUE NINGUÉM VIU.', 240, 96, '#cfc8b8', 1, 'center');
      this.text('V' + DERIVA_VERSION, VIEW_W - 8, VIEW_H - (Settings.data.fpsShow ? 20 : 10), 'rgba(236,230,216,0.55)', 1, 'right');
    }
    this.drawToast();
  },
  // modo foto: ajuda (some com H ou Y), nome do filtro e o clarão da foto
  drawPhoto() {
    const g = this.g, G = Game, ph = G.photo;
    if (!ph) return;
    if (ph.flashT > 0) {
      g.fillStyle = `rgba(255,255,255,${(Settings.data.semClaroes ? 0.12 : 0.5) * ph.flashT / 0.25})`;
      g.fillRect(0, 0, VIEW_W, VIEW_H);
    }
    const pad = Input.lastDevice === 'pad', fname = G.photoFilterName(ph.filter).toUpperCase();
    if (ph.help) {
      const lines = pad
        ? ['ANALÓGICO: MOVER A CÂMERA', 'LB / RB: TROCAR O FILTRO', 'A: TIRAR A FOTO', 'Y: ESCONDER A AJUDA', 'B: VOLTAR']
        : ['WASD OU ARRASTAR: MOVER A CÂMERA', 'Q / E: TROCAR O FILTRO', 'ENTER OU ESPAÇO: TIRAR A FOTO', 'H: ESCONDER A AJUDA', 'ESC: VOLTAR'];
      const w = Math.max(Font.width('FILTRO: ' + fname), ...lines.map(l => Font.width(l))) + 16, h = 28 + lines.length * 10;
      const x = 8, y = VIEW_H - 8 - h;
      this.panel(x, y, w, h, 0.66);
      this.stext('MODO FOTO', x + 8, y + 6, '#e0a84a', 1);
      this.stext('FILTRO: ' + fname, x + 8, y + 17, '#ece6d8', 1);
      lines.forEach((l, i) => this.text(l, x + 8, y + 29 + i * 10, '#cfc8b8', 1));
    } else if (ph.filterT > 0) {
      g.globalAlpha = Math.min(1, ph.filterT * 3);
      const label = 'FILTRO: ' + fname, w = Font.width(label) + 16;
      this.panel(240 - w / 2, VIEW_H - 26, w, 14, 0.62);
      this.text(label, 240, VIEW_H - 23, '#ece6d8', 1, 'center');
      g.globalAlpha = 1;
    }
    this.drawToast();
  },
  // vida do chefe: barra no alto, no meio (cada cena chama enquanto a luta dura)
  bossBar(name, frac, col) { this.boss = { name, frac: clamp(frac, 0, 1), col: col || '#b0402a', t: 0.2 }; },
  drawBoss() {
    const B = this.boss;
    if (!B) return;
    if ((B.t -= 1 / 60) <= 0) { this.boss = null; return; }
    const g = this.g, W = this.W, bw = Math.min(220, W - 120), bx = Math.round(W / 2 - bw / 2), by = 15;
    this.stext(B.name, Math.round(W / 2), 5, '#e7b0a6', 1, 'center');
    g.fillStyle = 'rgba(0,0,0,0.65)'; g.fillRect(bx, by, bw + 2, 6);
    g.fillStyle = B.col; g.fillRect(bx + 1, by + 1, Math.round(bw * B.frac), 4);
  },
  drawToast(cx) {
    cx = cx || 240;
    const g = this.g;
    const t = this.toasts[0];
    if (!t) return;
    const a = Math.min(1, t.t * 2.5, (t.life - t.t) / 0.8);
    g.globalAlpha = Math.max(0, a);
    // título longo fica menor, para o aviso não cobrir o vento e o relógio no canto;
    // sub pode ter várias linhas (raça sorteada: vantagem em verde, ponto fraco em vermelho)
    const subs = t.sub == null || t.sub === '' ? [] : Array.isArray(t.sub) ? t.sub : [t.sub];
    const ts = Font.width(t.title, 2) > Math.min(240, cx * 2 - 180) ? 1 : 2;   // não cobre o vento e o relógio no canto
    const tw = Math.max(Font.width(t.title, ts), ...subs.map(l => Font.width(l))) + (subs.length > 1 ? 20 : 40);
    this.panel(cx - tw / 2, 28, tw, subs.length ? 28 + subs.length * 10 : 26, 0.62);
    this.stext(t.title, cx, ts === 2 ? 34 : 37, '#ece6d8', ts, 'center');
    subs.forEach((l, i) => this.stext(l, cx, 54 + i * 10, l[0] === '+' ? '#a9c98a' : l[0] === '-' ? '#e0957a' : '#cfc8b8', 1, 'center'));
    g.globalAlpha = 1;
  },

  // ---------- menus ----------
  openMenu(m) {
    if (this.menu) this.menuStack.push(this.menu);
    this.menu = m; m.index = m.index || 0; m.age = 0; this.skipFirst(m);
    // uma direção que já estava segurada não anda o menu sozinha ao abrir
    const mv = Input.move;
    this.navDir = Math.abs(mv.y) > 0.6 ? Math.sign(mv.y) : 0; this.navT = 0.4;
    this.navDirX = Math.abs(mv.x) > 0.6 ? Math.sign(mv.x) : 0; this.navTX = 0.45;
  },
  closeMenu() { this.menu = this.menuStack.pop() || null; },
  clearMenus() { this.menu = null; this.menuStack = []; },
  skipFirst(m) { while (m.items[m.index] && m.items[m.index].disabled) m.index++; },

  menuLayout(m) {
    const top = m.top || 128, lh = m.lh || 15;
    const w = m.width || 200, cx = m.cx || 240;
    const off = m.tabNames ? 1 : 0;   // menu com abas: a linha das abas fica acima da lista
    // lista comprida (estaleiro, mercado): mostra só um pedaço e rola com a linha escolhida
    const max = m.maxRows || 99, n = m.items.length - off;
    const sc = n > max ? clamp(m.index - off - Math.floor(max / 2), 0, n - max) : 0;
    m.scroll = sc; m.rows = Math.min(n, max);
    return m.items.map((it, i) => off && i === 0
      ? { x: (m.tabCx || cx) - (m.tabW || w) / 2, y: top - 17, w: m.tabW || w, h: 11 }
      : (i - off < sc || i - off >= sc + max) ? { x: -999, y: -999, w: 0, h: 0, hidden: true }
      : { x: cx - w / 2, y: top + (i - off - sc) * lh, w, h: Math.min(13, lh - 1) });
  },
  tabRects(m) {
    const cx = m.tabCx || m.cx || 240, gap = 10;
    const ws = m.tabNames.map(n => Font.width(n));
    const total = ws.reduce((a, b) => a + b, 0) + gap * (ws.length - 1);
    let x = Math.round(cx - total / 2);
    return ws.map(w => { const r = { x: x - 4, w: w + 8, tx: x }; x += w + gap; return r; });
  },
  tabAt(m, vx) { return this.tabRects(m).findIndex(r => vx >= r.x && vx < r.x + r.w); },
  sliderTrack(r) { return { x: r.x + r.w - 8 - 28 - 64, w: 64 }; },
  // índice volta para uma linha que dá para escolher (depois de trocar de aba)
  fixIndex(m) {
    m.index = clamp(m.index, 0, m.items.length - 1);
    for (let k = 0; k < m.items.length && (m.items[m.index].disabled || m.items[m.index].info); k++) m.index = (m.index + 1) % m.items.length;
  },
  wrap(str, w) {
    const out = []; let line = '';
    for (const word of String(str).split(' ')) {
      const t = line ? line + ' ' + word : word;
      if (line && Font.width(t) > w) { out.push(line); line = word; } else line = t;
    }
    if (line) out.push(line);
    return out;
  },

  updateMenu(dt) {
    const m = this.menu;
    if (!m) return;
    m.age = (m.age || 0) + dt;
    // menus com lógica própria (carta, trocar teclas); esperando uma tecla, o resto para
    if (m.tick) { m.tick(dt); if (this.menu !== m) return; }
    if (m.frozen) { Input.mouse.moved = false; return; }
    // telas que abrem no meio da ação (fim da expedição) ignoram apertos por um instante
    if (m.lockT && m.age < m.lockT) { Input.mouse.moved = false; return; }
    // abas: LB e RB do controle ou 1 a 4 no teclado
    if (m.tabNames) {
      let t = -1;
      for (let i = 0; i < m.tabNames.length; i++) if (Input.pressed.has('Digit' + (i + 1))) t = i;
      const padP = b => Input.padDown.has(b) && !Input.padPrev.has(b);
      if (padP(4)) t = m.tab - 1;
      if (padP(5)) t = m.tab + 1;
      if (t !== -1) { m.setTab(t); this.fixIndex(m); tocarSom('menu_mover'); return; }
    }
    // vertical: um passo por toque; segurando tecla, direcional ou analógico, repete
    let dir = 0;
    if (Input.wasPressed('up')) dir = -1;
    else if (Input.wasPressed('down')) dir = 1;
    const sy = Input.move.y;
    if (dir) { this.navDir = dir; this.navT = 0.4; }
    else if (Math.abs(sy) > 0.6) {
      const d = sy > 0 ? 1 : -1;
      if (this.navDir !== d) { this.navDir = d; this.navT = 0.4; dir = d; }
      else { this.navT -= dt; if (this.navT <= 0) { this.navT = 0.12; dir = d; } }
    } else if (Math.abs(sy) < 0.3) this.navDir = 0;
    if (dir) {
      let i = m.index;
      for (let k = 0; k < m.items.length; k++) { i = (i + dir + m.items.length) % m.items.length; if (!m.items[i].disabled && !m.items[i].info) break; }
      m.index = i; tocarSom('menu_mover');
    }
    // mouse
    const L = this.menuLayout(m);
    if (Input.mouse.inside) {
      const v = Renderer.clientToView(Input.mouse.x, Input.mouse.y);
      // arrastando a barra de um ajuste (0 a 100)
      if (m.drag != null) {
        const it = m.items[m.drag];
        if (!Input.down.has('Mouse0') || !it || it.disabled) m.drag = null;
        else {
          const tr = this.sliderTrack(L[m.drag]);
          const val = clamp(Math.round((v[0] - tr.x) / tr.w * 20) * 5, 0, 100);
          if (val !== it.value()) { if (it.set) it.set(val); else it.change(Math.sign(val - it.value())); }
          Input.mouse.moved = false;
          return;
        }
      }
      let over = -1;
      L.forEach((r, i) => { if (v[0] >= r.x && v[0] < r.x + r.w && v[1] >= r.y - 2 && v[1] < r.y + r.h) over = i; });
      if (Input.mouse.moved && over >= 0 && !m.items[over].disabled && !m.items[over].info) m.index = over;
      Input.mouse.moved = false;
      const ov = over >= 0 ? m.items[over] : null;
      if (Input.pressed.has('Mouse0') && ov && ov.clickAt) { m.index = over; ov.clickAt(v[0]); tocarSom('menu_mover'); return; }
      if (Input.pressed.has('Mouse0') && ov && ov.slider && !ov.disabled) {
        const tr = this.sliderTrack(L[over]);
        if (v[0] >= tr.x - 4 && v[0] <= tr.x + tr.w + 4) { m.index = over; m.drag = over; tocarSom('menu_mover'); return; }
      }
      if (Input.pressed.has('Mouse0') && over >= 0 && over === m.index) { this.activate(m.items[m.index], 1); return; }
      // botão direito volta o valor da opção
      if (Input.pressed.has('Mouse2') && over >= 0 && over === m.index && m.items[over].change) { m.items[over].change(-1); tocarSom('menu_mover'); return; }
    }
    // horizontal: muda o valor da opção (setas, direcional ou analógico)
    const it = m.items[m.index];
    let lr = 0, fresh = false;
    if (Input.wasPressed('left')) lr = -1; else if (Input.wasPressed('right')) lr = 1;
    const sx = Input.move.x;
    if (lr) { fresh = true; this.navDirX = lr; this.navTX = 0.45; }
    else if (Math.abs(sx) > 0.6) {
      const d = sx > 0 ? 1 : -1;
      if (this.navDirX !== d) { this.navDirX = d; this.navTX = 0.45; lr = d; fresh = true; }
      else { this.navTX -= dt; if (this.navTX <= 0) { this.navTX = it && it.slider ? 0.06 : 0.25; lr = d; } }
    } else if (Math.abs(sx) < 0.3) this.navDirX = 0;
    if (lr && it && it.change && !it.disabled && (fresh || it.repeat !== false)) { it.change(lr); tocarSom('menu_mover'); }
    if (Input.wasPressed('confirm') && it) this.activate(it, 1);
    else if (Input.wasPressed('back') && m.back) { m.back(); tocarSom('menu_voltar'); }
  },
  activate(it, d) {
    if (it.disabled || it.info) return;
    tocarSom('menu_ok');
    if (it.action) it.action();
    else if (it.change) it.change(d);
  },

  drawMenu() {
    const m = this.menu, g = this.g;
    const L = this.menuLayout(m);
    const cx = m.cx || 240;
    if (m.dim) { g.fillStyle = `rgba(6,8,12,${m.dim})`; g.fillRect(0, 0, VIEW_W, VIEW_H); }
    // painel do lado: o jogo continua visível atrás (cada mudança aparece na hora)
    if (m.box) this.panel(m.box[0], m.box[1], m.box[2], m.box[3], m.box[4]);
    if (m.title) {
      if (m.titleAt) {
        this.stext(m.title, m.titleAt[0], m.titleAt[1], m.titleColor || '#ece6d8', Font.width(m.title, 2) > (m.box ? m.box[2] - 24 : 400) ? 1 : 2);
        if (m.sub) this.stext(typeof m.sub === 'function' ? m.sub() : m.sub, m.titleAt[0], m.titleAt[1] + 15, '#cfc8b8', 1);
      }
      else {
        const top = m.top || 128, ns = m.subtitle ? m.subtitle.length : 0;
        this.stext(m.title, cx, top - 30 - ns * 12, m.titleColor || '#ece6d8', 2, 'center');
        if (m.subtitle) m.subtitle.forEach((s, i) => this.stext(s, cx, top - 8 - (ns - i) * 12, i === 0 ? '#e0a84a' : '#cfc8b8', 1, 'center'));
      }
    }
    // setinhas quando a lista continua para cima ou para baixo
    if (m.scroll > 0 || m.scroll + m.rows < m.items.length - (m.tabNames ? 1 : 0)) {
      const top = m.top || 128, lh = m.lh || 15, x = (m.cx || 240) + (m.width || 200) / 2 - 6;
      g.fillStyle = '#9c968a';
      if (m.scroll > 0) for (let i = 0; i < 3; i++) g.fillRect(x - i, top - 6 + i, 1 + i * 2, 1);
      if (m.scroll + m.rows < m.items.length - (m.tabNames ? 1 : 0)) for (let i = 0; i < 3; i++) g.fillRect(x - 2 + i, top + m.rows * lh + i - 1, 5 - i * 2, 1);
    }
    m.items.forEach((it, i) => {
      const r = L[i];
      if (r.hidden) return;
      if (it.tabs) { this.drawTabs(m, r, i === m.index); return; }
      const sel = i === m.index && !it.info;
      if (sel) this.panel(r.x, r.y - 2, r.w, r.h, 0.7);
      const val = it.value ? it.value() : null;
      const col = it.disabled ? '#6d685f' : it.info ? '#9c968a' : sel ? '#f2c46b' : '#ece6d8';
      const vcol = it.disabled ? '#6d685f' : sel ? '#f2c46b' : '#cfc8b8';
      if (it.slider && val != null) {
        // barra de 0 a 100 (setas mudam de 5 em 5; o mouse clica ou arrasta na barra)
        this.stext(it.label, r.x + 8, r.y + 1, col, 1);
        const tr = this.sliderTrack(r);
        g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(tr.x, r.y + 2, tr.w + 2, 5);
        g.fillStyle = it.disabled ? '#4a4741' : sel ? '#f2c46b' : '#a39d90';
        g.fillRect(tr.x + 1, r.y + 3, Math.round(tr.w * clamp(val, 0, 100) / 100), 3);
        this.stext(it.disabled ? '-' : String(val) + (it.unit || ''), r.x + r.w - 8, r.y + 1, vcol, 1, 'right');
      } else if (val != null) {
        this.stext(it.label, r.x + 8, r.y + 1, col, 1);
        const arrows = it.change && !it.disabled;   // opção apagada mostra só o traço
        this.stext((arrows ? '< ' : '') + val + (arrows ? ' >' : ''), r.x + r.w - 8, r.y + 1, vcol, 1, 'right');
      } else if (m.box) this.stext(it.label, r.x + 8, r.y + 1, col, 1);
      else this.stext(it.label, cx, r.y + 1, col, 1, 'center');
    });
    // explicação da linha escolhida, embaixo do painel
    if (m.descAt) {
      const [dx, dy, dw] = m.descAt;
      g.fillStyle = 'rgba(236,230,216,0.10)'; g.fillRect(dx - 4, dy - 6, dw + 8, 1);
      const it = m.items[m.index];
      let d = it && it.desc;
      if (typeof d === 'function') d = d();
      if (d) this.wrap(d, dw).slice(0, m.descLines || 3).forEach((l, j) => this.stext(l, dx, dy + j * 10, '#9c968a', 1));
    }
    if (m.footer) this.stext(m.footer, cx, VIEW_H - 26, '#9c968a', 1, 'center');
    if (m.draw) m.draw(g);
  },
  drawTabs(m, r, rowSel) {
    const g = this.g;
    if (rowSel) this.panel(r.x, r.y - 2, r.w, r.h + 1, 0.7);
    g.fillStyle = 'rgba(236,230,216,0.10)'; g.fillRect(r.x, r.y + 10, r.w, 1);
    this.tabRects(m).forEach((t, i) => {
      const on = i === m.tab;
      if (on) { g.fillStyle = rowSel ? '#f2c46b' : '#cfc8b8'; g.fillRect(t.x, r.y + 9, t.w, 2); }
      this.stext(m.tabNames[i], t.tx, r.y + 1, on ? (rowSel ? '#f2c46b' : '#ece6d8') : '#8a857b', 1);
    });
  },
};

// ---------- prévia do náufrago no criador (quadros parados com luz simples, girando) ----------
const Preview = {
  frames: null, key: '', t: 0,
  build(style) {
    const key = JSON.stringify(style);
    if (key === this.key && this.frames) return;
    this.key = key; this.frames = [];
    for (let di = 0; di < 5; di++) this.frames.push(this.toCanvas(drawCharFrame(style, 'idle', 0, di, { tail: true }).img));
  },
  toCanvas(img) {
    const c = document.createElement('canvas'); c.width = img.w; c.height = img.h;
    const g = c.getContext('2d'), id = g.createImageData(img.w, img.h), d = id.data;
    // luz de cima e da esquerda pelo mapa de normais, só para ver o volume
    const L = [-0.42, -0.5, 0.76];
    for (let i = 0; i < img.w * img.h; i++) {
      if (!img.A[i * 4 + 3]) continue;
      const nx = img.N[i * 4] / 127.5 - 1, ny = img.N[i * 4 + 1] / 127.5 - 1, nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
      const k = 0.52 + 0.68 * Math.max(0, nx * L[0] + ny * L[1] + nz * L[2]);
      for (let ch = 0; ch < 3; ch++) d[i * 4 + ch] = Math.min(255, img.A[i * 4 + ch] * k + img.E[i * 4 + ch] * 2);
      d[i * 4 + 3] = 255;
    }
    g.putImageData(id, 0, 0);
    return c;
  },
  draw(g, style, x, y, w, h) {
    this.build(style);
    const now = performance.now() / 1000;
    if (this.last) this.t += Math.min(0.1, now - this.last);
    this.last = now;
    HUD.panel(x, y, w, h, 0.55);
    const o = OCTANTS[(2 + Math.floor(this.t / 0.75)) % 8], c = this.frames[o[0]];
    const Z = 4, dw = c.width / Sprites.K * Z, dh = c.height / Sprites.K * Z;
    const px = Math.round(x + (w - dw) / 2), py = Math.round(y + h - dh - 6);
    g.save(); g.imageSmoothingEnabled = false;
    if (o[1]) { g.translate(px + dw, py); g.scale(-1, 1); g.drawImage(c, 0, 0, dw, dh); }
    else g.drawImage(c, px, py, dw, dh);
    g.restore();
  },
};

