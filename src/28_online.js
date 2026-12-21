// ============================================================
// JOGAR COM AMIGOS: online por código de sala, até 4 náufragos
// Quem cria a sala é o anfitrião: ele manda no mundo (inimigos,
// frutas que caem, hora e clima) e guarda o save. Cada um anda com
// o próprio náufrago; o barco é um só e obedece a quem está no leme.
// Sinal: Supabase Realtime (broadcast) no projeto da RAYO, só para os
// jogadores se acharem. Conexão: WebRTC direto (o anfitrião liga para
// cada amigo). Sem caminho direto em 9 s, as mensagens passam pelo
// próprio broadcast (mais lento, mas joga).
// Dentro da página do claude.ai o navegador bloqueia a conexão: o
// online funciona pelo link do GitHub Pages ou pelo arquivo.
// ============================================================
// onde cada um está (masmorra, mata, fundo e porto são de cada um: o náufrago some do mar dos outros)
const NET_AWAY = { masmorra: 1, selva: 2, fundo: 3, porto: 4 };
const NET_AWAY_TXT = ['', 'NA MASMORRA', 'NA MATA FECHADA', 'MERGULHANDO', 'NO PORTO'];
const NET_URL = 'wss://zsynyzsaoewqxdbrkpvk.supabase.co/realtime/v1/websocket';
const NET_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InpzeW55enNhb2V3cXhkYnJrcHZrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY3NzA0NjMsImV4cCI6MjExMjM0NjQ2M30.1bOsmXK59QcN9RzKKPTTXmNGWRG0YygnUEKGgBk1erg';
const NET_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';   // sem O, 0, I e 1 (não confundem ao ditar)
const NET_MAX = 4;
const NET_ICE = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun.cloudflare.com:3478' }];
const NET_TIMEOUT = 8000;    // ms sem notícia = caiu
const NET_ENEMY_ST = ['wander', 'chase', 'tell', 'lunge', 'recover', 'stun'];
// bancos do barco: [para a proa, para o lado]; o 0 é o leme
const BOAT_SEATS = [[-11, 0], [3, -3.4], [3, 3.4], [12, 0]];

function netOpt(name) { const m = new RegExp('[#&]' + name + '=([^&]*)').exec(location.hash || ''); return m ? decodeURIComponent(m[1]) : null; }
function netR1(v) { return Math.round(v * 10) / 10; }
function netR2(v) { return Math.round(v * 100) / 100; }
function netRandId(n, chars) { let s = ''; for (let i = 0; i < n; i++) s += chars[Math.floor(Math.random() * chars.length)]; return s; }
function netCleanCode(s) { return String(s || '').toUpperCase().split('').filter(c => NET_CHARS.indexOf(c) >= 0).join('').slice(0, 5); }
// espera o navegador juntar os caminhos de rede (sem passar de ms)
function netIceDone(pc, ms) {
  return new Promise(res => {
    if (pc.iceGatheringState === 'complete') { res(); return; }
    const t = setTimeout(res, ms);
    pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); res(); } });
  });
}
function seatAt(p, b, i) {
  const S = BOAT_SEATS[clamp(i | 0, 0, 3)], c = Math.cos(b.ang), s = Math.sin(b.ang);
  p.x = b.x + c * S[0] - s * S[1]; p.y = b.y + s * S[0] + c * S[1]; p.z = 4;
  Naufrago.face(p, b.ang);
}

