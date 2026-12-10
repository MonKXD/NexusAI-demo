import { useEffect, useState } from 'react';
import * as data from '../data/service';
import { useOnline } from '../data/NoticesProvider';

/** Tells the person when they are offline, and when a change made offline was refused later. */
export function OfflineBanner() {
  const online = useOnline();
  const [showOffline, setShowOffline] = useState(false);
  const [problems, setProblems] = useState<string[]>([]);

  // Wait a moment before announcing "offline" so the first load does not flash the banner.
  useEffect(() => {
    if (online) { setShowOffline(false); return; }
    const t = setTimeout(() => setShowOffline(true), 1500);
    return () => clearTimeout(t);
  }, [online]);

  useEffect(() => data.onSyncProblem((m) => setProblems((p) => [...p, m])), []);

  return (
    <>
      {showOffline && (
        <div className="banner" role="status" data-testid="offline-banner">
          <strong>You are offline.</strong> Showing what is saved on this device. Complaints you file now are sent when you are back online.
        </div>
      )}
      {problems.map((m, i) => (
        <div className="banner bad" role="alert" key={i}>
          {m}{' '}
          <button type="button" className="link-btn" onClick={() => setProblems((p) => p.filter((_, j) => j !== i))}>Dismiss</button>
        </div>
      ))}
    </>
  );
}
