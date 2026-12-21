// ============================================================
// INVENTÁRIO, MELHORIAS, REGISTRO E CONQUISTAS
// Inv: o que a expedição tem (morre = perde tudo, regra do Enio).
// Registro: só lembrança entre expedições (conquistas, bestiário,
// diário, curiosidades, peixes e recordes). Não dá poder nenhum.
// ============================================================
const MAT_NAMES = { madeira: 'Madeira', metal: 'Metal', lona: 'Lona', corda: 'Corda', obsidiana: 'Obsidiana', sal: 'Cristal de sal' };
const TESOURO_DEF = { perola: ['Pérola', 30], moeda: ['Moeda antiga', 45], idolo: ['Ídolo', 140], coral: ['Coral vermelho', 60] };
// peixes: [id, nome, valor, comida, onde (raso/fundo/noite/biomas), raridade 0..1]
const PEIXE_DEF = [
  ['sardinha', 'Sardinha', 4, 10, 'raso', 0.0], ['tainha', 'Tainha', 7, 14, 'raso', 0.15], ['robalo', 'Robalo', 14, 20, 'raso', 0.35],
  ['cavala', 'Cavala', 10, 16, 'fundo', 0.1], ['atum', 'Atum', 26, 30, 'fundo', 0.5], ['dourado', 'Dourado', 34, 26, 'fundo', 0.6],
  ['lula', 'Lula', 18, 16, 'noite', 0.3], ['peixe_lua', 'Peixe-lua', 60, 24, 'noite', 0.8], ['baiacu', 'Baiacu', 22, 4, 'raso', 0.55],
  ['garoupa', 'Garoupa', 40, 34, 'fundo', 0.7], ['agulha', 'Peixe-agulha', 16, 10, 'raso', 0.45], ['enguia_azul', 'Enguia azul', 80, 20, 'noite', 0.92],
];
const PEIXE = {}; for (const f of PEIXE_DEF) PEIXE[f[0]] = { id: f[0], n: f[1], v: f[2], food: f[3], onde: f[4], rar: f[5] };
// plantas (sem elas a melhoria não pode ser feita): achadas em masmorras e naufrágios
const PLANTA_NAMES = {
  vela_latina: 'Planta da vela latina', quilha: 'Planta da quilha funda', casco_metal: 'Planta do casco de metal',
  canhoes: 'Planta dos canhões', radio: 'Planta do rádio', saveiro: 'Planta do saveiro', escuna: 'Planta da escuna',
  roupa_fundo: 'Planta da roupa de fundo', garrafa: 'Planta da garrafa de ar',
};
const PLANTA_IDS = Object.keys(PLANTA_NAMES);
// 11 linhas de melhoria do barco (as escolhas do Enio). Cada nível: custo e o que faz.
// custo: { conchas, madeira, metal, lona, corda, obsidiana, planta }
const UPGRADES = [
  { id: 'casco', n: 'Casco reforçado', lv: [
    { c: { conchas: 40, madeira: 8 }, d: 'Casco de madeira grossa: 150 de vida.' },
    { c: { conchas: 120, madeira: 6, metal: 4 }, d: 'Madeira com ferro: 220 de vida e bate melhor.' },
    { c: { conchas: 300, metal: 10, planta: 'casco_metal' }, d: 'Casco de metal: 320 de vida e recife arranha menos.' }] },
  { id: 'velas', n: 'Velas melhores', lv: [
    { c: { conchas: 50, lona: 6, corda: 3 }, d: 'Lona nova: 15% mais rápido.' },
    { c: { conchas: 160, lona: 8, corda: 6, planta: 'vela_latina' }, d: 'Vela latina: 25% mais rápido e navega mais perto do vento.' }] },
  { id: 'quilha', n: 'Quilha e leme', lv: [
    { c: { conchas: 60, madeira: 6, metal: 2 }, d: 'Curvas 25% mais fechadas e menos deriva.' },
    { c: { conchas: 150, madeira: 4, metal: 6, planta: 'quilha' }, d: 'Quilha funda: curvas 50% mais fechadas, quase sem deriva.' }] },
  { id: 'porao', n: 'Porão maior', lv: [
    { c: { conchas: 40, madeira: 10 }, d: 'Cabem 60 itens no porão.' },
    { c: { conchas: 120, madeira: 12, corda: 4 }, d: 'Cabem 100 itens.' },
    { c: { conchas: 260, madeira: 10, metal: 6 }, d: 'Cabem 160 itens.' }] },
  { id: 'arpao', n: 'Arpão de proa', lv: [
    { c: { conchas: 80, madeira: 4, metal: 4, corda: 4 }, d: 'Posto de arpão na proa: atira em criaturas do mar.' },
    { c: { conchas: 200, metal: 8, corda: 4 }, d: 'Ponta de ferro: dano dobrado, puxa mais forte.' }] },
  { id: 'canhoes', n: 'Canhões laterais', lv: [
    { c: { conchas: 220, metal: 10, madeira: 6, planta: 'canhoes' }, d: 'Um canhão de cada lado. Balas no mercado.' },
    { c: { conchas: 380, metal: 14 }, d: 'Dois de cada lado e recarga mais rápida.' }] },
  { id: 'lanterna', n: 'Lanterna de proa', lv: [
    { c: { conchas: 50, metal: 2, sal: 2 }, d: 'Luz forte na proa à noite. Águas-vivas vêm atrás, polvos fogem.' },
    { c: { conchas: 140, metal: 4, sal: 6 }, d: 'Facho longo que mostra recifes no escuro.' }] },
  { id: 'luneta', n: 'Luneta e rádio', lv: [
    { c: { conchas: 70, metal: 3, sal: 2 }, d: 'Luneta: a carta marca ilhas duas vezes mais longe.' },
    { c: { conchas: 200, metal: 6, sal: 4, planta: 'radio' }, d: 'Rádio: portos e masmorras perto aparecem na carta.' }] },
  { id: 'rede', n: 'Rede de pesca', lv: [
    { c: { conchas: 45, corda: 6 }, d: 'Pega peixe sozinha enquanto o barco anda.' },
    { c: { conchas: 120, corda: 10, lona: 2 }, d: 'Rede grande: pega o dobro.' }] },
  { id: 'novos', n: 'Barcos novos', lv: [
    { c: { conchas: 260, madeira: 20, lona: 8, corda: 6, planta: 'saveiro' }, d: 'Saveiro: maior, mais rápido, 3 lugares e mais casco.' },
    { c: { conchas: 600, madeira: 30, metal: 12, lona: 12, corda: 10, planta: 'escuna' }, d: 'Escuna: dois mastros, convés grande, 4 lugares.' }] },
  { id: 'visual', n: 'Visual do barco', lv: [
    { c: { conchas: 20 }, d: 'Libera cor da vela, bandeira e figura de proa (só aparência).' }] },
];
const UPG = {}; for (const u of UPGRADES) UPG[u.id] = u;
const VELA_CORES = [['Branca', [0.92, 0.89, 0.8]], ['Vermelha', [0.72, 0.2, 0.16]], ['Azul', [0.2, 0.34, 0.62]], ['Preta', [0.16, 0.15, 0.15]], ['Verde', [0.22, 0.48, 0.28]], ['Dourada', [0.86, 0.66, 0.24]]];
const BANDEIRAS = ['Nenhuma', 'Âncora', 'Caveira', 'Sol', 'Estrela'];
const FIGURAS = ['Nenhuma', 'Sereia', 'Dragão', 'Coruja'];
// equipamento de mergulho (Casa do mergulho, no porto)
const MERGULHO = [
  { id: 'mascara', n: 'Máscara', lv: [{ c: { conchas: 40 }, d: 'Enxerga mais longe no fundo.' }, { c: { conchas: 140, sal: 3 }, d: 'Máscara de cristal: enxerga ainda mais no escuro.' }] },
  { id: 'nadadeiras', n: 'Nadadeiras', lv: [{ c: { conchas: 50, lona: 2 }, d: 'Nada 30% mais rápido.' }, { c: { conchas: 150, lona: 4, corda: 2 }, d: 'Nada 60% mais rápido.' }] },
  { id: 'garrafa', n: 'Garrafa de ar', lv: [{ c: { conchas: 70, metal: 3 }, d: 'Fôlego de 45 segundos.' }, { c: { conchas: 160, metal: 6 }, d: 'Fôlego de 80 segundos.' }, { c: { conchas: 320, metal: 8, planta: 'garrafa' }, d: 'Fôlego de 2 minutos.' }] },
  { id: 'roupa', n: 'Roupa de mergulho', lv: [{ c: { conchas: 80, lona: 4 }, d: 'Desce até 120 m.' }, { c: { conchas: 200, lona: 6, metal: 4 }, d: 'Desce até 220 m.' }, { c: { conchas: 420, metal: 10, planta: 'roupa_fundo' }, d: 'Desce até 400 m (o fundo da lula).' }] },
];
const MERG = {}; for (const u of MERGULHO) MERG[u.id] = u;
const TOOL_NAMES = { lanterna: 'Lanterna', gancho: 'Gancho', bombas: 'Bombas', pa: 'Pá', arco: 'Arco' };
const TOOL_ORDER = ['lanterna', 'bombas', 'arco', 'gancho', 'pa'];
// relíquias dos 8 chefes: cada uma é uma melhoria única que não se compra
const RELIQUIAS = {
  engolidor: ['Dente do Engolidor', 'Espada +1 de dano.'],
  zelador: ['Núcleo do Zelador', 'O rádio do barco mostra tudo perto, sem precisar de planta.'],
  matriarca: ['Olho da Matriarca', 'Enxerga no escuro: a noite fica mais clara para você.'],
  coroa: ['Coroa de Coral', 'Fôlego dobrado debaixo d\'água.'],
  esporos: ['Esporo-mãe', 'Cura meio coração a cada 40 segundos.'],
  brasa: ['Brasa Eterna', 'Fogo não pega no barco e você não queima.'],
  capitao: ['Bússola Sem Rosto', 'Neblina não esconde recifes e o barco anda 10% mais.'],
  kraken: ['Tinta do Kraken', 'Casco +60 e o arpão puxa com força de kraken.'],
};
const RELIQUIA_IDS = Object.keys(RELIQUIAS);

