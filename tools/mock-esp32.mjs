// Fake ESP32 for testing. Usage: node tools/mock-esp32.mjs [normal|fire|disconnected]
import http from 'node:http';

const mode = process.argv[2] || 'normal';
const start = Date.now();
const jitter = (base, range) => Number((base + (Math.random() - 0.5) * range).toFixed(2));

http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  if (req.url !== '/readings') { res.writeHead(404); return res.end('Use /readings'); }
  const off = mode === 'disconnected';
  const v = (base, range) => (off ? null : jitter(base, range));
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({
    deviceId: 'MOCK-ESP32', uptimeMs: Date.now() - start, demo: true,
    voltage: v(230, 4), current: v(2.5, 0.4), power: v(560, 40), energy: v(12.4, 0),
    flowRate: v(4.8, 0.6), totalWater: v(128, 0), pressure: v(2.8, 0.2),
    tankLevel: v(72, 2), turbidityVoltage: v(3.9, 0.1),
    fireDetected: off ? null : mode === 'fire',
  }));
}).listen(8080, () => console.log(`Mock ESP32 (${mode}) at http://localhost:8080/readings`));
