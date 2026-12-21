// ============================================================
// NÁUFRAGO: personagem desenhado a partir de um esqueleto 3D
// Um boneco de juntas (quadril, joelhos, ombros, cotovelos, cabeça) é
// posado em cada quadro, girado para 5 direções (as outras 3 são
// espelhadas) e desenhado pixel por pixel com relevo, para a luz
// dinâmica sombrear cada parte do corpo separadamente.
// Unidades = unidades do mundo; cada uma vira PX x PX pixels.
// ============================================================

const CH = {
  kD: 0.32,   // quanto um ponto mais perto da câmera desce na tela (vista 3/4 de cima)
  YAW: [0, 45, 90, 135, 180].map(d => d * Math.PI / 180),   // frente, diagonal, lado, diagonal de costas, costas
  skins: [0xf3d3b5, 0xe2b28c, 0xc99066, 0xa56d48, 0x7b4e32, 0x553222],
  skinNames: ['Muito clara', 'Clara', 'Morena clara', 'Morena', 'Escura', 'Muito escura'],
  hairs: [0x1b1513, 0x3a2516, 0x6b4325, 0xa77a40, 0xd8b469, 0x8e3a17, 0x8f8b86, 0xe6e0d2],
  hairNames: ['Preto', 'Castanho escuro', 'Castanho', 'Loiro escuro', 'Loiro', 'Ruivo', 'Grisalho', 'Branco'],
  cloth: [0xe8e0cc, 0xd8cfb4, 0x3d5a86, 0x2b3550, 0x8d2f2a, 0xb3332a, 0x4f6b3a, 0x2f4024, 0x6b4527, 0x3c3a46, 0x8d8a86, 0x2a2a2e, 0xd9a03a, 0x6a8fa8],
  clothNames: ['Creme', 'Linho', 'Azul', 'Azul-marinho', 'Vinho', 'Vermelho', 'Verde', 'Verde-escuro', 'Marrom', 'Grafite', 'Cinza', 'Preto', 'Mostarda', 'Azul-claro'],
  hairStyles: ['Curto', 'Rabo de cavalo', 'Cacheado', 'Raspado', 'Coque', 'Careca'],
  beards: ['Sem barba', 'Por fazer', 'Cheia'],
  hats: ['Sem chapéu', 'Chapéu de palha', 'Gorro de marinheiro', 'Capuz', 'Bandana'],
  shirts: ['Manga dobrada', 'Listrada', 'Regata'],
  vests: ['Sem colete', 'Com colete'],
  pantsKinds: ['Calça', 'Bermuda'],
  bootKinds: ['Botas', 'Descalço'],
  // os 4 visuais prontos (os mesmos da etapa 1, agora com todas as partes)
  presets: [
    { skin: 2, hair: 0, hairC: 1, beard: 1, hat: 0, hatC: 8, shirt: 0, shirtC: 1, vest: 1, vestC: 8, pants: 0, pantsC: 9, boots: 0, scarfC: 5 },
    { skin: 0, hair: 1, hairC: 4, beard: 0, hat: 2, hatC: 3, shirt: 1, shirtC: 2, vest: 0, vestC: 8, pants: 0, pantsC: 0, boots: 0, scarfC: 0 },
    { skin: 4, hair: 2, hairC: 0, beard: 0, hat: 0, hatC: 8, shirt: 0, shirtC: 6, vest: 1, vestC: 7, pants: 1, pantsC: 8, boots: 0, scarfC: 12 },
    { skin: 3, hair: 4, hairC: 5, beard: 2, hat: 3, hatC: 10, shirt: 2, shirtC: 10, vest: 0, vestC: 9, pants: 0, pantsC: 9, boots: 1, scarfC: 13 },
  ],
  // animações: quadros por direção e tamanho da tela de desenho (unidades) com o ponto do pé
  ANIMS: {
    idle: { n: 4, w: 28, h: 34, px: 14 }, blink: { n: 1, w: 28, h: 34, px: 14 }, tired: { n: 2, w: 28, h: 34, px: 14 },
    walk: { n: 8, w: 28, h: 34, px: 14 }, hurt: { n: 1, w: 28, h: 34, px: 14 },
    atk0: { n: 3, w: 40, h: 36, px: 20 }, atk1: { n: 3, w: 40, h: 36, px: 20 }, atk2: { n: 3, w: 40, h: 40, px: 20 },
    dodge: { n: 4, w: 44, h: 32, px: 22 }, death: { n: 4, w: 48, h: 32, px: 12 },
    helm: { n: 3, w: 26, h: 28, px: 13 }, sail: { n: 2, w: 26, h: 30, px: 13 }, row: { n: 4, w: 34, h: 28, px: 17 },
  },
};
CH.ANIM_ORDER = Object.keys(CH.ANIMS);

// ---------- raças ----------
// Todas usam o mesmo esqueleto e a mesma roupa; muda o corpo (pele, cabeça, peças extras),
// uma vantagem e um ponto fraco. "skins" são 6 tons por raça (o índice "skin" do visual).
// hair/beard/hat: se a raça usa cabelo, barba e chapéu (sem eles, o criador apaga a opção).
// Não mude a ordem: o save guarda o número da raça (novas raças entram no fim).
CH.races = [
  { id: 'humano', name: 'Humano', skins: CH.skins, skinNames: CH.skinNames, hair: true, beard: true, hat: true,
    good: ['Equilibrado'], bad: ['Sem ponto fraco'] },
  { id: 'esqueleto', name: 'Esqueleto', skinLabel: 'Osso', skins: [0xe6dcc2, 0xf1ead6, 0xd9c792, 0xbab6ac, 0x958569, 0x55504a],
    skinNames: ['Osso', 'Marfim', 'Amarelado', 'Cinza', 'Envelhecido', 'Queimado'], hat: true, thin: true,
    good: ['Fome cai na metade'], bad: ['Só 2 corações'] },
  { id: 'goblin', name: 'Goblin', skins: [0x93b25c, 0x739c40, 0x5a7d3b, 0x7f8c3c, 0x41613b, 0x6e7c52],
    skinNames: ['Verde-claro', 'Verde', 'Musgo', 'Oliva', 'Verde-escuro', 'Pântano'], hair: true, beard: true, hat: true, scale: 0.86, headK: [1.2, 1.18, 1.16],
    good: ['12% mais rápido e', 'esquiva volta logo'], bad: ['Braço curto: golpe', 'alcança 25% menos'] },
  { id: 'tubarao', name: 'Tubarão', skinLabel: 'Couro', skins: [0x7f91a3, 0x8e9398, 0x5d7083, 0x7a7f68, 0x4a5561, 0xa89c86],
    skinNames: ['Azul-cinza', 'Cinza', 'Azul-aço', 'Tigre', 'Grafite', 'Areia'], hat: true, head: [2.9, 3.6, 3.25],
    good: ['Água rasa: anda normal', 'e bate mais forte'], bad: ['Fome 40% maior em terra'] },
  { id: 'alado', name: 'Alado', skins: CH.skins, skinNames: CH.skinNames, hair: true, beard: true, hat: true, wings: true,
    good: ['Esquiva plana 60% longe'], bad: ['Chuva: 20% mais lento'] },
  { id: 'polvo', name: 'Polvo', skins: [0xc4563f, 0x9c4a6c, 0xd9836a, 0x7a5c9e, 0x4f7c8c, 0xc7a07a],
    skinNames: ['Vermelho', 'Vinho', 'Coral', 'Roxo', 'Azul-petróleo', 'Areia'],
    good: ['Combo 25% mais rápido'], bad: ['Golpes empurram o dobro'] },
  { id: 'cogumelo', name: 'Gente-cogumelo', skinLabel: 'Cogumelo', skins: [0xb8352b, 0x8b5a35, 0xd6a03c, 0x5a6fa8, 0x7b4b8b, 0xe6ddc8],
    skinNames: ['Vermelho', 'Marrom', 'Amarelo', 'Azul', 'Roxo', 'Branco'], head: [3.0, 3.05, 3.1],
    good: ['Luz própria no escuro'], bad: ['Fome 50% maior em', 'Dunas e Vulcânica'] },
  { id: 'brasa', name: 'Filho da brasa', skins: [0x2b2521, 0x3b2a24, 0x1d1c23, 0x4a3b31, 0x262b31, 0x3d2119],
    skinNames: ['Carvão', 'Brasa viva', 'Obsidiana', 'Cinzas', 'Chama azul', 'Rubra'],
    glow: [[2.6, 1.05, 0.25], [2.8, 0.6, 0.15], [1.7, 0.6, 2.4], [2.6, 1.9, 0.6], [0.5, 1.3, 2.9], [2.9, 0.35, 0.2]],
    good: ['Imune à lava'], bad: ['Água rasa: meio coração', 'a cada 3 segundos'] },
  { id: 'sapo', name: 'Sapo', skins: [0x6b9b3b, 0x4f7b2f, 0x8ca34b, 0x7b6b3b, 0x3e6b6b, 0xc8752b],
    skinNames: ['Verde', 'Folha', 'Limão', 'Marrom', 'Azul-pântano', 'Laranja'], hat: true, head: [3.75, 3.35, 2.65],
    good: ['Língua pega fruta longe'], bad: ['Noite: 20% mais lento'] },
  { id: 'automato', name: 'Autômato', skinLabel: 'Metal', skins: [0xb38b3f, 0xb0653b, 0x8b8d91, 0x6b7b91, 0x8b6b3b, 0x8b4b2b],
    skinNames: ['Latão', 'Cobre', 'Ferro', 'Aço azul', 'Bronze', 'Ferrugem'], hat: true, head: [2.85, 2.7, 3.2],
    eyes: [[2.6, 1.6, 0.4], [2.6, 1.3, 0.4], [0.5, 1.9, 2.8], [0.5, 1.9, 2.8], [2.6, 1.6, 0.4], [2.8, 0.6, 0.3]],
    good: ['Escudo de 1 golpe', 'a cada 12 segundos'], bad: ['Molhado: 25% mais lento'] },
  { id: 'gato', name: 'Gato marinheiro', skinLabel: 'Pelo', skins: [0xd88b3c, 0x2b2725, 0xebe5d9, 0x8b8b8d, 0x8b6b4b, 0xe0cdb1],
    skinNames: ['Laranja', 'Preto', 'Branco', 'Cinza', 'Malhado', 'Siamês'], hat: true, head: [3.35, 3.2, 3.2],
    good: ['Sete vidas: volta 1 vez', 'por expedição'], bad: ['Água rasa: 40% mais lento'] },
];
function raceOf(st) { return CH.races[(st && st.race) | 0] || CH.races[0]; }
// troca de raça: se as cores de pele mudam (humano -> sapo), começa pela cor que marca a raça
function setRace(st, r) { const before = raceOf(st).skins; st.race = r; if (raceOf(st).skins !== before) st.skin = 0; }
// sorteio: qualquer raça menos a atual
function otherRace(cur) { const n = CH.races.length; return (cur + 1 + Math.floor(Math.random() * (n - 1))) % n; }
// rabo do gato parado em pé (para trás e para cima, ponta virando): pontos [atrás, acima] a partir da raiz
const CAT_TAIL = [[0, 0], [1.1, 0.6], [2.0, 1.5], [2.6, 2.6], [2.9, 3.8], [2.9, 5.0], [2.6, 6.1]];
// o que vale de verdade no desenho: raça sem cabelo fica careca, sem barba e (se for o caso) sem chapéu
function effStyle(st) {
  const R = raceOf(st), o = Object.assign({}, st);
  if (!R.hair) o.hair = 5;
  if (!R.beard) o.beard = 0;
  if (!R.hat) o.hat = 0;
  return o;
}
// quantas opções cada parte tem (validar o que veio salvo e sortear)
CH.LIMITS = { skin: CH.skins.length, hair: CH.hairStyles.length, hairC: CH.hairs.length, beard: CH.beards.length, hat: CH.hats.length, hatC: CH.cloth.length, shirt: CH.shirts.length, shirtC: CH.cloth.length, vest: CH.vests.length, vestC: CH.cloth.length, pants: CH.pantsKinds.length, pantsC: CH.cloth.length, boots: CH.bootKinds.length, scarfC: CH.cloth.length, race: CH.races.length, raceMode: 2 };
CH.DEFAULTS = Object.assign({ race: 0, raceMode: 0 }, CH.presets[0]);

// ---------- matemática 3D mínima ----------
const V3 = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, k) => [a[0] * k, a[1] * k, a[2] * k],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  len: a => Math.hypot(a[0], a[1], a[2]),
  norm: a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  lerp: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t],
  rx: (v, a) => { const c = Math.cos(a), s = Math.sin(a); return [v[0], v[1] * c - v[2] * s, v[1] * s + v[2] * c]; },   // inclina para a frente (+y desce)
  rz: (v, a) => { const c = Math.cos(a), s = Math.sin(a); return [v[0] * c - v[1] * s, v[0] * s + v[1] * c, v[2]]; },   // gira (+: ombro direito à frente)
  ry: (v, a) => { const c = Math.cos(a), s = Math.sin(a); return [v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c]; },
};
// dois ossos (coxa e canela, braço e antebraço): acha o cotovelo/joelho
function ik2(S, T, l1, l2, pole) {
  const d = V3.sub(T, S);
  let L = V3.len(d);
  const dn = L > 1e-6 ? V3.mul(d, 1 / L) : [0, 0, -1];
  L = Math.max(Math.abs(l1 - l2) + 0.01, Math.min(l1 + l2 - 0.01, L));
  const a = (l1 * l1 - l2 * l2 + L * L) / (2 * L);
  const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  let pv = V3.sub(pole, V3.mul(dn, V3.dot(pole, dn)));
  pv = V3.len(pv) < 1e-5 ? [0, 1, 0] : V3.norm(pv);
  return { mid: V3.add(S, V3.add(V3.mul(dn, a), V3.mul(pv, h))), end: V3.add(S, V3.mul(dn, L)) };
}

