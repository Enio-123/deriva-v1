// ============================================================
// OPÇÕES EM ABAS (Imagem, Gráficos, Acessibilidade, Controles),
// EFEITOS UM POR UM, CALIBRAR O BRILHO E MODO FOTO
// Cada mudança aparece na hora, com o jogo atrás do menu.
// ============================================================
const FX_DESC = {
  reflexo: 'Barco, náufrago, árvores e pedras espelhados na água calma.',
  ondas: 'Crista verde-água contra o sol, espuma da esteira que fica e respingo da proa.',
  ceu: 'Nuvens que passam aparecem no mar aberto; o fim da tarde deixa a água dourada.',
  raios: 'Feixes de sol entre nuvens e copas, com poeira brilhando dentro.',
  hd2d: 'Desfoque leve no topo e no pé da tela, como maquete fotografada de perto.',
  macias: 'Borda da sombra mais macia longe do objeto; sombra estica no fim da tarde.',
  manha: 'Cada manhã tem uma neblina: mais forte perto da água e depois da chuva.',
  nuvens: 'Fiapos de nuvem passando na frente da câmera, mais no mar aberto e na tempestade.',
  fogo: 'Chama em camadas, fumaça no vento e brasas na lanterna, na lava e nos respiros.',
  calor: 'Ar tremendo sobre a lava, os respiros e a areia das Dunas ao meio-dia.',
  chuva: 'Chão escurece e seca devagar, poças refletem e o relâmpago aparece com sombra.',
  noite: 'Lua com fases, estrelas no mar, escuro fundo longe da lanterna e olhos no mato.',
  ilhas: 'Grama, flores, pedrinhas, conchas, algas, madeira na praia e musgo nas pedras.',
  plantas: 'Grama e moitas deitam quando alguém passa e balançam com o golpe e o vento.',
  vida: 'Peixes pulando, cardumes, caranguejos, borboletas e mariposas na lanterna.',
  contorno: 'Borda clara do lado de onde vem a luz no náufrago e nos inimigos.',
};
const GROUP_DESC = {
  sombras: 'Sombra do sol e da lua. Médio liga a oclusão; Ultra, a penumbra dupla. Pesado.',
  luzes: 'Lanternas e fogo com sombra e luz espalhada. Ultra: mais luzes com sombra.',
  agua: 'Ondas, cáusticas, ondulações e espuma. Alto liga o swell do mar aberto.',
  reflexos: 'Reflexo dos objetos na água e nas poças. Quanto mais alto, mais nítido. Pesado.',
  particulas: 'Poeira, cinza, vaga-lumes e faíscas do cenário. Médio liga o fogo de verdade.',
  clima: 'Chuva, poças e nuvens baixas. Médio liga a chuva que encharca.',
  neblina: 'Médio liga as camadas, a neblina perto da água e a da manhã.',
  pos: 'Bloom, vinheta, granulação, maquete e calor. Leve.',
};

