// ============================================================
// SHADERS (GLSL ES 3.0)
// Pipeline: terreno -> G-buffer (cor, normal, altura, emissão)
// -> sprites -> sombras projetadas -> luz (sol, lua, luzes, água)
// -> partículas -> bloom -> pós (tom, grade, dither) -> tela
// ============================================================
const SH = {};

SH.head = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
`;

SH.util = `
float encH(float h){ return clamp(h/128.0 + 0.5, 0.0, 1.0); }
float decH(float e){ return (e - 0.5)*128.0; }
const float BAY[16] = float[16](0.0,8.0,2.0,10.0,12.0,4.0,14.0,6.0,3.0,11.0,1.0,9.0,15.0,7.0,13.0,5.0);
float bayer4(vec2 p){ ivec2 i = ivec2(mod(floor(p), 4.0)); return (BAY[i.x + i.y*4] + 0.5)/16.0; }
`;

SH.worley = `
float worleyE(vec2 p, int s, out float f1){
  vec2 i = floor(p), f = p - i; float d1 = 9.0, d2 = 9.0;
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){
    int hx = int(i.x)+x, hy = int(i.y)+y;
    vec2 o = vec2(hash3(hx,hy,s), hash3(hx,hy,s+7));
    float d = length(vec2(float(x),float(y)) + o - f);
    if(d < d1){ d2 = d1; d1 = d; } else if(d < d2){ d2 = d; }
  }
  f1 = d1; return d2 - d1;
}
float worleyAnim(vec2 p, float t, int s){
  vec2 i = floor(p), f = p - i; float d1 = 9.0, d2 = 9.0;
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){
    int hx = int(i.x)+x, hy = int(i.y)+y;
    vec2 o = vec2(hash3(hx,hy,s), hash3(hx,hy,s+7));
    o = 0.5 + 0.42*sin(t + 6.2831*o);
    float d = length(vec2(float(x),float(y)) + o - f);
    if(d < d1){ d2 = d1; d1 = d; } else if(d < d2){ d2 = d; }
  }
  return d2 - d1;
}
`;

SH.fullVS = SH.head + `
void main(){
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p*2.0 - 1.0, 0.0, 1.0);
}`;

// ---------- 1. Terreno: altura, forma, tipo de ilha e lava por pixel ----------
SH.terrainFS = SH.head + GLSL_NOISE + `
uniform vec2 uOrigin; uniform float uRH, uPX;
out vec4 o;
void main(){
  vec2 sp = vec2(gl_FragCoord.x, uRH - gl_FragCoord.y)/uPX;
  o = terrain(uOrigin + sp);
}`;

// ---------- 2. G-buffer do terreno: materiais de cada tipo de ilha ----------
SH.gbufFS = SH.head + GLSL_NOISE + SH.util + SH.worley + `
uniform sampler2D uTerr;
uniform vec2 uOrigin; uniform float uRW, uRH, uTime, uNight, uPX;
uniform vec2 uWindDir;
uniform int uDetail;                      // ilhas mais detalhadas (grama, flores, pedrinhas, conchas, algas, madeira)
uniform int uNumDist; uniform vec4 uDist[8]; uniform float uWindK;   // plantas que reagem: quem passa e o vento
layout(location=0) out vec4 oAlb;
layout(location=1) out vec4 oNrm;
layout(location=2) out vec4 oEm;
layout(location=3) out vec4 oAux;

vec4 T(ivec2 c){ c = clamp(c, ivec2(0), ivec2(int(uRW)-1, int(uRH)-1)); return texelFetch(uTerr, c, 0); }
// grão e pontilhado no tamanho do pixel de verdade (mais fino em 960x540), presos ao mundo
float grain(vec2 wp, int s){ vec2 q = floor(wp*uPX + 0.001); return hash3(int(q.x), int(q.y), s); }
vec3 pick3(vec3 a, vec3 b, vec3 c, float v, vec2 wp){
  float q = clamp(v, 0.0, 0.999)*3.0 + (bayer4(floor(wp*uPX + 0.001)) - 0.5)*0.7;
  return q < 1.0 ? a : (q < 2.0 ? b : c);
}
vec2 nz(vec2 wp, float sc, int s){ return vec2(vnoise(wp/sc, s), vnoise(wp/sc + 17.3, s)) - 0.5; }

// lajotas da Cidade Afundada (fileiras desencontradas de 4 x 3): devolve o rejunte (0 a 1) e o sorteio da pedra
float paver(vec2 wp, out float r){
  float row = floor(wp.y/3.0);
  float off = mod(row, 2.0)*2.0;
  float cx = floor((wp.x + off)/4.0);
  vec2 f = vec2(fract((wp.x + off)/4.0)*4.0, fract(wp.y/3.0)*3.0);
  float edge = min(min(f.x, 4.0 - f.x), min(f.y, 3.0 - f.y));
  r = hash3(int(cx), int(row), uSeed+181);
  return 1.0 - smoothstep(0.15, 0.4, edge);
}
const vec3 SAND[8] = vec3[8](vec3(0.86,0.76,0.56), vec3(0.66,0.44,0.32), vec3(0.5,0.46,0.33), vec3(0.24,0.22,0.21),
                             vec3(0.5,0.5,0.46), vec3(0.9,0.84,0.74), vec3(0.32,0.3,0.36), vec3(0.4,0.39,0.37));
vec3 seabed(vec2 wp, float depth, int biome, inout vec2 dn, inout float spec){
  float n1 = fbm(wp/28.0, uSeed+401, 3);
  vec3 c = SAND[clamp(biome, 0, 7)]*(0.82 + 0.32*n1);
  // ruas da cidade que afundou
  if(biome == 4){ float pr; float mo = paver(wp, pr); c = mix(vec3(0.46,0.46,0.42)*(0.8 + 0.3*pr), vec3(0.22,0.24,0.2), mo*0.8); }
  // corais coloridos no raso do recife
  if(biome == 5 && depth < 14.0){
    float cr = fbm(wp/7.0, uSeed+409, 3);
    if(cr > 0.6){ float k = smoothstep(0.6, 0.68, cr); vec3 cc = mix(vec3(0.85,0.42,0.38), vec3(0.6,0.35,0.75), vnoise(wp/12.0, uSeed+410)); c = mix(c, cc*(0.8 + 0.3*grain(wp, 411)), k); dn += nz(wp, 1.2, uSeed+412)*0.9*k; }
  }
  vec2 rd = normalize(vec2(0.6, 0.8));
  float ph = dot(wp, rd)*0.75 + n1*7.0;
  dn += rd*cos(ph)*0.16;
  float w = fbm(wp/22.0, uSeed+402, 3);
  if(depth > 5.0 && w > 0.6){
    float k = smoothstep(0.6, 0.7, w);
    c = mix(c, mix(vec3(0.1,0.24,0.11), vec3(0.2,0.32,0.12), grain(wp, 407)), k*0.85);
    dn += nz(wp, 2.0, uSeed+403)*0.9*k;
  }
  float rk = fbm(wp/16.0, uSeed+404, 3);
  if(depth > 2.5 && rk > 0.68){
    float f1; float e = worleyE(wp/6.0, uSeed+408, f1);
    c = mix(vec3(0.42,0.42,0.4), vec3(0.3,0.31,0.3), f1)*(1.0 - (1.0 - smoothstep(0.02,0.08,e))*0.4);
    dn += nz(wp, 2.5, uSeed+405)*1.0;
  }
  c *= 0.92 + 0.16*grain(wp, 406);
  return c;
}

void matDunas(vec2 wp, float h, inout vec3 alb, inout vec2 dn, inout float spec, inout float gloss, inout vec3 em, inout float hb){
  float big = fbm(wp/70.0, uSeed+101, 3);
  float wv = dot(wp, uWindDir);
  float warp = fbm(wp/26.0, uSeed+102, 2)*7.0;
  float rip = sin(wv*0.62 + warp);
  alb = pick3(vec3(0.9,0.76,0.52), vec3(0.83,0.66,0.43), vec3(0.71,0.53,0.33), 1.0 - big*0.85 + rip*0.07, wp);
  dn += uWindDir*cos(wv*0.62 + warp)*0.24;
  alb *= 0.96 + 0.08*grain(wp, 103);
  spec = 0.04; gloss = 0.1;
  float rk = fbm(wp/34.0, uSeed+104, 4);
  if(rk > 0.62 && h > 2.0){
    // rocha que aflora da areia: tem altura (faz sombra) e relevo
    float rx = fbm((wp + vec2(1.5, 0.0))/34.0, uSeed+104, 4) - fbm((wp - vec2(1.5, 0.0))/34.0, uSeed+104, 4);
    float ry = fbm((wp + vec2(0.0, 1.5))/34.0, uSeed+104, 4) - fbm((wp - vec2(0.0, 1.5))/34.0, uSeed+104, 4);
    float m = smoothstep(0.62, 0.70, rk);
    float f1; float e = worleyE(wp/7.0, uSeed+105, f1);
    float edge = 1.0 - smoothstep(0.02, 0.09, e);
    vec3 rc = pick3(vec3(0.74,0.61,0.46), vec3(0.63,0.51,0.38), vec3(0.51,0.41,0.31), f1*0.9 + (rk-0.62)*2.0, wp);
    rc *= 1.0 - edge*0.35;
    if(uDetail > 0){ float li = smoothstep(0.62, 0.72, vnoise(wp/1.3, uSeed+871)); rc = mix(rc, vec3(0.74,0.72,0.5), li*0.55); }   // líquen claro
    alb = mix(alb, rc, m);
    hb = m*(2.0 + 3.0*smoothstep(0.66, 0.8, rk)) - edge*0.6*m;
    dn += -vec2(rx, ry)/3.0*14.0*m*smoothstep(0.6, 0.7, rk) + nz(wp, 3.0, uSeed+106)*1.0*m;
    spec = mix(spec, 0.08, m); gloss = mix(gloss, 0.25, m);
  }
  float sf = fbm(wp/130.0, uSeed+107, 3);
  if(h > 0.7 && h < 3.6 && sf < 0.36){
    float f1; float e = worleyE(wp/10.0, uSeed+108, f1);
    float crack = 1.0 - smoothstep(0.015, 0.07, e);
    alb = mix(vec3(0.84,0.83,0.79), vec3(0.77,0.76,0.72), step(0.5, grain(wp, 109)));
    alb *= 1.0 - crack*0.4;
    dn += nz(wp, 4.0, uSeed+110)*0.25;
    em += vec3(0.12, 0.7, 0.8)*crack*uNight*0.8;
    spec = 0.22; gloss = 0.5;
  }
}

void matVermelha(vec2 wp, float h, inout vec3 alb, inout vec2 dn, inout float spec, inout float gloss, inout vec3 em){
  float big = fbm(wp/55.0, uSeed+121, 3);
  alb = pick3(vec3(0.76,0.38,0.21), vec3(0.63,0.29,0.16), vec3(0.47,0.21,0.12), big, wp);
  spec = 0.03; gloss = 0.15;
  // crateras
  vec2 cc = floor(wp/150.0);
  vec2 cpos = (cc + 0.25 + 0.5*vec2(hash3(int(cc.x),int(cc.y),uSeed+127), hash3(int(cc.x),int(cc.y),uSeed+128)))*150.0;
  float cr = 18.0 + 30.0*hash3(int(cc.x),int(cc.y),uSeed+129);
  if(hash3(int(cc.x),int(cc.y),uSeed+130) > 0.45){
    vec2 dv = wp - cpos; float dd = length(dv)/cr;
    if(dd < 1.35){
      float rim = smoothstep(0.75, 1.0, dd)*(1.0 - smoothstep(1.0, 1.35, dd));
      float bowl = 1.0 - smoothstep(0.0, 1.0, dd);
      vec2 rdir = dv/max(length(dv), 0.001);
      dn += rdir*(bowl*0.55 - rim*0.9*sign(dd - 1.0));
      alb *= 0.82 + 0.18*smoothstep(0.0, 0.9, dd);
      alb = mix(alb, vec3(0.8,0.45,0.27), rim*0.5);
    }
  }
  vec2 cell = floor(wp/3.0); float ph = hash3(int(cell.x), int(cell.y), uSeed+122);
  if(ph > 0.86){
    vec2 f = fract(wp/3.0) - 0.5; float d = length(f);
    if(d < 0.42){ alb = mix(alb, ph > 0.93 ? vec3(0.3,0.14,0.1) : vec3(0.84,0.52,0.33), 0.85); dn += f*1.6; }
  }
  float rk = fbm(wp/40.0, uSeed+123, 4);
  if(rk > 0.62 && h > 3.0){
    float strata = sin(h*2.2 + fbm(wp/12.0, uSeed+124, 2)*3.0);
    alb = mix(vec3(0.52,0.25,0.16), vec3(0.37,0.17,0.11), step(0.0, strata));
    if(uDetail > 0) alb = mix(alb, vec3(0.86,0.58,0.22), smoothstep(0.66, 0.76, vnoise(wp/1.2, uSeed+872))*0.6);   // líquen laranja
    dn += nz(wp, 4.0, uSeed+125)*1.0;
    spec = 0.06;
  }
  alb *= 0.95 + 0.1*grain(wp, 126);
}