// medidas do corpo
const RIG = { hip: 12.3, hipW: 1.75, thigh: 5.6, shin: 5.9, ankle: 0.9, spine: 8.2, shW: 3.5, shH: 7.3, upper: 4.3, fore: 4.0, neck: 1.2, head: [3.2, 3.3, 3.45] };

// ---------- poses ----------
// cada pose diz onde ficam a bacia, os pés e as mãos (cinemática inversa faz o resto)
function poseFor(anim, f, R) {
  const P = {
    root: [0, 0, 0], lean: 0.05, twist: 0, bend: 0, head: [0, 0], breathe: 0,
    footL: [-1.9, 0.25, RIG.ankle], footR: [1.9, -0.05, RIG.ankle],
    handL: [-RIG.shW - 0.55, 0.35, 12.3], handR: [RIG.shW + 0.45, 0.7, 12.5],
    sword: { dir: [0.12, 0.5, -0.86] }, smear: null, eyes: 0, mouth: 0,
    tuck: 0, spin: 0, fall: 0, seat: false, oars: false, look: 0,
    sway: 0, glide: 0,   // sway: balanço do rabo e dos tentáculos; glide: abertura das asas (alado)
  };
  const TAU = Math.PI * 2;
  if (anim === 'idle' || anim === 'blink') {
    const ph = (anim === 'blink' ? 0 : f / 4) * TAU, s = Math.sin(ph);
    P.root[2] = -0.12 + 0.12 * s; P.breathe = 0.035 * s; P.sway = 0.35 * s;
    P.handL[2] += 0.18 * s; P.handR[2] += 0.18 * s; P.handL[1] += 0.12 * s;
    if (anim === 'blink') P.eyes = 1;
  } else if (anim === 'tired') {
    const s = f ? 1 : -1;
    P.lean = 0.3; P.head = [0.22, 0]; P.root[2] = -0.9; P.breathe = 0.06 * s; P.eyes = 2; P.mouth = 1;
    P.footL = [-2.3, 0.6, RIG.ankle]; P.footR = [2.3, 0.2, RIG.ankle];
    P.handL = [-2.6, 3.0, 9.4 + 0.25 * s]; P.handR = [2.7, 3.2, 9.6 + 0.25 * s];
    P.sword = { dir: [0.2, 0.25, -0.95] };
  } else if (anim === 'walk') {
    const ph = f / 8 * TAU, s = Math.sin(ph), c = Math.cos(ph);
    P.root[2] = -0.4 * Math.abs(s) + 0.05;
    P.lean = 0.1; P.twist = 0.1 * s; P.sway = 1.0 * c;
    P.footL = [-1.75, 2.7 * s, RIG.ankle + 1.5 * Math.max(0, c)];
    P.footR = [1.75, -2.7 * s, RIG.ankle + 1.5 * Math.max(0, -c)];
    P.handL = [-RIG.shW - 0.5, 0.4 - 2.3 * s, 12.6 + 0.6 * Math.max(0, -s)];
    P.handR = [RIG.shW + 0.4, 0.8 + 1.4 * s, 12.8 + 0.4 * Math.max(0, s)];
    P.sword = { dir: V3.norm([0.12, 0.5 + 0.25 * s, -0.86]) };
  } else if (anim === 'hurt') {
    P.lean = -0.28; P.head = [-0.22, 0.15]; P.root = [0, -0.6, -0.5]; P.eyes = 3; P.mouth = 2;
    P.handL = [-RIG.shW - 1.8, -0.6, 15.2]; P.handR = [RIG.shW + 1.9, -0.2, 15.8];
    P.footL = [-2.1, 0.9, RIG.ankle]; P.footR = [2.0, -1.0, RIG.ankle];
    P.sword = { dir: V3.norm([0.6, -0.2, 0.5]) };
  } else if (anim === 'atk0' || anim === 'atk1' || anim === 'atk2') {
    // 3 golpes: de direita para esquerda, revés, e de cima para baixo. Quadros: preparo, golpe (com rastro), seguimento
    const K = {
      atk0: [
        { hand: [3.9, -0.8, 17.6], dir: [0.5, -0.62, 0.6], twist: -0.55, lean: 0.0 },
        { hand: [0.6, 5.2, 15.4], dir: [-0.78, 0.62, 0.02], twist: 0.3, lean: 0.16 },
        { hand: [-2.6, 3.3, 14.4], dir: [-0.82, -0.25, -0.5], twist: 0.6, lean: 0.12 },
      ],
      atk1: [
        { hand: [-2.2, 2.2, 17.2], dir: [-0.68, -0.35, 0.64], twist: 0.6, lean: 0.05 },
        { hand: [1.6, 5.3, 15.4], dir: [0.8, 0.58, 0.06], twist: -0.15, lean: 0.16 },
        { hand: [4.3, 1.8, 14.0], dir: [0.74, -0.38, -0.55], twist: -0.55, lean: 0.1 },
      ],
      atk2: [
        { hand: [1.0, -0.6, 26.0], dir: [0.0, -0.62, 0.78], twist: -0.1, lean: -0.14, both: true },
        { hand: [0.8, 5.6, 14.4], dir: [0.0, 0.86, -0.5], twist: 0.05, lean: 0.3, both: true, crouch: -0.8 },
        { hand: [0.6, 4.6, 9.8], dir: [0.0, 0.42, -0.9], twist: 0.05, lean: 0.4, both: true, crouch: -1.4 },
      ],
    }[anim];
    const k = K[f];
    P.handR = k.hand.slice(); P.sword = { dir: V3.norm(k.dir) }; P.twist = k.twist; P.lean = k.lean;
    P.root[2] = k.crouch || 0;
    P.footL = [-2.2, 1.6, RIG.ankle]; P.footR = [2.0, -1.4, RIG.ankle];
    if (anim === 'atk2') { P.footL = [-2.0, 2.2, RIG.ankle]; P.footR = [2.1, -1.6, RIG.ankle]; }
    P.handL = k.both ? V3.add(k.hand, [-0.9, -0.5, -0.4]) : [-RIG.shW - 1.0, -0.4 - 1.2 * (f === 1 ? 1 : 0), 13.2];
    P.mouth = f === 1 ? 2 : 0;
    if (f === 1) {
      // rastro: posições da ponta da espada entre o preparo e o golpe
      const a = K[0], b = K[1], tr = [];
      for (let i = 0; i <= 10; i++) {
        const t = i / 10;
        tr.push({ hand: V3.lerp(a.hand, b.hand, t), dir: V3.norm(V3.lerp(a.dir, b.dir, t)), twist: a.twist + (b.twist - a.twist) * t });
      }
      P.smear = tr;
    }
  } else if (anim === 'dodge' && R && R.wings) {
    // alado: em vez de rolar, plana com as asas abertas, corpo deitado para a frente e pernas para trás
    const q = [0.5, 1, 1, 0.45][f];                 // quanto o corpo deita no ar
    P.glide = [0.55, 1.0, 1.0, 0.6][f];
    P.lean = -0.6 - 0.55 * q; P.root[2] = [0.3, 1.2, 1.4, 0.5][f]; P.sword = 'sheath'; P.head = [0.5 * q, 0];
    P.handL = [-RIG.shW - 1.0, -3.0 * q, 13.0]; P.handR = [RIG.shW + 1.0, -3.0 * q, 13.0];
    P.footL = [-1.4, -1.5 - 7.5 * q, RIG.ankle + 1.5 + 8.0 * q]; P.footR = [1.4, -2.0 - 7.6 * q, RIG.ankle + 2.0 + 8.6 * q];
  } else if (anim === 'dodge') {
    // rolamento: o corpo vira uma bola e gira para a frente
    P.tuck = 1; P.spin = [0.35, 1.9, 3.6, 5.3][f];
    P.root[2] = -3.0;   // a bola encosta no chão (não flutua acima da sombra)
    P.eyes = 1;
  } else if (anim === 'death') {
    P.eyes = f >= 2 ? 1 : 3; P.mouth = f < 2 ? 2 : 0;
    P.root[2] = [-1.6, -2.4, -2.6, -2.6][f]; P.lean = [0.3, 0.2, 0.1, 0.0][f]; P.head = [0.35, 0];
    P.fall = [0.0, 0.38, 0.78, 1.0][f];
    P.handL = [-RIG.shW - 1.2, 1.2, 11.0]; P.handR = [RIG.shW + 1.4, 1.6, 10.6];
    P.footL = [-2.0, 1.2, RIG.ankle]; P.footR = [1.6, -0.8, RIG.ankle];
    P.sword = f >= 1 ? null : { dir: [0.4, 0.4, -0.82] };
  } else if (anim === 'helm' || anim === 'sail' || anim === 'row') {
    // sentado no banco de trás: bacia baixa, pernas para a frente
    P.seat = true; P.root[2] = 4.2 - RIG.hip; P.lean = 0.04; P.sword = 'sheath';
    P.footL = [-1.9, 5.0, RIG.ankle]; P.footR = [1.9, 4.6, RIG.ankle];
    if (anim === 'helm') {
      const sx = [0, -1.5, 1.5][f];
      P.handR = [RIG.shW + 0.4 + sx * 0.6, 1.4 + Math.abs(sx) * 0.3, 7.6];
      P.handL = [-1.9, 3.8, 6.2]; P.twist = -sx * 0.12; P.head = [0, sx * 0.15];
    } else if (anim === 'sail') {
      const s = f ? 1 : -1;
      P.handL = [-0.9, 3.6 + 1.2 * s, 11.6 + 1.0 * s]; P.handR = [1.1, 3.6 - 1.2 * s, 11.6 - 1.0 * s];
      P.lean = 0.12 - 0.1 * s;
    } else {
      const k = [[4.6, 9.6, 0.36], [2.6, 10.2, 0.1], [0.6, 10.8, -0.16], [2.8, 11.6, 0.14]][f];
      P.handL = [-3.9, k[0], k[1]]; P.handR = [3.9, k[0], k[1]]; P.lean = k[2]; P.oars = true;
    }
  }
  return P;
}

// ---------- montagem do esqueleto (pose -> juntas em 3D local) ----------
// tamanho da cabeça de cada raça (goblin cabeçudo, sapo achatado, tubarão comprido...)
function raceHead(R) {
  if (R && R.head) return R.head;
  if (R && R.headK) return [RIG.head[0] * R.headK[0], RIG.head[1] * R.headK[1], RIG.head[2] * R.headK[2]];
  return RIG.head;
}
function buildSkeleton(P, R) {
  const J = {};
  const root = V3.add([0, 0, RIG.hip], P.root);
  J.pelvis = root;
  const tor = v => V3.rz(V3.rx(v, P.lean), P.twist);   // inclinação e giro do tronco
  J.neck = V3.add(root, tor([0, 0, RIG.spine]));
  J.chest = V3.add(root, tor([0, 0, RIG.spine * 0.66]));
  J.shL = V3.add(root, tor([-RIG.shW, 0, RIG.shH])); J.shR = V3.add(root, tor([RIG.shW, 0, RIG.shH]));
  const hd = v => V3.rz(V3.rx(V3.rz(V3.rx(v, P.head[0]), P.head[1]), P.lean), P.twist);
  J.headC = V3.add(J.neck, hd([0, 0.15, RIG.neck + 2.25 + (raceHead(R)[2] - RIG.head[2])]));
  J.headYaw = P.twist + P.head[1]; J.headPitch = P.lean + P.head[0];
  J.hipL = V3.add(root, [-RIG.hipW, 0, -0.35]); J.hipR = V3.add(root, [RIG.hipW, 0, -0.35]);
  const legPole = [0, 1, 0.15];
  let r = ik2(J.hipL, P.footL, RIG.thigh, RIG.shin, legPole); J.kneeL = r.mid; J.ankL = r.end;
  r = ik2(J.hipR, P.footR, RIG.thigh, RIG.shin, legPole); J.kneeR = r.mid; J.ankR = r.end;
  const armPoleL = V3.norm([-0.5, -0.7, -0.4]), armPoleR = V3.norm([0.5, -0.7, -0.4]);
  r = ik2(J.shL, P.handL, RIG.upper, RIG.fore, armPoleL); J.elbL = r.mid; J.wrL = r.end;
  r = ik2(J.shR, P.handR, RIG.upper, RIG.fore, armPoleR); J.elbR = r.mid; J.wrR = r.end;
  J.toeL = V3.add(J.ankL, [0, 2.5, -0.55]); J.toeR = V3.add(J.ankR, [0, 2.5, -0.55]);
  J.tor = tor;
  return J;
}

