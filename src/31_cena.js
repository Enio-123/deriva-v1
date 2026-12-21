// ============================================================
// CENAS: mar (WebGL), masmorra (de cima, sala por sala), fundo do
// mar (de lado), selva (primeira pessoa) e porto (isométrico).
// As quatro últimas são desenhadas num canvas 2D por cima do WebGL.
// Toda troca passa por 0,5 s de pixels dissolvendo.
// ============================================================
const SCENES2D = { fundo: true, selva: true, porto: true, masmorra: true };
const Cena = {
  canvas: null, g: null, trans: null, order: null, mods: {},
  init() {
    const c = this.canvas = document.createElement('canvas');
    c.id = 'scene';
    c.style.position = 'fixed'; c.style.imageRendering = 'pixelated'; c.style.pointerEvents = 'none'; c.style.display = 'none';
    const hud = document.getElementById('hud');
    hud.parentNode.insertBefore(c, hud);
    c.width = VIEW_W * PX; c.height = VIEW_H * PX;
    this.g = c.getContext('2d');
    this.g.imageSmoothingEnabled = false;
    // ordem aleatória (mas fixa) dos blocos que dissolvem
    const bw = Math.ceil(VIEW_W / 4), bh = Math.ceil(VIEW_H / 4), n = bw * bh, o = new Uint32Array(n);
    for (let i = 0; i < n; i++) o[i] = i;
    const r = makeRng(4242);
    for (let i = n - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); const t = o[i]; o[i] = o[j]; o[j] = t; }
    this.order = o; this.bw = bw; this.bh = bh;
  },
  place() {
    if (!this.canvas) return;
    const h = HUD.canvas.style, c = this.canvas.style;
    c.left = h.left; c.top = h.top; c.width = h.width; c.height = h.height;
  },
  is2D() { return !!SCENES2D[Game.scene]; },
  mod(name) { return this.mods[name]; },
  register(name, m) { this.mods[name] = m; },
  // troca de cena com dissolução; fn roda no meio (tela preta)
  go(fn, quick) {
    if (this.trans) return false;
    this.trans = { t: 0, dur: quick ? 0.3 : 0.5, fn, done: false };
    return true;
  },
  update(dt) {
    const T = this.trans;
    if (!T) return;
    T.t += dt;
    if (!T.done && T.t >= T.dur / 2) { T.done = true; try { T.fn(); } catch (e) { console.error(e); } }
    if (T.t >= T.dur) this.trans = null;
  },
  busy() { return !!this.trans; },
  // cobertura preta 0..1..0 em blocos de 4x4 (no HUD, por cima de tudo)
  drawTrans(g) {
    const T = this.trans;
    if (!T) return;
    const u = T.t / T.dur, k = u < 0.5 ? u * 2 : (1 - u) * 2;
    const n = Math.floor(k * this.order.length);
    g.fillStyle = '#000';
    for (let i = 0; i < n; i++) { const b = this.order[i]; g.fillRect((b % this.bw) * 4, Math.floor(b / this.bw) * 4, 4, 4); }
  },
  // desenha a cena 2D atual (o WebGL não desenha nada por baixo)
  draw() {
    const show = this.is2D();
    this.canvas.style.display = show ? 'block' : 'none';
    if (!show) return;
    const m = this.mods[Game.scene];
    const g = this.g;
    g.setTransform(1, 0, 0, 1, 0, 0);
    if (m && m.draw) m.draw(g, PX); else { g.fillStyle = '#000'; g.fillRect(0, 0, this.canvas.width, this.canvas.height); }
  },
};

// ---------- utilidades de desenho 2D em pixel (cenas de lado, porto, selva) ----------
const Pix = {
  // canvas pequeno com pixel art feita por função (cor por pixel); devolve o canvas
  make(w, h, fn) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'), id = g.createImageData(w, h), d = id.data;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const col = fn(x, y);
      if (!col) continue;
      const i = (y * w + x) * 4;
      d[i] = clamp(col[0] * 255, 0, 255); d[i + 1] = clamp(col[1] * 255, 0, 255); d[i + 2] = clamp(col[2] * 255, 0, 255); d[i + 3] = col[3] == null ? 255 : clamp(col[3] * 255, 0, 255);
    }
    g.putImageData(id, 0, 0);
    return c;
  },
  // elipsoide iluminado (corpo de criatura): luz vindo de cima à esquerda
  blob(w, h, base, opts) {
    opts = opts || {};
    const cx = w / 2, cy = h / 2, rx = w / 2 - 0.5, ry = h / 2 - 0.5;
    return this.make(w, h, (x, y) => {
      const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry, d2 = dx * dx + dy * dy;
      if (d2 > 1) return null;
      const nz = Math.sqrt(1 - d2), l = clamp(-dx * 0.45 - dy * 0.6 + nz * 0.7, 0, 1.2);
      let c = mulc(base, 0.35 + 0.75 * l);
      if (opts.belly && dy > 0.2) c = mixc(c, opts.belly, 0.6);
      if (opts.spots && hash3(x >> 1, y >> 1, opts.seed || 5) > 0.82) c = mulc(c, 0.7);
      return c;
    });
  },
};
