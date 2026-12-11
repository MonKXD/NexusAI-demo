// Which addresses the desktop app may read sensor data from. Only the local network, never the internet.
// Used by the main process before it makes any request on behalf of the page.
function isPrivateHost(host) {
  if (host === 'localhost') return true;
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!m) return false;
  const [a, b, c, d] = m.slice(1).map(Number);
  if ([a, b, c, d].some((n) => n > 255)) return false;
  return a === 10 || a === 127 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31) || (a === 169 && b === 254);
}

function isAllowedSensorUrl(raw) {
  let u;
  try { u = new URL(String(raw)); } catch { return false; }
  if (u.protocol !== 'http:') return false; // the board speaks plain http
  if (u.username || u.password) return false;
  return isPrivateHost(u.hostname);
}

module.exports = { isAllowedSensorUrl, isPrivateHost };
