// ============================================================
// UTILIDADES WEBGL2
// ============================================================
const GLU = {
  gl: null,
  init(canvas) {
    const gl = canvas.getContext('webgl2', {
      antialias: false, alpha: false, depth: false, stencil: false,
      premultipliedAlpha: false, preserveDrawingBuffer: false, powerPreference: 'high-performance',
    });
    if (!gl) throw new Error('Seu navegador não tem WebGL2. Use o Chrome, Edge ou Firefox atualizados.');
    if (!gl.getExtension('EXT_color_buffer_float')) throw new Error('Sua placa de vídeo não suporta EXT_color_buffer_float.');
    gl.getExtension('OES_texture_float_linear');
    this.gl = gl;
    this.emptyVao = gl.createVertexArray();
    return gl;
  },
  shader(type, src, name) {
    const gl = this.gl;
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(s);
      const lines = src.split('\n').map((l, i) => (i + 1) + ': ' + l).join('\n');
      console.error('Shader ' + name + ':\n' + log + '\n' + lines);
      throw new Error('Erro no shader ' + name + ': ' + log);
    }
    return s;
  },
  program(vsSrc, fsSrc, name) {
    const gl = this.gl;
    const p = gl.createProgram();
    gl.attachShader(p, this.shader(gl.VERTEX_SHADER, vsSrc, name + '.vs'));
    gl.attachShader(p, this.shader(gl.FRAGMENT_SHADER, fsSrc, name + '.fs'));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('Erro ao ligar ' + name + ': ' + gl.getProgramInfoLog(p));
    const u = {};
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) {
      const info = gl.getActiveUniform(p, i);
      const nm = info.name.replace(/\[0\]$/, '');
      u[nm] = gl.getUniformLocation(p, info.name);
    }
    return { p, u, name };
  },
  texture(w, h, internal, format, type, filter, data) {
    const gl = this.gl;
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, format, type, data || null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    t.w = w; t.h = h;
    return t;
  },
  rgba8(w, h, filter, data) { const gl = this.gl; return this.texture(w, h, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, filter || gl.NEAREST, data); },
  rgba16f(w, h, filter) { const gl = this.gl; return this.texture(w, h, gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT, filter || gl.NEAREST); },
  fbo(textures) {
    const gl = this.gl;
    const f = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    const bufs = [];
    textures.forEach((t, i) => {
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0);
      bufs.push(gl.COLOR_ATTACHMENT0 + i);
    });
    gl.drawBuffers(bufs);
    const st = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    if (st !== gl.FRAMEBUFFER_COMPLETE) throw new Error('Framebuffer incompleto: ' + st);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    f.w = textures[0].w; f.h = textures[0].h; f.bufs = bufs;
    return f;
  },
  bindTex(unit, tex) { const gl = this.gl; gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex); },
  fullscreen() { const gl = this.gl; gl.bindVertexArray(this.emptyVao); gl.drawArrays(gl.TRIANGLES, 0, 3); },
};
