// ============================================================
// ENTIDADES: náufrago, barco, inimigos, frutas e partículas
// ============================================================

function angDiff(a, b) { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; }
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function lerp(a, b, t) { return a + (b - a) * t; }

// ---------- partículas ----------
const Particles = {
  list: [],
  add(p) {
    if (this.list.length > 2600) return;
    p.life = p.life || 0.5; p.t = 0; p.z = p.z || 0; p.vz = p.vz || 0; p.vx = p.vx || 0; p.vy = p.vy || 0;
    p.grav = p.grav || 0; p.drag = p.drag == null ? 1.5 : p.drag; p.w = p.w || 1; p.h = p.h || 1;
    this.list.push(p);
  },
  burst(x, y, z, n, o) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = (o.speed || 40) * (0.3 + Math.random() * 0.7);
      this.add({
        x, y, z, vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.7, vz: (o.up || 0) * (0.5 + Math.random()),
        life: (o.life || 0.5) * (0.6 + Math.random() * 0.6), c: o.c, add: o.add, grav: o.grav || 0, drag: o.drag,
        w: o.w || 1, h: o.h || 1, lit: o.lit, fade: o.fade !== false, ground: o.ground,
      });
    }
  },
  update(dt) {
    const L = this.list;
    for (let i = L.length - 1; i >= 0; i--) {
      const p = L[i];
      p.t += dt;
      if (p.t >= p.life) { L[i] = L[L.length - 1]; L.pop(); continue; }
      const k = Math.exp(-p.drag * dt);
      p.vx *= k; p.vy *= k;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vz -= p.grav * dt; p.z += p.vz * dt;
      if (p.z < 0 && p.grav) { p.z = 0; p.vz *= -0.3; p.vx *= 0.6; p.vy *= 0.6; }
    }
  },
};

// ---------- náufrago ----------
function makePlayer() {
  return {
    x: 0, y: 0, z: 0, vx: 0, vy: 0, anim: 0,
    // 3 corações, como no prompt (cada golpe de rastejador tira meio)
    hp: 6, maxHp: 6, food: 100, inv: 0, hurtT: 0, aboard: true, dead: false, deadT: 0,
    atkT: -1, atkDur: 0.3, combo: 0, queued: false, hitSet: null, aim: 0,
    dodgeT: 0, dodgeCd: 0, dodgeDir: { x: 1, y: 0 }, lantern: false, wading: false,
    lastSafe: { x: 0, y: 0 }, stepT: 0, foodT: 0, starveT: 0, kx: 0, ky: 0,
    // náufrago novo: direção (8), piscar, roupa molhada/suja, pegadas, lenço e cabelo, lanterna
    oct: 2, blinkT: 3, moveAng: Math.PI / 2, wet: 0, wetLow: 0, dirt: 0, dirtType: 0,
    stride: 0, footSide: 1, lpx: null, lpy: null, scarf: null, tail: null, hemL: null, hemR: null, knot: null,
    lanSw: 0, lanSwV: 0, lanPrevX: null, lanPrevV: null, clickMv: null, clickAtk: false, aimLock: null,
    downT: 0,   // caído no chão depois de um golpe forte (cai e levanta)
    race: 'humano', shield: false, shieldT: 0, livesLeft: 0, burnT: 0, ctail: null,
  };
}

const PLAYER_SPEED = 58;
const KNOCK_T = 0.8;   // tempo caído: cai, fica um instante no chão e levanta

// ---------- raças: uma vantagem e um ponto fraco cada (o humano é o equilibrado) ----------
const RACE_RULES = {
  humano: {},
  esqueleto: { foodK: 2.0, maxHp: 4 },                          // fome cai na metade / só 2 corações
  goblin: { speed: 1.12, dodgeCd: 0.42, reachK: 0.75 },          // mais rápido, esquiva volta logo (sempre sobra uma brecha) / braço curto: alcance 25% menor
  tubarao: { wadeOk: true, wadeDmg: 1, landFoodK: 1 / 1.4 },     // água rasa: anda normal e bate +1 / fome 40% maior em terra
  alado: { dodgeSpeed: 1.6, rainSlow: 0.8 },                     // esquiva plana 60% mais longe / chuva: 20% mais lento
  polvo: { atkK: 0.8, knockK: 2 },                              // combo 25% mais rápido (1 / 0,8) / empurrão em dobro
  cogumelo: { glow: true, biomeFood: [0, 3], biomeFoodK: 1 / 1.5 },   // luz própria / fome 50% maior em Dunas e Vulcânica
  brasa: { lavaOk: true, waterBurn: 3 },                        // imune à lava / água rasa: meio coração a cada 3 s
  sapo: { tongue: 34, nightSlow: 0.8 },                          // língua pega fruta de longe / noite: 20% mais lento
  automato: { shield: 12, wetSlow: 0.75 },                       // escudo de 1 golpe a cada 12 s / molhado: 25% mais lento
  gato: { lives: 1, wadeK: 0.6 },                                // sete vidas (1 vez) / água rasa: 40% mais lento
};
function raceRules(p) { return RACE_RULES[p.race] || RACE_RULES.humano; }
// começo da expedição: a raça do visual salvo vale para este náufrago
function applyRace(p) {
  const st = Character.style || Character.load();
  p.race = raceOf(st).id;
  const R = raceRules(p);
  p.maxHp = R.maxHp || 6; p.hp = p.maxHp;
  p.shield = !!R.shield; p.shieldT = 0; p.livesLeft = R.lives || 0; p.burnT = 0;   // o autômato já começa com o escudo pronto
}
// velocidade andando agora (chuva, noite e roupa molhada pesam para algumas raças)
function raceSpeed(p) {
  const R = raceRules(p);
  let k = R.speed || 1;
  if (R.rainSlow && Game.weather.rain > 0.3) k *= R.rainSlow;
  if (R.nightSlow && Game.env && Game.env.night > 0.5) k *= R.nightSlow;
  if (R.wetSlow && (p.wet > 0.35 || p.wading)) k *= R.wetSlow;
  return k;
}

const NO_MOVE = { x: 0, y: 0 };
function playerCenter(p) { return { x: p.x, y: p.y - 9 }; }

