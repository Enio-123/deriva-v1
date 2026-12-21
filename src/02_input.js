// ============================================================
// CONFIGURAÇÕES SALVAS E ENTRADA (teclado, mouse, controle)
// ============================================================
// Gráficos em grupos (0 desligado, 1 baixo, 2 médio, 3 alto, 4 ultra) e os efeitos novos um por um.
// Cada efeito pertence a um grupo e só aparece com o grupo a partir de um nível (o menu avisa).
const FX_GROUPS = ['sombras', 'luzes', 'agua', 'reflexos', 'particulas', 'clima', 'neblina', 'pos'];
const FX_GROUP_NAMES = { sombras: 'Sombras', luzes: 'Luzes', agua: 'Água', reflexos: 'Reflexos', particulas: 'Partículas', clima: 'Clima', neblina: 'Neblina', pos: 'Pós-efeitos' };
const FX_LEVEL_NAMES = ['Desligado', 'Baixo', 'Médio', 'Alto', 'Ultra'];
const FX_MIN = { luzes: 1 };   // a luz da lanterna é jogo: o grupo Luzes vai de Baixo a Ultra
// efeito: [nome no menu, grupo, nível mínimo do grupo]
const FX_EFFECTS = {
  reflexo: ['Reflexo de verdade na água', 'reflexos', 1],
  ondas: ['Luz na onda e espuma que fica', 'agua', 2],
  ceu: ['Nuvens e pôr do sol no mar', 'agua', 2],
  raios: ['Raios de luz e poeira', 'luzes', 2],
  hd2d: ['Efeito maquete', 'pos', 2],
  macias: ['Sombras macias e longas', 'sombras', 3],
  manha: ['Neblina da manhã', 'neblina', 2],
  nuvens: ['Nuvens baixas', 'clima', 3],
  fogo: ['Fogo de verdade', 'particulas', 2],
  calor: ['Ar tremendo de calor', 'pos', 3],
  chuva: ['Chuva que encharca', 'clima', 2],
  noite: ['Noite de verdade', null, 0],
  ilhas: ['Ilhas mais detalhadas', null, 0],
  plantas: ['Plantas que reagem', null, 0],
  vida: ['Mais vida no cenário', null, 0],
  contorno: ['Luz de contorno', 'luzes', 2],
};
const FX_PRESETS = {
  baixo: { sombras: 1, luzes: 1, agua: 1, reflexos: 0, particulas: 1, clima: 1, neblina: 1, pos: 1 },
  medio: { sombras: 2, luzes: 2, agua: 2, reflexos: 1, particulas: 2, clima: 2, neblina: 2, pos: 2 },
  alto: { sombras: 3, luzes: 3, agua: 3, reflexos: 2, particulas: 3, clima: 3, neblina: 3, pos: 3 },
  ultra: { sombras: 4, luzes: 4, agua: 4, reflexos: 4, particulas: 4, clima: 4, neblina: 4, pos: 4 },
};
const FX_PRESET_IDS = ['baixo', 'medio', 'alto', 'ultra'];
const FX_PRESET_NAMES = { baixo: 'Baixo', medio: 'Médio', alto: 'Alto', ultra: 'Ultra', personalizado: 'Personalizado' };
const FILTER_NAMES = ['Natural', 'Filme', 'Quente', 'Frio', 'Desbotado'];
const DALT_NAMES = ['Não', 'Protanopia', 'Deuteranopia', 'Tritanopia'];
const HUD_SIZE_NAMES = ['Menor', 'Normal', 'Maior', 'Escondida'];
const FPS_LIMITS = [0, 30, 60, 120];

