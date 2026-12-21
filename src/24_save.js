// ============================================================
// SALVAR E SAIR
// A expedição fica guardada no navegador para continuar depois
// (Pausa > Salvar e sair, e salvamento automático). Morrer apaga o
// salvamento: a expedição recomeça do zero, como no roguelike.
// O mundo sai da semente, então basta guardar a semente, o náufrago,
// o barco, a hora, o clima e o que já foi achado e pego.
// ============================================================
const SAVE_VERSION = 1;
const SAVE_AUTO_EVERY = 120;   // segundos entre salvamentos automáticos

const Save = {
  slot: 1,
  autoT: 0,
  warned: false,
  key(slot) { return STORAGE_PREFIX + 'expedicao' + (slot || this.slot); },

  // lê sem mudar nada; null se não houver salvamento válido
  peek(slot) {
    try {
      const raw = localStorage.getItem(this.key(slot));
      if (!raw) return null;
      const d = JSON.parse(raw);
      return d && d.v === SAVE_VERSION && d.player && d.boat ? d : null;
    } catch (e) { return null; }
  },
  has(slot) { return !!this.peek(slot); },

  snapshot(G) {
    const p = G.player, b = G.boat, W = G.weather;
    const pick = (o, keys) => { const r = {}; for (const k of keys) if (o[k] !== undefined && typeof o[k] !== 'object') r[k] = o[k]; return r; };
    const d = {
      v: SAVE_VERSION, at: Date.now(), build: DERIVA_VERSION,
      seed: WORLD_SEED,
      style: Object.assign({}, Character.style),
      day: G.day(), islands: G.stats.islands, race: raceOf(Character.style).name,
      game: {
        tod: G.tod, elapsed: G.elapsed, time: G.time, windAng0: G.windAng0, windSpd: G.windSpd,
        wState: G.wState, wTimer: G.wTimer, expeditionSpawns: G.expeditionSpawns,
        weather: { cloud: W.cloud, rain: W.rain, storm: W.storm, fog: W.fog },
        stats: Object.assign({}, G.stats), hints: Object.assign({}, G.hintsShown),
      },
      player: pick(p, ['x', 'y', 'aboard', 'hp', 'maxHp', 'food', 'foodT', 'starveT', 'lantern', 'wet', 'wetLow',
        'dirt', 'dirtType', 'shield', 'shieldT', 'livesLeft', 'burnT', 'oct', 'aim', 'moveAng']),
      boat: pick(b, ['x', 'y', 'ang', 'v', 'sail', 'hull', 'hullMax', 'water', 'fire', 'furl', 'boom', 'sailDir']),
      collected: [...World.collected], visited: [...World.visited],
      // etapas novas: porão, melhorias, coleção da expedição, carta, contratos, masmorras e chefes
      ext: { inv: Inv.snapshot(), mar: Mar.snapshot(), porto: Porto.snapshot(), m2: Mundo2.snapshot() },
    };
    // dentro de masmorra, mergulho ou porto: volta para o lugar de onde entrou
    const spot = Mundo2.saveSpot(G);
    if (spot) Object.assign(d.player, spot);
    return d;
  },

  // por que: 'sair' (Pausa > Salvar e sair), 'auto' ou 'ilha'; true se guardou
  write(G, why) {
    if (!G.player || G.player.dead || G.mode === 'title' || G.mode === 'dead' || G.mode === 'boot') return false;
    this.autoT = 0;
    try {
      localStorage.setItem(this.key(), JSON.stringify(this.snapshot(G)));
      return true;
    } catch (e) {
      if (!this.warned || why === 'sair') HUD.toast('Não deu para salvar aqui', 'Este navegador não deixa guardar dados');
      this.warned = true;
      return false;
    }
  },
  clear(slot) { try { localStorage.removeItem(this.key(slot)); } catch (e) { } },

  // salvamento automático a cada 2 minutos de jogo
  tick(G, dt) {
    this.autoT += dt;
    if (this.autoT >= SAVE_AUTO_EVERY) this.write(G, 'auto');
  },

  // texto curto do salvamento para o menu: "Gato marinheiro, dia 3, 5 ilhas"
  describe(d) {
    if (!d) return '';
    return (d.race || '') + ', dia ' + (d.day || 1) + ', ' + (d.islands || 0) + (d.islands === 1 ? ' ilha' : ' ilhas');
  },
};
