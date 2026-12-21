// ============================================================
// ETAPA 8: TROCAR TECLAS E BOTÕES
// Cada ação ganha a tecla e o botão do controle que você quiser.
// Tecla já usada em outra ação: as duas trocam (e avisa). Fica salvo
// no navegador; "Voltar ao padrão" desfaz tudo.
// ============================================================
const REMAP_ACTIONS = [
  ['up', 'Andar para cima / soltar vela'], ['down', 'Andar para baixo / recolher vela'], ['left', 'Andar para a esquerda / leme'], ['right', 'Andar para a direita / leme'],
  ['attack', 'Atacar'], ['dodge', 'Esquivar / remar'], ['interact', 'Usar / embarcar'], ['item', 'Ferramenta na mão (lanterna)'],
  ['switch', 'Trocar de ferramenta'], ['map', 'Carta náutica'], ['fish', 'Pescar'], ['bail', 'Baldear'], ['repair', 'Consertar o casco'], ['dive', 'Mergulhar / subir'],
];
const Remap = {
  key: STORAGE_PREFIX + 'teclas',
  waiting: null,   // { action, t }
  load() {
    try {
      const raw = localStorage.getItem(this.key);
      if (!raw) return;
      const d = JSON.parse(raw);
      for (const [a] of REMAP_ACTIONS) {
        const b = d[a]; if (!b) continue;
        if (typeof b.k === 'string') Input.bindings[a].keys[0] = b.k;
        if (typeof b.p === 'number') Input.bindings[a].pad[0] = b.p;
      }
    } catch (e) { }
  },
  save() {
    const d = {};
    for (const [a] of REMAP_ACTIONS) d[a] = { k: Input.bindings[a].keys[0], p: Input.bindings[a].pad[0] };
    try { localStorage.setItem(this.key, JSON.stringify(d)); return true; } catch (e) { return false; }
  },
  name(a) { const r = REMAP_ACTIONS.find(x => x[0] === a); return r ? r[1] : a; },
  // tecla apertada enquanto o menu espera uma: vira a tecla da ação (chamado no keydown, antes de tudo)
  capture(code) {
    const w = this.waiting;
    if (!w || w.pad) return false;
    if (code === 'Escape') { this.waiting = null; tocarSom('menu_voltar'); return true; }
    if (code === 'Mouse0' || code === 'Mouse2') return false;
    this.assign(w.action, code, null);
    return true;
  },
  // controle: o primeiro botão novo apertado
  tick() {
    const w = this.waiting;
    if (!w) return;
    w.t += 1 / 60;
    if (w.t > 8) { this.waiting = null; return; }
    if (!w.pad || w.t < 0.25) return;
    for (const b of Input.padDown) if (!Input.padPrev.has(b)) {
      if (b === 9) { this.waiting = null; tocarSom('menu_voltar'); return; }
      this.assign(w.action, null, b);
      return;
    }
  },
  assign(action, code, pad) {
    const B = Input.bindings;
    if (code) {
      const old = B[action].keys[0];
      // a mesma tecla em outra ação: troca as duas
      for (const [a] of REMAP_ACTIONS) if (a !== action && B[a].keys[0] === code) { B[a].keys[0] = old; HUD.toast('Teclas trocadas', this.name(a) + ' agora é ' + keyName(old)); }
      B[action].keys[0] = code;
      // as setas continuam andando junto com a tecla nova
    } else {
      const old = B[action].pad[0];
      for (const [a] of REMAP_ACTIONS) if (a !== action && B[a].pad[0] === pad) { B[a].pad[0] = old; HUD.toast('Botões trocados', this.name(a) + ' agora é ' + (PAD_NAMES[old] || '?')); }
      B[action].pad[0] = pad;
    }
    this.waiting = null;
    if (!this.save()) HUD.toast('Trocado só até fechar', 'Este navegador não deixa salvar');
    tocarSom('menu_ok');
    Input.pressedRaw.clear(); Input.down.delete(code);
  },
  reset() {
    for (const [a] of REMAP_ACTIONS) { Input.bindings[a].keys = DEFAULT_BINDINGS[a].keys.slice(); Input.bindings[a].pad = DEFAULT_BINDINGS[a].pad.slice(); }
    try { localStorage.removeItem(this.key); } catch (e) { }
    HUD.toast('Teclas e botões padrão', '');
  },
  menu() {
    const B = Input.bindings;
    const items = REMAP_ACTIONS.map(([a, n]) => ({
      label: n,
      value: () => {
        const w = this.waiting;
        if (w && w.action === a) return w.pad ? 'APERTE UM BOTÃO...' : 'APERTE UMA TECLA...';
        return keyName(B[a].keys[0]) + '  ·  ' + (PAD_NAMES[B[a].pad[0]] || '-');
      },
      action: () => { this.waiting = { action: a, pad: Input.lastDevice === 'pad', t: 0 }; Input.pressedRaw.clear(); },
      change: d => { this.waiting = { action: a, pad: d > 0 ? Input.lastDevice === 'pad' : true, t: 0 }; },
      repeat: false,
      desc: () => this.waiting && this.waiting.action === a ? 'Esc (ou Menu no controle) cancela.' : 'Enter: trocar a tecla. No controle, A troca o botão. Tecla usada em outra ação: as duas trocam.',
    }));
    items.push({ label: 'Voltar ao padrão', action: () => this.reset(), desc: 'Todas as teclas e botões como vieram.' });
    items.push({ label: 'Voltar', action: () => { this.waiting = null; HUD.closeMenu(); } });
    return {
      title: 'TROCAR TECLAS', titleAt: [28, 16], box: [16, 10, 330, 252, 0.86],
      top: 40, lh: 11, width: 322, cx: 181, dim: 0, descAt: [28, 232, 310], maxRows: 16,
      items, back: () => { if (this.waiting) { this.waiting = null; return; } HUD.closeMenu(); },
      tick: () => this.tick(),
      // esperando uma tecla, o menu não anda nem fecha
      get frozen() { return !!Remap.waiting; },
    };
  },
};