const Settings = {
  data: null,
  defaults() {
    const efx = {}; for (const k in FX_EFFECTS) efx[k] = true;
    return {
      // quem abre pela primeira vez começa no Ultra (escolha do Enio); o ajuste automático segura PC fraco
      preset: 'ultra', lv: Object.assign({}, FX_PRESETS.ultra), efx,
      brilho: 50, contraste: 50, cor: 50, filtro: 0,
      bloom: 50, vinheta: 50, grao: 25, maquete: 25,
      fpsMax: 0, fpsShow: false, auto: true,
      tremor: 100, semClaroes: false, daltonico: 0, daltForca: 100, hud: 1, danoNum: false, realce: true,
      vibrar: true, camera: 60, calibrado: false,
      scale: 'auto', px: 2,
      volGeral: 80, volEfeitos: 80, volAmbiente: 70, volMusica: 60,
    };
  },
  load() {
    const d = this.data = this.defaults();
    try {
      const raw = localStorage.getItem(STORAGE_PREFIX + 'config');
      if (raw) {
        const v = JSON.parse(raw);
        if (v && v.v === 1 && v.data && typeof v.data === 'object') {
          // versão 0.1.x: qualidade 0/1/2 vira Baixo/Médio/Ultra, tremer Sim/Não vira 100%/0%
          const o = v.data;
          const pr = ['baixo', 'medio', 'ultra'][o.quality] || 'ultra';
          d.preset = pr; d.lv = Object.assign({}, FX_PRESETS[pr]);
          d.tremor = o.shake === false ? 0 : 100;
          if (o.scale != null) d.scale = o.scale;
          if (o.px != null) d.px = o.px;
        } else if (v && v.v === 2 && v.data && typeof v.data === 'object') {
          const o = v.data;
          for (const k in d) if (k !== 'lv' && k !== 'efx' && o[k] !== undefined) d[k] = o[k];
          if (o.lv) for (const g of FX_GROUPS) if (o.lv[g] !== undefined) d.lv[g] = o.lv[g];
          if (o.efx) for (const k in FX_EFFECTS) if (o.efx[k] !== undefined) d.efx[k] = !!o.efx[k];
        }
      }
    } catch (e) { /* armazenamento indisponível: segue com o padrão */ }
    this.clean();
  },
  // valores estranhos (arquivo editado, versão antiga) voltam ao padrão
  clean() {
    const d = this.data, D = this.defaults();
    const int = (k, lo, hi) => { d[k] = Number.isFinite(+d[k]) ? clamp(Math.round(+d[k]), lo, hi) : D[k]; };
    for (const g of FX_GROUPS) { const v = d.lv[g]; d.lv[g] = Number.isInteger(v) ? clamp(v, FX_MIN[g] || 0, 4) : D.lv[g]; }
    for (const k of ['brilho', 'contraste', 'cor', 'bloom', 'vinheta', 'grao', 'maquete', 'tremor', 'daltForca', 'camera']) int(k, 0, 100);
    int('filtro', 0, FILTER_NAMES.length - 1); int('daltonico', 0, 3); int('hud', 0, 3);
    if (!FPS_LIMITS.includes(d.fpsMax)) d.fpsMax = 0;
    for (const k of ['fpsShow', 'auto', 'semClaroes', 'danoNum', 'realce', 'vibrar', 'calibrado']) d[k] = typeof d[k] === 'boolean' ? d[k] : D[k];
    if (!(d.scale === 'auto' || /^[1-8]$/.test(String(d.scale)))) d.scale = 'auto';
    if (d.px !== 1 && d.px !== 2) d.px = 2;
    if (PX_HASH) d.px = PX_HASH;     // o endereço manda (a densidade que está rodando)
    if (!FX_PRESET_NAMES[d.preset]) d.preset = 'personalizado';
    this.syncPreset();
  },
  // o nome da predefinição acompanha os grupos: mexeu num, vira Personalizado
  syncPreset() {
    const d = this.data;
    d.preset = FX_PRESET_IDS.find(id => FX_GROUPS.every(g => FX_PRESETS[id][g] === d.lv[g])) || 'personalizado';
  },
  applyPreset(id) {
    const d = this.data;
    d.lv = Object.assign({}, FX_PRESETS[id]);
    d.preset = id;
  },
  save() {
    try { localStorage.setItem(STORAGE_PREFIX + 'config', JSON.stringify({ v: 2, data: this.data })); return true; } catch (e) { return false; }
  },
};

// Gráficos em uso neste quadro: o que o jogador escolheu, menos o que o ajuste automático cortou
const Gfx = {
  cap: {},          // grupo -> nível máximo agora (ajuste automático)
  off: {},          // efeito -> desligado agora (ajuste automático)
  lv(g) { const v = Settings.data.lv[g]; return this.cap[g] == null ? v : Math.min(v, this.cap[g]); },
  on(k) {
    const e = FX_EFFECTS[k], d = Settings.data;
    if (!d.efx[k] || this.off[k]) return false;
    return !e[1] || this.lv(e[1]) >= e[2];
  },
  // o efeito está ligado mas o grupo dele está baixo demais (o menu mostra isso)
  blockedBy(k) { const e = FX_EFFECTS[k]; return e[1] && Settings.data.lv[e[1]] < e[2] ? e : null; },
};