function hurtPlayer(p, dmg, fromX, fromY, cause) {
  if (p.inv > 0 || p.dead || p.downed) return false;
  if (p.remote) { p.inv = 0.5; Net.hurtRemote(p, dmg, fromX, fromY, cause); return true; }
  const R = raceRules(p);
  // autômato: o escudo segura um golpe de inimigo (fome, lava e água passam)
  if (p.shield && (!cause || cause === 'combate')) {
    p.shield = false; p.shieldT = 0; p.inv = 0.6;
    Particles.burst(p.x, p.y, 12, 14, { c: [1.4, 1.7, 2.4, 1], add: true, speed: 70, up: 30, grav: 60, life: 0.4 });
    HUD.popup('ESCUDO', p.x, p.y - 30, '#9cc8f0');
    tocarSom('escudo');
    return false;
  }
  p.hp = Math.max(0, p.hp - dmg);
  // fome e água (na brasa) não dão 1 s de invencibilidade contra inimigos
  p.inv = cause === 'fome' || cause === 'agua' ? 0.3 : 1.0; p.hurtT = 0.35;
  const dx = p.x - fromX, dy = p.y - fromY, d = Math.hypot(dx, dy) || 1, kb = 150 * (R.knockK || 1);
  p.kx = dx / d * kb; p.ky = dy / d * kb;
  Game.shake(4, 0.25); Game.hurtFlash = 1;
  Input.rumble(0.6, 180);
  tocarSom('dano');
  Particles.burst(p.x, p.y, 10, 8, { c: [0.55, 0.05, 0.04, 1], speed: 50, up: 40, grav: 160, life: 0.6, lit: true });
  // gato marinheiro: sete vidas, uma vez por expedição levanta com 1 coração
  if (p.hp <= 0 && p.livesLeft > 0) {
    p.livesLeft--; p.hp = 2; p.inv = 1.6;
    if (!p.aboard) { p.downT = KNOCK_T; p.atkT = -1; p.combo = 0; p.queued = false; p.dodgeT = 0; }
    HUD.popup('SETE VIDAS', p.x, p.y - 30, '#f0c46a');
    Particles.burst(p.x, p.y, 10, 12, { c: [1.6, 1.4, 0.7, 1], add: true, speed: 40, up: 50, grav: 40, life: 0.7 });
    tocarSom('sete_vidas');
    return true;
  }
  if (p.hp > 0 && dmg >= 2 && !p.aboard) { p.downT = KNOCK_T; p.atkT = -1; p.combo = 0; p.queued = false; p.dodgeT = 0; }   // golpe forte derruba
  // online: em vez de morrer, cai no chão e espera um amigo levantar
  if (p.hp <= 0 && Net.role) {
    p.downed = true; p.hp = 0; p.atkT = -1; p.combo = 0; p.queued = false; p.dodgeT = 0; p.downT = KNOCK_T * 0.6;
    tocarSom('morte');   // o aviso "VOCÊ CAIU" fica na tela enquanto estiver no chão
    return true;
  }
  if (p.hp <= 0) { p.dead = true; p.deadT = 0; p.atkT = -1; tocarSom('morte'); Game.onDeath(cause || 'combate'); }
  else if (p.hp <= 2) tocarSom('vida_baixa');
  return true;
}