void matMata(vec2 wp, float h, inout vec3 alb, inout vec2 dn, inout float spec, inout float gloss, inout vec3 em){
  float big = fbm(wp/45.0, uSeed+141, 3);
  alb = pick3(vec3(0.29,0.42,0.17), vec3(0.21,0.32,0.12), vec3(0.14,0.22,0.09), 1.0 - big, wp);
  // folhas caídas: cada célula de 2 unidades pode ter uma folhinha oval, virada para um lado
  vec2 c2 = floor(wp/2.0); float lh = hash3(int(c2.x), int(c2.y), uSeed+142);
  if(lh > 0.8){
    float la = hash3(int(c2.x), int(c2.y), uSeed+149)*3.1416;
    vec2 lc = (c2 + 0.3 + 0.4*vec2(hash3(int(c2.x), int(c2.y), uSeed+150), hash3(int(c2.x), int(c2.y), uSeed+151)))*2.0;
    vec2 ld = wp - lc; ld = vec2(ld.x*cos(la) + ld.y*sin(la), -ld.x*sin(la) + ld.y*cos(la));
    if(dot(ld/vec2(0.95, 0.5), ld/vec2(0.95, 0.5)) < 1.0) alb = mix(alb, lh > 0.91 ? vec3(0.47,0.33,0.15) : vec3(0.38,0.44,0.15), 0.7);
  }
  float path = abs(fbm(wp/90.0, uSeed+143, 3) - 0.5);
  if(path < 0.028) alb = pick3(vec3(0.47,0.36,0.21), vec3(0.39,0.29,0.17), vec3(0.31,0.23,0.13), grain(wp, 144), wp);
  dn += nz(wp, 2.5, uSeed+145)*0.8;
  spec = 0.02; gloss = 0.12;
  float rk = fbm(wp/30.0, uSeed+146, 4);
  if(rk > 0.68 && h > 4.0){
    alb = mix(vec3(0.44,0.44,0.4), vec3(0.26,0.38,0.15), smoothstep(0.4, 0.7, vnoise(wp/5.0, uSeed+147)));
    dn += nz(wp, 3.0, uSeed+148)*1.1;
    spec = 0.07; gloss = 0.2;
    if(uDetail > 0){
      // musgo: tufos mais escuros e fofos no lado de cima da pedra
      float ms = smoothstep(0.55, 0.75, vnoise(wp/1.6, uSeed+861))*smoothstep(0.35, 0.6, vnoise(wp/5.0, uSeed+147));
      alb = mix(alb, vec3(0.16,0.3,0.09)*(0.85 + 0.3*grain(wp, 862)), ms);
      dn += nz(wp, 0.8, uSeed+863)*0.6*ms;
    }
  }
  if(lh > 0.986) em += vec3(0.2, 0.95, 0.6)*uNight*0.9;
}

void matVulcanica(vec2 wp, float h, float lava, inout vec3 alb, inout vec2 dn, inout float spec, inout float gloss, inout vec3 em){
  float big = fbm(wp/50.0, uSeed+161, 3);
  alb = pick3(vec3(0.21,0.2,0.2), vec3(0.15,0.14,0.14), vec3(0.095,0.09,0.09), big, wp);
  float ash = fbm(wp/36.0, uSeed+162, 3);
  if(ash > 0.6) alb = mix(alb, vec3(0.40,0.38,0.36), 0.7*smoothstep(0.6, 0.78, ash + (grain(wp, 163) - 0.5)*0.06));
  float f1; float e = worleyE(wp/12.0, uSeed+164, f1);
  float crack = 1.0 - smoothstep(0.02, 0.07, e);
  alb *= 1.0 - crack*0.5;
  dn += nz(wp, 3.0, uSeed+165)*0.45 + nz(wp, 9.0, uSeed+169)*0.5;
  spec = 0.12; gloss = 0.38;
  float hotZone = smoothstep(0.45, 0.75, fbm(wp/60.0, uSeed+168, 2));
  em += vec3(1.0, 0.28, 0.04)*(1.0 - smoothstep(0.01, 0.035, e))*hotZone*(0.5 + 0.5*sin(uTime*1.7 + f1*9.0))*0.32;
  if(lava > 0.01){
    float flow = fbm(wp/14.0 + vec2(uTime*0.25, uTime*0.11), uSeed+166, 3);
    float f1b; float e2 = worleyE(wp/9.0 + vec2(uTime*0.05, uTime*0.02), uSeed+167, f1b);
    float crust = smoothstep(0.08, 0.2, e2);
    vec3 hot = mix(vec3(1.0, 0.2, 0.02), vec3(1.0, 0.5, 0.1), flow*flow);
    float lv = smoothstep(0.0, 0.5, lava);
    alb = mix(alb, vec3(0.07, 0.03, 0.02), lv);
    em += hot*lv*(1.0 - crust*0.9)*(0.75 + 0.55*flow);
    dn *= 1.0 - lv*0.7;
    spec = mix(spec, 0.25, lv);
  }
}

// Cidade Afundada: lajotas de pedra rachadas, algumas faltando, limo verde onde a maré passa
void matCidade(vec2 wp, float h, inout vec3 alb, inout vec2 dn, inout float spec, inout float gloss, inout vec3 em, inout float hb){
  float r; float mortar = paver(wp, r);
  vec3 stone = pick3(vec3(0.72,0.69,0.62), vec3(0.62,0.6,0.54), vec3(0.5,0.48,0.44), r*0.8 + fbm(wp/30.0, uSeed+182, 2)*0.4, wp);
  alb = mix(stone, vec3(0.3,0.3,0.27), mortar*0.8);
  hb = (1.0 - mortar)*0.5 - (r > 0.85 ? 0.4 : 0.0);
  dn += nz(wp, 2.0, uSeed+183)*0.3;
  if(r < 0.08){ alb = vec3(0.5,0.45,0.36)*(0.9 + 0.2*grain(wp, 184)); hb = -0.3; }
  float wet = 1.0 - smoothstep(0.5, 3.6, h);
  float alg = smoothstep(0.45, 0.7, fbm(wp/9.0, uSeed+185, 3));
  alb = mix(alb, vec3(0.2,0.34,0.22)*(0.85 + 0.3*grain(wp, 186)), wet*alg*0.85);
  spec = mix(0.05, 0.3, wet); gloss = mix(0.2, 0.55, wet);
  float f1; float e = worleyE(wp/9.0, uSeed+187, f1);
  float broken = smoothstep(0.52, 0.68, fbm(wp/46.0, uSeed+188, 2));
  alb *= 1.0 - (1.0 - smoothstep(0.01, 0.05, e))*0.4*broken;
}
// Recife das Ondas: areia clara de coral, pedacinhos de coral, rocha porosa e poças de maré
void matRecife(vec2 wp, float h, inout vec3 alb, inout vec2 dn, inout float spec, inout float gloss, inout vec3 em, inout float hb){
  float big = fbm(wp/40.0, uSeed+191, 3);
  alb = pick3(vec3(0.95,0.88,0.78), vec3(0.88,0.8,0.7), vec3(0.8,0.7,0.62), big, wp);
  alb *= 0.95 + 0.1*grain(wp, 192);
  spec = 0.06; gloss = 0.2;
  vec2 c3 = floor(wp/2.0); float ch = hash3(int(c3.x), int(c3.y), uSeed+193);
  if(ch > 0.88){ vec2 f = fract(wp/2.0) - 0.5; if(length(f) < 0.3){ alb = ch > 0.95 ? vec3(0.9,0.5,0.45) : vec3(0.95,0.7,0.5); hb += 0.3; } }
  float rk = fbm(wp/22.0, uSeed+194, 4);
  if(rk > 0.62){
    float m = smoothstep(0.62, 0.7, rk);
    float pores = step(0.72, vnoise(wp/0.9, uSeed+195));
    alb = mix(alb, mix(vec3(0.78,0.74,0.66), vec3(0.6,0.56,0.5), pores), m);
    hb += m*(1.2 + 2.0*smoothstep(0.66, 0.8, rk)) - pores*0.3*m;
    dn += nz(wp, 1.5, uSeed+196)*0.9*m;
  }
  float pool = fbm(wp/18.0, uSeed+197, 3);
  if(pool < 0.3 && h < 3.0){ float k = smoothstep(0.3, 0.24, pool); alb = mix(alb, vec3(0.35,0.62,0.66), k*0.8); spec = mix(spec, 0.8, k); gloss = mix(gloss, 0.9, k); dn *= 1.0 - k*0.8; hb -= k*0.3; }
}
// Bosque de Esporos: musgo roxo e azulado, tapetes de fungo e pontinhos que brilham no escuro
void matBosque(vec2 wp, float h, inout vec3 alb, inout vec2 dn, inout float spec, inout float gloss, inout vec3 em){
  float big = fbm(wp/50.0, uSeed+201, 3);
  alb = pick3(vec3(0.27,0.24,0.3), vec3(0.2,0.18,0.24), vec3(0.14,0.13,0.18), 1.0 - big, wp);
  float mt = fbm(wp/12.0, uSeed+202, 3);
  if(mt > 0.58){ float k = smoothstep(0.58, 0.66, mt); alb = mix(alb, mix(vec3(0.3,0.5,0.52), vec3(0.45,0.3,0.55), vnoise(wp/20.0, uSeed+203)), k*0.75); }
  dn += nz(wp, 1.8, uSeed+204)*0.7;
  spec = 0.03; gloss = 0.12;
  vec2 c2 = floor(wp/2.0); float lh = hash3(int(c2.x), int(c2.y), uSeed+205);
  float patchK = smoothstep(0.45, 0.62, fbm(wp/26.0, uSeed+209, 2));
  if(lh > 1.0 - 0.05*patchK){ vec2 f = fract(wp/2.0) - 0.5; if(length(f) < 0.26){ vec3 gc = lh > 0.985 ? vec3(0.9,0.4,1.0) : vec3(0.3,1.0,0.85); alb = mix(alb, gc*0.6, 0.55); em += gc*(0.03 + 1.1*uNight); } }
  float rk = fbm(wp/30.0, uSeed+206, 4);
  if(rk > 0.68 && h > 4.0){ alb = mix(vec3(0.34,0.32,0.36), vec3(0.24,0.36,0.34), smoothstep(0.4, 0.7, vnoise(wp/5.0, uSeed+207))); dn += nz(wp, 3.0, uSeed+208)*1.0; spec = 0.06; }
}
// Cemitério de Navios: areia cinza escura, tábuas soltas com pregos, manchas de ferrugem
void matCemiterio(vec2 wp, float h, inout vec3 alb, inout vec2 dn, inout float spec, inout float gloss, inout vec3 em, inout float hb){
  float big = fbm(wp/45.0, uSeed+211, 3);
  alb = pick3(vec3(0.46,0.45,0.43), vec3(0.38,0.37,0.36), vec3(0.3,0.29,0.29), big, wp);
  alb *= 0.94 + 0.12*grain(wp, 212);
  spec = 0.04; gloss = 0.15;
  dn += nz(wp, 3.0, uSeed+213)*0.35;
  vec2 c2 = floor(wp/10.0); int ex = int(c2.x), ey = int(c2.y);
  if(hash3(ex, ey, uSeed+214) < 0.3){
    vec2 ctr = (c2 + 0.25 + 0.5*vec2(hash3(ex, ey, uSeed+215), hash3(ex, ey, uSeed+216)))*10.0;
    float an = hash3(ex, ey, uSeed+217)*3.1416;
    vec2 ax = vec2(cos(an), sin(an)), d = wp - ctr;
    float along = dot(d, ax), across = dot(d, vec2(-ax.y, ax.x));
    float L = 2.5 + 3.0*hash3(ex, ey, uSeed+218);
    if(abs(along) < L && abs(across) < 0.7){
      float gw = 0.5 + 0.5*sin(across*8.0 + vnoise(vec2(along*0.6, 0.0), uSeed+219)*4.0);
      alb = mix(vec3(0.3,0.25,0.2), vec3(0.48,0.42,0.34), gw*0.6 + 0.2);
      if(hash3(ex, ey, uSeed+220) > 0.7 && abs(along) > L - 0.6) alb = vec3(0.45,0.22,0.12);
      dn += vec2(-ax.y, ax.x)*across/0.7*0.9; hb += 0.5;
    }
  }
  float rs = fbm(wp/14.0, uSeed+221, 3);
  if(rs > 0.7) alb = mix(alb, vec3(0.42,0.24,0.14), smoothstep(0.7, 0.8, rs)*0.6);
}

