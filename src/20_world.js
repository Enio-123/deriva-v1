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
  vent: { r: 6, solid: true, light: { r: 70, c: [1.6, 0.55, 0.12], z: 6, flicker: true } },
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
];
const PROP_DENSITY = [1 / 520, 1 / 600, 1 / 260, 1 / 480];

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
    const rng = makeRng(Math.floor(hash3(isl.ci, isl.cj, WORLD_SEED + 101) * 4294967295));
    const st = { isl, props: [], grid: new Map(), enemies: null, fruits: [], visited: this.visited.has(isl.cx + ',' + isl.cy), size: isl.r < 210 ? 0 : isl.r < 320 ? 1 : 2 };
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
    const nf = [3, 2, 6, 2][isl.biome] + st.size * 2;
    for (let k = 0, made = 0; k < 60 && made < nf; k++) {
      const x = isl.cx + (rng() * 2 - 1) * isl.r, y = isl.cy + (rng() * 2 - 1) * isl.r;
      const t = terrainAt(x, y);
      if (!t.island || t.island.id !== isl.id || t.h < 1.2 || t.lava > 0.01 || near(x, y, 4)) continue;
      st.fruits.push({ id: isl.id + ':' + k, x: Math.round(x), y: Math.round(y), v: Math.floor(rng() * 3), z: t.h, bob: rng() * 6 });
      made++;
    }
    return st;
  },

  // inimigos nascem quando o jogador chega perto da ilha
  spawnEnemies(st) {
    const isl = st.isl;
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
      for (const p of cell) if (p.def.solid && Math.abs(p.x - x) < r + p.def.r + 1 && Math.abs(p.y - y) < r + p.def.r + 1) fn(p);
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
