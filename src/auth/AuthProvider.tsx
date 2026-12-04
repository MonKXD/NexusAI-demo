import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import * as svc from './service';
import type { Profile } from './types';

export type AuthState =
  | { phase: 'loading' }
  | { phase: 'out' }
  | { phase: 'error'; message: string }
  | { phase: 'noProfile'; email: string }
  | { phase: 'in'; profile: Profile };

interface Ctx {
  state: AuthState;
  signOut: () => Promise<void>;
}
const AuthCtx = createContext<Ctx | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ phase: 'loading' });

  useEffect(() => {
    let stopProfile: (() => void) | null = null;
    const stopAuth = svc.watchAuth((user) => {
      stopProfile?.();
      stopProfile = null;
      if (!user) return setState({ phase: 'out' });
      setState({ phase: 'loading' });
      stopProfile = svc.watchProfile(
        user.uid,
        (p) => setState(p ? { phase: 'in', profile: p } : { phase: 'noProfile', email: user.email ?? '' }),
        () => setState({ phase: 'error', message: 'Could not load your account. Check your connection.' }),
      );
    });
    return () => {
      stopAuth();
      stopProfile?.();
    };
  }, []);

  const value = useMemo(() => ({ state, signOut: svc.signOut }), [state]);
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}

export function useAuth(): Ctx {
  const v = useContext(AuthCtx);
  if (!v) throw new Error('useAuth must be used inside AuthProvider');
  return v;
}

/** Null when the app runs without sign-in (Phase 1 demo screens and unit tests). */
export function useAuthOptional(): Ctx | null {
  return useContext(AuthCtx);
}