const Inv = {
  d: null,
  fresh() {
    return {
      conchas: 15, mat: { madeira: 4, metal: 0, lona: 0, corda: 2, obsidiana: 0, sal: 0 },
      tes: { perola: 0, moeda: 0, idolo: 0, coral: 0 }, peixes: {}, plantas: [], reliquias: [],
      tools: ['lanterna'], tool: 'lanterna', bombas: 0, flechas: 0, balas: 0, chaves: 0,
      up: {}, merg: {}, vela: 0, bandeira: 0, figura: 0, espada: 0, cascoForja: 0, fragCor: 0,
      mapas: [],          // mapas do tesouro: { x, y, isl, dug }
      contratos: [],      // contratos aceitos
      km: 0, secretas: 0, ondas: 0, masmorras: [], chefes: [], estufa: false, radio: [], olhoAberto: false, zerou: false,
    };
  },
  reset() { this.d = this.fresh(); },
  restore(o) {
    this.d = this.fresh();
    if (!o || typeof o !== 'object') return;
    const d = this.d;
    for (const k in d) if (o[k] !== undefined) {
      if (d[k] && typeof d[k] === 'object' && !Array.isArray(d[k])) d[k] = Object.assign(d[k], o[k]);
      else d[k] = o[k];
    }
  },
  snapshot() { return JSON.parse(JSON.stringify(this.d)); },
  lv(id) { return this.d.up[id] || 0; },
  mlv(id) { return this.d.merg[id] || 0; },
  has(tool) { return this.d.tools.indexOf(tool) >= 0; },
  hasRelic(id) { return this.d.reliquias.indexOf(id) >= 0; },
  // porão: materiais + peixes + tesouros contam espaço
  cap() { return [40, 60, 100, 160][this.lv('porao')]; },
  used() {
    const d = this.d; let n = 0;
    for (const k in d.mat) n += d.mat[k];
    for (const k in d.peixes) n += d.peixes[k];
    for (const k in d.tes) n += d.tes[k];
    return n;
  },
  room(n) { return this.used() + (n || 1) <= this.cap(); },
  // adiciona com aviso; devolve quantos couberam
  add(kind, id, n, x, y) {
    const d = this.d; n = n || 1;
    if (kind === 'conchas') { d.conchas += n; this.say('+' + n + ' CONCHAS', x, y, '#f0d68a'); tocarSom('moeda'); return n; }
    const free = Math.max(0, this.cap() - this.used());
    const k = Math.min(n, free);
    if (k <= 0) { HUD.toast('Porão cheio', 'Venda no porto ou melhore o porão'); tocarSom('nada'); return 0; }
    if (kind === 'mat') d.mat[id] = (d.mat[id] || 0) + k;
    else if (kind === 'tes') d.tes[id] = (d.tes[id] || 0) + k;
    else if (kind === 'peixe') { d.peixes[id] = (d.peixes[id] || 0) + k; Registro.peixe(id); }
    const nm = kind === 'mat' ? MAT_NAMES[id] : kind === 'tes' ? TESOURO_DEF[id][0] : PEIXE[id].n;
    this.say('+' + k + ' ' + nm.toUpperCase(), x, y, kind === 'tes' ? '#f0d68a' : '#cfe3ea');
    tocarSom('pegar');
    if (Net.role === 'guest') Net.invSend && Net.invSend(kind, id, k);
    return k;
  },
  say(txt, x, y, c) { if (x != null) HUD.popup(txt, x, y, c); },
  // custo: dá para pagar?
  missing(c) {
    const d = this.d, out = [];
    if (!c) return out;
    for (const k in c) {
      if (k === 'conchas') { if (d.conchas < c[k]) out.push((c[k] - d.conchas) + ' conchas'); }
      else if (k === 'planta') { if (d.plantas.indexOf(c[k]) < 0) out.push(PLANTA_NAMES[c[k]]); }
      else if ((d.mat[k] || 0) < c[k]) out.push((c[k] - (d.mat[k] || 0)) + ' ' + MAT_NAMES[k].toLowerCase());
    }
    return out;
  },
  pay(c) {
    if (this.missing(c).length) return false;
    const d = this.d;
    for (const k in c) { if (k === 'conchas') d.conchas -= c[k]; else if (k !== 'planta') d.mat[k] -= c[k]; }
    return true;
  },
  costText(c) {
    const parts = [];
    for (const k in c) {
      if (k === 'conchas') parts.push(c[k] + ' conchas');
      else if (k === 'planta') parts.push('planta');
      else parts.push(c[k] + ' ' + MAT_NAMES[k].toLowerCase());
    }
    return parts.join(', ');
  },
  // valores do barco que as melhorias mudam
  hullMax() { return [100, 150, 220, 320][this.lv('casco')] + (this.hasRelic('kraken') ? 60 : 0) + this.d.cascoForja * 30 + [0, 40, 90][this.lv('novos')]; },
  speedK() { return [1, 1.15, 1.25][this.lv('velas')] * [1, 1.08, 1.14][this.lv('novos')] * (this.hasRelic('capitao') ? 1.1 : 1); },
  upwind() { return this.lv('velas') >= 2 ? 30 : 38; },
  turnK() { return [1, 1.25, 1.5][this.lv('quilha')] * [1, 0.95, 0.88][this.lv('novos')]; },
  leewayK() { return [1, 0.6, 0.25][this.lv('quilha')]; },
  swordDmg() { return 1 + this.d.espada + (this.hasRelic('engolidor') ? 1 : 0); },
  breathMax() { return [20, 45, 80, 120][this.mlv('garrafa')] * (this.hasRelic('coroa') ? 2 : 1); },
  depthMax() { return [60, 120, 220, 400][this.mlv('roupa')]; },
  swimK() { return [1, 1.3, 1.6][this.mlv('nadadeiras')]; },
  seeK() { return [1, 1.35, 1.7][this.mlv('mascara')]; },
  seats() { return [2, 3, 4][this.lv('novos')]; },
  addTool(t) {
    const d = this.d;
    if (d.tools.indexOf(t) >= 0) return false;
    d.tools.push(t);
    if (t === 'bombas') d.bombas += 5;
    if (t === 'arco') d.flechas += 15;
    return true;
  },
  cycleTool() {
    const d = this.d, list = TOOL_ORDER.filter(t => d.tools.indexOf(t) >= 0);
    if (list.length < 2) return;
    d.tool = list[(list.indexOf(d.tool) + 1) % list.length];
    tocarSom('menu_mover');
  },
  fishTotal() { let n = 0; for (const k in this.d.peixes) n += this.d.peixes[k]; return n; },
};

