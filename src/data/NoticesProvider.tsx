import { useT } from '../i18n/I18nProvider';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useAuthOptional } from '../auth/AuthProvider';
import type { Profile } from '../auth/types';
import * as data from './service';
import type { Notice } from './types';

interface Ctx {
  notices: Notice[] | null;
  /** False when the device has no connection or the server cannot be reached (data shown is saved on the device). */
  online: boolean;
  unread: number;
  error: string;
  markRead: (n: Notice) => void;
}
const NoticesCtx = createContext<Ctx | null>(null);

function Inner({ me, children }: { me: Profile; children: ReactNode }) {
  const tr = useT();
  const [notices, setNotices] = useState<Notice[] | null>(null);
  const [error, setError] = useState('');
  const [fromCache, setFromCache] = useState(false);
  const [browserOnline, setBrowserOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const up = () => setBrowserOnline(true);
    const down = () => setBrowserOnline(false);
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    return () => { window.removeEventListener('online', up); window.removeEventListener('offline', down); };
  }, []);
  useEffect(
    () =>
      data.watchNotices(
        me,
        (l, cache) => { setNotices(l); setFromCache(cache); },
        () => { setError(tr('Could not load notices. Check your connection.')); setNotices([]); },
      ),
    [me.uid, me.role, me.societyId],
  );
  const value = useMemo<Ctx>(
    () => ({
      notices,
      online: browserOnline && !fromCache,
      unread: notices?.filter((n) => !n.readBy.includes(me.uid)).length ?? 0,
      error,
      markRead: (n) => { void data.markRead(me, n).catch(() => {}); },
    }),
    [notices, error, me, browserOnline, fromCache],
  );
  return <NoticesCtx.Provider value={value}>{children}</NoticesCtx.Provider>;
}

/** Live notices for the signed-in, approved person. Does nothing outside the signed-in app. */
export function NoticesProvider({ children }: { children: ReactNode }) {
  const auth = useAuthOptional();
  if (auth?.state.phase !== 'in') return <>{children}</>;
  return <Inner me={auth.state.profile}>{children}</Inner>;
}

export const useNotices = () => useContext(NoticesCtx);
/** True unless we know the device is offline. Screens use it to hold back changes that must be confirmed online. */
export const useOnline = () => useContext(NoticesCtx)?.online ?? true;