function updatePlayer(p, dt) {
  if (p.inv > 0) p.inv -= dt;
  if (p.hurtT > 0) p.hurtT -= dt;
  if (p.dodgeCd > 0) p.dodgeCd -= dt;
  if (p.dead) { p.deadT += dt; return; }
  // caído (online): deitado até um amigo levantar; sem fome, sem andar
  if (p.downed) { p.downT = KNOCK_T * 0.6; p.moving = false; p.vx = 0; p.vy = 0; p.atkT = -1; p.dodgeT = 0; return; }

  // mantimentos (cada raça gasta num ritmo)
  const R = raceRules(p);
  p.foodT += dt;
  let drain = p.aboard ? 4.5 : 7;
  if (R.foodK) drain *= R.foodK;
  if (!p.aboard && !p.wading && R.landFoodK) drain *= R.landFoodK;   // tubarão: na água rasa não conta como terra
  if (!p.aboard && R.biomeFood) { const ti = terrainAt(p.x, p.y).island; if (ti && R.biomeFood.indexOf(ti.biome) >= 0) drain *= R.biomeFoodK; }
  // autômato: o escudo recarrega sozinho
  if (R.shield && !p.shield && (p.shieldT += dt) >= R.shield) { p.shield = true; p.shieldT = 0; tocarSom('escudo_pronto'); }
  if (p.foodT >= drain) { p.foodT = 0; p.food = Math.max(0, p.food - 1); if (p.food === 20 || p.food === 0) tocarSom('fome'); }
  // passando fome: meio coração a cada 20 s (sem empurrão; se estiver invencível, vem assim que passar)
  if (p.food <= 0) { p.starveT += dt; if (p.starveT > 20 && hurtPlayer(p, 1, p.x, p.y, 'fome')) p.starveT = 0; } else p.starveT = 0;

  // ferramenta na mão: lanterna liga e desliga; as outras (bombas, arco, gancho, pá) são usadas
  if (Input.wasPressed('item') && !p.swim) {
    if (p.aboard || Inv.d.tool === 'lanterna' || typeof Ferramentas === 'undefined') { p.lantern = !p.lantern; tocarSom(p.lantern ? 'lanterna_liga' : 'lanterna_desliga'); }
    else Ferramentas.use(p);
  }
  if (!p.swim) p.stam = Math.min(100, (p.stam == null ? 100 : p.stam) + dt * 20);
  if (p.aboard) { p.swim = false; if (p.burnT > 0) p.burnT = Math.max(0, p.burnT - dt * 0.5); return; }   // brasa seca no barco
  // nadando na água funda: devagar, cansa, sem espada; C mergulha
  if (p.swim) { updateSwim(p, dt, R); return; }
  // caído: sem andar, atacar ou esquivar até levantar (o empurrão do golpe ainda arrasta)
  const down = p.downT > 0;
  if (down) p.downT -= dt;

  // mira: mouse, analógico direito ou direção do movimento
  const c = playerCenter(p);
  // movimento: teclado/controle; sem eles, o clique do mouse
  const mv = down ? NO_MOVE : (Input.move.x || Input.move.y || !p.clickMv) ? Input.move : p.clickMv;
  if (down) {
    // caído não mira
  } else if (p.aimLock != null) {
    p.aim = p.aimLock;
  } else if (Input.lastDevice === 'kb' && Input.mouse.inside) {
    const w = Game.mouseWorld();
    p.aim = Math.atan2(w.y - c.y, w.x - c.x);
  } else if (Math.hypot(Input.aimStick.x, Input.aimStick.y) > 0.3) {
    p.aim = Math.atan2(Input.aimStick.y, Input.aimStick.x);
  } else if (Math.hypot(mv.x, mv.y) > 0.2) {
    p.aim = Math.atan2(mv.y, mv.x);
  }

  // ataque em combo de 3 golpes
  if (!down && (Input.wasPressed('attack') || p.clickAtk)) {
    if (p.atkT < 0 && p.dodgeT <= 0) startSwing(p, 0);
    else if (p.atkT >= 0 && p.atkT > p.atkDur * 0.12) p.queued = true;
  }
  // esquiva
  if (!down && Input.wasPressed('dodge') && p.dodgeT <= 0 && p.dodgeCd <= 0) {
    let dx = mv.x, dy = mv.y;
    if (Math.hypot(dx, dy) < 0.2) { dx = Math.cos(p.aim); dy = Math.sin(p.aim); }
    const l = Math.hypot(dx, dy) || 1;
    p.dodgeDir = { x: dx / l, y: dy / l };
    p.dodgeT = 0.3; p.dodgeCd = R.dodgeCd || 0.55; p.inv = Math.max(p.inv, 0.3); p.atkT = -1; p.queued = false;
    tocarSom('esquiva');
    Particles.burst(p.x, p.y, 1, 6, { c: Game.dustColor(p.x, p.y), speed: 30, up: 10, grav: 40, life: 0.5, lit: true, w: 2, h: 1 });
  }

  let vx = 0, vy = 0;
  if (p.dodgeT > 0) {
    p.dodgeT -= dt;
    const ds = 170 * (R.dodgeSpeed || 1);   // alado plana mais longe
    vx = p.dodgeDir.x * ds; vy = p.dodgeDir.y * ds;
  } else if (p.atkT >= 0) {
    p.atkT += dt;
    const lunge = p.atkT < p.atkDur * 0.5 ? 55 : 0;
    vx = Math.cos(p.aim) * lunge + mv.x * 12; vy = Math.sin(p.aim) * lunge + mv.y * 12;
    const hs = p.atkDur * 0.22, he = p.atkDur * 0.6;
    if (p.atkT >= hs && p.atkT <= he) swingHits(p);
    if (p.atkT >= p.atkDur) {
      if (p.queued && p.combo < 2) startSwing(p, p.combo + 1);
      else { p.atkT = -1; p.combo = 0; }
    }
  } else {
    const sp = PLAYER_SPEED * raceSpeed(p);
    vx = mv.x * sp; vy = mv.y * sp;
  }
  const ivx = vx, ivy = vy;   // intenção (sem o empurrão), para o lado que o corpo olha
  // empurrão de dano
  vx += p.kx; vy += p.ky;
  const kd = Math.exp(-10 * dt); p.kx *= kd; p.ky *= kd;

  const t0 = terrainAt(p.x, p.y);
  p.wading = t0.h < 0;
  if (p.wading && p.dodgeT <= 0 && !R.wadeOk) { const k = 0.55 * (R.wadeK || 1); vx *= k; vy *= k; }   // tubarão anda normal; gato atola

  // movimento com colisão (eixo por eixo para deslizar nas bordas)
  const walk = (x, y) => { const t = terrainAt(x, y); return t.h > -4.2 && !(Mundo2.wall && Mundo2.wall(x, y)); };
  p.vx = vx; p.vy = vy;   // a câmera que antecipa e as plantas leem isto
  const nx = p.x + vx * dt;
  const okX = walk(nx, p.y); if (okX) p.x = nx;
  const ny = p.y + vy * dt;
  const okY = walk(p.x, ny); if (okY) p.y = ny;
  // andar para dentro da água funda (teclado ou analógico) vira nado depois de um instante
  const pushing = (Input.move.x || Input.move.y) && !down && p.dodgeT <= 0 && p.atkT < 0;
  if (pushing && (!okX || !okY) && terrainAt(p.x + vx * dt * 4, p.y + vy * dt * 4).h <= -4.2 && Game.scene === 'mar') {
    p.swimPush = (p.swimPush || 0) + dt;
    if (p.swimPush > 0.3) { p.swim = true; p.swimPush = 0; p.x += vx * dt * 3; p.y += vy * dt * 3; tocarSom('respingo'); Game.splat(p.x, p.y, 6, 1); if (!Game.hintsShown.nadar) Game.showHint('nadar'); }
  } else p.swimPush = 0;
  World.pushOut(p, 4);

  const t = terrainAt(p.x, p.y);
  p.z = Math.max(0, t.h);
  // filho da brasa: a água rasa apaga aos poucos (meio coração a cada 3 s dentro dela)
  if (R.waterBurn) {
    if (p.wading) {
      p.burnT += dt;
      // vapor branco subindo do corpo (dá para ver na areia clara e na água)
      if (Math.random() < dt * 26) { const sz = 1 + Math.random() * 1.2; Particles.add({ x: p.x + (Math.random() - 0.5) * 7, y: p.y, z: 3 + Math.random() * 9, vz: 20, vx: (Math.random() - 0.5) * 8, life: 0.8, c: [0.96, 0.96, 0.98, 0.7], w: sz, h: sz, drag: 1, lit: true }); }
      if (p.burnT >= R.waterBurn && hurtPlayer(p, 1, p.x, p.y, 'agua')) p.burnT = 0;   // só zera quando queimou de verdade
    } else p.burnT = Math.max(0, p.burnT - dt * 0.5);
  }
  // lava queima e devolve para o último lugar seguro (longe da beira), sem empurrão de volta para ela
  // (o filho da brasa atravessa a lava sem se queimar)
  if (t.lava > 0.45 && !R.lavaOk && !Inv.hasRelic('brasa')) {
    Particles.burst(p.x, p.y, 2, 10, { c: [3, 1.2, 0.2, 1], add: true, speed: 40, up: 50, grav: 60, life: 0.6 });
    hurtPlayer(p, 2, p.x, p.y, 'lava');
    p.x = p.lastSafe.x; p.y = p.lastSafe.y; p.kx = 0; p.ky = 0; p.dodgeT = 0;
    p.z = Math.max(0, heightAt(p.x, p.y));
    if (typeof Click !== 'undefined') Click.target = null;
  } else if (t.h > 0.5 && t.lava < 0.02 && farFromLava(p.x, p.y)) { p.lastSafe.x = p.x; p.lastSafe.y = p.y; }

  // para onde o corpo olha (8 direções): golpe = mira, esquiva = direção dela, andando = caminho,
  // parado = cursor do mouse ou analógico direito
  const moving = Math.hypot(vx, vy) > 5;
  const intent = Math.hypot(ivx, ivy) > 5;
  if (intent) p.moveAng = Math.atan2(ivy, ivx);
  let fa = null;
  if (p.atkT >= 0) fa = p.aim;
  else if (p.dodgeT > 0) fa = Math.atan2(p.dodgeDir.y, p.dodgeDir.x);
  else if (intent) fa = p.moveAng;
  else if ((Input.lastDevice === 'kb' && Input.mouse.inside) || Math.hypot(Input.aimStick.x, Input.aimStick.y) > 0.3) fa = p.aim;
  if (fa !== null && !down) Naufrago.face(p, fa);
  // passos no ritmo da velocidade: na água rasa mais devagar (o tubarão não atola, o gato atola mais)
  const wadeK = p.wading && !R.wadeOk ? Math.pow(0.55 * (R.wadeK || 1), 0.6) : 1;
  p.anim = moving ? p.anim + dt * 16 * wadeK : 0;
  p.moving = moving;

  // passos: poeira na areia, respingos na água rasa
  if (moving && p.dodgeT <= 0) {
    p.stepT += dt;
    if (p.stepT > 0.28) {
      p.stepT = 0;
      if (p.wading) { Game.splat(p.x, p.y, 3, 0.5); Particles.burst(p.x, p.y, 1, 4, { c: [0.75, 0.85, 0.9, 0.8], speed: 20, up: 25, grav: 120, life: 0.4, lit: true }); tocarSom('passo_agua'); }
      else { Particles.burst(p.x, p.y, 0.5, 2, { c: Game.dustColor(p.x, p.y), speed: 12, up: 6, grav: 30, life: 0.45, lit: true }); tocarSom('passo'); }
    }
  }
}

