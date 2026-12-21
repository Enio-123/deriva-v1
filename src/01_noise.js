// ============================================================
// RUÍDO E TERRENO (mesma matemática na CPU e na GPU)
// A GPU desenha o terreno pixel a pixel; a CPU usa as mesmas funções
// para colisão, água rasa e lava. Qualquer mudança aqui precisa ser
// feita nas duas versões (JS e GLSL_NOISE logo abaixo).
// ============================================================
let WORLD_SEED = 1337;

function hash3(ix, iy, s) {
  let h = (Math.imul(ix | 0, 374761393) + Math.imul(iy | 0, 668265263) + Math.imul(s | 0, 1442695041)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  h = (h ^ (h >>> 16)) >>> 0;
  return (h >>> 8) / 16777216;
}

function vnoise(x, y, s) {
  const fx0 = Math.floor(x), fy0 = Math.floor(y);
  const fx = x - fx0, fy = y - fy0;
  const ux = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
  const uy = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const ix = fx0 | 0, iy = fy0 | 0;
  const a = hash3(ix, iy, s), b = hash3(ix + 1, iy, s), c = hash3(ix, iy + 1, s), d = hash3(ix + 1, iy + 1, s);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm(x, y, s, oct) {
  let sum = 0, amp = 0.5, norm = 0;
  for (let i = 0; i < oct; i++) {
    sum += amp * vnoise(x, y, s + i * 17);
    norm += amp; x *= 2.03; y *= 2.03; amp *= 0.5;
  }
  return sum / norm;
}

function smoothstep(a, b, x) { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }

const _islandCache = new Map();
function islandAt(ci, cj) {
  const key = ci + ',' + cj + ',' + WORLD_SEED;
  let v = _islandCache.get(key);
  if (v !== undefined) return v;
  const seed = WORLD_SEED;
  const start = (ci === 0 && cj === 0);
  if (!start && hash3(ci, cj, seed + 11) > 0.62) v = null;
  else if (start) v = { ci, cj, cx: 0.5 * CELL, cy: 0.5 * CELL, r: 200, biome: 0 };
  else v = {
    ci, cj,
    cx: (ci + 0.3 + 0.4 * hash3(ci, cj, seed + 12)) * CELL,
    cy: (cj + 0.3 + 0.4 * hash3(ci, cj, seed + 13)) * CELL,
    r: 150 + 270 * Math.pow(hash3(ci, cj, seed + 14), 1.3),
    biome: Math.floor(hash3(ci, cj, seed + 15) * 4),
  };
  // ilhas novas (etapa 5): só a partir de 3 células do começo, para o porto inicial ser sempre comum
  if (v && !start && (Math.abs(ci) > 2 || Math.abs(cj) > 2) && hash3(ci, cj, seed + 19) < 0.45) v.biome = 4 + Math.floor(hash3(ci, cj, seed + 20) * 4);
  if (v) {
    v.id = ci + ',' + cj;
    // porto (1 em ~8 ilhas, sempre um perto do começo), masmorra e área selvagem: só marcações, o terreno não muda
    const pc = startPortCell();
    v.port = !start && v.biome < 4 && (hash3(ci, cj, seed + 16) < 0.12 || (ci === pc[0] && cj === pc[1]));
    v.ring = Math.floor(Math.hypot(v.cx - 0.5 * CELL, v.cy - 0.5 * CELL) / (CELL * 2.2));
    // masmorra: todo tipo menos Mata (lá é a selva em primeira pessoa) e Recife (lá é a onda colossal)
    v.dungeon = !start && !v.port && v.biome !== 5 && v.biome !== 2 && v.r > 170 && hash3(ci, cj, seed + 17) < 0.6;
    v.wild = !start && !v.port && v.biome === 2 && v.r > 240;
  }
  if (_islandCache.size > 4000) _islandCache.clear();
  _islandCache.set(key, v);
  return v;
}

// a primeira ilha vizinha do começo (numa ordem fixa) é sempre porto
let _spc = null, _spcSeed = -1;
function startPortCell() {
  if (_spcSeed === WORLD_SEED && _spc) return _spc;
  const order = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1], [2, 0], [0, 2], [-2, 0], [0, -2], [2, 1], [1, 2], [-2, 1], [-1, 2], [2, -1], [1, -2], [-2, -1], [-1, -2]];
  _spc = [99999, 99999];
  for (const [i, j] of order) if (hash3(i, j, WORLD_SEED + 11) <= 0.62) { _spc = [i, j]; break; }
  _spcSeed = WORLD_SEED;
  return _spc;
}
// maré da Cidade Afundada (0 a 3,2): abaixa o chão de lá (a água sobe) na CPU e na GPU (uTide)
let TIDE_H = 0;
// Resultado reaproveitado para não criar objetos a cada consulta
const _T = { h: 0, s: 0, biome: 0, lava: 0, island: null };
function terrainAt(px, py) {
  const seed = WORLD_SEED;
  const ci = Math.floor(px / CELL), cj = Math.floor(py / CELL);
  let best = -3, bb = 0, bi = null;
  for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
    const isl = islandAt(ci + di, cj + dj);
    if (!isl) continue;
    const dx = px - isl.cx, dy = py - isl.cy;
    let d = Math.sqrt(dx * dx + dy * dy) / isl.r;
    const n = fbm(px / 170 + (ci + di) * 3.1, py / 170 + (cj + dj) * 1.7, seed + 21, 4);
    d += (n - 0.5) * 0.8;
    const s = 1 - d;
    if (s > best) { best = s; bb = isl.biome; bi = isl; }
  }
  const dn = fbm(px / 40, py / 40, seed + 31, 3);
  let h, lava = 0;
  if (best > 0) {
    const big = fbm(px / 95, py / 95, seed + 41, 3);
    h = BIOME_AMP[bb] * Math.pow(best, 0.85) * (0.45 + 0.75 * big) + (dn - 0.5) * 3.0 * Math.min(1, best * 10);
    if (bb === 3 && best > 0.15) {
      const r = 1 - Math.abs(fbm(px / 70, py / 70, seed + 51, 3) * 2 - 1);
      lava = smoothstep(0.925, 0.965, r);
    }
  } else {
    h = best > -0.1 ? best * 30 : -3 + (best + 0.1) * 95;
    h += (dn - 0.5) * 4 * Math.min(1, -best * 5);
    if (h < -60) h = -60;
  }
  if (bb === 4 && TIDE_H > 0) h -= TIDE_H * Math.min(1, Math.max(0, 1 + best * 10));
  _T.h = h; _T.s = best; _T.biome = bb; _T.lava = lava; _T.island = bi;
  return _T;
}
function heightAt(px, py) { return terrainAt(px, py).h; }

