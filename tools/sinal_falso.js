// Servidor de sinal falso para testar o online sem o Supabase (que a nuvem de teste não alcança).
// Fala o mesmo protocolo do Supabase Realtime (Phoenix, JSON, vsn 1.0.0): phx_join, heartbeat e broadcast.
// uso: node tools/sinal_falso.js [porta]   (precisa do pacote ws: WS_PATH aponta para ele se não estiver instalado aqui)
let WebSocketServer;
try { ({ WebSocketServer } = require(process.env.WS_PATH || 'ws')); } catch (e) { ({ WebSocketServer } = require('/tmp/tst/node_modules/ws')); }

function start(port) {
  const topics = new Map();   // tópico -> Set de sockets
  const stats = { joins: 0, broadcasts: 0 };
  const wss = new WebSocketServer({ port });
  wss.on('connection', ws => {
    ws.topics = new Set();
    ws.on('message', data => {
      let m; try { m = JSON.parse(String(data)); } catch (e) { return; }
      const reply = (status) => ws.send(JSON.stringify({ event: 'phx_reply', topic: m.topic, ref: m.ref, join_ref: m.join_ref, payload: { status, response: {} } }));
      if (m.event === 'heartbeat') { reply('ok'); return; }
      if (m.event === 'phx_join') {
        stats.joins++;
        if (!topics.has(m.topic)) topics.set(m.topic, new Set());
        topics.get(m.topic).add(ws); ws.topics.add(m.topic);
        ws.self = !!(m.payload && m.payload.config && m.payload.config.broadcast && m.payload.config.broadcast.self);
        reply('ok');
        return;
      }
      if (m.event === 'broadcast' && m.payload) {
        stats.broadcasts++;
        const out = JSON.stringify({ event: 'broadcast', topic: m.topic, ref: null, payload: { event: m.payload.event, payload: m.payload.payload, type: 'broadcast' } });
        for (const s of topics.get(m.topic) || []) if ((s !== ws || ws.self) && s.readyState === 1) s.send(out);
      }
    });
    ws.on('close', () => { for (const t of ws.topics) { const set = topics.get(t); if (set) set.delete(ws); } });
  });
  return { wss, stats, close: () => new Promise(r => wss.close(r)) };
}
module.exports = { start };
if (require.main === module) { const port = +(process.argv[2] || 4001); start(port); console.log('sinal falso na porta', port); }