// lugar seguro para voltar depois de pisar na lava: sem lava a 6 unidades em volta
function farFromLava(x, y) {
  for (const [dx, dy] of [[6, 0], [-6, 0], [0, 6], [0, -6]]) if (terrainAt(x + dx, y + dy).lava > 0.1) return false;
  return true;
}

function startSwing(p, combo) {
  p.combo = combo; p.atkT = 0; p.queued = false; p.hitSet = new Set();
  const RR = raceRules(p);
  p.atkDur = (combo === 2 ? 0.4 : 0.28) * (RR.atkK || 1);   // polvo: combo mais rápido
  tocarSom('espada');
  // rastro do golpe: arco de faíscas claras na direção da mira
  const c = playerCenter(p);
  Plantas.swingLeaves(c.x, c.y + 9, p.aim, (combo === 2 ? 26 : 23) * (RR.reachK || 1));
  const span = combo === 2 ? 1.5 : 1.1, dirS = combo % 2 ? -1 : 1;
  for (let i = 0; i < 14; i++) {
    const f = i / 13;
    const a = p.aim + dirS * (f - 0.5) * span * 2;
    const r = (17 + Math.sin(f * Math.PI) * 4) * (RR.reachK || 1);   // o rastro mostra o alcance (curto no goblin)
    Particles.add({ x: c.x + Math.cos(a) * r, y: c.y + Math.sin(a) * r, z: 0, life: 0.09 + f * 0.07, c: [1.6, 1.55, 1.4, 0.75], add: true, w: 2, h: 2, drag: 0 });
  }
}

function swingHits(p) {
  const c = playerCenter(p);
  const R = raceRules(p);
  const reach = (p.combo === 2 ? 26 : 23) * (R.reachK || 1), arc = p.combo === 2 ? 1.25 : 1.0;   // goblin: braço curto
  const dmg = (p.combo === 2 ? 2 : 1) + (R.wadeDmg && p.wading ? R.wadeDmg : 0) + Math.max(0, Inv.swordDmg() - 1);   // espada da forja e o Dente do Engolidor
  for (const e of Game.activeEnemies) {
    if (e.dead || p.hitSet.has(e)) continue;
    const ex = e.x, ey = e.y - (e.kind === 'ember' ? 9 : 2);
    const dx = ex - c.x, dy = ey - c.y, d = Math.hypot(dx, dy);
    if (d > reach + e.r) continue;
    if (d > 6 && Math.abs(angDiff(p.aim, Math.atan2(dy, dx))) > arc) continue;
    p.hitSet.add(e);
    if (enemyBlocks(e, c.x, c.y)) continue;
    hitEnemy(e, dmg, Math.cos(p.aim), Math.sin(p.aim), p.combo === 2);
    if (e.net) Net.hitRemote(e, dmg, Math.cos(p.aim), Math.sin(p.aim), p.combo === 2);   // amigo: o anfitrião aplica no inimigo de verdade
  }
}

// fantasma meio sumido não leva golpe; caranguejo de coral segura golpe pela frente (casco duro)
function enemyBlocks(e, fx, fy) {
  if (e.biome === 7 && e.ghostA != null && e.ghostA < 0.6) { HUD.popup('SUMIU', e.x, e.y - 14, '#9fb8c8'); return true; }
  if (e.biome === 5 && e.state !== 'stun' && Math.abs(angDiff(e.ang, Math.atan2(fy - e.y, fx - e.x))) < 0.9) {
    HUD.popup('CASCO DURO', e.x, e.y - 14, '#e0b08a'); tocarSom('escudo');
    Particles.burst(e.x, e.y, 4, 6, { c: [2.2, 2, 1.6, 1], add: true, speed: 60, up: 20, grav: 100, life: 0.25 });
    e.state = 'recover'; e.t = 0.35;
    return true;
  }
  return false;
}

