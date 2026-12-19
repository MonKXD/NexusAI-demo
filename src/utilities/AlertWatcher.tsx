import { useEffect, useRef, useState } from 'react';
import { useAuthOptional } from '../auth/AuthProvider';
import { useSensors } from '../sensors/SensorProvider';
import { watchCameras } from '../cameras/service';
import { offlineCameraAlert, type Camera } from '../cameras/types';
import { tankSoonAlert } from './forecast';
import { fireView } from '../sensors/types';
import { FIRE_SLOT_MS } from '../push/fire';
import { raiseAlert, raiseFire, watchBoards, watchHistory, watchLimits, type Board } from './service';
import { DEFAULT_LIMITS, detectAlerts, hourBucket, offlineBoards, type HistoryPoint, type SensorAlert, type Sample } from './types';

const KEEP_MS = 15 * 60_000;
const FIRE_RAISERS = ['societyAdmin', 'facility', 'guard'];
const WATCHERS = ['resident', 'societyAdmin', 'facility', 'maintenance', 'guard', 'accountant'];

/**
 * Renders nothing. While the app is open it keeps the last 15 minutes of LIVE readings and raises leak, tank and power notices (the admin's and facility manager's app also raises "tank may run low soon" from the estimate).
 * The admin's and facility manager's app also raises a notice when a board has been quiet for 10 minutes or a camera phone for 5.
 * It cannot work while every app is closed (no Cloud Functions on the free plan). Demo readings never raise an alert.
 */
export function AlertWatcher() {
  const auth = useAuthOptional();
  const sensors = useSensors();
  const me = auth?.state.phase === 'in' && auth.state.profile.status === 'active' && WATCHERS.includes(auth.state.profile.role) ? auth.state.profile : null;
  const [limits, setLimits] = useState(DEFAULT_LIMITS);
  const [boards, setBoards] = useState<Board[]>([]);
  const [cams, setCams] = useState<Camera[]>([]);
  const [hist, setHist] = useState<HistoryPoint[]>([]);
  const staff = !!me && (me.role === 'societyAdmin' || me.role === 'facility');
  const buf = useRef<Sample[]>([]);
  const raised = useRef(new Set<string>());

  useEffect(() => (me ? watchLimits(me, setLimits, () => setLimits(DEFAULT_LIMITS)) : undefined), [me?.uid, me?.societyId]);
  const fire = (a: SensorAlert, now: number) => {
    if (!me) return;
    const key = `${a.type}:${hourBucket(now, a.type)}`;
    if (raised.current.has(key)) return;
    raised.current.add(key);
    void raiseAlert(me, a, now);
  };

  // The admin's and facility manager's open app also keeps an eye on the boards themselves.
  useEffect(() => (me && staff ? watchBoards(me, setBoards, () => setBoards([])) : undefined), [me?.uid, me?.societyId, staff]);
  useEffect(() => {
    if (!staff) return;
    const check = () => { const a = offlineBoards(boards.map((b) => ({ label: b.label || b.id.slice(0, 8), lastSeen: b.lastSeen, demo: b.demo, retired: b.retired })), Date.now()); if (a) fire(a, Date.now()); };
    check();
    const t = setInterval(check, 30_000);
    return () => clearInterval(t);
  }, [boards, staff]);

  useEffect(() => (me && staff ? watchCameras(me, setCams, () => setCams([])) : undefined), [me?.uid, me?.societyId, staff]);
  useEffect(() => {
    if (!staff) return;
    const check = () => { const a = offlineCameraAlert(cams, Date.now()); if (a) fire(a, Date.now()); };
    check();
    const t = setInterval(check, 30_000);
    return () => clearInterval(t);
  }, [cams, staff]);

  // The tank estimate (from the board's own history, never demo records) can warn before the tank is actually low.
  useEffect(() => (me && staff ? watchHistory(me, 6, setHist, () => setHist([])) : undefined), [me?.uid, me?.societyId, staff]);
  useEffect(() => {
    if (!staff) return;
    const check = () => { const a = tankSoonAlert(hist, Date.now(), limits.tankLowPct); if (a) fire(a, Date.now()); };
    check();
    const t = setInterval(check, 60_000);
    return () => clearInterval(t);
  }, [hist, staff, limits.tankLowPct]);

  const reading = sensors?.state === 'live' ? sensors.reading : null;
  const seen = sensors?.lastSeen ?? null;
  useEffect(() => {
    if (!me || !reading || seen === null) return;
    const now = Date.now();
    const last = buf.current[buf.current.length - 1];
    if (!last || last.t !== seen) buf.current = [...buf.current.filter((s) => now - s.t <= KEEP_MS), { t: seen, reading }];
    for (const a of detectAlerts(buf.current, now, limits)) fire(a, now);
  }, [seen, reading, limits, me?.uid]);

  // Fire push (Phase 19). Only the admin's, facility manager's and guard's open apps raise it, and only from a CURRENT reading from a real
  // (not demo) board that says fire. A missing, stale or demo reading never raises it, and never says "safe".
  const fireSlot = useRef(-1);
  const fireNow = !!sensors && sensors.state === 'live' && !!sensors.reading && !sensors.reading.demo && fireView(sensors).tone === 'alarm';
  useEffect(() => {
    if (!me || !FIRE_RAISERS.includes(me.role) || !fireNow) return;
    const go = () => {
      const slot = Math.floor(Date.now() / FIRE_SLOT_MS);
      if (fireSlot.current === slot) return;
      fireSlot.current = slot;
      void raiseFire(me);
    };
    go();
    const t = setInterval(go, 60_000); // a new 10-minute slot while the fire continues
    return () => clearInterval(t);
  }, [fireNow, me?.uid, me?.societyId, me?.role]);
  return null;
}
