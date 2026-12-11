import { collection, onSnapshot, query, type Timestamp } from 'firebase/firestore';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useAuthOptional } from '../auth/AuthProvider';
import type { Profile } from '../auth/types';
import { desktop } from '../desktop/bridge';
import { getFirebase } from '../firebase/config';
import {
  LOCAL_POLL_MS,
  chooseCurrent,
  nextSample,
  parseReading,
  type Current,
  type Sample,
} from './types';

const ADDRESS_KEY = 'nexus.sensorAddress';
export const getSensorAddress = () => localStorage.getItem(ADDRESS_KEY) ?? '';
export const setSensorAddress = (v: string) => (v.trim() ? localStorage.setItem(ADDRESS_KEY, v.trim()) : localStorage.removeItem(ADDRESS_KEY));

const SENSOR_READERS = ['resident', 'societyAdmin', 'facility', 'maintenance', 'guard', 'accountant', 'superAdmin'];

export interface SensorCtx extends Current {
  /** Local Wi-Fi address being polled, or '' if not set. */
  address: string;
  setAddress: (a: string) => void;
  /** Local fire alarm test: shows the alarm screen and sound, clearly labelled TEST. Never touches real data. */
  testActive: boolean;
  startTest: () => void;
  endTest: () => void;
  now: number;
}
const Ctx = createContext<SensorCtx | null>(null);

export async function pollOnce(url: string): Promise<ReturnType<typeof parseReading>> {
  // In the Windows app the desktop shell makes the request (plain http to the local network only).
  const d = desktop();
  if (d) return parseReading(await d.fetchReadings(url));
  const res = await fetch(url, { signal: AbortSignal.timeout(2000), cache: 'no-store' });
  if (!res.ok) return null;
  return parseReading(await res.json());
}

function Inner({ me, children }: { me: Profile; children: ReactNode }) {
  const [local, setLocal] = useState<Sample | null>(null);
  const [cloud, setCloud] = useState<Sample | null>(null);
  const [address, setAddr] = useState(getSensorAddress);
  const [now, setNow] = useState(() => Date.now());
  const [testActive, setTest] = useState(false);
  const localRef = useRef<Sample | null>(null);
  const cloudRef = useRef<Sample | null>(null);

  // One tick per second so "offline" appears on time even when nothing new arrives.
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  // Local Wi-Fi path: poll the ESP32 directly. Failures simply mean no new reading, so the data goes stale.
  useEffect(() => {
    localRef.current = null;
    setLocal(null);
    if (!address) return;
    let stop = false;
    const tick = async () => {
      try {
        const r = await pollOnce(address);
        if (stop || !r) return;
        localRef.current = nextSample(localRef.current, r, Date.now());
        setLocal(localRef.current);
      } catch {
        /* unreachable or invalid: no new reading */
      }
    };
    void tick();
    const t = setInterval(tick, LOCAL_POLL_MS);
    return () => { stop = true; clearInterval(t); };
  }, [address]);

  // Cloud path: the board uploads to Firestore; we listen. The freshest device wins.
  useEffect(() => {
    cloudRef.current = null;
    setCloud(null);
    if (!SENSOR_READERS.includes(me.role)) return;
    const q = query(collection(getFirebase().db, 'societies', me.societyId, 'sensorLatest'));
    return onSnapshot(
      q,
      { includeMetadataChanges: false },
      (snap) => {
        let best: Sample | null = null;
        for (const d of snap.docs) {
          const data = d.data({ serverTimestamps: 'estimate' });
          const reading = parseReading(data);
          if (!reading) continue;
          const stamped = (data.receivedAt as Timestamp | null)?.toMillis?.() ?? null;
          const s = nextSample(cloudRef.current?.reading.deviceId === reading.deviceId ? cloudRef.current : null, reading, Date.now(), stamped);
          if (!best || s.progressedAt > best.progressedAt) best = s;
        }
        cloudRef.current = best;
        setCloud(best);
      },
      () => { cloudRef.current = null; setCloud(null); },
    );
  }, [me.uid, me.role, me.societyId]);

  const setAddress = useCallback((a: string) => { setSensorAddress(a); setAddr(a.trim()); }, []);
  const startTest = useCallback(() => setTest(true), []);
  const endTest = useCallback(() => setTest(false), []);

  const current = useMemo(() => chooseCurrent(local, cloud, now), [local, cloud, now]);
  const value = useMemo<SensorCtx>(
    () => ({ ...current, address, setAddress, testActive, startTest, endTest, now }),
    [current, address, setAddress, testActive, startTest, endTest, now],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** Live sensor data for the signed-in, approved person. Does nothing outside the signed-in app. */
export function SensorProvider({ children }: { children: ReactNode }) {
  const auth = useAuthOptional();
  if (auth?.state.phase !== 'in') return <>{children}</>;
  return <Inner me={auth.state.profile}>{children}</Inner>;
}

/** Null outside the signed-in app (Phase 1 demo screens and unit tests): everything then reads "--". */
export const useSensors = () => useContext(Ctx);
