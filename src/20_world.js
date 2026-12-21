// ============================================================
// MUNDO: objetos das ilhas, colisão, inimigos e frutas por ilha
// Tudo sai da semente: a mesma semente gera as mesmas ilhas e os
// mesmos objetos nos mesmos lugares.
// ============================================================
const PROPS = {
  rock_dunas: { r: 5, solid: true },
  boulder_dunas: { r: 9, solid: true },
  rock_vermelha: { r: 5, solid: true },
  boulder_vermelha: { r: 9, solid: true },
  rock_mata: { r: 5, solid: true },
  rock_vulcanica: { r: 5, solid: true },
  shrub: { r: 0, solid: false },
  palm: { r: 2.5, solid: true, canopy: true, trunk: 1 },
  tree_mata: { r: 4, solid: true, canopy: true, trunk: 0 },
  fern: { r: 0, solid: false },
  glowshroom: { r: 0, solid: false, light: { r: 34, c: [0.10, 0.55, 0.45], z: 3, night: true } },
  crystal: { r: 3, solid: true, light: { r: 30, c: [0.20, 0.55, 0.65], z: 5, night: true } },
  bones: { r: 0, solid: false },
  debris: { r: 7, solid: true },
  basalt: { r: 8, solid: true },
  obsidian: { r: 4, solid: true },
  casa: { r: 10, solid: true },
  farol: { r: 7, solid: true, light: { r: 60, c: [2.2, 1.8, 1.0], z: 30, night: true } },
  pier: { r: 0, solid: false },
  vent: { r: 6, solid: true, light: { r: 70, c: [1.6, 0.55, 0.12], z: 6, flicker: true } },
  // etapa 5: ilhas novas, masmorras, forja e estufa
  coluna: { r: 5, solid: true },
  ruina: { r: 7, solid: true },
  coral: { r: 4, solid: true },
  cogumelo: { r: 3, solid: true, canopy: true, trunk: 2, light: { r: 42, c: [0.35, 0.25, 0.7], z: 12, night: true } },
  naufragio: { r: 12, solid: true },
  lapide: { r: 2, solid: true },
  estufa: { r: 13, solid: true },
  forja: { r: 8, solid: true, light: { r: 55, c: [1.7, 0.6, 0.15], z: 6, flicker: true } },
  entrada: { r: 0, solid: false },
  trilha: { r: 0, solid: false },
};

// tabela de sorteio por tipo de ilha: [nome, peso, condição]
const PROP_TABLE = [
  // Dunas Vivas
  [['shrub', 0.30], ['rock_dunas', 0.26], ['crystal', 0.14, t => t.h < 7], ['boulder_dunas', 0.05], ['palm', 0.22, t => t.h < 5.5]],
  // Ilha Vermelha
  [['rock_vermelha', 0.42], ['boulder_vermelha', 0.10], ['debris', 0.07]],
  // Mata Selvagem
  [['tree_mata', 0.42], ['fern', 0.30], ['rock_mata', 0.08], ['glowshroom', 0.10], ['palm', 0.25, t => t.h < 5]],
  // Ilha Vulcânica
  [['rock_vulcanica', 0.30], ['basalt', 0.16], ['obsidian', 0.12], ['vent', 0.035], ['shrub', 0.05]],
  // Cidade Afundada
  [['coluna', 0.34], ['ruina', 0.3], ['shrub', 0.12], ['coral', 0.08, t => t.h < 3]],
  // Recife das Ondas
  [['coral', 0.6], ['rock_dunas', 0.14], ['palm', 0.2, t => t.h < 4]],
  // Bosque de Esporos
  [['cogumelo', 0.34], ['glowshroom', 0.36], ['fern', 0.2], ['rock_mata', 0.07]],
  // Cemitério de Navios
  [['naufragio', 0.1], ['lapide', 0.32], ['bones', 0.06], ['debris', 0.16], ['rock_vulcanica', 0.14]],
];
const PROP_DENSITY = [1 / 520, 1 / 600, 1 / 260, 1 / 480, 1 / 400, 1 / 330, 1 / 230, 1 / 420];