// ---------- sinal: canal de broadcast do Supabase Realtime (protocolo Phoenix, JSON) ----------
const Signal = {
  ws: null, topic: '', ref: 0, joinRef: '', hb: null, ready: false, outbox: [],
  url() { return (netOpt('sinal') || NET_URL) + '?apikey=' + NET_KEY + '&vsn=1.0.0'; },
  open(room, onMsg, onReady, onDown) {
    this.close();
    this.topic = 'realtime:deriva-' + room; this.ready = false; this.outbox = [];
    let ws;
    try { ws = new WebSocket(this.url()); } catch (e) { setTimeout(() => onDown('bloqueado'), 0); return; }
    this.ws = ws;
    ws.onopen = () => {
      this.joinRef = String(++this.ref);
      this.raw({ topic: this.topic, event: 'phx_join', ref: this.joinRef, join_ref: this.joinRef, payload: { config: { broadcast: { self: false, ack: false }, presence: { key: '' }, postgres_changes: [], private: false }, access_token: NET_KEY } });
      clearInterval(this.hb);
      this.hb = setInterval(() => this.raw({ topic: 'phoenix', event: 'heartbeat', payload: {}, ref: String(++this.ref) }), 20000);
    };
    ws.onmessage = ev => {
      let m; try { m = JSON.parse(ev.data); } catch (e) { return; }
      if (m.event === 'phx_reply' && m.ref === this.joinRef) {
        if (m.payload && m.payload.status === 'ok') {
          this.ready = true;
          const q = this.outbox; this.outbox = [];
          q.forEach(x => this.send(x));
          onReady();
        } else onDown('recusado');
        return;
      }
      if (m.event === 'broadcast' && m.payload && m.payload.event === 'm' && m.payload.payload) onMsg(m.payload.payload);
      else if ((m.event === 'phx_error' || m.event === 'phx_close') && m.topic === this.topic) { if (this.ws === ws) { this.close(); onDown('caiu'); } }
    };
    ws.onclose = () => { if (this.ws === ws) { this.ws = null; this.ready = false; clearInterval(this.hb); onDown('caiu'); } };
    ws.onerror = () => { };
  },
  raw(o) { if (this.ws && this.ws.readyState === 1) { try { this.ws.send(JSON.stringify(o)); } catch (e) { } } },
  send(payload) {
    if (!this.ready) { if (this.outbox.length < 40) this.outbox.push(payload); return; }
    this.raw({ topic: this.topic, event: 'broadcast', ref: String(++this.ref), join_ref: this.joinRef, payload: { type: 'broadcast', event: 'm', payload } });
  },
  close() {
    const w = this.ws; this.ws = null; this.ready = false; clearInterval(this.hb);
    if (w) { try { w.close(); } catch (e) { } }
  },
};

