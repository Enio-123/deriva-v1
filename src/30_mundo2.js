// ============================================================
// ETAPAS 4 A 6: ligação das partes novas com o jogo
// Cada parte (nadar e mergulhar, masmorras, chefes, ilhas novas,
// Olho do Mar) se registra aqui com os ganchos que usa:
//   reset, snapshot/restore (salvar), update (a cada passo no mar),
//   prompts (aviso de E), emit (desenho no mundo), drawHud,
//   fogExtra (neblina a mais) e saveSpot (onde voltar ao continuar).
// ============================================================
const Mundo2 = {
  parts: [],
  add(name, part) { part.name = name; this.parts.push(part); return part; },
  each(fn, a, b, c, d, e, f) { for (const p of this.parts) if (p[fn]) p[fn](a, b, c, d, e, f); },
  reset() { this.each('reset'); },
  snapshot() { const o = {}; for (const p of this.parts) if (p.snapshot) o[p.name] = p.snapshot(); return o; },
  restore(o) { if (!o) return; for (const p of this.parts) if (p.restore && o[p.name]) p.restore(o[p.name]); },
  update(dt, G) { this.each('update', dt, G); },
  // o primeiro que mostrar um aviso ganha (os outros esperam)
  prompts(G, p, b) { for (const q of this.parts) if (q.prompts && q.prompts(G, p, b)) return true; return false; },
  emit(G, ground, top, casters, lights, inView) { this.each('emit', G, ground, top, casters, lights, inView); },
  drawHud(hud, g, W, H, ty) { for (const q of this.parts) if (q.drawHud) { const r = q.drawHud(hud, g, W, H, ty); if (typeof r === 'number') ty = r; } return ty; },
  fogExtra(G) { let f = 0; for (const q of this.parts) if (q.fogExtra) f += q.fogExtra(G) || 0; return f; },
  saveSpot(G) { for (const q of this.parts) if (q.saveSpot) { const s = q.saveSpot(G); if (s) return s; } return null; },
  // carta: marcas das partes (Fossa do Kraken, Olho do Mar); masmorra aparece quando a ilha já foi vista
  mapMarks(C, g) { this.each('mapMarks', C, g); },
  knownDungeon(isl) { return true; },
};
