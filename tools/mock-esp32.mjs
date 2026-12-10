// Fake ESP32 for testing. It never touches real hardware, and every reading says demo: true.
// Usage: node tools/mock-esp32.mjs [normal|fire|disconnected|frozen] [port]
// Change mode while running:  POST /mode/fire   (or normal, disconnected, frozen, down)
//   normal        healthy readings
//   fire          fireDetected true
//   disconnected  every sensor reports null (board is up, sensors are not)
//   frozen        uptimeMs stops increasing (the board is stuck)
//   down          the server stops answering (simulates Wi-Fi loss)
import http from 'node:http';

let mode = process.argv[2] || 'normal';
const port = Number(process.argv[3] || process.env.PORT || 8080);
const start = Date.now();
let frozenAt = null;
const jitter = (base, range) => Number((base + (Math.random() - 0.5) * range).toFixed(2));

http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', '*');
  if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
  const m = /^\/mode\/(\w+)$/.exec(req.url || '');
  if (req.method === 'POST' && m) {
    mode = m[1];
    frozenAt = mode === 'frozen' ? Date.now() - start : null;
    res.writeHead(200); return res.end(`mode ${mode}`);
  }
  if (req.url !== '/readings') { res.writeHead(404); return res.end('Use /readings'); }
  if (mode === 'down') { return req.socket.destroy(); }
  const off = mode === 'disconnected';
  const v = (base, range) => (off ? null : jitter(base, range));
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({
    deviceId: 'MOCK-ESP32', uptimeMs: frozenAt ?? Date.now() - start, demo: true,
    voltage: v(230, 4), current: v(2.5, 0.4), power: v(560, 40), energy: v(12.4, 0),
    flowRate: v(4.8, 0.6), totalWater: v(128, 0), pressure: v(2.8, 0.2),
    tankLevel: v(72, 2), turbidityVoltage: v(3.9, 0.1),
    fireDetected: off ? null : mode === 'fire',
  }));
}).listen(port, '127.0.0.1', () => console.log(`Mock ESP32 (${mode}) at http://127.0.0.1:${port}/readings`));
