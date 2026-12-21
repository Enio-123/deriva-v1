// ============================================================
// RENDERIZADOR
// Recebe um "quadro" do jogo (câmera, sprites, luzes, partículas,
// clima) e desenha tudo na resolução interna, depois amplia.
// ============================================================
const SPRITE_STRIDE = 28, CASTER_STRIDE = 8, PART_STRIDE = 8, DECAL_STRIDE = 8;
const MAX_SPRITES = 3000, MAX_CASTERS = 600, MAX_PARTS = 6000, MAX_DECALS = 240;

const IDENTITY3 = new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1]);
// Modo daltônico (método de Fidaner e Viénot): simula como o olho vê, pega o que se perdeu e joga
// nos canais que ele separa. Tudo vira uma matriz 3x3 só. tipo: 1 protanopia, 2 deuteranopia, 3 tritanopia.
function daltMatrix(type) {
  const mul = (A, B) => { const C = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { let v = 0; for (let k = 0; k < 3; k++) v += A[i * 3 + k] * B[k * 3 + j]; C.push(v); } return C; };
  const RGB2LMS = [17.8824, 43.5161, 4.11935, 3.45565, 27.1554, 3.86714, 0.0299566, 0.184309, 1.46709];
  const LMS2RGB = [0.0809444479, -0.130504409, 0.116721066, -0.0102485335, 0.0540193266, -0.113614708, -0.000365296938, -0.00412161469, 0.693511405];
  const SIM = {
    1: [0, 2.02344, -2.52581, 0, 1, 0, 0, 0, 1],
    2: [1, 0, 0, 0.494207, 0, 1.24827, 0, 0, 1],
    3: [1, 0, 0, 0, 1, 0, -0.395913, 0.801109, 0],
  }[type];
  const S = mul(LMS2RGB, mul(SIM, RGB2LMS));
  const ERR = [0, 0, 0, 0.7, 1, 0, 0.7, 0, 1];
  const IminusS = [1, 0, 0, 0, 1, 0, 0, 0, 1].map((v, i) => v - S[i]);
  const E = mul(ERR, IminusS);
  return [1, 0, 0, 0, 1, 0, 0, 0, 1].map((v, i) => v + E[i]);   // linhas (R, G, B)
}
const _daltCache = {};
function daltMatrixGL(type) {
  if (_daltCache[type]) return _daltCache[type];
  const M = daltMatrix(type);
  // GLSL lê por colunas
  return (_daltCache[type] = new Float32Array([M[0], M[3], M[6], M[1], M[4], M[7], M[2], M[5], M[8]]));
}

