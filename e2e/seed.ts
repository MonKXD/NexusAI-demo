// Fills the local emulator with test societies and people. Emulator only: these passwords are throwaway.
const AUTH = 'http://127.0.0.1:9099';
const FS = 'http://127.0.0.1:8081';
const PROJECT = 'demo-nexus';
export const PASSWORD = 'Test-pass-1';

export const SOCIETIES = [
  { id: 's1', name: 'Sunrise Heights' },
  { id: 's2', name: 'Lakeview Residency' },
];

export const PEOPLE = [
  { key: 'super', role: 'superAdmin', societyId: 's1', name: 'Sam Super' },
  { key: 'admin1', role: 'societyAdmin', societyId: 's1', name: 'Asha Admin' },
  { key: 'admin2', role: 'societyAdmin', societyId: 's2', name: 'Lena Lakeview' },
  { key: 'resident', role: 'resident', societyId: 's1', name: 'Ravi Resident' },
  { key: 'guard', role: 'guard', societyId: 's1', name: 'Gita Guard' },
  { key: 'facility', role: 'facility', societyId: 's1', name: 'Farid Facility' },
  { key: 'accountant', role: 'accountant', societyId: 's1', name: 'Anu Accountant' },
  { key: 'maintenance', role: 'maintenance', societyId: 's1', name: 'Manoj Maintenance' },
  { key: 'visitor', role: 'visitor', societyId: 's1', name: 'Vik Visitor' },
  { key: 'device', role: 'device', societyId: 's1', name: 'Sensor board' },
] as const;

export const emailOf = (key: string) => `${key}@e2e.test`;

const str = (v: string) => ({ stringValue: v });

async function must(res: Response, what: string) {
  if (!res.ok) throw new Error(`${what} failed: ${res.status} ${await res.text()}`);
  return res;
}

export async function createAccount(email: string) {
  const res = await must(
    await fetch(`${AUTH}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email, password: PASSWORD, returnSecureToken: false }),
    }),
    `create ${email}`,
  );
  return (await res.json()).localId as string;
}

type FsValue = Record<string, unknown>;
export async function writeDoc(path: string, fields: Record<string, FsValue>) {
  await must(
    await fetch(`${FS}/v1/projects/${PROJECT}/databases/(default)/documents/${path}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json', authorization: 'Bearer owner' }, // owner token skips the rules
      body: JSON.stringify({ fields }),
    }),
    `write ${path}`,
  );
}

async function waitFor(url: string) {
  for (let i = 0; i < 60; i++) {
    try { await fetch(url); return; } catch { await new Promise((r) => setTimeout(r, 500)); }
  }
  throw new Error(`Emulator not reachable at ${url}`);
}