// ---------- desenho de um quadro ----------
// estilo -> cores prontas
function charColors(st, R) {
  R = R || raceOf(st);
  const skin = hex(R.skins[st.skin] != null ? R.skins[st.skin] : R.skins[0]);
  const C = {
    skin, hair: hex(CH.hairs[st.hairC]), shirt: hex(CH.cloth[st.shirtC]),
    vest: hex(CH.cloth[st.vestC]), pants: hex(CH.cloth[st.pantsC]), scarf: hex(CH.cloth[st.scarfC]), hat: hex(CH.cloth[st.hatC]),
    boot: hex(0x4a3221), belt: hex(0x3b2a1c), buckle: hex(0xc9a45a), steel: [0.8, 0.83, 0.88], brass: hex(0xb38a3e),
    grip: hex(0x3a2418), pack: hex(0x7d6b4a), packDark: hex(0x5e4f36), roll: hex(0x8b4b3a), straw: hex(0xd8bb72),
    eye: [0.09, 0.07, 0.07], white: [0.93, 0.9, 0.86], lip: mixc(skin, [0.45, 0.16, 0.14], 0.38),
  };
  const bright = c => mulc(c, 1 / Math.max(c[0], c[1], c[2]));
  switch (R.id) {
    case 'goblin': C.white = [0.92, 0.84, 0.42]; C.eye = [0.24, 0.06, 0.04]; C.lip = mulc(skin, 0.58); break;
    case 'tubarao': C.belly = [0.9, 0.9, 0.86]; break;
    case 'sapo': C.belly = mixc(skin, [0.95, 0.9, 0.62], 0.72); break;
    case 'gato': C.belly = st.skin === 1 ? [0.93, 0.92, 0.88] : st.skin === 2 ? [0.99, 0.97, 0.93] : mixc(skin, [1, 0.97, 0.92], 0.6);
      C.catEye = st.skin % 2 ? [0.86, 0.68, 0.22] : [0.5, 0.78, 0.3]; break;
    case 'cogumelo': C.cap = skin; C.skin = hex(0xe9dcc4); C.gill = [0.9, 0.83, 0.7];
      C.spot = st.skin === 5 ? [0.7, 0.58, 0.44] : [0.97, 0.95, 0.88]; C.glowC = [0.25, 0.85, 0.7]; break;
    case 'brasa': C.glow = R.glow[st.skin] || R.glow[0]; C.glow1 = bright(C.glow); break;
    case 'automato': C.eyeGlow = R.eyes[st.skin] || R.eyes[0]; C.eyeGlow1 = bright(C.eyeGlow); break;
    case 'alado': C.wing = mixc(C.hair, [0.97, 0.96, 0.93], 0.72); break;   // penas claras (anjo), puxando para a cor do cabelo
  }
  return C;
}