// quanto uma planta deita: vento que balança + quem passa perto empurra para fora
vec2 plantLean(vec2 ctr, float k){
  vec2 lean = uWindDir*(0.22 + 0.2*sin(uTime*2.1 + ctr.x*0.31 + ctr.y*0.23))*uWindK;
  for(int i=0;i<8;i++){
    if(i >= uNumDist) break;
    vec4 dd = uDist[i];
    vec2 v = ctr - dd.xy; float dl = length(v);
    if(dl < dd.z) lean += v/max(dl, 0.001)*dd.w*(1.0 - dl/dd.z);
  }
  return clamp(lean*k, vec2(-0.95), vec2(0.95));
}
// grama de cada tipo de ilha: densidade, cor da base e da ponta
const float GDENS[8] = float[8](0.15, 0.12, 0.5, 0.04, 0.12, 0.03, 0.25, 0.06);
const vec3 GBASE[8] = vec3[8](vec3(0.5,0.46,0.26), vec3(0.46,0.3,0.16), vec3(0.15,0.28,0.09), vec3(0.28,0.28,0.22),
                              vec3(0.16,0.3,0.14), vec3(0.5,0.48,0.3), vec3(0.22,0.16,0.28), vec3(0.3,0.29,0.26));
const vec3 GTOP[8] = vec3[8](vec3(0.8,0.72,0.44), vec3(0.74,0.52,0.3), vec3(0.44,0.6,0.21), vec3(0.46,0.45,0.38),
                             vec3(0.38,0.58,0.3), vec3(0.82,0.78,0.52), vec3(0.5,0.36,0.62), vec3(0.52,0.5,0.44));
// tufo de grama visto de cima: folhas em leque a partir do centro, que deitam com o vento e com quem passa
bool grassTuft(vec2 wp, int biome, out vec3 gc, out float gh, out vec2 gn){
  vec2 cell = floor(wp/3.0);
  int cx = int(cell.x), cy = int(cell.y);
  float dens = GDENS[clamp(biome, 0, 7)];
  if(hash3(cx, cy, uSeed+801) > dens) return false;
  vec2 ctr = (cell + 0.3 + 0.4*vec2(hash3(cx, cy, uSeed+802), hash3(cx, cy, uSeed+803)))*3.0;
  float R = 1.05 + 0.4*hash3(cx, cy, uSeed+804);
  vec2 d = wp - ctr;
  if(length(d) > R + 0.95) return false;
  vec2 lean = plantLean(ctr, 1.0);
  vec2 du = d - lean*clamp(length(d)/R, 0.0, 1.0)*R*0.85;   // a ponta anda mais que a base
  float r = length(du);
  if(r > R) return false;
  float nb = 5.0 + floor(hash3(cx, cy, uSeed+805)*3.0);
  float a = fract(atan(du.y, du.x)/6.2831*nb + hash3(cx, cy, uSeed+806));
  float tip = r/R;
  if(abs(a - 0.5) > (0.5*(1.0 - tip) + 0.07)*0.5 && r > 0.3) return false;
  vec3 base = GBASE[clamp(biome, 0, 7)], top = GTOP[clamp(biome, 0, 7)];
  gc = mix(base, top, tip)*(0.9 + 0.2*hash3(cx, cy, uSeed+807));
  gh = (1.0 - tip)*1.6 + 0.4;
  gn = du/max(r, 0.001)*0.8;
  return true;
}
// flores pequenas por tipo de ilha (mata: brancas, amarelas e roxas; dunas: amarelas; vermelha: laranja)
bool flowerAt(vec2 wp, int biome, out vec3 fc){
  if(biome == 3 || biome == 5 || biome == 7) return false;
  vec2 cell = floor(wp/4.0);
  int cx = int(cell.x), cy = int(cell.y);
  float dens = biome == 2 ? 0.2 : (biome == 6 ? 0.12 : (biome == 4 ? 0.05 : 0.07));
  if(hash3(cx, cy, uSeed+811) > dens) return false;
  vec2 ctr = (cell + 0.3 + 0.4*vec2(hash3(cx, cy, uSeed+812), hash3(cx, cy, uSeed+813)))*4.0;
  vec2 d = wp - ctr - plantLean(ctr, 0.6);
  float r = length(d);
  if(r > 1.3) return false;
  float pick = hash3(cx, cy, uSeed+814);
  float pet = 0.82 + 0.38*cos(atan(d.y, d.x)*5.0 + pick*6.0);
  if(r > pet) return false;
  vec3 petal = biome == 2 ? (pick < 0.33 ? vec3(0.95,0.93,0.86) : (pick < 0.66 ? vec3(0.97,0.8,0.24) : vec3(0.64,0.42,0.86)))
             : (biome == 0 ? vec3(0.98,0.85,0.32) : (biome == 6 ? vec3(0.72,0.5,0.95) : (biome == 4 ? vec3(0.95,0.95,0.9) : vec3(0.97,0.52,0.22))));
  fc = r < 0.36 ? vec3(0.93,0.66,0.16) : petal*(0.9 + 0.1*cos(r*9.0));
  return true;
}
// pedrinhas soltas no chão
const vec3 PEB[8] = vec3[8](vec3(0.62,0.59,0.53), vec3(0.56,0.33,0.22), vec3(0.62,0.59,0.53), vec3(0.21,0.2,0.2),
                            vec3(0.6,0.58,0.52), vec3(0.9,0.86,0.8), vec3(0.3,0.28,0.32), vec3(0.38,0.37,0.36));
bool pebbleAt(vec2 wp, int biome, out vec3 pc, out vec2 pn, out float ph){
  vec2 cell = floor(wp/2.5);
  int cx = int(cell.x), cy = int(cell.y);
  if(hash3(cx, cy, uSeed+821) > 0.07) return false;
  vec2 ctr = (cell + 0.3 + 0.4*vec2(hash3(cx, cy, uSeed+822), hash3(cx, cy, uSeed+823)))*2.5;
  vec2 rad = vec2(0.45 + 0.4*hash3(cx, cy, uSeed+824), 0.35 + 0.3*hash3(cx, cy, uSeed+825));
  vec2 d = (wp - ctr)/rad;
  float d2 = dot(d, d);
  if(d2 > 1.0) return false;
  vec3 base = PEB[clamp(biome, 0, 7)];
  pc = base*(0.72 + 0.5*hash3(cx, cy, uSeed+826))*(1.0 - d2*0.25);
  pn = d*0.8; ph = 0.5*sqrt(1.0 - d2);
  return true;
}
// beira da praia: linha de algas que a maré deixa, conchas e madeira trazida pelo mar
void beachDetail(vec2 wp, float h, inout vec3 alb, inout vec2 dn, inout float hb){
  float wrack = 1.0 - smoothstep(0.08, 0.22, abs(h - 0.78 - 0.3*(fbm(wp/30.0, uSeed+831, 2) - 0.5)));
  if(wrack > 0.01){
    float strands = smoothstep(0.55, 0.7, vnoise(vec2(wp.x/1.4, wp.y/4.0) + fbm(wp/9.0, uSeed+832, 2)*3.0, uSeed+833));
    float wm = wrack*strands*0.85;
    alb = mix(alb, mix(vec3(0.15,0.19,0.1), vec3(0.3,0.25,0.12), vnoise(wp, uSeed+834)), wm);
    dn += nz(wp, 1.0, uSeed+835)*0.5*wm;
  }
  vec2 cell = floor(wp/4.5); int cx = int(cell.x), cy = int(cell.y);
  if(h > 0.5 && hash3(cx, cy, uSeed+841) < 0.14){
    vec2 ctr = (cell + 0.3 + 0.4*vec2(hash3(cx, cy, uSeed+842), hash3(cx, cy, uSeed+843)))*4.5;
    vec2 d = wp - ctr; float r = length(d);
    float rr = 0.75 + 0.45*hash3(cx, cy, uSeed+844);
    float a = atan(d.y, d.x) + hash3(cx, cy, uSeed+845)*6.28;
    if(r < rr && sin(a) > -0.3){
      float t = hash3(cx, cy, uSeed+846);
      vec3 sc = t < 0.4 ? vec3(0.96,0.92,0.86) : (t < 0.75 ? vec3(0.95,0.77,0.71) : vec3(0.88,0.81,0.6));
      alb = sc*(0.8 + 0.2*(0.5 + 0.5*cos(a*7.0)));
      dn += d/max(r, 0.001)*0.7; hb += 0.35;
    }
  }
  vec2 c2 = floor(wp/16.0); int ex = int(c2.x), ey = int(c2.y);
  if(h > 0.6 && hash3(ex, ey, uSeed+851) < 0.12){
    vec2 ctr = (c2 + 0.25 + 0.5*vec2(hash3(ex, ey, uSeed+852), hash3(ex, ey, uSeed+853)))*16.0;
    float an = hash3(ex, ey, uSeed+854)*3.1416;
    vec2 ax = vec2(cos(an), sin(an)), d = wp - ctr;
    float along = dot(d, ax), across = dot(d, vec2(-ax.y, ax.x));
    float L = 3.0 + 3.5*hash3(ex, ey, uSeed+855), Wd = 0.45 + 0.3*hash3(ex, ey, uSeed+856);
    if(abs(along) < L && abs(across) < Wd*(1.0 - 0.3*abs(along)/L)){
      float gw = 0.5 + 0.5*sin(across*9.0 + vnoise(vec2(along*0.6, 0.0), uSeed+857)*4.0);
      alb = mix(vec3(0.4,0.34,0.27), vec3(0.63,0.57,0.47), gw*0.6 + 0.2);
      dn += vec2(-ax.y, ax.x)*across/Wd*0.9; hb += 0.6;
    }
  }
}

const vec3 BEACH[8] = vec3[8](vec3(0.84,0.74,0.56), vec3(0.72,0.46,0.32), vec3(0.62,0.56,0.4), vec3(0.2,0.19,0.18),
                              vec3(0.66,0.63,0.56), vec3(0.95,0.9,0.8), vec3(0.36,0.33,0.38), vec3(0.42,0.41,0.4));