// ---------- barco ----------
function makeBoat() {
  return { x: 0, y: 0, ang: 0, v: 0, vl: 0, sail: 0, hull: 100, hullMax: 100, water: 0, fire: 0, roll: 0, heel: 0, turn: 0, rowT: 0, wakeT: 0, boom: 0, luff: 0, t: 0, bump: 0, sailDir: 0, course: null, furl: false, landAt: null, landAtT: 0 };
}

// eficiência da vela pelo ângulo em relação ao vento (0 = contra o vento)
function sailPolar(theta) {
  const d = theta * 180 / Math.PI, up = typeof Inv !== 'undefined' && Inv.d ? Inv.upwind() : 38;
  if (d < up) return 0;
  if (d < 60) return (d - up) / (60 - up) * 0.75;
  if (d < 105) return 0.75 + (d - 60) / 45 * 0.25;
  return 1.0 - (d - 105) / 75 * 0.3;
}

// pontos do casco (proa, popa e laterais) para checar encalhe
const HULL_TIERS = [
  [[22, 0], [-20, 0], [6, 9], [6, -9], [-10, 8], [-10, -8]],
  [[27, 0], [-27, 0], [8, 10], [8, -10], [-13, 9.5], [-13, -9.5]],
  [[36, 0], [-34, 0], [10, 12], [10, -12], [-16, 11.5], [-16, -11.5]],
];
let HULL_PTS = HULL_TIERS[0];
// quanto o casco está enfiado na terra (0 = livre)
function hullPen(x, y, ang) {
  const hx = Math.cos(ang), hy = Math.sin(ang);
  let pen = 0;
  for (const [lx, ly] of HULL_PTS) {
    const h = terrainAt(x + hx * lx - hy * ly, y + hy * lx + hx * ly).h;
    if (h > -1.0) pen += h + 1.0;
  }
  return pen;
}

// rumo por clique contra o vento: ângulo do bordo (o melhor avanço contra o vento desta vela)
const TACK_ANG = Math.PI / 3;
// fim do rumo: recolhe a vela; se o clique foi na terra, desembarca quando a terra estiver perto
function endCourse(b) {
  const C = b.course;
  if (!C) return;
  if (C.land) { b.landAt = C.land; b.landAtT = 5; }
  b.course = null; b.furl = true;
}