// opt.tail: desenha o rabo do gato parado (prévia do criador; no jogo ele é uma corrente que balança)
function drawCharFrame(st0, anim, f, di, opt) {
  const R = raceOf(st0), RID = R.id, st = effStyle(st0);
  const RS = R.scale || 1;    // goblin é menor (a cabeça cresce à parte)
  const A = CH.ANIMS[anim], K = SB.K || 1;
  const b = new SB(A.w, A.h);
  const P = poseFor(anim, f, R), J = buildSkeleton(P, R);
  const C = charColors(st, R);
  const th = CH.YAW[di], ct = Math.cos(th), sn = Math.sin(th);
  const H = A.h, cx = A.px, kD = CH.kD;
  // rolamento (gira em volta da bacia) e queda (deita para a direita da tela)
  const spinC = V3.add(J.pelvis, [0, 0, -4.2]);
  const toLocal = v => {
    if (P.tuck) { const q = V3.sub(v, spinC); return V3.add(spinC, V3.rx(q, P.spin)); }
    return v;
  };
  const fallA = P.fall * Math.PI * 0.49;
  let tuckLift = 0;   // rolando: sobe a bola do corpo até encostar no chão (calculado depois das juntas)
  const view = v0 => {
    const v = toLocal(v0);
    let X = -v[0] * ct + v[1] * sn, D = v[0] * sn + v[1] * ct, Z = v[2] + tuckLift;
    if (fallA) { const c = Math.cos(fallA), s = Math.sin(fallA); const X2 = X * c + Z * s, Z2 = -X * s + Z * c; X = X2; Z = Math.max(Z2 + P.fall * 3.0, 0.6); D -= P.fall * 1.5; }   // deitado: apoiado no chão, não enterrado
    return [X * RS, D * RS, Z * RS];
  };
  const scr = w => [cx + w[0], H - w[2] + w[1] * kD];      // unidades da tela (x, y)
  const zr = D => 12 + D;                                  // relevo (mais perto = mais alto)
  const mat = (sp, em) => ({ sp, em });
  const M = { skin: mat(0.12), cloth: mat(0.04), leather: mat(0.18), metal: mat(0.92), hair: mat(0.1), straw: mat(0.08), bone: mat(0.2), feather: mat(0.06) };
  const meta = {};

  // tuck: no rolamento os membros se dobram junto do corpo
  if (P.tuck) {
    J.kneeL = V3.add(J.pelvis, [-1.4, 4.0, 2.0]); J.kneeR = V3.add(J.pelvis, [1.4, 4.0, 2.0]);
    J.ankL = V3.add(J.pelvis, [-1.3, 1.2, -1.8]); J.ankR = V3.add(J.pelvis, [1.3, 1.2, -1.8]);
    J.toeL = V3.add(J.ankL, [0, 2.0, -0.5]); J.toeR = V3.add(J.ankR, [0, 2.0, -0.5]);
    J.neck = V3.add(J.pelvis, [0, 3.4, 5.2]); J.chest = V3.add(J.pelvis, [0, 2.0, 3.6]);
    J.shL = V3.add(J.pelvis, [-3.0, 2.8, 4.8]); J.shR = V3.add(J.pelvis, [3.0, 2.8, 4.8]);
    J.headC = V3.add(J.pelvis, [0, 5.2, 5.4]); J.headPitch = 1.1;
    J.elbL = V3.add(J.pelvis, [-3.2, 4.8, 2.6]); J.elbR = V3.add(J.pelvis, [3.2, 4.8, 2.6]);
    J.wrL = V3.add(J.pelvis, [-1.6, 5.2, 2.2]); J.wrR = V3.add(J.pelvis, [1.6, 5.2, 2.2]);
    P.sword = 'sheath';
    // a parte mais baixa da bola (com a grossura dos membros) fica na linha do pé, nada enterrado
    let mz = Infinity;
    for (const k in J) { const v = J[k]; if (Array.isArray(v) && v.length === 3 && typeof v[2] === 'number') mz = Math.min(mz, toLocal(v)[2]); }
    tuckLift = Math.max(0, 1.3 - mz);
  }

  // cápsula: esferas carimbadas ao longo de um segmento (cor por posição t e pelo pixel)
  const capsule = (a3, b3, ra, rb, colorFn, o) => {
    const A2 = view(a3), B2 = view(b3);
    const l = Math.hypot(B2[0] - A2[0], B2[1] * kD - A2[1] * kD, B2[2] - A2[2]);
    const n = Math.max(1, Math.ceil(l * K * 2));
    for (let i = 0; i <= n; i++) {
      const t = i / n, w = [A2[0] + (B2[0] - A2[0]) * t, A2[1] + (B2[1] - A2[1]) * t, A2[2] + (B2[2] - A2[2]) * t];
      const r = (ra + (rb - ra) * t) * RS, s = scr(w);
      b.ell(s[0], s[1], r, r, r, zr(w[1]), typeof colorFn === 'function' ? (x, y, d2, z, ux, uy, ix, iy) => colorFn(t, ix, iy, d2) : colorFn, o);
    }
  };
  const ball = (c3, r, color, o) => { const w = view(c3), s = scr(w); b.ell(s[0], s[1], r * RS, r * RS, r * RS, zr(w[1]), color, o); };
  // triângulo fino no espaço (barbatanas): bolinhas carimbadas sobre a área
  const tri = (a, b2, c, r, color, o) => {
    const la = Math.max(V3.len(V3.sub(b2, a)), V3.len(V3.sub(c, a)), V3.len(V3.sub(c, b2)));
    const n = Math.max(2, Math.ceil(la * K * 1.6 * RS));
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) {
      const u = i / n, v = j / n;
      ball(V3.add(a, V3.add(V3.mul(V3.sub(b2, a), u), V3.mul(V3.sub(c, a), v))), r, typeof color === 'function' ? color(u, v) : color, o);
    }
  };

  // corpo "esculpido": fatias horizontais de elipse; cor por ângulo em volta do corpo (phi) e altura (s)
  // phi: 90° = frente, 0° = lado direito, 270° = costas
  const loft = (zA, zB, centerAt, axesAt, yawAt, colorFn, o, bumpFn) => {
    const z0 = Math.min(zA, zB), z1 = Math.max(zA, zB), KR = K * RS;
    const rows = Math.ceil((z1 - z0) * KR) + 1;
    // caindo: a fatia deixa de ser uma linha de pixels e vira uma faixa inclinada (o lado do corpo
    // aponta para baixo na tela); as faixas vizinhas ficam a 1 pixel uma da outra e não deixam buraco
    const fallen = P.fall > 0.25, ex = Math.cos(fallA), ey = Math.sin(fallA), acr = 0.75 / K;
    for (let ri = 0; ri < rows; ri++) {
      const z = z0 + (ri + 0.5) / KR;
      if (z > z1) break;
      const s = (z - zA) / (zB - zA);
      const ab0 = axesAt(s); if (!ab0 || ab0[0] <= 0.02) continue;
      const ab = [ab0[0] * RS, ab0[1] * RS];
      const c3 = centerAt(s);
      const yw = yawAt(s);
      // centro e giro da fatia em vista
      const cw = view([c3[0], c3[1], z]);
      const thS = th + yw, ca = Math.cos(thS), sa = Math.sin(thS);
      const a = ab[0], bb = ab[1];
      const R = Math.hypot(a * ca, bb * sa), al = Math.atan2(bb * sa, -a * ca);
      const sy = H - cw[2] + cw[1] * kD;
      // u = posição ao longo da largura da fatia (-1..1): escolhe o lado do corpo virado para a câmera
      const plot = (ix, iy, u) => {
        const ac = Math.acos(u);
        let best = null, bd = -1e9;
        for (const ph of [al + ac, al - ac]) {
          const D = a * Math.cos(ph) * sa + bb * Math.sin(ph) * ca;
          if (D > bd) { bd = D; best = ph; }
        }
        let phi = best % (Math.PI * 2); if (phi < 0) phi += Math.PI * 2;
        const col = colorFn(phi, s, ix, iy, z);
        if (!col) return;
        const bump = bumpFn ? bumpFn(phi, s, ix, iy) : 0;
        b.px(ix, iy, zr(cw[1] + bd) + bump, col.c || col, col.o || o);
      };
      if (fallen) {
        const scx = cx + cw[0], Rr = R + 1 / K;
        for (let iy = Math.floor((sy - Rr) * K); iy <= Math.ceil((sy + Rr) * K); iy++)
          for (let ix = Math.floor((scx - Rr) * K); ix <= Math.ceil((scx + Rr) * K); ix++) {
            const dx = (ix + 0.5) / K - scx, dy = (iy + 0.5) / K - sy;
            if (Math.abs(dy * ex - dx * ey) > acr) continue;
            const u = (dx * ex + dy * ey) / R;
            if (u >= -1 && u <= 1) plot(ix, iy, u);
          }
        continue;
      }
      const iy = Math.floor(sy * K);
      for (let ix = Math.floor((cx + cw[0] - R) * K); ix <= Math.ceil((cx + cw[0] + R) * K); ix++) {
        const u = ((ix + 0.5) / K - cx - cw[0]) / R;
        if (u >= -1 && u <= 1) plot(ix, iy, u);
      }
    }
  };
  const deg = Math.PI / 180;
  const near = (phi, c, w) => { let d = Math.abs(phi - c) % (Math.PI * 2); if (d > Math.PI) d = Math.PI * 2 - d; return d < w; };
  const grainK = (ix, iy, s) => 0.94 + 0.12 * hash3(ix, iy, s);

  const yawT = s => P.twist * (P.tuck ? 0 : 1) * Math.min(1, s * 1.2);

  // pele de cada raça, pixel a pixel (osso, carvão rachado aceso, metal, pelo listrado, couro de tubarão...)
  const skinPx = (ix, iy, k, part) => {
    k = k || 1;
    switch (RID) {
      case 'esqueleto': return { c: mulc(C.skin, (0.93 + 0.12 * hash3(ix, iy, 85)) * k), o: M.bone };
      case 'brasa': {
        const n = Math.abs(vnoise(ix / K * 0.8, iy / K * 0.8, 501) - 0.5);
        if (n < 0.05) return { c: C.glow1, o: { sp: 0.1, em: mulc(C.glow, 0.8 - n * 6) } };
        return { c: mulc(C.skin, (0.85 + 0.3 * hash3(ix, iy, 85)) * k), o: { sp: 0.28 } };
      }
      case 'cogumelo':
        if (hash3(ix >> 1, iy >> 1, 502) > 0.955) return { c: [0.75, 0.95, 0.88], o: { sp: 0.2, em: mulc(C.glowC, 0.6) } };
        return { c: mulc(C.skin, grainK(ix, iy, 85) * k), o: M.skin };
      case 'automato': return { c: mulc(C.skin, (0.9 + 0.14 * vnoise(ix / K * 0.7, iy / K * 0.7, 517)) * k), o: { sp: 0.8 } };
      case 'gato': {
        let m = grainK(ix, iy, 85) * (0.9 + 0.18 * hash3(ix, iy, 518));
        if ((st.skin === 0 || st.skin === 3 || st.skin === 4) && Math.sin(iy / K * 2.3 + vnoise(ix / K * 0.6, iy / K * 0.4, 519) * 3.5) > 0.5) m *= 0.72;   // listras
        if (st.skin === 5 && (part === 'hand' || part === 'foot' || part === 'ear')) return { c: mulc(hex(0x5a4030), m * k), o: M.hair };   // siamês: pontas escuras
        return { c: mulc(C.skin, m * k), o: M.hair };
      }
      case 'tubarao': {
        let m = grainK(ix, iy, 85);
        if (st.skin === 3 && Math.sin(ix / K * 1.7 + vnoise(ix / K * 0.5, iy / K * 0.5, 520) * 3) > 0.6) m *= 0.72;   // tigre: listras
        return { c: mulc(C.skin, m * k), o: { sp: 0.3 } };
      }
      case 'sapo': {
        let m = grainK(ix, iy, 85);
        if (vnoise(ix / K * 0.75, iy / K * 0.75, 521) > 0.7) m *= 0.68;   // pintas
        return { c: mulc(C.skin, m * k), o: { sp: 0.45 } };              // pele úmida brilha
      }
      case 'polvo': return { c: mulc(C.skin, grainK(ix, iy, 85) * (0.9 + 0.2 * vnoise(ix / K * 0.6, iy / K * 0.6, 522)) * k), o: { sp: 0.32 } };
      case 'goblin': return { c: mulc(C.skin, grainK(ix, iy, 85) * (0.94 + 0.1 * vnoise(ix / K * 0.9, iy / K * 0.9, 523)) * k), o: M.skin };
      default: return { c: mulc(C.skin, grainK(ix, iy, 85) * k), o: M.skin };
    }
  };
  const skinFn = (part, k) => (t, ix, iy) => skinPx(ix, iy, k, part);
  // peito aberto da gola: costelas no esqueleto, barriga clara no tubarão, no sapo e no gato
  const chestPx = (ix, iy, z) => {
    if (RID === 'esqueleto') return Math.floor(z * 2.2) % 2 ? { c: mulc(C.skin, 0.42), o: M.bone } : skinPx(ix, iy, 1);
    if (C.belly) return { c: mulc(C.belly, grainK(ix, iy, 86)), o: M.skin };
    return skinPx(ix, iy, 1);
  };

  // ----- pernas -----
  const pantC = (t, ix, iy) => {
    // t 0 = quadril, 1 = joelho (coxa) ; dobras com ruído
    return mulc(C.pants, grainK(ix, iy, 61) * (0.92 + 0.12 * vnoise(ix / K * 1.4, iy / K * 0.6, 62)));
  };
  const bootC = (t, ix, iy) => mulc(C.boot, grainK(ix, iy, 63) * (t > 0.47 && t < 0.52 ? 0.75 : 1));
  for (const side of ['L', 'R']) {
    const hip = J['hip' + side], knee = J['knee' + side], ank = J['ank' + side], toe = J['toe' + side];
    capsule(hip, knee, 1.5, 1.25, pantC, M.cloth);
    if (R.thin && st.pants === 1) {
      // esqueleto de bermuda: barra da bermuda, canela de osso e a bota (se tiver)
      capsule(knee, V3.lerp(knee, ank, 0.1), 1.2, 1.17, pantC, M.cloth);
      ball(knee, 0.62, skinFn('leg'), M.bone);
      capsule(knee, st.boots === 0 ? V3.lerp(knee, ank, 0.5) : ank, 0.48, 0.4, skinFn('leg'), M.bone);
      if (st.boots === 0) capsule(V3.lerp(knee, ank, 0.42), ank, 1.08, 0.98, (t, ix, iy) => bootC(0.43 + t * 0.57, ix, iy), M.leather);
    } else {
      const shinC = (t, ix, iy) => {
        if (st.boots === 0 && t > 0.42) return bootC(t, ix, iy);
        if (st.pants === 1 && t > 0.08) return skinPx(ix, iy, 1, 'leg');
        return pantC(t, ix, iy);
      };
      capsule(knee, ank, 1.2, 0.98, shinC, M.cloth);
    }
    if (st.boots === 0) capsule(ank, toe, 0.98, 0.82, (t, ix, iy) => mulc(C.boot, grainK(ix, iy, 65) * (t > 0.85 ? 0.85 : 1)), M.leather);
    else if (R.thin) capsule(ank, toe, 0.45, 0.4, skinFn('foot'), M.bone);
    else {
      capsule(ank, toe, 0.98, 0.82, skinFn('foot'), M.skin);
      if (RID === 'sapo' || RID === 'gato') ball(toe, RID === 'sapo' ? 1.1 : 0.95, (x, y, d2, z, ux, uy, ix, iy) => skinPx(ix, iy, 0.95, 'foot'), M.skin);   // pé de sapo largo, pata de gato
    }
  }

  // ----- bainha da espada (quando guardada) atrás da perna esquerda -----
  const drawSheath = () => {
    const a = V3.add(J.pelvis, [-2.35, 0.6, -0.2]), c = V3.add(J.pelvis, [-2.8, -3.2, -5.6]);
    capsule(a, c, 0.55, 0.45, (t, ix, iy) => mulc(t > 0.92 ? C.brass : C.grip, grainK(ix, iy, 66)), M.leather);
    const g0 = V3.add(J.pelvis, [-2.25, 0.85, 0.15]), g1 = V3.add(J.pelvis, [-2.05, 1.7, 1.55]);
    capsule(V3.add(g0, [-0.9, 0.3, 0.2]), V3.add(g0, [0.9, -0.3, -0.2]), 0.32, 0.32, C.brass, M.metal);
    capsule(g0, g1, 0.36, 0.34, C.grip, M.leather);
    ball(V3.add(g1, [0.05, 0.25, 0.3]), 0.48, C.brass, M.metal);
  };
  if (P.sword === 'sheath') drawSheath();

  // ----- tronco (camisa, colete, cinto, alças da mochila) -----
  const torsoAxes = s => {
    // largura (lado a lado) e espessura (frente e costas) ao longo da coluna
    const prof = [[0, 2.55, 1.75], [0.22, 2.3, 1.55], [0.62, 3.05, 2.0], [0.86, 3.35, 1.8], [0.95, 2.6, 1.5], [1.0, 1.2, 1.05]];
    let i = 0; while (i < prof.length - 2 && s > prof[i + 1][0]) i++;
    const p0 = prof[i], p1 = prof[i + 1], t = clamp((s - p0[0]) / (p1[0] - p0[0]), 0, 1);
    const br = 1 + P.breathe * Math.sin(Math.PI * clamp(s * 1.1, 0, 1));
    return [(p0[1] + (p1[1] - p0[1]) * t) * br, (p0[2] + (p1[2] - p0[2]) * t) * br];
  };
  const torsoCenter = s => V3.lerp(J.pelvis, J.neck, s);
  const torsoColor = (phi, s, ix, iy, z) => {
    const front = near(phi, 90 * deg, 22 * deg);
    // calça e cinto embaixo
    if (s < 0.1) return { c: mulc(C.pants, grainK(ix, iy, 70)), o: M.cloth };
    if (s < 0.165) {
      if (near(phi, 90 * deg, 7 * deg)) return { c: C.buckle, o: M.metal };
      return { c: mulc(C.belt, grainK(ix, iy, 71)), o: M.leather };
    }
    // alças da mochila (frente) e mochila nas costas é desenhada à parte
    if (s > 0.42 && s < 0.97 && (near(phi, (90 - 34) * deg, 6.5 * deg) || near(phi, (90 + 34) * deg, 6.5 * deg))) return { c: mulc(C.packDark, grainK(ix, iy, 72)), o: M.leather };
    // regata: ombros e axilas de pele
    if (st.shirt === 2 && s > 0.8 && !near(phi, 90 * deg, 38 * deg) && !near(phi, 270 * deg, 38 * deg)) return skinPx(ix, iy, 1);
    // gola em V da camisa: pele no peito alto
    if (s > 0.9 && near(phi, 90 * deg, 16 * deg)) return chestPx(ix, iy, z);
    // colete aberto na frente
    if (st.vest && s > 0.15 && s < 0.93 && !front) {
      const seam = near(phi, 270 * deg, 2.5 * deg) || near(phi, 0, 2 * deg) || near(phi, Math.PI, 2 * deg);
      return { c: mulc(C.vest, grainK(ix, iy, 75) * (seam ? 0.78 : 1) * (0.94 + 0.1 * vnoise(phi * 3, s * 9, 76))), o: M.cloth };
    }
    let c = C.shirt;
    if (st.shirt === 1 && Math.floor(z * 1.25) % 2 === 0) c = mixc(C.shirt, [0.95, 0.94, 0.9], 0.8);   // listras
    // botões na frente
    if (st.shirt !== 2 && near(phi, 90 * deg, 3.5 * deg) && Math.floor(s * 11) % 3 === 0 && s < 0.86) c = mulc(c, 0.7);
    // dobras do tecido
    const fold = 0.9 + 0.16 * vnoise(phi * 2.4, s * 6, 77);
    return { c: mulc(c, grainK(ix, iy, 78) * fold), o: M.cloth };
  };
  if (P.tuck) {
    // bola: tronco dobrado
    capsule(V3.add(J.pelvis, [0, 0.4, 0.2]), J.neck, 2.6, 2.3, (t, ix, iy) => mulc(st.vest ? C.vest : C.shirt, grainK(ix, iy, 79)), M.cloth);
  } else {
    loft(J.pelvis[2] - 1.1, J.neck[2], s => torsoCenter(clamp(s, 0, 1)), s => torsoAxes(clamp(s, 0, 1)), yawT, torsoColor, M.cloth,
      (phi, s) => (st.vest && s > 0.15 && s < 0.93 && !near(phi, 90 * deg, 22 * deg)) ? 0.25 : 0);
    // pontas soltas da barra da camisa (ou do colete) dos dois lados da cintura: balançam com o vento no jogo
    const hl2 = view(V3.add(J.pelvis, J.tor([-2.0, -0.9, 1.0]))), hr2 = view(V3.add(J.pelvis, J.tor([2.0, -0.9, 1.0])));
    meta.hemL = [hl2[0], hl2[2] - hl2[1] * kD, hl2[1]];
    meta.hemR = [hr2[0], hr2[2] - hr2[1] * kD, hr2[1]];
  }

  // ----- mochila com saco de dormir -----
  {
    const tor = J.tor;
    const pc = V3.add(J.pelvis, tor([0, -2.75, 5.0]));
    if (P.tuck) ball(V3.add(J.pelvis, [0, -1.8, 3.4]), 2.4, C.pack, M.cloth);
    else {
      loft(pc[2] - 3.0, pc[2] + 3.0, () => pc, s => { const q = Math.abs(s * 2 - 1); const k = Math.pow(Math.max(0, 1 - Math.pow(q, 4)), 0.25); return [2.45 * k, 1.35 * k]; }, s => P.twist,
        (phi, s, ix, iy) => {
          let c = s > 0.62 ? C.packDark : C.pack;                       // aba de cima
          if (near(phi, 270 * deg, 4 * deg) && s < 0.62) c = mulc(C.packDark, 0.9);   // costura
          if ((near(phi, 250 * deg, 3 * deg) || near(phi, 290 * deg, 3 * deg)) && s > 0.35 && s < 0.75) c = C.belt; // fivelas
          return { c: mulc(c, grainK(ix, iy, 80) * (0.92 + 0.12 * vnoise(phi * 3, s * 5, 81))), o: M.cloth };
        }, M.cloth);
      const r0 = V3.add(J.pelvis, tor([-2.35, -2.6, 8.55])), r1 = V3.add(J.pelvis, tor([2.35, -2.6, 8.55]));
      capsule(r0, r1, 1.05, 1.05, (t, ix, iy) => mulc(C.roll, grainK(ix, iy, 82) * (Math.floor(t * 6) % 2 ? 0.86 : 1)), M.cloth);
    }
  }

  // ----- pescoço e lenço -----
  {
    const n1 = V3.add(J.neck, J.tor([0, 0.1, RIG.neck + 0.4]));
    if (RID === 'esqueleto') capsule(J.neck, n1, 0.62, 0.58, (t, ix, iy) => Math.floor(t * 4) % 2 ? { c: mulc(C.skin, 0.7), o: M.bone } : skinPx(ix, iy, 1), M.bone);   // vértebras
    else if (RID === 'automato') capsule(J.neck, n1, 0.85, 0.8, (t, ix, iy) => Math.floor(t * 5) % 2 ? { c: mulc(C.skin, 0.55), o: M.metal } : skinPx(ix, iy, 1), M.metal);
    else capsule(J.neck, n1, 1.25, 1.2, skinFn('neck'), M.skin);
  }
  if (!P.tuck) {
    const nk = J.neck;
    loft(nk[2] - 0.35, nk[2] + 0.95, () => nk, s => [1.95 - 0.25 * s, 1.85 - 0.25 * s], () => P.twist,
      (phi, s, ix, iy) => ({ c: mulc(C.scarf, grainK(ix, iy, 83) * (0.86 + 0.22 * vnoise(phi * 4, s * 3, 84))), o: M.cloth }), M.cloth);
    // nó do lenço na frente, puxado para o lado
    ball(V3.add(nk, J.tor([0.7, 1.75, 0.25])), 0.95, mulc(C.scarf, 0.92), M.cloth);
    // ponto de onde sai a ponta do lenço (balança com o vento, desenhada no jogo)
    const sc = view(V3.add(nk, J.tor([0.15, -1.8, 0.35])));
    meta.scarf = [sc[0], sc[2] - sc[1] * kD, sc[1]];
  }

  // ----- cabeça (pele, rosto, cabelo) -----
  const hr = raceHead(R), hc = J.headC;
  const hyaw = J.headYaw, hpitch = J.headPitch;
  const eyeLat = -0.02 - hpitch * 0.35, my = -0.5 - hpitch * 0.3;
  const HUMANOID = RID === 'humano' || RID === 'alado' || RID === 'goblin';
  const Hl = v => V3.add(hc, J.tor(V3.rz(v, J.headYaw - P.twist)));     // ponto no espaço da cabeça
  const latOf = s => Math.asin(clamp(s * 2 - 1, -1, 1));
  const ellHead = s => { const q = s * 2 - 1, k = Math.sqrt(Math.max(0, 1 - q * q)); return [hr[0] * k, hr[1] * k]; };
  const headLoft = (px, bump, axes, center) => loft(hc[2] - hr[2], hc[2] + hr[2], center || (() => hc), axes || ellHead, () => hyaw, px, M.skin, bump);
  const earsAt = (phi, lat) => (near(phi, 0, 0.2) || near(phi, Math.PI, 0.2)) && Math.abs(lat + 0.05) < 0.2;
  const HF = V3.sub(Hl([0, 1, 0]), hc), HX = V3.sub(Hl([1, 0, 0]), hc);   // frente e lado da cabeça
  // cabeças das outras raças (o rosto é pintado sobre a mesma "esfera esculpida" do humano)
  const eyeBall = (c3, r, white, iris, lid) => {
    // olho saltado (sapo): bola branca, íris por cima virada para a frente, pupila deitada e pálpebra
    ball(c3, r, white, { sp: 0.6 });
    if (P.eyes === 1) { ball(V3.add(c3, V3.mul(HF, r * 0.2)), r * 0.98, lid, M.skin); return; }
    ball(V3.add(c3, V3.mul(HF, r * 0.55)), r * 0.62, iris, { sp: 0.75 });
    const pc = V3.add(c3, V3.mul(HF, r * 1.02)), pw = r * (P.eyes === 3 ? 0.14 : 0.36);
    capsule(V3.sub(pc, V3.mul(HX, pw)), V3.add(pc, V3.mul(HX, pw)), r * 0.23, r * 0.23, [0.04, 0.03, 0.03], { sp: 0.9 });
    ball(V3.add(V3.add(c3, [0, 0, r * (P.eyes === 2 ? 0.5 : 0.74)]), V3.mul(HF, -r * 0.12)), r * 0.76, lid, M.skin);
  };
  const drawRaceHead = () => {
    if (RID === 'esqueleto') {
      // caveira: órbitas fundas com uma brasa no fundo, nariz vazado, dentes e maxilar mais estreito
      const orb = (fp, lat, sg) => { const dx = (fp - sg * 0.43) / 0.26, dy = (lat - eyeLat) / 0.22; return dx * dx + dy * dy; };
      headLoft((phi, s, ix, iy) => {
        const lat = latOf(s), fp = phi - 90 * deg, afp = Math.abs(fp);
        for (const sg of [-1, 1]) {
          const d = orb(fp, lat, sg);
          if (d < 1) {
            if (P.eyes !== 1 && d < 0.1) return { c: [1.0, 0.55, 0.25], o: { sp: 0.1, em: [1.5, 0.45, 0.12] } };
            return { c: [0.07, 0.06, 0.06], o: M.skin };
          }
        }
        const nl0 = -0.44 - hpitch * 0.3, nl1 = -0.2 - hpitch * 0.3;
        if (lat > nl0 && lat < nl1 && afp < 0.13 * (lat - nl0) / (nl1 - nl0) + 0.025) return { c: [0.08, 0.07, 0.07], o: M.skin };
        const tl = my + 0.03;
        if (afp < 0.5 && Math.abs(lat - tl) < 0.1) {
          if (Math.abs(lat - tl) < 0.02 || ((fp + 2) / 0.12) % 1 < 0.22) return { c: [0.12, 0.1, 0.09], o: M.skin };
          return { c: mulc(C.skin, 1.06), o: { sp: 0.25 } };
        }
        if (lat > 0.3 && Math.abs(fp - 1.0) < 0.5 && Math.abs(vnoise(fp * 4, lat * 4, 506) - 0.5) < 0.035) return { c: mulc(C.skin, 0.55), o: M.bone };   // rachadura
        return skinPx(ix, iy, 1, 'face');
      }, (phi, s) => {
        const lat = latOf(s), fp = phi - 90 * deg;
        let z = 0;
        for (const sg of [-1, 1]) if (orb(fp, lat, sg) < 1) z -= 0.6;
        if (Math.abs(Math.abs(fp) - 0.62) < 0.18 && Math.abs(lat + 0.22) < 0.12) z += 0.3;
        return z;
      }, s => { const a = ellHead(s); return s < 0.34 ? [a[0] * (0.82 + 0.18 * s / 0.34), a[1] * 0.95] : a; });
    } else if (RID === 'tubarao') {
      // tubarão: cabeça comprida para a frente, olhos dos lados, sorriso de dentes, guelras e queixo claro
      headLoft((phi, s, ix, iy) => {
        const lat = latOf(s), fp = phi - 90 * deg, afp = Math.abs(fp);
        for (const sg of [-1, 1]) {
          const dx = (fp - sg * 0.92) / 0.14, dy = (lat - eyeLat - 0.12) / 0.13;
          if (dx * dx + dy * dy < 1) {
            if (P.eyes === 1 || P.eyes === 3) return { c: mulc(C.skin, 0.6), o: M.skin };
            return { c: dx * sg < -0.2 && dy > 0.25 ? [0.85, 0.87, 0.9] : [0.04, 0.04, 0.05], o: { sp: 0.9 } };
          }
        }
        const ml = my + 0.1 + 0.2 * fp * fp;
        if (afp < 0.95) {
          const dl = lat - ml;
          if (Math.abs(dl) < (P.mouth === 2 ? 0.07 : 0.028)) return { c: [0.22, 0.05, 0.06], o: M.skin };
          if (Math.abs(dl) < 0.09 && ((fp + 2) / 0.1) % 1 < 0.5 && afp < 0.82) return { c: [0.96, 0.95, 0.9], o: { sp: 0.3 } };
        }
        for (const g of [1.38, 1.53, 1.68]) if ((near(phi, 90 * deg + g, 0.03) || near(phi, 90 * deg - g, 0.03)) && lat > -0.62 && lat < -0.05) return { c: mulc(C.skin, 0.5), o: M.skin };
        const edge = -0.1 + 0.05 * Math.sin(fp * 5) - 0.3 * Math.max(0, afp - 0.9);
        if (lat < edge && afp < 1.7) return { c: mulc(C.belly, grainK(ix, iy, 86)), o: { sp: 0.3 } };
        return skinPx(ix, iy, 1, 'face');
      }, (phi, s) => {
        const lat = latOf(s);
        for (const g of [1.38, 1.53, 1.68]) if ((near(phi, 90 * deg + g, 0.035) || near(phi, 90 * deg - g, 0.035)) && lat > -0.62 && lat < -0.05) return -0.3;
        return 0;
      }, null, () => Hl([0, 0.55, 0]));
    } else if (RID === 'polvo') {
      // polvo: olhos grandes de pupila deitada, manto que sobe para trás e barba de tentáculos
      headLoft((phi, s, ix, iy) => {
        const lat = latOf(s), fp = phi - 90 * deg;
        for (const sg of [-1, 1]) {
          const dx = (fp - sg * 0.5) / 0.25, dy = (lat - eyeLat) / 0.2, d = dx * dx + dy * dy;
          if (d < 1) {
            if (P.eyes === 1 || (P.eyes === 3 && Math.abs(dy) > 0.3)) return skinPx(ix, iy, 0.8, 'face');
            if (Math.abs(dy) < 0.3 && Math.abs(dx) < 0.7) return { c: [0.05, 0.04, 0.05], o: { sp: 0.9 } };
            return { c: d > 0.72 ? mulc(C.skin, 0.6) : [0.9, 0.74, 0.3], o: { sp: 0.7 } };
          }
        }
        return skinPx(ix, iy, 1, 'face');
      }, (phi, s) => {
        const lat = latOf(s), fp = phi - 90 * deg;
        let z = 0;
        for (const sg of [-1, 1]) { const dx = (fp - sg * 0.5) / 0.3, dy = (lat - eyeLat) / 0.25; if (dx * dx + dy * dy < 1) z += 0.45; }
        return z;
      });
      const mc = Hl([0, -1.5, 1.9]), mr = [3.3, 4.0, 4.1];
      loft(mc[2] - mr[2], mc[2] + mr[2], () => mc, s => { const q = s * 2 - 1, k = Math.sqrt(Math.max(0, 1 - q * q)); return [mr[0] * k, mr[1] * k]; }, () => hyaw,
        (phi, s, ix, iy) => {
          if (hash3(ix >> 1, iy >> 1, 508) > 0.93) return { c: mixc(C.skin, [1, 0.92, 0.85], 0.45), o: { sp: 0.35 } };   // pintas claras
          return skinPx(ix, iy, 0.86 + 0.22 * vnoise(Math.cos(phi) * 2.2 + s * 3, Math.sin(phi) * 2.2, 507));
        }, M.skin, (phi, s) => (vnoise(Math.cos(phi) * 3 + s * 5, Math.sin(phi) * 3, 509) - 0.5) * 0.5);
      for (let i = 0; i < 6; i++) {
        const a = -0.95 + i * 0.38, sg = a < 0 ? -1 : 1, sw = P.sway * 0.35 * (i % 2 ? 1 : -1);
        const p0 = [Math.sin(a) * 2.45, Math.cos(a) * 2.45 + 0.25, -1.75];
        const p1 = V3.add(p0, [0.15 * sg + sw * 0.5, 0.35, -1.35]);
        const p2 = V3.add(p1, [0.3 * sg + sw, 0.25, -1.3]);
        const p3 = V3.add(p2, [0.65 * sg + sw, 0.55, -0.45]);
        const pts = [p0, p1, p2, p3].map(Hl), rr = [0.62, 0.48, 0.32, 0.16];
        for (let k = 0; k < 3; k++) capsule(pts[k], pts[k + 1], rr[k], rr[k + 1], (t, ix, iy) => {
          if (k > 0 && hash3(ix, iy, 510 + i) > 0.8) return { c: mixc(C.skin, [1, 0.9, 0.85], 0.5), o: { sp: 0.3 } };   // ventosas
          return skinPx(ix, iy, 0.95 - k * 0.04);
        }, M.skin);
      }
    } else if (RID === 'cogumelo') {
      // gente-cogumelo: cabeça clara de talo, olhinhos, e um chapéu grande com pintas que brilham no escuro
      headLoft((phi, s, ix, iy) => {
        const lat = latOf(s), fp = phi - 90 * deg;
        for (const sg of [-1, 1]) {
          const dx = (fp - sg * 0.36) / 0.11, dy = (lat - eyeLat + 0.06) / (P.eyes === 1 ? 0.04 : 0.13);
          if (dx * dx + dy * dy < 1) return { c: [0.1, 0.08, 0.07], o: { sp: 0.5 } };
        }
        if (Math.abs(fp) < (P.mouth === 2 ? 0.14 : 0.09) && Math.abs(lat - my - 0.08) < (P.mouth ? 0.05 : 0.025)) return { c: [0.35, 0.18, 0.15], o: M.skin };
        if (Math.abs(Math.abs(fp) - 0.62) < 0.14 && Math.abs(lat + 0.28) < 0.09) return { c: mixc(C.skin, [0.85, 0.5, 0.45], 0.25), o: M.skin };
        return skinPx(ix, iy, 1, 'face');
      });
      const z0 = hc[2] + hr[2] * 0.3, lip = 0.5, dome = 3.5, ra = 5.9, rb = 5.6, z1 = z0 + lip + dome;
      const capC = Hl([0, -0.25, 0]);
      loft(z0, z1, () => capC, s => {
        const dz = s * (z1 - z0) - lip;
        if (dz < 0) return [ra * 0.96, rb * 0.96];
        const k = Math.sqrt(Math.max(0, 1 - (dz / dome) * (dz / dome)));
        return [ra * k, rb * k];
      }, () => hyaw, (phi, s, ix, iy) => {
        const dz = s * (z1 - z0) - lip;
        if (dz < 0) return { c: mulc(C.gill, (Math.floor(phi * 16) % 2 ? 0.84 : 1) * grainK(ix, iy, 511)), o: { sp: 0.05, em: mulc(C.glowC, 0.12) } };
        const sp = vnoise(Math.cos(phi) * 2.4 + dz * 0.9, Math.sin(phi) * 2.4 - dz * 0.7, 512);
        if (sp > 0.66) return { c: mulc(C.spot, grainK(ix, iy, 513)), o: { sp: 0.15, em: mulc(C.glowC, (sp - 0.66) * 2.4) } };
        return { c: mulc(C.cap, grainK(ix, iy, 514) * (0.8 + 0.24 * (dz / dome)) * (0.94 + 0.12 * vnoise(Math.cos(phi) * 4, Math.sin(phi) * 4 + dz * 2, 515))), o: { sp: 0.22 } };
      }, M.skin);
    } else if (RID === 'brasa') {
      // filho da brasa: carvão rachado com brilho por dentro, olhos acesos e uma chama no alto da cabeça
      headLoft((phi, s, ix, iy) => {
        const lat = latOf(s), fp = phi - 90 * deg;
        for (const sg of [-1, 1]) {
          const dx = (fp - sg * 0.42) / 0.19, dy = (lat - eyeLat) / (P.eyes === 1 ? 0.035 : P.eyes === 3 ? 0.06 : 0.11);
          if (dx * dx + dy * dy < 1) return { c: mixc(C.glow1, [1, 1, 0.9], 0.6), o: { sp: 0.1, em: mulc(C.glow, 0.9) } };
        }
        if (Math.abs(fp) < (P.mouth === 2 ? 0.22 : 0.16) && Math.abs(lat - my) < (P.mouth === 2 ? 0.06 : 0.022)) return { c: C.glow1, o: { sp: 0.1, em: mulc(C.glow, 0.6) } };
        return skinPx(ix, iy, 1, 'face');
      }, (phi, s) => {
        const lat = latOf(s), fp = phi - 90 * deg;
        let z = 0;
        if (Math.abs(fp) < 0.1 && lat < -0.1 && lat > -0.32) z += 0.5;
        if (earsAt(phi, lat)) z += 0.4;
        return z;
      });
      // coroa de fogo: uma labareda alta atrás, duas dos lados e duas pequenas na frente (tremem a cada quadro)
      const fl = (anim.length * 7 + f * 3 + di) * 1.37;
      const tongues = [[0, -0.5, 0.82, 6, 1.75, 0, -0.32], [-1.45, 0.05, 0.62, 4, 1.15, -0.28, -0.12], [1.45, 0.05, 0.62, 4, 1.15, 0.28, -0.12],
        [-0.75, 1.15, 0.6, 3, 0.85, -0.12, 0.05], [0.75, 1.15, 0.6, 3, 0.85, 0.12, 0.05]];
      tongues.forEach(([bx, by, bz, n, r0, lx, ly], ti) => {
        for (let i = 0; i < n; i++) {
          const u = i / n, k = 1 - u;
          const wob = 0.45 * Math.sin(fl + i * 1.3 + ti * 2.1) * u;
          ball(Hl([bx + lx * i + wob, by + ly * i, hr[2] * bz + 0.72 * i]), r0 * (1 - 0.72 * u),
            (x, y, d2) => {
              const c = mixc(mixc(C.glow1, [0.75, 0.2, 0.1], u * 0.35), [1, 0.97, 0.82], (1 - d2) * k * 0.85);
              return { c, o: { sp: 0.05, em: mulc(C.glow, 0.6 + 0.75 * (1 - d2) * k) } };
            }, M.skin);
        }
      });
    } else if (RID === 'sapo') {
      // sapo: cabeça larga e achatada, boca de orelha a orelha, papo claro e olhos saltados no alto
      const mlat = fp => -0.18 - hpitch * 0.3 + 0.1 * fp * fp;
      headLoft((phi, s, ix, iy) => {
        const lat = latOf(s), fp = phi - 90 * deg, afp = Math.abs(fp), ml = mlat(fp);
        if (afp < 1.25 && Math.abs(lat - ml) < (P.mouth === 2 ? 0.06 : 0.028)) return { c: [0.16, 0.08, 0.07], o: M.skin };
        if (lat < ml && afp < 1.5) return { c: mulc(C.belly, grainK(ix, iy, 86)), o: { sp: 0.35 } };
        if (Math.abs(afp - 0.17) < 0.045 && Math.abs(lat - 0.16 + hpitch * 0.3) < 0.045) return { c: [0.1, 0.08, 0.06], o: M.skin };   // narinas
        return skinPx(ix, iy, 1, 'face');
      }, (phi, s) => {
        const lat = latOf(s), fp = phi - 90 * deg;
        return Math.abs(fp) < 1.25 && Math.abs(lat - mlat(fp)) < 0.03 ? -0.35 : 0;
      });
      const lid = skinPx(0, 0, 0.92, 'face').c;
      for (const sg of [-1, 1]) eyeBall(Hl([sg * 1.55, 1.25, hr[2] * 0.72]), 1.25, [0.86, 0.72, 0.28], [0.72, 0.5, 0.12], lid);
    } else if (RID === 'automato') {
      // autômato: cabeça de cilindro com viseira e olhos acesos, grade de boca, rebites e emendas
      const rivet = (phi, sv) => (Math.abs(sv - 0.86) < 0.035 || Math.abs(sv - 0.1) < 0.035) && Math.abs(((phi / 0.42) % 1) - 0.5) < 0.14;
      headLoft((phi, s, ix, iy) => {
        const fp = phi - 90 * deg, afp = Math.abs(fp), sv = s + hpitch * 0.12;
        if (afp < 1.15 && sv > 0.5 && sv < 0.74) {
          for (const sg of [-1, 1]) {
            const dx = (fp - sg * 0.45) / 0.17, dy = (sv - 0.62) / 0.075;
            if (dx * dx + dy * dy < 1) {
              const on = P.eyes === 1 ? 0.25 : P.eyes === 3 ? 0.6 : 1;
              return { c: mixc(C.eyeGlow1, [1, 1, 1], 0.35 * on), o: { sp: 0.2, em: mulc(C.eyeGlow, on) } };
            }
          }
          return { c: [0.07, 0.08, 0.1], o: { sp: 0.95 } };
        }
        if (afp < 0.4 && sv > 0.2 && sv < 0.38) return { c: Math.floor(sv * 22) % 2 ? [0.1, 0.09, 0.08] : mulc(C.skin, 0.8), o: M.metal };
        if (rivet(phi, sv)) return { c: mulc(C.skin, 1.35), o: { sp: 1 } };
        if (near(phi, 0, 0.03) || near(phi, Math.PI, 0.03) || near(phi, 270 * deg, 0.03) || Math.abs(sv - 0.93) < 0.02) return { c: mulc(C.skin, 0.55), o: M.metal };
        return skinPx(ix, iy, 1, 'face');
      }, (phi, s) => {
        const fp = phi - 90 * deg, sv = s + hpitch * 0.12;
        if (Math.abs(fp) < 1.15 && sv > 0.5 && sv < 0.74) return -0.25;
        return rivet(phi, sv) ? 0.25 : 0;
      }, s => {
        const k = s < 0.06 ? 0.9 + s / 0.06 * 0.1 : s > 0.93 ? 1 - (s - 0.93) / 0.07 * 0.22 : 1;
        return [hr[0] * k, hr[1] * k];
      });
      for (const sg of [-1, 1]) capsule(Hl([sg * (hr[0] - 0.1), 0, 0.1]), Hl([sg * (hr[0] + 0.55), 0, 0.1]), 0.75, 0.7, (t) => ({ c: mulc(C.skin, t > 0.7 ? 0.7 : 0.9), o: M.metal }), M.metal);
      const a0 = Hl([1.0, -0.6, hr[2] - 0.2]), a1 = Hl([1.15, -0.75, hr[2] + 2.3]), ar = Math.max(0.22, 0.5 / K);
      capsule(a0, a1, ar, ar * 0.85, { c: mulc(C.skin, 0.75), o: M.metal }, M.metal);
      ball(a1, 0.5, { c: mixc(C.eyeGlow1, [1, 1, 1], 0.3), o: { sp: 0.3, em: mulc(C.eyeGlow, (f + di) % 3 !== 1 ? 0.9 : 0.25) } }, M.metal);
    } else if (RID === 'gato') {
      // gato: focinho claro, nariz rosado, olhos grandes de pupila em fenda, bigodes e orelhas
      const nl = -0.2 - hpitch * 0.3, ml = nl - 0.16;
      headLoft((phi, s, ix, iy) => {
        const lat = latOf(s), fp = phi - 90 * deg, afp = Math.abs(fp);
        for (const sg of [-1, 1]) {
          const dx = (fp - sg * 0.45) / 0.21, dy = (lat - eyeLat) / 0.17, d = dx * dx + dy * dy;
          if (d < 1) {
            if (P.eyes === 1) return Math.abs(dy) < 0.3 ? { c: [0.1, 0.08, 0.07], o: M.skin } : skinPx(ix, iy, 1, 'face');
            if (P.eyes === 3) return Math.abs(dy) < 0.4 ? { c: [0.1, 0.08, 0.07], o: M.skin } : skinPx(ix, iy, 0.85, 'face');
            if (Math.abs(dx) < 0.2) return { c: [0.04, 0.03, 0.03], o: { sp: 0.9 } };
            if (d > 0.8) return { c: [0.08, 0.07, 0.06], o: M.skin };
            return { c: C.catEye, o: { sp: 0.8 } };
          }
        }
        if (afp < 0.11 - (nl - lat) * 0.6 && lat < nl + 0.04 && lat > nl - 0.08) return { c: [0.86, 0.52, 0.52], o: { sp: 0.4 } };
        if (afp < 0.025 && lat < nl - 0.06 && lat > ml) return { c: [0.12, 0.09, 0.08], o: M.skin };
        if (afp < 0.24 && Math.abs(lat - (ml + 0.18 * afp)) < 0.025) return { c: [0.12, 0.09, 0.08], o: M.skin };
        if (afp < 0.52 && lat < nl + 0.07 && lat > -0.75) return { c: mulc(C.belly, grainK(ix, iy, 86)), o: M.hair };
        return skinPx(ix, iy, 1, 'face');
      }, (phi, s) => {
        const lat = latOf(s), fp = phi - 90 * deg;
        const mz = Math.max(0, 1 - Math.abs(fp) / 0.5) * Math.max(0, 1 - Math.abs(lat - (nl - 0.1)) / 0.32);
        return mz * 0.8 + (vnoise(phi * 9, lat * 9, 516) - 0.5) * 0.2;
      });
    }
  };
  // peças da cabeça que ficam por cima do chapéu (orelhas de gato) ou do rosto (bigodes)
  const raceHeadTop = () => {
    if (RID !== 'gato') return;
    for (const sg of [-1, 1]) {
      capsule(Hl([sg * 1.85, -0.1, hr[2] * 0.66]), Hl([sg * 2.35, -0.25, hr[2] + 1.75]), 1.3, 0.14, skinFn('ear', 0.95), M.hair);
      capsule(Hl([sg * 1.85, 0.32, hr[2] * 0.7]), Hl([sg * 2.25, 0.12, hr[2] + 1.25]), 0.72, 0.1, { c: [0.86, 0.56, 0.56], o: M.skin }, M.skin);
    }
    // bigodes: dois finos de cada lado, em leque (só em 960x540; em 480x270 viram um borrão)
    if (K >= 2) {
      const sk = C.skin, wc = (sk[0] + sk[1] + sk[2]) / 3 > 0.55 ? mixc(sk, [0.3, 0.28, 0.26], 0.55) : mixc(sk, [1, 1, 0.97], 0.6);
      for (const sg of [-1, 1]) for (let j = 0; j < 2; j++)
        capsule(Hl([sg * 1.25, hr[1] * 0.86, -0.85 - j * 0.42]), Hl([sg * (hr[0] + 1.0), hr[1] * 0.55, -0.4 - j * 1.15]), 0.5 / K, 0.5 / K, wc, { sp: 0.3 });
    }
  };
  const faceColor = (phi, lat, ix, iy) => {
    // rosto: ângulos relativos à frente (90°)
    const fp = phi - 90 * deg;
    const sk = mulc(C.skin, grainK(ix, iy, 85));
    // olhos
    const eyeW = 0.17, eyeH = 0.15;
    for (const sgn of [-1, 1]) {
      const ex = sgn * 0.42 + P.look * 0.08;
      if (Math.abs(fp - ex) < eyeW && Math.abs(lat - eyeLat) < eyeH) {
        if (P.eyes === 1) return Math.abs(lat - eyeLat) < eyeH * 0.42 ? mulc(C.skin, 0.55) : sk;        // fechado
        if (P.eyes === 2 && lat > eyeLat + eyeH * 0.1) return mulc(C.skin, 0.72);                         // pálpebra cansada
        if (P.eyes === 3) return Math.abs(lat - eyeLat) < eyeH * 0.5 ? C.eye : mulc(C.skin, 0.8);           // aperta de dor
        // íris escura com a parte de fora branca
        return (sgn * (fp - ex) > eyeW * 0.35) ? C.white : C.eye;
      }
      // sobrancelha
      if (Math.abs(fp - ex) < eyeW * 1.1 && lat > eyeLat + eyeH * 1.15 && lat < eyeLat + eyeH * 1.15 + 0.1) return mixc(C.hair, C.skin, 0.25);
      // olheira de cansaço
      if (P.eyes === 2 && Math.abs(fp - ex) < eyeW && lat < eyeLat - eyeH && lat > eyeLat - eyeH - 0.08) return mulc(C.skin, 0.78);
    }
    // boca (goblin: mais larga, com dois caninos para cima)
    const mw = RID === 'goblin' ? 0.27 : 0.17;
    if (RID === 'goblin' && Math.abs(Math.abs(fp) - 0.15) < 0.035 && lat > my && lat < my + 0.09) return [0.95, 0.93, 0.82];
    if (Math.abs(fp) < (P.mouth === 2 ? mw + 0.05 : mw) && Math.abs(lat - my) < (P.mouth === 1 ? 0.07 : 0.035)) return P.mouth === 1 ? [0.22, 0.08, 0.07] : C.lip;
    // nariz (sombra embaixo)
    if (Math.abs(fp) < 0.08 && lat < -0.2 - hpitch * 0.3 && lat > -0.3 - hpitch * 0.3) return mulc(C.skin, 0.82);
    // bochechas coradas
    if (RID !== 'goblin' && Math.abs(Math.abs(fp) - 0.55) < 0.14 && Math.abs(lat + 0.25) < 0.1) return mixc(sk, [0.85, 0.35, 0.3], 0.12);
    // orelhas
    if ((near(phi, 0, 0.22) || near(phi, Math.PI, 0.22)) && Math.abs(lat + 0.05) < 0.22) return mulc(C.skin, 0.88);
    return sk;
  };
  const hairCover = (phi, lat) => {
    const fp = Math.abs(((phi - 90 * deg) + Math.PI * 3) % (Math.PI * 2) - Math.PI);   // 0 na frente, PI atrás
    const back = fp / Math.PI;                                                       // 0 frente .. 1 costas
    const hs = st.hair;
    if (hs === 5) return false;
    if (st.hat === 3) return false;                       // capuz cobre tudo
    // linha do cabelo: alta na testa, desce pelas laterais até a nuca
    let line = 0.62 - back * 1.18;
    if (hs === 2) line -= 0.12;                            // cacheado: mais volume
    if (hs === 3) line += 0.05;
    return lat > line + 0.04 * Math.sin(phi * 7);
  };
  const hairColor = (phi, lat, ix, iy) => {
    let c = C.hair;
    if (st.hair === 3) c = mixc(C.skin, C.hair, 0.62);    // raspado: pele aparece
    const strands = 0.82 + 0.3 * vnoise(phi * 9, lat * 3.2, 86) + (st.hair === 2 ? 0.2 * (vnoise(phi * 6, lat * 6, 87) - 0.5) : 0);
    return mulc(c, strands * grainK(ix, iy, 88));
  };
  const beardOn = (phi, lat) => {
    if (!st.beard) return false;
    const fp = Math.abs(phi - 90 * deg);
    if (Math.abs(fp) < 0.2 && Math.abs(lat - my) < 0.05) return false;            // boca sempre aparece
    return lat < -0.24 - hpitch * 0.3 && fp < 1.3;
  };
  // pele + rosto + cabelo rente
  if (HUMANOID) loft(hc[2] - hr[2], hc[2] + hr[2], () => hc, ellHead, () => hyaw,
    (phi, s, ix, iy) => {
      const lat = Math.asin(clamp(s * 2 - 1, -1, 1));
      if (hairCover(phi, lat)) return { c: hairColor(phi, lat, ix, iy), o: M.hair };
      if (beardOn(phi, lat)) {
        // por fazer: pontinhos sobre a pele; cheia: pelos com fios
        if (st.beard === 1) return { c: hash3(ix, iy, 89) > 0.45 ? mixc(C.skin, C.hair, 0.42) : faceColor(phi, lat, ix, iy), o: M.skin };
        return { c: mulc(mixc(C.hair, C.skin, 0.08), grainK(ix, iy, 89) * (0.85 + 0.25 * vnoise(phi * 9, lat * 4, 90))), o: M.hair };
      }
      return { c: faceColor(phi, lat, ix, iy), o: M.skin };
    }, M.skin,
    (phi, s) => {
      const lat = Math.asin(clamp(s * 2 - 1, -1, 1)), fp = phi - 90 * deg;
      let z = 0;
      if (Math.abs(fp) < 0.1 && lat < -0.1 && lat > -0.32) z += RID === 'goblin' ? 0.95 : 0.55;   // nariz
      if (earsAt(phi, lat)) z += 0.45;                                                       // orelhas
      if (hairCover(phi, lat)) z += st.hair === 3 ? 0.1 : 0.45;
      return z;
    });
  else drawRaceHead();
  if (RID === 'goblin') {
    // goblin: orelhas compridas e pontudas e nariz grande
    for (const sg of [-1, 1]) {
      capsule(Hl([sg * hr[0] * 0.9, -0.25, 0.25]), Hl([sg * (hr[0] + 3.7), -1.25, 1.7]), 0.98, 0.12, skinFn('ear', 0.97), M.skin);
      capsule(Hl([sg * hr[0] * 0.98, 0.05, 0.25]), Hl([sg * (hr[0] + 3.1), -0.95, 1.5]), 0.55, 0.08, { c: mulc(mixc(C.skin, [0.7, 0.4, 0.35], 0.4), 0.8), o: M.skin }, M.skin);
    }
    capsule(Hl([0, hr[1] * 0.88, -0.25]), Hl([0, hr[1] * 1.08, -0.9]), 0.62, 0.5, skinFn('face', 0.98), M.skin);
  }
  // volume do cabelo (casca por cima): cacheado e curto ganham altura; rabo e coque têm peças
  if (st.hat !== 3 && st.hair !== 3 && st.hair !== 5) {
    const grow = st.hair === 2 ? 0.75 : 0.32;
    loft(hc[2] - hr[2] * 0.2, hc[2] + hr[2] + grow, () => V3.add(hc, [0, -0.15, 0]), s => {
      const zz = (hc[2] - hr[2] * 0.2) + s * (hr[2] * 1.2 + grow);
      const q = (zz - hc[2]) / (hr[2] + grow), k = Math.sqrt(Math.max(0, 1 - q * q));
      return [(hr[0] + grow) * k, (hr[1] + grow) * k];
    }, () => hyaw, (phi, s, ix, iy) => {
      const zz = (hc[2] - hr[2] * 0.2) + s * (hr[2] * 1.2 + grow);
      const lat = Math.asin(clamp((zz - hc[2]) / (hr[2] + grow), -1, 1));
      if (!hairCover(phi, lat + 0.08) || (st.hat === 1 || st.hat === 2) && lat > 0.25) return null;
      return { c: hairColor(phi, lat, ix, iy), o: M.hair };
    }, M.hair, (phi, s, ix, iy) => st.hair === 2 ? (vnoise(phi * 7, s * 7, 90) - 0.5) * 0.9 : 0);
  }
  const hk = hr[1] / RIG.head[1];
  if (st.hair === 4) ball(Hl([0, -2.6 * hk, 2.1 * hk]), 1.45, mulc(C.hair, 0.95), M.hair);   // coque
  if (st.hair === 1) {
    const pt = Hl([0, -2.9 * hk, 0.6 * hk]);
    ball(pt, 0.85, mulc(C.hair, 0.85), M.hair);                     // prendedor
    const w = view(pt); meta.tail = [w[0], w[2] - w[1] * kD, w[1]];  // o rabo balança no jogo
  }
  // chapéus (no sapo o chapéu fica atrás dos olhos; no tubarão, mais redondo que a cabeça comprida)
  const hhc = RID === 'sapo' ? Hl([0, -1.5, 0.25]) : RID === 'tubarao' ? Hl([0, 0.1, 0]) : hc;
  const hdm = RID === 'sapo' ? [2.7, 2.5, 2.4] : RID === 'tubarao' ? [2.95, 3.05, 3.25] : hr;
  const capTop = (grow, colorFn, o, minLat) => loft(hhc[2] + hdm[2] * (minLat || 0.1), hhc[2] + hdm[2] + grow, () => hhc, s => {
    const zz = hhc[2] + hdm[2] * (minLat || 0.1) + s * (hdm[2] * (1 - (minLat || 0.1)) + grow);
    const q = (zz - hhc[2]) / (hdm[2] + grow), k = Math.sqrt(Math.max(0, 1 - q * q));
    return [(hdm[0] + grow) * k, (hdm[1] + grow) * k];
  }, () => hyaw, colorFn, o);
  if (st.hat === 1) {
    // chapéu de palha: copa + aba larga (disco visto de cima e de frente)
    capTop(0.55, (phi, s, ix, iy) => ({ c: mulc(C.straw, grainK(ix, iy, 91) * (Math.floor((phi * 12) % 2) ? 0.92 : 1.04) * (s < 0.22 ? 0.6 : 1)), o: M.straw }), M.straw, 0.25);
    // aba: disco na altura projetada da cabeça (vale para o goblin menor); deitado ou rolando, fica só a copa
    const bz = hhc[2] + hdm[2] * 0.42, br = 5.4 * (hdm[0] / RIG.head[0]) * RS;
    const cw = view([hhc[0], hhc[1], bz]), by = H - cw[2] + cw[1] * kD;
    if (P.fall < 0.25 && !P.tuck) for (let iy = Math.floor((by - br * kD) * K); iy <= Math.ceil((by + br * kD) * K); iy++)
      for (let ix = Math.floor((cx + cw[0] - br) * K); ix <= Math.ceil((cx + cw[0] + br) * K); ix++) {
        const X = (ix + 0.5) / K - cx - cw[0], D = ((iy + 0.5) / K - by) / kD;
        const r = Math.hypot(X, D);
        if (r > br || r < hdm[0] * 0.92 * RS) continue;
        const ring = Math.floor(r * 1.6) % 2;
        b.px(ix, iy, zr(cw[1] + D) + 0.3 - r * 0.06, mulc(C.straw, grainK(ix, iy, 92) * (ring ? 0.9 : 1.02) * (r > br - 0.5 * RS ? 0.8 : 1)), M.straw);
      }
  } else if (st.hat === 2) {
    // gorro de marinheiro com barra dobrada
    capTop(0.4, (phi, s, ix, iy) => ({ c: mulc(C.hat, grainK(ix, iy, 93) * (s < 0.3 ? 0.82 : 1) * (Math.floor(phi * 14) % 2 ? 0.93 : 1.02)), o: M.cloth }), M.cloth, 0.18);
  } else if (st.hat === 3) {
    // capuz: cobre a cabeça e deixa o rosto aberto
    loft(hhc[2] - hdm[2] * 1.05, hhc[2] + hdm[2] + 0.6, () => V3.add(hhc, [0, -0.25, 0]), s => {
      const zz = hhc[2] - hdm[2] * 1.05 + s * (hdm[2] * 2.05 + 0.6);
      const q = (zz - hhc[2]) / (hdm[2] + 0.6), k = Math.sqrt(Math.max(0, 1 - q * q));
      return [(hdm[0] + 0.6) * Math.max(k, s < 0.2 ? 0.9 : 0), (hdm[1] + 0.6) * Math.max(k, s < 0.2 ? 0.9 : 0)];
    }, () => hyaw, (phi, s, ix, iy) => {
      const zz = hhc[2] - hdm[2] * 1.05 + s * (hdm[2] * 2.05 + 0.6);
      const lat = (zz - hhc[2]) / hdm[2];
      const fp = phi - 90 * deg;
      if (Math.abs(fp) < 0.95 && lat > -0.85 && lat < 0.62) return null;   // abertura do rosto
      return { c: mulc(C.hat, grainK(ix, iy, 94) * (0.9 + 0.14 * vnoise(phi * 3, s * 5, 95))), o: M.cloth };
    }, M.cloth);
  } else if (st.hat === 4) {
    // bandana amarrada
    capTop(0.28, (phi, s, ix, iy) => ({ c: mulc(C.hat, grainK(ix, iy, 96) * (hash3(Math.floor(phi * 8), Math.floor(s * 6), 97) > 0.85 ? 1.25 : 1)), o: M.cloth }), M.cloth, 0.2);
    const hq = hdm[1] / RIG.head[1], kn = V3.add(hhc, J.tor(V3.rz([0.4 * hq, -3.1 * hq, 1.0 * hq], J.headYaw - P.twist)));
    ball(kn, 0.75, mulc(C.hat, 0.9), M.cloth);
    const kw = view(kn); meta.knot = [kw[0], kw[2] - kw[1] * kD, kw[1]];   // pontas da bandana balançam no jogo
  }

  raceHeadTop();

  // ----- braços, mãos, espada -----
  const sleeveC = (part) => (t, ix, iy) => {
    if (st.shirt === 2) return skinPx(ix, iy, 1, 'arm');
    if (part === 'fore' && st.shirt === 0) return t < 0.12 ? mulc(C.shirt, 0.88) : skinPx(ix, iy, 1, 'arm');   // manga dobrada
    let c = C.shirt;
    if (st.shirt === 1 && Math.floor((iy / K) * 1.25) % 2 === 0) c = mixc(C.shirt, [0.95, 0.94, 0.9], 0.8);
    if (part === 'up' && st.vest && t < 0.18) c = C.vest;
    return mulc(c, grainK(ix, iy, 100) * (0.92 + 0.12 * vnoise(t * 5, ix / K, 101)));
  };
  const drawArm = side => {
    const sh = J['sh' + side], el = J['elb' + side], wr = J['wr' + side];
    if (R.thin && st.shirt === 2) {
      // esqueleto de regata: úmero de osso com a ponta do ombro
      ball(sh, 0.85, skinFn('arm'), M.bone);
      capsule(sh, el, 0.5, 0.42, skinFn('arm'), M.bone);
    } else capsule(sh, el, 1.12, 0.98, sleeveC('up'), st.shirt === 2 ? M.skin : M.cloth);
    if (R.thin && st.shirt !== 1) {
      // antebraço de osso (com a manga dobrada no cotovelo)
      if (st.shirt === 0) capsule(el, V3.lerp(el, wr, 0.16), 0.95, 0.9, mulc(C.shirt, 0.88), M.cloth);
      ball(el, 0.55, skinFn('arm'), M.bone);
      capsule(el, wr, 0.42, 0.34, skinFn('arm'), M.bone);
    } else capsule(el, wr, 0.92, 0.76, sleeveC('fore'), M.skin);
    const fd = V3.norm(V3.sub(wr, el));
    ball(V3.add(wr, V3.mul(fd, 0.45)), R.thin ? 0.62 : 0.92, (x, y, d2, z, ux, uy, ix, iy) => skinPx(ix, iy, 0.97, 'hand'), M.skin);
    return fd;
  };
  drawArm('L');
  drawArm('R');
  const swordAt = (wr, dir, len) => {
    const d = V3.norm(dir);
    let side = V3.cross(d, [0, 0, 1]); if (V3.len(side) < 0.2) side = [1, 0, 0]; side = V3.norm(side);
    capsule(V3.add(wr, V3.mul(d, -0.9)), V3.add(wr, V3.mul(d, 1.1)), 0.42, 0.4, C.grip, M.leather);
    ball(V3.add(wr, V3.mul(d, -1.15)), 0.5, C.brass, M.metal);
    const g = V3.add(wr, V3.mul(d, 1.25));
    capsule(V3.add(g, V3.mul(side, -1.4)), V3.add(g, V3.mul(side, 1.4)), 0.36, 0.36, C.brass, M.metal);
    capsule(V3.add(wr, V3.mul(d, 1.5)), V3.add(wr, V3.mul(d, 1.5 + len)), 0.42, 0.2, (t, ix, iy, d2) => mulc(C.steel, d2 < 0.25 ? 1.12 : 0.92), M.metal);
    return V3.add(wr, V3.mul(d, 1.5 + len));
  };
  if (P.smear) {
    // rastro do golpe: faixa clara varrida pela parte de fora da lâmina (pontilhada por dentro)
    for (let i = 0; i < P.smear.length - 1; i++) {
      const s0 = P.smear[i], s1 = P.smear[i + 1];
      for (let k = 0; k <= 4; k++) {
        const t = k / 4, h = V3.lerp(s0.hand, s1.hand, t), d = V3.norm(V3.lerp(s0.dir, s1.dir, t));
        for (let r = 4.2; r <= 9.0; r += 0.5 / K) {
          const w = view(V3.add(h, V3.mul(d, r))), s = scr(w);
          const ix = Math.floor(s[0] * K), iy = Math.floor(s[1] * K);
          if (r < 6.2 && (ix + iy) % 2) continue;
          const fade = (i + t) / (P.smear.length - 1);
          b.px(ix, iy, zr(w[1]) - 1.5, mixc([0.62, 0.7, 0.82], [0.95, 0.97, 1.0], fade), { sp: 0.3, em: [0.55 * fade, 0.6 * fade, 0.7 * fade] });
        }
      }
    }
  }
  if (P.sword && P.sword !== 'sheath') {
    swordAt(J.wrR, P.sword.dir, 7.4);
  }
  if (P.oars) {
    for (const side of [-1, 1]) {
      const wr = side < 0 ? J.wrL : J.wrR;
      capsule(wr, V3.add(wr, [side * 4.5, -0.6, -2.2]), 0.42, 0.42, hex(0x9a6b3e), M.leather);
    }
  }
  // ----- peças do corpo de cada raça -----
  const T = v => V3.add(J.pelvis, J.tor(v));   // ponto no espaço do tronco
  if (R.wings && !P.tuck) {
    // asas de penas presas nas costas (por fora da mochila): dobradas andando, abertas no planeio
    const g = P.glide || 0;
    // dobradas: as pontas descem atrás das pernas (sentado ou caído, ficam curtas)
    const [tz0, tz1] = P.fall > 0.25 ? [2.5, 4.5] : P.seat ? [-0.6, 3.2] : [-3.0, 2.6];
    const wc = C.wing, wd = mulc(C.wing, 0.6);
    // pena: borda escura (separa uma pena da outra) e ponta um pouco mais escura
    const feather = sh => (t, ix, iy, d2) => d2 > 0.6
      ? { c: mixc(mulc(wc, sh), wd, 0.65), o: M.feather }
      : { c: mulc(wc, sh * (0.88 + 0.16 * t) * (t > 0.88 ? 0.84 : 1) * grainK(ix, iy, 530)), o: M.feather };
    for (const sg of [-1, 1]) {
      const root = [sg * 2.0, -4.3, 7.4];
      // punho da asa: a curva que aparece por cima do ombro
      const wrist = V3.lerp([sg * 4.4, -4.6, P.fall > 0.25 ? 11.0 : 14.0], [sg * 7.8, -2.6, 9.8], g);
      const rW = T(root), wW = T(wrist);
      // penas grandes: da ponta (primárias, longas) até perto das costas (secundárias), pontas em escada
      for (let i = 0; i < 8; i++) {
        const u = i / 7;
        const base = V3.lerp(wrist, root, u * 0.85);
        const tipF = [sg * (2.9 - 1.2 * u), -5.4 - 1.7 * (1 - u), tz0 + (tz1 - tz0) * u + (i % 2) * 0.9];   // de lado: cunha que abre para trás
        const dS = V3.norm(V3.lerp([sg * 0.78, -0.25, -0.1], [sg * 0.05, -0.35, -0.95], u));
        const tipS = V3.add(base, V3.mul(dS, 6.6 - 2.4 * u));
        const tip = V3.lerp(tipF, tipS, g);
        capsule(T(base), T(tip), 0.8 - 0.12 * u, 0.3, feather((i % 2 ? 0.86 : 1.0) * (0.9 + 0.1 * u)), M.feather);
      }
      // cobertura: duas fileiras de penas menores e mais claras (o "ombro" da asa)
      for (let row = 1; row >= 0; row--) for (let i = 0; i < 6; i++) {
        const u = i / 5, base = V3.add(V3.lerp(wrist, root, u * 0.9), [0, -0.2 * row, 0]);
        const len = row ? 4.4 : 2.4;
        const tip = V3.add(base, V3.lerp([sg * 0.1, -0.35 - 0.2 * row, -len], [sg * 0.25, -1.2, -len * 0.75], g));
        capsule(T(base), T(tip), 0.75, 0.42, feather(row ? 0.98 : 1.08), M.feather);
      }
      capsule(rW, wW, 1.0, 0.7, (t, ix, iy, d2) => ({ c: mulc(wc, (d2 > 0.6 ? 0.8 : 1.06) * grainK(ix, iy, 532)), o: M.feather }), M.feather);
    }
  }
  if (RID === 'tubarao' && !P.tuck) {
    // barbatana nas costas (sai por cima da mochila) e rabo com nadadeira; o rabo balança andando
    tri(T([0, -2.0, 9.7]), T([0, -3.9, 9.3]), T([0, -5.4, 13.6]), 0.4, (u, v) => ({ c: mulc(C.skin, 0.98 - 0.22 * v), o: { sp: 0.3 } }));
    const sw = P.sway;
    const t0 = V3.add(J.pelvis, [sw * 0.15, -1.4, -1.0]);
    const t1 = V3.add(J.pelvis, P.seat ? [sw * 0.3, -3.8, -1.3] : [sw * 0.6, -3.4, -4.4]);
    const t2 = V3.add(J.pelvis, P.seat ? [sw * 0.5, -6.6, -1.5] : [sw * 1.1, -5.2, -7.4]);
    capsule(t0, t1, 1.15, 0.8, skinFn('tail'), { sp: 0.3 });
    capsule(t1, t2, 0.8, 0.45, skinFn('tail', 0.96), { sp: 0.3 });
    const up = P.seat ? [0, -1.4, 2.2] : [sw * 0.2, -1.7, 2.6], dn = P.seat ? [0, -1.6, -0.8] : [sw * 0.2, -1.2, -1.6];
    const mid = V3.add(t2, [0, -0.6, 0.3]);
    tri(t2, V3.add(t2, up), mid, 0.35, { c: mulc(C.skin, 0.86), o: { sp: 0.3 } });
    tri(t2, V3.add(t2, dn), mid, 0.35, { c: mulc(C.skin, 0.86), o: { sp: 0.3 } });
  }
  if (RID === 'gato' && !P.tuck) {
    // o rabo do gato é uma corrente no jogo (balança e sobe); aqui só o ponto de onde ele sai
    const ct = view(T([0, -1.9, 0.4])); meta.ctail = [ct[0], ct[2] - ct[1] * kD, ct[1]];
    if (opt && opt.tail) {
      const pts = CAT_TAIL.map(([bk, up]) => T([0, -1.9 - bk, 0.4 + up]));
      for (let i = 1; i < pts.length; i++) capsule(pts[i - 1], pts[i], 1.05 - 0.07 * (i - 1), 1.05 - 0.07 * i, skinFn('tail'), M.hair);
    }
  }

  // pontos usados no jogo: mão esquerda (lanterna), quadril (lanterna presa no cinto), cabeça
  const hl = view(J.wrL); meta.handL = [hl[0], hl[2] - hl[1] * kD, hl[1]];
  const hp = view(V3.add(J.pelvis, [2.6, 0.4, 0.2])); meta.hip = [hp[0], hp[2] - hp[1] * kD, hp[1]];
  const hh = view(hc); meta.head = [hh[0], hh[2] - hh[1] * kD, hh[1]];

  // ----- acabamento: sombra de contato entre partes e contorno de luz suave -----
  const w = b.w, h = b.h;
  const filled = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) filled[i] = b.z[i] > -1e8 ? 1 : 0;
  for (let iy = 0; iy < h; iy++) for (let ix = 0; ix < w; ix++) {
    const i = iy * w + ix; if (!filled[i]) continue;
    // algo bem mais à frente logo acima/à esquerda (de onde vem a luz) faz sombra aqui
    let occ = 0;
    for (const [dx, dy] of [[-1, -1], [0, -1], [-1, 0], [0, -2], [-2, 0]]) {
      const x2 = ix + dx, y2 = iy + dy; if (x2 < 0 || y2 < 0) continue;
      const j = y2 * w + x2; if (!filled[j]) continue;
      if (b.z[j] - b.z[i] > 1.3) occ++;
    }
    if (occ) { const k = 1 - Math.min(0.28, occ * 0.1); b.col[i * 3] *= k; b.col[i * 3 + 1] *= k; b.col[i * 3 + 2] *= k; }
  }
  const rim = [0.93, 0.88, 0.76];
  for (let iy = 0; iy < h; iy++) for (let ix = 0; ix < w; ix++) {
    const i = iy * w + ix; if (filled[i]) continue;
    let nz = -1e9, n = 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x2 = ix + dx, y2 = iy + dy; if (x2 < 0 || y2 < 0 || x2 >= w || y2 >= h) continue;
      const j = y2 * w + x2; if (filled[j]) { n++; nz = Math.max(nz, b.z[j]); }
    }
    if (!n) continue;
    // contorno: claro e levemente aceso, para não sumir na rocha escura; fica um pouco atrás
    b.px(ix, iy, nz - 1.2, mulc(rim, 0.72), { sp: 0.05, em: [0.2, 0.18, 0.14] });
  }
  return { img: b.finish(1.0), meta };
}