// ---------- registro entre expedições (só lembrança) ----------
const CONQUISTAS = [
  ['terra', 'Terra à vista', 'Pisar na primeira ilha.'],
  ['lobo', 'Lobo do mar', 'Navegar 10 km numa expedição.'],
  ['masmorra', 'Primeira masmorra', 'Concluir uma masmorra.'],
  ['engolidor', 'Engolido não', 'Vencer O Engolidor.'],
  ['estufa', 'Sobrevivente', 'Cultivar mantimentos na estufa da Ilha Vermelha.'],
  ['zelador', 'Desligado', 'Vencer o Zelador da Estação.'],
  ['matriarca', 'Olho no escuro', 'Vencer A Matriarca.'],
  ['coroa', 'Maré alta', 'Vencer a Coroa de Coral.'],
  ['esporos', 'Não pisque', 'Vencer a Mãe dos Esporos.'],
  ['brasa', 'Sangue frio', 'Vencer o Coração de Brasa.'],
  ['capitao', 'Sem rosto', 'Vencer o Capitão Sem Rosto.'],
  ['kraken', 'Lenda das profundezas', 'Vencer o Kraken.'],
  ['surfista', 'Surfista', 'Sobreviver a 5 ondas colossais no Recife das Ondas.'],
  ['pes', 'Pés leves', 'Atravessar as Dunas Vivas sem atrair a criatura.'],
  ['arqueologo', 'Arqueólogo', 'Achar 10 salas secretas.'],
  ['carteiro', 'Carteiro', 'Juntar as 20 garrafas.'],
  ['olho', 'O Olho do Mar', 'Vencer o Kraken ancião.', true],
  ['ninguem', 'Ninguém fica para trás', 'Levantar um amigo caído no coop.'],
  ['tripulacao', 'Tripulação completa', 'Jogar uma expedição com 4 jogadores.'],
  ['deriva', 'À deriva', 'Sobreviver 60 minutos numa expedição.'],
];
const Registro = {
  d: null,
  key: STORAGE_PREFIX + 'registro',
  fresh() { return { v: 1, conq: {}, best: { km: 0, dias: 0, chefes: 0, zerou: 0, expedicoes: 0 }, bich: {}, diario: [], curio: [], peixes: {}, secretas: 0, garrafas: [] }; },
  load() {
    this.d = this.fresh();
    try {
      const raw = localStorage.getItem(this.key);
      if (raw) { const o = JSON.parse(raw); if (o && o.v === 1) { for (const k in this.d) if (o[k] !== undefined) this.d[k] = typeof this.d[k] === 'object' && !Array.isArray(this.d[k]) ? Object.assign(this.d[k], o[k]) : o[k]; } }
    } catch (e) { HUD && HUD.toast && setTimeout(() => HUD.toast('Registro corrompido', 'Começou um registro novo'), 1500); }
  },
  save() { try { localStorage.setItem(this.key, JSON.stringify(this.d)); } catch (e) { } },
  unlock(id) {
    if (!this.d) this.load();
    if (this.d.conq[id]) return false;
    const c = CONQUISTAS.find(x => x[0] === id);
    if (!c) return false;
    this.d.conq[id] = Date.now();
    this.save();
    HUD.achievement(c[1]);
    tocarSom('conquista');
    return true;
  },
  count() { return Object.keys(this.d.conq).length; },
  // bestiário: criatura vista (1) e vencida (2)
  bicho(id, level) {
    const cur = this.d.bich[id] || 0;
    if (level > cur) {
      this.d.bich[id] = level; this.save();
      if (cur === 0 && BESTIARIO[id]) HUD.toast('Bestiário: ' + BESTIARIO[id][0], 'Página nova (Tab, aba Coleção)');
    }
  },
  peixe(id) { if (!this.d.peixes[id]) { this.d.peixes[id] = 1; this.save(); } else this.d.peixes[id]++; },
  diario(n) { if (this.d.diario.indexOf(n) < 0) { this.d.diario.push(n); this.save(); if (this.d.diario.length >= 20) this.unlock('carteiro'); return true; } return false; },
  curio(n) { if (this.d.curio.indexOf(n) < 0) { this.d.curio.push(n); this.save(); return true; } return false; },
  secreta() { this.d.secretas++; this.save(); if (this.d.secretas >= 10) this.unlock('arqueologo'); },
  best(k, v) { if (v > (this.d.best[k] || 0)) { this.d.best[k] = v; this.save(); } },
};
// bestiário: nome, ponto fraco
const BESTIARIO = {
  crawler: ['Rastejador', 'Avisa empinando: esquive para o lado e corte nas costas.'],
  ember: ['Brasa viva', 'Fica longe e cospe fogo. Chegue perto depois do bote.'],
  verme: ['Verme das dunas', 'Caça pelo barulho dos passos. Ande devagar ou fique na pedra.'],
  drone: ['Drone da estação', 'Mira um laser antes de atirar. Saia da linha vermelha.'],
  afogado: ['Afogado', 'Lento fora d\'água. Na maré alta fica rápido.'],
  caranguejo: ['Caranguejo de coral', 'Casco duro na frente. Acerte de lado.'],
  esporado: ['Esporado', 'Só anda quando ninguém olha e no escuro. Ilumine com a lanterna.'],
  fantasma: ['Marujo fantasma', 'Some e volta na névoa. Acerte quando aparecer inteiro.'],
  fera: ['Fera da mata', 'Rosna antes de pular. A lanterna faz ela recuar.'],
  tubarao: ['Tubarão', 'Ronda antes de atacar. Sangue na água chama mais.'],
  polvo: ['Polvo', 'Solta tinta que cega e agarra. Aperte o ataque para soltar.'],
  enguia: ['Enguia elétrica', 'Mora nas grutas e dá choque em volta. Ataque depois da descarga.'],
  agua_viva: ['Água-viva luminosa', 'Queima quem encosta. Passe por fora.'],
  cachalote: ['Cachalote', 'Gigante calmo. Só ataca se provocado. Caça lulas no fundo.'],
  golfinho: ['Golfinho', 'Amigo. Acompanha o barco.'],
  cardume: ['Cardume', 'Mil peixes juntos. Bom sinal de pesca.'],
  engolidor: ['O Engolidor', 'Bomba na areia faz ele subir tonto.'],
  zelador: ['Zelador da Estação', 'Puxe os 3 cabos com o gancho (ou segurando E) para abrir o núcleo.'],
  matriarca: ['A Matriarca', 'Aparece pelo brilho dos olhos. Golpeie quando ela avança.'],
  coroa: ['Coroa de Coral', 'Flechas nos cristais da coroa (ou espada quando ela abaixa). A maré sobe a cada cristal.'],
  mae_esporos: ['Mãe dos Esporos', 'Só se mexe no escuro. Lanterna nela abre o ponto fraco.'],
  brasa_chefe: ['Coração de Brasa', 'Bata quando ele esfria e fica cinza.'],
  capitao: ['Capitão Sem Rosto', 'Some e volta no convés do navio-fantasma. Acerte quando aparecer inteiro.'],
  kraken: ['Kraken', 'Corte os tentáculos que agarram o casco. Arpão no olho.'],
  lula: ['Lula gigante', 'Fuja da tinta. Arpão quando ela abre os braços.'],
  ancião: ['Kraken ancião', 'O redemoinho puxa o barco. Velas contra, arpão no olho.'],
};
