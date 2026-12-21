'use strict';
// ============================================================
// CONFIGURAÇÃO
// ============================================================
const DERIVA_VERSION = '0.2.0';

// Online (etapa 5). Preencha para ativar o coop.
const SUPABASE_URL = '';
const SUPABASE_ANON_KEY = '';

// Resolução interna em pixels (o jogo inteiro é desenhado nela e ampliado sem borrão)
const VIEW_W = 480, VIEW_H = 270;
// Margem desenhada fora da tela para sombras e reflexos não "estourarem" na borda
const MARGIN = 32;
const RW = VIEW_W + MARGIN * 2;   // 544 unidades do mundo
const RH = VIEW_H + MARGIN * 2;   // 334
// Densidade de pixels: 2 = 960x540 (padrão, 4 vezes mais pixels), 1 = 480x270 (PC fraco).
// O mundo continua medido nas mesmas unidades; só muda quantos pixels cada unidade tem.
// Lida antes de tudo começar; trocar reinicia o jogo. O endereço (#px=1) vale mesmo onde o
// navegador não deixa salvar opções (página dentro de outra, modo anônimo).
const PX_HASH = (() => { try { const m = /(?:^#|&)px=([12])(?:&|$)/.exec(location.hash || ''); return m ? +m[1] : 0; } catch (e) { return 0; } })();
const PX = (() => {
  if (PX_HASH) return PX_HASH;
  try { const v = JSON.parse(localStorage.getItem('deriva:config') || 'null'); if (v && v.data && (v.data.px === 1 || v.data.px === 2)) return v.data.px; } catch (e) { }
  return 2;
})();
// reinicia com outra densidade (guarda no endereço também)
function reloadWithPx(px) {
  try { location.hash = 'px=' + px; } catch (e) { }
  location.reload();
}
const PW = RW * PX, PH = RH * PX;  // tamanho dos buffers de desenho em pixels

// Mundo
const CELL = 1024;                // pedaço de mar: 64 x 64 tiles de 16 px
const DAY_LENGTH = 480;           // ciclo de dia e noite em segundos (8 min)

// Tipos de ilha implementados nesta etapa (os outros 4 chegam na etapa 3)
const BIOME_NAMES = ['Dunas Vivas', 'Ilha Vermelha', 'Mata Selvagem', 'Ilha Vulcânica', 'Cidade Afundada', 'Recife das Ondas', 'Bosque de Esporos', 'Cemitério de Navios'];
const BIOME_AMP = [12, 16, 20, 30, 8, 7, 18, 10];

const STORAGE_PREFIX = 'deriva:';
