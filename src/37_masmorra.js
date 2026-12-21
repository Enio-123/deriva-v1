// ============================================================
// MASMORRAS (etapa 5): cena 2D vista de cima, sala por sala (como os
// clássicos de aventura). Cada ilha com masmorra gera a sua da semente:
// 8 a 11 salas, chave pequena e porta trancada, chave grande e porta do
// chefe, sala da ferramenta, quebra-cabeça de blocos e placas, sala
// secreta atrás de parede rachada (bomba), salas escuras (lanterna) e o
// chefe do tipo da ilha, que guarda a relíquia.
// Decisão: a masmorra é 2D (canvas) em vez de terreno WebGL trocado:
// fica mais robusta e permite portas, blocos e chefes com regras próprias.
// ============================================================
const MZ_T = 16, MZ_W = 27, MZ_H = 15;          // tamanho do ladrilho e da sala (em ladrilhos)
const MZ_DOOR = { n: [13, 0], s: [13, MZ_H - 1], w: [0, 7], e: [MZ_W - 1, 7] };
const MZ_DIRS = { n: [0, -1, 's'], s: [0, 1, 'n'], w: [-1, 0, 'e'], e: [1, 0, 'w'] };
const MZ_THEMES = {
  0: { name: 'Templo de Areia', floor: [0.74, 0.62, 0.44], wall: [0.5, 0.4, 0.27], top: [0.8, 0.68, 0.5], boss: 'engolidor', bossName: 'O ENGOLIDOR', tool: 'bombas', foes: ['escorpiao', 'escorpiao', 'brasa'], amb: 0.8 },
  1: { name: 'Estação Abandonada', floor: [0.38, 0.38, 0.4], wall: [0.42, 0.24, 0.18], top: [0.62, 0.38, 0.28], boss: 'zelador', bossName: 'ZELADOR DA ESTAÇÃO', tool: 'gancho', foes: ['drone', 'escorpiao'], amb: 0.74 },
  3: { name: 'Fornalha', floor: [0.22, 0.2, 0.2], wall: [0.27, 0.25, 0.25], top: [0.42, 0.38, 0.36], boss: 'brasa', bossName: 'CORAÇÃO DE BRASA', tool: 'pa', foes: ['brasa', 'escorpiao'], amb: 0.62, lava: true },
  4: { name: 'Palácio Afundado', floor: [0.6, 0.58, 0.52], wall: [0.46, 0.47, 0.44], top: [0.7, 0.69, 0.63], boss: 'coroa', bossName: 'COROA DE CORAL', tool: 'arco', foes: ['afogado', 'caranguejo'], amb: 0.76, water: true },
  6: { name: 'Ninho de Esporos', floor: [0.25, 0.21, 0.29], wall: [0.3, 0.24, 0.36], top: [0.44, 0.36, 0.52], boss: 'esporos', bossName: 'MÃE DOS ESPOROS', tool: null, foes: ['esporado', 'esporado', 'escorpiao'], amb: 0.12 },
  7: { name: 'Navio-Fantasma', floor: [0.42, 0.33, 0.24], wall: [0.27, 0.21, 0.16], top: [0.46, 0.37, 0.28], boss: 'capitao', bossName: 'CAPITÃO SEM ROSTO', tool: null, foes: ['fantasma', 'fantasma', 'escorpiao'], amb: 0.6, deck: true },
};
const MZ_FOE = {
  escorpiao: { hp: 3, r: 7, speed: 46, dmg: 1 }, brasa: { hp: 2, r: 6, speed: 34, dmg: 2 }, drone: { hp: 2, r: 7, speed: 40, dmg: 1 },
  afogado: { hp: 4, r: 7, speed: 26, dmg: 1 }, caranguejo: { hp: 3, r: 7, speed: 40, dmg: 1 }, esporado: { hp: 3, r: 7, speed: 60, dmg: 1 },
  fantasma: { hp: 3, r: 7, speed: 44, dmg: 1 },
};
const MZ_BESTI = { escorpiao: 'crawler', brasa: 'ember', drone: 'drone', afogado: 'afogado', caranguejo: 'caranguejo', esporado: 'esporado', fantasma: 'fantasma' };
const MZ_BOSS_BESTI = { engolidor: 'engolidor', zelador: 'zelador', brasa: 'brasa_chefe', coroa: 'coroa', esporos: 'mae_esporos', capitao: 'capitao' };