const Renderer = {
  canvas: null, gl: null,
  scale: 1, offset: [0, 0], cw: 1, ch: 1, frac: [0, 0], origin: [0, 0],
  simOrigin: null, simPing: 0,
  env: null,

  // manda para a placa só as linhas do atlas que mudaram (troca de visual do náufrago)
  uploadAtlasRows(y0, y1) {
    const gl = this.gl, S = this.atlasSize, h = Math.min(this.atlasH, y1) - y0;
    if (h <= 0) return;
    const off = y0 * S * 4, len = h * S * 4;
    for (const [t, src] of [[this.tAtlasA, Sprites.A], [this.tAtlasN, Sprites.N], [this.tAtlasE, Sprites.E]]) {
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y0, S, h, gl.RGBA, gl.UNSIGNED_BYTE, src.subarray(off, off + len));
    }
  },
  init(canvas, atlas) {
    this.canvas = canvas;
    const gl = this.gl = GLU.init(canvas);
    const P = (fs, name, vs) => GLU.program(vs || SH.fullVS, fs, name);
    this.pTerrain = P(SH.terrainFS, 'terreno');
    this.pGbuf = P(SH.gbufFS, 'gbuffer');
    this.pSprite = P(SH.spriteFS, 'sprite', SH.spriteVS);
    this.pDecal = P(SH.decalFS, 'marcas', SH.decalVS);
    this.pCaster = P(SH.casterFS, 'sombra', SH.casterVS);
    this.pSim = P(SH.simFS, 'agua');
    this.pLight = P(SH.lightFS, 'luz');
    this.pRays = P(SH.raysFS, 'raios');
    this.pPart = P(SH.partFS, 'particula', SH.partVS);
    this.pDown = P(SH.downFS, 'reduz');
    this.pBlur = P(SH.blurFS, 'desfoque');
    this.pPost = P(SH.postFS, 'pos');
    this.pBlit = P(SH.blitFS, 'tela');

    const L = gl.LINEAR, Nn = gl.NEAREST;
    // buffers do mundo em pixels de verdade (PX pixels por unidade: 1088x668 em 960x540)
    this.tTerr = GLU.rgba16f(PW, PH, Nn);
    this.fTerr = GLU.fbo([this.tTerr]);
    this.tAlb = GLU.rgba8(PW, PH); this.tNrm = GLU.rgba8(PW, PH); this.tEm = GLU.rgba8(PW, PH); this.tAux = GLU.rgba8(PW, PH);
    this.fG = GLU.fbo([this.tAlb, this.tNrm, this.tEm, this.tAux]);
    this.tSim = [GLU.rgba16f(256, 256, L), GLU.rgba16f(256, 256, L)];
    this.fSim = [GLU.fbo([this.tSim[0]]), GLU.fbo([this.tSim[1]])];
    // brilho espalhado e bloom medidos no mundo (o mesmo alcance em qualquer densidade)
    const qw = Math.ceil(RW / 4), qh = Math.ceil(RH / 4), hw = Math.ceil(RW / 2), hh = Math.ceil(RH / 2);
    this.q = [qw, qh]; this.hsz = [hw, hh];
    this.tEmQ = [GLU.rgba16f(qw, qh, L), GLU.rgba16f(qw, qh, L)];
    this.fEmQ = [GLU.fbo([this.tEmQ[0]]), GLU.fbo([this.tEmQ[1]])];
    this.tLit = GLU.rgba16f(PW, PH, Nn);
    this.fLit = GLU.fbo([this.tLit]);
    this.tBH = [GLU.rgba16f(hw, hh, L), GLU.rgba16f(hw, hh, L)];
    this.fBH = [GLU.fbo([this.tBH[0]]), GLU.fbo([this.tBH[1]])];
    this.tBQ = [GLU.rgba16f(qw, qh, L), GLU.rgba16f(qw, qh, L)];
    this.fBQ = [GLU.fbo([this.tBQ[0]]), GLU.fbo([this.tBQ[1]])];
    this.tFinal = GLU.rgba8(PW, PH, L);
    this.fFinal = GLU.fbo([this.tFinal]);
    // raios de luz (1/4) e a cópia desfocada da imagem para o efeito maquete (1/2)
    this.tRays = [GLU.rgba16f(qw, qh, L), GLU.rgba16f(qw, qh, L)];
    this.fRays = [GLU.fbo([this.tRays[0]]), GLU.fbo([this.tRays[1]])];
    this.tTilt = [GLU.rgba16f(hw, hh, L), GLU.rgba16f(hw, hh, L)];
    this.fTilt = [GLU.fbo([this.tTilt[0]]), GLU.fbo([this.tTilt[1]])];
    for (const f of this.fSim) { gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    // atlas de sprites (cor, normal+altura, emissão)
    this.atlasSize = atlas.size; this.atlasH = atlas.h || atlas.size;
    this.tAtlasA = GLU.rgba8(atlas.size, this.atlasH, Nn, atlas.a);
    this.tAtlasN = GLU.rgba8(atlas.size, this.atlasH, Nn, atlas.n);
    this.tAtlasE = GLU.rgba8(atlas.size, this.atlasH, Nn, atlas.e);

    // geometria instanciada
    const quad = new Float32Array([0, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1, 1]);
    this.quadBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuf);
    gl.bufferData(gl.ARRAY_BUFFER, quad, gl.STATIC_DRAW);
    const mkVao = (stride, nAttr, max) => {
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuf);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 8, 0);
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, max * stride * 4, gl.DYNAMIC_DRAW);
      for (let i = 0; i < nAttr; i++) {
        gl.enableVertexAttribArray(1 + i);
        gl.vertexAttribPointer(1 + i, 4, gl.FLOAT, false, stride * 4, i * 16);
        gl.vertexAttribDivisor(1 + i, 1);
      }
      gl.bindVertexArray(null);
      return { vao, buf, data: new Float32Array(max * stride), max, stride };
    };
    this.iSprite = mkVao(SPRITE_STRIDE, 7, MAX_SPRITES);
    this.iCaster = mkVao(CASTER_STRIDE, 2, MAX_CASTERS);
    this.iPart = mkVao(PART_STRIDE, 2, MAX_PARTS);
    this.iDecal = mkVao(DECAL_STRIDE, 2, MAX_DECALS);
    this.resize();
  },

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const cw = Math.max(1, Math.floor(window.innerWidth * dpr));
    const ch = Math.max(1, Math.floor(window.innerHeight * dpr));
    this.canvas.width = cw; this.canvas.height = ch;
    this.cw = cw; this.ch = ch; this.dpr = dpr;
    // scale = pixels da tela por pixel interno. Automática: inteira quando ela enche quase tudo,
    // senão preenche a janela (a ampliação "sharp bilinear" mantém os pixels iguais)
    const vw = VIEW_W * PX, vh = VIEW_H * PX;
    const fit = Math.min(cw / vw, ch / vh), fi = Math.floor(fit);
    let s;
    if (Settings.data.scale === 'auto') s = fi >= 1 && fi / fit >= 0.86 ? fi : fit;
    else s = Math.min(+Settings.data.scale, Math.max(1, fi));
    if (s > fit) s = fit;
    this.scale = s;
    this.offset = [Math.floor((cw - vw * s) / 2), Math.floor((ch - vh * s) / 2)];
  },

  // tela (px do navegador) -> coordenadas da vista 480x270 (unidades do mundo)
  clientToView(cx, cy) {
    const k = this.scale * PX;
    return [(cx * this.dpr - this.offset[0]) / k, (cy * this.dpr - this.offset[1]) / k];
  },

  computeEnv(tod, weather, opt) {
    const deg = Math.PI / 180;
    const k = (tod - 0.25) / 0.5;
    const se = Math.sin(Math.PI * k) * 72 * deg;
    const sunL = [Math.cos(se) * Math.cos(Math.PI * k), -Math.cos(se) * Math.sin(Math.PI * k), Math.sin(se)];
    const sinE = Math.sin(se);
    let km = (tod < 0.25 ? tod + 1 : tod) - 0.75; km /= 0.5;
    const me = Math.sin(Math.PI * km) * 55 * deg;
    const moonL = [Math.cos(me) * Math.cos(Math.PI * km + 0.6), -Math.cos(me) * Math.sin(Math.PI * km + 0.6), Math.sin(me)];
    const cloud = weather.cloud, storm = weather.storm, rain = weather.rain;
    const si = smoothstep(-0.04, 0.18, sinE);
    const warm = smoothstep(0.0, 0.55, sinE);
    const sunI = 1.75 * si * (1 - 0.5 * cloud) * (1 - 0.55 * storm);
    const sunCol = [1.0 * sunI, (0.42 + 0.51 * warm) * sunI, (0.18 + 0.64 * warm) * sunI];
    const night = 1 - smoothstep(-0.12, 0.1, sinE);
    const mi = smoothstep(-0.02, 0.2, Math.sin(me)) * night * (1 - 0.6 * cloud) * (opt && opt.moon != null ? opt.moon : 1);
    const moonCol = [0.32 * 0.42 * mi, 0.42 * 0.42 * mi, 0.72 * 0.42 * mi];
    const day = smoothstep(0.05, 0.45, sinE), dusk = (1 - day) * (1 - night);
    const mix3 = (a, b, c) => [0, 1, 2].map(i => a[i] * day + b[i] * dusk + c[i] * night);
    let sky = mix3([0.40, 0.52, 0.70].map(v => v * 0.55), [0.55, 0.36, 0.42].map(v => v * 0.42), [0.03, 0.045, 0.09]);
    let hor = mix3([0.78, 0.87, 0.96], [1.0, 0.55, 0.3], [0.05, 0.07, 0.14]);
    // noite de verdade: o escuro longe da lanterna é mais fundo (e mais ainda na lua nova)
    const nk = opt && opt.deep ? 0.5 + 0.35 * (opt.moon != null ? opt.moon : 1) : 1;
    let amb = mix3([0.30, 0.25, 0.20].map(v => v * 0.35), [0.3, 0.2, 0.2].map(v => v * 0.25), [0.012 * nk, 0.014 * nk, 0.025 * nk]);
    const grey = cloud * 0.6 + storm * 0.4;
    const toGrey = (c, f) => { const l = (c[0] + c[1] + c[2]) / 3; return c.map(v => (v * (1 - f) + l * f) * (1 - storm * 0.5)); };
    sky = toGrey(sky, grey); hor = toGrey(hor, grey); amb = toGrey(amb, grey * 0.5);
    const exposure = 0.82 * day + 1.05 * dusk + 1.22 * night;
    const grade = mix3([1, 1, 1], [1.06, 0.96, 0.9], [0.85, 0.95, 1.12]);
    return {
      sunL, sunCol, moonL, moonCol, sky, hor, amb, night, exposure, grade,
      sat: 1.05 - storm * 0.25 - night * 0.15,
    };
  },

  render(F) {
    const gl = this.gl;
    // origem presa à grade de pixels (1/PX unidade); o resto vira deslocamento suave na tela,
    // arredondado para pixels da tela (em escala inteira os pixels nunca borram)
    const cix = Math.floor(F.cam.x * PX) / PX, ciy = Math.floor(F.cam.y * PX) / PX;
    const sc = Math.max(1, this.scale);
    this.frac = [Math.floor((F.cam.x - cix) * PX * sc) / sc, Math.floor((F.cam.y - ciy) * PX * sc) / sc];
    const ox = cix - RW / 2, oy = ciy - RH / 2;
    this.origin = [ox, oy];
    const env = this.env = F.env.computed || this.computeEnv(F.env.tod, F.env.weather);
    const W = F.env.weather;
    const wind = F.env.wind;
    const wl = Math.hypot(wind.x, wind.y) || 1;
    const windDir = [wind.x / wl, wind.y / wl];
    const time = F.time;
    const seed = WORLD_SEED | 0;
    const gx = F.gfx || Renderer.defaultGfx();

    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);

    // 1. terreno
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fTerr);
    gl.viewport(0, 0, PW, PH);
    let p = this.pTerrain; gl.useProgram(p.p);
    gl.uniform1i(p.u.uSeed, seed); gl.uniform2f(p.u.uOrigin, ox, oy); gl.uniform1f(p.u.uRH, PH); gl.uniform1f(p.u.uPX, PX);
    if (p.u.uTide) gl.uniform1f(p.u.uTide, TIDE_H);
    GLU.fullscreen();

    // 2. ondulações da água: um passo de simulação por passo da lógica (até 3 por quadro)
    const simCam = F.simCam || F.cam;
    const so = [Math.floor((simCam.x - 256) / 2) * 2, Math.floor((simCam.y - 256) / 2) * 2];
    let shift = [0, 0];
    if (this.simOrigin) shift = [(so[0] - this.simOrigin[0]) / 2, (so[1] - this.simOrigin[1]) / 2];
    if (Math.abs(shift[0]) > 200 || Math.abs(shift[1]) > 200) shift = [999, 999];
    this.simOrigin = so;
    const simSteps = F.simSteps == null ? 1 : Math.min(3, F.simSteps);
    const simIters = Math.max(simSteps, (shift[0] || shift[1]) ? 1 : 0);
    if (simIters > 0) {
      p = this.pSim; gl.useProgram(p.p);
      gl.viewport(0, 0, 256, 256);
      gl.uniform2f(p.u.uSimOrigin, so[0], so[1]);
      gl.uniform2f(p.u.uOrigin, ox, oy);
      gl.uniform1f(p.u.uRW, PW); gl.uniform1f(p.u.uRH, PH); gl.uniform1f(p.u.uPX, PX);
      gl.uniform1f(p.u.uDamp, 0.986);
      gl.uniform1f(p.u.uFoamK, gx.ondas ? 1 : 0);
      const spl = F.splats || [];
      const ns = Math.min(32, spl.length);
      const sa = this._splatBuf || (this._splatBuf = new Float32Array(128));
      for (let i = 0; i < ns; i++) { const s = spl[i]; sa[i * 4] = s.x; sa[i * 4 + 1] = s.y; sa[i * 4 + 2] = s.r; sa[i * 4 + 3] = s.s; }
      gl.uniform4fv(p.u.uSplats, sa);
      for (let it = 0; it < simIters; it++) {
        const src = this.simPing, dst = 1 - src;
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.fSim[dst]);
        GLU.bindTex(0, this.tSim[src]); gl.uniform1i(p.u.uState, 0);
        GLU.bindTex(1, this.tTerr); gl.uniform1i(p.u.uTerr, 1);
        gl.uniform2f(p.u.uShift, it === 0 ? shift[0] : 0, it === 0 ? shift[1] : 0);
        gl.uniform1i(p.u.uNumSplats, it === 0 ? ns : 0);
        GLU.fullscreen();
        this.simPing = dst;
      }
    }

    // 3. G-buffer do terreno
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fG);
    gl.drawBuffers(this.fG.bufs);
    gl.viewport(0, 0, PW, PH);
    p = this.pGbuf; gl.useProgram(p.p);
    GLU.bindTex(0, this.tTerr); gl.uniform1i(p.u.uTerr, 0);
    gl.uniform1i(p.u.uSeed, seed);
    gl.uniform2f(p.u.uOrigin, ox, oy); gl.uniform1f(p.u.uRW, PW); gl.uniform1f(p.u.uRH, PH); gl.uniform1f(p.u.uPX, PX);
    gl.uniform1f(p.u.uTime, time); gl.uniform1f(p.u.uNight, env.night);
    gl.uniform2f(p.u.uWindDir, windDir[0], windDir[1]);
    gl.uniform1i(p.u.uDetail, gx.detail ? 1 : 0);
    const dist = gx.plants && F.disturb ? F.disturb : [];
    const nd = Math.min(8, dist.length), da = this._distBuf || (this._distBuf = new Float32Array(32));
    da.fill(0);
    for (let i = 0; i < nd; i++) { const q = dist[i]; da[i * 4] = q.x; da[i * 4 + 1] = q.y; da[i * 4 + 2] = q.r; da[i * 4 + 3] = q.s; }
    gl.uniform1i(p.u.uNumDist, nd); gl.uniform4fv(p.u.uDist, da);
    gl.uniform1f(p.u.uWindK, gx.plants ? clamp(wl / 25, 0.3, 2.2) * (1 + W.storm) : 0);
    GLU.fullscreen();

    // 3b. marcas no chão (pegadas, alvo do clique)
    const decals = F.decals;
    if (decals && decals.length) {
      const n = Math.min(decals.length, MAX_DECALS), d = this.iDecal.data;
      for (let i = 0; i < n; i++) {
        const q = decals[i], o = i * DECAL_STRIDE;
        d[o] = q.x; d[o + 1] = q.y; d[o + 2] = q.ang; d[o + 3] = q.a;
        d[o + 4] = q.side || 1; d[o + 5] = q.kind || 0; d[o + 6] = q.size || 1; d[o + 7] = 0;
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, this.iDecal.buf);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, d, 0, n * DECAL_STRIDE);
      p = this.pDecal; gl.useProgram(p.p);
      gl.uniform2f(p.u.uOrigin, ox, oy); gl.uniform2f(p.u.uRes, RW, RH);
      GLU.bindTex(0, this.tTerr); gl.uniform1i(p.u.uTerr, 0);
      gl.bindVertexArray(this.iDecal.vao);
      gl.enable(gl.BLEND);
      // cor: multiplica (a areia afundada fica mais escura) sem mexer no alfa, que guarda água e sprite
      gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.NONE, gl.NONE, gl.NONE]);
      gl.blendFuncSeparate(gl.DST_COLOR, gl.ZERO, gl.ZERO, gl.ONE);
      gl.uniform1i(p.u.uPass, 0); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, n);
      // relevo: a borda da pegada inclina a normal (só x e y; altura e sombra ficam)
      gl.drawBuffers([gl.NONE, gl.COLOR_ATTACHMENT1, gl.NONE, gl.NONE]);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.colorMask(true, true, false, false);
      gl.uniform1i(p.u.uPass, 1); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, n);
      gl.colorMask(true, true, true, true);
      // brilho fraco do alvo do clique
      gl.drawBuffers([gl.NONE, gl.NONE, gl.COLOR_ATTACHMENT2, gl.NONE]);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.uniform1i(p.u.uPass, 2); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, n);
      gl.disable(gl.BLEND);
      gl.drawBuffers(this.fG.bufs);
    }

    // 4. sprites
    const sprites = F.sprites;
    const nsp = Math.min(sprites.length, MAX_SPRITES);
    if (nsp > 0) {
      const d = this.iSprite.data, iK = 1 / Sprites.K;
      for (let i = 0; i < nsp; i++) {
        const s = sprites[i], df = s.def, o = i * SPRITE_STRIDE;
        // tamanho no mundo = pixels do atlas / densidade dos sprites
        d[o] = s.x; d[o + 1] = s.y; d[o + 2] = df.w * iK; d[o + 3] = df.h * iK;
        d[o + 4] = df.x; d[o + 5] = df.y; d[o + 6] = df.w; d[o + 7] = df.h;
        // espelhado: o ponto do pé também espelha (quadros do náufrago não são centrados, ex.: caindo)
        d[o + 8] = s.rot || 0; d[o + 9] = (s.flip && df.mp) ? 1 - df.px : df.px; d[o + 10] = df.py; d[o + 11] = s.flip ? -1 : 1;
        d[o + 12] = s.z || 0; d[o + 13] = s.under ? 2 : df.flat ? 1 : 0; d[o + 14] = df.foot || 0; d[o + 15] = s.alpha == null ? 1 : s.alpha;
        const t = s.tint;
        d[o + 16] = t ? t[0] : 1; d[o + 17] = t ? t[1] : 1; d[o + 18] = t ? t[2] : 1; d[o + 19] = s.flash || 0;
        d[o + 20] = s.emissive == null ? 1 : s.emissive; d[o + 21] = s.canopy ? 1 : 0; d[o + 22] = s.sub || 0; d[o + 23] = s.ground || 0;
        d[o + 24] = s.wet || 0; d[o + 25] = s.dirt || 0; d[o + 26] = s.dirtType || 0; d[o + 27] = s.wetLow || 0;
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, this.iSprite.buf);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, d, 0, nsp * SPRITE_STRIDE);
      p = this.pSprite; gl.useProgram(p.p);
      gl.uniform2f(p.u.uOrigin, ox, oy); gl.uniform2f(p.u.uRes, RW, RH); gl.uniform2f(p.u.uAtlas, this.atlasSize, this.atlasH);
      gl.uniform2f(p.u.uFocus, F.focus.x, F.focus.y);
      GLU.bindTex(0, this.tAtlasA); gl.uniform1i(p.u.uAtlasA, 0);
      GLU.bindTex(1, this.tAtlasN); gl.uniform1i(p.u.uAtlasN, 1);
      GLU.bindTex(2, this.tAtlasE); gl.uniform1i(p.u.uAtlasE, 2);
      GLU.bindTex(3, this.tTerr); gl.uniform1i(p.u.uTerr, 3);
      gl.uniform1f(p.u.uCasterOnly, 0);
      gl.bindVertexArray(this.iSprite.vao);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, nsp);
      // copas: a altura delas continua projetando sombra mesmo quando somem perto do jogador
      const c0 = F.canopyFrom || 0, c1 = Math.min(F.canopyTo || 0, nsp);
      if (c1 > c0) {
        gl.bindBuffer(gl.ARRAY_BUFFER, this.iSprite.buf);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, d, c0 * SPRITE_STRIDE, (c1 - c0) * SPRITE_STRIDE);
        gl.drawBuffers([gl.NONE, gl.NONE, gl.COLOR_ATTACHMENT2, gl.NONE]);
        gl.enable(gl.BLEND); gl.blendEquation(gl.MAX); gl.blendFunc(gl.ONE, gl.ONE);
        gl.colorMask(false, false, false, true);
        gl.uniform1f(p.u.uCasterOnly, 1);
        gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, c1 - c0);
        gl.colorMask(true, true, true, true);
        gl.blendEquation(gl.FUNC_ADD);
        gl.disable(gl.BLEND);
        gl.drawBuffers(this.fG.bufs);
      }
      gl.bindVertexArray(null);
    }

    // 5. colunas de sombra de quem está em pé
    const casters = F.casters;
    const nc = Math.min(casters.length, MAX_CASTERS);
    if (nc > 0) {
      const d = this.iCaster.data;
      for (let i = 0; i < nc; i++) {
        const c = casters[i], o = i * CASTER_STRIDE;
        d[o] = c.x; d[o + 1] = c.y; d[o + 2] = c.rx; d[o + 3] = c.ry;
        d[o + 4] = c.rot || 0; d[o + 5] = c.ground || 0; d[o + 6] = c.h; d[o + 7] = 0;
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, this.iCaster.buf);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, d, 0, nc * CASTER_STRIDE);
      gl.drawBuffers([gl.NONE, gl.COLOR_ATTACHMENT1, gl.NONE, gl.NONE]);
      gl.enable(gl.BLEND); gl.blendEquation(gl.MAX); gl.blendFunc(gl.ONE, gl.ONE);
      gl.colorMask(false, false, false, true);
      p = this.pCaster; gl.useProgram(p.p);
      gl.uniform2f(p.u.uOrigin, ox, oy); gl.uniform2f(p.u.uRes, RW, RH);
      gl.bindVertexArray(this.iCaster.vao);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, nc);
      gl.bindVertexArray(null);
      gl.colorMask(true, true, true, true);
      gl.blendEquation(gl.FUNC_ADD);
      gl.disable(gl.BLEND);
      gl.drawBuffers(this.fG.bufs);
    }

    // 6. emissão espalhada (luz da lava e dos cristais nas superfícies próximas)
    const [qw, qh] = this.q;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fEmQ[0]);
    gl.viewport(0, 0, qw, qh);
    p = this.pDown; gl.useProgram(p.p);
    GLU.bindTex(0, this.tEm); gl.uniform1i(p.u.uSrc, 0);
    gl.uniform2f(p.u.uSrcSize, PW, PH); gl.uniform1f(p.u.uScale, 4 * PX); gl.uniform1f(p.u.uThreshold, 0); gl.uniform1f(p.u.uMul, 1);
    GLU.fullscreen();
    this.blur(this.tEmQ, this.fEmQ, qw, qh, 3, 1.6);

    if (!gx.gi) { gl.bindFramebuffer(gl.FRAMEBUFFER, this.fEmQ[0]); gl.viewport(0, 0, qw, qh); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }

    // 6b. raios de luz: quanto do ar o sol alcança entre copas e nuvens
    const raysOn = gx.raysK > 0 && env.sunL[2] > 0.02;
    if (raysOn) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fRays[0]);
      gl.viewport(0, 0, qw, qh);
      p = this.pRays; gl.useProgram(p.p);
      GLU.bindTex(0, this.tNrm); gl.uniform1i(p.u.uNrm, 0);
      GLU.bindTex(1, this.tEm); gl.uniform1i(p.u.uEm, 1);
      gl.uniform1i(p.u.uSeed, seed);
      gl.uniform2f(p.u.uOrigin, ox, oy); gl.uniform1f(p.u.uRW, PW); gl.uniform1f(p.u.uRH, PH); gl.uniform1f(p.u.uPX, PX);
      gl.uniform1f(p.u.uTime, time); gl.uniform1f(p.u.uCloud, W.cloud);
      gl.uniform2f(p.u.uQ, qw, qh); gl.uniform3fv(p.u.uSunL, env.sunL); gl.uniform2f(p.u.uWind, wind.x, wind.y);
      GLU.fullscreen();
      this.blur(this.tRays, this.fRays, qw, qh, 1, 1.2);
    }

    // 7. luz
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fLit);
    gl.viewport(0, 0, PW, PH);
    p = this.pLight; gl.useProgram(p.p);
    const texs = [this.tAlb, this.tNrm, this.tEm, this.tAux, this.tTerr, this.tSim[this.simPing], this.tEmQ[0], this.tRays[0]];
    const names = ['uAlb', 'uNrm', 'uEm', 'uAux', 'uTerr', 'uRipple', 'uEmBlur', 'uRays'];
    texs.forEach((t, i) => { GLU.bindTex(i, t); gl.uniform1i(p.u[names[i]], i); });
    gl.uniform1i(p.u.uSeed, seed);
    gl.uniform2f(p.u.uOrigin, ox, oy); gl.uniform1f(p.u.uRW, PW); gl.uniform1f(p.u.uRH, PH); gl.uniform1f(p.u.uTime, time); gl.uniform1f(p.u.uPX, PX);
    gl.uniform3fv(p.u.uSunL, env.sunL); gl.uniform3fv(p.u.uSunCol, env.sunCol);
    gl.uniform3fv(p.u.uMoonL, env.moonL); gl.uniform3fv(p.u.uMoonCol, env.moonCol);
    gl.uniform3fv(p.u.uSkyCol, env.sky); gl.uniform3fv(p.u.uHorizon, env.hor); gl.uniform3fv(p.u.uAmbGround, env.amb);
    gl.uniform2f(p.u.uWind, wind.x, wind.y);
    gl.uniform1f(p.u.uWaveAmp, F.env.waveAmp);
    gl.uniform1f(p.u.uCloud, W.cloud); gl.uniform1f(p.u.uRain, W.rain); gl.uniform1f(p.u.uFlash, W.flash);
    gl.uniform1f(p.u.uNight, env.night); gl.uniform1f(p.u.uFog, W.fog); gl.uniform1f(p.u.uStorm, W.storm);
    gl.uniform2f(p.u.uSimOrigin, so[0], so[1]); gl.uniform1f(p.u.uSimSize, 512);
    gl.uniform1i(p.u.uSunSteps, gx.sunSteps); gl.uniform1i(p.u.uAO, gx.ao ? 1 : 0); gl.uniform1i(p.u.uMoonSh, gx.moonSh ? 1 : 0);
    gl.uniform1i(p.u.uSoft, gx.soft); gl.uniform1i(p.u.uWaterQ, gx.waterQ); gl.uniform1i(p.u.uOndas, gx.ondas ? 1 : 0);
    gl.uniform1i(p.u.uCeu, gx.ceu ? 1 : 0); gl.uniform1i(p.u.uReflQ, F.reflQ == null ? gx.reflQ : F.reflQ);
    gl.uniform1i(p.u.uRim, gx.rim ? 1 : 0); gl.uniform1i(p.u.uPuddle, gx.puddle ? 1 : 0); gl.uniform1i(p.u.uStars, gx.stars ? 1 : 0);
    gl.uniform1i(p.u.uFogQ, gx.fogQ);
    gl.uniform1f(p.u.uWet, gx.puddle || gx.wetAlways ? (F.env.wet || 0) : W.rain * 0.7 / 0.8);
    gl.uniform1f(p.u.uFogLow, gx.fogQ >= 2 ? (F.env.fogLow || 0) : 0);
    gl.uniform1f(p.u.uRaysK, raysOn ? gx.raysK : 0);
    gl.uniform1f(p.u.uLowCloud, gx.lowCloud ? (F.env.lowCloud || 0) : 0);
    gl.uniform1f(p.u.uHeatDunas, F.env.heatDunas || 0);
    gl.uniform2f(p.u.uCam, F.cam.x, F.cam.y);
    const lights = F.lights;
    const nl = Math.min(24, lights.length);
    const lp = new Float32Array(96), lc = new Float32Array(96);
    for (let i = 0; i < nl; i++) {
      const l = lights[i];
      lp[i * 4] = l.x; lp[i * 4 + 1] = l.y; lp[i * 4 + 2] = l.z; lp[i * 4 + 3] = l.r;
      lc[i * 4] = l.c[0]; lc[i * 4 + 1] = l.c[1]; lc[i * 4 + 2] = l.c[2]; lc[i * 4 + 3] = !gx.ptShadows ? 0 : l.shadow === 'soft' ? 2 : l.shadow ? 1 : 0;
    }
    gl.uniform1i(p.u.uNumLights, nl);
    gl.uniform4fv(p.u.uLPos, lp); gl.uniform4fv(p.u.uLCol, lc);
    GLU.fullscreen();

    // 8. partículas
    const parts = F.particles;
    const npAll = Math.min(parts.length, MAX_PARTS);
    if (npAll > 0) {
      p = this.pPart; gl.useProgram(p.p);
      gl.uniform2f(p.u.uOrigin, ox, oy); gl.uniform2f(p.u.uRes, RW, RH);
      gl.enable(gl.BLEND);
      for (const additive of [false, true]) {
        const d = this.iPart.data; let n = 0;
        for (let i = 0; i < npAll; i++) {
          const q = parts[i];
          if (!!q.add !== additive) continue;
          const o = n * PART_STRIDE;
          d[o] = q.x; d[o + 1] = q.y; d[o + 2] = q.w; d[o + 3] = q.h;
          d[o + 4] = q.c[0]; d[o + 5] = q.c[1]; d[o + 6] = q.c[2]; d[o + 7] = q.c[3];
          n++;
        }
        if (!n) continue;
        if (additive) gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE, gl.ZERO, gl.ONE); else gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.iPart.buf);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, d, 0, n * PART_STRIDE);
        gl.bindVertexArray(this.iPart.vao);
        gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, n);
        gl.bindVertexArray(null);
      }
      gl.disable(gl.BLEND);
    }

    const [hw, hh] = this.hsz;
    // 8b. cópia desfocada (efeito maquete)
    if (gx.tilt > 0) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fTilt[0]);
      gl.viewport(0, 0, hw, hh);
      p = this.pDown; gl.useProgram(p.p);
      GLU.bindTex(0, this.tLit); gl.uniform1i(p.u.uSrc, 0);
      gl.uniform2f(p.u.uSrcSize, PW, PH); gl.uniform1f(p.u.uScale, 2 * PX); gl.uniform1f(p.u.uThreshold, 0); gl.uniform1f(p.u.uMul, 1);
      GLU.fullscreen();
      this.blur(this.tTilt, this.fTilt, hw, hh, 2, 1.3);
    }

    // 9. bloom
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fBH[0]);
    gl.viewport(0, 0, hw, hh);
    p = this.pDown; gl.useProgram(p.p);
    GLU.bindTex(0, this.tLit); gl.uniform1i(p.u.uSrc, 0);
    gl.uniform2f(p.u.uSrcSize, PW, PH); gl.uniform1f(p.u.uScale, 2 * PX); gl.uniform1f(p.u.uThreshold, 1.1); gl.uniform1f(p.u.uMul, 1);
    GLU.fullscreen();
    this.blur(this.tBH, this.fBH, hw, hh, 1, 1.0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fBQ[0]);
    gl.viewport(0, 0, qw, qh);
    gl.useProgram(p.p);
    GLU.bindTex(0, this.tBH[0]); gl.uniform1i(p.u.uSrc, 0);
    gl.uniform2f(p.u.uSrcSize, hw, hh); gl.uniform1f(p.u.uScale, 2); gl.uniform1f(p.u.uThreshold, 0); gl.uniform1f(p.u.uMul, 1);
    GLU.fullscreen();
    this.blur(this.tBQ, this.fBQ, qw, qh, 2, 1.4);

    // 10. pós
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fFinal);
    gl.viewport(0, 0, PW, PH);
    p = this.pPost; gl.useProgram(p.p);
    GLU.bindTex(0, this.tLit); gl.uniform1i(p.u.uLit, 0);
    GLU.bindTex(1, this.tBH[0]); gl.uniform1i(p.u.uBloomA, 1);
    GLU.bindTex(2, this.tBQ[0]); gl.uniform1i(p.u.uBloomB, 2);
    GLU.bindTex(3, this.tTilt[0]); gl.uniform1i(p.u.uBlur, 3);
    gl.uniform1i(p.u.uSeed, seed);
    gl.uniform1f(p.u.uRW, PW); gl.uniform1f(p.u.uRH, PH); gl.uniform1f(p.u.uPX, PX); gl.uniform1f(p.u.uTime, time);
    gl.uniform2f(p.u.uOrigin, ox, oy);
    const im = F.image || Renderer.defaultImage();
    gl.uniform1f(p.u.uExposure, env.exposure * (F.exposure || 1));
    gl.uniform1f(p.u.uSat, env.sat); gl.uniform1f(p.u.uVignette, (0.28 + env.night * 0.2) * gx.vignette);
    gl.uniform1f(p.u.uBloomK, gx.bloomK);
    gl.uniform3fv(p.u.uGrade, env.grade);
    gl.uniform1f(p.u.uHeatK, gx.heat ? 1 : 0); gl.uniform1f(p.u.uTilt, gx.tilt);
    const fy = F.focus ? clamp((F.focus.y - (oy + MARGIN)) / VIEW_H, 0.25, 0.75) : 0.5;
    gl.uniform1f(p.u.uFocusY, 1 - fy);
    gl.uniform1f(p.u.uColorAmt, im.color); gl.uniform1f(p.u.uContrast, im.contrast); gl.uniform1f(p.u.uGamma, im.gamma);
    gl.uniform1i(p.u.uFilter, im.filter); gl.uniform1f(p.u.uGrain, gx.grain);
    gl.uniform1i(p.u.uDalt, im.dalt); gl.uniform1f(p.u.uDaltK, im.daltK);
    gl.uniformMatrix3fv(p.u.uDaltM, false, im.daltM || IDENTITY3);
    gl.uniform1f(p.u.uDeathK, im.death || 0); gl.uniform1f(p.u.uCalib, im.calib ? 1 : 0);
    GLU.fullscreen();

    // 11. tela
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.cw, this.ch);
    p = this.pBlit; gl.useProgram(p.p);
    GLU.bindTex(0, this.tFinal); gl.uniform1i(p.u.uFinal, 0);
    gl.uniform2f(p.u.uCanvas, this.cw, this.ch); gl.uniform1f(p.u.uScale, this.scale);
    gl.uniform2f(p.u.uOffset, this.offset[0], this.offset[1]);
    gl.uniform2f(p.u.uFrac, this.frac[0], this.frac[1]);
    gl.uniform2f(p.u.uView, VIEW_W * PX, VIEW_H * PX); gl.uniform1f(p.u.uMargin, MARGIN * PX); gl.uniform2f(p.u.uTex, PW, PH);
    // aproximação da câmera (morte em câmera lenta), em pixels da vista
    const z = F.zoom || 1;
    gl.uniform1f(p.u.uZoom, z);
    const zc = F.zoomAt ? [(F.zoomAt.x - (ox + MARGIN)) * PX, (F.zoomAt.y - (oy + MARGIN)) * PX] : [VIEW_W * PX / 2, VIEW_H * PX / 2];
    gl.uniform2f(p.u.uZoomC, zc[0], zc[1]);
    GLU.fullscreen();
  },

  // sem quadro de configuração (ferramentas de teste antigas): o equivalente ao Alto
  defaultGfx() {
    return { sunSteps: 40, ao: true, moonSh: true, soft: 1, ptShadows: 6, gi: true, waterQ: 3, ondas: true, ceu: true, reflQ: 3, rim: true, puddle: true, stars: true, fogQ: 2, raysK: 1, lowCloud: true, heat: true, tilt: 0, bloomK: 1, vignette: 1, grain: 0, detail: true, plants: true };
  },
  defaultImage() { return { color: 1, contrast: 1, gamma: 1, filter: 0, dalt: 0, daltK: 0, daltM: null, death: 0, calib: false }; },

  // lê a imagem pronta (sem HUD) do tamanho da vista; o modo foto amplia sem borrar
  readView() {
    const gl = this.gl, w = VIEW_W * PX, h = VIEW_H * PX, m = MARGIN * PX;
    const buf = new Uint8Array(w * h * 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fFinal);
    gl.readPixels(m, PH - m - h, w, h, gl.RGBA, gl.UNSIGNED_BYTE, buf);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { w, h, data: buf };
  },

  blur(texs, fbos, w, h, iters, radius) {
    const gl = this.gl;
    const p = this.pBlur; gl.useProgram(p.p);
    gl.viewport(0, 0, w, h);
    gl.uniform2f(p.u.uSize, w, h);
    for (let i = 0; i < iters; i++) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbos[1]);
      GLU.bindTex(0, texs[0]); gl.uniform1i(p.u.uSrc, 0);
      gl.uniform2f(p.u.uDir, radius, 0);
      GLU.fullscreen();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbos[0]);
      GLU.bindTex(0, texs[1]);
      gl.uniform2f(p.u.uDir, 0, radius);
      GLU.fullscreen();
    }
  },
};