const World = {
  islands: new Map(),   // id -> estado da ilha (objetos, grade de colisão, inimigos)
  collected: new Set(), // frutas já pegas nesta expedição
  visited: new Set(),   // ilhas já descobertas (sobrevive ao descarte das ilhas longe)

  reset() { this.islands.clear(); this.collected.clear(); this.visited.clear(); _islandCache.clear(); },

  // estado completo de uma ilha (gerado uma vez, guardado enquanto estiver por perto)
  island(isl) {
    let st = this.islands.get(isl.id);
    if (st) return st;
    st = this.generate(isl);
    this.islands.set(isl.id, st);
    return st;
  },

  generate(isl) {
    // a maré não pode mudar onde as coisas nascem (a mesma ilha sai igual a qualquer hora)
    const tide = TIDE_H; TIDE_H = 0;
    try { const st = this.generate0(isl); if (typeof Ilhas !== 'undefined') Ilhas.after(st); return st; } finally { TIDE_H = tide; }
  },
  generate0(isl) {
    const rng = makeRng(Math.floor(hash3(isl.ci, isl.cj, WORLD_SEED + 101) * 4294967295));
    const st = { isl, props: [], grid: new Map(), enemies: null, fruits: [], visited: this.visited.has(isl.cx + ',' + isl.cy), size: isl.r < 210 ? 0 : isl.r < 320 ? 1 : 2 };
    if (isl.port) this.portProps(isl, st, rng);
    if (typeof Ilhas !== 'undefined') Ilhas.features(isl, st, rng);
    const table = PROP_TABLE[isl.biome];
    const total = table.reduce((a, e) => a + e[1], 0);
    const R = isl.r * 1.4;
    const tries = Math.floor(Math.PI * isl.r * isl.r * PROP_DENSITY[isl.biome]);
    const near = (x, y, rr) => {
      const gx = Math.floor(x / 32), gy = Math.floor(y / 32);
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
        const cell = st.grid.get((gx + i) + ',' + (gy + j));
        if (!cell) continue;
        for (const p of cell) { const d = Math.hypot(p.x - x, p.y - y); if (d < rr + p.space) return true; }
      }
      return false;
    };
    const addProp = (p) => {
      st.props.push(p);
      const k = Math.floor(p.x / 32) + ',' + Math.floor(p.y / 32);
      let cell = st.grid.get(k); if (!cell) st.grid.set(k, cell = []); cell.push(p);
    };
    for (let i = 0; i < tries; i++) {
      const x = isl.cx + (rng() * 2 - 1) * R, y = isl.cy + (rng() * 2 - 1) * R;
      const t = terrainAt(x, y);
      if (!t.island || t.island.id !== isl.id || t.h < 1.4 || t.lava > 0.05) continue;
      if (st.clear && st.clear.some(c => Math.hypot(c.x - x, c.y - y) < c.r)) continue;
      // sorteio com peso, respeitando a condição de cada tipo
      let pick = null;
      for (let k = 0; k < 3 && !pick; k++) {
        let r = rng() * total;
        for (const e of table) { r -= e[1]; if (r <= 0) { if (!e[2] || e[2](t)) pick = e[0]; break; } }
      }
      if (!pick) continue;
      const def = PROPS[pick];
      const space = Math.max(4, def.r + 3) + (def.canopy ? 6 : 0);
      if (near(x, y, space)) continue;
      // a lava não pode encostar em objetos grandes
      const v = Math.floor(rng() * Sprites.count(pick));
      addProp({ kind: pick, def, x: Math.round(x), y: Math.round(y), v, rot: def.canopy || pick === 'shrub' || pick === 'fern' ? rng() * Math.PI * 2 : 0, flip: rng() < 0.5, z: t.h, space, seed: rng() });
    }
    // ossada gigante nas Dunas maiores
    if (isl.biome === 0 && isl.r > 175) {
      for (let k = 0; k < 20; k++) {
        const a = rng() * Math.PI * 2, d = rng() * isl.r * 0.5;
        const x = isl.cx + Math.cos(a) * d, y = isl.cy + Math.sin(a) * d;
        const t = terrainAt(x, y);
        if (t.h > 3 && !near(x, y, 26)) { addProp({ kind: 'bones', def: PROPS.bones, x: Math.round(x), y: Math.round(y), v: 0, rot: rng() * Math.PI, flip: false, z: t.h, space: 26, seed: rng() }); break; }
      }
    }
    // frutas (mantimentos): mais na mata e perto das palmeiras
    const nf = [3, 2, 6, 2, 2, 3, 2, 1][isl.biome] + st.size * 2;
    for (let k = 0, made = 0; k < 60 && made < nf; k++) {
      const x = isl.cx + (rng() * 2 - 1) * isl.r, y = isl.cy + (rng() * 2 - 1) * isl.r;
      const t = terrainAt(x, y);
      if (!t.island || t.island.id !== isl.id || t.h < 1.2 || t.lava > 0.01 || near(x, y, 4)) continue;
      st.fruits.push({ id: isl.id + ':' + k, x: Math.round(x), y: Math.round(y), v: Math.floor(rng() * 3), z: t.h, bob: rng() * 6 });
      made++;
    }
    return st;
  },

  // porto: píer na costa, casas perto dele e o farol em outra ponta (lugar seguro, sem inimigos)
  portProps(isl, st, rng) {
    const coast = (a) => {
      let last = null;
      for (let d = 0; d < isl.r * 2.2; d += 4) {
        const x = isl.cx + Math.cos(a) * d, y = isl.cy + Math.sin(a) * d, h = terrainAt(x, y).h;
        if (h < -0.4) return { x, y, last };
        last = { x, y, h };
      }
      return null;
    };
    st.clear = [];
    const a0 = rng() * Math.PI * 2;
    const add = (p) => { st.props.push(p); const k = Math.floor(p.x / 32) + ',' + Math.floor(p.y / 32); let c = st.grid.get(k); if (!c) st.grid.set(k, c = []); c.push(p); };
    const c = coast(a0);
    if (c) {
      // o píer começa na areia e entra 40 unidades no mar
      const ang = a0;
      st.pier = { x: c.x - Math.cos(ang) * 6, y: c.y - Math.sin(ang) * 6, ang, end: { x: c.x + Math.cos(ang) * 38, y: c.y + Math.sin(ang) * 38 } };
      add({ kind: 'pier', def: PROPS.pier, x: st.pier.x, y: st.pier.y, v: 0, rot: ang - Math.PI / 2, flip: false, z: 0.2, space: 0, seed: rng(), under: true });
      st.clear.push({ x: c.x, y: c.y, r: 46 });
      for (let i = 0; i < 4; i++) {
        const a = ang + Math.PI + (i - 1.5) * 0.5, d = 46 + (i % 2) * 22;
        const x = c.x + Math.cos(a) * d, y = c.y + Math.sin(a) * d, h = terrainAt(x, y).h;
        if (h < 1.6) continue;
        add({ kind: 'casa', def: PROPS.casa, x: Math.round(x), y: Math.round(y), v: i % 3, rot: a + Math.PI / 2, flip: false, z: h, space: 18, seed: rng() });
        st.clear.push({ x, y, r: 20 });
      }
    }
    const f = coast(a0 + Math.PI * 0.8);
    if (f && f.last) {
      add({ kind: 'farol', def: PROPS.farol, x: Math.round(f.last.x), y: Math.round(f.last.y), v: 0, rot: 0, flip: false, z: Math.max(0, f.last.h), space: 14, seed: rng() });
      st.farol = { x: f.last.x, y: f.last.y };
      st.clear.push({ x: f.last.x, y: f.last.y, r: 18 });
    }
  },
  // inimigos nascem quando o jogador chega perto da ilha
  spawnEnemies(st) {
    const isl = st.isl;
    if (isl.port) { st.enemies = []; return; }
    const rng = makeRng(Math.floor(hash3(isl.ci, isl.cj, WORLD_SEED + 202) * 4294967295) ^ (Game.expeditionSpawns++ * 7919));
    const list = [];
    const ring = Math.hypot(isl.cx - CELL / 2, isl.cy - CELL / 2) / CELL;
    const base = (isl.ci === 0 && isl.cj === 0) ? 2 : 3 + Math.min(4, Math.floor(ring));
    const n = base + st.size * 2;
    for (let k = 0, made = 0; k < 80 && made < n; k++) {
      const a = rng() * Math.PI * 2, d = (0.15 + rng() * 0.75) * isl.r;
      const x = isl.cx + Math.cos(a) * d, y = isl.cy + Math.sin(a) * d;
      const t = terrainAt(x, y);
      if (!t.island || t.island.id !== isl.id || t.h < 2 || t.lava > 0.01) continue;
      if (this.blocked(x, y, 6)) continue;
      const kind = (isl.biome === 3 && rng() < 0.45) ? 'ember' : 'crawler';
      list.push(makeEnemy(kind, x, y, isl.biome, rng));
      made++;
    }
    st.enemies = list;
  },

  // ilhas nas 3x3 células em volta de um ponto
  islandsAround(x, y, out) {
    out.length = 0;
    const ci = Math.floor(x / CELL), cj = Math.floor(y / CELL);
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const isl = islandAt(ci + i, cj + j);
      if (isl) out.push(this.island(isl));
    }
    return out;
  },

  // objetos sólidos que encostam num círculo (para colisão)
  forSolids(x, y, r, fn) {
    const t = terrainAt(x, y);
    const isl = t.island;
    if (!isl || t.s < -0.25) return;
    const st = this.island(isl);
    const gx = Math.floor(x / 32), gy = Math.floor(y / 32);
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const cell = st.grid.get((gx + i) + ',' + (gy + j));
      if (!cell) continue;
      for (const p of cell) if (p.def.solid && !p.gone && Math.abs(p.x - x) < r + p.def.r + 1 && Math.abs(p.y - y) < r + p.def.r + 1) fn(p);
    }
  },

  blocked(x, y, r) {
    let hit = false;
    this.forSolids(x, y, r, p => { if (Math.hypot(p.x - x, p.y - y) < r + p.def.r) hit = true; });
    return hit;
  },

  // empurra um círculo para fora dos objetos sólidos
  pushOut(e, r) {
    this.forSolids(e.x, e.y, r, p => {
      const dx = e.x - p.x, dy = e.y - p.y, d = Math.hypot(dx, dy), min = r + p.def.r;
      if (d < min && d > 0.0001) { e.x = p.x + dx / d * min; e.y = p.y + dy / d * min; }
      else if (d <= 0.0001) { e.x += min; }
    });
  },

  // descarta ilhas longe do jogador (memória estável em viagens longas)
  // descarta ilhas longe (online: longe de todos os jogadores)
  prune(px, py, others) {
    const far = (st, x, y) => Math.hypot(st.isl.cx - x, st.isl.cy - y) > CELL * 2.6;
    for (const [id, st] of this.islands) {
      if (far(st, px, py) && !(others && others.some(q => !far(st, q.x, q.y)))) this.islands.delete(id);
    }
  },

  // procura terra firme perto de um ponto (para desembarcar)
  findLand(x, y, maxR) {
    let best = null, bd = 1e9;
    for (let r = 6; r <= maxR; r += 4) {
      for (let k = 0; k < 16; k++) {
        const a = k / 16 * Math.PI * 2;
        const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
        const t = terrainAt(px, py);
        if (t.h > 0.6 && t.lava < 0.01 && !this.blocked(px, py, 5)) {
          const d = r;
          if (d < bd) { bd = d; best = { x: px, y: py }; }
        }
      }
      if (best) return best;
    }
    return null;
  },
};