export async function seed() {
  await waitFor(AUTH);
  await waitFor(FS);
  await fetch(`${FS}/emulator/v1/projects/${PROJECT}/databases/(default)/documents`, { method: 'DELETE' });
  await fetch(`${AUTH}/emulator/v1/projects/${PROJECT}/accounts`, { method: 'DELETE' });
  for (const s of SOCIETIES) await writeDoc(`societies/${s.id}`, { name: str(s.name) });
  for (const p of PEOPLE) {
    const uid = await createAccount(emailOf(p.key));
    await writeDoc(`users/${uid}`, {
      name: str(p.name), email: str(emailOf(p.key)), phone: str('9876543210'), societyId: str(p.societyId),
      flat: str('A-1'), status: str('active'), role: str(p.role),
    });
    // Directory and contacts, the way approval writes them. Visitors, the super admin and devices are not listed.
    if (!['visitor', 'superAdmin', 'device'].includes(p.role)) {
      await writeDoc(`societies/${p.societyId}/directory/${uid}`, { name: str(p.name), flat: str('A-1'), role: str(p.role) });
      await writeDoc(`societies/${p.societyId}/contacts/${uid}`, { phone: str('9876543210'), email: str(emailOf(p.key)) });
    }
  }
  await writeDoc('societies/s1/blocks/tower-a', { name: str('Tower A'), floorPlanUrl: str('https://example.com/tower-a-plan.pdf') });
  await writeDoc('societies/s1/blocks/tower-b', { name: str('Tower B') });
  await writeDoc('societies/s1/flats/a101', { block: str('Tower A'), floor: { integerValue: '1' }, number: str('A-101') });
  await writeDoc('societies/s1/flats/a201', { block: str('Tower A'), floor: { integerValue: '2' }, number: str('A-201') });
  // Two spare boards that never report (their own names to edit in tests), and a few days of 2-hourly history for the charts.
  for (const k of ['phone', 'laptop']) await writeDoc(`societies/s1/devices/board-${k}`, { label: str(`Spare board ${k}`), location: str('Store room'), retired: { booleanValue: false }, updatedBy: str('seed') });
  const num = (v: number) => ({ doubleValue: v });
  for (let i = 0; i < 72; i++) {
    const t = Date.now() - (71 - i) * 2 * 3_600_000;
    await writeDoc(`societies/s1/sensorHistory/seed-${i}`, {
      deviceId: str('seed-board'), uptimeMs: num(i * 1000), demo: { booleanValue: false }, fireDetected: { booleanValue: false },
      power: num(400 + 120 * Math.sin(i / 3)), energy: num(1000 + i * 1.6), totalWater: num(50000 + i * 140), tankLevel: num(60 + 20 * Math.sin(i / 5)), flowRate: num(i % 3 ? 0 : 6),
      receivedAt: { timestampValue: new Date(t).toISOString() },
    });
  }
  await writeDoc('societies/s1/amenities/clubhouse', { name: str('Clubhouse'), openTime: str('06:00'), closeTime: str('22:00'), slotMinutes: { integerValue: '60' }, capacity: { integerValue: '2' }, active: { booleanValue: true } });
  await writeDoc('societies/s1/parkingSlots/r1', { label: str('R-1'), kind: str('resident'), flat: str('A-1'), occupied: { booleanValue: false }, note: str(''), updatedBy: str('seed') });
  await writeDoc('societies/s1/parkingSlots/v1', { label: str('V-1'), kind: str('visitor'), flat: str(''), occupied: { booleanValue: false }, note: str(''), updatedBy: str('seed') });
}

export const MOCK = 'http://127.0.0.1:8080';
export const setMockMode = (mode: string) => fetch(`${MOCK}/mode/${mode}`, { method: 'POST' });

/** Writes a cloud sensor reading the way the ESP32 would (the emulator's owner token skips the rules; rules have their own tests). */
export async function writeCloudReading(societyId: string, deviceUid: string, o: { fire?: boolean | null; power?: number | null; uptimeMs?: number; ageSeconds?: number; demo?: boolean }) {
  const t = new Date(Date.now() - (o.ageSeconds ?? 0) * 1000).toISOString();
  const n = (v: number | null | undefined) => (v === null || v === undefined ? { nullValue: null } : { doubleValue: v });
  await writeDoc(`societies/${societyId}/sensorLatest/${deviceUid}`, {
    deviceId: { stringValue: deviceUid }, uptimeMs: { doubleValue: o.uptimeMs ?? Date.now() % 100000 }, demo: { booleanValue: o.demo ?? true },
    power: n(o.power === undefined ? 431 : o.power), tankLevel: n(64), voltage: n(229.8),
    fireDetected: o.fire === undefined || o.fire === null ? { nullValue: null } : { booleanValue: o.fire },
    receivedAt: { timestampValue: t },
  });
}

export async function clearCloudReading(societyId: string, deviceUid: string) {
  await fetch(`${FS}/v1/projects/${PROJECT}/databases/(default)/documents/societies/${societyId}/sensorLatest/${deviceUid}`, {
    method: 'DELETE', headers: { authorization: 'Bearer owner' },
  });
}

export async function deviceUid(): Promise<string> {
  const res = await fetch(`${AUTH}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: emailOf('device'), password: PASSWORD, returnSecureToken: true }),
  });
  return (await res.json()).localId as string;
}

/** Deletes one document (tests clean up what they add, so other tests never see it). Ignores "not found". */
export async function deleteDocAt(path: string) {
  await fetch(`${FS}/v1/projects/${PROJECT}/databases/(default)/documents/${path}`, { method: 'DELETE', headers: { authorization: 'Bearer owner' } });
}