// ---------- a sala ----------
const Net = {
  role: null,          // null = sozinho, 'host' (anfitrião) ou 'guest' (amigo)
  code: '', id: '', hostId: '', mySlot: 0,
  status: '', joined: false, typed: '',
  peers: new Map(),    // id -> conexão (anfitrião: uma por amigo; amigo: só a do anfitrião)
  players: new Map(),  // id -> náufrago de outro jogador
  enemies: new Map(),  // (amigo) id -> inimigo que veio do anfitrião
  order: [],           // quem está no barco, na ordem em que subiu: o primeiro fica no leme
  inbox: [], worldT: 0, checkT: 0, helloT: 0, helloN: 0, boatIn: null, reviveT: 0, reviveWho: null,

  active() { return !!this.role; },
  reset() {
    for (const p of this.peers.values()) this.closePeer(p);
    this.peers.clear(); this.players.clear(); this.enemies.clear();
    this.order = []; this.inbox = []; this.boatIn = null; this.joined = false;
    this.reviveT = 0; this.reviveWho = null; this.helloN = 0; this.helloT = 0; this.worldT = 0; this.checkT = 0;
  },
  // fecha tudo e volta a ser jogo sozinho (avisa quem estiver ligado)
  close() {
    if (this.role) {
      for (const p of this.peers.values()) if (p.open) this.sendTo(p, { t: 'bye' }, true);
    }
    Signal.close();
    this.reset();
    this.role = null; this.code = ''; this.status = '';
  },
  count() { return 1 + this.players.size; },
  summary() { return this.count() + ' DE ' + NET_MAX + ' JOGADORES'; },

  // ---------- criar e entrar ----------
  createRoom() {
    this.close();
    this.role = 'host'; this.id = netRandId(8, NET_CHARS); this.hostId = this.id; this.mySlot = 0; this.joined = true;
    this.code = netRandId(5, NET_CHARS);
    this.status = 'ABRINDO A SALA...';
    Signal.open(this.code, m => this.onSignal(m), () => { this.status = ''; }, why => this.signalDown(why));
  },
  joinRoom(code) {
    this.close();
    this.role = 'guest'; this.id = netRandId(8, NET_CHARS); this.code = code;
    this.status = 'PROCURANDO A SALA ' + code + '...';
    this.helloT = 0; this.helloN = 0;
    Signal.open(code, m => this.onSignal(m), () => { this.helloT = 0; }, why => this.signalDown(why));
  },
  signalDown(why) {
    // o sinal só serve para se achar: com todos já ligados direto, o jogo segue
    const direct = [...this.peers.values()].some(p => p.open && !p.relay);
    if (direct && why === 'caiu') return;
    const msg = why === 'bloqueado' || (why === 'caiu' && !this.joined) ? 'SEM CONEXÃO COM O SERVIDOR DA SALA. NA PÁGINA DO CLAUDE.AI O ONLINE NÃO FUNCIONA: USE O LINK DO GITHUB.' : 'O SERVIDOR DA SALA CAIU.';
    if (this.role === 'guest' && !this.joined) { this.fail(msg); return; }
    if (this.role === 'host') {
      if (!this.players.size) { HUD.toast('Sala fechada', 'Sem conexão: seguindo sozinho'); this.close(); }
      else this.status = 'SALA SEM SERVIDOR: NINGUÉM NOVO ENTRA';
    }
  },
  fail(msg) {
    Signal.close();
    for (const p of this.peers.values()) this.closePeer(p);
    this.peers.clear();
    this.status = msg; this.role = 'guest'; this.joined = false; this.failed = true;
  },

  // ---------- conexões ----------
  newPeer(id, slot) {
    const p = { id, slot, pc: null, dcR: null, dcU: null, relay: false, open: false, t0: performance.now(), last: performance.now(), style: null, sendT: 0 };
    this.peers.set(id, p);
    return p;
  },
  closePeer(p) {
    try { if (p.dcR) p.dcR.close(); } catch (e) { }
    try { if (p.dcU) p.dcU.close(); } catch (e) { }
    try { if (p.pc) p.pc.close(); } catch (e) { }
    p.open = false;
  },
  wire(peer, dc) {
    if (dc.label === 'r') peer.dcR = dc; else peer.dcU = dc;
    dc.onopen = () => { if (dc.label === 'r' && !peer.relay) this.opened(peer); };
    dc.onmessage = e => { peer.last = performance.now(); let m; try { m = JSON.parse(e.data); } catch (er) { return; } this.inbox.push([peer.id, m]); };
  },
  toRelay(peer, tell) {
    if (peer.relay) return;
    peer.relay = true;
    if (tell) Signal.send({ t: 'relay', to: peer.id, from: this.id });
    this.opened(peer);
  },
  opened(peer) {
    if (peer.open) return;
    peer.open = true; peer.last = performance.now();
    if (this.role === 'guest') {
      this.status = 'ENTRANDO NA EXPEDIÇÃO...';
      this.sendTo(peer, { t: 'j', style: Character.style, v: DERIVA_VERSION }, true);
    }
  },
  async callGuest(gid) {
    const slot = [1, 2, 3].find(s => ![...this.peers.values()].some(p => p.slot === s));
    if (!slot) { Signal.send({ t: 'no', to: gid, why: 'cheia' }); return; }
    const peer = this.newPeer(gid, slot);
    let pc = null;
    if (!netOpt('relay') && typeof RTCPeerConnection !== 'undefined') { try { pc = new RTCPeerConnection({ iceServers: NET_ICE }); } catch (e) { pc = null; } }
    if (!pc) { this.toRelay(peer, false); Signal.send({ t: 'offer', to: gid, from: this.id, sdp: '', slot }); return; }
    peer.pc = pc;
    this.wire(peer, pc.createDataChannel('r', { ordered: true }));
    this.wire(peer, pc.createDataChannel('u', { ordered: false, maxRetransmits: 0 }));
    pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed' && !peer.open) this.toRelay(peer, true); };
    try {
      await pc.setLocalDescription(await pc.createOffer());
      await netIceDone(pc, 2500);
      Signal.send({ t: 'offer', to: gid, from: this.id, sdp: pc.localDescription.sdp, slot });
    } catch (e) {
      this.toRelay(peer, false); Signal.send({ t: 'offer', to: gid, from: this.id, sdp: '', slot });
    }
  },
  async answerHost(m) {
    if (this.peers.size) return;    // já está falando com o anfitrião
    this.hostId = m.from; this.mySlot = m.slot | 0;
    const peer = this.newPeer(m.from, 0);
    this.status = 'CONECTANDO...';
    if (!m.sdp || netOpt('relay') || typeof RTCPeerConnection === 'undefined') { this.toRelay(peer, !!m.sdp); return; }
    try {
      const pc = new RTCPeerConnection({ iceServers: NET_ICE });
      peer.pc = pc;
      pc.ondatachannel = e => this.wire(peer, e.channel);
      pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed' && !peer.open) this.toRelay(peer, true); };
      await pc.setRemoteDescription({ type: 'offer', sdp: m.sdp });
      await pc.setLocalDescription(await pc.createAnswer());
      await netIceDone(pc, 2500);
      Signal.send({ t: 'answer', to: m.from, from: this.id, sdp: pc.localDescription.sdp });
    } catch (e) { this.toRelay(peer, true); }
  },
  onSignal(m) {
    if (!m || (m.to && m.to !== this.id) || m.from === this.id) return;
    const peer = m.from ? this.peers.get(m.from) : null;
    if (m.t === 'x') { if (peer) { peer.last = performance.now(); let d; try { d = JSON.parse(m.d); } catch (e) { return; } this.inbox.push([m.from, d]); } return; }
    if (this.role === 'host') {
      if (m.t === 'hi') {
        if (m.v !== DERIVA_VERSION) { Signal.send({ t: 'no', to: m.from, why: 'versao', v: DERIVA_VERSION }); return; }
        if (peer) { if (!peer.open && peer.relay) this.opened(peer); return; }
        if (this.count() >= NET_MAX || this.peers.size >= NET_MAX - 1) { Signal.send({ t: 'no', to: m.from, why: 'cheia' }); return; }
        this.callGuest(m.from);
      } else if (m.t === 'answer' && peer && peer.pc && m.sdp) {
        peer.pc.setRemoteDescription({ type: 'answer', sdp: m.sdp }).catch(() => this.toRelay(peer, true));
      } else if (m.t === 'relay' && peer) this.toRelay(peer, false);
    } else if (this.role === 'guest') {
      if (m.t === 'offer') this.answerHost(m);
      else if (m.t === 'relay' && peer) this.toRelay(peer, false);
      else if (m.t === 'no' && !this.joined) this.fail(m.why === 'cheia' ? 'A SALA ESTÁ CHEIA (4 JOGADORES).' : 'VERSÕES DIFERENTES DO JOGO: OS DOIS PRECISAM ABRIR O MESMO LINK E ATUALIZAR A PÁGINA (CTRL+F5).');
    }
  },
  sendTo(peer, msg, reliable) {
    if (!peer || !peer.open) return;
    const s = JSON.stringify(msg);
    if (peer.relay) { Signal.send({ t: 'x', to: peer.id, from: this.id, d: s }); return; }
    const dc = reliable || !peer.dcU || peer.dcU.readyState !== 'open' ? peer.dcR : peer.dcU;
    if (dc && dc.readyState === 'open') { try { dc.send(s); } catch (e) { } }
  },
  toHost(msg, reliable) { this.sendTo(this.peers.get(this.hostId), msg, reliable); },
  toAll(msg, reliable, except) { for (const p of this.peers.values()) if (p.id !== except) this.sendTo(p, msg, reliable); },
  dropPeer(id, why) {
    const p = this.peers.get(id);
    if (p) { this.closePeer(p); this.peers.delete(id); }
    if (this.role === 'host') {
      const had = this.players.delete(id);
      this.order = this.order.filter(x => x !== id);
      if (had) { this.toAll({ t: 'pl', id }, true); HUD.toast(why === 'saiu' ? 'Um amigo saiu' : 'Um amigo caiu da conexão', this.summary().toLowerCase()); }
    } else if (this.role === 'guest') Game.leaveCoop(why === 'saiu' ? 'O anfitrião fechou a sala' : 'A conexão com o anfitrião caiu');
  },

  // ---------- jogadores ----------
  // náufrago de outro jogador: o visual dele vai para uma faixa própria do atlas
  addPlayer(id, slot, style) {
    if (id === this.id) return null;
    let pl = this.players.get(id);
    if (!pl) { pl = makePlayer(); pl.remote = true; pl.netId = id; pl.x = Game.player.x; pl.y = Game.player.y; this.players.set(id, pl); }
    const st = Character.valid(Object.assign({}, CH.DEFAULTS, style || {}));
    pl.slot = slot | 0; pl.style = st; pl.race = raceOf(st).id;
    const a = pl.slot === 0 ? this.mySlot : pl.slot;
    pl.sprPre = a > 0 && Character.fillSlot(a, st) ? 'pc' + a : 'pc';
    pl.seen = performance.now();
    return pl;
  },
  packPlayer(p) {
    const f = (p.aboard ? 1 : 0) | (p.dead ? 2 : 0) | (p.moving ? 4 : 0) | (p.lantern ? 8 : 0) | (p.wading ? 16 : 0) | (p.downed ? 32 : 0) | (p.shield ? 64 : 0);
    return [netR1(p.x), netR1(p.y), netR1(p.z), p.oct | 0, f, netR2(p.anim), netR2(p.atkT), netR2(p.atkDur), p.combo | 0, netR2(p.dodgeT), netR2(p.hurtT), netR2(p.deadT), netR2(p.downT), netR2(p.inv), p.hp, p.maxHp, Math.round(p.food), netR2(p.wet), netR2(p.dirt), p.dirtType | 0, netR2(p.wetLow), netR2(p.rowT || 0), NET_AWAY[Game.scene] || 0];
  },
  unpackPlayer(pl, s) {
    if (!pl || !s) return;
    const wasDown = pl.downed;
    pl.tx = s[0]; pl.ty = s[1]; pl.z = s[2]; pl.oct = s[3];
    const f = s[4];
    pl.aboard = !!(f & 1); pl.dead = !!(f & 2); pl.moving = !!(f & 4); pl.lantern = !!(f & 8); pl.wading = !!(f & 16); pl.downed = !!(f & 32); pl.shield = !!(f & 64);
    pl.anim = s[5]; pl.atkT = s[6]; pl.atkDur = s[7] || 0.3; pl.combo = s[8]; pl.dodgeT = s[9]; pl.hurtT = s[10]; pl.deadT = s[11]; pl.downT = s[12]; pl.inv = s[13];
    pl.hp = s[14]; pl.maxHp = s[15]; pl.food = s[16]; pl.wet = s[17]; pl.dirt = s[18]; pl.dirtType = s[19]; pl.wetLow = s[20]; pl.rowT = s[21];
    pl.away = s[22] || 0;
    if (!pl.placed || Math.hypot(pl.tx - pl.x, pl.ty - pl.y) > 90) { pl.x = pl.tx; pl.y = pl.ty; pl.placed = true; }
    pl.last = s; pl.seen = performance.now();
    if (pl.downed && !wasDown) HUD.toast('Um amigo caiu', 'Chegue perto dele e segure ' + Input.label('interact') + ' para levantar');
  },
  // em que banco cada um está: o primeiro da fila do barco fica no leme
  seatIndex(id) {
    const i = this.order.indexOf(id);
    return i >= 0 ? i : this.order.length;
  },
  driverId() { return this.order[0] || null; },
  amDriver() {
    const p = Game.player;
    if (!p.aboard || p.dead) return false;
    const i = this.order.indexOf(this.id);
    return i === 0 || (i < 0 && this.order.length === 0);
  },
  // (anfitrião) fila do barco: sai quem desceu, entra no fim quem subiu
  updateOrder() {
    const on = [];
    const p = Game.player;
    if (p.aboard && !p.dead) on.push(this.id);
    for (const [id, pl] of this.players) if (pl.aboard && !pl.dead) on.push(id);
    this.order = this.order.filter(id => on.indexOf(id) >= 0);
    for (const id of on) if (this.order.indexOf(id) < 0) this.order.push(id);
  },
  crewRowing() {
    let n = 0;
    const p = Game.player;
    if (p.aboard && !this.amDriver() && p.rowT > 0) n++;
    for (const pl of this.players.values()) if (pl.aboard && pl.rowT > 0 && pl.netId !== this.driverId()) n++;
    return n;
  },

  // ---------- barco ----------
  packBoat(b) {
    return [netR1(b.x), netR1(b.y), netR2(b.ang), netR1(b.v), netR2(b.vl), netR2(b.sail), netR2(b.boom), netR2(b.turn), netR2(b.rowT), Math.round(b.hull), b.sunk ? 1 : 0, b.sailDir | 0, netR2(b.luff || 0), b.furl ? 1 : 0];
  },
  // barco de outro: vai até o estado recebido, adiantando pela velocidade (sem tremer entre os pacotes)
  followBoat(b, dt) {
    const B = this.boatIn;
    if (!B) return;
    const s = B.s, age = Math.min(0.3, (performance.now() - B.at) / 1000);
    const ca = Math.cos(s[2]), sa = Math.sin(s[2]);
    const px = s[0] + (ca * s[3] - sa * s[4]) * age, py = s[1] + (sa * s[3] + ca * s[4]) * age;
    const far = Math.hypot(px - b.x, py - b.y) > 70;
    const k = far ? 1 : 1 - Math.exp(-12 * dt);
    b.x += (px - b.x) * k; b.y += (py - b.y) * k;
    b.ang += angDiff(b.ang, s[2]) * k;
    b.v = s[3]; b.vl = s[4]; b.sail = s[5]; b.boom = s[6]; b.turn = s[7]; b.rowT = s[8]; b.hull = s[9]; b.sailDir = s[11]; b.luff = s[12]; b.furl = !!s[13];
    if (s[10] && !b.sunk) b.sunk = true;
    b.t += dt;
  },

  // ---------- estado do mundo (anfitrião manda) ----------
  worldState() {
    const G = Game, W = G.weather;
    return { e: netR1(G.elapsed), tm: netR1(G.time), ws: G.wState, wt: netR1(G.wTimer), wa: G.windAng0, wv: G.windSpd, c: netR2(W.cloud), r: netR2(W.rain), s: netR2(W.storm), w: netR2(W.wet || 0) };
  },
  applyWorld(g, snap) {
    const G = Game, W = G.weather;
    if (!g) return;
    const de = g.e - G.elapsed;
    G.elapsed = snap || Math.abs(de) > 3 ? g.e : G.elapsed + de * 0.5;
    if (snap || Math.abs(g.tm - G.time) > 2) G.time = g.tm;
    G.wState = g.ws; G.wTimer = g.wt; G.windAng0 = g.wa; G.windSpd = g.wv;
    const k = snap ? 1 : 0.5;
    W.cloud = lerp(W.cloud, g.c, k); W.rain = lerp(W.rain, g.r, k); W.storm = lerp(W.storm, g.s, k); W.wet = lerp(W.wet || 0, g.w, k);
    G.tod = (0.32 + G.elapsed / DAY_LENGTH) % 1;
  },
  packEnemies() {
    const out = [];
    for (const e of Game.activeEnemies) out.push([e.id, e.kind === 'ember' ? 1 : 0, e.biome, netR1(e.x), netR1(e.y), netR1(e.z), netR2(e.ang), Math.max(0, NET_ENEMY_ST.indexOf(e.state)), netR2(e.t), netR2(e.tellDur || 0), e.flash > 0 ? 1 : 0, e.dead ? 1 : 0, netR2(e.deadT), e.hp]);
    return out;
  },
  applyEnemies(E) {
    const now = performance.now();
    for (const a of E) {
      let e = this.enemies.get(a[0]);
      if (!e) {
        e = { id: a[0], kind: a[1] ? 'ember' : 'crawler', biome: a[2], x: a[3], y: a[4], z: a[5], vx: 0, vy: 0, kx: 0, ky: 0, anim: Math.random() * 10, bob: Math.random() * 6, r: a[1] ? 5 : 6, flash: 0, dead: false, deadT: 0, maxHp: a[1] ? 2 : 3, home: { x: a[3], y: a[4] }, net: true };
        this.enemies.set(a[0], e);
      }
      e.tx = a[3]; e.ty = a[4]; e.z = a[5]; e.ang = a[6]; e.state = NET_ENEMY_ST[a[7]] || 'wander'; e.t = a[8]; e.tellDur = a[9];
      if (a[10]) e.flash = Math.max(e.flash, 0.06);
      if (a[11]) { if (!e.dead) { e.dead = true; e.deadT = a[12]; } } else if (e.dead && e.deadT < 0.5) { e.dead = false; e.deadT = 0; }
      e.hp = a[13]; e.seen = now;
    }
    for (const [id, e] of this.enemies) if (now - e.seen > 900) this.enemies.delete(id);
  },
  // (amigo) inimigos vindos do anfitrião: deslizam até a posição recebida
  stepEnemies(dt, p) {
    const act = Game.activeEnemies; act.length = 0;
    const k = 1 - Math.exp(-14 * dt);
    for (const e of this.enemies.values()) {
      if (Math.hypot(e.tx - e.x, e.ty - e.y) > 60) { e.x = e.tx; e.y = e.ty; }
      else { e.x += (e.tx - e.x) * k; e.y += (e.ty - e.y) * k; }
      e.anim += dt;
      if (e.flash > 0) e.flash -= dt;
      if (e.dead) e.deadT += dt;
      if (Math.abs(e.x - p.x) < 460 && Math.abs(e.y - p.y) < 320 && !(e.dead && e.deadT > 0.8)) act.push(e);
    }
  },
  dropList() {
    const out = [];
    for (const st of World.islands.values()) for (const f of st.fruits) if (String(f.id).startsWith('drop') && !World.collected.has(f.id)) out.push({ id: f.id, x: f.x, y: f.y, v: f.v });
    return out;
  },
  addDrop(d) {
    if (World.collected.has(d.id)) return;
    const t = terrainAt(d.x, d.y);
    if (!t.island) return;
    const st = World.island(t.island);
    if (st.fruits.some(f => f.id === d.id)) return;
    st.fruits.push({ id: d.id, x: d.x, y: d.y, v: d.v | 0, z: Math.max(0, t.h), bob: 0, pop: 0.35 });
  },
  fruitGone(id) {
    World.collected.add(id);
    for (const st of World.islands.values()) { const i = st.fruits.findIndex(f => f.id === id); if (i >= 0) st.fruits.splice(i, 1); }
  },
  roster(except) {
    const r = {};
    r[this.id] = { slot: 0, style: Character.style };
    for (const [id, pl] of this.players) if (id !== except) r[id] = { slot: pl.slot, style: pl.style };
    return r;
  },
  // (anfitrião) manda o mundo inteiro para quem entra (ou para todos, numa expedição nova)
  welcome(peer) {
    const hp = Game.player;
    this.sendTo(peer, { t: 'w', slot: peer.slot, seed: WORLD_SEED, g: this.worldState(), sp: Game.expeditionSpawns, col: [...World.collected], drops: this.dropList(), B: this.packBoat(Game.boat), O: this.order, players: this.roster(peer.id), at: { x: netR1(hp.x), y: netR1(hp.y), aboard: hp.aboard } }, true);
  },
  restartAll() {
    this.order = [];
    for (const pl of this.players.values()) { pl.placed = false; pl.downed = false; pl.dead = false; }
    for (const p of this.peers.values()) if (p.open && p.style) this.welcome(p);
  },
  // (anfitrião) todos caídos ou o barco afundou: acaba para todo mundo
  endAll(why) {
    if (this.role === 'host') { this.toAll({ t: 'end', why }, true); Game.endCoop(why); }
    else this.toHost({ t: 'end', why }, true);
  },
  hurtRemote(pl, dmg, fx, fy, cause) {
    const peer = this.peers.get(pl.netId);
    this.sendTo(peer, { t: 'hu', d: dmg, x: netR1(fx), y: netR1(fy), c: cause || 'combate' }, true);
  },
  hitRemote(e, dmg, dx, dy, heavy) { this.toHost({ t: 'h', e: e.id, d: dmg, x: netR2(dx), y: netR2(dy), H: heavy ? 1 : 0 }, true); },
  fruitPicked(id) { if (this.role === 'host') this.toAll({ t: 'f', id }, true); else this.toHost({ t: 'f', id }, true); },
  dropped(f) { if (this.role === 'host') this.toAll({ t: 'dr', id: f.id, x: f.x, y: f.y, v: f.v }, true); },
  reviveSent(id) {
    if (this.role === 'host') { const peer = this.peers.get(id); this.sendTo(peer, { t: 'rv' }, true); }
    else if (id === this.hostId) this.toHost({ t: 'rv', who: id }, true);
    else this.toHost({ t: 'rv', who: id }, true);
  },

  // ---------- mensagens do jogo ----------
  onData(from, m) {
    const G = Game, host = this.role === 'host';
    switch (m.t) {
      case 'j': {        // (anfitrião) um amigo entrou
        const peer = this.peers.get(from);
        if (!host || !peer) return;
        if (m.v !== DERIVA_VERSION) { this.sendTo(peer, { t: 'bye', why: 'versao' }, true); return; }
        peer.style = m.style;
        const pl = this.addPlayer(from, peer.slot, m.style);
        const hp = G.player;
        if (pl) { pl.x = hp.x; pl.y = hp.y; pl.aboard = hp.aboard; }
        this.welcome(peer);
        this.toAll({ t: 'pj', id: from, slot: peer.slot, style: m.style }, true, from);
        HUD.toast('Um amigo entrou', this.summary().toLowerCase());
        break;
      }
      case 'w':          // (amigo) entrou na expedição do anfitrião
        if (host) return;
        this.mySlot = m.slot | 0;
        this.players.clear(); this.enemies.clear();
        G.startCoopGuest(m);
        for (const id in m.players) this.addPlayer(id, m.players[id].slot, m.players[id].style);
        this.order = m.O || [];
        this.joined = true; this.failed = false; this.status = '';
        break;
      case 'pj': if (!host) this.addPlayer(m.id, m.slot, m.style); break;
      case 'pl': if (!host) { this.players.delete(m.id); HUD.toast('Um amigo saiu', this.summary().toLowerCase()); } break;
      case 'p': {        // (anfitrião) estado de um amigo
        if (!host) return;
        const pl = this.players.get(from);
        if (pl) this.unpackPlayer(pl, m.s);
        if (m.B && this.driverId() === from) this.boatIn = { s: m.B, at: performance.now() };
        break;
      }
      case 's': {        // (amigo) foto do mundo
        if (host || !this.joined) return;
        for (const id in m.P) { if (id !== this.id) this.unpackPlayer(this.players.get(id), m.P[id]); }
        this.order = m.O || [];
        if (m.B && !this.amDriver()) this.boatIn = { s: m.B, at: performance.now() };
        if (m.E) this.applyEnemies(m.E);
        break;
      }
      case 'g': if (!host && this.joined) this.applyWorld(m.g, false); break;
      case 'f':
        this.fruitGone(m.id);
        if (host) this.toAll({ t: 'f', id: m.id }, true, from);
        break;
      case 'dr': if (!host) this.addDrop(m); break;
      case 'h': {        // (anfitrião) golpe de um amigo num inimigo
        if (!host) return;
        const e = G.activeEnemies.find(x => x.id === m.e);
        if (e && !e.dead) hitEnemy(e, m.d, m.x, m.y, !!m.H, true);
        break;
      }
      case 'hu': if (!host) hurtPlayer(G.player, m.d, m.x, m.y, m.c); break;
      case 'rv':
        if (host && m.who && m.who !== this.id) { this.sendTo(this.peers.get(m.who), { t: 'rv' }, true); break; }
        G.revived();
        break;
      case 'end':
        if (host) this.endAll(m.why);
        else G.endCoop(m.why);
        break;
      case 'bye': this.dropPeer(from, 'saiu'); break;
    }
  },

  // ---------- passo fixo ----------
  update(dt) {
    if (!this.role) return;
    const now = performance.now();
    const q = this.inbox; this.inbox = [];
    for (const [from, m] of q) { try { this.onData(from, m); } catch (e) { console.warn('online:', e); } }
    if (!this.role) return;
    for (const peer of [...this.peers.values()]) {
      if (!peer.open && !peer.relay && now - peer.t0 > 9000) this.toRelay(peer, true);
      if (peer.open && now - peer.last > NET_TIMEOUT) this.dropPeer(peer.id, 'caiu');
      if (!this.role) return;
    }
    // amigo: chama o anfitrião até ele responder
    if (this.role === 'guest' && !this.peers.size && !this.failed) {
      this.helloT -= dt;
      if (Signal.ready && this.helloT <= 0) { this.helloT = 2; this.helloN++; Signal.send({ t: 'hi', from: this.id, v: DERIVA_VERSION }); }
      if (this.helloN > 8) this.fail('SALA NÃO ENCONTRADA. CONFIRA O CÓDIGO COM SEU AMIGO.');
    }
    const G = Game;
    if (!G.player || (G.mode !== 'play' && G.mode !== 'pause')) return;
    if (this.role === 'guest' && !this.joined) return;
    if (this.role === 'host') {
      this.updateOrder();
      // todos caídos: acaba para todo mundo
      if ((this.checkT -= dt) <= 0) {
        this.checkT = 0.5;
        const all = [G.player, ...this.players.values()];
        if (all.every(x => x.downed || x.dead)) this.endAll('TODOS CAÍRAM');
      }
      if ((this.worldT -= dt) <= 0) { this.worldT = 1; this.toAll({ t: 'g', g: this.worldState() }, true); }
    }
    // estados: 15 por segundo direto, 8 pelo servidor
    let snap = null;
    for (const peer of this.peers.values()) {
      if (!peer.open) continue;
      if ((peer.sendT -= dt) > 0) continue;
      peer.sendT = peer.relay ? 1 / 8 : 1 / 15;
      if (this.role === 'host') {
        if (!snap) {
          const P = {}; P[this.id] = this.packPlayer(G.player);
          for (const [id, pl] of this.players) if (pl.last) P[id] = pl.last;
          snap = { t: 's', P, O: this.order, B: this.packBoat(G.boat), E: this.packEnemies() };
        }
        this.sendTo(peer, snap, false);
      } else {
        const msg = { t: 'p', s: this.packPlayer(G.player) };
        if (this.amDriver()) msg.B = this.packBoat(G.boat);
        this.sendTo(peer, msg, false);
      }
    }
  },
  // náufragos dos outros: andam até a posição recebida; no barco, sentam no banco deles
  stepPlayers(dt, b) {
    const k = 1 - Math.exp(-14 * dt);
    for (const pl of this.players.values()) {
      if (!pl.placed) continue;
      if (pl.aboard && !b.sunk) seatAt(pl, b, this.seatIndex(pl.netId));
      else { pl.x += (pl.tx - pl.x) * k; pl.y += (pl.ty - pl.y) * k; }
      pl.crew = pl.aboard && this.seatIndex(pl.netId) > 0;
      Naufrago.updateCloth(pl, b, dt);
    }
  },
  // amigo caído perto: segurar E levanta (1,6 s)
  stepRevive(dt, p) {
    this.reviveWho = null;
    if (p.dead || p.downed || p.aboard) { this.reviveT = 0; return null; }
    let best = null, bd = 24;
    for (const pl of this.players.values()) {
      if (!pl.downed || pl.aboard || pl.dead) continue;
      const d = Math.hypot(pl.x - p.x, pl.y - p.y);
      if (d < bd) { bd = d; best = pl; }
    }
    if (!best) { this.reviveT = 0; return null; }
    this.reviveWho = best;
    if (Input.isDown('interact')) {
      this.reviveT += dt;
      if (this.reviveT >= 1.6) { this.reviveT = 0; best.downed = false; this.reviveSent(best.netId); HUD.popup('DE PÉ!', best.x, best.y - 28, '#9fd27a'); tocarSom('levantar'); Registro.unlock('ninguem'); }
    } else this.reviveT = Math.max(0, this.reviveT - dt * 2);
    return best;
  },

  // ---------- tela de entrar com código ----------
  typeKey(e) {
    if (Game.mode !== 'join') return false;
    if (e.key === 'Backspace') { this.typed = this.typed.slice(0, -1); this.failed = false; return true; }
    if (e.key === 'Enter') { if (this.typed.length === 5) this.joinRoom(this.typed); return true; }
    if (e.key === 'Escape') { Game.toTitle(); return true; }
    if ((e.ctrlKey || e.metaKey) && (e.key === 'v' || e.key === 'V')) return false;   // colar: vem pelo evento de colar
    if (e.key && e.key.length === 1) {
      const c = netCleanCode(e.key);
      if (c && this.typed.length < 5) { this.typed += c; this.failed = false; }
      return true;
    }
    return false;
  },
  paste(text) {
    if (Game.mode !== 'join') return;
    this.typed = netCleanCode(text); this.failed = false;
    if (this.typed.length === 5) this.joinRoom(this.typed);
  },
};