// Ajuste automático: se o FPS cair, corta primeiro o mais pesado; quando sobra folga, devolve.
// O pixel continua nítido: nunca baixa a resolução, só efeitos.
const DYN_STEPS = [
  { cap: ['reflexos', 3] }, { cap: ['sombras', 3] }, { cap: ['reflexos', 2] }, { off: 'nuvens' }, { cap: ['sombras', 2] },
  { cap: ['particulas', 3] }, { cap: ['luzes', 3] }, { cap: ['reflexos', 1] }, { off: 'hd2d' }, { cap: ['luzes', 2] },
  { cap: ['particulas', 2] }, { cap: ['agua', 2] }, { cap: ['sombras', 1] }, { cap: ['reflexos', 0] }, { off: 'raios' },
  { off: 'calor' }, { cap: ['luzes', 1] },
];
// limite de FPS: decide se este quadro da tela é desenhado (a lógica segue a 60 passos por segundo)
const FrameLimit = {
  next: 0,
  allow(now, lim) {
    if (!(lim > 0)) return true;
    if (now < this.next - 2) return false;   // 2 ms de folga para o relógio da tela que oscila
    this.next = Math.max(this.next + 1000 / lim, now);
    return true;
  },
};

const Dyn = {
  level: 0, acc: 0, n: 0, win: 0, wait: 0, goodT: 0, backoff: 6, refresh: 60, samples: [], fps: 0, fpsT: 0, fpsN: 0,
  apply() {
    Gfx.cap = {}; Gfx.off = {};
    if (!Settings.data.auto) return;
    for (let i = 0; i < this.level; i++) {
      const s = DYN_STEPS[i];
      if (s.off) Gfx.off[s.off] = true;
      else Gfx.cap[s.cap[0]] = Math.min(Gfx.cap[s.cap[0]] == null ? 4 : Gfx.cap[s.cap[0]], s.cap[1]);
    }
  },
  // o que o ajuste está segurando agora (para o menu)
  describe() {
    if (!Settings.data.auto) return '';
    if (!this.level) return 'nada cortado';
    const s = DYN_STEPS[this.level - 1];
    return this.level + ' corte' + (this.level > 1 ? 's' : '') + ' (último: ' + (s.off ? FX_EFFECTS[s.off][0] : FX_GROUP_NAMES[s.cap[0]] + ' ' + FX_LEVEL_NAMES[s.cap[1]]) + ')';
  },
  reset() { this.level = 0; this.acc = 0; this.n = 0; this.win = 0; this.wait = 1.5; this.goodT = 0; this.backoff = 6; this.tried = false; this.hold = 0; this.apply(); },
  // dt real entre quadros desenhados; play = só mede jogando (menu e tela de título não contam)
  frame(dt, play) {
    this.fpsT += dt; this.fpsN++;
    if (this.fpsT >= 0.5) { this.fps = Math.round(this.fpsN / this.fpsT); this.fpsT = 0; this.fpsN = 0; }
    if (this.samples.length < 90) { this.samples.push(dt); if (this.samples.length === 90) { const s = this.samples.slice().sort((a, b) => a - b); const m = s[45]; this.refresh = m > 1 / 40 ? 30 : m > 1 / 55 ? 50 : m < 1 / 200 ? 240 : m < 1 / 130 ? 144 : m < 1 / 100 ? 120 : m < 1 / 70 ? 75 : 60; } }
    if (!Settings.data.auto || !play || dt > 0.25) return;
    if (this.wait > 0) { this.wait -= dt; return; }
    this.acc += dt; this.n++; this.win += dt;
    if (this.win < 1.5) return;
    const fps = this.n / this.acc;
    this.acc = 0; this.n = 0; this.win = 0;
    // sem limite de FPS o alvo é 60: numa tela de 144 Hz rodando a 100 não há nada a cortar
    const lim = Settings.data.fpsMax;
    const target = lim > 0 ? Math.min(this.refresh, lim) : Math.min(this.refresh, 60);
    // o último corte não subiu o FPS (gargalo no processador ou tela presa): desfaz e para de cortar por um tempo
    if (this.tried) {
      this.tried = false;
      if (fps < this.before * 1.05) { this.level--; this.apply(); this.hold = 45; this.wait = 1.0; return; }
    }
    if (this.hold > 0) this.hold -= 1.5;
    if (fps < target * 0.86 && this.level < DYN_STEPS.length && !(this.hold > 0)) { this.before = fps; this.tried = true; this.level++; this.apply(); this.wait = 1.0; this.goodT = 0; }
    else if (fps > target * 0.96 && this.level > 0) {
      this.goodT += 1.5;
      if (this.goodT >= this.backoff) { this.level--; this.apply(); this.goodT = 0; this.wait = 1.0; this.backoff = Math.min(60, this.backoff * 1.6); }
    } else this.goodT = 0;
  },
};