function updateBoat(b, dt, driver) {
  b.t += dt;
  const W = Game.wind, ws = Math.hypot(W.x, W.y) || 0.001;
  let hx = Math.cos(b.ang), hy = Math.sin(b.ang);
  const wx = W.x / ws, wy = W.y / ws;
  const theta = Math.acos(clamp(-(hx * wx + hy * wy), -1, 1));
  const side = (hx * wy - hy * wx) > 0 ? 1 : -1;
  const pol = sailPolar(theta);
  if (driver) {
    let mv = Input.move;
    const manual = Math.abs(mv.x) > 0.35 || Math.abs(mv.y) > 0.35;
    if (manual) b.course = null;
    if (Math.abs(mv.y) > 0.35) b.furl = false;     // mexeu na vela: ela é sua de novo
    // rumo por clique: o leme vira sozinho para o ponto, a vela sobe para ir e desce a tempo de parar
    if (b.course) {
      const C = b.course;
      const dx = C.x - b.x, dy = C.y - b.y, d = Math.hypot(dx, dy);
      C.t = (C.t || 0) + dt;
      if (C.best == null || d < C.best - 4) { C.best = d; C.t = 0; }
      if (d < (C.land ? 14 : 24) || C.t > 10) endCourse(b);
      else {
        // contra o vento não dá para ir reto: bordeja em zigue-zague a 60 graus do vento
        const want = Math.atan2(dy, dx), up = Math.atan2(-W.y, -W.x), rel = angDiff(up, want);
        let head = want;
        if (Math.abs(rel) < TACK_ANG) {
          if (!C.tack) C.tack = rel >= 0 ? 1 : -1;
          else if (C.tack * rel < -0.18) C.tack = -C.tack;
          head = up + C.tack * TACK_ANG;
        } else C.tack = 0;
        // recifes: com pedra no caminho, vira para o desvio mais curto que deixa a passagem livre
        let blocked = false;
        const rocks = typeof Mar !== 'undefined' ? Mar.rocksNear(b.x, b.y, 70 + 2.4 * Math.abs(b.v)) : [];
        if (rocks.length) {
          const L = Math.min(d, 46 + 2.2 * Math.abs(b.v)), NEED = 14;
          const clear = a => {
            const ux = Math.cos(a), uy = Math.sin(a);
            let m = 1e9;
            for (const r of rocks) {
              const rx = r.x - b.x, ry = r.y - b.y, t = rx * ux + ry * uy;
              if (t < 4 || t > L + r.r) continue;
              m = Math.min(m, Math.abs(rx * uy - ry * ux) - r.r);
            }
            return m;
          };
          if (clear(head) < NEED) {
            let pick = null, bestA = head, bestM = -1e9;
            for (const off of [0.2, 0.4, 0.6, 0.8, 1.0, 1.25, 1.5, 1.8]) {
              for (const sg of (C.dodge || 1) > 0 ? [1, -1] : [-1, 1]) {
                const a = head + off * sg, m = clear(a);
                if (m >= NEED) { pick = a; C.dodge = sg; break; }
                if (m > bestM) { bestM = m; bestA = a; }
              }
              if (pick != null) break;
            }
            head = pick != null ? pick : bestA;
            blocked = pick == null;
          } else C.dodge = 0;
        }
        const da = angDiff(b.ang, head);
        // freia antes: perto do alvo, com terra logo à frente da proa ou sem passagem entre as pedras
        let goal = d < 2.4 * Math.abs(b.v) + 12 || blocked ? 0 : 1;
        if (goal) for (let s = 24, look = 24 + 2 * Math.abs(b.v); s <= look; s += 6) if (heightAt(b.x + hx * s, b.y + hy * s) > -2.5) { goal = 0; break; }
        mv = { x: clamp(da * 1.8, -1, 1), y: b.sail > goal + 0.04 ? 1 : b.sail < goal - 0.04 ? -1 : 0 };
      }
    }
    // depois de chegar, a vela continua descendo até o barco parar (W solta de novo)
    if (!b.course && b.furl) {
      if (b.sail <= 0) b.furl = false;
      else mv = { x: mv.x, y: 1 };
    }
    const s0 = b.sail;
    if (mv.y < -0.35) b.sail = Math.min(1, b.sail + dt * 0.7);
    if (mv.y > 0.35) b.sail = Math.max(0, b.sail - dt * 0.9);
    const sailDir = b.sail > s0 ? 1 : b.sail < s0 ? -1 : 0;
    if (sailDir && sailDir !== b.sailDir) tocarSom(sailDir > 0 ? 'vela_soltar' : 'vela_recolher');
    b.sailDir = sailDir;
    const turnMax = (0.35 + Math.min(1, Math.abs(b.v) / 45) * 0.85) * (Inv.d ? Inv.turnK() : 1);
    b.turn = lerp(b.turn, mv.x * turnMax, 1 - Math.exp(-5 * dt));
    // remar: impulso curto, funciona contra o vento
    b.rowT -= dt;
    if (Input.isDown('dodge') && b.rowT <= 0) {
      b.rowT = 0.6;
      if (b.v < 30) b.v = Math.min(30, b.v + 16);
      for (const s of [-1, 1]) {
        const ox = b.x + hx * 2 - hy * 12 * s, oy = b.y + hy * 2 + hx * 12 * s;
        Game.splat(ox, oy, 3, 0.9);
        Particles.burst(ox, oy, 1, 3, { c: [0.8, 0.88, 0.92, 0.8], speed: 18, up: 20, grav: 110, life: 0.35, lit: true });
      }
      tocarSom('remo');
    }
  } else {
    b.course = null; b.furl = false; b.landAt = null;
    // sem ninguém no leme o barco fica ancorado: vela recolhida e parado
    b.turn = lerp(b.turn, 0, 1 - Math.exp(-3 * dt));
    b.sail = Math.max(0, b.sail - dt * 0.5);
    b.sailDir = 0;
  }
  const pen0 = hullPen(b.x, b.y, b.ang);
  // leme: a curva não pode enfiar o casco mais fundo na terra
  const pa = b.ang;
  b.ang += b.turn * dt;
  if (b.turn !== 0) {
    const penT = hullPen(b.x, b.y, b.ang);
    if (penT > 0 && penT > pen0 + 0.01) { b.ang = pa; b.turn *= 0.3; }
  }
  hx = Math.cos(b.ang); hy = Math.sin(b.ang);
  const target = Math.min(130, ws * 3.1 * pol * b.sail * (Inv.d ? Inv.speedK() : 1) * (1 - (b.water || 0) / 210));
  if (b.v < target) b.v += (target - b.v) * (1 - Math.exp(-0.55 * dt));
  else b.v += (target - b.v) * (1 - Math.exp(-(driver ? 0.45 : 1.6) * dt));
  // deriva lateral pelo vento (a quilha segura a maior parte); ancorado, não deriva
  const perp = -hy * W.x + hx * W.y;
  b.vl = lerp(b.vl, driver ? perp * 0.05 * (0.3 + b.sail) * (Inv.d ? Inv.leewayK() : 1) : 0, 1 - Math.exp(-1.5 * dt));
  if (!driver) b.v += (0 - b.v) * (1 - Math.exp(-1.2 * dt));
  // online: cada tripulante remando empurra um pouco (até 24 + 5 por remador)
  if (b.crewRow > 0) { const cap = 24 + 5 * b.crewRow; if (b.v < cap) b.v = Math.min(cap, b.v + 16 * b.crewRow * dt); }
  // vela vai para o lado de sotavento; no contra-vento ela paneja
  const boomTarget = -side * (0.15 + Math.min(1.35, theta * 0.48));
  b.luff = pol <= 0.05 && b.sail > 0.05 ? 1 : 0;
  b.boom = lerp(b.boom, boomTarget + (b.luff ? Math.sin(b.t * 17) * 0.35 : 0), 1 - Math.exp(-4 * dt));

  const px = b.x, py = b.y;
  const pen1 = hullPen(b.x, b.y, b.ang);
  b.x += (hx * b.v - hy * b.vl) * dt;
  b.y += (hy * b.v + hx * b.vl) * dt;
  // encalhe: o movimento só é recusado se enfia o casco mais fundo
  const pen2 = hullPen(b.x, b.y, b.ang);
  if (pen2 > 0 && pen2 > pen1 + 0.01) {
    b.x = px; b.y = py;
    if (b.course) endCourse(b);
    const sp = Math.abs(b.v);
    if (sp > 32 && b.bump <= 0) {
      b.hull = Math.max(0, b.hull - (sp - 30) * 0.7);
      Game.shake(5, 0.3); Input.rumble(0.8, 220); tocarSom('casco');
      Particles.burst(b.x + hx * 20, b.y + hy * 20, 2, 10, { c: [0.55, 0.38, 0.22, 1], speed: 40, up: 30, grav: 120, life: 0.7, lit: true });
      b.bump = 0.6;
      if (b.hull <= 0) Game.onShipwreck();
    } else if (sp > 6 && b.bump <= 0) { tocarSom('casco_raspa'); b.bump = 0.5; }
    b.v = -b.v * 0.15;
  }
  // casco enfiado na areia: o mar empurra devagar para a parte funda
  const penNow = hullPen(b.x, b.y, b.ang);
  if (penNow > 0) {
    let gx = 0, gy = 0;
    for (const [lx, ly] of HULL_PTS) {
      const qx = b.x + hx * lx - hy * ly, qy = b.y + hy * lx + hx * ly;
      if (terrainAt(qx, qy).h <= -1.0) continue;
      gx += terrainAt(qx + 2, qy).h - terrainAt(qx - 2, qy).h;
      gy += terrainAt(qx, qy + 2).h - terrainAt(qx, qy - 2).h;
    }
    const gl = Math.hypot(gx, gy);
    if (gl > 0.0001) {
      const nx = b.x - gx / gl * 14 * dt, ny = b.y - gy / gl * 14 * dt;
      if (hullPen(nx, ny, b.ang) <= penNow) { b.x = nx; b.y = ny; }
    }
  }
  if (b.bump > 0) b.bump -= dt;
  // o casco é consertado devagar enquanto o náufrago descansa em terra (até ter estaleiro)
  if (!driver && b.hull < (b.hullMax || 100) * 0.5 && !Game.player.aboard) b.hull = Math.min((b.hullMax || 100) * 0.5, b.hull + dt * 1.0);

  // esteira: rastro contínuo atrás da popa e ondas da proa
  b.wakeT -= dt;
  const sp = Math.abs(b.v);
  if (sp > 6 && b.wakeT <= 0) {
    b.wakeT = sp > 40 ? 1 / 60 : 0.035;
    const sx = b.x - hx * 21, sy = b.y - hy * 21;
    Game.splat(sx, sy, 4, 0.16 + sp / 220);
    Game.splat(b.x + hx * 20 - hy * 5, b.y + hy * 20 + hx * 5, 3, 0.08 + sp / 420);
    Game.splat(b.x + hx * 20 + hy * 5, b.y + hy * 20 - hx * 5, 3, 0.08 + sp / 420);
    if (sp > 20 && Math.random() < 0.5) Particles.add({ x: sx + (Math.random() - 0.5) * 6, y: sy + (Math.random() - 0.5) * 6, z: 0.5, life: 1.2 + Math.random(), c: [0.9, 0.95, 1.0, 0.55], lit: true, w: 1, h: 1, drag: 2, vx: -hx * 8, vy: -hy * 8 });
  }
  // rastro de espuma que fica para trás (desenhado na água)
  b.trailT = (b.trailT || 0) - dt;
  if (!b.trail) b.trail = [];
  if (sp > 10 && b.trailT <= 0) {
    b.trailT = 0.1;
    b.trail.push({ x: b.x - hx * 20, y: b.y - hy * 20, t: 0, s: Math.min(1, sp / 70) });
  }
  for (let i = b.trail.length - 1; i >= 0; i--) { const q = b.trail[i]; q.t += dt; if (q.t > 6) b.trail.splice(i, 1); }
}

