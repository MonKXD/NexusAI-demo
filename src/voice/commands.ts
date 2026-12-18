// Voice commands: navigation only. A spoken sentence can open a screen the
// person could already open by tapping. It can never pay, open a gate, send a
// notice or change anything.

export type VoiceRole = 'resident' | 'super' | 'admin' | 'guard' | 'facility' | 'accountant';

export interface VoiceTarget {
  path: string;
  label: string;
  words: string[]; // any of these phrases in the sentence picks this screen
  roles: VoiceRole[]; // who may go there (same as the routes in App.tsx)
}

const ALL: VoiceRole[] = ['resident', 'super', 'admin', 'guard', 'facility', 'accountant'];
const BROWSE: VoiceRole[] = ['resident', 'admin', 'guard', 'facility', 'accountant'];

export const TARGETS: VoiceTarget[] = [
  { path: '/home', label: 'Home', words: ['home', 'main screen', 'start'], roles: ALL },
  { path: '/alerts', label: 'Alerts', words: ['alert', 'notification', 'notice'], roles: ALL },
  { path: '/more', label: 'More', words: ['more', 'menu'], roles: ALL },
  { path: '/sensors', label: 'Sensors', words: ['sensor', 'live reading'], roles: ['resident'] },
  { path: '/monitor', label: 'Monitor', words: ['monitor', 'sensor', 'live reading'], roles: ['admin', 'super'] },
  { path: '/complaints', label: 'Complaints', words: ['complaint', 'my request'], roles: ['resident'] },
  { path: '/complaints/new', label: 'New complaint', words: ['new complaint', 'raise a complaint', 'report a problem', 'report problem'], roles: ['resident'] },
  { path: '/tasks', label: 'Tasks', words: ['task', 'job'], roles: ['facility'] },
  { path: '/plant', label: 'Plant', words: ['plant', 'pump', 'device'], roles: ['facility'] },
  { path: '/requests', label: 'Requests', words: ['approval', 'join request', 'request'], roles: ['admin', 'super'] },
  { path: '/societies', label: 'Societies', words: ['societies', 'society list'], roles: ['super'] },
  { path: '/visitors', label: 'Visitors', words: ['visitor', 'guest', 'pass'], roles: BROWSE },
  { path: '/gate', label: 'Gate', words: ['gate'], roles: ['guard', 'admin', 'facility'] },
  { path: '/dues', label: 'Dues', words: ['dues', 'pending payment'], roles: ['accountant'] },
  { path: '/invoices', label: 'Invoices', words: ['invoice', 'bill'], roles: ['accountant'] },
  { path: '/reminders', label: 'Reminders', words: ['reminder'], roles: ['accountant', 'admin'] },
  { path: '/payments', label: 'Payments', words: ['payment', 'maintenance', 'pay bill', 'my bills', 'bills'], roles: ['resident', 'admin'] },
  { path: '/analytics', label: 'Analytics', words: ['analytic', 'report', 'chart'], roles: ['admin', 'accountant'] },
  { path: '/amenities', label: 'Amenities', words: ['amenity', 'amenities', 'club house', 'clubhouse', 'booking'], roles: BROWSE },
  { path: '/parking', label: 'Parking', words: ['parking', 'park'], roles: BROWSE },
  { path: '/water', label: 'Water', words: ['water', 'tank'], roles: BROWSE },
  { path: '/electricity', label: 'Electricity', words: ['electric', 'power', 'light'], roles: BROWSE },
  { path: '/devices', label: 'Devices', words: ['device', 'sensor board', 'esp'], roles: ['admin', 'facility'] },
  { path: '/hardware', label: 'Hardware', words: ['hardware', 'wiring'], roles: ['admin', 'facility'] },
  { path: '/cameras', label: 'Cameras', words: ['camera', 'cctv'], roles: ['admin', 'facility', 'guard'] },
  { path: '/camera-phone', label: 'Phone camera', words: ['phone camera', 'use phone as camera'], roles: BROWSE },
  { path: '/twin', label: '3D view', words: ['3d', 'three d', 'digital twin', 'twin', 'building view', 'model'], roles: BROWSE },
  { path: '/society', label: 'Society', words: ['society', 'towers', 'flats', 'directory'], roles: BROWSE },
  { path: '/society/manage', label: 'Manage society', words: ['manage society', 'edit society', 'manage towers'], roles: ['admin'] },
];

export type VoiceResult =
  | { kind: 'go'; path: string; label: string }
  | { kind: 'refused'; text: string }
  | { kind: 'denied'; label: string }
  | { kind: 'unknown' };

// Words that mean "do something", not "show me". We say no to these.
const ACTIONS = /\b(pay now|pay my|open the gate|open gate|close the gate|close gate|unlock|lock|approve|reject|delete|remove|send|transfer|turn on|turn off|switch on|switch off|start the pump|stop the pump)\b/;

function clean(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9/\s]/g, ' ').replace(/\s+/g, ' ').trim();
}

function has(sentence: string, word: string): boolean {
  return (' ' + sentence + ' ').includes(' ' + word) || sentence.includes(word);
}

export function parseCommand(text: string, role: VoiceRole): VoiceResult {
  const s = clean(text);
  if (!s) return { kind: 'unknown' };
  if (ACTIONS.test(s)) {
    return { kind: 'refused', text: 'Voice only opens screens. Please do that by tapping.' };
  }
  // Longer phrases first, so "new complaint" beats "complaint".
  let best: { t: VoiceTarget; len: number } | null = null;
  for (const t of TARGETS) {
    for (const w of t.words) {
      if (has(s, w) && (!best || w.length > best.len || (w.length === best.len && t.roles.includes(role) && !best.t.roles.includes(role)))) {
        best = { t, len: w.length };
      }
    }
  }
  if (!best) return { kind: 'unknown' };
  // The same word can fit two screens for different roles (sensors / monitor).
  // Prefer a screen this role may open.
  let pick = best.t;
  if (!pick.roles.includes(role)) {
    const alt = TARGETS.find((t) => t.roles.includes(role) && t.words.some((w) => has(s, w) && w.length === best!.len));
    if (alt) pick = alt;
  }
  if (!pick.roles.includes(role)) return { kind: 'denied', label: pick.label };
  return { kind: 'go', path: pick.path, label: pick.label };
}
