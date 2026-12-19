// A private problem log. It stays on this device (no server, no cost). Nothing is sent anywhere:
// the person can copy the report and send it to whoever helps with the app.
export interface ProblemEntry { at: number; kind: 'error' | 'promise' | 'screen'; message: string; where: string; count: number }

export const LOG_KEY = 'nexus.problems';
export const MAX_ENTRIES = 50;

/** Removes anything that could identify a person or act as a secret. */
export function scrub(text: string): string {
  return text
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '[email]')
    .replace(/https?:\/\/[^\s)'"]+/g, (u) => { try { const x = new URL(u); return `${x.origin}${x.pathname}`; } catch { return '[link]'; } }) // drop ?query and #hash
    .replace(/\+?\d[\d\s-]{7,}\d/g, '[number]')
    .replace(/\b[A-Za-z0-9_-]{24,}\b/g, '[id]')
    .slice(0, 300);
}

/** Only the file name and line of the first stack line, not the whole path. */
export function whereOf(stack: string | undefined): string {
  const line = (stack ?? '').split('\n').find((l) => /:\d+:\d+/.test(l));
  const m = line?.match(/([^/\\\s(]+):(\d+):\d+/);
  return m ? `${m[1]}:${m[2]}` : '';
}

export function readLog(): ProblemEntry[] {
  try {
    const v = JSON.parse(localStorage.getItem(LOG_KEY) ?? '[]') as unknown;
    return Array.isArray(v) ? (v as ProblemEntry[]).filter((e) => e && typeof e.message === 'string') : [];
  } catch { return []; }
}
function save(list: ProblemEntry[]) { try { localStorage.setItem(LOG_KEY, JSON.stringify(list.slice(-MAX_ENTRIES))); } catch { /* storage full or blocked: skip */ } }

export function record(kind: ProblemEntry['kind'], message: string, stack?: string, now = Date.now()) {
  const list = readLog();
  const msg = scrub(message || 'Unknown problem');
  const where = whereOf(stack);
  const last = list[list.length - 1];
  if (last && last.message === msg && last.where === where && last.kind === kind) { last.count += 1; last.at = now; }
  else list.push({ at: now, kind, message: msg, where, count: 1 });
  save(list);
  window.dispatchEvent(new Event(LOG_EVENT));
}
export const LOG_EVENT = 'nexus:problems';
export function clearLog() { try { localStorage.removeItem(LOG_KEY); } catch { /* ignore */ } window.dispatchEvent(new Event(LOG_EVENT)); }

/** Starts listening once. Safe to call twice. */
let started = false;
export function startProblemLog() {
  if (started) return;
  started = true;
  window.addEventListener('error', (e) => record('error', e.message, e.error?.stack));
  window.addEventListener('unhandledrejection', (e) => { const r = e.reason as { message?: string; stack?: string } | string | undefined; record('promise', typeof r === 'string' ? r : r?.message ?? 'Unhandled promise problem', typeof r === 'object' ? r?.stack : undefined); });
}

export function reportText(list: ProblemEntry[], info: { version: string; agent: string }): string {
  const lines = list.slice(-20).map((e) => `${new Date(e.at).toISOString()} ${e.kind} x${e.count} ${e.where} ${e.message}`);
  return [`Nexus AI problem report (no personal data)`, `App ${info.version}`, `Device ${info.agent.slice(0, 120)}`, '', ...(lines.length ? lines : ['No problems recorded.'])].join('\n');
}