const Masmorra = {
  d: null, t: 0,
  // ---------- entrar e sair ----------
  enter(isl, st) {
    const G = Game;
    if (Cena.busy() || Net.role === 'guest' && false) return;
    Cena.go(() => {
      this.build(isl, st);
      G.scene = 'masmorra';
      G.player.away = 'masmorra';
      tocarSom('porta');
      G.showHint('masmorra');
      HUD.toast(this.d.theme.name, BIOME_NAMES[isl.biome]);
    });
  },
  exit(done) {
    const G = Game, p = G.player;
    if (Cena.busy()) return;
    Cena.go(() => {
      const D = this.d;
      G.scene = 'mar'; p.away = null;
      p.aboard = false; p.swim = false;
      p.x = D.door.x; p.y = D.door.y + 26; p.z = Math.max(0, heightAt(p.x, p.y));
      p.lastSafe = { x: p.x, y: p.y };
      G.cam.x = p.x; G.cam.y = p.y;
      Click.target = null;
      tocarSom('porta');
      if (done) HUD.toast('Masmorra concluída', D.theme.name);
      this.d = null;
    });
  },

  // ---------- geração ----------
  build(isl, st) {
    const theme = MZ_THEMES[isl.biome] || MZ_THEMES[0];
    const rng = makeRng(Math.floor(hash3(isl.ci, isl.cj, WORLD_SEED + 909) * 4294967295));
    const GW = 5, GH = 4, cells = new Map(), key = (x, y) => x + ',' + y;
    const startC = { gx: 2, gy: GH - 1, parent: null, depth: 0, kids: [] };
    cells.set(key(2, GH - 1), startC);
    const order = [startC], target = 8 + Math.floor(rng() * 4);
    for (let tries = 0; cells.size < target && tries < 800; tries++) {
      // cresce mais a partir das salas novas (caminhos longos, com galhos)
      const c = rng() < 0.65 ? order[Math.max(0, order.length - 1 - Math.floor(rng() * 3))] : order[Math.floor(rng() * order.length)];
      const dk = ['n', 'e', 'w', 's'][Math.floor(rng() * 4)], dv = MZ_DIRS[dk];
      const nx = c.gx + dv[0], ny = c.gy + dv[1];
      if (nx < 0 || ny < 0 || nx >= GW || ny >= GH || cells.has(key(nx, ny))) continue;
      const n = { gx: nx, gy: ny, parent: c, pdir: dv[2], depth: c.depth + 1, kids: [] };
      c.kids.push(n); cells.set(key(nx, ny), n); order.push(n);
    }
    const all = [...cells.values()];
    const boss = all.reduce((a, c) => c.depth > a.depth ? c : a, startC);
    const path = new Set(); for (let c = boss; c; c = c.parent) path.add(c);
    const inSub = (c, root) => { for (let x = c; x; x = x.parent) if (x === root) return true; return false; };
    const side = all.filter(c => !path.has(c) && c !== startC);
    const bigKeyC = side.length ? side.reduce((a, c) => c.depth > a.depth ? c : a) : (boss.parent !== startC ? boss.parent : null);
    // trancada: a porta da sala de profundidade 2 no caminho do chefe
    let lockC = null, keyC = null;
    if (boss.depth >= 3) {
      lockC = [...path].find(c => c.depth === 2);
      const cand = all.filter(c => c !== startC && c !== boss && !inSub(c, lockC));
      if (cand.length) keyC = cand.reduce((a, c) => c.depth > a.depth ? c : a); else lockC = null;
    }
    // ferramenta da masmorra (se ainda não tem): numa sala perto do começo
    let toolC = null;
    const needTool = theme.tool && !Inv.has(theme.tool);
    const toolOk = c => c !== keyC && c !== bigKeyC && c !== boss && c !== startC && !(lockC && inSub(c, lockC)) && !(bigKeyC && inSub(c, bigKeyC));
    const cands = all.filter(toolOk);
    if (cands.length) { const dmin = Math.min(...cands.map(c => c.depth)); const near = cands.filter(c => c.depth === dmin); toolC = near[Math.floor(rng() * near.length)]; }
    else toolC = startC;
    // sala secreta: célula livre do lado de uma sala comum
    let secretC = null;
    for (const c of all) {
      if (c === boss || c === startC || secretC) continue;
      for (const dk of ['e', 'w', 'n']) {
        const dv = MZ_DIRS[dk], nx = c.gx + dv[0], ny = c.gy + dv[1];
        if (nx < 0 || ny < 0 || nx >= GW || ny >= GH || cells.has(key(nx, ny))) continue;
        secretC = { gx: nx, gy: ny, parent: c, pdir: dv[2], depth: c.depth + 1, kids: [], secret: true };
        break;
      }
    }
    if (secretC && rng() < 0.85) { cells.set(key(secretC.gx, secretC.gy), secretC); all.push(secretC); } else secretC = null;
    // quebra-cabeça: uma sala no caminho, sem outra função
    const free = all.filter(c => c !== startC && c !== boss && c !== bigKeyC && c !== keyC && c !== toolC && c !== secretC);
    const puzzleC = free.find(c => path.has(c)) || free[0] || null;
    const darkC = theme.boss === 'esporos' ? null : free.filter(c => c !== puzzleC)[0] || null;

    // salas
    const D = this.d = {
      isl, st, theme, biome: isl.biome, rng, rooms: new Map(), cur: null, keys: 0, bigKey: false,
      door: st.door || { x: isl.cx, y: isl.cy }, p: null, shots: [], bombs: [], hook: null, fx: [], drops: [], clouds: [],
      trans: null, boss: null, relic: null, t: 0, bossDone: Inv.d.masmorras.indexOf(isl.id) >= 0, cam: { x: 0, y: 0 },
    };
    for (const c of all) {
      const R = {
        gx: c.gx, gy: c.gy, x0: c.gx * MZ_W * MZ_T, y0: c.gy * MZ_H * MZ_T, depth: c.depth, doors: {}, tiles: new Uint8Array(MZ_W * MZ_H),
        type: c === startC ? 'start' : c === boss ? 'boss' : c === secretC ? 'secret' : c === puzzleC ? 'puzzle' : 'combat',
        enemies: [], blocks: [], plates: [], chest: null, mound: null, seen: c === startC, visited: false, cleared: false, solved: false,
        dark: (theme.boss === 'esporos' && c !== startC) || c === darkC, canvas: null, posts: [], switches: [], cage: false,
      };
      D.rooms.set(key(c.gx, c.gy), R);
      c.room = R;
    }
    // portas (cada ligação entre pai e filho)
    for (const c of all) {
      if (!c.parent) continue;
      const a = c.room, b = c.parent.room, dk = c.pdir;   // dk: lado de "c" onde fica o pai
      let type = 'open';
      if (c === boss) type = 'boss';
      else if (c === lockC) type = 'lock';
      else if (c === secretC) type = 'crack';
      else if (c === bigKeyC && theme.tool === 'bombas') type = 'crack';
      const door = { type, open: type === 'open' };
      a.doors[dk] = door; b.doors[MZ_DIRS[dk][2]] = door;
    }
    // conteúdo de cada sala
    for (const R of D.rooms.values()) this.fillRoom(D, R, rng);
    const chestAt = (R, item, extra) => { R.chest = Object.assign({ x: R.x0 + 13.5 * MZ_T, y: R.y0 + 4.5 * MZ_T, item, open: false }, extra || {}); };
    if (keyC) {
      if (theme.tool === 'pa') { keyC.room.mound = { x: keyC.room.x0 + 13.5 * MZ_T, y: keyC.room.y0 + 4.5 * MZ_T, item: 'key', dug: false }; }
      else chestAt(keyC.room, 'key');
    }
    if (bigKeyC) {
      const R = bigKeyC.room;
      if (theme.tool === 'gancho') { chestAt(R, 'bigkey'); this.pitIsland(R); }
      else if (theme.tool === 'arco') { chestAt(R, 'bigkey', { caged: true }); R.switches.push({ x: R.x0 + 13.5 * MZ_T, y: R.y0 + 11.5 * MZ_T, hit: false, tx: 13, ty: 11 }); R.tiles[11 * MZ_W + 13] = 13; this.waterBand(R, 9); }
      else chestAt(R, 'bigkey');
    } else if (boss.parent) chestAt(boss.parent.room === startC.room ? startC.room : boss.parent.room, 'bigkey');
    if (toolC) {
      const R = toolC.room;
      if (needTool) chestAt(R, 'tool', { tool: theme.tool });
      else if (!R.chest) chestAt(R, Inv.has('bombas') ? 'bombas' : Inv.has('arco') ? 'flechas' : 'conchas');
    }
    if (secretC) chestAt(secretC.room, 'tesouro');
    D.cur = startC.room;
    D.cur.visited = true;
    const R0 = D.cur;
    D.p = { x: R0.x0 + 13.5 * MZ_T, y: R0.y0 + 9.5 * MZ_T, vx: 0, vy: 0, dir: -Math.PI / 2, moving: false, anim: 0, atkT: -1, combo: 0, queued: false, hitSet: null, dodgeT: 0, dodgeCd: 0, dx: 0, dy: -1, fall: 0, pushT: 0, safe: null, aimLock: null };
    D.p.safe = { x: D.p.x, y: D.p.y };
    this.cam(D, true);
    this.t = 0;
  },
  fillRoom(D, R, rng) {
    const T = R.tiles, th = D.theme;
    const set = (x, y, v) => { if (x > 0 && y > 0 && x < MZ_W - 1 && y < MZ_H - 1) T[y * MZ_W + x] = v; };
    for (let y = 0; y < MZ_H; y++) for (let x = 0; x < MZ_W; x++) T[y * MZ_W + x] = (x === 0 || y === 0 || x === MZ_W - 1 || y === MZ_H - 1) ? 1 : 0;
    for (const dk in R.doors) { const s = MZ_DOOR[dk]; T[s[1] * MZ_W + s[0]] = 3; }
    // tochas na parede (sala clara)
    if (!R.dark) for (const [x, y] of [[6, 0], [20, 0], [6, MZ_H - 1], [20, MZ_H - 1], [0, 3], [0, 11], [MZ_W - 1, 3], [MZ_W - 1, 11]]) if (T[y * MZ_W + x] === 1 && rng() < 0.75) T[y * MZ_W + x] = 10;
    const clearLine = (x, y) => x === 13 || y === 7 || Math.abs(x - 13) <= 1 && Math.abs(y - 7) <= 1;
    if (R.type === 'combat' || R.type === 'secret') {
      // pilares em pares (o corredor do meio fica livre: as portas sempre se ligam)
      const tpl = Math.floor(rng() * 4);
      const P = tpl === 0 ? [[5, 3], [20, 3], [5, 10], [20, 10]] : tpl === 1 ? [[8, 4], [17, 4], [8, 9], [17, 9]] : tpl === 2 ? [[4, 4], [21, 4], [10, 10], [15, 3]] : [];
      for (const [x, y] of P) for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) if (!clearLine(x + i, y + j)) set(x + i, y + j, 1);
      // poças e lava conforme o tipo
      if (th.water && rng() < 0.7) for (let y = 2; y < MZ_H - 2; y++) for (let x = 2; x < MZ_W - 2; x++) if (vnoise(x / 4, y / 4, R.gx * 7 + R.gy * 13) > 0.62 && T[y * MZ_W + x] === 0) T[y * MZ_W + x] = 15;
      if (th.lava && rng() < 0.6) for (let y = 2; y < MZ_H - 2; y++) for (let x = 2; x < MZ_W - 2; x++) if (vnoise(x / 3.5, y / 3.5, R.gx * 5 + R.gy * 11 + 3) > 0.7 && !clearLine(x, y) && T[y * MZ_W + x] === 0) T[y * MZ_W + x] = 16;
      if (R.type === 'combat' && R.depth > 0) {
        const n = 2 + Math.min(3, Math.floor(R.depth / 2) + Math.floor(rng() * 2));
        for (let k = 0; k < n; k++) {
          for (let tr = 0; tr < 40; tr++) {
            const x = 3 + Math.floor(rng() * (MZ_W - 6)), y = 3 + Math.floor(rng() * (MZ_H - 6));
            if (T[y * MZ_W + x] !== 0) continue;
            const kind = th.foes[Math.floor(rng() * th.foes.length)];
            R.enemies.push(this.makeFoe(kind, R.x0 + (x + 0.5) * MZ_T, R.y0 + (y + 0.5) * MZ_T, rng));
            break;
          }
        }
      }
    }
    if (R.type === 'puzzle') {
      // dois blocos para empurrar até as placas (na mesma coluna, caminho livre)
      R.plates.push({ tx: 8, ty: 3 }, { tx: 18, ty: 11 });
      R.blocks.push({ tx: 8, ty: 9, ox: 0, oy: 0, mv: 0 }, { tx: 18, ty: 5, ox: 0, oy: 0, mv: 0 });
      for (const q of R.plates) T[q.ty * MZ_W + q.tx] = 8;
    }
    if (R.type === 'start') { T[11 * MZ_W + 13] = 12; R.cleared = true; R.solved = true; }
    if (R.type === 'boss') {
      // arena: pilares só nos cantos; lava na fornalha, montes de areia no templo
      for (const [x, y] of [[3, 3], [23, 3], [3, 11], [23, 11]]) set(x, y, 1);
      if (th.lava) for (const [x, y] of [[5, 2], [21, 2], [5, 12], [21, 12], [6, 2], [20, 2], [6, 12], [20, 12]]) set(x, y, 16);
    }
    if (R.type !== 'combat') R.cleared = true;
    if (R.type !== 'puzzle') R.solved = true;
  },
  // ilha no meio de um fosso (precisa do gancho no poste)
  pitIsland(R) {
    const T = R.tiles;
    for (let y = 2; y <= 7; y++) for (let x = 9; x <= 18; x++) {
      const inner = x >= 11 && x <= 16 && y >= 3 && y <= 6;
      if (!inner) T[y * MZ_W + x] = 2;
    }
    T[4 * MZ_W + 13] = 9;              // poste na ilha
    T[9 * MZ_W + 13] = 9;              // poste do lado de fora (para voltar)
    R.posts.push({ tx: 13, ty: 4 }, { tx: 13, ty: 9 });
    R.chest && (R.chest.y = R.y0 + 5.5 * MZ_T);
  },
  waterBand(R, row) { for (let x = 2; x < MZ_W - 2; x++) if (R.tiles[row * MZ_W + x] === 0) R.tiles[row * MZ_W + x] = 15; },
  makeFoe(kind, x, y, rng) {
    const F = MZ_FOE[kind];
    return { kind, x, y, hp: F.hp, max: F.hp, r: F.r, state: 'wander', t: rng() * 2, ang: rng() * 6.28, kx: 0, ky: 0, flash: 0, dead: false, deadT: 0, anim: rng() * 5, tx: x, ty: y, aim: 0, ghostT: rng() * 5 };
  },

  // ---------- ladrilhos e colisão ----------
  room(gx, gy) { return this.d.rooms.get(gx + ',' + gy); },
  tileAt(R, x, y) {
    const tx = Math.floor((x - R.x0) / MZ_T), ty = Math.floor((y - R.y0) / MZ_T);
    if (tx < 0 || ty < 0 || tx >= MZ_W || ty >= MZ_H) return 1;
    return R.tiles[ty * MZ_W + tx];
  },
  doorAtTile(R, tx, ty) { for (const dk in R.doors) { const s = MZ_DOOR[dk]; if (s[0] === tx && s[1] === ty) return [dk, R.doors[dk]]; } return null; },
  doorPassable(R, door) {
    if (!door.open) return false;
    // portas fecham com grade enquanto a sala tem inimigos, quebra-cabeça ou chefe
    return !R.shut;
  },
  solidAt(R, x, y, foe) {
    const tx = Math.floor((x - R.x0) / MZ_T), ty = Math.floor((y - R.y0) / MZ_T);
    if (tx < 0 || ty < 0 || tx >= MZ_W || ty >= MZ_H) return !foe ? false : true;
    const v = R.tiles[ty * MZ_W + tx];
    if (v === 1 || v === 10 || v === 9 || v === 13) return true;
    if (v === 3) { const d = this.doorAtTile(R, tx, ty); return foe || !d || !this.doorPassable(R, d[1]); }
    if (foe && (v === 2 || v === 16)) return true;
    for (const b of R.blocks) if (b.tx === tx && b.ty === ty) return true;
    if (R.chest && !foe && Math.abs(x - R.chest.x) < 8 && Math.abs(y - R.chest.y) < 6) return true;
    return false;
  },
  hitsSolid(R, x, y, r, foe) {
    return this.solidAt(R, x - r, y - r, foe) || this.solidAt(R, x + r, y - r, foe) || this.solidAt(R, x - r, y + r, foe) || this.solidAt(R, x + r, y + r, foe);
  },
  moveBody(R, o, vx, vy, dt, r, foe) {
    const nx = o.x + vx * dt; if (!this.hitsSolid(R, nx, o.y, r, foe)) o.x = nx; else if (o.kx != null) o.kx = 0;
    const ny = o.y + vy * dt; if (!this.hitsSolid(R, o.x, ny, r, foe)) o.y = ny; else if (o.ky != null) o.ky = 0;
  },

  // ---------- passo ----------
  update(dt) {
    const G = Game, D = this.d, p = G.player;
    if (!D) return;
    G.time += dt; G.elapsed += dt; G.tod = (0.32 + G.elapsed / DAY_LENGTH) % 1;
    G.updateWeather(dt);
    D.t += dt; this.t += dt;
    if (p.inv > 0) p.inv -= dt;
    if (p.hurtT > 0) p.hurtT -= dt;
    G.prompt = null; G.promptPos = null;
    const P = D.p;
    if (D.trans) { this.updateTrans(dt); return; }
    const R = D.cur;
    if (p.dead) { p.deadT += dt; if (p.deadT > 1.6 && G.mode === 'play') G.openDeath(); return; }
    // fome continua (mais devagar que lá fora: ninguém rema aqui)
    p.foodT += dt; if (p.foodT >= 7) { p.foodT = 0; p.food = Math.max(0, p.food - 1); }
    if (p.food <= 0) { p.starveT += dt; if (p.starveT > 20) { p.starveT = 0; this.hurt(1, 'fome'); } }
    if (Ferramentas.cd > 0) Ferramentas.cd -= dt;
    this.updatePlayer(dt, D, R, P, p);
    this.updateFoes(dt, D, R, P);
    this.updateBlocks(dt, D, R, P);
    this.updateTools(dt, D, R, P);
    if (R.type === 'boss') this.updateBoss(dt, D, R, P);
    this.updateFx(dt, D);
    this.updateRoomState(D, R, P);
    this.updatePrompts(D, R, P);
    this.checkExit(D, R, P);
    this.cam(D);
    if (Input.wasPressed('map')) { Input.consume('map'); HUD.toast('Sem carta aqui dentro', 'O mapa da masmorra fica no canto da tela'); }
  },
  hurt(n, cause, fx, fy) {
    const G = Game, p = G.player, P = this.d.p;
    if (p.dead || p.inv > 0 || P.dodgeT > 0.05) return false;
    // autômato: o escudo segura um golpe
    if (p.shield && cause !== 'fome') { p.shield = false; p.shieldT = 0; p.inv = 0.6; tocarSom('escudo'); this.fx(P.x, P.y - 10, 'ESCUDO', '#9cc8f0'); return false; }
    p.hp = Math.max(0, p.hp - n); p.inv = 1.0; p.hurtT = 0.35; G.hurtFlash = 1;
    G.shake(3, 0.2); Input.rumble(0.6, 180); tocarSom('dano');
    if (fx != null) { const a = Math.atan2(P.y - fy, P.x - fx); P.kx = Math.cos(a) * 170; P.ky = Math.sin(a) * 170; }
    if (p.hp <= 0 && p.livesLeft > 0) { p.livesLeft--; p.hp = 2; p.inv = 1.6; tocarSom('sete_vidas'); this.fx(P.x, P.y - 20, 'SETE VIDAS', '#f0c46a'); return true; }
    if (p.hp <= 0) {
      if (Net.role) { p.hp = 2; p.inv = 2; HUD.toast('Desmaiou na masmorra', 'Acordou lá fora'); this.exit(false); return true; }
      p.dead = true; p.deadT = 0; tocarSom('morte');
      G.deathReason = cause === 'fome' ? 'OS MANTIMENTOS ACABARAM' : R_BOSSDEATH[this.d.theme.boss] && this.d.cur.type === 'boss' ? R_BOSSDEATH[this.d.theme.boss] : 'A MASMORRA VENCEU';
      G.onDeath('masmorra');
    }
    return true;
  },
  fx(x, y, text, color) { HUD.popup(text, x, y, color); },
  mouse() {
    if (Input.lastDevice !== 'kb' || !Input.mouse.inside) return null;
    const v = Renderer.clientToView(Input.mouse.x, Input.mouse.y), D = this.d;
    return { x: D.cam.x + v[0], y: D.cam.y + v[1] };
  },
  toView(x, y) { const D = this.d; return { x: x - D.cam.x, y: y - D.cam.y }; },
  cam(D, snap) {
    const R = D.cur;
    const tx = R.x0 + MZ_W * MZ_T / 2 - VIEW_W / 2, ty = R.y0 + MZ_H * MZ_T / 2 - VIEW_H / 2 - 6;
    D.cam.x = tx; D.cam.y = ty;
  },

  // ---------- náufrago ----------
  updatePlayer(dt, D, R, P, p) {
    const m = this.mouse();
    if (P.dodgeCd > 0) P.dodgeCd -= dt;
    if (P.fall > 0) {
      // caiu no buraco: some, perde meio coração e volta na entrada da sala
      P.fall -= dt;
      if (P.fall <= 0) { P.x = P.safe.x; P.y = P.safe.y; P.kx = 0; P.ky = 0; this.hurt(1, 'masmorra'); }
      return;
    }
    let mx = Input.move.x, my = Input.move.y;
    const held = m && Input.isDown('click');
    const overFoe = m ? this.foeAt(R, m.x, m.y) : null;
    if (!mx && !my && held && !overFoe) { const dx = m.x - P.x, dy = m.y - (P.y - 8), l = Math.hypot(dx, dy); if (l > 6) { mx = dx / l; my = dy / l; } }
    const ml = Math.hypot(mx, my);
    if (ml > 1) { mx /= ml; my /= ml; }
    // mira: cursor, analógico direito ou para onde anda
    if (m) P.aim = Math.atan2(m.y - (P.y - 8), m.x - P.x);
    else if (Math.hypot(Input.aimStick.x, Input.aimStick.y) > 0.3) P.aim = Math.atan2(Input.aimStick.y, Input.aimStick.x);
    else if (ml > 0.1) P.aim = Math.atan2(my, mx);
    else if (P.aim == null) P.aim = P.dir;
    // esquiva
    if (Input.wasPressed('dodge') && P.dodgeCd <= 0 && P.atkT < 0) {
      const a = ml > 0.1 ? Math.atan2(my, mx) : P.dir;
      P.dodgeT = 0.32; P.dodgeCd = 0.55; P.dx = Math.cos(a); P.dy = Math.sin(a); tocarSom('esquiva');
    }
    let sp = PLAYER_SPEED * raceSpeed(p) * (this.inWater(R, P.x, P.y) ? 0.6 : 1) * (1 - 0.12 * (D.boss && D.boss.tide || 0));
    let vx = mx * sp, vy = my * sp;
    if (P.dodgeT > 0) { P.dodgeT -= dt; vx = P.dx * 170 * (raceRules(p).dodgeSpeed || 1); vy = P.dy * 170 * (raceRules(p).dodgeSpeed || 1); }
    if (P.atkT >= 0) { vx *= 0.25; vy *= 0.25; }
    P.kx = (P.kx || 0) * Math.exp(-9 * dt); P.ky = (P.ky || 0) * Math.exp(-9 * dt);
    const ox = P.x, oy = P.y;
    this.moveBody(R, P, vx + P.kx, vy + P.ky, dt, 4.5, false);
    P.moving = Math.hypot(P.x - ox, P.y - oy) > 0.2;
    if (ml > 0.1 && P.atkT < 0) P.dir = Math.atan2(my, mx);
    P.anim += dt * (P.moving ? 9 : 2.2);
    // empurrar bloco: andar contra ele
    this.tryPush(dt, D, R, P, mx, my);
    // buraco e lava
    const tv = this.tileAt(R, P.x, P.y);
    if (tv === 2 && P.dodgeT <= 0) { P.fall = 0.5; tocarSom('respingo'); }
    else if (tv === 16 && !raceRules(p).lavaOk && !Inv.hasRelic('brasa')) { if (this.hurt(1, 'masmorra')) { P.x = P.safe.x; P.y = P.safe.y; } }
    else if (tv === 0 || tv === 8 || tv === 12) { if (!this.nearPit(R, P.x, P.y)) { P.safe.x = P.x; P.safe.y = P.y; } }
    // ataque: J, botão direito, ou clique em cima de inimigo
    const clickFoe = Input.wasPressed('click') && overFoe;
    if (Input.wasPressed('attack') || Input.wasPressed('attackHere') || clickFoe) {
      if (P.atkT < 0) this.swing(P, 0);
      else if (P.atkT > 0.12) P.queued = true;
    }
    if (P.atkT >= 0) {
      P.atkT += dt;
      const dur = (P.combo === 2 ? 0.4 : 0.28) * (raceRules(p).atkK || 1);
      if (P.atkT > 0.06 && P.atkT < dur * 0.7) this.swingHits(D, R, P);
      if (P.atkT >= dur) {
        if (P.queued && P.combo < 2) this.swing(P, P.combo + 1);
        else { P.atkT = -1; P.combo = 0; P.queued = false; }
      }
    }
    // ferramentas: F usa (lanterna liga e desliga), Q troca
    if (Input.wasPressed('switch')) { Input.consume('switch'); Inv.cycleTool(); HUD.toast('Na mão: ' + TOOL_NAMES[Inv.d.tool], ''); }
    if (Input.wasPressed('item')) {
      Input.consume('item');
      if (Inv.d.tool === 'lanterna') { p.lantern = !p.lantern; tocarSom(p.lantern ? 'lanterna_liga' : 'lanterna_desliga'); }
      else this.useTool(D, R, P);
    }
    // escudo do autômato recarrega aqui também
    const RR = raceRules(p);
    if (RR.shield && !p.shield && (p.shieldT += dt) >= RR.shield) { p.shield = true; p.shieldT = 0; tocarSom('escudo_pronto'); }
  },
  nearPit(R, x, y) { for (const [dx, dy] of [[-9, 0], [9, 0], [0, -9], [0, 9]]) if (this.tileAt(R, x + dx, y + dy) === 2) return true; return false; },
  inWater(R, x, y) { return this.tileAt(R, x, y) === 15; },
  swing(P, combo) {
    P.combo = combo; P.atkT = 0; P.queued = false; P.hitSet = new Set();
    P.dir = P.aim; tocarSom('espada');
  },
  swingHits(D, R, P) {
    const p = Game.player, reach = (P.combo === 2 ? 27 : 24) * (raceRules(p).reachK || 1), arc = P.combo === 2 ? 1.25 : 1.0;
    const dmg = (P.combo === 2 ? 2 : 1) + Math.max(0, Inv.swordDmg() - 1);
    const cx = P.x, cy = P.y - 8;
    for (const e of R.enemies) {
      if (e.dead || P.hitSet.has(e)) continue;
      const dx = e.x - cx, dy = e.y - 4 - cy, d = Math.hypot(dx, dy);
      if (d > reach + e.r || (d > 6 && Math.abs(angDiff(P.dir, Math.atan2(dy, dx))) > arc)) continue;
      P.hitSet.add(e);
      this.hitFoe(e, dmg, Math.cos(P.dir), Math.sin(P.dir), P.combo === 2, cx, cy);
    }
    const B = D.boss;
    if (B && !B.dead && !P.hitSet.has(B)) {
      for (const pt of this.bossPoints(B)) {
        const dx = pt.x - cx, dy = pt.y - cy, d = Math.hypot(dx, dy);
        if (d > reach + pt.r || (d > 8 && Math.abs(angDiff(P.dir, Math.atan2(dy, dx))) > arc + 0.3)) continue;
        P.hitSet.add(B);
        this.hitBoss(B, dmg, 'espada', pt);
        break;
      }
    }
    // cristal do arco também quebra com a espada (de perto)
    for (const s of R.switches) if (!s.hit && Math.hypot(s.x - cx, s.y - cy) < reach + 6) this.hitSwitch(R, s);
    // parede rachada: o golpe final do combo racha mais (três derrubam); bomba derruba de uma vez
    if (P.combo === 2 && !P.hitSet.has('parede')) for (const dk in R.doors) {
      const door = R.doors[dk], s3 = MZ_DOOR[dk];
      if (door.type !== 'crack' || door.open) continue;
      const wx = R.x0 + (s3[0] + 0.5) * MZ_T, wy = R.y0 + (s3[1] + 0.5) * MZ_T;
      if (Math.hypot(wx - cx, wy - cy) > reach + 14) continue;
      P.hitSet.add('parede');
      door.hits = (door.hits || 0) + 1;
      Game.shake(2, 0.15); this.spark(wx, wy, 8, [0.6, 0.56, 0.5]);
      if (door.hits >= 3) {
        door.open = true; tocarSom('segredo'); HUD.toast('A parede rachada caiu', '');
        const nb = this.room(R.gx + MZ_DIRS[dk][0], R.gy + MZ_DIRS[dk][1]);
        if (nb) { nb.seen = true; nb.canvas = null; }
        R.canvas = null;
      } else { tocarSom('bloqueio'); this.fx(wx, wy - 10, door.hits === 1 ? 'RACHOU' : 'QUASE', '#d8d0c0'); }
    }
  },
  foeAt(R, x, y) { for (const e of R.enemies) if (!e.dead && Math.hypot(e.x - x, e.y - 4 - y) < e.r + 6) return e; const B = this.d.boss; if (B && !B.dead && this.bossPoints(B).some(pt => Math.hypot(pt.x - x, pt.y - y) < pt.r + 6)) return B; return null; },
  hitFoe(e, dmg, dx, dy, heavy, fx, fy) {
    // regras de cada criatura (as mesmas de fora): fantasma sumido e caranguejo de frente não levam
    if (e.kind === 'fantasma' && this.ghostA(e) < 0.6) { this.fx(e.x, e.y - 16, 'SUMIU', '#9fb8c8'); return false; }
    if (e.kind === 'caranguejo' && e.state !== 'stun' && fx != null && Math.abs(angDiff(e.ang, Math.atan2(fy - e.y, fx - e.x))) < 0.9) { this.fx(e.x, e.y - 16, 'CASCO DURO', '#e0b08a'); tocarSom('escudo'); e.state = 'recover'; e.t = 0.35; return false; }
    e.hp -= dmg; e.flash = 0.12; e.kx = dx * (heavy ? 190 : 150); e.ky = dy * (heavy ? 190 : 150); e.state = 'stun'; e.t = 0.3;
    Game.shake(heavy ? 3 : 2, 0.1); Game.hitStop = heavy ? 0.08 : 0.04;
    tocarSom(heavy ? 'acerto_forte' : 'acerto');
    if (Settings.data.danoNum) this.fx(e.x, e.y - 18, '-' + dmg, heavy ? '#ffcf6e' : '#ece6d8');
    this.spark(e.x, e.y - 4, heavy ? 10 : 6, [1, 0.9, 0.6]);
    Registro.bicho(MZ_BESTI[e.kind], 1);
    if (e.hp <= 0) {
      e.dead = true; e.deadT = 0; Game.stats.kills++; tocarSom('inimigo_morre');
      Registro.bicho(MZ_BESTI[e.kind], 2);
      const r = Math.random();
      if (r < 0.3) this.d.drops.push({ kind: 'coracao', x: e.x, y: e.y, t: 0 });
      else if (r < 0.55) this.d.drops.push({ kind: 'conchas', x: e.x, y: e.y, t: 0, n: 3 + Math.floor(Math.random() * 6) });
      else if (r < 0.65 && Inv.has('bombas')) this.d.drops.push({ kind: 'bombas', x: e.x, y: e.y, t: 0 });
      else if (r < 0.75 && Inv.has('arco')) this.d.drops.push({ kind: 'flechas', x: e.x, y: e.y, t: 0 });
    }
    return true;
  },
  spark(x, y, n, c) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, s = 40 + Math.random() * 90; this.d.fx.push({ kind: 'p', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, t: 0, life: 0.2 + Math.random() * 0.25, c }); } },
  ghostA(e) { const ph = (e.ghostT || 0) % 5; return ph < 0.5 ? ph * 2 : ph < 3 ? 1 : ph < 3.5 ? 1 - (ph - 3) * 2 : 0; },

  // ---------- blocos e placas ----------
  tryPush(dt, D, R, P, mx, my) {
    if (!R.blocks.length || (!mx && !my) || P.atkT >= 0) { P.pushT = 0; return; }
    const ax = Math.abs(mx) > Math.abs(my) ? Math.sign(mx) : 0, ay = ax ? 0 : Math.sign(my);
    const tx = Math.floor((P.x + ax * 9 - R.x0) / MZ_T), ty = Math.floor((P.y + ay * 9 - R.y0) / MZ_T);
    const b = R.blocks.find(q => q.tx === tx && q.ty === ty && !q.mv);
    if (!b) { P.pushT = 0; return; }
    P.pushT += dt;
    if (P.pushT < 0.3) return;
    P.pushT = 0;
    const nx = b.tx + ax, ny = b.ty + ay, v = R.tiles[ny * MZ_W + nx];
    if ((v === 0 || v === 8) && !R.blocks.some(q => q.tx === nx && q.ty === ny) && !(R.chest && Math.floor((R.chest.x - R.x0) / MZ_T) === nx && Math.floor((R.chest.y - R.y0) / MZ_T) === ny)) {
      b.ox = -ax * MZ_T; b.oy = -ay * MZ_T; b.tx = nx; b.ty = ny; b.mv = 0.2;
      tocarSom('porta');
    }
  },
  updateBlocks(dt, D, R) {
    for (const b of R.blocks) if (b.mv > 0) { b.mv = Math.max(0, b.mv - dt); const k = b.mv / 0.2; b.ox *= k > 0 ? 1 : 0; b.oy *= k > 0 ? 1 : 0; if (b.mv <= 0) { b.ox = 0; b.oy = 0; } else { b.ox = Math.sign(b.ox) * MZ_T * k; b.oy = Math.sign(b.oy) * MZ_T * k; } }
    if (R.type === 'puzzle' && !R.solved && R.plates.every(q => R.blocks.some(b => b.tx === q.tx && b.ty === q.ty && !b.mv))) {
      R.solved = true; tocarSom('segredo'); HUD.toast('Passagem aberta', '');
    }
  },

  // ---------- inimigos ----------
  updateFoes(dt, D, R, P) {
    const p = Game.player;
    for (const e of R.enemies) {
      if (e.dead) { e.deadT += dt; continue; }
      if (e.flash > 0) e.flash -= dt;
      e.anim += dt; e.ghostT += dt;
      const F = MZ_FOE[e.kind];
      const dx = P.x - e.x, dy = P.y - e.y, dist = Math.hypot(dx, dy) || 1;
      let mvx = 0, mvy = 0, speed = 0;
      // esporado: parado quando a lanterna ilumina e você olha
      if (e.kind === 'esporado') {
        const lit = p.lantern && dist < this.lightR(p) && Math.abs(angDiff(P.aim == null ? P.dir : P.aim, Math.atan2(-dy, -dx))) < 1.3;
        e.frozen = lit;
        if (lit) { if (e.state === 'tell' || e.state === 'lunge') { e.state = 'chase'; } e.kx *= 0.8; e.ky *= 0.8; continue; }
      }
      const ghostOk = e.kind !== 'fantasma' || this.ghostA(e) >= 0.6;
      e.t -= dt;
      if (e.kind === 'drone') {
        // drone: mantém distância, mira o laser (linha vermelha) e atira
        e.hover = (e.hover || 0) + dt;
        if (e.state === 'aim') { e.aimT -= dt; if (e.aimT <= 0) { e.state = 'wander'; e.t = 1.6 + Math.random(); const a = e.aim; D.shots.push({ kind: 'laser', x: e.x, y: e.y - 6, vx: Math.cos(a) * 260, vy: Math.sin(a) * 260, t: 0, life: 1.4, foe: true, dmg: F.dmg }); tocarSom('choque'); } }
        else {
          const want = 70;
          if (dist > want + 10) { mvx = dx / dist; mvy = dy / dist; speed = F.speed; } else if (dist < want - 10) { mvx = -dx / dist; mvy = -dy / dist; speed = F.speed; }
          mvx += Math.cos(e.hover * 1.3) * 0.5; mvy += Math.sin(e.hover * 1.7) * 0.5;
          if (e.t <= 0 && dist < 160) { e.state = 'aim'; e.aimT = 0.9; e.aim = Math.atan2(P.y - 8 - (e.y - 6), P.x - e.x); tocarSom('inimigo_aviso'); }
        }
      } else switch (e.state) {
        case 'wander':
          if (e.t <= 0) { e.t = 1.5 + Math.random() * 2; const a = Math.random() * 6.28; e.tx = e.x + Math.cos(a) * 40; e.ty = e.y + Math.sin(a) * 40; }
          { const ddx = e.tx - e.x, ddy = e.ty - e.y, dd = Math.hypot(ddx, ddy); if (dd > 3) { mvx = ddx / dd; mvy = ddy / dd; speed = 18; } }
          if (dist < 150) e.state = 'chase';
          break;
        case 'chase': {
          const want = e.kind === 'brasa' ? 46 : 28;
          speed = F.speed * (e.kind === 'afogado' && (this.inWater(R, e.x, e.y) || (D.boss && D.boss.tide)) ? 1.9 : 1);
          if (dist > want) { mvx = dx / dist; mvy = dy / dist; } else if (e.kind === 'brasa' && dist < want - 14) { mvx = -dx / dist; mvy = -dy / dist; speed = 24; }
          if (dist < want + 6 && ghostOk) { e.state = 'tell'; e.t = e.kind === 'brasa' ? 0.7 : 0.6; tocarSom('inimigo_aviso'); }
          break;
        }
        case 'tell':
          if (e.t <= 0) { e.state = 'lunge'; e.t = e.kind === 'brasa' ? 0.32 : 0.24; e.hit = false; e.lx = dx / dist; e.ly = dy / dist; tocarSom('inimigo_bote'); }
          e.ang = e.ang + angDiff(e.ang, Math.atan2(dy, dx)) * (1 - Math.exp(-10 * dt));
          break;
        case 'lunge':
          mvx = e.lx; mvy = e.ly; speed = e.kind === 'brasa' ? 150 : 175;
          if (!e.hit && dist < e.r + 7) { e.hit = true; this.hurt(F.dmg, 'masmorra', e.x, e.y); }
          if (e.t <= 0) { e.state = 'recover'; e.t = 0.7; }
          break;
        case 'recover': if (e.t <= 0) e.state = 'chase'; break;
        case 'stun': if (e.t <= 0) e.state = 'chase'; break;
      }
      const kd = Math.exp(-9 * dt); e.kx *= kd; e.ky *= kd;
      if (speed > 1 && e.state !== 'lunge') e.ang = e.ang + angDiff(e.ang, Math.atan2(mvy, mvx)) * (1 - Math.exp(-8 * dt));
      this.moveBody(R, e, mvx * speed + e.kx, mvy * speed + e.ky, dt, e.r - 2, e.kind !== 'drone' && e.kind !== 'fantasma');
    }
  },
  lightR(p) { return 74 * (Inv.hasRelic('matriarca') ? 1.35 : 1); },

  // ---------- ferramentas aqui dentro ----------
  useTool(D, R, P) {
    const d = Inv.d, a = P.aim == null ? P.dir : P.aim, ca = Math.cos(a), sa = Math.sin(a);
    if (Ferramentas.cd > 0) return;
    if (d.tool === 'bombas') {
      if (d.bombas <= 0) { HUD.toast('Sem bombas', ''); tocarSom('nada'); return; }
      d.bombas--; Ferramentas.cd = 0.45;
      D.bombs.push({ x: P.x + ca * 10, y: P.y + sa * 10, t: 0, fuse: 1.5 }); tocarSom('pavio');
    } else if (d.tool === 'arco') {
      if (d.flechas <= 0) { HUD.toast('Sem flechas', ''); tocarSom('nada'); return; }
      d.flechas--; Ferramentas.cd = 0.42;
      D.shots.push({ kind: 'flecha', x: P.x + ca * 8, y: P.y - 8 + sa * 8, vx: ca * 300, vy: sa * 300, t: 0, life: 0.9, dmg: 2 }); tocarSom('flecha');
    } else if (d.tool === 'gancho') {
      if (D.hook) return;
      Ferramentas.cd = 0.5; D.hook = { x: P.x, y: P.y - 8, dx: ca, dy: sa, d: 0, state: 'vai', t: 0 }; tocarSom('gancho');
    } else if (d.tool === 'pa') {
      Ferramentas.cd = 0.6; tocarSom('cavar');
      const M = R.mound;
      if (M && !M.dug && Math.hypot(M.x - P.x, M.y - P.y) < 22) this.digMound(D, R, M);
      else this.fx(P.x, P.y - 22, 'NADA AQUI', '#cfc8b8');
    }
  },
  digMound(D, R, M) {
    M.dug = true; tocarSom('bau');
    if (M.item === 'key') { D.keys++; tocarSom('chave'); HUD.toast('Chave pequena', 'Estava enterrada nas cinzas'); }
  },
  updateTools(dt, D, R, P) {
    const p = Game.player;
    // tiros (flecha, laser, bolhas, fogo)
    for (let i = D.shots.length - 1; i >= 0; i--) {
      const s = D.shots[i];
      s.t += dt;
      let done = s.t >= s.life;
      for (let k = 0; k < 3 && !done; k++) {
        s.x += s.vx * dt / 3; s.y += s.vy * dt / 3;
        if (this.solidAt(R, s.x, s.y + 8, true) && this.tileAt(R, s.x, s.y + 8) !== 2 && this.tileAt(R, s.x, s.y + 8) !== 16) {
          // cristal: flecha acende
          const tx = Math.floor((s.x - R.x0) / MZ_T), ty = Math.floor((s.y + 8 - R.y0) / MZ_T);
          const sw = R.switches.find(q => q.tx === tx && q.ty === ty);
          if (sw && !s.foe) this.hitSwitch(R, sw);
          done = true; break;
        }
        if (s.foe) {
          if (Math.hypot(s.x - P.x, s.y - (P.y - 8)) < 7) { this.hurt(s.dmg, 'masmorra', s.x, s.y); done = true; }
        } else {
          for (const e of R.enemies) if (!e.dead && Math.hypot(e.x - s.x, e.y - 4 - s.y) < e.r + 2) { this.hitFoe(e, s.dmg, s.vx / 300, s.vy / 300, false, s.x - s.vx * 0.05, s.y - s.vy * 0.05); done = true; break; }
          const B = D.boss;
          if (!done && B && !B.dead) for (const pt of this.bossPoints(B)) if (Math.hypot(pt.x - s.x, pt.y - s.y) < pt.r + 2) { this.hitBoss(B, s.dmg, 'flecha', pt); done = true; break; }
        }
      }
      if (done) D.shots.splice(i, 1);
    }
    // bombas: estouram, racham paredes, machucam todo mundo perto
    for (let i = D.bombs.length - 1; i >= 0; i--) {
      const b = D.bombs[i]; b.t += dt;
      if (b.t < b.fuse) continue;
      D.bombs.splice(i, 1);
      tocarSom('bomba'); Game.shake(5, 0.35); Input.rumble(0.7, 250);
      for (let k = 0; k < 26; k++) { const a = Math.random() * 6.28, s2 = 60 + Math.random() * 140; D.fx.push({ kind: 'p', x: b.x, y: b.y, vx: Math.cos(a) * s2, vy: Math.sin(a) * s2, t: 0, life: 0.3 + Math.random() * 0.4, c: k % 3 ? [1, 0.6, 0.2] : [0.4, 0.38, 0.36] }); }
      D.fx.push({ kind: 'boom', x: b.x, y: b.y, t: 0, life: 0.35 });
      for (const e of R.enemies) if (!e.dead && Math.hypot(e.x - b.x, e.y - b.y) < 34) { const l = Math.hypot(e.x - b.x, e.y - b.y) || 1; this.hitFoe(e, 3, (e.x - b.x) / l, (e.y - b.y) / l, true); }
      if (Math.hypot(P.x - b.x, P.y - b.y) < 26) this.hurt(2, 'masmorra', b.x, b.y);
      if (D.boss && !D.boss.dead) this.bossBomb(D.boss, b.x, b.y);
      // parede rachada perto: abre (dos dois lados)
      for (const dk in R.doors) {
        const door = R.doors[dk], s3 = MZ_DOOR[dk];
        if (door.type !== 'crack' || door.open) continue;
        const wx = R.x0 + (s3[0] + 0.5) * MZ_T, wy = R.y0 + (s3[1] + 0.5) * MZ_T;
        if (Math.hypot(wx - b.x, wy - b.y) < 40) {
          door.open = true; tocarSom('segredo'); HUD.toast('A parede rachada caiu', '');
          const nb = this.room(R.gx + MZ_DIRS[dk][0], R.gy + MZ_DIRS[dk][1]);
          if (nb) nb.seen = true;
          R.canvas = null; if (nb) nb.canvas = null;
        }
      }
    }
    // gancho
    const H = D.hook;
    if (H) {
      H.t += dt;
      if (H.state === 'vai') {
        H.d += 380 * dt;
        H.x = P.x + H.dx * H.d; H.y = P.y - 8 + H.dy * H.d;
        const tx = Math.floor((H.x - R.x0) / MZ_T), ty = Math.floor((H.y + 6 - R.y0) / MZ_T);
        const tv = (tx >= 0 && ty >= 0 && tx < MZ_W && ty < MZ_H) ? R.tiles[ty * MZ_W + tx] : 1;
        let got = null;
        for (const e of R.enemies) if (!e.dead && Math.hypot(e.x - H.x, e.y - 4 - H.y) < e.r + 3) { got = e; break; }
        if (got) { got.state = 'stun'; got.t = 1.2; const l = Math.hypot(P.x - got.x, P.y - got.y) || 1; got.kx = (P.x - got.x) / l * 300; got.ky = (P.y - got.y) / l * 300; tocarSom('acerto'); H.state = 'volta'; }
        else if (tv === 9) { H.state = 'puxa'; H.px = R.x0 + (tx + 0.5) * MZ_T; H.py = R.y0 + (ty + 1.1) * MZ_T; tocarSom('gancho'); }
        else if (D.boss && !D.boss.dead && this.bossHook(D.boss, H.x, H.y)) H.state = 'volta';
        else if (tv === 1 || tv === 10 || (tv === 3 && !this.doorPassable(R, (this.doorAtTile(R, tx, ty) || [0, { open: false }])[1])) || H.d > 140) H.state = 'volta';
      } else if (H.state === 'puxa') {
        // voa até o poste por cima do buraco
        const dx = H.px - P.x, dy = H.py - P.y, d = Math.hypot(dx, dy);
        if (d < 8 || H.t > 1.5) { D.hook = null; P.safe.x = P.x; P.safe.y = P.y; }
        else { P.x += dx / d * Math.min(d, 300 * dt); P.y += dy / d * Math.min(d, 300 * dt); P.fall = 0; H.x = H.px; H.y = H.py - 14; }
      } else {
        H.d -= 520 * dt;
        H.x = P.x + H.dx * Math.max(0, H.d); H.y = P.y - 8 + H.dy * Math.max(0, H.d);
        if (H.d <= 0) D.hook = null;
      }
    }
    // coisas no chão: coração, conchas, munição
    for (let i = D.drops.length - 1; i >= 0; i--) {
      const q = D.drops[i]; q.t += dt;
      if (q.t > 12) { D.drops.splice(i, 1); continue; }
      if (Math.hypot(q.x - P.x, q.y - P.y) < 12 && q.t > 0.3) {
        if (q.kind === 'coracao') { p.hp = Math.min(p.maxHp, p.hp + 1); tocarSom('fruta'); this.fx(P.x, P.y - 24, '+1/2', '#e7b0a6'); }
        else if (q.kind === 'conchas') Inv.add('conchas', null, q.n, P.x, P.y - 24);
        else if (q.kind === 'bombas') { Inv.d.bombas += 2; tocarSom('pegar'); this.fx(P.x, P.y - 24, '+2 BOMBAS', '#cfc8b8'); }
        else if (q.kind === 'flechas') { Inv.d.flechas += 4; tocarSom('pegar'); this.fx(P.x, P.y - 24, '+4 FLECHAS', '#cfc8b8'); }
        D.drops.splice(i, 1);
      }
    }
  },
  hitSwitch(R, s) {
    if (s.hit) return;
    s.hit = true; tocarSom('alavanca'); tocarSom('segredo');
    if (R.chest && R.chest.caged) { R.chest.caged = false; HUD.toast('A grade do baú abriu', ''); }
  },
  updateFx(dt, D) {
    for (let i = D.fx.length - 1; i >= 0; i--) { const f = D.fx[i]; f.t += dt; if (f.vx != null) { f.x += f.vx * dt; f.y += f.vy * dt; f.vx *= 0.92; f.vy *= 0.92; } if (f.t >= f.life) D.fx.splice(i, 1); }
    for (let i = D.clouds.length - 1; i >= 0; i--) { const c = D.clouds[i]; c.t += dt; if (c.t > c.life) D.clouds.splice(i, 1); }
  },

  // ---------- estado da sala: grades, portas, troca de sala ----------
  updateRoomState(D, R, P) {
    const inside = P.x > R.x0 + MZ_T * 1.6 && P.x < R.x0 + (MZ_W - 1.6) * MZ_T && P.y > R.y0 + MZ_T * 1.6 && P.y < R.y0 + (MZ_H - 1.6) * MZ_T;
    if (!R.cleared && R.enemies.every(e => e.dead)) { R.cleared = true; if (R.shut) { tocarSom('segredo'); } }
    const bossAlive = R.type === 'boss' && D.boss && !D.boss.dead;
    const want = inside && (!R.cleared || !R.solved || bossAlive);
    if (want !== !!R.shut) { R.shut = want; tocarSom('porta'); }
    // sala de chefe: acorda quando entra
    if (R.type === 'boss' && !D.boss && inside && !D.bossDone) this.spawnBoss(D, R);
    if (R.type === 'boss' && D.bossDone && !R.exitOpen) { R.exitOpen = true; R.tiles[11 * MZ_W + 13] = 12; R.canvas = null; }
    // troca de sala: passou pela porta
    let dk = null;
    if (P.y < R.y0 + 6) dk = 'n'; else if (P.y > R.y0 + MZ_H * MZ_T - 4) dk = 's'; else if (P.x < R.x0 + 4) dk = 'w'; else if (P.x > R.x0 + MZ_W * MZ_T - 4) dk = 'e';
    if (dk && R.doors[dk]) {
      const nb = this.room(R.gx + MZ_DIRS[dk][0], R.gy + MZ_DIRS[dk][1]);
      if (nb) this.startTrans(D, R, nb, dk);
    }
  },
  startTrans(D, from, to, dk) {
    D.trans = { from, to, dk, t: 0 };
    to.seen = true; to.visited = true;
    for (const k in to.doors) { const n2 = this.room(to.gx + MZ_DIRS[k][0], to.gy + MZ_DIRS[k][1]); if (n2 && to.doors[k].type !== 'crack') n2.seen = true; }
    if (to.type === 'secret' && !to.counted) { to.counted = true; Registro.secreta(); Inv.d.secretas++; HUD.toast('Sala secreta', Registro.d.secretas + ' achadas ao todo'); tocarSom('segredo'); }
    D.hook = null; D.shots.length = 0;
  },
  updateTrans(dt, D) {
    const T = D.trans, P = D.p;
    T.t += dt;
    const k = Math.min(1, T.t / 0.4);
    const fromC = { x: T.from.x0 + MZ_W * MZ_T / 2 - VIEW_W / 2, y: T.from.y0 + MZ_H * MZ_T / 2 - VIEW_H / 2 - 6 };
    const toC = { x: T.to.x0 + MZ_W * MZ_T / 2 - VIEW_W / 2, y: T.to.y0 + MZ_H * MZ_T / 2 - VIEW_H / 2 - 6 };
    const e = k * k * (3 - 2 * k);
    D.cam.x = lerp(fromC.x, toC.x, e); D.cam.y = lerp(fromC.y, toC.y, e);
    // o náufrago anda até dentro da porta da outra sala
    const s = MZ_DOOR[MZ_DIRS[T.dk][2]], R = T.to;
    const tx = R.x0 + (s[0] + 0.5) * MZ_T + MZ_DIRS[T.dk][0] * MZ_T * 1.2, ty = R.y0 + (s[1] + 0.5) * MZ_T + MZ_DIRS[T.dk][1] * MZ_T * 1.2 + (T.dk === 'n' ? 6 : T.dk === 's' ? 4 : 4);
    if (T.sx == null) { T.sx = P.x; T.sy = P.y; }
    P.x = lerp(T.sx, tx, e); P.y = lerp(T.sy, ty, e); P.moving = true; P.anim += dt * 9;
    P.dir = Math.atan2(MZ_DIRS[T.dk][1], MZ_DIRS[T.dk][0]);
    if (k >= 1) { D.cur = R; D.trans = null; P.safe = { x: P.x, y: P.y }; P.kx = 0; P.ky = 0; P.dodgeT = 0; P.atkT = -1; }
  },

  // ---------- avisos de E: baú, chave, porta, relíquia, saída ----------
  updatePrompts(D, R, P) {
    const G = Game, E = () => { if (Input.wasPressed('interact')) { Input.consume('interact'); return true; } return false; };
    const C = R.chest;
    if (C && !C.open && Math.hypot(C.x - P.x, C.y - P.y) < 20) {
      G.prompt = C.caged ? 'BAÚ PRESO NA GRADE' : 'ABRIR O BAÚ';
      if (E()) { if (C.caged) { tocarSom('nada'); HUD.toast('Grade fechada', 'Acerte o cristal com uma flecha'); } else this.openChest(D, R, C); }
    }
    // porta trancada / do chefe perto: usa a chave
    for (const dk in R.doors) {
      const door = R.doors[dk];
      if (door.open || door.type === 'crack') continue;
      const s = MZ_DOOR[dk], wx = R.x0 + (s[0] + 0.5) * MZ_T, wy = R.y0 + (s[1] + 0.5) * MZ_T;
      if (Math.hypot(wx - P.x, wy - P.y) > 26) continue;
      if (door.type === 'lock') { G.prompt = D.keys > 0 ? 'ABRIR COM A CHAVE' : 'PORTA TRANCADA'; if (E()) { if (D.keys > 0) { D.keys--; door.open = true; tocarSom('chave'); tocarSom('porta'); } else { tocarSom('nada'); HUD.toast('Precisa de uma chave pequena', 'Procure nos baús desta masmorra'); } } }
      if (door.type === 'boss') { G.prompt = D.bigKey ? 'ABRIR A PORTA DO CHEFE' : 'PORTA DO CHEFE'; if (E()) { if (D.bigKey) { door.open = true; tocarSom('chave'); tocarSom('chefe_fase'); } else { tocarSom('nada'); HUD.toast('Precisa da chave grande', 'Ela está num baú desta masmorra'); } } }
    }
    if (R.mound && !R.mound.dug && Math.hypot(R.mound.x - P.x, R.mound.y - P.y) < 20) {
      G.prompt = Inv.has('pa') ? 'CAVAR AS CINZAS' : 'MONTE DE CINZAS (PRECISA DA PÁ)';
      if (E()) { if (Inv.has('pa')) { tocarSom('cavar'); this.digMound(D, R, R.mound); } else tocarSom('nada'); }
    }
    // relíquia do chefe
    const Q = D.relic;
    if (Q && !Q.taken && R.type === 'boss' && Math.hypot(Q.x - P.x, Q.y - P.y) < 20) {
      G.prompt = 'PEGAR ' + (Q.id ? RELIQUIAS[Q.id][0].toUpperCase() : 'O TESOURO DO CHEFE');
      if (E()) this.takeRelic(D, Q);
    }
    // gancho do Zelador sem gancho: puxar o cabo na mão (E perto do gerador)
    if (D.boss && !D.boss.dead && D.boss.kind === 'zelador') this.zeladorPrompt(D, D.boss, P, E);
    // saída
    const ex = R.x0 + 13.5 * MZ_T, ey = R.y0 + 11.5 * MZ_T;
    if (R.tiles[11 * MZ_W + 13] === 12 && Math.hypot(ex - P.x, ey - P.y) < 16) {
      G.prompt = R.type === 'boss' ? 'SAIR DA MASMORRA' : 'SUBIR (SAIR)';
      if (E()) this.exit(D.bossDone);
    }
    if (G.prompt) { const s = this.toView(P.x, P.y); G.promptPos = { x: s.x, y: s.y + 4 }; }
  },
  openChest(D, R, C) {
    C.open = true; tocarSom('bau');
    const P = D.p;
    if (C.item === 'key') { D.keys++; tocarSom('chave'); HUD.toast('Chave pequena', 'Abre uma porta trancada desta masmorra'); }
    else if (C.item === 'bigkey') { D.bigKey = true; tocarSom('achado'); HUD.toast('Chave grande', 'Abre a porta do chefe'); for (const r of D.rooms.values()) if (r.type === 'boss') r.seen = true; }
    else if (C.item === 'tool') {
      Inv.addTool(C.tool); Inv.d.tool = C.tool; tocarSom('achado');
      const txt = { bombas: 'F põe uma bomba: racha paredes e machuca muito', gancho: 'F atira o gancho: puxa você até postes e puxa inimigos', arco: 'F atira uma flecha: acende cristais longe', pa: 'F cava: acha o que está enterrado' }[C.tool];
      HUD.toast(TOOL_NAMES[C.tool], txt); Game.showHint('ferramenta');
    }
    else if (C.item === 'bombas') { Inv.d.bombas += 5; HUD.toast('+5 bombas', ''); }
    else if (C.item === 'flechas') { Inv.d.flechas += 10; HUD.toast('+10 flechas', ''); }
    else if (C.item === 'tesouro') {
      Inv.add('conchas', null, 60 + Math.floor(Math.random() * 60), P.x, P.y - 26);
      Inv.add('tes', ['perola', 'moeda', 'idolo', 'coral'][Math.floor(Math.random() * 4)], 1, P.x, P.y - 36);
      const falta = Object.keys(PLANTA_NAMES).filter(k => Inv.d.plantas.indexOf(k) < 0);
      if (falta.length && Math.random() < 0.5) { const k = falta[Math.floor(Math.random() * falta.length)]; Inv.d.plantas.push(k); HUD.toast(PLANTA_NAMES[k], 'Planta para o estaleiro'); }
    }
    else Inv.add('conchas', null, 25 + Math.floor(Math.random() * 25), P.x, P.y - 26);
  },
  checkExit(D, R, P) {},
  takeRelic(D, Q) {
    Q.taken = true;
    const G = Game, id = Q.id;
    tocarSom('chefe_vence');
    if (id && !Inv.hasRelic(id)) {
      Inv.d.reliquias.push(id);
      HUD.toast(RELIQUIAS[id][0], RELIQUIAS[id][1]);
      if (id === 'kraken' || id === 'engolidor') { }
      if (G.boat) G.boat.hullMax = Inv.hullMax();
      if (typeof Olho !== 'undefined') Olho.check();
    } else Inv.add('conchas', null, 150, D.p.x, D.p.y - 26);
    if (Inv.d.masmorras.indexOf(D.isl.id) < 0) Inv.d.masmorras.push(D.isl.id);
    Registro.unlock('masmorra');
    D.bossDone = true;
  },

  // ---------- chefes ----------
  spawnBoss(D, R) {
    const kind = D.theme.boss, cx = R.x0 + 13.5 * MZ_T, cy = R.y0 + 6 * MZ_T;
    const B = D.boss = { kind, x: cx, y: cy, hp: 12, max: 12, state: 'acorda', t: 1.4, phase: 1, flash: 0, dead: false, deadT: 0, vx: 0, vy: 0, a: 0, tide: 0 };
    if (kind === 'engolidor') { B.hp = B.max = 14; B.mounds = [[7, 4], [20, 4], [13, 10]].map(([x, y]) => ({ x: R.x0 + (x + 0.5) * MZ_T, y: R.y0 + (y + 0.5) * MZ_T })); B.state = 'under'; B.t = 2.5; }
    if (kind === 'zelador') { B.hp = B.max = 10; B.y = R.y0 + 7 * MZ_T; B.plugs = [[3.5, 7.5], [23.5, 7.5], [13.5, 2.2]].map(([x, y]) => ({ x: R.x0 + x * MZ_T, y: R.y0 + y * MZ_T, out: false, holdT: 0 })); B.fireT = 2; B.shieldT = 0; }
    if (kind === 'brasa') { B.hp = B.max = 12; B.y = R.y0 + 7 * MZ_T; B.state = 'quente'; B.t = 4; B.fireT = 1; }
    if (kind === 'coroa') { B.hp = B.max = 6; B.y = R.y0 + 4.5 * MZ_T; B.crystals = [[-22, -8], [22, -8], [-12, -18], [12, -18]].map(([ox, oy]) => ({ ox, oy, hp: 1 })); B.state = 'anda'; B.t = 2; B.dir = 1; }
    if (kind === 'esporos') { B.hp = B.max = 10; B.y = R.y0 + 5 * MZ_T; B.litT = 0; B.openT = 0; B.spawnT = 8; B.cloudT = 3; }
    if (kind === 'capitao') { B.hp = B.max = 10; B.state = 'visivel'; B.t = 2; B.alpha = 1; }
    HUD.toast(D.theme.bossName, BESTIARIO[MZ_BOSS_BESTI[kind]] ? BESTIARIO[MZ_BOSS_BESTI[kind]][1] : '');
    Registro.bicho(MZ_BOSS_BESTI[kind], 1);
    tocarSom('chefe_fase'); Game.shake(3, 0.8);
  },
  // pontos onde a espada ou a flecha acertam
  bossPoints(B) {
    if (B.kind === 'engolidor') return B.state === 'under' || B.state === 'rise' ? [] : [{ x: B.x, y: B.y - 10, r: 20 }];
    if (B.kind === 'coroa') {
      const pts = B.crystals.filter(c => c.hp > 0).map(c => ({ x: B.x + c.ox, y: B.y + c.oy - 12, r: 6, crystal: c }));
      pts.push({ x: B.x, y: B.y - 4, r: 20 });
      return pts;
    }
    if (B.kind === 'capitao') return [{ x: B.x, y: B.y - 12, r: 11 }];
    return [{ x: B.x, y: B.y - 6, r: B.kind === 'zelador' ? 18 : 20 }];
  },
  vulnerable(B) {
    switch (B.kind) {
      case 'engolidor': return B.state === 'tonto' ? 1 : B.state === 'up' ? 0.5 : 0;
      case 'zelador': return B.shieldT > 0 ? 1 : 0;
      case 'brasa': return B.state === 'frio' ? 1 : 0;
      case 'coroa': return B.crystals.every(c => c.hp <= 0) ? 1 : 0;
      case 'esporos': return B.openT > 0 ? 1 : 0;
      case 'capitao': return B.alpha >= 0.9 ? 1 : 0;
    }
    return 1;
  },
  hitBoss(B, dmg, src, pt) {
    if (B.state === 'acorda') return;
    // cristal da coroa: flecha sempre; espada só quando ela abaixa a coroa
    if (pt && pt.crystal) {
      if (src === 'flecha' || src === 'bomba' || B.state === 'baixa') { pt.crystal.hp = 0; tocarSom('alavanca'); this.spark(pt.x, pt.y, 12, [0.6, 1, 1]); B.tide = Math.min(4, B.tide + 1); HUD.toast('Cristal quebrado', 'A maré sobe'); tocarSom('onda_gigante'); if (B.crystals.every(c => c.hp <= 0)) { tocarSom('chefe_fase'); HUD.toast('A coroa caiu', 'Agora a espada entra'); } }
      else { this.fx(pt.x, pt.y - 10, 'LONGE DEMAIS', '#9fb8c8'); }
      return;
    }
    const v = this.vulnerable(B);
    if (v <= 0) {
      const msg = { engolidor: 'DEBAIXO DA AREIA', zelador: 'ESCUDO', brasa: 'QUENTE DEMAIS', coroa: 'A COROA PROTEGE', esporos: 'ILUMINE ELA', capitao: 'SUMIU' }[B.kind];
      this.fx(B.x, B.y - 34, msg, '#9fb8c8'); tocarSom('escudo');
      return;
    }
    const n = Math.max(1, Math.round(dmg * v));
    B.hp -= n; B.flash = 0.14;
    tocarSom('acerto_forte'); Game.shake(3, 0.12); Game.hitStop = 0.06;
    this.spark(pt ? pt.x : B.x, pt ? pt.y : B.y - 10, 10, [1, 0.8, 0.5]);
    if (Settings.data.danoNum) this.fx(B.x, B.y - 36, '-' + n, '#ffcf6e');
    if (B.hp <= B.max / 2 && B.phase === 1) { B.phase = 2; tocarSom('chefe_fase'); HUD.toast('Fase 2', ''); }
    if (B.hp <= 0) this.bossDown(B);
  },
  bossBomb(B, x, y) {
    if (B.kind === 'engolidor' && (B.state === 'under' || B.state === 'rise') && Math.hypot(B.x - x, B.y - y) < 36) {
      B.state = 'tonto'; B.t = 3.5; tocarSom('rugido'); HUD.toast('Tonto!', 'Agora a espada'); Game.shake(4, 0.4);
      return;
    }
    for (const pt of this.bossPoints(B)) if (Math.hypot(pt.x - x, pt.y - y) < 34 + pt.r) { this.hitBoss(B, 3, 'bomba', pt); break; }
  },
  bossHook(B, x, y) {
    if (B.kind !== 'zelador') return false;
    for (const q of B.plugs) if (!q.out && Math.hypot(q.x - x, q.y - y) < 12) { this.pullPlug(B, q); return true; }
    return false;
  },
  pullPlug(B, q) {
    q.out = true; tocarSom('choque'); tocarSom('gancho');
    this.spark(q.x, q.y, 14, [0.6, 0.8, 1.6]);
    if (B.plugs.every(z => z.out)) { B.shieldT = 6.5; tocarSom('chefe_fase'); HUD.toast('Núcleo aberto', 'Bata agora'); }
  },
  zeladorPrompt(D, B, P, E) {
    for (const q of B.plugs) {
      if (q.out || Math.hypot(q.x - P.x, q.y - P.y) > 22) continue;
      Game.prompt = 'SEGURE: PUXAR O CABO';
      if (Input.isDown('interact')) { q.holdT += 1 / 60; Game.promptK = q.holdT / 1.2; if (q.holdT >= 1.2) this.pullPlug(B, q); } else q.holdT = 0;
      return;
    }
  },
  bossDown(B) {
    const D = this.d, R = D.cur;
    B.dead = true; B.deadT = 0;
    tocarSom('chefe_vence'); Game.shake(6, 1); Input.rumble(1, 600);
    for (let k = 0; k < 40; k++) { const a = Math.random() * 6.28, s = 50 + Math.random() * 160; D.fx.push({ kind: 'p', x: B.x, y: B.y - 10, vx: Math.cos(a) * s, vy: Math.sin(a) * s, t: 0, life: 0.6 + Math.random() * 0.8, c: [1, 0.85, 0.5] }); }
    Registro.bicho(MZ_BOSS_BESTI[B.kind], 2);
    Registro.unlock(B.kind === 'brasa' ? 'brasa' : B.kind === 'esporos' ? 'esporos' : B.kind);
    Registro.best('chefes', (Registro.d.best.chefes || 0) + 1);
    if (Inv.d.chefes.indexOf(B.kind) < 0) Inv.d.chefes.push(B.kind);
    Game.stats.kills++;
    for (const e of R.enemies) if (!e.dead) { e.dead = true; e.deadT = 0; }
    D.relic = { x: R.x0 + 13.5 * MZ_T, y: R.y0 + 7 * MZ_T, id: Inv.hasRelic(B.kind) ? null : B.kind, taken: false, t: 0 };
    D.bossDone = true;
    HUD.toast(D.theme.bossName + ' VENCIDO', D.relic.id ? 'Pegue a relíquia' : 'Você já tem a relíquia: leve o tesouro');
  },
  updateBoss(dt, D, R, P) {
    const B = D.boss;
    if (!B) return;
    if (D.relic) D.relic.t += dt;
    if (B.dead) { B.deadT += dt; return; }
    if (B.flash > 0) B.flash -= dt;
    B.a += dt;
    const dx = P.x - B.x, dy = P.y - B.y, dist = Math.hypot(dx, dy) || 1;
    if (B.state === 'acorda') { B.t -= dt; if (B.t <= 0) B.state = B.kind === 'brasa' ? 'quente' : B.kind === 'capitao' ? 'visivel' : B.kind === 'coroa' ? 'anda' : B.kind === 'esporos' ? 'escuro' : B.kind === 'engolidor' ? 'under' : 'ativo'; return; }
    const touch = (r, dmg) => { if (dist < r) this.hurt(dmg, 'masmorra', B.x, B.y); };
    const fan = (n, sp, a0, kind) => { for (let i = 0; i < n; i++) { const a = a0 + i / n * Math.PI * 2; D.shots.push({ kind: kind || 'fogo', x: B.x, y: B.y - 8, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, t: 0, life: 2.6, foe: true, dmg: 1 }); } };
    const aimShot = (sp, kind, spread) => { const a = Math.atan2(P.y - 8 - (B.y - 8), P.x - B.x) + (spread || 0); D.shots.push({ kind, x: B.x, y: B.y - 8, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, t: 0, life: 2.4, foe: true, dmg: 1 }); };
    const speedK = B.phase === 2 ? 1.35 : 1;
    switch (B.kind) {
      case 'engolidor': {
        B.t -= dt;
        if (B.state === 'under') {
          // nada debaixo da areia atrás de você (a areia mexe)
          B.x += dx / dist * 70 * speedK * dt; B.y += dy / dist * 70 * speedK * dt;
          if (Math.random() < dt * 20) D.fx.push({ kind: 'p', x: B.x + (Math.random() - 0.5) * 20, y: B.y + (Math.random() - 0.5) * 10, vx: (Math.random() - 0.5) * 30, vy: -20, t: 0, life: 0.5, c: [0.85, 0.72, 0.5] });
          if (B.t <= 0) { B.state = 'rise'; B.t = 0.9; tocarSom('inimigo_aviso'); }
        } else if (B.state === 'rise') {
          if (B.t <= 0) { B.state = 'up'; B.t = 1.6; tocarSom('rugido'); Game.shake(4, 0.3); touch(26, 2); }
        } else if (B.state === 'up') {
          touch(18, 1);
          if (B.t <= 0) { B.state = 'under'; B.t = 2.4 + Math.random() * 1.2; }
        } else if (B.state === 'tonto') {
          if (B.t <= 0) { B.state = 'under'; B.t = 2; }
        }
        break;
      }
      case 'zelador': {
        if (B.shieldT > 0) { B.shieldT -= dt; if (B.shieldT <= 0) { for (const q of B.plugs) { q.out = false; q.holdT = 0; } tocarSom('choque'); HUD.toast('Os cabos voltaram', 'Puxe de novo com o gancho'); } }
        else {
          B.fireT -= dt;
          if (B.fireT <= 0 && !B.aimT) { B.aimT = 0.8; B.aim = Math.atan2(P.y - 8 - (B.y - 8), P.x - B.x); tocarSom('inimigo_aviso'); }
          if (B.aimT) { B.aimT -= dt; if (B.aimT <= 0) { B.aimT = 0; B.fireT = 2.4 / speedK; const a = B.aim; D.shots.push({ kind: 'laser', x: B.x, y: B.y - 8, vx: Math.cos(a) * 300, vy: Math.sin(a) * 300, t: 0, life: 1.5, foe: true, dmg: 1 }); tocarSom('choque'); } }
          if (B.phase === 2 && R.enemies.filter(e => !e.dead).length < 2 && Math.random() < dt * 0.25) R.enemies.push(this.makeFoe('drone', B.x + (Math.random() - 0.5) * 60, B.y + 30, Math.random));
        }
        touch(22, 1);
        break;
      }
      case 'brasa': {
        B.t -= dt;
        if (B.state === 'quente') {
          B.fireT -= dt;
          if (B.fireT <= 0) { B.fireT = 1.5 / speedK; fan(B.phase === 2 ? 10 : 8, 85, B.a * 0.7); tocarSom('fogo'); }
          touch(26, 2);
          if (B.t <= 0) { B.state = 'frio'; B.t = B.phase === 2 ? 2.4 : 3.2; tocarSom('lanterna_desliga'); }
        } else if (B.state === 'frio') {
          if (B.t <= 0) { B.state = 'quente'; B.t = B.phase === 2 ? 3.5 : 5; tocarSom('fogo'); }
        }
        break;
      }
      case 'coroa': {
        B.t -= dt;
        const exposed = B.crystals.every(c => c.hp <= 0);
        if (B.state === 'anda') {
          B.x += B.dir * 40 * speedK * dt;
          if (B.x < R.x0 + 6 * MZ_T) B.dir = 1; if (B.x > R.x0 + 21 * MZ_T) B.dir = -1;
          if (B.t <= 0) {
            const r = Math.random();
            if (dist < 50) { B.state = 'garra'; B.t = 0.6; tocarSom('inimigo_aviso'); }
            else if (r < 0.55) { B.state = 'bolhas'; B.t = 0.4; }
            else if (!exposed) { B.state = 'baixa'; B.t = 2.2; HUD.popup('A COROA ABAIXOU', B.x, B.y - 40, '#9fe0e8'); }
            else B.t = 1;
          }
        } else if (B.state === 'garra') { if (B.t <= 0) { touch(52, 2); Game.shake(3, 0.2); tocarSom('acerto_forte'); B.state = 'anda'; B.t = 1.8; } }
        else if (B.state === 'bolhas') { if (B.t <= 0) { for (let i = -1; i <= 1; i++) aimShot(95, 'bolha', i * 0.25); tocarSom('bolhas'); B.state = 'anda'; B.t = 2.2 / speedK; } }
        else if (B.state === 'baixa') { if (B.t <= 0) { B.state = 'anda'; B.t = 2; } }
        touch(20, 1);
        break;
      }
      case 'esporos': {
        // anda só no escuro: a lanterna nela trava e, depois de 1,2 s de luz, abre o ponto fraco
        const p = Game.player;
        const lit = p.lantern && dist < this.lightR(p) + 10;
        if (B.openT > 0) { B.openT -= dt; if (B.openT <= 0) B.litT = 0; }
        else if (lit) { B.litT += dt; if (B.litT >= 1.2) { B.openT = 3; tocarSom('segredo'); HUD.popup('PONTO FRACO', B.x, B.y - 40, '#e0b0ff'); } }
        else { B.litT = Math.max(0, B.litT - dt * 2); const sp = (p.lantern ? 34 : 62) * speedK; B.x += dx / dist * sp * dt; B.y += dy / dist * sp * dt; }
        B.x = clamp(B.x, R.x0 + 3 * MZ_T, R.x0 + (MZ_W - 3) * MZ_T); B.y = clamp(B.y, R.y0 + 3 * MZ_T, R.y0 + (MZ_H - 3) * MZ_T);
        B.cloudT -= dt;
        if (B.cloudT <= 0) { B.cloudT = 3.2 / speedK; D.clouds.push({ x: P.x + (Math.random() - 0.5) * 40, y: P.y + (Math.random() - 0.5) * 30, r: 18, t: 0, life: 4.5, hurtT: 0 }); tocarSom('tinta'); }
        B.spawnT -= dt;
        if (B.spawnT <= 0) { B.spawnT = 12; if (R.enemies.filter(e => !e.dead).length < 3) R.enemies.push(this.makeFoe('esporado', B.x + 30, B.y + 20, Math.random)); }
        if (B.openT <= 0) touch(22, 2);
        for (const c of D.clouds) if (c.t > 0.8 && Math.hypot(c.x - P.x, c.y - P.y) < c.r) { c.hurtT -= dt; if (c.hurtT <= 0) { c.hurtT = 1.2; this.hurt(1, 'masmorra'); } }
        break;
      }
      case 'capitao': {
        B.t -= dt;
        if (B.state === 'visivel') {
          B.alpha = 1;
          if (!B.atk && B.t < 1.3) {
            B.atk = true;
            if (dist < 44) { touch(46, 2); tocarSom('espada'); Game.shake(2, 0.15); }
            else { aimShot(130, 'onda'); tocarSom('espada'); }
          }
          if (B.t <= 0) { B.state = 'some'; B.t = 0.5; B.atk = false; }
        } else if (B.state === 'some') {
          B.alpha = Math.max(0, B.t / 0.5);
          if (B.t <= 0) {
            B.state = 'longe'; B.t = 1.1 / speedK;
            const a = Math.random() * 6.28; B.x = clamp(P.x + Math.cos(a) * 60, R.x0 + 3 * MZ_T, R.x0 + (MZ_W - 3) * MZ_T); B.y = clamp(P.y + Math.sin(a) * 45, R.y0 + 3 * MZ_T, R.y0 + (MZ_H - 3) * MZ_T);
            if (B.phase === 2 && R.enemies.filter(e => !e.dead).length < 2) R.enemies.push(this.makeFoe('fantasma', B.x, B.y, Math.random));
          }
        } else if (B.state === 'longe') {
          B.alpha = 0;
          if (B.t <= 0) { B.state = 'aparece'; B.t = 0.4; tocarSom('inimigo_alerta'); }
        } else if (B.state === 'aparece') {
          B.alpha = 1 - B.t / 0.4;
          if (B.t <= 0) { B.state = 'visivel'; B.t = 1.9; }
        }
        break;
      }
    }
  },

  // ---------- desenho ----------
  draw(g, K) {
    const D = this.d;
    if (!D) { g.fillStyle = '#000'; g.fillRect(0, 0, VIEW_W * K, VIEW_H * K); return; }
    g.fillStyle = '#050405'; g.fillRect(0, 0, VIEW_W * K, VIEW_H * K);
    const cam = D.cam, sx = x => Math.round((x - cam.x) * K), sy = y => Math.round((y - cam.y) * K);
    const rooms = D.trans ? [D.trans.from, D.trans.to] : [D.cur];
    for (const R of rooms) {
      if (!R.canvas) R.canvas = this.renderRoom(D, R, K);
      g.drawImage(R.canvas, sx(R.x0), sy(R.y0));
      this.drawRoomDyn(g, K, D, R, sx, sy);
    }
    const R = D.cur;
    // coisas no chão
    for (const q of D.drops) this.drawDrop(g, K, q, sx, sy);
    // inimigos, chefe e náufrago, por altura na tela
    const list = [];
    for (const Rr of rooms) for (const e of Rr.enemies) if (!e.dead || e.deadT < 0.5) list.push({ y: e.y, f: () => this.drawFoe(g, K, e, sx, sy) });
    if (D.boss && R.type === 'boss' && (!D.boss.dead || D.boss.deadT < 1.2)) list.push({ y: D.boss.y, f: () => this.drawBoss(g, K, D.boss, sx, sy) });
    list.push({ y: D.p.y, f: () => this.drawPlayer(g, K, D.p, sx, sy) });
    list.sort((a, b) => a.y - b.y);
    for (const o of list) o.f();
    // tiros, bombas, gancho, nuvens, efeitos
    for (const c of D.clouds) { const a = Math.min(1, c.t / 0.8) * Math.min(1, (c.life - c.t) / 0.8); g.fillStyle = `rgba(170,120,210,${0.35 * a})`; g.beginPath(); g.arc(sx(c.x), sy(c.y), c.r * K, 0, 7); g.fill(); }
    for (const s of D.shots) this.drawShot(g, K, s, sx, sy);
    for (const b of D.bombs) { g.fillStyle = '#26262c'; g.beginPath(); g.arc(sx(b.x), sy(b.y - 3), 4 * K, 0, 7); g.fill(); if (Math.floor(b.t * 14) % 2) { g.fillStyle = '#ffd070'; g.fillRect(sx(b.x) - K, sy(b.y - 9), 2 * K, 2 * K); } }
    const H = D.hook;
    if (H) {
      g.strokeStyle = '#8a9098'; g.lineWidth = K; g.beginPath(); g.moveTo(sx(D.p.x), sy(D.p.y - 8)); g.lineTo(sx(H.x), sy(H.y)); g.stroke();
      g.fillStyle = '#c0c4cc'; g.fillRect(sx(H.x) - 2 * K, sy(H.y) - 2 * K, 4 * K, 4 * K);
    }
    for (const f of D.fx) {
      if (f.kind === 'p') { g.fillStyle = `rgba(${f.c.map(v => Math.round(v * 255)).join(',')},${1 - f.t / f.life})`; g.fillRect(sx(f.x), sy(f.y), K, K); }
      else if (f.kind === 'boom') { const u = f.t / f.life; g.fillStyle = `rgba(255,200,110,${0.6 * (1 - u)})`; g.beginPath(); g.arc(sx(f.x), sy(f.y), (10 + 30 * u) * K, 0, 7); g.fill(); }
    }
    // maré da Coroa de Coral: a sala enche
    if (D.boss && D.boss.tide > 0 && R.type === 'boss') { g.fillStyle = `rgba(40,110,140,${0.1 + 0.07 * D.boss.tide})`; g.fillRect(sx(R.x0), sy(R.y0), MZ_W * MZ_T * K, MZ_H * MZ_T * K); }
    this.drawLight(g, K, D, R, sx, sy);
  },
  // chão, paredes e detalhes fixos da sala (desenhado uma vez)
  renderRoom(D, R, K) {
    const W = MZ_W * MZ_T, H = MZ_H * MZ_T, c = document.createElement('canvas');
    c.width = W * K; c.height = H * K;
    const g = c.getContext('2d'), id = g.createImageData(W * K, H * K), px = id.data, th = D.theme, s = (R.gx * 31 + R.gy * 17 + D.biome * 7) | 0;
    const tile = (tx, ty) => (tx < 0 || ty < 0 || tx >= MZ_W || ty >= MZ_H) ? 1 : R.tiles[ty * MZ_W + tx];
    for (let y = 0; y < H * K; y++) for (let x = 0; x < W * K; x++) {
      const ux = x / K, uy = y / K, tx = Math.floor(ux / MZ_T), ty = Math.floor(uy / MZ_T), v = tile(tx, ty);
      const fx = ux - tx * MZ_T, fy = uy - ty * MZ_T, n = hash3(Math.floor(ux), Math.floor(uy), s + 3), n2 = hash3(tx, ty, s + 5);
      let col;
      const wallish = v === 1 || v === 10 || (v === 3 && false);
      if (wallish) {
        // parede: topo claro; face da frente (embaixo, se tiver chão embaixo) mais escura
        const below = tile(tx, ty + 1), front = below !== 1 && below !== 10 && fy > MZ_T - 6;
        const brickRow = Math.floor(uy / 4), bx = Math.floor((ux + (brickRow % 2) * 4) / 8);
        col = front ? mulc(th.wall, 0.55 + 0.25 * (fy - (MZ_T - 6)) / 6) : mulc(th.top, 0.78 + 0.2 * hash3(bx, brickRow, s + 7));
        if (!front && ((ux + (brickRow % 2) * 4) % 8 < 0.6 || uy % 4 < 0.6)) col = mulc(col, 0.72);
        if (th.deck) col = mulc(mixc(th.top, [0.3, 0.22, 0.16], 0.3), 0.8 + 0.2 * hash3(Math.floor(uy / 3), 1, s));
      } else if (v === 2) {
        const depth = Math.min(1, fy / 5);
        col = mulc(th.wall, 0.15 * (1 - depth) + 0.02);
      } else if (v === 15) {
        col = mixc([0.18, 0.36, 0.42], [0.3, 0.5, 0.55], n * 0.4);
      } else if (v === 16) {
        col = mixc([0.9, 0.3, 0.05], [1, 0.62, 0.15], vnoise(ux / 5, uy / 5, s + 9));
      } else {
        // chão: lajes (ou tábuas no navio) com variação e rejunte
        if (th.deck) { const pl = Math.floor(uy / 5); col = mulc(th.floor, 0.8 + 0.18 * hash3(pl, Math.floor((ux + pl * 7) / 30), s + 11)); if (uy % 5 < 0.6) col = mulc(col, 0.6); }
        else { col = mulc(th.floor, 0.84 + 0.14 * n2 + 0.06 * n); if (fx < 0.7 || fy < 0.7) col = mulc(col, 0.7); }
        if (v === 12) { const st = Math.floor(fy / 4); col = mulc(th.wall, 0.2 + st * 0.08); }
        if (v === 8) col = mixc(col, [0.55, 0.5, 0.4], (fx > 3 && fx < 13 && fy > 3 && fy < 13) ? 0.6 : 0);
        // sombra das paredes em cima
        if (tile(tx, ty - 1) === 1 && fy < 4) col = mulc(col, 0.6 + fy * 0.1);
      }
      const i = (y * W * K + x) * 4;
      px[i] = clamp(col[0] * 255, 0, 255); px[i + 1] = clamp(col[1] * 255, 0, 255); px[i + 2] = clamp(col[2] * 255, 0, 255); px[i + 3] = 255;
    }
    g.putImageData(id, 0, 0);
    // postes do gancho e cristal
    for (let ty = 0; ty < MZ_H; ty++) for (let tx = 0; tx < MZ_W; tx++) {
      const v = R.tiles[ty * MZ_W + tx], X = tx * MZ_T * K, Y = ty * MZ_T * K;
      if (v === 9) { g.fillStyle = '#5a4630'; g.fillRect(X + 5 * K, Y + 2 * K, 6 * K, 13 * K); g.fillStyle = '#b8bcc4'; g.beginPath(); g.arc(X + 8 * K, Y + 3 * K, 3 * K, 0, 7); g.fill(); }
      if (v === 13) { g.fillStyle = '#2a3a44'; g.fillRect(X + 3 * K, Y + 8 * K, 10 * K, 7 * K); }
    }
    return c;
  },
  drawRoomDyn(g, K, D, R, sx, sy) {
    const t = this.t;
    // tochas (chama tremendo)
    for (let ty = 0; ty < MZ_H; ty++) for (let tx = 0; tx < MZ_W; tx++) {
      const v = R.tiles[ty * MZ_W + tx];
      const X = sx(R.x0 + tx * MZ_T), Y = sy(R.y0 + ty * MZ_T);
      if (v === 10) {
        g.fillStyle = '#3a2a1c'; g.fillRect(X + 6 * K, Y + 6 * K, 4 * K, 7 * K);
        const f = 0.7 + 0.3 * Math.sin(t * 13 + tx * 3 + ty);
        g.fillStyle = `rgb(255,${Math.round(150 + 60 * f)},60)`; g.fillRect(X + 6 * K, Y + Math.round((3 - f) * K), 4 * K, Math.round((4 + f * 2) * K));
      }
      if (v === 13) {
        const sw = R.switches.find(q => q.tx === tx && q.ty === ty), on = sw && sw.hit;
        g.fillStyle = on ? '#9ff0ff' : '#3a8aa0'; g.beginPath(); g.moveTo(X + 8 * K, Y); g.lineTo(X + 13 * K, Y + 8 * K); g.lineTo(X + 8 * K, Y + 12 * K); g.lineTo(X + 3 * K, Y + 8 * K); g.closePath(); g.fill();
      }
    }
    // portas
    for (const dk in R.doors) {
      const door = R.doors[dk], s = MZ_DOOR[dk], X = sx(R.x0 + s[0] * MZ_T), Y = sy(R.y0 + s[1] * MZ_T), S = MZ_T * K;
      if (door.type === 'crack' && !door.open) {
        // parede rachada: parece parede, com rachadura
        g.strokeStyle = 'rgba(20,14,10,0.8)'; g.lineWidth = K; g.beginPath(); g.moveTo(X + 3 * K, Y + 2 * K); g.lineTo(X + 8 * K, Y + 7 * K); g.lineTo(X + 6 * K, Y + 11 * K); g.lineTo(X + 12 * K, Y + 14 * K); g.stroke();
        continue;
      }
      g.fillStyle = '#0c0a0a'; g.fillRect(X, Y, S, S);                 // vão escuro
      const shut = R.shut && door.open;
      if (!door.open || shut) {
        const col = door.type === 'boss' ? '#7a2a2a' : door.type === 'lock' ? '#6a5030' : '#4a4a52';
        g.fillStyle = col; g.fillRect(X + K, Y + K, S - 2 * K, S - 2 * K);
        g.fillStyle = 'rgba(0,0,0,0.45)'; for (let i = 1; i < 4; i++) g.fillRect(X + Math.round(i * S / 4) - K / 2, Y + K, K, S - 2 * K);
        if (!door.open && door.type === 'lock') { g.fillStyle = '#e0b84a'; g.fillRect(X + 6 * K, Y + 5 * K, 4 * K, 5 * K); }
        if (!door.open && door.type === 'boss') { g.fillStyle = '#e0b84a'; g.beginPath(); g.arc(X + 8 * K, Y + 8 * K, 3.5 * K, 0, 7); g.fill(); g.fillStyle = '#7a2a2a'; g.fillRect(X + 7 * K, Y + 7 * K, 2 * K, 4 * K); }
      }
    }
    // placas e blocos
    for (const q of R.plates) {
      const on = R.blocks.some(b => b.tx === q.tx && b.ty === q.ty && !b.mv);
      const X = sx(R.x0 + q.tx * MZ_T), Y = sy(R.y0 + q.ty * MZ_T);
      g.fillStyle = on ? '#8a7a40' : '#b8a060'; g.fillRect(X + 3 * K, Y + 3 * K, 10 * K, 10 * K);
    }
    for (const b of R.blocks) {
      const X = sx(R.x0 + b.tx * MZ_T + b.ox), Y = sy(R.y0 + b.ty * MZ_T + b.oy), S = MZ_T * K;
      g.fillStyle = mulHex(D.theme.top, 0.9); g.fillRect(X + K, Y - 3 * K, S - 2 * K, S - 2 * K);
      g.fillStyle = mulHex(D.theme.wall, 0.6); g.fillRect(X + K, Y + S - 5 * K, S - 2 * K, 4 * K);
      g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(X + 3 * K, Y, S - 6 * K, K);
    }
    // baú, monte de cinzas, relíquia
    const C = R.chest;
    if (C) {
      const X = sx(C.x), Y = sy(C.y);
      g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(X - 8 * K, Y + 3 * K, 16 * K, 3 * K);
      g.fillStyle = C.open ? '#5a3a20' : '#7a4e28'; g.fillRect(X - 8 * K, Y - 8 * K, 16 * K, 12 * K);
      g.fillStyle = C.open ? '#2a1a10' : '#8e5e32'; g.fillRect(X - 8 * K, Y - 8 * K, 16 * K, C.open ? 3 * K : 5 * K);
      g.fillStyle = '#d8b04a'; g.fillRect(X - K, Y - 4 * K, 2 * K, 3 * K); g.fillRect(X - 8 * K, Y - 3 * K, 16 * K, K);
      if (C.item === 'bigkey' && !C.open) { g.fillStyle = '#e8c860'; g.fillRect(X - 9 * K, Y - 9 * K, 2 * K, 2 * K); g.fillRect(X + 7 * K, Y - 9 * K, 2 * K, 2 * K); }
      if (C.caged) { g.fillStyle = '#9aa0a8'; for (let i = -10; i <= 10; i += 4) g.fillRect(X + i * K, Y - 14 * K, K, 19 * K); g.fillRect(X - 10 * K, Y - 14 * K, 21 * K, K); }
    }
    if (R.mound && !R.mound.dug) { const X = sx(R.mound.x), Y = sy(R.mound.y); g.fillStyle = '#4a4442'; g.beginPath(); g.ellipse(X, Y, 10 * K, 6 * K, 0, 0, 7); g.fill(); g.fillStyle = '#6a625e'; g.beginPath(); g.ellipse(X - 2 * K, Y - 2 * K, 6 * K, 3 * K, 0, 0, 7); g.fill(); g.strokeStyle = '#d8b04a'; g.lineWidth = K; g.beginPath(); g.moveTo(X - 3 * K, Y - 3 * K); g.lineTo(X + 3 * K, Y + 1 * K); g.moveTo(X + 3 * K, Y - 3 * K); g.lineTo(X - 3 * K, Y + 1 * K); g.stroke(); }
    if (R.type === 'boss' && D.relic && !D.relic.taken) {
      const Q = D.relic, X = sx(Q.x), Y = sy(Q.y - 10 - Math.sin(Q.t * 2) * 3);
      g.fillStyle = 'rgba(255,220,140,0.25)'; g.beginPath(); g.arc(X, Y, 14 * K, 0, 7); g.fill();
      g.fillStyle = Q.id ? '#f0d070' : '#e8d8a8'; g.beginPath(); g.moveTo(X, Y - 7 * K); g.lineTo(X + 6 * K, Y); g.lineTo(X, Y + 7 * K); g.lineTo(X - 6 * K, Y); g.closePath(); g.fill();
    }
  },
  drawDrop(g, K, q, sx, sy) {
    const X = sx(q.x), Y = sy(q.y - 4 - Math.abs(Math.sin(q.t * 4)) * 2);
    if (q.t > 9 && Math.floor(q.t * 8) % 2) return;
    if (q.kind === 'coracao') { g.fillStyle = '#d2493a'; g.fillRect(X - 3 * K, Y - 2 * K, 2 * K, 2 * K); g.fillRect(X + K, Y - 2 * K, 2 * K, 2 * K); g.fillRect(X - 3 * K, Y, 6 * K, 2 * K); g.fillRect(X - K, Y + 2 * K, 2 * K, K); }
    else if (q.kind === 'conchas') { g.fillStyle = '#f0d68a'; g.beginPath(); g.arc(X, Y, 3 * K, Math.PI, 0); g.fill(); }
    else if (q.kind === 'bombas') { g.fillStyle = '#26262c'; g.beginPath(); g.arc(X, Y, 3 * K, 0, 7); g.fill(); }
    else { g.fillStyle = '#c8b090'; g.fillRect(X - 4 * K, Y, 8 * K, K); }
  },
  drawFoe(g, K, e, sx, sy) {
    const X = sx(e.x), Y = sy(e.y);
    const a = e.dead ? Math.max(0, 1 - e.deadT / 0.5) : e.kind === 'fantasma' ? 0.15 + 0.85 * this.ghostA(e) : 1;
    g.save(); g.globalAlpha = a;
    g.fillStyle = 'rgba(0,0,0,0.3)'; g.beginPath(); g.ellipse(X, Y + 2 * K, 7 * K, 3 * K, 0, 0, 7); g.fill();
    const tell = e.state === 'tell' && Math.floor(e.t * 14) % 2 === 0;
    if (e.kind === 'drone') {
      const hy = Y - (8 + Math.sin(e.anim * 4) * 2) * K;
      g.fillStyle = '#5a5e66'; g.beginPath(); g.arc(X, hy, 6 * K, 0, 7); g.fill();
      g.fillStyle = '#8a8e96'; g.beginPath(); g.arc(X - 2 * K, hy - 2 * K, 3 * K, 0, 7); g.fill();
      g.fillStyle = e.state === 'aim' ? '#ff4030' : '#c03028'; g.fillRect(X - K, hy - K, 2 * K, 2 * K);
      g.fillStyle = 'rgba(200,210,220,0.5)'; const rr = e.anim * 30; for (const k of [-1, 1]) g.fillRect(X + k * 7 * K - Math.round(Math.cos(rr) * 3 * K), hy - 6 * K, Math.round(Math.abs(Math.cos(rr)) * 6 * K) + K, K);
      if (e.state === 'aim') { g.strokeStyle = 'rgba(255,40,30,0.7)'; g.lineWidth = K; g.beginPath(); g.moveTo(X, hy); g.lineTo(X + Math.cos(e.aim) * 200 * K, hy + Math.sin(e.aim) * 200 * K); g.stroke(); }
    } else if (e.kind === 'afogado') {
      // gente afogada vista de cima: ombros, cabeça com cabelo de alga
      g.translate(X, Y - 6 * K); g.rotate(e.ang + Math.PI / 2);
      g.fillStyle = tell ? '#e8f0e0' : '#3e5a4a'; g.fillRect(-7 * K, -3 * K, 14 * K, 6 * K);
      g.fillStyle = '#6a8a76'; g.beginPath(); g.arc(0, 0, 4 * K, 0, 7); g.fill();
      g.fillStyle = '#2a4a2a'; g.fillRect(-4 * K, -1 * K, 8 * K, 3 * K);
      g.fillStyle = '#5a7a66'; g.fillRect(-9 * K, -6 * K - Math.round(Math.sin(e.anim * 6) * 2 * K), 3 * K, 6 * K); g.fillRect(6 * K, -6 * K + Math.round(Math.sin(e.anim * 6) * 2 * K), 3 * K, 6 * K);
    } else {
      // escorpião, brasa, caranguejo, esporado, fantasma: o mesmo desenho do lado de fora (atlas)
      const name = e.kind === 'brasa' ? 'ember' : 'crawler' + ({ escorpiao: this.d.biome > 3 ? 0 : this.d.biome, caranguejo: 5, esporado: 6, fantasma: 7 }[e.kind] || 0);
      let def; try { def = Sprites.get(name, e.kind === 'brasa' ? Math.floor(e.anim * 8) % 3 : (e.frozen ? 0 : Math.floor(e.anim * 9) % 2)); } catch (er) { def = null; }
      if (def) {
        const im = AtlasImg.get(def), scl = K / Sprites.K;
        g.translate(X, Y - (e.kind === 'brasa' ? 6 * K : 0));
        if (e.kind !== 'brasa') g.rotate(e.ang);
        g.drawImage(im, Math.round(-def.px * def.w * scl), Math.round(-def.py * def.h * scl), Math.round(def.w * scl), Math.round(def.h * scl));
        if (tell || e.flash > 0) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = a * 0.6; g.drawImage(im, Math.round(-def.px * def.w * scl), Math.round(-def.py * def.h * scl), Math.round(def.w * scl), Math.round(def.h * scl)); }
      }
    }
    g.restore();
  },
  drawShot(g, K, s, sx, sy) {
    const X = sx(s.x), Y = sy(s.y);
    if (s.kind === 'flecha') { const a = Math.atan2(s.vy, s.vx); g.save(); g.translate(X, Y); g.rotate(a); g.fillStyle = '#8a6a44'; g.fillRect(-6 * K, -K / 2, 10 * K, K); g.fillStyle = '#c8ccd4'; g.fillRect(4 * K, -K, 2 * K, 2 * K); g.restore(); }
    else if (s.kind === 'laser') { g.fillStyle = '#ff5040'; g.fillRect(X - 2 * K, Y - 2 * K, 4 * K, 4 * K); g.fillStyle = 'rgba(255,80,60,0.35)'; g.beginPath(); g.arc(X, Y, 5 * K, 0, 7); g.fill(); }
    else if (s.kind === 'fogo') { g.fillStyle = '#ffb040'; g.beginPath(); g.arc(X, Y, 3.5 * K, 0, 7); g.fill(); g.fillStyle = 'rgba(255,120,30,0.35)'; g.beginPath(); g.arc(X, Y, 6 * K, 0, 7); g.fill(); }
    else if (s.kind === 'bolha') { g.strokeStyle = '#bff0ff'; g.lineWidth = K; g.beginPath(); g.arc(X, Y, 4 * K, 0, 7); g.stroke(); }
    else if (s.kind === 'onda') { g.fillStyle = 'rgba(160,220,240,0.75)'; g.beginPath(); g.arc(X, Y, 5 * K, 0, 7); g.fill(); }
  },
  drawPlayer(g, K, P, sx, sy) {
    const p = Game.player;
    if (p.inv > 0 && !p.dead && Math.floor(this.t * 18) % 2 === 0) return;
    const X = sx(P.x), Y = sy(P.y);
    let sc = 1;
    if (P.fall > 0) sc = Math.max(0.05, P.fall / 0.5);
    g.fillStyle = 'rgba(0,0,0,0.3)'; g.beginPath(); g.ellipse(X, Y, 6 * K * sc, 2.5 * K * sc, 0, 0, 7); g.fill();
    const ang = P.atkT >= 0 ? P.dir : P.dir;
    const oct = ((Math.round(ang / (Math.PI / 4)) % 8) + 8) % 8, o = OCTANTS[oct];
    let anim = P.moving ? 'walk' : 'idle', fr = P.moving ? Math.floor(P.anim) % 8 : Math.floor(this.t * 2.2) % 4;
    if (P.atkT >= 0) { anim = 'atk' + Math.min(2, P.combo); fr = Math.min(2, Math.floor(P.atkT / 0.1)); }
    else if (P.dodgeT > 0) { anim = 'dodge'; fr = Math.min(3, Math.floor((0.32 - P.dodgeT) / 0.08)); }
    else if (p.dead) { anim = 'death'; fr = Math.min(3, Math.floor(p.deadT / 0.2)); }
    let def; try { def = Sprites.get('pc_' + anim + '_' + o[0], fr); } catch (er) { return; }
    const im = AtlasImg.get(def), scl = K / Sprites.K * sc;
    g.save(); g.translate(X, Y);
    if (o[1]) g.scale(-1, 1);
    g.drawImage(im, Math.round(-def.px * def.w * scl), Math.round(-def.py * def.h * scl), Math.round(def.w * scl), Math.round(def.h * scl));
    g.restore();
  },
  // escuro: cada sala tem a sua luz (tochas, lanterna, brilhos)
  drawLight(g, K, D, R, sx, sy) {
    const p = Game.player;
    let amb = R.dark ? 0.05 : D.theme.amb;
    if (Inv.hasRelic('matriarca')) amb = Math.min(1, amb + 0.12);
    if (amb >= 0.98) return;
    const m = this.mask || (this.mask = document.createElement('canvas'));
    if (m.width !== VIEW_W * K) { m.width = VIEW_W * K; m.height = VIEW_H * K; }
    const mg = m.getContext('2d');
    mg.globalCompositeOperation = 'source-over';
    mg.fillStyle = `rgba(4,3,6,${1 - amb})`; mg.fillRect(0, 0, m.width, m.height);
    mg.globalCompositeOperation = 'destination-out';
    const hole = (x, y, r, a) => { const gr = mg.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(0,0,0,${a})`); gr.addColorStop(0.6, `rgba(0,0,0,${a * 0.6})`); gr.addColorStop(1, 'rgba(0,0,0,0)'); mg.fillStyle = gr; mg.fillRect(x - r, y - r, r * 2, r * 2); };
    const rooms = D.trans ? [D.trans.from, D.trans.to] : [R];
    for (const Rr of rooms) for (let ty = 0; ty < MZ_H; ty++) for (let tx = 0; tx < MZ_W; tx++) {
      const v = Rr.tiles[ty * MZ_W + tx];
      if (v === 10) hole(sx(Rr.x0 + (tx + 0.5) * MZ_T), sy(Rr.y0 + (ty + 0.5) * MZ_T), (56 + Math.sin(this.t * 9 + tx) * 3) * K, 0.7);
      else if (v === 16) hole(sx(Rr.x0 + (tx + 0.5) * MZ_T), sy(Rr.y0 + (ty + 0.5) * MZ_T), 26 * K, 0.6);
    }
    const P = D.p;
    if (p.lantern) hole(sx(P.x), sy(P.y - 8), this.lightR(p) * K, 1);
    else hole(sx(P.x), sy(P.y - 8), (raceRules(p).glow ? 50 : 30) * K, raceRules(p).glow ? 0.85 : 0.55);
    for (const s of D.shots) if (s.kind !== 'flecha') hole(sx(s.x), sy(s.y), 14 * K, 0.7);
    for (const f of D.fx) if (f.kind === 'boom') hole(sx(f.x), sy(f.y), 60 * K, 0.9);
    const B = D.boss;
    if (B && !B.dead && R.type === 'boss') {
      if (B.kind === 'brasa') hole(sx(B.x), sy(B.y - 6), (B.state === 'quente' ? 110 : 50) * K, 0.9);
      if (B.kind === 'esporos' && B.openT > 0) hole(sx(B.x), sy(B.y - 6), 40 * K, 0.7);
      if (B.kind === 'zelador') hole(sx(B.x), sy(B.y - 6), 50 * K, 0.6);
    }
    if (D.relic && !D.relic.taken && R.type === 'boss') hole(sx(D.relic.x), sy(D.relic.y - 10), 40 * K, 0.8);
    g.drawImage(m, 0, 0);
  },
  drawBoss(g, K, B, sx, sy) {
    const X = sx(B.x), Y = sy(B.y), fl = B.flash > 0;
    const a = B.dead ? Math.max(0, 1 - B.deadT / 1.2) : 1;
    g.save(); g.globalAlpha = a;
    const blob = (r, c1, c2, ox, oy) => { const gr = g.createRadialGradient(X + (ox || 0) - r * 0.3 * K, Y + (oy || 0) - r * 0.4 * K, r * 0.2 * K, X + (ox || 0), Y + (oy || 0), r * K); gr.addColorStop(0, fl ? '#ffffff' : c1); gr.addColorStop(1, c2); g.fillStyle = gr; g.beginPath(); g.arc(X + (ox || 0), Y + (oy || 0), r * K, 0, 7); g.fill(); };
    switch (B.kind) {
      case 'engolidor': {
        if (B.state === 'under' || B.state === 'rise') {
          g.fillStyle = 'rgba(60,40,20,0.35)'; g.beginPath(); g.ellipse(X, Y, (B.state === 'rise' ? 22 : 14) * K, (B.state === 'rise' ? 12 : 7) * K, 0, 0, 7); g.fill();
          if (B.state === 'rise') { g.strokeStyle = 'rgba(230,200,140,0.8)'; g.lineWidth = K; g.beginPath(); g.arc(X, Y, (26 - B.t * 10) * K, 0, 7); g.stroke(); }
        } else {
          let def; try { def = Sprites.get('verme', 0); } catch (er) { def = null; }
          if (def) { const im = AtlasImg.get(def), scl = K / Sprites.K * 1.6; g.translate(X, Y - 10 * K); g.rotate(B.a * 0.3); g.drawImage(im, -def.w * scl / 2, -def.h * scl / 2, def.w * scl, def.h * scl); if (fl) { g.globalCompositeOperation = 'lighter'; g.drawImage(im, -def.w * scl / 2, -def.h * scl / 2, def.w * scl, def.h * scl); } }
          if (B.state === 'tonto') { g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#f0e070'; for (let i = 0; i < 3; i++) { const aa = this.t * 4 + i * 2.1; g.fillRect(X + Math.cos(aa) * 16 * K, Y - 40 * K + Math.sin(aa) * 5 * K, 3 * K, 3 * K); } }
        }
        break;
      }
      case 'zelador': {
        for (const q of B.plugs) {
          g.strokeStyle = q.out ? 'rgba(60,60,70,0.8)' : `rgba(120,200,255,${0.6 + 0.3 * Math.sin(this.t * 10)})`; g.lineWidth = 2 * K;
          g.beginPath(); g.moveTo(X, Y - 6 * K); g.lineTo(sx(q.x), sy(q.y)); g.stroke();
          g.fillStyle = '#4a4e56'; g.fillRect(sx(q.x) - 7 * K, sy(q.y) - 7 * K, 14 * K, 14 * K);
          g.fillStyle = q.out ? '#2a2a30' : '#9fd8ff'; g.fillRect(sx(q.x) - 3 * K, sy(q.y) - 3 * K, 6 * K, 6 * K);
        }
        blob(18, '#a8acb4', '#3a3e46', 0, -6 * K);
        g.fillStyle = B.shieldT > 0 ? '#ffcf6e' : '#ff4030'; g.beginPath(); g.arc(X, Y - 6 * K, 5 * K, 0, 7); g.fill();
        if (!(B.shieldT > 0)) { g.strokeStyle = `rgba(140,210,255,${0.5 + 0.3 * Math.sin(this.t * 6)})`; g.lineWidth = 2 * K; g.beginPath(); g.arc(X, Y - 6 * K, 23 * K, 0, 7); g.stroke(); }
        if (B.aimT) { g.strokeStyle = 'rgba(255,40,30,0.7)'; g.lineWidth = K; g.beginPath(); g.moveTo(X, Y - 6 * K); g.lineTo(X + Math.cos(B.aim) * 300 * K, Y - 6 * K + Math.sin(B.aim) * 300 * K); g.stroke(); }
        break;
      }
      case 'brasa': {
        const hot = B.state === 'quente';
        blob(20 + Math.sin(this.t * 6) * (hot ? 1.5 : 0.3), hot ? '#ffd080' : '#a8a4a0', hot ? '#a02808' : '#3a3634', 0, -6 * K);
        g.strokeStyle = hot ? 'rgba(255,240,180,0.8)' : 'rgba(40,36,34,0.8)'; g.lineWidth = K;
        for (let i = 0; i < 6; i++) { const aa = i * 1.05 + 0.3; g.beginPath(); g.moveTo(X + Math.cos(aa) * 6 * K, Y - 6 * K + Math.sin(aa) * 6 * K); g.lineTo(X + Math.cos(aa + 0.2) * 17 * K, Y - 6 * K + Math.sin(aa + 0.2) * 17 * K); g.stroke(); }
        break;
      }
      case 'coroa': {
        blob(22, '#f0a898', '#7a3a3a', 0, -2 * K);
        // garras
        g.fillStyle = '#c86a5a';
        const open = B.state === 'garra' ? 1 : 0;
        for (const s of [-1, 1]) { g.beginPath(); g.ellipse(X + s * (24 + open * 4) * K, Y + 6 * K, 9 * K, 6 * K, s * 0.4, 0, 7); g.fill(); }
        const low = B.state === 'baixa' ? 8 : 0;
        for (const c of B.crystals) {
          if (c.hp <= 0) { g.fillStyle = '#4a3030'; g.fillRect(X + (c.ox - 2) * K, Y + (c.oy - 12 + low) * K, 4 * K, 3 * K); continue; }
          g.fillStyle = '#9ff0ff'; g.beginPath(); g.moveTo(X + c.ox * K, Y + (c.oy - 20 + low) * K); g.lineTo(X + (c.ox + 4) * K, Y + (c.oy - 12 + low) * K); g.lineTo(X + c.ox * K, Y + (c.oy - 8 + low) * K); g.lineTo(X + (c.ox - 4) * K, Y + (c.oy - 12 + low) * K); g.closePath(); g.fill();
        }
        break;
      }
      case 'esporos': {
        blob(24, '#8a6aa8', '#2a1a3a', 0, -8 * K);
        g.fillStyle = '#d8e8c0';
        for (let i = 0; i < 7; i++) { const aa = i * 0.9 + 0.5; g.beginPath(); g.arc(X + Math.cos(aa) * 14 * K, Y - 8 * K + Math.sin(aa) * 10 * K, 2.5 * K, 0, 7); g.fill(); }
        if (B.openT > 0) { g.fillStyle = `rgba(255,200,255,${0.7 + 0.3 * Math.sin(this.t * 12)})`; g.beginPath(); g.arc(X, Y - 8 * K, 7 * K, 0, 7); g.fill(); }
        else if (B.litT > 0) { g.strokeStyle = 'rgba(255,230,160,0.8)'; g.lineWidth = K; g.beginPath(); g.arc(X, Y - 8 * K, 27 * K, -Math.PI / 2, -Math.PI / 2 + B.litT / 1.2 * Math.PI * 2); g.stroke(); }
        break;
      }
      case 'capitao': {
        g.globalAlpha = a * (0.1 + 0.9 * B.alpha);
        g.fillStyle = 'rgba(0,0,0,0.3)'; g.beginPath(); g.ellipse(X, Y + 2 * K, 10 * K, 4 * K, 0, 0, 7); g.fill();
        g.fillStyle = fl ? '#ffffff' : '#2a2e3a'; g.fillRect(X - 10 * K, Y - 22 * K, 20 * K, 20 * K);         // casaco
        g.fillStyle = '#c8d8e8'; g.fillRect(X - 5 * K, Y - 30 * K, 10 * K, 9 * K);                            // sem rosto: só névoa clara
        g.fillStyle = '#1a1c24'; g.fillRect(X - 9 * K, Y - 33 * K, 18 * K, 4 * K); g.fillRect(X - 5 * K, Y - 36 * K, 10 * K, 4 * K);   // chapéu
        g.fillStyle = '#d8dce4'; g.fillRect(X + 9 * K, Y - 16 * K, 12 * K, 2 * K);                            // sabre
        break;
      }
    }
    g.restore();
  },
  // HUD: nome, chaves, mapa da masmorra, vida do chefe
  drawHud(hud, g, W, H, ty) {
    const G = Game;
    if (G.scene !== 'masmorra' || !this.d) return ty;
    const D = this.d;
    hud.stext(D.theme.name.toUpperCase(), W - 8, ty + 2, '#e0b25a', 1, 'right'); ty += 10;
    hud.stext('CHAVES ' + D.keys + (D.bigKey ? '  ·  CHAVE GRANDE' : ''), W - 8, ty + 2, '#cfc8b8', 1, 'right'); ty += 10;
    const tl = Inv.d.tool, n = tl === 'bombas' ? ' ' + Inv.d.bombas : tl === 'arco' ? ' ' + Inv.d.flechas : '';
    hud.stext('NA MÃO: ' + TOOL_NAMES[tl].toUpperCase() + n, W - 8, ty + 2, '#cfc8b8', 1, 'right'); ty += 12;
    // mapa: salas vistas (cinza) e visitadas (claro); você em amarelo; chefe em vermelho depois da chave grande
    const cs = 6, mx = W - 8 - 5 * (cs + 1), my = ty;
    for (const R of D.rooms.values()) {
      if (!R.seen) continue;
      const x = mx + R.gx * (cs + 1), y = my + R.gy * (cs + 1);
      g.fillStyle = R === D.cur ? '#f2c46b' : R.visited ? 'rgba(220,214,200,0.8)' : 'rgba(140,134,124,0.6)';
      if (R.type === 'boss' && R !== D.cur) g.fillStyle = D.bigKey || R.visited ? '#c0443a' : 'rgba(140,134,124,0.6)';
      g.fillRect(x, y, cs, cs);
      if (R.chest && !R.chest.open && R.visited) { g.fillStyle = '#5a3a20'; g.fillRect(x + 2, y + 2, 2, 2); }
    }
    ty += 4 * (cs + 1) + 4;
    const B = D.boss;
    if (B && !B.dead && D.cur.type === 'boss' && B.state !== 'acorda') HUD.bossBar(D.theme.bossName, B.hp / B.max, this.vulnerable(B) > 0 ? '#f0c46a' : '#b0402a');
    return ty;
  },
  saveSpot(G) {
    if (G.scene !== 'masmorra' || !this.d) return null;
    return { x: this.d.door.x, y: this.d.door.y + 26, aboard: false };
  },
};
const R_BOSSDEATH = { engolidor: 'O ENGOLIDOR VENCEU', zelador: 'O ZELADOR VENCEU', brasa: 'O CORAÇÃO DE BRASA VENCEU', coroa: 'A COROA DE CORAL VENCEU', esporos: 'A MÃE DOS ESPOROS VENCEU', capitao: 'O CAPITÃO SEM ROSTO VENCEU' };
function mulHex(c, k) { return `rgb(${Math.round(clamp(c[0] * k, 0, 1) * 255)},${Math.round(clamp(c[1] * k, 0, 1) * 255)},${Math.round(clamp(c[2] * k, 0, 1) * 255)})`; }
Cena.register('masmorra', Masmorra);
Mundo2.add('masmorra', { drawHud: (h, g, W, H, ty) => Masmorra.drawHud(h, g, W, H, ty), saveSpot: G => Masmorra.saveSpot(G), reset() { Masmorra.d = null; } });
