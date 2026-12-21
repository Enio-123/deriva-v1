// ============================================================
// JOGO: estado da expedição, clima, câmera, regras e o quadro
// que vai para o renderizador.
// ============================================================
const WEATHER_STATES = [
  { name: 'limpo', cloud: 0.12, rain: 0, storm: 0, wind: 17 },
  { name: 'nublado', cloud: 0.58, rain: 0, storm: 0, wind: 21 },
  { name: 'chuva', cloud: 0.86, rain: 0.7, storm: 0, wind: 25 },
  { name: 'tempestade', cloud: 1, rain: 1, storm: 1, wind: 38 },
  { name: 'neblina', cloud: 0.5, rain: 0, storm: 0, wind: 8, fog: 0.42 },
  { name: 'calmaria', cloud: 0.04, rain: 0, storm: 0, wind: 2.5 },
];
const SIZE_NAMES = ['Ilha pequena', 'Ilha média', 'Ilha grande'];

const GHOST_TINT = [0.75, 1.05, 1.25];
const Game = {
  mode: 'boot', time: 0, tod: 0.27, elapsed: 0,
  player: null, boat: null,
  weather: { cloud: 0.12, rain: 0, storm: 0, fog: 0, flash: 0 },
  wState: 0, wTimer: 100, windAng0: 0.4, windSpd: 17, wind: { x: 17, y: 6 }, waveAmp: 1,
  cam: { x: 0, y: 0 }, renderCam: { x: 0, y: 0 }, shakeA: 0, shakeT: 0, shakeDur: 1,
  activeEnemies: [], splats: [], flashLights: [], gulls: [], rain: [],
  stats: { kills: 0, islands: 0 },
  hurtFlash: 0, hitStop: 0, prompt: null, env: null, lit: [1, 1, 1],
  expeditionSpawns: 0, deathReason: '', godMode: false, nearIslands: [], lightning: 0, lightT: 0,
  islandT: 0, landT: 0, landCache: null, gullT: 8, ambT: 0, dropN: 0, vents: [],
  hintsShown: {}, scene: 'mar', promptPos: null,

  // ---------- expedição ----------
  newExpedition(seed, restore, opts) {
    WORLD_SEED = restore ? restore.seed : (seed >>> 0) % 2147483646 + 1;
    World.reset();
    Particles.list.length = 0; this.rain.length = 0; this.gulls.length = 0; this.splats.length = 0; this.flashLights.length = 0;
    Vida.reset(); this.lead = { x: 0, y: 0 }; this.photo = null;
    this.player = makePlayer();
    this.boat = makeBoat();
    Naufrago.reset();
    this.scene = 'mar';
    Inv.reset(); Mar.reset(); Porto.reset(); Mundo2.reset();
    // raça sorteada a cada expedição (se o jogador escolheu assim no criador); ao continuar, fica a da expedição salva
    const rolled = restore || (opts && opts.noRoll) ? false : this.rollRace();
    applyRace(this.player);
    this.tod = 0.32; this.elapsed = 0;
    const rng = makeRng(WORLD_SEED * 31 + 7);
    this.windAng0 = rng() * Math.PI * 2;
    this.wState = 0; this.wTimer = 110 + rng() * 60;
    Object.assign(this.weather, { cloud: 0.12, rain: 0, storm: 0, fog: 0, flash: 0, wet: 0, fogLow: 0, lowCloud: 0.2 });
    this.windSpd = 17;
    this.updateWeather(0);
    // o barco começa de lado para o vento, pronto para velejar
    const s = this.findStart();
    Object.assign(this.boat, { x: s.x, y: s.y, ang: s.ang });
    this.seatPlayer();
    this.stats = { kills: 0, islands: 0 };
    this.deathReason = ''; this.hurtFlash = 0; this.hitStop = 0; this.expeditionSpawns = 0;
    this.cam.x = this.boat.x; this.cam.y = this.boat.y;
    this.activeEnemies = []; this.nearIslands = []; this.islandT = 0; this.landCache = null; this.landT = 0;
    HUD.toasts = []; HUD.popups = []; HUD.clearMenus();
    this.mode = 'play';
    this.hintsShown = {};
    Save.autoT = 0;
    if (restore) { this.applySave(restore); return; }
    this.boatTier();
    this.showHint('mar');
    if (rolled) { const R = raceOf(Character.style); HUD.toast('Raça sorteada: ' + R.name, ['+ ' + R.good.join(' '), '- ' + R.bad.join(' ')]); }
    tocarSom('expedicao_inicio');
  },
  // continua a expedição salva (mesma semente, mesmo náufrago, mesmo lugar e hora)
  continueExpedition() {
    Net.close();
    const d = Save.peek();
    if (!d) { HUD.toast('Nenhuma expedição salva', ''); this.titleMenu(); return; }
    HUD.clearMenus();
    if (d.style) {
      const st = Character.valid(Object.assign({}, CH.DEFAULTS, d.style));
      if (JSON.stringify(st) !== JSON.stringify(Character.style)) { Character.save(st); Character.rebuild(st); }
    }
    this.newExpedition(0, d);
  },
  applySave(d) {
    const p = this.player, b = this.boat, g = d.game || {};
    Object.assign(p, d.player);
    Object.assign(b, d.boat);
    for (const k of ['tod', 'elapsed', 'time', 'windAng0', 'windSpd', 'wState', 'wTimer', 'expeditionSpawns']) if (typeof g[k] === 'number') this[k] = g[k];
    if (g.weather) Object.assign(this.weather, g.weather);
    if (g.stats) Object.assign(this.stats, g.stats);
    if (g.hints) this.hintsShown = Object.assign({}, g.hints);
    for (const id of d.collected || []) World.collected.add(id);
    for (const id of d.visited || []) World.visited.add(id);
    if (d.ext) { Inv.restore(d.ext.inv); Mar.restore(d.ext.mar); Porto.restore(d.ext.porto); Mundo2.restore(d.ext.m2); }
    this.boatTier(true);
    this.updateWeather(0);
    if (p.aboard) this.seatPlayer();
    p.lastSafe = { x: p.x, y: p.y };
    this.cam.x = p.aboard ? b.x : p.x; this.cam.y = p.aboard ? b.y : p.y;
    HUD.toast('Expedição continuada', 'Dia ' + this.day() + ', ' + this.stats.islands + (this.stats.islands === 1 ? ' ilha' : ' ilhas'));
    tocarSom('expedicao_inicio');
  },
  saveAndQuit() {
    const ok = Save.write(this, 'sair');
    if (ok) this.toTitle(); else { HUD.clearMenus(); this.openPause(); }
  },
  // menu pequeno de confirmação (Sim primeiro, Voltar fecha)
  confirmMenu(title, lines, yesLabel, yes) {
    return {
      title, top: 118, width: 250, dim: 0.5, subtitle: lines,
      items: [
        { label: yesLabel, action: yes },
        { label: 'Voltar', action: () => HUD.closeMenu() },
      ],
      back: () => HUD.closeMenu(),
    };
  },
  startNew(coop) {
    const go = () => { HUD.clearMenus(); Net.close(); this.newExpedition(Math.floor(Math.random() * 2e9)); if (coop) this.openRoom(); };
    const d = Save.peek();
    if (!d) { go(); return; }
    HUD.openMenu(this.confirmMenu('NOVA EXPEDIÇÃO', ['A EXPEDIÇÃO SALVA VAI SER PERDIDA', Save.describe(d).toUpperCase()], 'Começar outra', () => { Save.clear(); go(); }));
  },
  // ---------- jogar com amigos ----------
  newMenu() {
    return {
      title: 'NOVA EXPEDIÇÃO', top: 132, width: 236,
      items: [
        { label: 'Sozinho', action: () => this.startNew(false) },
        { label: 'Com amigos: criar sala', action: () => this.startNew(true) },
        { label: 'Entrar na sala de um amigo', action: () => this.openJoin() },
      ],
      footer: 'ONLINE: ATÉ 4 JOGADORES PELO CÓDIGO DA SALA',
    };
  },
  // abre a expedição atual para amigos (nova ou continuada)
  openRoom() {
    Net.createRoom();
    HUD.toast('Sala ' + Net.code, 'Mande este código para seus amigos');
  },
  openJoin() {
    HUD.clearMenus();
    Net.close();
    Net.typed = ''; Net.failed = false; Net.status = '';
    this.mode = 'join';
  },
  // (amigo) o anfitrião mandou o mundo: mesma semente, mesma hora, mesmo barco
  startCoopGuest(m) {
    HUD.clearMenus();
    this.newExpedition(m.seed - 1, null, { noRoll: true });   // newExpedition soma 1 na semente: assim fica igual à do anfitrião
    Net.applyWorld(m.g, true);
    for (const id of m.col || []) World.collected.add(id);
    for (const d of m.drops || []) Net.addDrop(d);
    const p = this.player, b = this.boat;
    Net.order = m.O || [];
    if (m.B) { Net.boatIn = { s: m.B, at: performance.now() }; Net.followBoat(b, 1); }
    if (m.at && !m.at.aboard) {
      const s = this.spawnNear(m.at.x, m.at.y);
      p.aboard = false; p.x = s.x; p.y = s.y; p.z = Math.max(0, heightAt(p.x, p.y)); p.lastSafe = { x: p.x, y: p.y };
    } else { p.aboard = true; this.seatPlayer(); }
    this.cam.x = p.x; this.cam.y = p.y;
    this.updateWeather(0);
    HUD.hint = null; this.hintsShown = { mar: true };
    if (p.aboard) this.showHint('tripulante');
    HUD.toasts = [];
    HUD.toast('Você entrou na sala ' + Net.code, Net.summary().toLowerCase());
  },
  // chão firme perto de um ponto (para o amigo aparecer do lado do anfitrião)
  spawnNear(x, y) {
    for (const r of [10, 16, 24, 34]) for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2, px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
      const t = terrainAt(px, py);
      if (t.h > 0.4 && t.lava < 0.02 && !World.blocked(px, py, 5)) return { x: px, y: py };
    }
    return { x, y };
  },
  // (anfitrião) todos caíram ou o barco afundou: nova expedição para todos na mesma sala
  restartCoop() {
    HUD.clearMenus();
    this.newExpedition(Math.floor(Math.random() * 2e9));
    Net.restartAll();
  },
  endCoop(why) {
    if (this.mode === 'dead') return;
    if (Net.role === 'host') Save.clear();
    this.deathReason = why;
    const p = this.player; p.dead = true; p.deadT = 2; p.downed = false;
    this.photo = null;
    this.openDeath();
  },
  leaveCoop(msg) {
    Net.close();
    this.toTitle();
    HUD.toast(msg, '');
  },
  // levantado por um amigo: 1 coração, um instante sem levar dano e a animação de levantar
  revived() {
    const p = this.player;
    if (!p.downed) return;
    p.downed = false; p.hp = 2; p.inv = 1.5; p.downT = KNOCK_T * 0.45; p.food = Math.max(p.food, 25);
    HUD.popup('DE PÉ!', p.x, p.y - 28, '#9fd27a');
    tocarSom('levantar');
  },

  // sorteia outra raça (nunca a mesma da expedição anterior), salva e redesenha o náufrago
  rollRace() {
    const st = Character.style;
    if (!st || st.raceMode !== 1) return false;
    setRace(st, otherRace(st.race));
    Character.save(st);
    Character.rebuild(st);
    return true;
  },

  // ponto de partida: mar fundo perto da ilha inicial, de lado para o vento e com caminho livre à frente
  findStart() {
    const isl = islandAt(0, 0);
    const W = this.wind, ws = Math.hypot(W.x, W.y) || 1;
    const pol = ang => sailPolar(Math.acos(clamp(-(Math.cos(ang) * W.x + Math.sin(ang) * W.y) / ws, -1, 1)));
    const clear = (x, y, ang) => { for (let d = 0; d <= 240; d += 8) if (terrainAt(x + Math.cos(ang) * d, y + Math.sin(ang) * d).h > -4) return false; return true; };
    let best = null;
    for (let k = 0; k < 32; k++) {
      const a = k / 32 * Math.PI * 2;
      for (let r = 120; r < 460; r += 3) {
        const x0 = isl.cx + Math.cos(a) * r, y0 = isl.cy + Math.sin(a) * r;
        if (terrainAt(x0, y0).h >= -9) continue;
        for (const extra of [0, 30]) {
          const x = x0 + Math.cos(a) * extra, y = y0 + Math.sin(a) * extra;
          if (terrainAt(x, y).h >= -9) continue;
          for (const ang of [a + Math.PI / 2, a - Math.PI / 2]) {
            const score = r + extra + (clear(x, y, ang) ? 0 : 500) - pol(ang) * 80 + (Math.sin(a) > 0.3 ? -25 : 0);
            if (!best || score < best.score) best = { x, y, ang, score };
          }
        }
        break;
      }
    }
    return best || { x: isl.cx + 400, y: isl.cy, ang: Math.PI / 2 };
  },

  seatPlayer() {
    // sozinho: banco de trás (leme), olhando para a proa; online, cada um no banco da sua vez
    const p = this.player, i = Net.role ? Net.seatIndex(Net.id) : 0;
    seatAt(p, this.boat, i);
    p.crew = !!Net.role && i > 0;
  },

  day() { return 1 + Math.floor(0.32 + this.elapsed / DAY_LENGTH); },
  // tamanho do barco (barco novo no estaleiro): pontos do casco e casco máximo
  boatTier(keepHull) {
    const b = this.boat;
    HULL_PTS = HULL_TIERS[Inv.lv('novos')];
    const hm = Inv.hullMax();
    b.hull = keepHull ? Math.min(b.hull, hm) : hm;
    b.hullMax = hm;
  },

  showHint(kind) {
    if (this.hintsShown[kind]) return;
    this.hintsShown[kind] = true;
    const L = a => Input.label(a);
    const pad = Input.lastDevice === 'pad';
    if (kind === 'mar') HUD.setHint(pad
      ? ['NAVEGAR', 'ANALÓGICO CIMA/BAIXO: SOLTAR OU RECOLHER A VELA', 'ANALÓGICO LADOS: LEME', L('dodge') + ': REMAR  ·  ' + L('interact') + ' PERTO DA TERRA: DESEMBARCAR']
      : ['NAVEGAR', 'CLIQUE NA ÁGUA: IR ATÉ LÁ  ·  CLIQUE NA TERRA PERTO: DESEMBARCAR', 'W / S: VELA  ·  A / D: LEME', L('dodge') + ': REMAR  ·  ' + L('interact') + ' PERTO DA TERRA: DESEMBARCAR'], 14);
    if (kind === 'tripulante') HUD.setHint(['TRIPULANTE', 'QUEM ESTÁ NO LEME CONTROLA O BARCO', L('dodge') + ': REMAR (AJUDA O BARCO A ANDAR)', L('interact') + ' PERTO DA TERRA: DESEMBARCAR'], 12);
    if (kind === 'terra') HUD.setHint(pad
      ? ['EM TERRA', L('attack') + ': ATACAR (3 GOLPES)', L('dodge') + ': ESQUIVAR', L('item') + ': LANTERNA']
      : ['EM TERRA', 'CLIQUE: ANDAR  ·  CLIQUE NO INIMIGO: ATACAR (SEGURE PARA O COMBO)', 'BOTÃO DIREITO: ATACAR PARADO  ·  ESPAÇO: ESQUIVAR', 'F: LANTERNA  ·  WASD TAMBÉM ANDA'], 12);
    // etapas novas: cada coisa explicada na primeira vez que acontece
    const H = {
      agua: ['ÁGUA NO BARCO', 'SEGURE ' + L('bail') + ': BALDEAR (TIRA ÁGUA E APAGA FOGO)', 'SEGURE ' + L('repair') + ': CONSERTAR O CASCO (GASTA MADEIRA)', 'BARCO CHEIO DE ÁGUA AFUNDA'],
      recife: ['RECIFE', 'PEDRAS ESCONDIDAS NA ÁGUA RASA E NA NEBLINA', 'BOIAS VERMELHAS E VERDES MARCAM RECIFE NO MAR ABERTO', 'SEGURE ' + L('repair') + ' COM O BARCO DEVAGAR: CONSERTAR'],
      fogo: ['FOGO A BORDO', 'SEGURE ' + L('bail') + ' PARA APAGAR', 'A CHUVA AJUDA. O FOGO COME O CASCO'],
      pesca: ['PESCA', 'ESPERE A BOIA AFUNDAR E APERTE ' + L('fish') + ' (OU CLIQUE)', 'PEIXE RARO DE NOITE E NO MAR FUNDO', 'VENDA NO MERCADO DO PORTO'],
      porto: ['PORTO (LUGAR SEGURO)', 'ESTALEIRO: MELHORIAS DO BARCO  ·  MERCADO: VENDER E COMPRAR', 'TAVERNA: CONTRATOS  ·  PENSÃO: DORMIR  ·  CASA DO MERGULHO', 'PONTA DO PÍER: ZARPAR  ·  ' + L('map') + ': CARTA'],
      carta: ['CARTA NÁUTICA', L('map') + ': ABRIR A CARTA, O PORÃO E A COLEÇÃO', 'CLIQUE NA CARTA: MARCAR UM PONTO NA BÚSSOLA'],
      nadar: ['NADANDO', 'NADAR CANSA: VOLTE PARA A TERRA OU PARA O BARCO', L('dive') + ': MERGULHAR'],
      mergulho: ['MERGULHO', 'WASD OU CLIQUE: NADAR  ·  ' + L('attack') + ' OU CLIQUE NO BICHO: FACA', 'O AR ACABA: SUBA ANTES (' + L('dive') + ' SOBE)', 'MAIS FUNDO, MAIS ESCURO E MAIS PERIGOSO'],
      masmorra: ['MASMORRA', 'CHAVES ABREM PORTAS  ·  ALAVANCAS E PLACAS ABREM PASSAGENS', L('switch') + ': TROCAR DE FERRAMENTA  ·  ' + L('item') + ': USAR', 'NO FIM: O CHEFE E A RELÍQUIA'],
      ferramenta: ['FERRAMENTAS', L('switch') + ': TROCAR  ·  ' + L('item') + ': USAR A QUE ESTÁ NA MÃO', 'LANTERNA, BOMBAS, ARCO, GANCHO E PÁ'],
      canhao: ['CANHÕES', 'NO BARCO: ' + L('attack') + ' ATIRA PARA O LADO DO CURSOR', 'BALAS NO MERCADO DO PORTO'],
      onda: ['ONDA COLOSSAL', 'NO BARCO: APONTE A PROA OU A POPA PARA A ONDA (DE LADO, ELA ARREBENTA O CASCO)', 'A PÉ: SUBA NO ALTO OU VOLTE PARA O BARCO'],
      verme: ['A AREIA TREME', 'ANDAR E CORRER NAS DUNAS ACORDA A CRIATURA', 'PARE OU SUBA NA PEDRA: A BARRA DE PASSOS ABAIXA'],
      selva: ['MATA FECHADA', 'W / S: ANDAR  ·  A / D: VIRAR  ·  SEGURAR O CLIQUE: ANDAR PARA ONDE APONTA', L('attack') + ' OU CLIQUE: GOLPE  ·  ' + L('dodge') + ': PULAR PARA TRÁS  ·  ' + L('item') + ': LANTERNA', 'O TRIÂNGULO NA BÚSSOLA APONTA A SAÍDA'],
      matriarca: ['A MATRIARCA', 'NO ESCURO SÓ OS OLHOS BRILHAM. A LANTERNA MOSTRA O CORPO', 'OLHOS ACESOS E RUGIDO: ELA VAI DAR O BOTE', 'GOLPEIE QUANDO ELA CHEGAR PERTO (CEDO DEMAIS, ELA DESVIA)'],
      kraken: ['KRAKEN', 'TENTÁCULO NO CASCO: CLIQUE NELE PARA CORTAR COM A ESPADA', 'SOMBRA NA ÁGUA: SAIA DE BAIXO, ELE VAI BATER', 'O OLHO SOBE NA ÁGUA: ARPÃO OU CANHÃO NELE'],
      olho: ['O OLHO DO MAR', 'AS 8 RELÍQUIAS ABRIRAM UM REDEMOINHO NO MAR ABERTO', 'ABRA A CARTA (' + L('map') + '): O CÍRCULO AZUL MARCA O LUGAR', 'LÁ MORA O KRAKEN ANCIÃO. VENCER = ZERAR (O MAR CONTINUA)'],
    };
    if (H[kind]) HUD.setHint(H[kind], 12);
  },

  shake(a, t) { const k = Settings.data.tremor / 100; if (k <= 0) return; this.shakeA = Math.max(this.shakeA, a * k); this.shakeT = this.shakeDur = Math.max(t, 0.05); },
  // noFoam: mexe a água sem deixar espuma (gota de chuva)
  splat(x, y, r, s, noFoam) { if (this.splats.length < 32) this.splats.push({ x, y, r: noFoam ? -r : r, s }); },

  mouseWorld() {
    const v = Renderer.clientToView(Input.mouse.x, Input.mouse.y);
    return { x: this.renderCam.x + v[0] - VIEW_W / 2, y: this.renderCam.y + v[1] - VIEW_H / 2 };
  },
  worldToView(x, y) { return { x: x - this.renderCam.x + VIEW_W / 2, y: y - this.renderCam.y + VIEW_H / 2 }; },

  dustColor(x, y) {
    const t = terrainAt(x, y);
    const c = [[0.86, 0.74, 0.52], [0.62, 0.34, 0.2], [0.36, 0.31, 0.2], [0.27, 0.25, 0.24], [0.6, 0.58, 0.52], [0.92, 0.86, 0.76], [0.3, 0.27, 0.34], [0.42, 0.41, 0.4]][t.island ? t.island.biome : 0];
    return [c[0], c[1], c[2], 0.8];
  },

  dropFruit(x, y) {
    const t = terrainAt(x, y);
    if (!t.island) return;
    const st = World.island(t.island);
    const f = { id: 'drop' + (this.dropN++), x: netR1(x), y: netR1(y), v: Math.floor(Math.random() * 3), z: Math.max(0, t.h), bob: 0, pop: 0.35 };
    st.fruits.push(f);
    if (Net.role === 'host') Net.dropped(f);
  },

  // língua do sapo: um risco rosado da boca até a fruta, que some rápido
  // linha livre entre dois pontos (sem árvore, pedra ou água funda no meio): a língua do sapo não atravessa
  clearLine(x0, y0, x1, y1) {
    const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 3);
    for (let i = 1; i < n; i++) {
      const u = i / n, x = x0 + (x1 - x0) * u, y = y0 + (y1 - y0) * u;
      if (World.blocked(x, y, 1) || terrainAt(x, y).h < -4.2) return false;
    }
    return true;
  },
  tongue(p, f) {
    const mx = p.x, my = p.y - 21, n = 12;
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      Particles.add({ x: mx + (f.x - mx) * u, y: my + (f.y - 2 - my) * u, z: 0, life: 0.1 + 0.08 * (1 - u), c: [1.0, 0.5, 0.55, 1], w: 2, h: 2, drag: 0, lit: true });
    }
    tocarSom('lingua');
  },
  onDeath(cause) {
    Save.clear();
    const R = { fome: 'OS MANTIMENTOS ACABARAM', lava: 'A LAVA VENCEU', combate: 'VOCÊ CAIU EM COMBATE', agua: 'A ÁGUA APAGOU A BRASA', afogado: 'O MAR LEVOU VOCÊ', pressao: 'FUNDO DEMAIS PARA A ROUPA', fundo: 'O FUNDO DO MAR VENCEU', chefe: 'O CHEFE VENCEU', onda: 'A ONDA COLOSSAL LEVOU VOCÊ', verme: 'O VERME DAS DUNAS PEGOU VOCÊ', geiser: 'O GÊISER QUEIMOU VOCÊ', masmorra: 'A MASMORRA VENCEU', selva: 'A MATA FECHADA VENCEU', kraken: 'O KRAKEN VENCEU' };
    if (!this.deathReason) this.deathReason = R[cause] || R.combate;
  },
  onShipwreck() {
    if (Net.role) { this.boat.sunk = true; Net.endAll('O BARCO AFUNDOU'); return; }
    Save.clear();
    this.deathReason = 'O BARCO AFUNDOU';
    const p = this.player;
    p.hp = 0; p.dead = true; p.deadT = 0;
    Particles.burst(this.boat.x, this.boat.y, 3, 30, { c: [0.55, 0.38, 0.22, 1], speed: 60, up: 40, grav: 120, life: 1.2, lit: true, w: 2, h: 1 });
    for (let i = 0; i < 6; i++) this.splat(this.boat.x + (Math.random() - 0.5) * 30, this.boat.y + (Math.random() - 0.5) * 16, 6, 1.4);
    this.boat.sunk = true;
    tocarSom('naufragio');
  },

  // ---------- atualização (60 vezes por segundo) ----------
  update(dt) {
    HUD.update(dt);
    Net.update(dt);
    Cena.update(dt);
    if (this.mode === 'title' || this.mode === 'boot') { this.updateTitle(dt); HUD.updateMenu(dt); return; }
    if (this.mode === 'join') { this.updateTitle(dt); return; }   // tela do código: as letras vêm do teclado
    if (this.mode === 'pause') {
      HUD.updateMenu(dt);
      if (this.mode === 'pause' && !HUD.menu) this.mode = 'play';
      // online o mundo não para: os amigos continuam jogando (o seu náufrago fica parado)
      if (this.mode === 'pause' && Net.role) Input.muted(() => this.step(dt));
      return;
    }
    if (this.mode === 'dead') { this.time += dt; this.updateAmbient(dt, true); Particles.update(dt); HUD.updateMenu(dt); return; }

    if (this.mode === 'photo') { this.updatePhoto(dt); return; }
    // troca de cena (pixels dissolvendo): o mundo espera meio segundo
    if (Cena.busy()) { if (Net.role) Input.muted(() => this.step(dt)); return; }
    // painel aberto no meio do jogo (loja, garrafa, carta): sozinho o mundo para; online ele segue
    if (HUD.menu) { HUD.updateMenu(dt); if (Net.role && HUD.menu) Input.muted(() => this.step(dt)); return; }
    if (Input.wasPressed('pause')) { Input.consume('back'); this.openPause(); return; }
    this.step(dt);
  },
  // cada cena tem a sua lógica (mar e masmorra usam a do mundo)
  step(dt) {
    const m = Cena.mod(this.scene);
    if (m && m.update) { if (this.hurtFlash > 0) this.hurtFlash = Math.max(0, this.hurtFlash - dt * 2.5); m.update(dt); } else this.simulate(dt);
  },
  simulate(dt) {
    // morte em câmera lenta: o mundo desacelera enquanto o náufrago cai (o tempo da queda segue normal)
    const pd = this.player;
    if (pd.dead && pd.deadT < 1.6) { pd.deadT += dt * 0.7; dt *= 0.3; }
    this.time += dt; this.elapsed += dt;
    this.tod = (0.32 + this.elapsed / DAY_LENGTH) % 1;
    this.updateWeather(dt);
    // recordes e conquistas de tempo (a cada 5 s)
    this.recT = (this.recT || 0) - dt;
    if (this.recT <= 0) { this.recT = 5; Registro.best('dias', this.day()); if (this.elapsed >= 3600) Registro.unlock('deriva'); if (Net.role && Net.count() >= 4) Registro.unlock('tripulacao'); }
    if (!this.player.dead && Net.role !== 'guest') Save.tick(this, dt);
    if (this.hurtFlash > 0) this.hurtFlash = Math.max(0, this.hurtFlash - dt * 2.5);
    if (this.hitStop > 0) { this.hitStop -= dt; Input.carry(); this.updateCamera(dt); Particles.update(dt * 0.25); return; }

    const p = this.player, b = this.boat, coop = !!Net.role;
    Click.update(p, b, dt);
    updatePlayer(p, dt);
    // barco: sozinho, você; online, quem está no leme (sem ninguém, o anfitrião deixa ele à deriva)
    const auth = !coop || Net.amDriver() || (Net.role === 'host' && !Net.driverId());
    if (!b.sunk) {
      if (auth) { b.crewRow = coop ? Net.crewRowing() : 0; updateBoat(b, dt, coop ? Net.amDriver() && !p.downed : p.aboard && !p.dead); }
      else Net.followBoat(b, dt);
    }
    // tripulante (online): Espaço rema e ajuda o barco
    if (coop && p.aboard && !p.dead && !p.downed && !Net.amDriver()) {
      p.rowT = Math.max(0, (p.rowT || 0) - dt);
      if (Input.isDown('dodge') && p.rowT <= 0) { p.rowT = 0.6; tocarSom('remo'); }
    } else p.rowT = 0;
    if (p.aboard && !p.dead) this.seatPlayer();
    Mar.update(dt, this);
    Mundo2.update(dt, this);
    if (this.scene !== 'mar' && this.scene !== 'masmorra') return;   // o mar mandou para outra cena (mergulho, porto)
    if (Input.wasPressed('map') && !p.dead) { Input.consume('map'); Carta.open(); }
    if (Input.wasPressed('switch') && !p.dead && !p.aboard) { Input.consume('switch'); Inv.cycleTool(); }
    Naufrago.update(p, b, dt);
    if (coop) Net.stepPlayers(dt, b);
    if (p.dead && p.deadT > 1.6 && this.mode === 'play') this.openDeath();

    // amigo caído por perto: segurar E levanta
    this.prompt = null; this.promptK = 0; this.promptPos = null;
    if (coop && !p.dead && Net.stepRevive(dt, p)) { this.prompt = 'SEGURE: LEVANTAR AMIGO'; this.promptK = Net.reviveT / 1.6; }
    if (!this.prompt && !p.dead && !p.downed) Mundo2.prompts(this, p, b);
    // embarcar / desembarcar
    if (!p.dead && !p.downed && !this.prompt) {
      this.landT -= dt;
      const port = p.aboard && !b.sunk && Math.abs(b.v) < 40 ? Porto.pierNear(b) : null;
      const trader = p.aboard && !port ? Mar.nearTrader(p, b) : null;
      if (port) {
        this.prompt = 'ATRACAR NO PORTO';
        if (Input.wasPressed('interact')) { Input.consume('interact'); Porto.enter(port); }
      } else if (trader) {
        this.prompt = 'NEGOCIAR COM O MERCANTE';
        if (Input.wasPressed('interact')) { Input.consume('interact'); HUD.openMenu(Porto.tradeMenu(trader)); }
      } else if (p.aboard) {
        // clique na terra longe: o barco chegou na beira e desembarca sozinho (se a terra estiver perto)
        if (b.landAt && (b.landAtT -= dt) <= 0) b.landAt = null;
        if (this.landT <= 0) { this.landT = 0.15; this.landCache = Math.abs(b.v) < 34 ? World.findLand(b.x, b.y, b.landAt ? 60 : 42) : null; }
        if (this.landCache) {
          this.prompt = 'DESEMBARCAR';
          if (Input.wasPressed('interact') || Click.wantLand || b.landAt) {
            const goTo = Click.wantLand || b.landAt;
            p.aboard = false; p.x = this.landCache.x; p.y = this.landCache.y; p.z = Math.max(0, heightAt(p.x, p.y));
            Click.target = null;
            if (goTo) { Click.goTo(p, goTo.x, goTo.y, true); Click.stuckT = 0; Click.bestD = 1e9; }
            p.lastSafe = { x: p.x, y: p.y };
            // quem desce do leme deixa o barco parado; tripulante só desce
            if (auth) { b.course = null; b.landAt = null; b.furl = false; b.sail = 0; b.v = 0; b.vl = 0; b.turn = 0; }
            this.landCache = null; tocarSom('desembarcar');
            this.showHint('terra');
            Registro.unlock('terra');
          }
        }
      } else if (!b.sunk && Math.hypot(p.x - b.x, p.y - b.y) < 40) {
        this.prompt = 'EMBARCAR';
        if (Input.wasPressed('interact') || Click.wantBoard) { p.aboard = true; p.atkT = -1; p.dodgeT = 0; Click.target = null; tocarSom('embarcar'); this.landT = 0.4; }
      }
    }

    // ilhas por perto: descobrir, acordar e dormir inimigos
    this.islandT -= dt;
    if (this.islandT <= 0) {
      this.islandT = 0.4;
      World.islandsAround(p.x, p.y, this.nearIslands);
      const others = Net.role === 'host' ? [...Net.players.values()].filter(q => q.placed) : [];
      for (const q of others) for (const st of World.islandsAround(q.x, q.y, this._isl2 || (this._isl2 = []))) if (this.nearIslands.indexOf(st) < 0) this.nearIslands.push(st);
      for (const st of this.nearIslands) {
        const d = Math.hypot(st.isl.cx - p.x, st.isl.cy - p.y);
        let dn = d;
        for (const q of others) dn = Math.min(dn, Math.hypot(st.isl.cx - q.x, st.isl.cy - q.y));
        if (Net.role !== 'guest') {
          if (dn < st.isl.r + 360 && !st.enemies) World.spawnEnemies(st);
          else if (dn > st.isl.r + 900 && st.enemies) st.enemies = null;
        }
        if (!st.visited && d < st.isl.r * 1.12) {
          st.visited = true; World.visited.add(st.isl.cx + ',' + st.isl.cy); this.stats.islands++;
          HUD.toast(BIOME_NAMES[st.isl.biome], SIZE_NAMES[st.size]);
          tocarSom('ilha_descoberta');
          if (Net.role !== 'guest') Save.write(this, 'ilha');
        }
      }
      World.prune(p.x, p.y, others);
    }
    // inimigos: o anfitrião move todos (cada um vai atrás do jogador mais perto); o amigo recebe
    if (Net.role === 'guest') Net.stepEnemies(dt, p);
    else {
      const act = this.activeEnemies; act.length = 0;
      const others = Net.role === 'host' ? [...Net.players.values()].filter(q => q.placed) : null;
      const near = e => (Math.abs(e.x - p.x) < 460 && Math.abs(e.y - p.y) < 320) || (others && others.some(q => Math.abs(e.x - q.x) < 460 && Math.abs(e.y - q.y) < 320));
      for (const st of this.nearIslands) {
        if (!st.enemies) continue;
        for (let i = st.enemies.length - 1; i >= 0; i--) {
          const e = st.enemies[i];
          if (e.dead && e.deadT > 0.8) { st.enemies.splice(i, 1); continue; }
          if (near(e)) act.push(e);
        }
      }
      if (others && others.length) {
        const tg = [p, ...others].filter(q => !q.dead && !q.downed && !q.aboard);
        for (const e of act) {
          let best = p, bd = 1e9;
          for (const q of tg) { const dd = Math.hypot(q.x - e.x, q.y - e.y); if (dd < bd) { bd = dd; best = q; } }
          updateEnemy(e, dt, best);
        }
      } else for (const e of act) updateEnemy(e, dt, p);
    }
    // frutas
    if (!p.dead && !p.aboard && !p.downed) {
      for (const st of this.nearIslands) {
        for (let i = st.fruits.length - 1; i >= 0; i--) {
          const f = st.fruits[i];
          if (World.collected.has(f.id)) { st.fruits.splice(i, 1); continue; }
          const fd = Math.hypot(f.x - p.x, f.y - p.y);
          if (fd < 10 || (fd < (raceRules(p).tongue || 0) && p.dodgeT <= 0 && p.downT <= 0 && this.clearLine(p.x, p.y, f.x, f.y))) {
            if (fd >= 10) this.tongue(p, f);   // sapo: a língua busca a fruta
            World.collected.add(f.id); st.fruits.splice(i, 1);
            if (Net.role) Net.fruitPicked(f.id);
            p.food = Math.min(100, p.food + 20);
            if (p.hp < p.maxHp) p.hp++;
            HUD.popup('+20', p.x, p.y - 26, '#f0c46a');
            Particles.burst(f.x, f.y, 2, 6, { c: [1.6, 1.3, 0.6, 1], add: true, speed: 30, up: 30, grav: 60, life: 0.5 });
            tocarSom('fruta');
          }
        }
      }
    }
    for (const st of this.nearIslands) for (const f of st.fruits) if (f.pop > 0) f.pop -= dt;
    // luzes rápidas (explosões)
    for (let i = this.flashLights.length - 1; i >= 0; i--) { const l = this.flashLights[i]; l.t += dt; if (l.t > l.life) this.flashLights.splice(i, 1); }

    // respingo da proa quando o barco corre nas ondas
    if (p.aboard && !b.sunk && Gfx.on('ondas') && Math.abs(b.v) > 26) {
      const rate = (Math.abs(b.v) - 26) / 30 * (0.6 + this.waveAmp * 0.5) * 22;
      for (let k = 0; k < rate * dt + (Math.random() < (rate * dt) % 1 ? 1 : 0); k++) {
        const hx = Math.cos(b.ang), hy = Math.sin(b.ang), sd = Math.random() < 0.5 ? -1 : 1;
        Particles.add({ x: b.x + hx * 20 - hy * sd * 3, y: b.y + hy * 20 + hx * sd * 3, z: 2, vx: -hy * sd * (20 + Math.random() * 25) + hx * b.v * 0.3, vy: hx * sd * (20 + Math.random() * 25) + hy * b.v * 0.3, vz: 18 + Math.random() * 26, grav: 140, drag: 1.2, life: 0.45 + Math.random() * 0.3, c: [0.88, 0.93, 1, 0.85], lit: true, w: 1, h: 1 });
      }
    }
    this.disturbers = this.makeDisturbers();
    Plantas.update(dt, this);
    Vida.update(dt, this);
    Particles.update(dt);
    this.updateAmbient(dt, false);
    this.updateCamera(dt);
  },
  // quem mexe nas plantas: o náufrago andando, o golpe de espada e os inimigos por perto
  makeDisturbers() {
    const p = this.player, out = [];
    if (!p.dead && !p.aboard) {
      const moving = Math.hypot(p.vx || 0, p.vy || 0) > 5 || p.dodgeT > 0;
      out.push({ x: p.x, y: p.y, r: 8, s: moving ? 0.9 : 0.35 });
      if (p.atkT >= 0) {
        const c = playerCenter(p), k = 1 - clamp(p.atkT / (p.atkDur || 0.3), 0, 1);
        out.push({ x: c.x + Math.cos(p.aim) * 14, y: c.y + 9 + Math.sin(p.aim) * 14, r: 22, s: 1.5 * k });
      }
    }
    for (const e of this.activeEnemies) {
      if (out.length >= 8) break;
      if (!e.dead && Math.abs(e.x - this.cam.x) < 260 && Math.abs(e.y - this.cam.y) < 160) out.push({ x: e.x, y: e.y, r: 6, s: 0.6 });
    }
    return out;
  },

  updateWeather(dt) {
    const W = this.weather;
    this.wTimer -= dt;
    if (this.wTimer <= 0 && Net.role !== 'guest') {
      let n;
      if (this.wState >= 4) n = Math.random() < 0.6 ? 0 : 1;   // neblina e calmaria passam
      else {
        const r = Math.random();
        n = this.wState + (r < 0.45 ? 1 : r < 0.8 ? -1 : 0);
        n = clamp(n, 0, 3);
        if (n === 3 && Math.random() < 0.4) n = 2;
        // tempo bom às vezes vira neblina fechada (recife escondido) ou calmaria (sem vento: só remando)
        if (this.wState <= 1 && n <= 1 && Math.random() < 0.3) n = Math.random() < 0.6 ? 4 : 5;
      }
      this.wState = n;
      this.wTimer = (n === 3 ? 60 : n >= 4 ? 60 : 90) + Math.random() * 90;
    }
    const T = WEATHER_STATES[this.wState];
    const k = dt > 0 ? 1 - Math.exp(-dt / 16) : 1;
    W.cloud = lerp(W.cloud, T.cloud, k); W.rain = lerp(W.rain, T.rain, k); W.storm = lerp(W.storm, T.storm, k);
    W.fogW = lerp(W.fogW || 0, (T.fog || 0) + Mundo2.fogExtra(this), k);
    const tod = this.tod;
    // chão encharca aos poucos com a chuva e seca devagar depois
    W.wet = clamp((W.wet || 0) + (W.rain > 0.2 ? W.rain * dt / 35 : -dt / 100), 0, 1);
    // neblina da manhã: cada dia é diferente (umas manhãs limpas, outras fechadas), mais forte depois da chuva,
    // e some quando o sol sobe
    const manha = Gfx.on('manha');
    const morning = tod > 0.19 && tod < 0.38 ? Math.sin((tod - 0.19) / 0.19 * Math.PI) : 0;
    const dayFog = manha ? 0.35 + 1.4 * hash3(this.day(), 7, (WORLD_SEED | 0) + 91) : 1;
    W.fog = clamp(morning * (manha ? 0.075 : 0.11) * dayFog * (manha ? 1 + W.wet * 0.6 : 1) + W.rain * 0.1 + W.storm * 0.18 + W.fogW, 0, 0.7);
    W.fogLow = (manha ? morning * dayFog * 0.8 + W.wet * 0.25 : 0) + W.fogW * 1.4;
    // nuvens baixas: algumas no mar aberto, muitas na tempestade, menos sobre as ilhas
    const overLand = heightAt(this.cam.x, this.cam.y) > 0 ? 0.55 : 1;
    const lcT = (W.cloud * 0.3 + W.storm * 0.35) * overLand;
    W.lowCloud = W.lowCloud == null ? lcT : lerp(W.lowCloud, lcT, dt > 0 ? 1 - Math.exp(-dt / 6) : 1);
    // ar tremendo sobre a areia das Dunas no sol do meio-dia
    const se = Math.sin(Math.PI * clamp((tod - 0.25) / 0.5, 0, 1));
    W.heatDunas = smoothstep(0.82, 0.97, se) * (1 - W.cloud) * (1 - W.rain);
    // vento muda devagar de direção e tem rajadas
    const t = this.time;
    const ang = this.windAng0 + (fbm(t / 120, 3.7, 77, 2) - 0.5) * 3.0;
    this.windSpd = lerp(this.windSpd, T.wind, dt > 0 ? 1 - Math.exp(-dt / 10) : 1);
    const gust = 1 + (vnoise(t / 4, 1.3, 78) - 0.5) * 0.35;
    const s = this.windSpd * gust;
    this.wind.x = Math.cos(ang) * s; this.wind.y = Math.sin(ang) * s;
    this.waveAmp = 0.55 + s / 30 + W.storm * 0.5;
    // relâmpagos: o raio aparece (chuva que encharca) e o clarão ilumina tudo; sem clarões, a luz sobe e desce devagar
    if (W.storm > 0.6 && Math.random() < dt * 0.1 && this.mode === 'play') {
      this.lightning = 1; this.lightT = 0; tocarSom('trovao'); Input.rumble(0.45, 380);
      if (Gfx.on('chuva')) strikeLightning(this);
    }
    if (this.lightning > 0) {
      this.lightT += dt;
      const lt = this.lightT;
      if (Settings.data.semClaroes) W.flash = 0.12 * Math.sin(Math.min(1, lt / 0.6) * Math.PI);
      else W.flash = lt < 0.06 ? 1 : lt < 0.12 ? 0.15 : lt < 0.2 ? 0.75 : Math.max(0, 0.75 - (lt - 0.2) * 3);
      if (lt > (Settings.data.semClaroes ? 0.6 : 0.5)) { this.lightning = 0; W.flash = 0; }
    } else W.flash = 0;
  },

  // câmera que antecipa: olha um pouco para onde você anda, mira ou navega (barco correndo sai mais do centro)
  updateCamera(dt) {
    const p = this.player, b = this.boat;
    const A = Settings.data.camera / 100;
    if (!this.lead) this.lead = { x: 0, y: 0 };
    let tx, ty, lx = 0, ly = 0;
    if (p.aboard && !b.sunk) {
      tx = b.x; ty = b.y;
      const f = 0.35 + 0.65 * A;
      lx = Math.cos(b.ang) * b.v * 0.6 * f * 1.25; ly = Math.sin(b.ang) * b.v * 0.6 * f * 1.25;
    } else {
      tx = p.x; ty = p.y - 8;
      if (!p.dead) {
        const sp = Math.hypot(p.vx || 0, p.vy || 0);
        if (sp > 8) { lx += (p.vx / sp) * 22 * A * Math.min(1, sp / 50); ly += (p.vy / sp) * 14 * A * Math.min(1, sp / 50); }
        if (Input.lastDevice === 'kb' && Input.mouse.inside) {
          const m = this.mouseWorld();
          lx += clamp((m.x - p.x) * 0.12, -16, 16) * (0.4 + A); ly += clamp((m.y - p.y) * 0.12, -12, 12) * (0.4 + A);
        } else if (Math.hypot(Input.aimStick.x, Input.aimStick.y) > 0.3) { lx += Input.aimStick.x * 18 * A; ly += Input.aimStick.y * 12 * A; }
      }
    }
    const kl = 1 - Math.exp(-dt * 2.4);
    this.lead.x += (lx - this.lead.x) * kl; this.lead.y += (ly - this.lead.y) * kl;
    tx += this.lead.x; ty += this.lead.y;
    const k = 1 - Math.exp(-dt * (p.aboard ? 2.2 : 6));
    this.cam.x += (tx - this.cam.x) * k; this.cam.y += (ty - this.cam.y) * k;
    if (this.shakeT > 0) this.shakeT -= dt;
  },

  updateTitle(dt) {
    this.time += dt;
    this.tod = 0.262 + this.time * 0.00012;
    this.updateWeather(dt);
    const b = this.boat;
    if (b) {
      b.t += dt;
      this.cam.x = b.x + 40 + Math.sin(this.time * 0.05) * 30;
      this.cam.y = b.y - 30 + Math.cos(this.time * 0.04) * 16;
      if (Math.random() < dt * 2) this.splat(b.x + (Math.random() - 0.5) * 40, b.y + (Math.random() - 0.5) * 20, 3, 0.25);
      if (this.player) { this.seatPlayer(); Naufrago.update(this.player, b, dt); }
    }
    Particles.update(dt);
    this.updateAmbient(dt, true);
  },

  // vida no cenário: chuva, areia no vento, cinzas, vaga-lumes, gaivotas
  updateAmbient(dt, quiet) {
    const W = this.weather, cam = this.cam;
    // chuva: gotas caem e viram ondinhas na água
    const want = (W.rain * 260 + W.storm * 380) * dt;
    for (let i = 0; i < want + (Math.random() < want % 1 ? 1 : 0); i++) {
      this.rain.push({ x: cam.x + (Math.random() - 0.5) * 560, y: cam.y + (Math.random() - 0.5) * 340 - 30, z: 60 + Math.random() * 30 });
    }
    let sp = 0;
    for (let i = this.rain.length - 1; i >= 0; i--) {
      const d = this.rain[i];
      d.z -= 300 * dt; d.x += this.wind.x * 1.6 * dt; d.y += this.wind.y * 1.6 * dt + 25 * dt;
      if (d.z <= 0) {
        const h = heightAt(d.x, d.y);
        if (h < 0) { if (sp < 3 && Math.random() < 0.5) { this.splat(d.x, d.y, 1.6, 0.35, true); sp++; } }
        else if (Math.random() < 0.3) Particles.add({ x: d.x, y: d.y, z: 0.5, vz: 18, grav: 120, life: 0.18, c: [0.7, 0.76, 0.85, 0.6], lit: true, drag: 0 });
        this.rain[i] = this.rain[this.rain.length - 1]; this.rain.pop();
      }
    }
    // gaivotas sobre o mar durante o dia
    this.gullT -= dt;
    const env = this.env;
    if (this.gullT <= 0 && this.gulls.length < 5 && (!env || env.night < 0.5) && W.storm < 0.5) {
      this.gullT = 14 + Math.random() * 20;
      const a = Math.random() * Math.PI * 2, n = 2 + Math.floor(Math.random() * 3);
      const sx = cam.x - Math.cos(a) * 330, sy = cam.y - Math.sin(a) * 220;
      for (let i = 0; i < n; i++) this.gulls.push({ x: sx + (Math.random() - 0.5) * 50, y: sy + (Math.random() - 0.5) * 50, z: 34 + Math.random() * 14, ang: a + (Math.random() - 0.5) * 0.4, sp: 34 + Math.random() * 10, ph: Math.random() * 10, turn: (Math.random() - 0.5) * 0.3 });
    }
    for (let i = this.gulls.length - 1; i >= 0; i--) {
      const g = this.gulls[i];
      g.ph += dt; g.ang += Math.sin(g.ph * 0.4) * g.turn * dt;
      g.x += Math.cos(g.ang) * g.sp * dt; g.y += Math.sin(g.ang) * g.sp * dt;
      if (Math.hypot(g.x - cam.x, g.y - cam.y) > 520) this.gulls.splice(i, 1);
    }
    const PK = [0.15, 0.4, 0.7, 1, 1][Gfx.lv('particulas')];
    const fire = Gfx.on('fogo');
    // respiros vulcânicos à vista soltam faíscas (15 por segundo cada) e, com fogo de verdade, chama e fumaça
    for (const pr of this.vents) {
      if (Math.random() < dt * 15 * PK) Particles.add({ x: pr.x + (Math.random() - 0.5) * 4, y: pr.y, z: 2, vz: 20 + Math.random() * 14, vx: this.wind.x * 0.3, life: 1 + Math.random(), c: [3, 1.1, 0.25, 1], add: true, drag: 0.3 });
      if (fire && !quiet) Fogo.flame(pr.x, pr.y, 3, dt * 40, this.wind);
    }
    // a lanterna acesa: chama tremendo e um fio de fumaça
    if (fire && this.lanternPos && this.player.lantern && !this.player.dead && Math.random() < dt * 14) {
      const L = this.lanternPos;
      Particles.add({ x: L.x + (Math.random() - 0.5) * 0.8, y: L.y, z: 0, vz: 0, vy: -6, drag: 0, life: 0.12, c: [3.2, 2.2, 0.8, 0.9], c2: [2.4, 0.7, 0.15, 0], w: 1, h: 1.5, w2: 0.5, h2: 1, add: true });
      if (Math.random() < 0.15) Particles.add({ x: L.x, y: L.y - 4, z: 0, vy: -5, vx: this.wind.x * 0.2, drag: 0.2, life: 1.2, c: [0.3, 0.29, 0.28, 0.25], c2: [0.4, 0.4, 0.4, 0], w: 1, h: 1, w2: 4, h2: 4, lit: true });
    }
    // partículas de cada tipo de ilha
    this.ambT += dt;
    if (this.ambT < 0.05) return;
    const step = this.ambT; this.ambT = 0;
    const t = terrainAt(cam.x, cam.y);
    const isl = t.island && t.s > -0.35 ? t.island : null;
    const night = env ? env.night : 0;
    const rx = () => cam.x + (Math.random() - 0.5) * 520, ry = () => cam.y + (Math.random() - 0.5) * 310;
    if (isl && isl.biome === 0) {
      const ws = Math.hypot(this.wind.x, this.wind.y);
      const n = Math.floor(ws / 6 * step * 6 * PK + Math.random());
      for (let i = 0; i < n; i++) {
        const x = rx(), y = ry();
        if (heightAt(x, y) < 1) continue;
        Particles.add({ x, y, z: 1 + Math.random() * 3, vx: this.wind.x * 2.2, vy: this.wind.y * 2.2, life: 0.8 + Math.random() * 0.8, c: [0.9, 0.78, 0.56, 0.45], lit: true, w: 2, h: 1, drag: 0.2 });
      }
    }
    if (isl && isl.biome === 3) {
      for (let i = 0; i < 3; i++) if (Math.random() < PK) Particles.add({ x: rx(), y: ry(), z: 40, vz: -8, vx: this.wind.x * 0.6, vy: this.wind.y * 0.6, life: 3, c: [0.42, 0.4, 0.4, 0.55], lit: true, drag: 0 });
      for (let i = 0; i < 4; i++) {
        const x = rx(), y = ry(), tt = terrainAt(x, y);
        if (tt.lava > 0.4) {
          if (Math.random() < PK) Particles.add({ x, y, z: 1, vz: 18 + Math.random() * 20, vx: (Math.random() - 0.5) * 8, life: 0.9 + Math.random(), c: [3.2, 1.2, 0.2, 1], add: true, drag: 0.4, grav: 6 });
          if (fire && Math.random() < 0.5) Fogo.flame(x, y, 1, 1, this.wind);   // línguas de fogo e fumaça na lava
        }
      }
    }
    if (isl && isl.biome === 2 && night > 0.4) {
      for (let i = 0; i < 2; i++) {
        if (Math.random() > PK) continue;
        const x = rx(), y = ry();
        if (heightAt(x, y) > 2) Particles.add({ x, y, z: 4 + Math.random() * 10, vx: (Math.random() - 0.5) * 10, vy: (Math.random() - 0.5) * 10, vz: (Math.random() - 0.5) * 4, life: 2.5 + Math.random() * 2, c: [1.4, 2.2, 0.5, 1], add: true, drag: 0.2, blink: true });
      }
    }
  },

  // ---------- menus ----------
  titleMenu() {
    HUD.clearMenus();
    HUD.openMenu({
      top: 132, width: 210,
      items: [
        ...(Save.has() ? [{ label: 'Continuar expedição', action: () => this.continueExpedition() }] : []),
        { label: 'Nova expedição', action: () => HUD.openMenu(this.newMenu()) },
        { label: 'Náufrago', action: () => HUD.openMenu(this.creatorMenu()) },
        { label: 'Opções', action: () => HUD.openMenu(this.optionsMenu()) },
        { label: 'Controles', action: () => HUD.openMenu(this.controlsMenu()) },
      ],
      footer: 'TECLADO E MOUSE OU CONTROLE XBOX',
    });
  },
  // criador do náufrago: raça (escolhida ou sorteada), visuais prontos ou cada parte do jeito que quiser,
  // com prévia girando e a vantagem e o ponto fraco da raça embaixo
  creatorMenu() {
    const st = Object.assign({}, CH.DEFAULTS, Character.style || Character.load());
    const orig = JSON.stringify(st);
    const R = () => raceOf(st), NR = CH.races.length;
    const presetOf = () => CH.presets.findIndex(pr => Object.keys(pr).every(k => pr[k] === st[k]));
    const list = names => typeof names === 'function' ? names() : names;
    const item = (label, key, names, off) => ({
      get label() { return typeof label === 'function' ? label() : label; },
      value: () => off && off() ? '-' : list(names)[st[key]],
      change: d => { if (!(off && off())) { const n = list(names).length; st[key] = (st[key] + d + n) % n; } },
      get disabled() { return !!(off && off()); },   // o que a raça não usa (cabelo do esqueleto), cor do chapéu sem chapéu...
    });
    // Pronto (ou Enter) salva; Esc sai sem mudar nada
    const finish = () => {
      HUD.closeMenu();
      if (JSON.stringify(st) === orig) return;
      const ok = Character.save(st);
      Character.style = st;
      HUD.toast(ok ? 'Náufrago salvo' : 'Náufrago trocado', ok ? 'Vale para as próximas expedições' : 'Este navegador não deixa salvar: vale só até fechar');
      // redesenha depois que o menu fechou (leva uma fração de segundo); o náufrago da tela de título já vira a raça nova
      setTimeout(() => { Character.rebuild(st); if (this.player && this.mode === 'title') applyRace(this.player); }, 30);
    };
    return {
      title: 'NÁUFRAGO', top: 38, lh: 11, width: 250, cx: 150, dim: 0.5,
      items: [
        { label: 'Raça', value: () => R().name, change: d => setRace(st, (st.race + d + NR) % NR) },
        { label: 'Sortear raça', action: () => setRace(st, otherRace(st.race)) },
        { label: 'A cada expedição', value: () => st.raceMode ? 'Sortear raça' : 'Manter esta', repeat: false, change: () => { st.raceMode = st.raceMode ? 0 : 1; } },
        { label: 'Visual', value: () => { const i = presetOf(); return i >= 0 ? 'Pronto ' + (i + 1) + ' de 4' : 'Personalizado'; },
          change: d => { let i = presetOf(); i = i < 0 ? (d > 0 ? 0 : 3) : (i + d + 4) % 4; Object.assign(st, CH.presets[i]); } },
        item(() => R().skinLabel || 'Pele', 'skin', () => R().skinNames),
        item('Cabelo', 'hair', CH.hairStyles, () => !R().hair),
        item(() => R().wings ? 'Cor: cabelo e asas' : 'Cor do cabelo', 'hairC', CH.hairNames, () => !R().wings && (!R().hair || st.hair === 5) && (!R().beard || !st.beard)),
        item('Barba', 'beard', CH.beards, () => !R().beard),
        item('Chapéu', 'hat', CH.hats, () => !R().hat),
        item('Cor do chapéu', 'hatC', CH.clothNames, () => !R().hat || st.hat === 0 || st.hat === 1),
        item('Camisa', 'shirt', CH.shirts),
        item('Cor da camisa', 'shirtC', CH.clothNames),
        item('Colete', 'vest', CH.vests),
        item('Cor do colete', 'vestC', CH.clothNames, () => !st.vest),
        item('Calça', 'pants', CH.pantsKinds),
        item('Cor da calça', 'pantsC', CH.clothNames),
        item('Pés', 'boots', CH.bootKinds),
        item('Cor do lenço', 'scarfC', CH.clothNames),
        { label: 'Sortear tudo', action: () => { for (const k in CH.LIMITS) if (k !== 'raceMode') st[k] = Math.floor(Math.random() * CH.LIMITS[k]); } },
        { label: 'Pronto', action: finish },
      ],
      back: () => HUD.closeMenu(),
      draw: g => {
        Preview.draw(g, st, 300, 30, 140, 150);
        const r = R();
        let y = 186;
        HUD.stext(r.name.toUpperCase(), 370, y, '#ece6d8', 1, 'center'); y += 12;
        r.good.forEach((l, i) => { HUD.stext((i ? '' : '+ ') + l, 370, y, '#a9c98a', 1, 'center'); y += 9; });
        r.bad.forEach((l, i) => { HUD.stext((i ? '' : '- ') + l, 370, y, '#e0957a', 1, 'center'); y += 9; });
        HUD.stext('PRONTO: SALVAR', 370, 248, '#9c968a', 1, 'center');
        HUD.stext('ESC: SAIR SEM MUDAR', 370, 258, '#9c968a', 1, 'center');
      },
    };
  },
  controlsMenu() {
    const rows = [
      ['Andar', 'Clique no chão (segure para seguir) ou WASD', 'Analógico esq.'],
      ['Atacar', 'Clique no inimigo (segure: combo) ou J', 'RT'],
      ['Atacar parado', 'Botão direito ou Shift + clique', '-'],
      ['Esquivar / remar', 'Espaço', 'B'],
      ['Navegar até um ponto', 'Clique na água', '-'],
      ['Embarcar / desembarcar', 'E', 'A'],
      ['Vela e leme (no barco)', 'W / S vela, A / D leme', 'Analógico'],
      ['Lanterna e ferramenta na mão', 'F ou K (lanterna, bomba, arco, gancho, pá)', 'LT'],
      ['Trocar de ferramenta', 'Q', 'X'],
      ['Carta, porão e coleção', 'Tab ou M', 'View'],
      ['Pescar (no barco parado)', 'G', 'Y'],
      ['Baldear / consertar o casco', 'Segure B / segure R', 'LB / RB'],
      ['Mergulhar / subir', 'C', 'L3'],
      ['Arpão e canhões', 'J ou botão direito (mira no cursor)', 'RT'],
      ['Mata fechada', 'W / S anda, A / D vira, clique golpeia', 'Analógicos, RT'],
      ['Pausa', 'Esc', 'Menu'],
      ['Modo foto', 'Na pausa (Q/E filtro, Enter foto)', 'LB/RB, A'],
    ];
    return {
      title: 'CONTROLES', top: 42, lh: 12, width: 440, dim: 0.5,
      items: rows.map(r => ({ label: r[0], value: () => r[1] + '  ·  ' + r[2], info: true }))
        .concat([{ label: 'Voltar', action: () => HUD.closeMenu() }]),
      index: rows.length,
      back: () => HUD.closeMenu(),
    };
  },
  openPause() {
    this.mode = 'pause';
    tocarSom('pausa');
    HUD.clearMenus();
    if (Net.role) { this.openCoopPause(); return; }
    HUD.openMenu({
      title: 'PAUSA', top: 112, width: 210, dim: 0.45,
      items: [
        { label: 'Continuar', action: () => { HUD.clearMenus(); this.mode = 'play'; } },
        { label: 'Opções', action: () => HUD.openMenu(this.optionsMenu()) },
        { label: 'Modo foto', action: () => this.startPhoto() },
        { label: 'Chamar amigos (online)', action: () => { HUD.clearMenus(); this.mode = 'play'; this.openRoom(); } },
        { label: 'Salvar e sair', action: () => this.saveAndQuit() },
        { label: 'Desistir da expedição', action: () => HUD.openMenu(this.confirmMenu('DESISTIR?', ['A EXPEDIÇÃO ACABA E NÃO FICA SALVA'], 'Desistir', () => { Save.clear(); this.toTitle(); })) },
      ],
      back: () => { HUD.clearMenus(); this.mode = 'play'; },
    });
  },
  // pausa online: o jogo segue rodando por trás (o anfitrião não congela os amigos)
  openCoopPause() {
    const host = Net.role === 'host';
    HUD.openMenu({
      title: 'SALA ' + Net.code, subtitle: [Net.summary()], top: 112, width: 220, dim: 0.3,
      items: [
        { label: 'Continuar', action: () => { HUD.clearMenus(); this.mode = 'play'; } },
        { label: 'Opções', action: () => HUD.openMenu(this.optionsMenu()) },
        host ? { label: 'Salvar e sair', action: () => this.saveAndQuit() } : { label: 'Sair da sala', action: () => this.toTitle() },
      ],
      back: () => { HUD.clearMenus(); this.mode = 'play'; },
    });
  },
  openDeath() {
    this.mode = 'dead';
    tocarSom('fim');
    HUD.clearMenus();
    const s = this.stats;
    if (Net.role) {
      const host = Net.role === 'host';
      HUD.openMenu({
        title: 'FIM DA EXPEDIÇÃO', titleColor: '#e7b0a6', top: 156, width: 236, dim: 0.5, lockT: 0.8,
        subtitle: [this.deathReason, host ? 'DIAS: ' + this.day() + '   ILHAS: ' + s.islands + '   CRIATURAS: ' + s.kills : 'O ANFITRIÃO PODE COMEÇAR OUTRA'],
        items: host ? [
          { label: 'Nova expedição com os amigos', action: () => this.restartCoop() },
          { label: 'Fechar a sala e voltar', action: () => this.toTitle() },
        ] : [{ label: 'Sair da sala', action: () => this.toTitle() }],
      });
      return;
    }
    HUD.openMenu({
      title: 'FIM DA EXPEDIÇÃO', titleColor: '#e7b0a6', top: 156, width: 210, dim: 0.5, lockT: 0.8,
      subtitle: [this.deathReason, 'DIAS: ' + this.day() + '   ILHAS: ' + s.islands + '   CRIATURAS: ' + s.kills],
      items: [
        { label: 'Nova expedição', action: () => this.startNew() },
        { label: 'Voltar ao menu', action: () => this.toTitle() },
      ],
    });
  },
  toTitle() {
    Net.close();
    if (Settings.data.px !== PX) { reloadWithPx(Settings.data.px); return; }   // nova densidade de pixels
    HUD.clearMenus();
    this.setupTitle();
  },
  setupTitle() {
    WORLD_SEED = 1337;
    World.reset();
    Particles.list.length = 0; this.rain.length = 0; this.gulls.length = 0;
    this.player = makePlayer();
    this.boat = makeBoat();
    Naufrago.reset();
    // na tela de título não sorteia (o sorteio "a cada expedição" acontece em Nova expedição)
    applyRace(this.player);
    const s = this.findStart();
    Object.assign(this.boat, { x: s.x, y: s.y, ang: s.ang });
    this.seatPlayer();
    this.time = 0; this.tod = 0.262;
    this.wState = 0; this.wTimer = 1e9;
    Object.assign(this.weather, { cloud: 0.25, rain: 0, storm: 0, fog: 0, flash: 0 });
    this.windAng0 = 0.5; this.windSpd = 14;
    this.updateWeather(0);
    this.mode = 'title';
    this.titleMenu();
  },
  toggleFullscreen() {
    try {
      if (document.fullscreenElement) document.exitFullscreen();
      else document.documentElement.requestFullscreen().catch(() => HUD.toast('Tela cheia indisponível aqui', 'Abra o arquivo direto no navegador'));
    } catch (e) { HUD.toast('Tela cheia indisponível aqui', ''); }
  },

  // ---------- quadro para o renderizador ----------
  buildFrame() {
    const p = this.player, b = this.boat;
    let cx = this.cam.x, cy = this.cam.y;
    if (this.shakeT > 0) {
      const k = this.shakeT / this.shakeDur * this.shakeA;
      cx += (Math.random() - 0.5) * 2 * k; cy += (Math.random() - 0.5) * 2 * k;
    }
    this.renderCam.x = cx; this.renderCam.y = cy;
    const deep = Gfx.on('noite');
    const env = this.env = Renderer.computeEnv(this.tod, this.weather, { moon: deep ? this.moonLight() : 1, deep });
    // relíquia Olho da Matriarca: enxerga no escuro (a noite fica mais clara)
    if (env.night > 0 && Inv.d && Inv.hasRelic('matriarca')) { env.amb = env.amb.map(v => v + 0.05 * env.night); env.moonCol = env.moonCol.map(v => v * 2); }
    // luz aproximada para partículas "acesas" (poeira, respingo, chuva)
    const sunUp = Math.max(env.sunL[2], 0);
    this.lit = [0, 1, 2].map(i => env.sunCol[i] * sunUp * 0.85 + env.sky[i] * 0.9 + env.amb[i] + env.moonCol[i] * 0.5 + this.weather.flash * 0.8);

    const ground = [], canopies = [], top = [], casters = [], lights = [];
    this.vents.length = 0;
    const x0 = cx - RW / 2 - 40, x1 = cx + RW / 2 + 40, y0 = cy - RH / 2 - 40, y1 = cy + RH / 2 + 60;
    const inView = (x, y) => x > x0 && x < x1 && y > y0 && y < y1;
    this.inViewFn = inView;
    const night = env.night;
    const t = this.time;
    const plants = Gfx.on('plantas');

    // objetos das ilhas
    const isles = World.islandsAround(cx, cy, []);
    for (const st of isles) {
      const I = st.isl;
      if (I.cx + I.r * 1.5 < x0 || I.cx - I.r * 1.5 > x1 || I.cy + I.r * 1.5 < y0 || I.cy - I.r * 1.5 > y1) continue;
      for (const pr of st.props) {
        if (pr.gone || !inView(pr.x, pr.y)) continue;
        const def = pr.def;
        if (def.canopy) {
          ground.push({ k: pr.y, def: Sprites.get('trunk', def.trunk), x: pr.x, y: pr.y, z: pr.z });
          // copa balança com o vento
          const sway = Math.sin(t * 1.3 + pr.seed * 20) * 0.02 * (1 + this.weather.storm * 2);
          canopies.push({ def: Sprites.get(pr.kind, pr.v), x: pr.x, y: pr.y, z: pr.z, rot: pr.rot + sway, canopy: true });
        } else if (plants && pr.lx != null && (pr.kind === 'shrub' || pr.kind === 'fern' || pr.kind === 'glowshroom')) {
          // planta que reage: deita para o lado empurrado e gira um pouco
          ground.push({ k: pr.y - (def.r || 0) * 0.5, def: Sprites.get(pr.kind, pr.v), x: pr.x + pr.lx * 1.6, y: pr.y + pr.ly * 1.2, z: pr.z, rot: pr.rot + pr.lx * 0.22 - pr.ly * 0.12, flip: pr.flip });
        } else {
          // o píer fica rente à água: vai antes de tudo (barco e gente passam por cima)
          ground.push({ k: pr.under ? -1e9 : pr.y - (def.r || 0) * 0.5, def: Sprites.get(pr.kind, pr.v), x: pr.x, y: pr.y, z: pr.z, rot: pr.rot, flip: pr.flip });
        }
        if (def.light) {
          const L = def.light;
          let a = 1;
          if (L.night) a = smoothstep(0.15, 0.7, night);
          if (L.flicker) a = 0.8 + 0.25 * vnoise(t * 6 + pr.seed * 50, 0, 9);
          if (a > 0.02) lights.push({ x: pr.x, y: pr.y, z: pr.z + L.z, r: L.r, c: L.c.map(v => v * a), shadow: !!L.flicker, pri: L.flicker ? 1 : 0 });
        }
        if (pr.kind === 'vent') this.vents.push(pr);
      }
      for (const f of st.fruits) {
        if (!inView(f.x, f.y) || World.collected.has(f.id)) continue;
        const pop = f.pop > 0 ? Math.sin(f.pop / 0.35 * Math.PI) * 6 : 0;
        const spr = { k: f.y, def: Sprites.get('fruit', f.v), x: f.x, y: f.y - pop, z: f.z + pop, emissive: 1 };
        if (Settings.data.realce && !p.aboard && !p.dead && Math.hypot(f.x - p.x, f.y - p.y) < 52) this.outline(ground, spr, t);
        ground.push(spr);
      }
    }

    // inimigos
    for (const e of this.activeEnemies) {
      if (!inView(e.x, e.y)) continue;
      const fade = e.dead ? Math.max(0, 1 - e.deadT / 0.6) : 1;
      if (fade <= 0) continue;
      const tell = e.state === 'tell';
      const jx = tell ? (Math.random() - 0.5) * 2.5 : 0;
      if (e.kind === 'crawler') {
        const moving = !e.frozen && (e.state === 'chase' || e.state === 'lunge' || e.state === 'wander');
        const fr = moving ? Math.floor(e.anim * (e.state === 'lunge' ? 20 : 9)) % 2 : 0;
        // no aviso ele empina e pisca em branco, para dar tempo de esquivar
        const tp = tell ? clamp(1 - e.t / (e.tellDur || 0.65), 0, 1) : 0;
        const rear = tell ? 1 + tp * 2 : 0;
        const blinkW = tell ? (Settings.data.semClaroes ? 0.3 : Math.floor(e.t * 14) % 2 === 0 ? 0.55 : 0) : 0;
        ground.push({ k: e.y, def: Sprites.get('crawler' + e.biome, fr), x: e.x + jx, y: e.y - rear, z: e.z + rear, rot: e.ang, flash: e.flash > 0 ? 1 : blinkW, alpha: fade * (e.ghostA == null ? 1 : 0.15 + 0.7 * e.ghostA), emissive: tell ? 5 : 1, tint: e === Click.hover ? HOVER_TINT : (e.ghostA != null ? GHOST_TINT : null) });
      } else {
        const bob = Math.sin(e.anim * 3 + e.bob) * 1.5;
        const fr = Math.floor(e.anim * 8) % 3;
        const swell = tell ? 1.6 : e.state === 'lunge' ? 1.4 : 1;
        ground.push({ k: e.y, def: Sprites.get('ember', fr), x: e.x + jx, y: e.y - 6 + bob, z: e.z + 6, flash: e.flash > 0 ? 1 : 0, alpha: fade, emissive: swell, tint: e === Click.hover ? HOVER_TINT : null });
        casters.push({ x: e.x, y: e.y, rx: 3, ry: 2, ground: e.z + 5, h: 9 });
        lights.push({ x: e.x, y: e.y - 6, z: e.z + 12, r: 78 * swell * fade, c: [1.9 * swell, 0.75 * swell, 0.16], shadow: true, pri: 2 });
      }
    }

    // mar: recifes, boias, garrafas, mercantes, boia de pesca; masmorras, chefes e o resto das etapas novas
    Mar.emit(this, ground, top, casters, lights, inView);
    Mundo2.emit(this, ground, top, casters, lights, inView);

    // barco, náufrago e vela (o barco novo do estaleiro é maior)
    const bob = Math.sin(t * 1.4) * 0.025 * this.waveAmp + (b.roll || 0) * 0.15;
    const tier = Inv.lv('novos'), hx = Math.cos(b.ang), hy = Math.sin(b.ang);
    if (!b.sunk && inView(b.x, b.y)) {
      const bs = { k: b.y - 30, def: Sprites.get(['boat', 'saveiro', 'escuna'][tier]), x: b.x, y: b.y, z: 0, rot: b.ang + bob };
      // figura de proa na ponta
      if (Inv.d.figura > 0) { const bw = [23, 27, 37][tier]; ground.push({ k: b.y - 29, def: Sprites.get('figura', Inv.d.figura - 1), x: b.x + hx * bw, y: b.y + hy * bw, z: 1.5, rot: b.ang }); }
      if (Settings.data.realce && this.prompt === 'EMBARCAR' && this.mode === 'play') this.outline(ground, bs, t);
      ground.push(bs);
      const nightLamp = night > 0.25 || this.weather.storm > 0.6;
      if (nightLamp) lights.push({ x: b.x - Math.cos(b.ang) * 22, y: b.y - Math.sin(b.ang) * 22, z: 9, r: 95, c: [1.5, 1.0, 0.55], shadow: true, pri: 3 });
    }
    // náufrago (corpo, lanterna, lenço, cabelo); morto no barco afundando ele some aos poucos
    this.lanternPos = null;
    if (!(p.dead && p.aboard && p.deadT > 1.2)) {
      const n0 = ground.length;
      Naufrago.emit(p, b, ground, lights, casters, t);
      if (p.dead && p.aboard) for (let i = n0; i < ground.length; i++) ground[i].alpha = Math.max(0, 1 - p.deadT / 1.2);
      for (let i = n0; i < ground.length; i++) { const q = ground[i]; if (q.def && q.def.name === 'lantern' && q.emissive) { this.lanternPos = { x: q.x, y: q.y + 3.6, z: q.z + 4 }; break; } }
    }
    if (Net.role) for (const pl of Net.players.values()) if (pl.placed && !pl.away && inView(pl.x, pl.y)) Naufrago.emit(pl, b, ground, lights, casters, t);
    if (!b.sunk && inView(b.x, b.y) && b.sail > 0.06) {
      const side = b.boom >= 0 ? 1 : -1;
      // vela colorida (estaleiro) e inclinada para o lado quando o barco aderna
      const vc = Inv.d.vela ? VELA_CORES[Inv.d.vela][1] : null, tint = vc ? [vc[0] / 0.945, vc[1] / 0.918, vc[2] / 0.859] : null;
      const lean = (b.roll || 0) * 30;
      for (const m of [[0.5], [0], [10, -12]][tier]) {
        ground.push({ k: b.y - 28, def: Sprites.get('sail', b.sail > 0.55 ? 1 : 0), x: b.x + hx * m - hy * lean, y: b.y + hy * m + hx * lean, z: 0, rot: b.ang + bob + Math.PI / 2 + b.boom, flip: side > 0, tint });   // a barriga da vela fica para o lado de sotavento
      }
    }
    // bandeira no alto do mastro, para onde o vento sopra
    if (!b.sunk && inView(b.x, b.y) && Inv.d.bandeira > 0) {
      const m = [0.5, 0, 10][tier];
      ground.push({ k: b.y - 27, def: Sprites.get('bandeira', Inv.d.bandeira - 1), x: b.x + hx * m, y: b.y + hy * m, z: 30, rot: Math.atan2(this.wind.y, this.wind.x) + Math.sin(t * 9) * 0.08 });
    }
    for (const g of this.gulls) {
      if (!inView(g.x, g.y)) continue;
      top.push({ def: Sprites.get('gull', Math.floor(g.ph * 5) % 2), x: g.x, y: g.y - g.z * 0.3, z: g.z, rot: g.ang - Math.PI / 2 });
    }
    for (const l of this.flashLights) {
      // relâmpago: sobe rápido e cai devagar (sem clarões: sobe e desce suave)
      const u = l.t / l.life, k = l.shadow ? (Settings.data.semClaroes ? Math.sin(Math.min(1, u) * Math.PI) : Math.min(1, u * 12) * (1 - u)) : 1 - u;
      lights.push({ x: l.x, y: l.y, z: l.z, r: l.r, c: l.c.map(v => v * k), shadow: !!l.shadow, pri: l.shadow ? 6 : 4 });
    }
    const parts = [];
    Vida.emit(this, ground, top, casters, parts);

    ground.sort((a, b2) => a.k - b2.k);
    const sprites = ground.concat(canopies, top);
    const canopyFrom = ground.length, canopyTo = ground.length + canopies.length;

    // luzes: as mais importantes e mais perto da câmera; sombra só nas principais
    for (const l of lights) l.d = Math.hypot(l.x - cx, l.y - cy) - l.pri * 60;
    lights.sort((a, b2) => a.d - b2.d);
    const L = lights.slice(0, 24);
    const gfx = this.gfxFrame();
    let ns = 0;
    for (const l of L) { if (l.shadow && ns < gfx.ptShadows) ns++; else l.shadow = false; }

    // partículas (fogo e fumaça mudam de cor e de tamanho com o tempo)
    const lit = this.lit;
    for (const q of Particles.list) {
      if (!inView(q.x, q.y)) continue;
      const u = q.t / q.life;
      let a = q.c[3];
      let r = q.c[0], g = q.c[1], bl = q.c[2], w = q.w, h = q.h;
      if (q.c2) { r += (q.c2[0] - r) * u; g += (q.c2[1] - g) * u; bl += (q.c2[2] - bl) * u; a += (q.c2[3] - a) * u; }
      else if (q.fade !== false) a *= 1 - u;
      if (q.w2 != null) { w += (q.w2 - w) * u; h += (q.h2 - h) * u; }
      if (q.blink) a *= 0.5 + 0.5 * Math.sin((q.t + q.x) * 6);
      if (q.lit) { r = Math.pow(r, 2.2) * lit[0]; g = Math.pow(g, 2.2) * lit[1]; bl = Math.pow(bl, 2.2) * lit[2]; }
      parts.push({ x: q.x, y: q.y - q.z, w, h, c: [r, g, bl, a], add: q.add });
    }
    const rl = [Math.pow(0.62, 2.2) * lit[0], Math.pow(0.68, 2.2) * lit[1], Math.pow(0.78, 2.2) * lit[2]];
    const rw = 1 / PX;   // em 960x540 a gota fica com 1 pixel de largura
    const rainK = [0.3, 0.5, 0.75, 1, 1][Gfx.lv('clima')];
    for (let i = 0; i < this.rain.length; i++) {
      if (rainK < 1 && (i % 4) >= rainK * 4) continue;
      const d = this.rain[i];
      parts.push({ x: d.x, y: d.y - d.z, w: rw, h: 4, c: [rl[0], rl[1], rl[2], 0.35 + this.weather.storm * 0.15] });
    }

    // morte em câmera lenta: a cor some e a câmera chega perto do náufrago
    let death = 0, zoom = 1;
    if (p.dead && (this.mode === 'play' || this.mode === 'dead')) {
      const k = smoothstep(0, 1.3, p.deadT);
      death = 0.82 * k; zoom = 1 + 0.22 * k;
    }
    const W = this.weather;
    const F = {
      cam: { x: cx, y: cy }, simCam: { x: this.cam.x, y: this.cam.y }, focus: { x: p.x, y: p.y - 6 }, time: this.time,
      env: { computed: this.env, tod: this.tod, weather: W, wind: this.wind, waveAmp: this.waveAmp, wet: W.wet || 0, fogLow: W.fogLow || 0, lowCloud: W.lowCloud || 0, heatDunas: W.heatDunas || 0 },
      sprites, canopyFrom, canopyTo, casters, lights: L, particles: parts, splats: this.splats, decals: Naufrago.decals(),
      gfx, image: this.imageFrame(death), disturb: this.disturbers || [],
      zoom, zoomAt: zoom > 1 ? { x: p.x, y: p.y - 10 } : null,
    };
    return F;
  },
  // contorno claro em volta do que dá para pegar ou usar (4 cópias brancas 1 pixel para os lados, embaixo do original)
  outline(list, spr, t) {
    const o = 1 / PX, a = 0.55 + 0.35 * Math.sin(t * 5);
    for (const [dx, dy] of [[o, 0], [-o, 0], [0, o], [0, -o]]) list.push(Object.assign({}, spr, { k: spr.k - 0.001, x: spr.x + dx, y: spr.y + dy, flash: 1, alpha: a, emissive: 0, tint: null }));
  },
  // lua com fases (8 dias de ciclo): cheia ilumina a noite, nova deixa tudo escuro longe da lanterna
  moonPhase() { return ((this.day() + 3) % 8) / 8; },
  moonLight() { const ph = this.moonPhase(); return 0.12 + 0.88 * (0.5 - 0.5 * Math.cos(ph * Math.PI * 2)); },
  // o que os grupos e efeitos do menu (menos o ajuste automático) pedem neste quadro
  gfxFrame() {
    const lv = g => Gfx.lv(g), on = k => Gfx.on(k), d = Settings.data;
    return {
      sunSteps: [0, 12, 24, 40, 56][lv('sombras')], ao: lv('sombras') >= 2, moonSh: lv('sombras') >= 3,
      soft: on('macias') ? (lv('sombras') >= 4 ? 2 : 1) : 0,
      ptShadows: [0, 0, 3, 6, 8][lv('luzes')], gi: lv('luzes') >= 2,
      waterQ: lv('agua'), ondas: on('ondas'), ceu: on('ceu'),
      reflQ: on('reflexo') ? lv('reflexos') : 0, rim: on('contorno'),
      puddle: on('chuva'), stars: on('noite'), fogQ: Math.min(2, lv('neblina')),
      raysK: on('raios') ? (lv('luzes') >= 4 ? 1.15 : 1) : 0,
      lowCloud: on('nuvens'), heat: on('calor'),
      tilt: on('hd2d') ? d.maquete / 100 : 0,
      bloomK: lv('pos') >= 1 ? d.bloom / 50 : 0, vignette: lv('pos') >= 2 ? d.vinheta / 50 : 0, grain: lv('pos') >= 2 ? d.grao / 100 : 0,
      detail: on('ilhas'), plants: on('plantas'),
    };
  },
  imageFrame(death) {
    const d = Settings.data;
    return {
      color: d.cor <= 50 ? d.cor / 50 : 1 + (d.cor - 50) / 50 * 0.7,
      contrast: 0.7 + d.contraste / 100 * 0.6,
      gamma: Math.pow(2, (50 - d.brilho) / 50 * 0.8),
      filter: this.photo ? this.photo.filter : d.filtro,
      dalt: d.daltonico, daltK: d.daltForca / 100, daltM: d.daltonico ? daltMatrixGL(d.daltonico) : null,
      death, calib: this.calibrating,
    };
  },
};