// Gerador aleatório com semente (mulberry32)
function makeRng(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const GLSL_NOISE = `
uniform int uSeed;
uniform float uTide;
float hash3(int ix, int iy, int s){
  uint h = uint(ix)*374761393u + uint(iy)*668265263u + uint(s)*1442695041u;
  h = (h ^ (h >> 13u)) * 1274126177u;
  h = h ^ (h >> 16u);
  return float(h >> 8u) / 16777216.0;
}
float vnoise(vec2 p, int s){
  vec2 i = floor(p); vec2 f = p - i;
  vec2 u = f*f*f*(f*(f*6.0-15.0)+10.0);
  int ix = int(i.x), iy = int(i.y);
  float a = hash3(ix,iy,s), b = hash3(ix+1,iy,s), c = hash3(ix,iy+1,s), d = hash3(ix+1,iy+1,s);
  return a + (b-a)*u.x + (c-a)*u.y + (a-b-c+d)*u.x*u.y;
}
float fbm(vec2 p, int s, int oct){
  float sum = 0.0, amp = 0.5, norm = 0.0;
  for(int i=0;i<6;i++){ if(i>=oct) break; sum += amp*vnoise(p, s+i*17); norm += amp; p *= 2.03; amp *= 0.5; }
  return sum/norm;
}
const float CELL = 1024.0;
bool islandAt(int ci, int cj, out vec3 cr, out int biome){
  bool start = (ci==0 && cj==0);
  if(!start && hash3(ci,cj,uSeed+11) > 0.62) return false;
  if(start){ cr = vec3(0.5*CELL, 0.5*CELL, 200.0); biome = 0; }
  else {
    cr.x = (float(ci) + 0.3 + 0.4*hash3(ci,cj,uSeed+12))*CELL;
    cr.y = (float(cj) + 0.3 + 0.4*hash3(ci,cj,uSeed+13))*CELL;
    cr.z = 150.0 + 270.0*pow(hash3(ci,cj,uSeed+14), 1.3);
    biome = int(floor(hash3(ci,cj,uSeed+15)*4.0));
    if((abs(ci) > 2 || abs(cj) > 2) && hash3(ci,cj,uSeed+19) < 0.45) biome = 4 + int(floor(hash3(ci,cj,uSeed+20)*4.0));
  }
  return true;
}
float biomeAmp(int b){ return b==0 ? 12.0 : (b==1 ? 16.0 : (b==2 ? 20.0 : (b==3 ? 30.0 : (b==4 ? 8.0 : (b==5 ? 7.0 : (b==6 ? 18.0 : 10.0)))))); }
// x = altura, y = forma da ilha (s), z = tipo de ilha, w = lava
vec4 terrain(vec2 p){
  int ci = int(floor(p.x/CELL)), cj = int(floor(p.y/CELL));
  float best = -3.0; int bb = 0;
  for(int dj=-1; dj<=1; dj++) for(int di=-1; di<=1; di++){
    vec3 cr; int bio;
    if(islandAt(ci+di, cj+dj, cr, bio)){
      float d = length(p - cr.xy)/cr.z;
      float n = fbm(p/170.0 + vec2(float(ci+di)*3.1, float(cj+dj)*1.7), uSeed+21, 4);
      d += (n - 0.5)*0.8;
      float s = 1.0 - d;
      if(s > best){ best = s; bb = bio; }
    }
  }
  float dn = fbm(p/40.0, uSeed+31, 3);
  float h; float lava = 0.0;
  if(best > 0.0){
    float big = fbm(p/95.0, uSeed+41, 3);
    h = biomeAmp(bb)*pow(best, 0.85)*(0.45 + 0.75*big) + (dn-0.5)*3.0*min(1.0, best*10.0);
    if(bb==3 && best > 0.15){ float r = 1.0 - abs(fbm(p/70.0, uSeed+51, 3)*2.0 - 1.0); lava = smoothstep(0.925, 0.965, r); }
  } else {
    h = best > -0.1 ? best*30.0 : -3.0 + (best+0.1)*95.0;
    h += (dn-0.5)*4.0*min(1.0, -best*5.0);
    h = max(h, -60.0);
  }
  if(bb==4 && uTide > 0.0) h -= uTide*clamp(1.0 + best*10.0, 0.0, 1.0);
  return vec4(h, best, float(bb), lava);
}
`;