const PAD_NAMES = { 0: 'A', 1: 'B', 2: 'X', 3: 'Y', 4: 'LB', 5: 'RB', 6: 'LT', 7: 'RT', 8: 'View', 9: 'Menu', 10: 'L3', 11: 'R3', 12: 'Cima', 13: 'Baixo', 14: 'Esquerda', 15: 'Direita' };
// nome curto de uma tecla para as dicas e o menu de trocar teclas
function keyName(k) {
  if (!k) return '-';
  const fixed = { Mouse0: 'Clique', Mouse1: 'Botão do meio', Mouse2: 'Botão direito', Space: 'Espaço', Escape: 'Esc', Enter: 'Enter', Tab: 'Tab', Backspace: 'Apagar',
    ShiftLeft: 'Shift', ShiftRight: 'Shift dir.', ControlLeft: 'Ctrl', ControlRight: 'Ctrl dir.', AltLeft: 'Alt', AltRight: 'Alt Gr', CapsLock: 'Caps',
    ArrowUp: 'Seta cima', ArrowDown: 'Seta baixo', ArrowLeft: 'Seta esq.', ArrowRight: 'Seta dir.', Backquote: "'", Minus: '-', Equal: '=', Comma: ',', Period: '.', Slash: ';', Semicolon: 'Ç', BracketLeft: 'Acento', BracketRight: '[', Backslash: ']' };
  if (fixed[k]) return fixed[k];
  if (k.startsWith('Key')) return k.slice(3);
  if (k.startsWith('Digit')) return k.slice(5);
  if (k.startsWith('Numpad')) return 'Num ' + k.slice(6);
  return k;
}
const DEFAULT_BINDINGS = {
  up: { keys: ['KeyW', 'ArrowUp'], pad: [12] },
  down: { keys: ['KeyS', 'ArrowDown'], pad: [13] },
  left: { keys: ['KeyA', 'ArrowLeft'], pad: [14] },
  right: { keys: ['KeyD', 'ArrowRight'], pad: [15] },
  attack: { keys: ['KeyJ'], pad: [7] },
  click: { keys: ['Mouse0'], pad: [] },            // andar / atacar clicando
  attackHere: { keys: ['Mouse2'], pad: [] },       // atacar parado na direção do cursor
  item: { keys: ['KeyF', 'KeyK'], pad: [6] },
  dodge: { keys: ['Space'], pad: [1] },
  interact: { keys: ['KeyE'], pad: [0] },
  switch: { keys: ['KeyQ'], pad: [2] },
  map: { keys: ['Tab', 'KeyM'], pad: [8] },
  fish: { keys: ['KeyG'], pad: [3] },
  bail: { keys: ['KeyB'], pad: [4] },
  repair: { keys: ['KeyR'], pad: [5] },
  dive: { keys: ['KeyC'], pad: [10] },
  pause: { keys: ['Escape'], pad: [9] },
  confirm: { keys: ['Enter', 'Space', 'KeyE'], pad: [0] },
  back: { keys: ['Escape', 'Backspace'], pad: [1] },
};

