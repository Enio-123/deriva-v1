// ============================================================
// ETAPA 3 (fim): RESGATE E ESCOLTA
// Resgate: o náufrago espera acenando na praia da ilha marcada. Chegue
// a pé e aperte E: ele vai junto, e o contrato paga no próximo porto.
// Escolta: o mercante navega até o porto marcado desviando da terra.
// Fique a menos de 600 m dele; longe por 25 s, o contrato se perde.
// ============================================================
const Contratos = {
  update(dt, G) {
    if (G.scene !== 'mar') return;
    const p = G.player, b = G.boat, ref = p.aboard ? b : p;
    // náufrago na praia (só as ilhas perto)
    this.cast = null;
    for (const st of G.nearIslands || []) { const c = Porto.rescueTarget(st); if (c) { this.cast = c; break; } }
    // escolta sem mercante (jogo carregado): ele volta para perto do barco
    this.respT = (this.respT || 0) + dt;
    if (this.respT > 3) {
      this.respT = 0;
      for (const c of Inv.d.contratos) if (!c.done && c.kind === 'escolta' && !Mar.traffic.some(m => m.escort === c.id)) Porto.startEscort(c);
    }
    // mercante da escolta
    for (let i = Mar.traffic.length - 1; i >= 0; i--) {
      const m = Mar.traffic[i];
      if (!m.escort) continue;
      const c = Inv.d.contratos.find(k => k.id === m.escort && !k.done);
      if (!c) { Mar.traffic.splice(i, 1); continue; }
      // rumo: o porto (desvio da terra fica com o mar)
      const want = Math.atan2(m.ty - m.y, m.tx - m.x);
      m.ang += clamp(angDiff(m.ang, want), -0.5, 0.5) * dt * 0.6;
      m.prog = Math.hypot(m.tx - m.x, m.ty - m.y);
      // espera quem escolta: devagar quando você fica para trás
      const d = Math.hypot(m.x - ref.x, m.y - ref.y);
      m.v = d > 360 ? 12 : 24;
      if (d > 600) { m.farT = (m.farT || 0) + dt; if (m.farT > 25) { c.done = true; c.failed = true; Mar.traffic.splice(i, 1); HUD.toast('Contrato perdido', 'O mercante seguiu sem você'); tocarSom('nada'); continue; } }
      else m.farT = 0;
      const isl = islandAt(...c.to.split(',').map(Number));
      if (isl && m.prog < isl.r + 90) {
        c.arrived = true; c.done = true; Inv.d.conchas += c.reward;
        tocarSom('achado'); HUD.toast('Contrato cumprido', '+' + c.reward + ' conchas: o mercante chegou');
        if (Mar.waypoint && Mar.waypoint.label === c.n) Mar.waypoint = null;
        Mar.traffic.splice(i, 1);
      }
    }
  },
  prompts(G, p, b) {
    const C = this.cast;
    if (!C || p.aboard || p.dead || Math.hypot(C.x - p.x, C.y - p.y) > 18) return false;
    G.prompt = 'RESGATAR O NÁUFRAGO';
    if (Input.wasPressed('interact')) {
      Input.consume('interact');
      C.c.rescued = true; tocarSom('achado');
      HUD.toast('Náufrago resgatado', 'Leve a qualquer porto para receber');
      for (const st of G.nearIslands) if (st.castaway === C) st.castaway = null;
      this.cast = null;
    }
    return true;
  },
  emit(G, ground, top, casters, lights, inView) {
    const C = this.cast;
    if (C && inView(C.x, C.y)) { const n = (Sprites.defs.npc_naufrago || []).length || 1; ground.push({ k: C.y, def: Sprites.get('npc_naufrago', Math.floor(G.time * 4) % n), x: C.x, y: C.y, z: heightAt(C.x, C.y) }); }
    for (const m of Mar.traffic) if (m.escort && inView(m.x, m.y)) lights.push({ x: m.x, y: m.y, z: 20, r: 40, c: [0.4, 0.9, 0.5], pri: 0 });
  },
  drawHud(hud, g, W, H, ty) {
    if (Game.scene !== 'mar') return ty;
    const m = Mar.traffic.find(x => x.escort);
    if (!m) return ty;
    const p = Game.player, ref = p.aboard ? Game.boat : p, d = Math.round(Math.hypot(m.x - ref.x, m.y - ref.y));
    hud.stext('MERCANTE A ' + d + ' M' + (m.farT > 0 ? '  ·  VOLTE (' + Math.ceil(25 - m.farT) + ' S)' : ''), W - 8, ty + 2, m.farT > 0 ? '#e7b0a6' : '#8fc08a', 1, 'right');
    return ty + 10;
  },
};
Mundo2.add('contratos', {
  update: (dt, G) => Contratos.update(dt, G),
  prompts: (G, p, b) => Contratos.prompts(G, p, b),
  emit: (G, ground, top, casters, lights, inView) => Contratos.emit(G, ground, top, casters, lights, inView),
  drawHud: (h, g, W, H, ty) => Contratos.drawHud(h, g, W, H, ty),
});