void main(){
  ivec2 c = ivec2(gl_FragCoord.xy);
  vec4 t = T(c);
  float h = t.x; int biome = int(t.z + 0.5); float lava = t.w;
  vec2 sp = vec2(gl_FragCoord.x, uRH - gl_FragCoord.y)/uPX;
  vec2 wp = uOrigin + sp;
  float hL = T(c + ivec2(-1,0)).x, hR = T(c + ivec2(1,0)).x;
  float hUp = T(c + ivec2(0,1)).x, hDn = T(c + ivec2(0,-1)).x;
  vec2 grad = vec2(hR - hL, hDn - hUp)*0.5*uPX;
  vec3 alb = vec3(0.5); vec2 dn = vec2(0.0); float spec = 0.03, gloss = 0.15; vec3 em = vec3(0.0);
  float aA; float hb = 0.0;
  if(h <= 0.0){
    alb = seabed(wp, -h, biome, dn, spec);
    aA = clamp(-h/64.0, 0.0, 1.0)*0.88;
  } else {
    if(biome == 0) matDunas(wp, h, alb, dn, spec, gloss, em, hb);
    else if(biome == 1) matVermelha(wp, h, alb, dn, spec, gloss, em);
    else if(biome == 2) matMata(wp, h, alb, dn, spec, gloss, em);
    else if(biome == 3) matVulcanica(wp, h, lava, alb, dn, spec, gloss, em);
    else if(biome == 4) matCidade(wp, h, alb, dn, spec, gloss, em, hb);
    else if(biome == 5) matRecife(wp, h, alb, dn, spec, gloss, em, hb);
    else if(biome == 6) matBosque(wp, h, alb, dn, spec, gloss, em);
    else matCemiterio(wp, h, alb, dn, spec, gloss, em, hb);
    if(uDetail > 0 && h > 1.9 && lava < 0.01){
      // pedra (cinza, pouca cor) não ganha grama nem flor; pedrinhas aparecem em todo chão
      float sat = max(alb.r, max(alb.g, alb.b)) - min(alb.r, min(alb.g, alb.b));
      vec3 dc; float dh; vec2 dg;
      if(sat > 0.07 && grassTuft(wp, biome, dc, dh, dg)){ alb = dc; dn = dg; hb += dh; spec = 0.03; gloss = 0.2; }
      else if(sat > 0.07 && flowerAt(wp, biome, dc)){ alb = dc; hb += 1.0; dn *= 0.3; spec = 0.05; }
      else if(pebbleAt(wp, biome, dc, dg, dh)){ alb = dc; dn = dg; hb += dh; spec = 0.08; gloss = 0.3; }
    }
    if(h < 1.7 && lava < 0.01){
      vec3 beach = BEACH[clamp(biome, 0, 7)];
      beach *= 0.94 + 0.12*grain(wp, 171);
      float k = 1.0 - smoothstep(0.6, 1.7, h + (bayer4(floor(wp*uPX + 0.001)) - 0.5)*0.5);
      alb = mix(alb, beach, k);
      em *= 1.0 - k;
      if(uDetail > 0 && h < 1.9) beachDetail(wp, h, alb, dn, hb);
    }
    aA = 240.0/255.0;
  }
  vec3 n = normalize(vec3(-grad + dn, 1.0));
  oAlb = vec4(alb, aA);
  oNrm = vec4(n.xy*0.5 + 0.5, encH(h + hb), encH(max(h + hb, 0.0)));
  oEm = vec4(em/8.0, 0.0);
  oAux = vec4(0.0, 0.0, spec, gloss);
}`;

// ---------- 3. Sprites (desenhados no G-buffer, com normal e altura) ----------
SH.spriteVS = SH.head + `
layout(location=0) in vec2 aCorner;
layout(location=1) in vec4 iPosSize;   // x, y (âncora no mundo), largura, altura
layout(location=2) in vec4 iUV;        // retângulo no atlas (px)
layout(location=3) in vec4 iRot;       // rotação, pivô x, pivô y, espelhar (-1 ou 1)
layout(location=4) in vec4 iZ;         // altura da base, modo (0 em pé, 1 deitado), raio do pé, alfa
layout(location=5) in vec4 iTint;      // cor multiplicada, piscada branca
layout(location=6) in vec4 iExtra;     // emissão, copa (some perto do jogador), -, altura do chão
layout(location=7) in vec4 iExtra2;    // molhado (corpo todo), sujeira, tipo de sujeira, altura molhada (pernas)
uniform vec2 uOrigin; uniform vec2 uRes; uniform vec2 uAtlas;
out vec2 vUV; out vec2 vLocal; out vec2 vWorld;
flat out vec4 vZ; flat out vec4 vTint; flat out vec4 vExtra; flat out vec4 vExtra2; flat out vec2 vRotFlip; flat out float vH;
void main(){
  vec2 size = iPosSize.zw;
  vec2 local = (aCorner - iRot.yz)*size;
  float cr = cos(iRot.x), sr = sin(iRot.x);
  vec2 rl = vec2(local.x*cr - local.y*sr, local.x*sr + local.y*cr);
  vec2 world = iPosSize.xy + rl;
  vWorld = world;
  vec2 sp = world - uOrigin;
  gl_Position = vec4(sp.x/uRes.x*2.0 - 1.0, 1.0 - sp.y/uRes.y*2.0, 0.0, 1.0);
  float u = aCorner.x; if(iRot.w < 0.0) u = 1.0 - u;
  vUV = (iUV.xy + vec2(u, aCorner.y)*iUV.zw)/uAtlas;
  vLocal = aCorner;
  vZ = iZ; vTint = iTint; vExtra = iExtra; vExtra2 = iExtra2; vRotFlip = vec2(iRot.x, iRot.w); vH = size.y;
}`;

SH.spriteFS = SH.head + SH.util + `
uniform sampler2D uAtlasA, uAtlasN, uAtlasE, uTerr;
uniform vec2 uFocus;
uniform float uCasterOnly;
in vec2 vUV; in vec2 vLocal; in vec2 vWorld;
uniform vec2 uAtlas;
flat in vec4 vZ; flat in vec4 vTint; flat in vec4 vExtra; flat in vec4 vExtra2; flat in vec2 vRotFlip; flat in float vH;
layout(location=0) out vec4 oAlb;
layout(location=1) out vec4 oNrm;
layout(location=2) out vec4 oEm;
layout(location=3) out vec4 oAux;
void main(){
  vec4 a = texture(uAtlasA, vUV);
  if(a.a < 0.5) discard;
  float bz = bayer4(gl_FragCoord.xy);
  if(vExtra.y > 0.5 && uCasterOnly < 0.5){ float fade = smoothstep(16.0, 30.0, length(vWorld - uFocus)); if(fade < bz*0.85) discard; }
  if(vExtra.z > 0.0 && (1.0 - vLocal.y)*vH < vExtra.z) discard;
  if(vZ.w < 0.999 && vZ.w < bz) discard;
  vec4 nm = texture(uAtlasN, vUV);
  vec4 em = texture(uAtlasE, vUV);
  vec2 nxy = nm.xy*2.0 - 1.0;
  if(vRotFlip.y < 0.0) nxy.x = -nxy.x;
  float cr = cos(vRotFlip.x), sr = sin(vRotFlip.x);
  nxy = vec2(nxy.x*cr - nxy.y*sr, nxy.x*sr + nxy.y*cr);
  vec3 alb = mix(a.rgb*vTint.rgb, vec3(1.0), vTint.a);
  float spec = nm.a, gloss = 0.55;
  // roupa molhada (chuva, mar) escurece e brilha; areia, cinza e poeira vermelha grudam nas pernas
  if(vExtra2.x > 0.003 || vExtra2.y > 0.003 || vExtra2.w > 0.05){
    float hy = (1.0 - vLocal.y)*vH;
    float wl = vExtra2.w > 0.05 ? 1.0 - smoothstep(vExtra2.w - 0.8, vExtra2.w + 0.8, hy) : 0.0;
    float w = max(vExtra2.x, wl);
    vec2 apx = floor(vUV*uAtlas);
    uint hh = uint(apx.x)*374761393u + uint(apx.y)*668265263u + 777u; hh = (hh ^ (hh >> 13u))*1274126177u; hh = hh ^ (hh >> 16u);
    float hn = float(hh >> 8u)/16777216.0;
    float dm = vExtra2.y*(1.0 - smoothstep(3.0, 15.0, hy));
    vec3 dc = vExtra2.z < 0.5 ? vec3(0.8, 0.68, 0.48) : (vExtra2.z < 1.5 ? vec3(0.3, 0.29, 0.28) : (vExtra2.z < 2.5 ? vec3(0.68, 0.35, 0.23) : vec3(0.3, 0.22, 0.14)));
    alb = mix(alb, dc*(0.85 + 0.3*hn), step(hn, dm*0.9)*0.85);
    alb *= 1.0 - w*0.3;
    spec = max(spec, w*0.42); gloss = max(gloss, w*0.8);
  }
  if(vZ.y > 1.5){
    // peixe debaixo d'água: escreve como fundo do mar (com a profundidade daqui), a água desenha por cima
    float h = texelFetch(uTerr, ivec2(gl_FragCoord.xy), 0).x;
    if(h > -0.6 || uCasterOnly > 0.5) discard;
    oAlb = vec4(alb, clamp(-h/64.0, 0.0, 1.0)*0.88);
    oNrm = vec4(nxy*0.5 + 0.5, encH(h), encH(0.0));
    oEm = vec4(0.0);
    oAux = vec4(0.0, 0.0, 0.05, 0.2);
    return;
  }
  float recv, caster, offY;
  if(vZ.y < 0.5){
    offY = (1.0 - vLocal.y)*vH;
    recv = vZ.x + offY;
    caster = vExtra.w;
  } else {
    offY = 0.0;
    recv = vZ.x + nm.b*32.0;
    caster = recv;
  }
  oAlb = vec4(alb, 1.0);
  oNrm = vec4(nxy*0.5 + 0.5, encH(recv), encH(caster));
  oEm = vec4(em.rgb*vExtra.x + vec3(vTint.a*0.15), uCasterOnly > 0.5 ? encH(caster) : 0.0);
  // visto de cima e solto do chão (gaivota, inseto): marca para o reflexo não virar uma coluna até a água
  float fr = clamp(vZ.z/32.0, 0.0, 0.98);
  if(vZ.y > 0.5 && uCasterOnly < 0.5 && vZ.x - max(texelFetch(uTerr, ivec2(gl_FragCoord.xy), 0).x, 0.0) > 3.0) fr = 1.0;
  oAux = vec4(clamp(offY/255.0, 0.0, 1.0), fr, spec, gloss);
}`;

// ---------- 3b. Marcas no chão: pegadas (a areia afunda) e o alvo do clique ----------
SH.decalVS = SH.head + `
layout(location=0) in vec2 aCorner;
layout(location=1) in vec4 iA;   // x, y, ângulo do passo, força (0..1)
layout(location=2) in vec4 iB;   // lado (-1 esquerdo, 1 direito), tipo (0 bota, 1 descalço, 2 alvo), tamanho, -
uniform vec2 uOrigin; uniform vec2 uRes;
out vec2 vL; flat out vec4 vA; flat out vec4 vB;
void main(){
  float sz = max(iB.z, 0.1);
  vec2 L = (aCorner - 0.5)*vec2(3.0, 4.0)*sz;
  if(iB.y > 1.5) L = (aCorner - 0.5)*vec2(4.6)*sz;
  vec2 fw = vec2(cos(iA.z), sin(iA.z)), rt = vec2(-fw.y, fw.x);
  vec2 world = iA.xy + rt*L.x + fw*L.y;
  vec2 sp = world - uOrigin;
  gl_Position = vec4(sp.x/uRes.x*2.0 - 1.0, 1.0 - sp.y/uRes.y*2.0, 0.0, 1.0);
  vL = L/sz; vA = iA; vB = iB;
}`;
SH.decalFS = SH.head + `
uniform sampler2D uTerr;
uniform int uPass;
in vec2 vL; flat in vec4 vA; flat in vec4 vB;
layout(location=0) out vec4 oAlb;
layout(location=1) out vec4 oNrm;
layout(location=2) out vec4 oEm;
float sdE(vec2 p, vec2 c, vec2 r){ vec2 q = (p - c)/r; return (length(q) - 1.0)*min(r.x, r.y); }
// fundo da pegada: 1 dentro, 0 fora (desenhada para o pé direito; o esquerdo é espelhado)
float printDepth(vec2 p){
  p.x *= vB.x;
  float d;
  if(vB.y < 0.5){
    d = min(sdE(p, vec2(-0.04, 0.42), vec2(0.6, 1.0)), sdE(p, vec2(0.0, -1.02), vec2(0.52, 0.48)));
    d = min(d, sdE(p, vec2(0.0, -0.32), vec2(0.36, 0.6)));
  } else {
    d = min(sdE(p, vec2(0.1, 0.28), vec2(0.5, 0.78)), sdE(p, vec2(0.02, -0.92), vec2(0.44, 0.48)));
    d = min(d, sdE(p, vec2(0.18, -0.3), vec2(0.3, 0.6)));
    for(int i=0;i<5;i++){
      float fi = float(i);
      vec2 tc = vec2(-0.36 + fi*0.19, 1.22 - fi*fi*0.045);
      d = min(d, length(p - tc) - (i == 0 ? 0.19 : 0.12 - fi*0.008));
    }
  }
  return 1.0 - smoothstep(-0.16, 0.06, d);
}
void main(){
  vec4 T = texelFetch(uTerr, ivec2(gl_FragCoord.xy), 0);
  if(T.x < 0.05 && vB.y < 1.5) discard;          // pegada não marca na água (o alvo do clique aparece nela)
  float k = clamp(vA.w, 0.0, 1.0);
  oAlb = vec4(1.0); oNrm = vec4(0.5, 0.5, 0.0, 0.0); oEm = vec4(0.0);
  if(vB.y > 1.5){
    // alvo do clique: anel que fecha e some
    float r = length(vL), ring = 1.0 - smoothstep(0.05, 0.3, abs(r - (0.8 + 1.0*k)));
    float dot0 = 1.0 - smoothstep(0.12, 0.3, r);                 // pontinho no centro
    float m = max(ring, dot0*0.8);
    if(m < 0.01) discard;
    float kk = sqrt(k);
    if(uPass == 0) oAlb = vec4(vec3(1.0 - m*0.4*kk), 1.0);
    else if(uPass == 2) oEm = vec4(vec3(0.2, 0.15, 0.07)*m*kk, 0.0);
    else discard;
    return;
  }
  if(uPass == 2) discard;
  float d0 = printDepth(vL);
  if(uPass == 0){
    if(d0 < 0.01) discard;
    oAlb = vec4(vec3(1.0 - d0*0.3*k), 1.0);
    return;
  }
  float e = 0.1;
  vec2 gL = vec2(printDepth(vL + vec2(e, 0.0)) - printDepth(vL - vec2(e, 0.0)), printDepth(vL + vec2(0.0, e)) - printDepth(vL - vec2(0.0, e)))/(2.0*e);
  vec2 fw = vec2(cos(vA.z), sin(vA.z)), rt = vec2(-fw.y, fw.x);
  vec2 gW = rt*gL.x + fw*gL.y;
  float a = clamp(length(gW)*1.4, 0.0, 1.0)*k;
  if(a < 0.01) discard;
  vec3 n = normalize(vec3(gW*0.9, 1.0));
  oNrm = vec4(n.xy*0.5 + 0.5, 0.0, a);
}`;

// ---------- 4. Sombras projetadas de quem está em pé (colunas no mapa de alturas) ----------
SH.casterVS = SH.head + `
layout(location=0) in vec2 aCorner;
layout(location=1) in vec4 iA;   // x, y, raio x, raio y
layout(location=2) in vec4 iB;   // rotação, altura do chão, altura da coluna, -
uniform vec2 uOrigin; uniform vec2 uRes;
out vec2 vL; flat out vec4 vB;
void main(){
  vec2 l = aCorner*2.0 - 1.0;
  vec2 p = l*iA.zw;
  float c = cos(iB.x), s = sin(iB.x);
  vec2 w = iA.xy + vec2(p.x*c - p.y*s, p.x*s + p.y*c);
  vec2 sp = w - uOrigin;
  gl_Position = vec4(sp.x/uRes.x*2.0 - 1.0, 1.0 - sp.y/uRes.y*2.0, 0.0, 1.0);
  vL = l; vB = iB;
}`;
SH.casterFS = SH.head + SH.util + `
in vec2 vL; flat in vec4 vB;
layout(location=1) out vec4 o;
void main(){
  float d = length(vL);
  if(d > 1.0) discard;
  float prof = 1.0 - smoothstep(0.55, 1.0, d);
  o = vec4(0.0, 0.0, 0.0, encH(vB.y + vB.z*prof));
}`;

// ---------- 5. Simulação de ondulações na água (equação da onda) ----------
SH.simFS = SH.head + `
uniform sampler2D uState; uniform sampler2D uTerr;
uniform vec2 uShift; uniform vec2 uSimOrigin; uniform vec2 uOrigin;
uniform float uRW, uRH, uDamp, uPX, uFoamK;
uniform int uNumSplats; uniform vec4 uSplats[32];
out vec4 o;
vec3 S(ivec2 c){ if(c.x < 0 || c.y < 0 || c.x > 255 || c.y > 255) return vec3(0.0); return texelFetch(uState, c, 0).rgb; }
void main(){
  ivec2 c = ivec2(gl_FragCoord.xy) + ivec2(uShift);
  vec3 cur = S(c);
  vec3 n1 = S(c + ivec2(1,0)), n2 = S(c - ivec2(1,0)), n3 = S(c + ivec2(0,1)), n4 = S(c - ivec2(0,1));
  float nb = n1.r + n2.r + n3.r + n4.r;
  float next = (nb*0.5 - cur.g)*uDamp;
  // espuma: se espalha para os vizinhos e some devagar; nasce onde a água mexe forte (esteira, respingo)
  float foam = (cur.b*0.6 + (n1.b + n2.b + n3.b + n4.b)*0.1)*0.9962;
  vec2 wp = uSimOrigin + (gl_FragCoord.xy)*2.0;
  float fsrc = 0.0;
  for(int i=0;i<32;i++){
    if(i >= uNumSplats) break;
    vec4 s = uSplats[i];
    vec2 d = wp - s.xy;
    float r = abs(s.z), k = s.w*exp(-dot(d, d)/(r*r));
    next += k;
    if(s.z > 0.0) fsrc += k;   // raio negativo = gota de chuva: mexe a água mas não deixa espuma
  }
  vec2 sp = (wp - uOrigin)*uPX;
  ivec2 tc = ivec2(int(floor(sp.x)), int(uRH) - 1 - int(floor(sp.y)));
  if(tc.x >= 0 && tc.y >= 0 && tc.x < int(uRW) && tc.y < int(uRH)){
    if(texelFetch(uTerr, tc, 0).x > -0.4){ next = 0.0; foam = 0.0; }
  }
  next = clamp(next, -6.0, 6.0);
  foam = max(foam, clamp(fsrc*1.4, 0.0, 0.55)*uFoamK);
  o = vec4(next, cur.r, min(foam, 1.0), 1.0);
}`;

// ---------- 6. Luz: sol, lua, luzes com sombra, oclusão, água ----------
SH.lightFS = SH.head + GLSL_NOISE + SH.util + SH.worley + `
uniform sampler2D uAlb, uNrm, uEm, uAux, uTerr, uRipple, uEmBlur, uRays;
uniform vec2 uOrigin; uniform float uRW, uRH, uTime, uPX;
uniform vec3 uSunL, uSunCol, uMoonL, uMoonCol, uSkyCol, uHorizon, uAmbGround;
uniform vec2 uWind; uniform float uWaveAmp, uCloud, uRain, uFlash, uNight, uFog, uStorm;
uniform vec2 uSimOrigin; uniform float uSimSize;
uniform int uNumLights; uniform vec4 uLPos[24]; uniform vec4 uLCol[24];
// qualidade por grupo (menu Gráficos) e efeitos novos
uniform int uSunSteps, uAO, uMoonSh, uSoft, uWaterQ, uOndas, uCeu, uReflQ, uRim, uPuddle, uStars, uFogQ;
uniform float uWet, uFogLow, uRaysK, uLowCloud, uHeatDunas;
uniform vec2 uCam;
out vec4 o;
const vec3 V = vec3(0.0, 0.42, 0.9075);