const Input = {
  down: new Set(), pressedRaw: new Set(), pressed: new Set(),
  padDown: new Set(), padPrev: new Set(),
  mouse: { x: -1, y: -1, inside: false, moved: false },
  move: { x: 0, y: 0 }, aimStick: { x: 0, y: 0 },
  lastDevice: 'kb',
  bindings: JSON.parse(JSON.stringify(DEFAULT_BINDINGS)),

  init(target) {
    const block = new Set(['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
    window.addEventListener('keydown', e => {
      if (typeof Net !== 'undefined' && Net.typeKey(e)) { e.preventDefault(); return; }
      if (typeof Remap !== 'undefined' && !e.repeat && Remap.capture(e.code)) { e.preventDefault(); return; }
      if (block.has(e.code)) e.preventDefault();
      if (!e.repeat) { this.down.add(e.code); this.pressedRaw.add(e.code); }
      this.lastDevice = 'kb';
      Som.start();
    });
    window.addEventListener('keyup', e => { this.down.delete(e.code); });
    window.addEventListener('blur', () => { this.down.clear(); });
    target.addEventListener('mousedown', e => {
      const c = 'Mouse' + e.button;
      this.down.add(c); this.pressedRaw.add(c); this.lastDevice = 'kb';
      e.preventDefault();
      Som.start();
    });
    window.addEventListener('mouseup', e => { this.down.delete('Mouse' + e.button); });
    window.addEventListener('mousemove', e => {
      this.mouse.x = e.clientX; this.mouse.y = e.clientY; this.mouse.inside = true; this.mouse.moved = true;
      this.lastDevice = 'kb';
    });
    target.addEventListener('contextmenu', e => e.preventDefault());
    window.addEventListener('paste', e => { const t = e.clipboardData && e.clipboardData.getData('text'); if (t && typeof Net !== 'undefined') Net.paste(t); });
  },
  // roda fn como se nada estivesse apertado (online, com a pausa aberta o mundo segue sem o seu náufrago agir)
  muted(fn) {
    const s = [this.down, this.pressed, this.padDown, this.padPrev, this.move, this.aimStick, this.mouse.inside];
    this.down = new Set(); this.pressed = new Set(); this.padDown = new Set(); this.padPrev = new Set();
    this.move = { x: 0, y: 0 }; this.aimStick = { x: 0, y: 0 }; this.mouse.inside = false;
    try { fn(); } finally {
      [this.down, this.pressed, this.padDown, this.padPrev, this.move, this.aimStick] = s; this.mouse.inside = s[6];
    }
  },

  // chamado uma vez por quadro
  poll() {
    this.pressed = new Set(this.pressedRaw);
    this.pressedRaw.clear();
    this.padPrev = this.padDown;
    this.padDown = new Set();
    let lx = 0, ly = 0, rx = 0, ry = 0;
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const gp of pads) {
      if (!gp || !gp.connected) continue;
      gp.buttons.forEach((b, i) => { if (b.pressed || b.value > 0.5) this.padDown.add(i); });
      const dz = v => Math.abs(v) < 0.2 ? 0 : v;
      lx = dz(gp.axes[0] || 0); ly = dz(gp.axes[1] || 0);
      rx = dz(gp.axes[2] || 0); ry = dz(gp.axes[3] || 0);
      if (this.padDown.size || lx || ly || rx || ry) this.lastDevice = 'pad';
      this.gamepad = gp;
      break;
    }
    if (this.carryPad) { for (const p of this.carryPad) this.padPrev.delete(p); this.carryPad = null; }
    let kx = (this.isDown('right') ? 1 : 0) - (this.isDown('left') ? 1 : 0);
    let ky = (this.isDown('down') ? 1 : 0) - (this.isDown('up') ? 1 : 0);
    let mx = kx + lx, my = ky + ly;
    const l = Math.hypot(mx, my);
    if (l > 1) { mx /= l; my /= l; }
    this.move.x = mx; this.move.y = my;
    this.aimStick.x = rx; this.aimStick.y = ry;
  },

  isDown(action) {
    const b = this.bindings[action];
    if (!b) return false;
    for (const k of b.keys) if (this.down.has(k)) return true;
    for (const p of b.pad) if (this.padDown.has(p)) return true;
    return false;
  },
  wasPressed(action) {
    const b = this.bindings[action];
    if (!b) return false;
    for (const k of b.keys) if (this.pressed.has(k)) return true;
    for (const p of b.pad) if (this.padDown.has(p) && !this.padPrev.has(p)) return true;
    return false;
  },
  // guarda os apertos deste passo para o próximo (usado na pausa curta de impacto)
  carry() {
    for (const k of this.pressed) this.pressedRaw.add(k);
    for (const p of this.padDown) if (!this.padPrev.has(p)) (this.carryPad || (this.carryPad = new Set())).add(p);
  },
  // consome um aperto para que dois sistemas não reajam ao mesmo botão
  consume(action) {
    const b = this.bindings[action];
    if (!b) return;
    for (const k of b.keys) this.pressed.delete(k);
    for (const p of b.pad) this.padPrev.add(p);
  },
  rumble(strength, ms) {
    const gp = this.gamepad;
    if (!Settings.data.vibrar || this.lastDevice !== 'pad') return;
    try {
      if (gp && gp.vibrationActuator) gp.vibrationActuator.playEffect('dual-rumble', { duration: ms, strongMagnitude: strength, weakMagnitude: strength * 0.6 });
    } catch (e) { }
  },
  label(action) {
    const b = this.bindings[action];
    if (!b) return '';
    if (this.lastDevice === 'pad') {
      return PAD_NAMES[b.pad[0]] || '?';
    }
    return keyName(b.keys[0]);
  },
};