// ---------- folha de quadros de um náufrago no atlas ----------
// Sempre a mesma ordem e os mesmos tamanhos: trocar o visual redesenha no mesmo lugar do atlas.
const Character = {
  slot: null,        // { x0, y0, y1, defs }
  style: null,
  load() {
    try {
      const v = JSON.parse(localStorage.getItem(STORAGE_PREFIX + 'naufrago') || 'null');
      if (v && v.v === 1 && v.style) return this.valid(v.style);
    } catch (e) { }
    return Object.assign({}, CH.DEFAULTS);
  },
  // true se ficou salvo (alguns navegadores não deixam guardar nada)
  save(style) { try { localStorage.setItem(STORAGE_PREFIX + 'naufrago', JSON.stringify({ v: 1, style })); return true; } catch (e) { return false; } },
  valid(s) {
    const d = CH.DEFAULTS, o = {};
    for (const k in CH.LIMITS) { const v = s[k] | 0; o[k] = v >= 0 && v < CH.LIMITS[k] ? v : d[k]; }
    return o;
  },
  // desenha todos os quadros de todas as animações
  draw(style) {
    const out = [];
    for (const anim of CH.ANIM_ORDER) {
      const A = CH.ANIMS[anim];
      for (let di = 0; di < 5; di++) for (let f = 0; f < A.n; f++) {
        const r = drawCharFrame(style, anim, f, di);
        out.push({ name: 'pc_' + anim + '_' + di, img: r.img, meta: r.meta, px: A.px / A.w, py: 1 });
      }
    }
    return out;
  },
  // primeira vez: reserva a região do atlas
  build(style) {
    this.style = style;
    const frames = this.draw(style);
    const y0 = Sprites._y;
    const defs = [];
    for (const fr of frames) {
      const d = Sprites.add(fr.name, fr.img, fr.px, fr.py, false, 4);
      d.meta = fr.meta; d.mp = true;
      defs.push(d);
    }
    // fecha a região: o próximo sprite começa numa linha nova
    const y1 = Sprites._y + Sprites._row + 1;
    Sprites._x = 1; Sprites._y = y1; Sprites._row = 0;
    this.slot = { y0, y1, defs };
  },
  // amigos (online): mais faixas com a mesma grade de quadros, vazias até alguém entrar
  slots: [],
  reserveSlots(n) {
    const base = this.slot, hgt = base.y1 - base.y0;
    this.slots = [];
    for (let i = 1; i <= n; i++) {
      const y0 = Sprites._x > 1 ? Sprites._y + Sprites._row + 1 : Sprites._y;
      if (y0 + hgt + 1 > Sprites.h) break;
      const dy = y0 - base.y0;
      const defs = base.defs.map(d => {
        const nd = Object.assign({}, d, { name: 'pc' + i + d.name.slice(2), y: d.y + dy });
        (Sprites.defs[nd.name] = Sprites.defs[nd.name] || []).push(nd);
        return nd;
      });
      Sprites._x = 1; Sprites._y = y0 + hgt; Sprites._row = 0;
      this.slots[i] = { y0, y1: y0 + hgt, defs, key: '' };
    }
  },
  // desenha o visual de um amigo na faixa dele (só quando muda)
  fillSlot(i, style) {
    const sl = this.slots[i];
    if (!sl) return false;
    const key = JSON.stringify(style);
    if (sl.key !== key) { sl.key = key; this.paint(sl, style); }
    return true;
  },
  // troca de visual: redesenha os mesmos quadros nos mesmos lugares e manda só essa faixa para a placa
  rebuild(style) {
    if (!this.slot) return;
    this.style = style;
    this.paint(this.slot, style);
  },
  paint(slot, style) {
    const frames = this.draw(style), S = Sprites.size;
    frames.forEach((fr, i) => {
      const d = slot.defs[i], img = fr.img;
      for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) {
        const si = (y * img.w + x) * 4, di = ((d.y + y) * S + d.x + x) * 4;
        for (let c = 0; c < 4; c++) { Sprites.A[di + c] = img.A[si + c]; Sprites.N[di + c] = img.N[si + c]; Sprites.E[di + c] = img.E[si + c]; }
      }
      d.meta = fr.meta;
    });
    if (typeof Renderer !== 'undefined' && Renderer.gl) Renderer.uploadAtlasRows(slot.y0, slot.y1);
  },
};
