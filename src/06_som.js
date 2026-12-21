// ============================================================
// SOM FEITO NO CÓDIGO (Web Audio): nenhum arquivo de áudio.
// Cada evento chama tocarSom(nome). Os ambientes (mar, vento, chuva,
// madeira rangendo, fundo do mar, fogo) são ruído filtrado que muda
// de volume com o que acontece no jogo, a cada quadro.
// ============================================================
const Som = {
  ctx: null, master: null, bus: {}, noiseBuf: null, ok: false, amb: {}, last: {}, t: 0,
  // liga no primeiro toque/tecla (o navegador só deixa tocar depois de um gesto)
  start() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => { }); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      const c = this.ctx = new AC();
      this.master = c.createGain(); this.master.connect(c.destination);
      // compressor leve: vários sons juntos não estouram
      const comp = c.createDynamicsCompressor();
      comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.2;
      comp.connect(this.master);
      for (const k of ['efeitos', 'ambiente', 'musica']) { const g = c.createGain(); g.connect(comp); this.bus[k] = g; }
      // ruído branco de 2 s, usado por quase tudo
      const n = c.sampleRate * 2, buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0);
      let s = 1234567;
      for (let i = 0; i < n; i++) { s = (s * 1103515245 + 12345) >>> 0; d[i] = (s / 4294967296) * 2 - 1; }
      this.noiseBuf = buf;
      // ruído marrom (mais grave) para mar e vento
      const bb = c.createBuffer(1, n, c.sampleRate), bd = bb.getChannelData(0);
      let last = 0;
      for (let i = 0; i < n; i++) { last = (last + 0.02 * d[i]) / 1.02; bd[i] = last * 3.5; }
      this.brownBuf = bb;
      this.makeAmbients();
      this.ok = true;
      this.volumes();
    } catch (e) { this.ok = false; }
  },
  volumes() {
    if (!this.ok) return;
    const S = Settings.data, t = this.ctx.currentTime;
    const v = k => Math.pow(clamp((S[k] == null ? 70 : S[k]) / 100, 0, 1), 1.6);
    this.master.gain.setTargetAtTime(v('volGeral'), t, 0.05);
    this.bus.efeitos.gain.setTargetAtTime(v('volEfeitos'), t, 0.05);
    this.bus.ambiente.gain.setTargetAtTime(v('volAmbiente'), t, 0.05);
    this.bus.musica.gain.setTargetAtTime(v('volMusica'), t, 0.05);
  },
  // fonte de ruído em laço com filtro e volume próprios
  loop(buf, type, freq, q) {
    const c = this.ctx, src = c.createBufferSource(); src.buffer = buf; src.loop = true;
    src.loopStart = Math.random() * 1.5;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q || 0.7;
    const g = c.createGain(); g.gain.value = 0;
    src.connect(f); f.connect(g); g.connect(this.bus.ambiente);
    src.start(0, Math.random() * 1.8);
    return { src, f, g };
  },
  makeAmbients() {
    this.amb.mar = this.loop(this.brownBuf, 'lowpass', 520, 0.5);
    this.amb.onda = this.loop(this.noiseBuf, 'bandpass', 900, 0.4);
    this.amb.vento = this.loop(this.noiseBuf, 'bandpass', 700, 1.6);
    this.amb.chuva = this.loop(this.noiseBuf, 'highpass', 2600, 0.5);
    this.amb.fundo = this.loop(this.brownBuf, 'lowpass', 180, 0.9);
    this.amb.fogo = this.loop(this.noiseBuf, 'highpass', 1800, 0.6);
    this.amb.caverna = this.loop(this.brownBuf, 'lowpass', 260, 2.5);
  },
  set(a, gain, freq) {
    const x = this.amb[a]; if (!x) return;
    const t = this.ctx.currentTime;
    x.g.gain.setTargetAtTime(Math.max(0, gain), t, 0.25);
    if (freq) x.f.frequency.setTargetAtTime(freq, t, 0.3);
  },
  // chamado a cada quadro: ambientes acompanham o mundo
  update(dt) {
    if (!this.ok) return;
    this.t += dt;
    // volumes do menu Som valem na hora
    this.volT = (this.volT || 0) - dt;
    if (this.volT <= 0) { this.volT = 0.25; this.volumes(); }
    const G = Game, sc = G.scene || 'mar', playing = G.mode === 'play' || G.mode === 'pause' || G.mode === 'dead';
    const W = G.weather || {}, ws = G.wind ? Math.hypot(G.wind.x, G.wind.y) : 10;
    let mar = 0, onda = 0, vento = 0, chuva = 0, fundo = 0, fogo = 0, caverna = 0;
    if (G.mode === 'title' || G.mode === 'boot' || G.mode === 'join') { mar = 0.35; onda = 0.12 + 0.1 * Math.sin(this.t * 0.4); vento = 0.05; }
    else if (playing && G.player) {
      const p = G.player;
      if (sc === 'mar') {
        const h = p.aboard ? -20 : heightAt(p.x, p.y);
        const nearSea = p.aboard || p.swim ? 1 : clamp(1 - (h - 1) / 14, 0.15, 1);
        mar = 0.4 * nearSea * (1 + (G.waveAmp || 1) * 0.3);
        onda = (0.1 + 0.12 * Math.max(0, Math.sin(this.t * 0.55 + Math.sin(this.t * 0.21) * 2))) * nearSea * (1 + W.storm);
        vento = clamp(ws / 45, 0.03, 1) * 0.28 * (1 + W.storm * 0.8);
        chuva = (W.rain || 0) * 0.35;
        fogo = G.boat && G.boat.fire > 0 && p.aboard ? 0.25 * Math.min(1, G.boat.fire) : 0;
      } else if (sc === 'fundo') { fundo = 0.55; }
      else if (sc === 'masmorra') { caverna = 0.4; }
      else if (sc === 'selva') { vento = 0.12; chuva = (W.rain || 0) * 0.2; }
      else if (sc === 'porto') { mar = 0.22; onda = 0.06; vento = 0.06; }
      if (G.mode === 'pause') { mar *= 0.5; onda *= 0.5; vento *= 0.5; chuva *= 0.5; fundo *= 0.5; caverna *= 0.5; }
    }
    this.set('mar', mar); this.set('onda', onda, 700 + 500 * Math.sin(this.t * 0.3));
    this.set('vento', vento, 500 + ws * 18 + 160 * Math.sin(this.t * 0.7));
    this.set('chuva', chuva); this.set('fundo', fundo); this.set('fogo', fogo, 1500 + 900 * Math.random());
    this.set('caverna', caverna);
    // madeira rangendo no barco: estalos curtos de vez em quando (mais com mar grosso)
    if (playing && G.mode === 'play' && sc === 'mar' && G.player && G.player.aboard && G.boat && !G.boat.sunk) {
      this.creakT = (this.creakT || 2) - dt * (0.6 + (G.waveAmp || 1) * 0.5 + W.storm);
      if (this.creakT <= 0) { this.creakT = 1.5 + Math.random() * 3; this.creak(); }
    }
  },
  // ---------- peças de síntese ----------
  env(g, t, a, peak, dec, sus) {
    g.gain.cancelScheduledValues(t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0001, sus || 0.0001), t + a + dec);
  },
  noise(o) {
    const c = this.ctx, t = c.currentTime + (o.delay || 0);
    const src = c.createBufferSource(); src.buffer = o.brown ? this.brownBuf : this.noiseBuf;
    const f = c.createBiquadFilter(); f.type = o.type || 'bandpass'; f.Q.value = o.q || 1;
    f.frequency.setValueAtTime(o.f0 || 1000, t);
    if (o.f1) f.frequency.exponentialRampToValueAtTime(o.f1, t + (o.dur || 0.2));
    const g = c.createGain();
    this.env(g, t, o.a || 0.004, o.vol || 0.3, o.dur || 0.2);
    src.connect(f); f.connect(g); g.connect(o.bus || this.bus.efeitos);
    src.start(t, Math.random() * 1.5); src.stop(t + (o.a || 0.004) + (o.dur || 0.2) + 0.05);
  },
  tone(o) {
    const c = this.ctx, t = c.currentTime + (o.delay || 0);
    const osc = c.createOscillator(); osc.type = o.wave || 'sine';
    osc.frequency.setValueAtTime(o.f0 || 440, t);
    if (o.f1) osc.frequency.exponentialRampToValueAtTime(o.f1, t + (o.dur || 0.2));
    const g = c.createGain();
    this.env(g, t, o.a || 0.005, o.vol || 0.2, o.dur || 0.2);
    let out = g;
    if (o.lp) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.lp; g.connect(f); out = f; }
    osc.connect(g); out.connect(o.bus || this.bus.efeitos);
    osc.start(t); osc.stop(t + (o.a || 0.005) + (o.dur || 0.2) + 0.05);
  },
  creak() {
    const f = 180 + Math.random() * 160;
    for (let i = 0; i < 3 + Math.floor(Math.random() * 4); i++) this.tone({ wave: 'sawtooth', f0: f * (1 + Math.random() * 0.06), f1: f * 0.92, dur: 0.05 + Math.random() * 0.05, vol: 0.035, delay: i * 0.045, lp: 900, bus: this.bus.ambiente });
  },
  // nota de música curta (acorde de achado, conquista)
  notes(list, wave, vol, gap, dur) { list.forEach((f, i) => this.tone({ wave: wave || 'triangle', f0: f, dur: dur || 0.35, vol: vol || 0.1, delay: i * (gap || 0.08), bus: this.bus.musica })); },

  play(nome) {
    if (!this.ok) return;
    // o mesmo som não repete mais de 25 vezes por segundo
    const now = this.ctx.currentTime;
    if (this.last[nome] && now - this.last[nome] < 0.04) return;
    this.last[nome] = now;
    const N = (o) => this.noise(o), T = (o) => this.tone(o);
    switch (nome) {
      case 'menu_mover': T({ wave: 'square', f0: 660, dur: 0.03, vol: 0.03, lp: 2500 }); break;
      case 'menu_ok': T({ wave: 'square', f0: 520, f1: 780, dur: 0.07, vol: 0.05, lp: 2600 }); break;
      case 'menu_voltar': T({ wave: 'square', f0: 520, f1: 330, dur: 0.07, vol: 0.05, lp: 2200 }); break;
      case 'pausa': T({ wave: 'triangle', f0: 440, f1: 330, dur: 0.12, vol: 0.08 }); break;
      case 'passo': N({ type: 'bandpass', f0: 500 + Math.random() * 300, q: 1.2, dur: 0.06, vol: 0.05 }); break;
      case 'passo_agua': N({ type: 'bandpass', f0: 1400, f1: 600, q: 0.8, dur: 0.12, vol: 0.06 }); break;
      case 'espada': N({ type: 'bandpass', f0: 2600, f1: 900, q: 2.5, dur: 0.13, vol: 0.12 }); break;
      case 'acerto': N({ type: 'lowpass', f0: 1800, f1: 300, dur: 0.09, vol: 0.25 }); T({ wave: 'sine', f0: 160, f1: 60, dur: 0.08, vol: 0.25 }); break;
      case 'acerto_forte': N({ type: 'lowpass', f0: 2400, f1: 200, dur: 0.15, vol: 0.32 }); T({ wave: 'sine', f0: 140, f1: 40, dur: 0.14, vol: 0.35 }); break;
      case 'dano': T({ wave: 'sawtooth', f0: 220, f1: 110, dur: 0.18, vol: 0.12, lp: 1500 }); N({ type: 'lowpass', f0: 900, dur: 0.12, vol: 0.18 }); break;
      case 'esquiva': N({ type: 'bandpass', f0: 600, f1: 1800, q: 1.5, dur: 0.16, vol: 0.08 }); break;
      case 'morte': T({ wave: 'triangle', f0: 330, f1: 82, dur: 1.2, vol: 0.14 }); break;
      case 'fim': this.notes([220, 196, 175, 147], 'triangle', 0.09, 0.3, 0.9); break;
      case 'levantar': this.notes([392, 494, 587], 'triangle', 0.08, 0.07); break;
      case 'fruta': T({ wave: 'triangle', f0: 700, f1: 1100, dur: 0.1, vol: 0.08 }); break;
      case 'moeda': T({ wave: 'square', f0: 990, dur: 0.05, vol: 0.04, lp: 4000 }); T({ wave: 'square', f0: 1320, dur: 0.12, vol: 0.04, delay: 0.05, lp: 4000 }); break;
      case 'pegar': T({ wave: 'triangle', f0: 520, f1: 880, dur: 0.09, vol: 0.08 }); break;
      case 'achado': this.notes([523, 659, 784, 1047], 'triangle', 0.08, 0.07, 0.4); break;
      case 'conquista': this.notes([587, 740, 880, 1175], 'square', 0.04, 0.09, 0.5); break;
      case 'ilha_descoberta': this.notes([392, 523, 659], 'triangle', 0.07, 0.12, 0.6); break;
      case 'expedicao_inicio': this.notes([262, 330, 392, 523], 'triangle', 0.06, 0.14, 0.7); break;
      case 'embarcar': case 'desembarcar': N({ type: 'lowpass', f0: 700, dur: 0.12, vol: 0.12 }); T({ wave: 'sine', f0: 120, f1: 80, dur: 0.1, vol: 0.12 }); break;
      case 'remo': N({ type: 'bandpass', f0: 900, f1: 400, q: 0.9, dur: 0.22, vol: 0.1 }); break;
      case 'vela_soltar': N({ type: 'bandpass', f0: 500, f1: 1200, q: 0.8, dur: 0.35, vol: 0.06 }); break;
      case 'vela_recolher': N({ type: 'bandpass', f0: 1200, f1: 500, q: 0.8, dur: 0.3, vol: 0.05 }); break;
      case 'casco': T({ wave: 'sine', f0: 90, f1: 45, dur: 0.3, vol: 0.3 }); N({ type: 'lowpass', f0: 600, dur: 0.25, vol: 0.25, brown: true }); this.creak(); break;
      case 'casco_raspa': N({ type: 'bandpass', f0: 300, q: 2, dur: 0.3, vol: 0.08, brown: true }); break;
      case 'naufragio': N({ type: 'lowpass', f0: 800, f1: 120, dur: 1.4, vol: 0.3, brown: true }); this.creak(); this.creak(); break;
      case 'trovao': N({ type: 'lowpass', f0: 900, f1: 60, dur: 2.2, vol: 0.45, brown: true, a: 0.02 }); break;
      case 'lanterna_liga': T({ wave: 'square', f0: 1200, dur: 0.02, vol: 0.03 }); N({ type: 'highpass', f0: 3000, dur: 0.15, vol: 0.04 }); break;
      case 'lanterna_desliga': T({ wave: 'square', f0: 800, dur: 0.02, vol: 0.03 }); break;
      case 'inimigo_alerta': T({ wave: 'sawtooth', f0: 300, f1: 420, dur: 0.12, vol: 0.05, lp: 1200 }); break;
      case 'inimigo_aviso': T({ wave: 'sawtooth', f0: 180, f1: 240, dur: 0.3, vol: 0.06, lp: 900 }); break;
      case 'inimigo_bote': N({ type: 'bandpass', f0: 700, f1: 300, q: 1, dur: 0.15, vol: 0.1 }); break;
      case 'inimigo_morre': T({ wave: 'sawtooth', f0: 260, f1: 70, dur: 0.35, vol: 0.08, lp: 1000 }); break;
      case 'fome': T({ wave: 'sine', f0: 110, f1: 80, dur: 0.4, vol: 0.12 }); break;
      case 'vida_baixa': T({ wave: 'sine', f0: 70, dur: 0.12, vol: 0.2 }); T({ wave: 'sine', f0: 70, dur: 0.12, vol: 0.16, delay: 0.18 }); break;
      case 'escudo': T({ wave: 'triangle', f0: 1500, f1: 700, dur: 0.2, vol: 0.08 }); break;
      case 'escudo_pronto': T({ wave: 'triangle', f0: 900, f1: 1400, dur: 0.15, vol: 0.06 }); break;
      case 'sete_vidas': this.notes([440, 554, 659, 880], 'triangle', 0.07, 0.08); break;
      case 'lingua': N({ type: 'bandpass', f0: 1800, f1: 600, q: 3, dur: 0.1, vol: 0.06 }); break;
      case 'foto': N({ type: 'highpass', f0: 2500, dur: 0.06, vol: 0.1 }); break;
      case 'foto_abre': T({ wave: 'sine', f0: 600, f1: 900, dur: 0.08, vol: 0.05 }); break;
      case 'respingo': case 'mergulho': N({ type: 'bandpass', f0: 1600, f1: 400, q: 0.7, dur: 0.35, vol: 0.18 }); break;
      case 'nadar': N({ type: 'bandpass', f0: 1000, f1: 500, q: 0.8, dur: 0.18, vol: 0.05 }); break;
      case 'bolhas': for (let i = 0; i < 3; i++) T({ wave: 'sine', f0: 500 + Math.random() * 600, f1: 1200 + Math.random() * 600, dur: 0.05, vol: 0.04, delay: i * 0.06 }); break;
      case 'canhao': T({ wave: 'sine', f0: 110, f1: 35, dur: 0.5, vol: 0.45 }); N({ type: 'lowpass', f0: 1500, f1: 150, dur: 0.6, vol: 0.4, brown: true }); break;
      case 'arpao': N({ type: 'bandpass', f0: 1800, f1: 700, q: 2, dur: 0.2, vol: 0.12 }); T({ wave: 'square', f0: 220, dur: 0.05, vol: 0.05 }); break;
      case 'bomba': T({ wave: 'sine', f0: 90, f1: 30, dur: 0.6, vol: 0.5 }); N({ type: 'lowpass', f0: 2500, f1: 100, dur: 0.7, vol: 0.45 }); break;
      case 'pavio': N({ type: 'highpass', f0: 3500, dur: 0.5, vol: 0.04 }); break;
      case 'flecha': N({ type: 'bandpass', f0: 2200, f1: 1200, q: 3, dur: 0.12, vol: 0.08 }); break;
      case 'gancho': T({ wave: 'square', f0: 300, f1: 900, dur: 0.15, vol: 0.05, lp: 2000 }); N({ type: 'highpass', f0: 2000, dur: 0.2, vol: 0.05 }); break;
      case 'cavar': N({ type: 'lowpass', f0: 700, dur: 0.15, vol: 0.15, brown: true }); break;
      case 'bau': T({ wave: 'sine', f0: 140, f1: 90, dur: 0.15, vol: 0.12 }); this.notes([523, 659, 784], 'triangle', 0.06, 0.06, 0.3); break;
      case 'porta': T({ wave: 'sawtooth', f0: 90, f1: 60, dur: 0.5, vol: 0.08, lp: 600 }); N({ type: 'lowpass', f0: 500, dur: 0.5, vol: 0.12, brown: true }); break;
      case 'alavanca': T({ wave: 'square', f0: 200, f1: 140, dur: 0.08, vol: 0.06, lp: 1500 }); break;
      case 'segredo': this.notes([392, 466, 587, 784], 'triangle', 0.07, 0.11, 0.5); break;
      case 'chave': T({ wave: 'triangle', f0: 1400, dur: 0.06, vol: 0.06 }); T({ wave: 'triangle', f0: 1900, dur: 0.15, vol: 0.06, delay: 0.06 }); break;
      case 'pesca_lanca': N({ type: 'bandpass', f0: 2000, f1: 800, q: 2, dur: 0.25, vol: 0.06 }); break;
      case 'pesca_morde': T({ wave: 'triangle', f0: 880, dur: 0.06, vol: 0.08 }); T({ wave: 'triangle', f0: 880, dur: 0.06, vol: 0.08, delay: 0.1 }); break;
      case 'pesca_pega': this.notes([659, 784, 988], 'triangle', 0.06, 0.06); N({ type: 'bandpass', f0: 1500, f1: 500, dur: 0.2, vol: 0.1 }); break;
      case 'baldear': N({ type: 'bandpass', f0: 1100, f1: 700, q: 0.8, dur: 0.3, vol: 0.09 }); break;
      case 'martelo': T({ wave: 'square', f0: 420, f1: 300, dur: 0.04, vol: 0.06, lp: 2000 }); N({ type: 'lowpass', f0: 1600, dur: 0.05, vol: 0.1 }); break;
      case 'fogo': N({ type: 'lowpass', f0: 1200, f1: 300, dur: 0.6, vol: 0.18 }); break;
      case 'onda_gigante': N({ type: 'lowpass', f0: 300, f1: 1800, dur: 2.5, vol: 0.4, brown: true, a: 1.5 }); break;
      case 'tentaculo': N({ type: 'lowpass', f0: 500, f1: 200, dur: 0.6, vol: 0.3, brown: true }); T({ wave: 'sawtooth', f0: 70, f1: 50, dur: 0.6, vol: 0.08, lp: 400 }); break;
      case 'rugido': T({ wave: 'sawtooth', f0: 120, f1: 60, dur: 0.9, vol: 0.14, lp: 700 }); N({ type: 'lowpass', f0: 600, f1: 200, dur: 0.9, vol: 0.18, brown: true }); break;
      case 'chefe_fase': T({ wave: 'sawtooth', f0: 80, f1: 160, dur: 0.8, vol: 0.12, lp: 900 }); this.notes([147, 175, 220], 'square', 0.05, 0.15, 0.6); break;
      case 'chefe_vence': this.notes([392, 494, 587, 784, 988], 'triangle', 0.09, 0.12, 0.8); break;
      case 'choque': N({ type: 'highpass', f0: 3000, dur: 0.3, vol: 0.12 }); T({ wave: 'square', f0: 60, dur: 0.3, vol: 0.08 }); break;
      case 'tinta': N({ type: 'lowpass', f0: 900, f1: 200, dur: 0.5, vol: 0.15 }); break;
      case 'compra': T({ wave: 'square', f0: 784, dur: 0.05, vol: 0.04, lp: 3500 }); T({ wave: 'square', f0: 1175, dur: 0.12, vol: 0.04, delay: 0.06, lp: 3500 }); break;
      case 'construir': for (let i = 0; i < 4; i++) T({ wave: 'square', f0: 420, f1: 300, dur: 0.04, vol: 0.05, delay: i * 0.12, lp: 2000 }); this.notes([523, 784], 'triangle', 0.05, 0.1, 0.3); break;
      case 'nada': T({ wave: 'square', f0: 160, dur: 0.12, vol: 0.05, lp: 900 }); break;
      case 'golpe': N({ type: 'lowpass', f0: 1400, f1: 300, dur: 0.12, vol: 0.2 }); T({ wave: 'sine', f0: 140, f1: 60, dur: 0.14, vol: 0.12 }); break;
      case 'bloqueio': N({ type: 'bandpass', f0: 2400, q: 6, dur: 0.08, vol: 0.12 }); T({ wave: 'square', f0: 300, f1: 220, dur: 0.07, vol: 0.05, lp: 2500 }); break;
      case 'radio': for (let i = 0; i < 6; i++) N({ type: 'bandpass', f0: 1200 + Math.random() * 1500, q: 4, dur: 0.05, vol: 0.05, delay: i * 0.05 }); this.notes([880, 660], 'sine', 0.05, 0.2, 0.2); break;
      default: break;
    }
  },
};
function tocarSom(nome) { try { Som.play(nome); } catch (e) { } }