// sp em unidades do mundo (a partir do canto do buffer); cada unidade tem uPX pixels
vec4 G(sampler2D t, vec2 sp){
  vec2 q = sp*uPX;
  ivec2 c = ivec2(int(floor(q.x)), int(uRH) - 1 - int(floor(q.y)));
  c = clamp(c, ivec2(0), ivec2(int(uRW) - 1, int(uRH) - 1));
  return texelFetch(t, c, 0);
}
bool inBuf(vec2 sp){ vec2 q = sp*uPX; return q.x >= 0.0 && q.y >= 0.0 && q.x < uRW && q.y < uRH; }
float casterAt(vec2 sp){ return decH(G(uNrm, sp).a); }
// para o sol e a lua as copas contam (sombra das árvores); para lanternas e fogo, não
float sunCasterAt(vec2 sp){ return max(decH(G(uNrm, sp).a), decH(G(uEm, sp).a)); }

float sunShadow(vec2 sp, float h0, float t0, vec3 L, int steps){
  float l2 = length(L.xy);
  if(l2 < 0.001) return 1.0;
  vec2 dir = L.xy/l2;
  float tanE = L.z/l2;
  // sol baixo: passos maiores (a sombra estica no fim da tarde); sombra macia: a borda abre longe do objeto
  float grow = 0.09*(1.0 + (uSoft > 0 ? 1.6 : 0.6)*(1.0 - smoothstep(0.25, 0.9, tanE)));
  float soft = uSoft > 0 ? 0.17 : 0.07;
  float occ = 0.0; float t = t0 + (uSoft > 0 ? bayer4(gl_FragCoord.xy)*0.9 : 0.0); float canopy = 0.0;
  for(int i=0;i<64;i++){
    if(i >= steps) break;
    t += 1.0 + float(i)*grow;
    vec2 q = sp + dir*t;
    if(!inBuf(q)) break;
    float rayH = h0 + t*tanE;
    if(rayH > 64.0) break;
    float ch = sunCasterAt(q);
    float diff = ch - rayH;
    if(diff > 0.0){
      occ = max(occ, clamp(diff/(0.8 + t*soft), 0.0, 1.0));
      if(ch > h0 + 16.0) canopy = 1.0;
      if(occ > 0.999) break;
    }
  }
  // luz que passa entre as folhas (manchas que balançam com o vento)
  if(canopy > 0.5){
    vec2 wq = uOrigin + sp;
    float fl = vnoise(wq/3.2 + uWind*uTime*0.012, uSeed+561)*0.6 + vnoise(wq/1.6 - uTime*0.15, uSeed+562)*0.4;
    occ *= 0.86 - 0.62*smoothstep(0.56, 0.72, fl);
  }
  return 1.0 - occ;
}
// sombra macia de verdade (Ultra): duas direções de sol um pouco abertas, a média faz a penumbra
float sunShadowQ(vec2 sp, float h0, float t0, vec3 L, int steps){
  if(uSoft < 2) return sunShadow(sp, h0, t0, L, steps);
  float a = 0.07, c = cos(a), s = sin(a);
  vec3 L1 = vec3(L.x*c - L.y*s, L.x*s + L.y*c, L.z), L2 = vec3(L.x*c + L.y*s, -L.x*s + L.y*c, L.z);
  return 0.5*(sunShadow(sp, h0, t0, L1, steps) + sunShadow(sp, h0, t0, L2, steps));
}
float pointShadow(vec2 sp, float h0, vec3 lp){
  vec2 d = lp.xy - sp; float dist = length(d);
  if(dist < 3.0) return 1.0;
  int steps = int(min(dist*0.5, 18.0));
  float occ = 0.0;
  for(int i=1;i<=18;i++){
    if(i > steps) break;
    float f = float(i)/float(steps + 1);
    float rayH = mix(h0, lp.z, f);
    occ = max(occ, clamp((casterAt(sp + d*f) - rayH)/1.6, 0.0, 1.0));
  }
  return 1.0 - occ;
}
float aoAt(vec2 sp, float h){
  float occ = 0.0;
  for(int i=0;i<8;i++){
    float a = float(i)*0.7854;
    vec2 dir = vec2(cos(a), sin(a));
    for(int r=1;r<=2;r++){
      float rad = float(r)*3.0;
      float dh = casterAt(sp + dir*rad) - h;
      occ += clamp(dh/(rad*1.3), 0.0, 1.0)*(dh > 14.0 ? 0.3 : 1.0);
    }
  }
  return 1.0 - occ/16.0*0.85;
}
float cloudShadow(vec2 wp){
  if(uCloud < 0.01) return 1.0;
  float n = fbm(wp/420.0 + uWind*uTime*0.0022, uSeed+501, 4);
  return 1.0 - uCloud*smoothstep(0.42, 0.68, n)*0.65;
}
// nuvens baixas: mais perto da câmera, andam em outra velocidade (paralaxe) e mais rápido com o vento
float lowCloudAt(vec2 wp){
  vec2 cp = wp + uCam*0.55 + uWind*uTime*0.9;
  float n = fbm(cp/110.0, uSeed+601, 4) + (vnoise(cp/22.0, uSeed+602) - 0.5)*0.12;
  return smoothstep(0.6, 0.88, n)*uLowCloud;
}
vec3 skyColor(vec3 R){
  vec3 c = mix(uHorizon, uSkyCol*1.4, clamp(R.z, 0.0, 1.0));
  c += uSunCol*pow(max(dot(R, uSunL), 0.0), 40.0)*0.25;
  return c;
}
// céu refletido com as nuvens que passam (o mesmo campo das sombras das nuvens, visto pelo reflexo)
vec3 skyRefl(vec3 R, vec2 wp){
  vec3 c = skyColor(R);
  if(uCeu > 0){
    vec2 cp = wp + R.xy*260.0;
    float n = fbm(cp/360.0 + uWind*uTime*0.0022, uSeed+501, 4);
    float cov = smoothstep(0.64 - uCloud*0.34, 0.86 - uCloud*0.3, n);
    vec3 cc = c*1.2 + uSunCol*0.06*max(uSunL.z, 0.0) + uMoonCol*0.2;
    cc *= 1.0 - 0.6*uStorm;
    c = mix(c, cc, cov*0.5);
  }
  return c;
}
vec3 waveGH(vec2 p){
  vec2 w = normalize(uWind + vec2(0.0001, 0.0));
  vec2 g = vec2(0.0); float hh = 0.0;
  for(int i=0;i<5;i++){
    float fi = float(i);
    float ang = (fi - 2.0)*0.38 + sin(fi*12.3)*0.2;
    vec2 d = vec2(w.x*cos(ang) - w.y*sin(ang), w.x*sin(ang) + w.y*cos(ang));
    float lambda = 46.0/(1.0 + fi*0.7);
    float k = 6.2831/lambda;
    float omega = sqrt(9.8*k*12.0);
    float A = uWaveAmp*0.9/(1.0 + fi*0.9);
    float ph = dot(d, p)*k - omega*uTime + fi*1.7;
    g += d*(A*k*cos(ph));
    hh += A*sin(ph);
  }
  g += (vec2(vnoise(p/7.0 + uTime*0.6*w, uSeed+301), vnoise(p/7.0 - uTime*0.5*w + 13.0, uSeed+302)) - 0.5)*0.12*uWaveAmp;
  return vec3(g, hh/(uWaveAmp*2.14 + 0.001));
}
// ondulação longa (swell) que vem com o vento: faixas largas que andam no mar aberto
float swellAt(vec2 p){
  vec2 w = normalize(uWind + vec2(0.0001, 0.0));
  vec2 d = vec2(w.x*0.96 - w.y*0.28, w.x*0.28 + w.y*0.96);
  float k = 6.2831/150.0;
  float ph = dot(d, p)*k - sqrt(9.8*k*12.0)*uTime*0.8 + vnoise(p/260.0, uSeed+305)*4.0;
  return sin(ph);
}
vec2 simUV(vec2 wp){ return (wp - uSimOrigin)/uSimSize; }
bool simIn(vec2 uv){ return !(uv.x < 0.004 || uv.y < 0.004 || uv.x > 0.996 || uv.y > 0.996); }
vec2 rippleGrad(vec2 wp){
  vec2 uv = simUV(wp);
  if(!simIn(uv)) return vec2(0.0);
  float e = 1.0/256.0;
  float hl = texture(uRipple, uv - vec2(e, 0.0)).r, hr = texture(uRipple, uv + vec2(e, 0.0)).r;
  float hu = texture(uRipple, uv - vec2(0.0, e)).r, hd = texture(uRipple, uv + vec2(0.0, e)).r;
  return vec2(hr - hl, hd - hu)*0.6;
}
// espuma que fica: a esteira do barco e os respingos deixam espuma que se espalha e some devagar
float foamField(vec2 wp){
  vec2 uv = simUV(wp);
  if(!simIn(uv)) return 0.0;
  return texture(uRipple, uv).b;
}
float caustics(vec2 wp, float t){
  vec2 warp = vec2(vnoise(wp/40.0 + t*0.1, uSeed+511), vnoise(wp/40.0 - t*0.1 + 7.0, uSeed+511))*2.0;
  float e1 = worleyAnim(wp/15.0 + warp, t*1.1, uSeed+512);
  float e2 = worleyAnim(wp/10.0 - warp*0.7, -t*0.9, uSeed+513);
  return pow(1.0 - smoothstep(0.0, 0.16, e1), 2.0) + pow(1.0 - smoothstep(0.0, 0.12, e2), 2.0)*0.6;
}
float foamAt(vec2 wp, float depth, float swash, vec2 rg, float crest){
  float f = 0.0;
  if(depth < 8.0){
    float np = fbm(wp/48.0, uSeed+551, 2);
    float x = fract(depth*0.21 + uTime*0.3 + np*1.4);
    float band = smoothstep(0.86, 0.95, x)*(1.0 - smoothstep(0.95, 1.0, x));
    f += band*(1.0 - depth/8.0)*1.25;
    f += (1.0 - smoothstep(0.0, 0.25 + 0.35*vnoise(wp/6.0 + uTime*0.25, uSeed+552), depth))*1.0;
  }
  if(swash > 0.5) f += (1.0 - smoothstep(0.0, 0.1, depth))*(0.55 + 0.6*vnoise(wp/3.0 + uTime*0.4, uSeed+555));
  f += smoothstep(0.22, 0.8, length(rg))*1.2;
  // carneirinhos: espuma nas cristas, esticada na direção do vento
  vec2 w = normalize(uWind + vec2(0.0001, 0.0));
  vec2 wr = vec2(dot(wp, w), dot(wp, vec2(-w.y, w.x)));
  float streak = vnoise(vec2(wr.x/16.0 - uTime*0.6, wr.y/2.2), uSeed+553);
  f += smoothstep(0.5, 0.9, crest)*smoothstep(0.6, 0.82, streak)*smoothstep(0.9, 2.0, uWaveAmp)*1.1;
  float gr = vnoise(wp/2.0 + vec2(uTime*0.35, -uTime*0.2), uSeed+554);
  return smoothstep(0.38, 0.62, f*0.85 + (gr - 0.5)*0.55);
}
// halo: luz das lanternas e do fogo espalhada na neblina e na chuva (o feixe aparece no ar)
void lightsAt(vec3 P, vec2 shO, float h0, vec3 n, float spec, float gloss, inout vec3 dif, inout vec3 spc, inout vec3 halo){
  for(int i=0;i<24;i++){
    if(i >= uNumLights) break;
    vec4 lp = uLPos[i]; vec4 lc = uLCol[i];
    vec3 L3 = vec3(lp.xy - uOrigin, lp.z);
    vec3 d = L3 - P;
    float dist = length(d.xy);
    if(dist > lp.w) continue;
    vec3 Ld = normalize(d + vec3(0.0, 0.0, 0.001));
    float a0 = 1.0 - dist/lp.w;
    float att = a0*a0;
    halo += lc.rgb*a0*a0*a0;
    float ndl = max(dot(n, Ld), 0.0);
    float sh = 1.0;
    if(lc.w > 0.5){
      if(lc.w > 1.5){
        // luz pequena junto do corpo (lanterna na mão): duas amostras ao lado dão penumbra, e a sombra é mais clara
        vec2 dd = L3.xy - shO, pp = vec2(-dd.y, dd.x)/max(length(dd), 0.001)*2.5;
        sh = mix(1.0, (pointShadow(shO, h0, L3 + vec3(pp, 0.0)) + pointShadow(shO, h0, L3 - vec3(pp, 0.0)))*0.5, 0.65);
      } else sh = pointShadow(shO, h0, L3);
    }
    dif += lc.rgb*ndl*att*sh;
    vec3 H = normalize(Ld + V);
    spc += lc.rgb*pow(max(dot(n, H), 0.0), mix(8.0, 120.0, gloss))*spec*att*sh*2.0;
  }
}
// reflexo: sprites em pé (náufrago, inimigos) espelham em volta da própria base; terreno, pedras,
// copas, barco e vela (desenhados de cima, com altura) espelham para baixo tanto quanto são altos.
// Daqui da superfície (altura h0) procura para cima; dist entorta a busca com as ondas.
vec3 reflectObjects(vec2 sp, vec2 dist, float h0, float maxK, out float hitW){
  hitW = 0.0;
  float stepK = uReflQ >= 4 ? 0.5 : (uReflQ == 3 ? 0.75 : (uReflQ == 2 ? 1.0 : 1.5));
  float kMax = min(maxK, uReflQ >= 4 ? 80.0 : (uReflQ == 3 ? 64.0 : (uReflQ == 2 ? 48.0 : 32.0)));
  float tol = max(0.75, stepK*0.9);
  for(int i=1;i<200;i++){
    float k = float(i)*stepK;
    if(k > kMax) break;
    vec2 q = sp + vec2(dist.x*k, dist.y*k - k);
    if(!inBuf(q)) break;
    vec4 Aq = G(uAlb, q);
    if(Aq.a < 0.9) continue;                       // água: o raio segue
    vec4 Xq = Aq.a > 0.955 ? G(uAux, q) : vec4(0.0);
    float offY = Xq.r*255.0;
    vec4 Nq = G(uNrm, q);
    bool hit;
    if(offY > 0.5) hit = abs(2.0*offY - k) <= tol;           // em pé: espelho em volta da base
    else if(Xq.g > 0.99) hit = abs(decH(Nq.b) - h0 - (k*0.85 + 0.4)) <= 2.0;   // voando (gaivota): só na altura dela
    else hit = decH(Nq.b) - h0 >= k*0.85 + 0.4;               // visto de cima: alto o bastante
    if(!hit) continue;
    // luz simples no objeto refletido: sol, lua, céu, emissão e lanternas (sem sombra)
    vec3 ra = pow(Aq.rgb, vec3(2.2));
    vec3 n = vec3(Nq.xy*2.0 - 1.0, 0.0); n.z = sqrt(max(0.0, 1.0 - dot(n.xy, n.xy)));
    vec3 P = vec3(q, decH(Nq.b));
    vec3 pl = vec3(0.0);
    for(int j=0;j<24;j++){
      if(j >= uNumLights) break;
      vec4 lp = uLPos[j];
      vec3 d = vec3(lp.xy - uOrigin, lp.z) - P;
      float dl = length(d.xy);
      if(dl > lp.w) continue;
      float att = 1.0 - dl/lp.w;
      pl += uLCol[j].rgb*max(dot(n, normalize(d + vec3(0.0, 0.0, 0.001))), 0.0)*att*att;
    }
    vec3 amb = mix(uAmbGround, uSkyCol, 0.6);
    vec3 lit = ra*(uSunCol*max(dot(n, uSunL), 0.0)*0.8*cloudShadow(uOrigin + q) + uMoonCol*max(dot(n, uMoonL), 0.0) + amb + pl + vec3(0.6, 0.7, 1.0)*uFlash) + G(uEm, q).rgb*8.0;
    hitW = 1.0 - smoothstep(kMax*0.65, kMax, k);
    return lit;
  }
  return vec3(0.0);
}
// poça de chuva: chão plano e encharcado vira espelho raso
float puddleAt(vec2 wp, vec3 n){
  float m = fbm(wp/11.0, uSeed+591, 3) + (vnoise(wp/3.0, uSeed+592) - 0.5)*0.1;
  return smoothstep(0.69, 0.74, m)*smoothstep(0.85, 0.96, n.z)*smoothstep(0.4, 0.9, uWet);
}
// gotas de chuva abrindo anéis na poça e na água rasa (inclinação da superfície)
vec2 rainRings(vec2 wp){
  vec2 c = floor(wp/2.5);
  float h = hash3(int(c.x), int(c.y), uSeed+593);
  float ph = fract(uTime*0.9 + h*7.0);
  vec2 ctr = (c + 0.3 + 0.4*vec2(h, hash3(int(c.x), int(c.y), uSeed+594)))*2.5;
  vec2 d = wp - ctr; float r = length(d);
  float ring = (1.0 - smoothstep(0.0, 0.22, abs(r - ph*1.1)))*(1.0 - ph);
  return d/max(r, 0.001)*ring*0.8;
}
void main(){
  ivec2 c = ivec2(gl_FragCoord.xy);
  vec2 sp = vec2(gl_FragCoord.x, uRH - gl_FragCoord.y)/uPX;
  vec2 wp = uOrigin + sp;
  vec4 A = texelFetch(uAlb, c, 0), N = texelFetch(uNrm, c, 0), E = texelFetch(uEm, c, 0), X = texelFetch(uAux, c, 0);
  vec4 T = texelFetch(uTerr, c, 0);
  vec3 alb = pow(A.rgb, vec3(2.2));
  vec3 n = vec3(N.xy*2.0 - 1.0, 0.0); n.z = sqrt(max(0.0, 1.0 - dot(n.xy, n.xy)));
  float hR = decH(N.b);
  bool sprite = A.a > 0.955;
  bool water = A.a < 0.9;
  float depth = water ? A.a/0.88*64.0 : 0.0;
  float offY = X.r*255.0, footR = X.g*32.0, spec = X.b, gloss = X.a;
  vec3 em = E.rgb*8.0;
  float swash = 0.0, wet = 0.0;
  if(!sprite && !water && T.x < 1.8){
    float nn = fbm(wp/55.0, uSeed+521, 2);
    float lvl = (0.15 + 0.55*(0.5 + 0.5*sin(uTime*0.85 + nn*10.0)))*(0.6 + uWaveAmp*0.4);
    if(T.x < lvl){ water = true; depth = (lvl - T.x)*1.3; swash = 1.0; }
    else wet = 1.0 - smoothstep(lvl, lvl + 0.7, T.x);
  }
  // chão molhado: a chuva encharca aos poucos e seca devagar (uWet acumula no jogo)
  if(!sprite) wet = max(wet, uWet*0.8);
  float cl = cloudShadow(wp);
  // sombra das nuvens baixas no chão (deslocada para o lado do sol)
  if(uLowCloud > 0.001) cl *= 1.0 - 0.3*lowCloudAt(wp + uSunL.xy/max(uSunL.z, 0.25)*20.0);
  vec3 gi = texture(uEmBlur, gl_FragCoord.xy/vec2(uRW, uRH)).rgb*8.0;
  vec3 halo = vec3(0.0);
  vec3 col;
  float heat = 0.0;
  if(water){
    float dk = clamp(depth/5.0, 0.2, 1.0);
    vec3 wg = uWaterQ > 0 ? waveGH(wp) : vec3(0.0, 0.0, 0.5);
    vec2 g = wg.xy*dk;
    // a simulação tem células de 2 unidades e zera na terra: some na beirada para não desenhar degraus
    vec2 rg = uWaterQ >= 2 ? rippleGrad(wp)*smoothstep(0.3, 3.0, depth) : vec2(0.0);
    if(uRain > 0.05 && depth < 3.0) rg += rainRings(wp)*uRain*0.5;
    vec3 wn = normalize(vec3(-(g + rg), 1.0));
    float sh = (uSunSteps > 0 ? sunShadow(sp, 0.4, 0.5, uSunL, uSunSteps) : 1.0)*cl;
    vec2 off = wn.xy*min(depth, 10.0)*0.9;
    vec4 A2 = G(uAlb, sp + off);
    vec3 bed = (A2.a < 0.9 && swash < 0.5) ? A2.rgb : A.rgb;
    bed = pow(bed, vec3(2.2));
    float caus = uWaterQ >= 2 ? caustics(wp + off*0.5, uTime)*exp(-depth*0.05) : 0.25;
    float sunUp = max(uSunL.z, 0.0);
    vec3 sunIn = uSunCol*sunUp*sh;
    vec3 moonIn = uMoonCol*max(uMoonL.z, 0.0)*cl;
    vec3 pd = vec3(0.0), ps = vec3(0.0);
    lightsAt(vec3(sp, 0.5), sp, 0.5, wn, 1.0, 0.95, pd, ps, halo);
    vec3 bedLit = bed*(sunIn*(0.8 + caus*1.35*smoothstep(0.3, 2.5, depth)) + moonIn*(0.8 + caus*0.5) + uSkyCol*0.55 + pd*0.7 + gi + vec3(0.6, 0.7, 1.0)*uFlash*1.2);
    vec3 absorb = exp(-vec3(0.105, 0.042, 0.026)*depth*1.5);
    vec3 scat = vec3(0.010, 0.075, 0.105)*(uSunCol*sunUp*0.9 + uSkyCol*1.1 + uMoonCol*0.5);
    vec3 body = bedLit*absorb + scat*(1.0 - exp(-depth*0.075));
    vec3 R = reflect(-V, wn);
    float open = smoothstep(4.0, 14.0, depth);
    float fres = 0.03 + 0.6*pow(1.0 - max(dot(wn, V), 0.0), 5.0);
    if(uCeu > 0) fres += 0.025*open;               // mar aberto mostra um pouco mais o céu e as nuvens que passam
    vec3 sky = skyRefl(R, wp) + vec3(0.7, 0.8, 1.0)*uFlash*2.5;
    // brilho do sol só nas cristas, em pares de pixels que andam com a onda (não chuvisco)
    vec2 pq = floor(wp*uPX + 0.001), gq = floor(vec2(pq.x*0.5, pq.y));
    float gh = hash3(int(gq.x), int(gq.y) + int(uTime*3.0), uSeed+571);
    float glint = pow(max(dot(R, uSunL), 0.0), 700.0)*smoothstep(0.35, 0.85, wg.z)*step(0.55, gh)*(1.0 - uCloud*0.85);
    float mglint = pow(max(dot(R, uMoonL), 0.0), 900.0);
    float star = 0.0;
    if(uNight > 0.3){
      // estrelas refletidas: na noite de verdade são mais e piscam em brilhos diferentes
      vec2 sc = floor((wp + wn.xy*6.0)*uPX);
      float hs = hash3(int(sc.x), int(sc.y), uSeed+531);
      float thr = uStars > 0 ? 0.9982 : 0.9995;
      star = step(thr, hs)*(0.45 + 0.55*sin(uTime*3.0 + hs*80.0))*uNight*(1.0 - uCloud)*(uStars > 0 ? 0.6 + 0.8*fract(hs*911.0) : 1.0);
    }
    col = body*(1.0 - fres) + sky*fres + uSunCol*step(0.5, glint)*sh*1.6 + uMoonCol*step(0.62, mglint)*4.0 + vec3(0.8, 0.85, 1.0)*star*0.4 + ps;
    // faces da onda viradas para o sol clareiam, as de costas escurecem; swell no mar aberto
    vec2 sd = uSunL.xy + uMoonL.xy*0.3; sd = length(sd) > 0.01 ? normalize(sd) : vec2(0.0, -1.0);
    float facing = dot(-(g + rg*1.4), sd);
    col *= 1.0 + clamp(facing*1.1, -0.22, 0.3) + (uWaterQ >= 3 ? swellAt(wp)*0.085*open*(0.6 + 0.4*uWaveAmp) : 0.0);
    // luz atravessando a crista: verde-água contra o sol
    if(uOndas > 0){
      float crest = smoothstep(0.55, 0.95, wg.z)*open;
      col += vec3(0.02, 0.2, 0.16)*(sunIn + uMoonCol*0.3)*crest*(0.6 + 0.9*max(-facing, 0.0));
    }
    // fim da tarde: o sol baixo pinta o mar de dourado
    if(uCeu > 0){
      float dusk = smoothstep(-0.02, 0.06, uSunL.z)*(1.0 - smoothstep(0.1, 0.42, uSunL.z))*(1.0 - uCloud*0.7);
      float gq2 = hash3(int(gq.x), int(gq.y) + int(uTime*2.0), uSeed+572);
      float path = smoothstep(0.15, 0.6, facing)*step(0.9, gq2);
      col += uSunCol*vec3(1.0, 0.7, 0.35)*dusk*open*(0.035*max(facing, 0.0) + path*0.5);
    }
    // reflexo de barco, náufrago, árvores e pedras: forte na água calma e funda, quebrado pelas ondas
    if(uReflQ > 0){
      float calm = 1.0 - 0.75*smoothstep(0.8, 2.0, uWaveAmp);
      float wr = 0.5*calm*smoothstep(0.3, 2.2, depth)*(1.0 - 0.5*uRain);
      if(wr > 0.02){
        float rw;
        vec2 dist = -(g + rg*1.4)*vec2(0.55, 0.3)*(1.0 + 1.6*max(uWaveAmp - 0.8, 0.0));
        dist.x += sin(wp.y*0.9 + uTime*2.6)*0.03*(0.4 + uWaveAmp);
        vec3 rc = reflectObjects(sp, dist, 0.0, 96.0, rw);
        col = mix(col, rc*vec3(0.62, 0.72, 0.78), wr*rw*0.85);
      }
    }
    float foam = uWaterQ > 0 ? foamAt(wp, depth, swash, rg, wg.z*smoothstep(2.0, 8.0, depth)) : 0.0;
    if(uOndas > 0){
      float ff = foamField(wp);
      float lace = vnoise(wp/1.7 + vec2(uTime*0.12, 0.0), uSeed+556)*0.6 + vnoise(wp/0.8, uSeed+557)*0.4;
      foam = max(foam, smoothstep(0.16, 0.5, ff*(0.3 + 1.15*lace))*0.85);
    }
    if(T.z > 2.5) foam *= 0.6;   // praia de rocha escura: espuma mais discreta
    vec3 foamLit = vec3(0.86, 0.9, 0.93)*(uSunCol*sunUp*sh + uSkyCol*0.9 + uMoonCol*0.6 + pd + gi + vec3(0.6, 0.7, 1.0)*uFlash*1.5);
    col = mix(col, foamLit, foam);
  } else {
    vec2 shO = sp + vec2(0.0, offY);
    float h0 = sprite ? (hR - offY) : hR;
    vec3 P = vec3(sp.x, sp.y + offY*0.5, hR);
    // poça: o chão plano encharcado vira espelho (com anéis das gotas)
    float puddle = (uPuddle > 0 && !sprite && uWet > 0.3 && T.x > 0.7 && T.w < 0.01) ? puddleAt(wp, n) : 0.0;
    if(wet > 0.0){ alb *= 1.0 - wet*0.35; spec = max(spec, wet*0.1); gloss = max(gloss, wet*0.4); }
    float ndl = max(dot(n, uSunL), 0.0);
    float sh = 1.0;
    if(uSunSteps > 0 && ndl > 0.0 && dot(uSunCol, vec3(1.0)) > 0.01) sh = sunShadowQ(shO, h0 + 0.7, footR + 0.5, uSunL, uSunSteps);
    sh *= cl;
    float mdl = max(dot(n, uMoonL), 0.0);
    float msh = 1.0;
    if(uMoonSh > 0 && mdl > 0.0 && dot(uMoonCol, vec3(1.0)) > 0.01) msh = sunShadow(shO, h0 + 0.7, footR + 0.5, uMoonL, 16);
    float ao = uAO > 0 ? aoAt(sp, hR) : 1.0;
    vec3 amb = mix(uAmbGround, uSkyCol, n.z*0.5 + 0.5)*ao;
    vec3 pd = vec3(0.0), ps = vec3(0.0);
    lightsAt(P, shO, h0 + 1.0, n, spec, gloss, pd, ps, halo);
    vec3 Hs = normalize(uSunL + V);
    vec3 sspec = uSunCol*pow(max(dot(n, Hs), 0.0), mix(8.0, 120.0, gloss))*spec*sh*1.5;
    vec3 diffuse = uSunCol*ndl*sh + uMoonCol*mdl*msh*cl + amb + pd + gi*1.3 + vec3(0.6, 0.7, 1.0)*uFlash*2.0;
    col = alb*diffuse + sspec + ps;
    // luz de contorno: a borda virada para a luz acende e separa o corpo do fundo
    if(uRim > 0 && sprite && offY > 0.5){
      vec3 rimC = vec3(0.0);
      vec2 sdir = uSunL.xy; float sl = length(sdir);
      if(sl > 0.05 && dot(uSunCol, vec3(1.0)) > 0.02){
        vec2 q = sp + sdir/sl*(1.2/uPX);
        vec4 Aq = G(uAlb, q); float oq = G(uAux, q).r*255.0;
        float edge = (Aq.a < 0.955 || abs(oq - offY) > 2.5) ? 1.0 : 0.0;
        rimC += uSunCol*edge*sh*0.55*smoothstep(0.05, 0.4, sl);
      }
      for(int i=0;i<3;i++){
        if(i >= uNumLights) break;
        vec4 lp = uLPos[i];
        vec2 ld = lp.xy - uOrigin - P.xy; float dl = length(ld);
        if(dl < 9.0 || dl > lp.w) continue;
        vec2 q = sp + ld/dl*(1.2/uPX);
        vec4 Aq = G(uAlb, q); float oq = G(uAux, q).r*255.0;
        float edge = (Aq.a < 0.955 || abs(oq - offY) > 2.5) ? 1.0 : 0.0;
        float a0 = 1.0 - dl/lp.w;
        rimC += uLCol[i].rgb*edge*a0*a0*0.8;
      }
      col += mix(alb, vec3(1.0), 0.45)*rimC;
    }
    if(puddle > 0.01){
      vec2 rr = rainRings(wp)*uRain;
      vec3 pn = normalize(vec3(-rr, 1.0));
      vec3 R = reflect(-V, pn);
      vec3 refl = skyRefl(R, wp)*1.15 + vec3(0.7, 0.8, 1.0)*uFlash*2.0;
      if(uReflQ > 0){
        float rw; vec3 rc = reflectObjects(sp, -rr*0.6, hR, 48.0, rw);
        refl = mix(refl, rc, rw*0.85);
      }
      col = mix(col, col*0.42 + refl*0.2 + ps, puddle*0.8);   // poça vista de cima: escura, com o céu fraco por cima
    }
    // calor: lava, respiros e brasas fazem o ar tremer; areia das Dunas também ao meio-dia
    heat = clamp((em.r - em.b*1.5 - 0.3)*0.5, 0.0, 1.0);
    if(T.z < 0.5 && !sprite && T.x > 1.2) heat = max(heat, uHeatDunas*0.55);
  }
  col += em;
  float fogD = 0.0;
  if(uFog > 0.01 && uFogQ > 0){
    float f;
    if(uFogQ >= 2){
      // camadas que passam devagar em direções diferentes, mais forte perto da água
      float l1 = fbm(wp/170.0 + uWind*uTime*0.006, uSeed+541, 3);
      float l2 = fbm(wp/80.0 - vec2(uWind.y, -uWind.x)*uTime*0.004 + 31.0, uSeed+542, 3);
      f = uFog*(0.38 + 0.45*l1 + 0.32*l2);
      f *= 1.0 + uFogLow*(1.0 - smoothstep(0.0, 9.0, max(T.x, 0.0)));
    } else f = uFog*(0.55 + 0.45*fbm(wp/160.0 + uTime*0.01*uWind, uSeed+541, 3));
    fogD = clamp(f, 0.0, 0.62);
    vec3 fc = uSkyCol*0.5 + uHorizon*0.5;
    fc = mix(vec3(dot(fc, vec3(0.333))), fc, 0.45)*1.35 + uMoonCol*0.25 + uSunCol*0.08*max(uSunL.z, 0.0)*(1.0 - uStorm);
    col = mix(col, fc, fogD);
  }
  // o feixe das lanternas e do fogo aparece na neblina e na chuva
  col += halo*(fogD*0.55 + uRain*0.05);
  // raios de sol entre as nuvens e as copas, com poeira brilhando dentro
  if(uRaysK > 0.001){
    float r = texture(uRays, gl_FragCoord.xy/vec2(uRW, uRH)).r;
    vec2 dq = floor(wp*1.5 + vec2(uTime*0.35, -uTime*0.6));
    float mote = step(0.9975, hash3(int(dq.x), int(dq.y), uSeed+611))*(0.5 + 0.5*sin(uTime*2.0 + dq.x));
    col += uSunCol*r*uRaysK*(1.0 - 0.9*uStorm)*(fogD*0.3 + 0.003 + mote*(0.1 + fogD*0.6));
  }
  // nuvens baixas passando na frente da câmera (mais fracas no meio da tela, onde está o náufrago)
  if(uLowCloud > 0.001){
    float lc = lowCloudAt(wp);
    vec2 scr = sp - vec2(uRW, uRH)/uPX*0.5;
    lc *= 0.45 + 0.55*smoothstep(30.0, 150.0, length(scr*vec2(1.0, 1.4)));
    vec3 cc = uSunCol*max(uSunL.z, 0.12)*0.9 + uSkyCol*1.3 + uMoonCol*0.7 + uHorizon*0.2;
    cc *= 1.0 - 0.6*uStorm;
    col = mix(col, cc, clamp(lc, 0.0, 0.45));
  }
  o = vec4(col, heat);
}`;

// ---------- 6b. Raios de luz (1/4 da resolução): quanto do ar acima de cada ponto o sol alcança ----------
SH.raysFS = SH.head + GLSL_NOISE + SH.util + `
uniform sampler2D uNrm, uEm;
uniform vec2 uOrigin; uniform float uRW, uRH, uPX, uTime, uCloud;
uniform vec2 uQ; uniform vec3 uSunL; uniform vec2 uWind;
out vec4 o;
vec4 G(sampler2D t, vec2 sp){
  vec2 q = sp*uPX;
  ivec2 c = ivec2(int(floor(q.x)), int(uRH) - 1 - int(floor(q.y)));
  c = clamp(c, ivec2(0), ivec2(int(uRW) - 1, int(uRH) - 1));
  return texelFetch(t, c, 0);
}
float casterH(vec2 sp){ return max(decH(G(uNrm, sp).a), decH(G(uEm, sp).a)); }
float cloudAt(vec2 wp){ float n = fbm(wp/420.0 + uWind*uTime*0.0022, uSeed+501, 4); return 1.0 - uCloud*smoothstep(0.42, 0.68, n)*0.9; }
void main(){
  // centro deste texel em unidades do mundo (o buffer de 1/4 cobre a mesma área)
  vec2 sp = vec2(gl_FragCoord.x, uQ.y - gl_FragCoord.y)*(uRW/uPX/uQ.x);
  float l2 = length(uSunL.xy);
  if(uSunL.z < 0.02 || l2 < 0.001){ o = vec4(0.0); return; }
  vec2 dir = uSunL.xy/l2; float tanE = uSunL.z/l2;
  float lit = 0.0;
  for(int k=0;k<4;k++){
    float z = 3.0 + float(k)*7.0 + bayer4(gl_FragCoord.xy)*2.0;
    float vis = 1.0;
    for(int i=1;i<=12;i++){
      float t = float(i)*3.0;
      vec2 q = sp + dir*t;
      float rayH = z + t*tanE;
      if(rayH > 40.0) break;
      if(casterH(q) > rayH){ vis = 0.0; break; }
    }
    // luz entre as nuvens: o ar recebe sol onde a nuvem lá em cima tem um buraco
    vis *= cloudAt(uOrigin + sp + dir*(90.0 - z)/max(tanE, 0.2));
    lit += vis;
  }
  o = vec4(lit*0.25, 0.0, 0.0, 1.0);
}`;


// ---------- 7. Partículas (poeira, faíscas, respingos, chuva) ----------
SH.partVS = SH.head + `
layout(location=0) in vec2 aCorner;
layout(location=1) in vec4 iP;   // x, y, largura, altura
layout(location=2) in vec4 iC;   // cor (rgb em HDR) e alfa
uniform vec2 uOrigin; uniform vec2 uRes;
out vec4 vC;
void main(){
  vec2 w = iP.xy + (aCorner - 0.5)*iP.zw;
  vec2 sp = w - uOrigin;
  gl_Position = vec4(sp.x/uRes.x*2.0 - 1.0, 1.0 - sp.y/uRes.y*2.0, 0.0, 1.0);
  vC = iC;
}`;
SH.partFS = SH.head + `
in vec4 vC; out vec4 o;
void main(){ o = vC; }`;

// ---------- 8. Redução, desfoque e bloom ----------
SH.downFS = SH.head + `
uniform sampler2D uSrc; uniform vec2 uSrcSize; uniform float uScale; uniform float uThreshold; uniform float uMul;
out vec4 o;
void main(){
  vec2 base = floor(gl_FragCoord.xy)*uScale;
  vec3 acc = vec3(0.0); float n = 0.0;
  for(int y=0;y<8;y++) for(int x=0;x<8;x++){
    if(float(x) >= uScale || float(y) >= uScale) continue;
    vec2 p = base + vec2(float(x), float(y));
    if(p.x >= uSrcSize.x || p.y >= uSrcSize.y) continue;
    acc += texelFetch(uSrc, ivec2(p), 0).rgb; n += 1.0;
  }
  vec3 c = acc/max(n, 1.0)*uMul;
  if(uThreshold > 0.0){ float l = max(c.r, max(c.g, c.b)); c *= max(l - uThreshold, 0.0)/max(l, 0.0001); }
  o = vec4(c, 1.0);
}`;
SH.blurFS = SH.head + `
uniform sampler2D uSrc; uniform vec2 uDir; uniform vec2 uSize;
out vec4 o;
void main(){
  vec2 uv = gl_FragCoord.xy/uSize;
  vec2 st = uDir/uSize;
  vec3 c = texture(uSrc, uv).rgb*0.2270;
  c += texture(uSrc, uv + st*1.3846).rgb*0.3162; c += texture(uSrc, uv - st*1.3846).rgb*0.3162;
  c += texture(uSrc, uv + st*3.2308).rgb*0.0702; c += texture(uSrc, uv - st*3.2308).rgb*0.0702;
  o = vec4(c, 1.0);
}`;

// ---------- 9. Pós: calor, maquete, exposição, tom ACES, filtro, cor, brilho, daltonismo, grão ----------
SH.postFS = SH.head + GLSL_NOISE + SH.util + `
uniform sampler2D uLit, uBloomA, uBloomB, uBlur;
uniform float uRW, uRH, uExposure, uSat, uVignette, uBloomK, uPX, uTime;
uniform vec3 uGrade;
uniform vec2 uOrigin;
uniform float uHeatK, uTilt, uFocusY, uColorAmt, uContrast, uGamma, uGrain, uDaltK, uDeathK, uCalib;
uniform int uFilter, uDalt;
uniform mat3 uDaltM;
out vec4 o;
vec3 aces(vec3 x){ return clamp((x*(2.51*x + 0.03))/(x*(2.43*x + 0.59) + 0.14), 0.0, 1.0); }
// filtros de cor: mudam o clima da imagem inteira sem mexer no jogo
vec3 filmic(vec3 c, int f){
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  if(f == 1){   // filme: sombras levemente azuladas, altas luzes quentes, curva em S suave
    c = mix(c, c*c*(3.0 - 2.0*c), 0.3);
    c += vec3(-0.018, 0.006, 0.028)*(1.0 - l) + vec3(0.03, 0.01, -0.025)*l;
    c = mix(vec3(l), c, 0.9);
  } else if(f == 2) c *= vec3(1.08, 1.0, 0.86);
  else if(f == 3) c *= vec3(0.9, 0.99, 1.1);
  else if(f == 4){ c = mix(c, vec3(l), 0.38)*0.88 + 0.055; }
  else if(f == 5){ c = vec3(l*1.04); }   // preto e branco (só no modo foto)
  return c;
}
void main(){
  ivec2 c = ivec2(gl_FragCoord.xy);
  vec2 uv = gl_FragCoord.xy/vec2(uRW, uRH);
  vec3 col;
  if(uCalib > 0.5){
    // calibrar o brilho: três desenhos quase pretos (valores já na cor da tela: 10%, 3,5% e 1,2%);
    // com o brilho certo o do meio quase some e o da direita some
    vec2 p = (gl_FragCoord.xy - vec2(uRW, uRH)*0.5)/uPX;
    float v = 0.0;
    for(int i=0;i<3;i++){
      vec2 q = p - vec2(float(i - 1)*100.0, 6.0);
      float d = length(q);
      float ring = step(15.0, d)*(1.0 - step(26.0, d));          // anel
      float dia = 1.0 - step(8.0, abs(q.x) + abs(q.y));         // losango no meio
      v = max(v, max(ring, dia)*(i == 0 ? 0.10 : (i == 1 ? 0.035 : 0.012)));
    }
    col = vec3(pow(v, 2.2));   // a conversão para a tela logo abaixo devolve o valor exato
  } else {
    // ar quente: a imagem treme sobre lava, respiros, brasas e areia ao meio-dia
    vec2 tc = gl_FragCoord.xy;
    if(uHeatK > 0.0){
      float ht = (texelFetch(uLit, c, 0).a + texelFetch(uLit, c + ivec2(0, int(3.0*uPX)), 0).a + texelFetch(uLit, c - ivec2(0, int(3.0*uPX)), 0).a)/3.0;
      if(ht > 0.01){
        vec2 wp = uOrigin + vec2(gl_FragCoord.x, uRH - gl_FragCoord.y)/uPX;
        float w = vnoise(vec2(wp.x*0.35, wp.y*0.5 + uTime*2.2), uSeed+701) - 0.5;
        tc.x += w*ht*uHeatK*2.2*uPX;
        tc.y += (vnoise(vec2(wp.x*0.4 + 7.0, wp.y*0.3 + uTime*1.7), uSeed+702) - 0.5)*ht*uHeatK*1.2*uPX;
      }
    }
    col = texelFetch(uLit, ivec2(clamp(tc, vec2(0.0), vec2(uRW - 1.0, uRH - 1.0))), 0).rgb;
    // efeito maquete (HD-2D): desfoque leve no topo e no pé da tela
    if(uTilt > 0.0){
      float k = smoothstep(0.2, 0.5, abs(uv.y - uFocusY))*uTilt;
      col = mix(col, texture(uBlur, uv).rgb, k);
    }
    col += (texture(uBloomA, uv).rgb*0.55 + texture(uBloomB, uv).rgb*0.85)*uBloomK;
    col *= uExposure*uGrade;
    col = aces(col);
    col = filmic(col, uFilter);
    float l = dot(col, vec3(0.299, 0.587, 0.114));
    col = mix(vec3(l), col, uSat*uColorAmt);
    col = mix(col, vec3(l)*vec3(1.0, 0.98, 0.95), uDeathK);   // morte: a cor some
    vec2 vp = (gl_FragCoord.xy - vec2(uRW, uRH)*0.5)/vec2(uRW - 64.0*uPX, uRH - 64.0*uPX);
    col *= 1.0 - uVignette*smoothstep(0.35, 0.85, length(vp*vec2(1.0, 0.8)));
  }
  col = pow(max(col, 0.0), vec3(1.0/2.2));
  // contraste e brilho na cor que vai para a tela (o brilho mexe mais nos escuros)
  col = max((col - 0.5)*uContrast + 0.5, 0.0);
  col = pow(col, vec3(uGamma));
  // modo daltônico: a diferença que o olho não separa vai para cores que ele separa
  if(uDalt > 0) col = mix(col, clamp(uDaltM*col, 0.0, 1.0), uDaltK);
  if(uGrain > 0.0 && uCalib < 0.5){
    vec2 gq = floor(gl_FragCoord.xy/max(1.0, uPX*0.5));
    col += (hash3(int(gq.x), int(gq.y), int(uTime*24.0)) - 0.5)*uGrain*0.09;
  }
  col += (bayer4(gl_FragCoord.xy) - 0.5)/255.0*1.5;
  o = vec4(col, 1.0);
}`;

// ---------- 10. Ampliação final para a tela (pixel inteiro, câmera suave, aproximação na morte) ----------
SH.blitFS = SH.head + `
uniform sampler2D uFinal; uniform vec2 uCanvas; uniform float uScale; uniform vec2 uOffset; uniform vec2 uFrac;
uniform vec2 uView; uniform float uMargin; uniform vec2 uTex;
uniform float uZoom; uniform vec2 uZoomC;
out vec4 o;
void main(){
  vec2 fc = vec2(gl_FragCoord.x, uCanvas.y - gl_FragCoord.y);
  vec2 ip = (fc - uOffset)/uScale;
  if(ip.x < 0.0 || ip.y < 0.0 || ip.x >= uView.x || ip.y >= uView.y){ o = vec4(0.0, 0.0, 0.0, 1.0); return; }
  float sc = uScale;
  if(uZoom > 1.0001){ ip = uZoomC + (ip - uZoomC)/uZoom; sc = uScale*uZoom; }
  vec2 bp = ip + vec2(uMargin) + uFrac;
  vec2 tf = floor(bp), f = bp - tf - 0.5;
  float rr = max(0.0, 0.5 - 0.5/sc);
  vec2 tp = tf + (f - clamp(f, -rr, rr))*sc + 0.5;
  o = texture(uFinal, vec2(tp.x, uTex.y - tp.y)/uTex);
}`;

