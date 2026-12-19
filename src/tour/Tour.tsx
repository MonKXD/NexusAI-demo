import { useEffect, useState } from 'react';
import { useAuthOptional } from '../auth/AuthProvider';
import { TOUR_EVENT, tourFor, tourKey } from './tour';

// The browser-test build keeps the tour off (it would cover every click) unless a test asks for it.
const quiet = () => { try { return import.meta.env.MODE === 'e2e' && localStorage.getItem('nexus.tour.test') !== '1'; } catch { return true; } };
const seen = (uid: string) => { try { return quiet() || localStorage.getItem(tourKey(uid)) === '1'; } catch { return true; } }; // storage blocked: do not nag

/** A short first-run card for the person's role. Closes with one tap and is remembered; More can show it again. */
export function Tour() {
  const auth = useAuthOptional();
  const me = auth && auth.state.phase === 'in' ? auth.state.profile : null;
  const [open, setOpen] = useState(false);
  useEffect(() => { if (me && me.status === 'active' && !seen(me.uid)) setOpen(true); }, [me?.uid, me?.status]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const on = () => setOpen(true); window.addEventListener(TOUR_EVENT, on); return () => window.removeEventListener(TOUR_EVENT, on); }, []);
  if (!me || !open) return null;
  const t = tourFor(me.role);
  const close = () => { try { localStorage.setItem(tourKey(me.uid), '1'); } catch { /* not saved */ } setOpen(false); };
  return (
    <div className="tour" role="dialog" aria-modal="true" aria-label="Welcome tour">
      <div className="tour-card">
        <h2>{t.title}</h2>
        <ul>{t.points.map((p) => <li key={p}>{p}</li>)}</ul>
        <button type="button" className="btn" onClick={close}>Got it</button>
      </div>
    </div>
  );
}
