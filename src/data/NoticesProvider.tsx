import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useAuthOptional } from '../auth/AuthProvider';
import type { Profile } from '../auth/types';
import * as data from './service';
import type { Notice } from './types';

interface Ctx {
  notices: Notice[] | null;
  unread: number;
  error: string;
  markRead: (n: Notice) => void;
}
const NoticesCtx = createContext<Ctx | null>(null);

function Inner({ me, children }: { me: Profile; children: ReactNode }) {
  const [notices, setNotices] = useState<Notice[] | null>(null);
  const [error, setError] = useState('');
  useEffect(
    () => data.watchNotices(me, setNotices, () => { setError('Could not load notices. Check your connection.'); setNotices([]); }),
    [me.uid, me.role, me.societyId],
  );
  const value = useMemo<Ctx>(
    () => ({
      notices,
      unread: notices?.filter((n) => !n.readBy.includes(me.uid)).length ?? 0,
      error,
      markRead: (n) => { void data.markRead(me, n).catch(() => {}); },
    }),
    [notices, error, me],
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