// ---------- inimigos ----------
let _enemyId = 1;
function makeEnemy(kind, x, y, biome, rng) {
  const e = {
    id: _enemyId++, kind, x, y, z: 0, vx: 0, vy: 0, biome, home: { x, y }, ang: rng() * Math.PI * 2,
    state: 'wander', t: rng() * 2, tx: x, ty: y, flash: 0, dead: false, deadT: 0, anim: rng() * 10, bob: rng() * 6,
    kx: 0, ky: 0, lungeX: 0, lungeY: 0, hitDone: false,
  };
  if (kind === 'crawler') { e.hp = e.maxHp = 3; e.r = 6; }
  else { e.hp = e.maxHp = 2; e.r = 5; }
  return e;
}

// golpe com mais peso: o 3º golpe do combo congela mais, treme mais e solta mais faísca
function hitEnemy(e, dmg, dx, dy, heavy, quiet) {
  e.hp -= dmg; e.flash = 0.12;
  e.kx = dx * (heavy ? 175 : 140); e.ky = dy * (heavy ? 175 : 140);
  e.state = 'stun'; e.t = 0.3;
  if (!quiet) {
    Game.shake(heavy ? 3.5 : 2, heavy ? 0.16 : 0.1); Game.hitStop = heavy ? 0.09 : 0.045;
    Input.rumble(heavy ? 0.6 : 0.35, heavy ? 130 : 80);
  }
  tocarSom(heavy ? 'acerto_forte' : 'acerto');
  // faíscas na direção do corte
  const ca = Math.atan2(dy, dx), ns = heavy ? 12 : 6;
  for (let i = 0; i < ns; i++) {
    const a = ca + (Math.random() - 0.5) * 0.9, sp = 60 + Math.random() * (heavy ? 120 : 70);
    Particles.add({ x: e.x, y: e.y - 2, z: 4, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: 10 + Math.random() * 30, grav: 140, drag: 2.5, life: 0.16 + Math.random() * 0.16, c: [3.2, 2.6, 1.6, 1], add: true, w: 1.5, h: 1 });
  }
  e.dustT = heavy ? 0.3 : 0.18;   // poeira enquanto escorrega no empurrão
  if (Settings.data.danoNum && !quiet) HUD.popup('-' + dmg, e.x, e.y - 16, heavy ? '#ffcf6e' : '#ece6d8');
  const col = e.kind === 'ember' ? [3.2, 1.3, 0.25, 1] : [0.85, 0.75, 0.45, 1];
  Particles.burst(e.x, e.y, e.kind === 'ember' ? 9 : 3, 7, { c: col, add: e.kind === 'ember', speed: 60, up: 40, grav: 150, life: 0.45, lit: e.kind !== 'ember' });
  if (e.hp <= 0) {
    e.dead = true; e.deadT = 0;
    Game.stats.kills++;
    tocarSom('inimigo_morre');
    if (e.kind === 'ember') {
      Particles.burst(e.x, e.y, 9, 26, { c: [3.5, 1.4, 0.3, 1], add: true, speed: 90, up: 60, grav: 90, life: 0.9 });
      Game.flashLights.push({ x: e.x, y: e.y, z: 10, r: 120, c: [3, 1.3, 0.3], t: 0, life: 0.35 });
    } else {
      Particles.burst(e.x, e.y, 3, 16, { c: [0.35, 0.3, 0.22, 1], speed: 55, up: 50, grav: 160, life: 0.7, lit: true, w: 2, h: 1 });
    }
    if (Net.role !== 'guest' && Math.random() < 0.35) Game.dropFruit(e.x, e.y);
  }
}