Object.assign(Game, {
  // ---------- opções ----------
  optionsMenu() {
    const S = Settings.data, G = this;
    const save = () => { Settings.save(); applyHudFilter(); };
    const maxS = Math.max(1, Math.floor(Math.min(Renderer.cw / (VIEW_W * PX), Renderer.ch / (VIEW_H * PX))));
    const sc = ['auto']; for (let i = 1; i <= Math.min(4, maxS); i++) sc.push(String(i));
    const scaleNow = () => S.scale === 'auto' ? 'auto' : String(Math.min(+S.scale, maxS));
    const choice = (label, get, set, names, desc, extra) => Object.assign({ label, value: () => names[get()], change: d => { set((get() + d + names.length) % names.length); save(); }, desc }, extra || {});
    const slider = (label, key, desc, extra) => Object.assign({ label, slider: true, value: () => S[key], change: d => { S[key] = clamp(S[key] + d * 5, 0, 100); save(); }, set: v => { S[key] = clamp(v, 0, 100); save(); }, desc }, extra || {});
    const toggle = (label, key, desc) => ({ label, value: () => S[key] ? 'Sim' : 'Não', repeat: false, change: () => { S[key] = !S[key]; save(); }, desc });
    const group = g => ({
      label: FX_GROUP_NAMES[g], value: () => FX_LEVEL_NAMES[S.lv[g]] + (Gfx.cap[g] != null && Gfx.cap[g] < S.lv[g] ? ' (auto: ' + FX_LEVEL_NAMES[Gfx.cap[g]] + ')' : ''),
      repeat: false, change: d => { S.lv[g] = clamp(S.lv[g] + d, FX_MIN[g] || 0, 4); Settings.syncPreset(); save(); }, desc: GROUP_DESC[g],
    });
    const tabs = [
      () => [
        { label: 'Pixels do jogo', value: () => (S.px === 1 ? '480x270' : '960x540') + (S.px !== PX ? (G.mode === 'title' ? ' (reinicia)' : ' (no menu)') : ''), repeat: false, change: () => {
          S.px = S.px === 1 ? 2 : 1; save();
          if (G.mode === 'title') reloadWithPx(S.px);
        }, desc: '960x540 tem 4 vezes mais pixels. 480x270 para PC fraco (reinicia o jogo).' },
        { label: 'Escala da tela', value: () => {
          if (scaleNow() !== 'auto') return scaleNow() + 'x';
          const r = Renderer.scale;
          return 'Automática (' + (Math.abs(r - Math.round(r)) < 1e-6 ? Math.round(r) + 'x' : 'preenche') + ')';
        }, change: d => { const i = Math.max(0, sc.indexOf(scaleNow())); S.scale = sc[(i + d + sc.length) % sc.length]; save(); Renderer.resize(); HUD.place(); }, desc: 'Tamanho da imagem na janela. Automática enche a tela sem borrar.' },
        { label: 'Tela cheia', value: () => document.fullscreenElement ? 'Sim' : 'Não', repeat: false, change: () => G.toggleFullscreen(), desc: 'Também funciona com F11 no navegador.' },
        choice('Limite de FPS', () => FPS_LIMITS.indexOf(S.fpsMax), i => { S.fpsMax = FPS_LIMITS[i]; }, ['Sem limite', '30', '60', '120'], 'Quadros por segundo no máximo. Sem limite segue a taxa da tela.'),
        toggle('Mostrar FPS', 'fpsShow', 'Mostra os quadros por segundo no canto da tela.'),
        { label: 'Ajuste automático', value: () => S.auto ? 'Sim' : 'Não', repeat: false, change: () => { S.auto = !S.auto; Dyn.reset(); save(); },
          desc: () => S.auto ? 'Se o FPS cair, corta primeiro o mais pesado. Agora: ' + Dyn.describe() + '.' : 'Desligado: os gráficos ficam como você escolheu.' },
        slider('Brilho', 'brilho', 'Mexe mais nos escuros. Calibrar o brilho ajuda a achar o ponto.'),
        slider('Contraste', 'contraste', 'Diferença entre claro e escuro.'),
        slider('Quantidade de cor', 'cor', '0 deixa em preto e branco; 100 deixa as cores mais fortes.'),
        choice('Filtro de cor', () => S.filtro, i => { S.filtro = i; }, FILTER_NAMES, 'Muda o clima da imagem inteira: Filme, Quente, Frio ou Desbotado.'),
        { label: 'Calibrar o brilho', action: () => G.openCalibration(false), desc: 'Tela com três desenhos: ajuste até o do meio quase sumir.' },
      ],
      () => [
        { label: 'Predefinição', value: () => FX_PRESET_NAMES[S.preset], repeat: false, change: d => {
          let i = FX_PRESET_IDS.indexOf(S.preset);
          i = i < 0 ? (d > 0 ? 0 : 3) : clamp(i + d, 0, 3);
          Settings.applyPreset(FX_PRESET_IDS[i]); Dyn.reset(); save();
        }, desc: 'Um toque ajusta todos os grupos. Mexeu em um, vira Personalizado.' },
        ...FX_GROUPS.map(group),
        slider('Bloom', 'bloom', 'Brilho que estoura nas luzes fortes.', { get disabled() { return S.lv.pos < 1; } }),
        slider('Vinheta', 'vinheta', 'Cantos da tela mais escuros.', { get disabled() { return S.lv.pos < 2; } }),
        slider('Granulação', 'grao', 'Grão de filme por cima da imagem.', { get disabled() { return S.lv.pos < 2; } }),
        slider('Efeito maquete', 'maquete', 'Força do desfoque no topo e no pé da tela (HD-2D).', { get disabled() { return !Gfx.on('hd2d') && S.lv.pos < 2; } }),
        { label: 'Efeitos um por um', action: () => HUD.openMenu(G.effectsMenu()), desc: 'Liga e desliga cada efeito novo separado.' },
      ],
      () => [
        slider('Tremor da tela', 'tremor', 'Quanto a tela treme nos golpes, no dano e na batida do barco.', { unit: '%' }),
        toggle('Sem clarões', 'semClaroes', 'Relâmpago, aviso dos inimigos e vida baixa sem piscar a tela.'),
        choice('Modo daltônico', () => S.daltonico, i => { S.daltonico = i; }, DALT_NAMES, 'Separa vida, perigo e lava para cada tipo de daltonismo.'),
        slider('Força do daltônico', 'daltForca', 'Quanto a correção de cor age.', { get disabled() { return !S.daltonico; } }),
        choice('Tamanho da HUD', () => S.hud, i => { S.hud = i; }, HUD_SIZE_NAMES, 'Corações, vento e avisos menores, maiores ou escondidos.', { hudPreview: true }),
        toggle('Números de dano', 'danoNum', 'Mostra quanto cada golpe tirou do inimigo.'),
        toggle('Realce do que dá para usar', 'realce', 'Contorno claro na fruta e no barco quando dá para pegar ou embarcar.'),
      ],
      () => [
        toggle('Vibração do controle', 'vibrar', 'O controle Xbox vibra no golpe, no dano, no trovão e na batida do barco.'),
        slider('Câmera que antecipa', 'camera', 'Quanto a câmera olha para onde você anda, mira ou navega.'),
        { label: 'Trocar teclas e botões', action: () => HUD.openMenu(Remap.menu()), desc: 'Escolha a tecla ou o botão do controle de cada ação. Fica salvo.' },
        { label: 'Ver todos os controles', action: () => HUD.openMenu(G.controlsMenu()), desc: 'Teclado, mouse e controle Xbox.' },
      ],
      () => [
        slider('Volume geral', 'volGeral', 'Tudo junto.', { unit: '%' }),
        slider('Efeitos', 'volEfeitos', 'Espada, ondas batendo, passos, baú, canhão, criaturas.', { unit: '%' }),
        slider('Ambiente', 'volAmbiente', 'Mar, vento, chuva, fogo, fundo do mar e cavernas.', { unit: '%' }),
        slider('Música', 'volMusica', 'Toques curtos: achado, chefe, conquista e fim da expedição.', { unit: '%' }),
      ],
    ];
    const m = {
      title: 'OPÇÕES', titleAt: [28, 16], box: [16, 10, 270, 252, 0.8],
      top: 54, lh: 11, width: 262, cx: 151, dim: 0, descAt: [28, 232, 250],
      tabNames: ['IMAGEM', 'GRÁFICOS', 'ACESSO', 'CONTROLES', 'SOM'], tab: 0, index: 0,
      setTab(t) { const n = this.tabNames.length; this.tab = (t + n) % n; this.items = this.build(); this.index = Math.min(this.index, this.items.length - 1); },
      build() {
        return [{
          tabs: true, label: '', value: () => '', repeat: false,
          change: d => m.setTab(m.tab + d),
          clickAt: vx => { const i = HUD.tabAt(m, vx); if (i >= 0) m.setTab(i); },
          desc: 'Setas para os lados, LB e RB ou 1 a 5 trocam a aba.',
        }].concat(tabs[this.tab](), [{ label: 'Voltar', action: () => HUD.closeMenu() }]);
      },
      back: () => HUD.closeMenu(),
    };
    m.items = m.build();
    return m;
  },
  effectsMenu() {
    const S = Settings.data;
    return {
      title: 'EFEITOS', titleAt: [28, 16], box: [16, 10, 270, 252, 0.8],
      top: 38, lh: 11, width: 262, cx: 151, dim: 0, descAt: [28, 232, 250],
      items: Object.keys(FX_EFFECTS).map(k => ({
        label: FX_EFFECTS[k][0],
        value: () => Gfx.blockedBy(k) ? '-' : (S.efx[k] ? 'Sim' : 'Não') + (S.efx[k] && Gfx.off[k] ? ' (auto: não)' : ''),
        repeat: false,
        change: () => { S.efx[k] = !S.efx[k]; Settings.save(); },
        desc: () => { const b = Gfx.blockedBy(k); return b ? 'Liga quando ' + FX_GROUP_NAMES[b[1]] + ' estiver em ' + FX_LEVEL_NAMES[b[2]] + ' ou mais.' : FX_DESC[k]; },
      })).concat([{ label: 'Voltar', action: () => HUD.closeMenu() }]),
      back: () => HUD.closeMenu(),
    };
  },

  // ---------- calibrar o brilho (primeira vez e pelo menu) ----------
  openCalibration(first) {
    const S = Settings.data;
    this.calibrating = true;
    const done = () => {
      S.calibrado = true; Settings.save();
      this.calibrating = false; HUD.closeMenu();
      if (first && !HUD.menu) this.titleMenu();
    };
    HUD.openMenu({
      top: 198, width: 220, dim: 0,
      items: [
        // Enter na barra também é Pronto (como diz a dica embaixo)
        { label: 'Brilho', slider: true, value: () => S.brilho, change: d => { S.brilho = clamp(S.brilho + d * 5, 0, 100); Settings.save(); }, set: v => { S.brilho = clamp(v, 0, 100); Settings.save(); }, action: done },
        { label: 'Pronto', action: done },
      ],
      back: done,
      draw: () => {
        HUD.stext('AJUSTE O BRILHO', 240, 30, '#ece6d8', 2, 'center');
        HUD.stext('AJUSTE ATÉ O DESENHO DO MEIO QUASE SUMIR', 240, 58, '#cfc8b8', 1, 'center');
        HUD.stext('BEM VISÍVEL', 140, 166, '#9c968a', 1, 'center');
        HUD.stext('QUASE SUMINDO', 240, 166, '#e0a84a', 1, 'center');
        HUD.stext('INVISÍVEL', 340, 166, '#9c968a', 1, 'center');
        HUD.stext(Input.lastDevice === 'pad' ? 'ANALÓGICO: AJUSTAR  ·  A: PRONTO' : 'SETAS OU MOUSE: AJUSTAR  ·  ENTER: PRONTO', 240, 246, '#9c968a', 1, 'center');
      },
    });
    HUD.menu.index = 0;
  },

  // ---------- modo foto ----------
  startPhoto() {
    HUD.clearMenus();
    this.mode = 'photo';
    this.photo = { x: this.cam.x, y: this.cam.y, x0: this.player.x, y0: this.player.y, camX: this.cam.x, camY: this.cam.y, filter: Settings.data.filtro, help: true, flashT: 0, filterT: 0, n: 0, drag: null };
    tocarSom('foto_abre');
  },
  updatePhoto(dt) {
    const ph = this.photo, I = Input, pr = c => I.pressed.has(c);
    const padP = b => I.padDown.has(b) && !I.padPrev.has(b);
    ph.flashT = Math.max(0, ph.flashT - dt); ph.filterT = Math.max(0, ph.filterT - dt);
    // câmera solta: WASD, setas ou analógico; arrastar com o mouse também move
    ph.x += I.move.x * 170 * dt; ph.y += I.move.y * 170 * dt;
    if (I.mouse.inside && I.down.has('Mouse0')) {
      const v = Renderer.clientToView(I.mouse.x, I.mouse.y);
      if (ph.drag) { ph.x -= v[0] - ph.drag[0]; ph.y -= v[1] - ph.drag[1]; }
      ph.drag = v;
    } else ph.drag = null;
    const dx = ph.x - ph.x0, dy = ph.y - ph.y0, d = Math.hypot(dx, dy), R = 380;
    if (d > R) { ph.x = ph.x0 + dx / d * R; ph.y = ph.y0 + dy / d * R; }
    this.cam.x = ph.x; this.cam.y = ph.y;
    if (pr('KeyQ') || padP(4)) { ph.filter = (ph.filter + 5) % 6; ph.filterT = 1.4; tocarSom('menu_mover'); }
    if (pr('KeyE') || padP(5)) { ph.filter = (ph.filter + 1) % 6; ph.filterT = 1.4; tocarSom('menu_mover'); }
    if (pr('KeyH') || padP(3)) ph.help = !ph.help;
    if (pr('Enter') || pr('Space') || pr('KeyF') || padP(0)) this.takePhoto();
    if (pr('Escape') || pr('Backspace') || padP(1)) {
      this.cam.x = ph.camX; this.cam.y = ph.camY;
      this.photo = null; this.openPause();
    }
  },
  photoFilterName(i) { return i === 5 ? 'Preto e branco' : FILTER_NAMES[i]; },
  // salva a imagem do jogo (sem HUD) em PNG, ampliada sem borrar para 1920 de largura
  takePhoto() {
    const ph = this.photo;
    try {
      const v = Renderer.readView();
      const small = document.createElement('canvas'); small.width = v.w; small.height = v.h;
      const sg = small.getContext('2d'), img = sg.createImageData(v.w, v.h), row = v.w * 4;
      for (let y = 0; y < v.h; y++) img.data.set(v.data.subarray((v.h - 1 - y) * row, (v.h - y) * row), y * row);
      for (let i = 3; i < img.data.length; i += 4) img.data[i] = 255;
      sg.putImageData(img, 0, 0);
      const k = Math.max(1, Math.round(1920 / v.w));
      const c = document.createElement('canvas'); c.width = v.w * k; c.height = v.h * k;
      const g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(small, 0, 0, c.width, c.height);
      const z = n => String(n).padStart(2, '0'), now = new Date();
      const name = 'deriva-foto-' + now.getFullYear() + z(now.getMonth() + 1) + z(now.getDate()) + '-' + z(now.getHours()) + z(now.getMinutes()) + z(now.getSeconds()) + '.png';
      this.lastPhoto = { name, w: c.width, h: c.height };
      c.toBlob(blob => {
        if (!blob) { HUD.toast('Não deu para salvar a foto', 'O navegador recusou'); return; }
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob); a.download = name;
        document.body.appendChild(a); a.click();
        setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
      }, 'image/png');
      ph.flashT = 0.25; ph.n++;
      HUD.toast('Foto salva', name);
      tocarSom('foto');
    } catch (e) { HUD.toast('Não deu para salvar a foto', String(e && e.message || e)); }
  },
});

// HUD também passa pela correção do modo daltônico (filtro SVG com a mesma matriz do jogo)
function applyHudFilter() {
  const hud = document.getElementById('hud');
  if (!hud) return;
  const d = Settings.data;
  if (!d.daltonico || d.daltForca <= 0) { hud.style.filter = ''; return; }
  const M = daltMatrix(d.daltonico), k = d.daltForca / 100, I = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  const m = M.map((v, i) => I[i] + (v - I[i]) * k);
  let svg = document.getElementById('derivaFilters');
  if (!svg) {
    svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.id = 'derivaFilters'; svg.setAttribute('width', '0'); svg.setAttribute('height', '0');
    svg.style.position = 'absolute';
    svg.innerHTML = '<filter id="derivaDalt" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values=""/></filter>';
    document.body.appendChild(svg);
  }
  const vals = [m[0], m[1], m[2], 0, 0, m[3], m[4], m[5], 0, 0, m[6], m[7], m[8], 0, 0, 0, 0, 0, 1, 0].map(v => +v.toFixed(5)).join(' ');
  svg.querySelector('feColorMatrix').setAttribute('values', vals);
  hud.style.filter = 'url(#derivaDalt)';
}