function updateEnemy(e, dt, p) {
  if (e.dead) { e.deadT += dt; return; }
  if (e.flash > 0) e.flash -= dt;
  e.anim += dt;
  const night = Game.env ? Game.env.night : 0;
  const onLand = !p.aboard && !p.dead && !p.downed;
  const dx = p.x - e.x, dy = (p.y - (e.kind === 'ember' ? 4 : 0)) - e.y, dist = Math.hypot(dx, dy);
  const sense = (e.kind === 'ember' ? 120 : 95) + night * (p.lantern ? 70 : -20);
  let speed = 0, mvx = 0, mvy = 0;
  // ilhas novas: esporado só anda quando ninguém olha (de dia, ou na luz da lanterna); fantasma some e volta
  if (e.biome === 6) {
    e.frozen = onLand && dist < 150 && (night < 0.45 || (p.lantern && dist < 95)) && Math.abs(angDiff(p.aim, Math.atan2(-dy, -dx))) < 1.2;
    if (e.frozen) {
      if (e.state === 'tell' || e.state === 'lunge') { e.state = 'chase'; e.t = 0.3; }
      const kd0 = Math.exp(-12 * dt); e.kx *= kd0; e.ky *= kd0;
      e.x += e.kx * dt; e.y += e.ky * dt; World.pushOut(e, e.r - 1);
      return;
    }
  }
  if (e.biome === 7) {
    e.ghostT = (e.ghostT == null ? Math.random() * 5 : e.ghostT) + dt;
    const ph = e.ghostT % 5;
    e.ghostA = ph < 0.5 ? ph * 2 : ph < 3 ? 1 : ph < 3.5 ? 1 - (ph - 3) * 2 : 0;
    if (e.ghostA < 0.6 && (e.state === 'tell' || e.state === 'lunge')) { e.state = 'chase'; e.t = 0.3; }
  }
  e.t -= dt;
  switch (e.state) {
    case 'wander':
      if (e.t <= 0) {
        e.t = 2 + Math.random() * 2.5;
        const a = Math.random() * Math.PI * 2, r = Math.random() * 55;
        e.tx = e.home.x + Math.cos(a) * r; e.ty = e.home.y + Math.sin(a) * r;
      }
      { const ddx = e.tx - e.x, ddy = e.ty - e.y, dd = Math.hypot(ddx, ddy); if (dd > 3) { mvx = ddx / dd; mvy = ddy / dd; speed = 20; } }
      if (onLand && dist < sense) { e.state = 'chase'; tocarSom('inimigo_alerta'); }
      break;
    case 'chase': {
      if (!onLand || dist > sense * 1.6) { e.state = 'wander'; e.t = 0; break; }
      const want = e.kind === 'ember' ? 46 : 30;
      if (dist > want) { mvx = dx / dist; mvy = dy / dist; speed = e.kind === 'ember' ? 34 : 44 + night * 10; if (e.biome === 4) speed *= 1 + TIDE_H / 4.5; if (e.biome === 6) speed *= 1.35; }
      else if (e.kind === 'ember' && dist < want - 14) { mvx = -dx / dist; mvy = -dy / dist; speed = 24; }
      if (dist < want + 6 && !(e.biome === 7 && e.ghostA < 0.6)) { e.state = 'tell'; e.t = e.kind === 'ember' ? 0.7 : 0.65; e.tellDur = e.t; tocarSom('inimigo_aviso'); }
      break;
    }
    case 'tell':
      // aviso antes do ataque: para, treme e brilha
      if (e.t <= 0) {
        e.state = 'lunge'; e.t = e.kind === 'ember' ? 0.32 : 0.24; e.hitDone = false;
        const l = dist || 1; e.lungeX = dx / l; e.lungeY = dy / l;
        tocarSom('inimigo_bote');
      }
      e.ang = lerp(e.ang, e.ang + angDiff(e.ang, Math.atan2(dy, dx)), 1 - Math.exp(-10 * dt));
      break;
    case 'lunge':
      mvx = e.lungeX; mvy = e.lungeY; speed = e.kind === 'ember' ? 150 : 175;
      if (!e.hitDone && dist < e.r + 6) { e.hitDone = true; hurtPlayer(p, e.kind === 'ember' ? 2 : 1, e.x, e.y, 'combate'); }
      if (e.t <= 0) { e.state = 'recover'; e.t = e.kind === 'ember' ? 0.8 : 0.7; }
      break;
    case 'recover':
      if (e.t <= 0) e.state = onLand && dist < sense ? 'chase' : 'wander';
      break;
    case 'stun':
      if (e.t <= 0) e.state = 'chase';
      break;
  }
  let vx = mvx * speed + e.kx, vy = mvy * speed + e.ky;
  if (e.dustT > 0) {
    e.dustT -= dt;
    if (Math.hypot(e.kx, e.ky) > 30 && Math.random() < dt * 40) {
      const c = Game.dustColor(e.x, e.y);
      Particles.add({ x: e.x + (Math.random() - 0.5) * 6, y: e.y + (Math.random() - 0.5) * 3, z: 1, vx: -e.kx * 0.08 + (Math.random() - 0.5) * 12, vy: -e.ky * 0.08, vz: 8 + Math.random() * 8, grav: 30, drag: 2, life: 0.5 + Math.random() * 0.3, c: [c[0], c[1], c[2], 0.6], lit: true, w: 2, h: 1 });
    }
  }
  const kd = Math.exp(-9 * dt); e.kx *= kd; e.ky *= kd;
  if (speed > 1 && e.state !== 'lunge') e.ang = e.ang + angDiff(e.ang, Math.atan2(mvy, mvx)) * (1 - Math.exp(-8 * dt));
  // brasas ficam em terra firme; rastejadores entram no raso (mais devagar), nunca na lava
  const shallow = e.kind === 'crawler' ? -2.6 : 0.8;
  const ok = (x, y) => { const t = terrainAt(x, y); return t.h > shallow && t.lava < 0.2; };
  if (e.kind === 'crawler' && terrainAt(e.x, e.y).h < 0) { vx *= 0.6; vy *= 0.6; }
  const nx = e.x + vx * dt; if (ok(nx, e.y)) e.x = nx; else e.kx = 0;
  const ny = e.y + vy * dt; if (ok(e.x, ny)) e.y = ny; else e.ky = 0;
  World.pushOut(e, e.r - 1);
  const t = terrainAt(e.x, e.y);
  e.z = Math.max(0, t.h);
  if (e.kind === 'ember' && Math.random() < dt * 8) Particles.add({ x: e.x + (Math.random() - 0.5) * 6, y: e.y, z: 9 + Math.random() * 4, vz: 12, life: 0.6, c: [3, 1.1, 0.2, 0.9], add: true, drag: 0.5, vx: (Math.random() - 0.5) * 6 });
}
