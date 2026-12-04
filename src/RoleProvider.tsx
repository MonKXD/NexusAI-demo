import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { ROLES, isRoleId, type Role, type RoleId } from './roles';

const KEY = 'nexus.demoRole';

interface RoleCtx {
  role: Role;
  setRoleId: (id: RoleId) => void;
}
const Ctx = createContext<RoleCtx | null>(null);

export function RoleProvider({ children, initial }: { children: ReactNode; initial?: RoleId }) {
  const [id, setId] = useState<RoleId>(() => {
    if (initial) return initial;
    const v = localStorage.getItem(KEY);
    return isRoleId(v) ? v : 'resident';
  });
  const setRoleId = useCallback((r: RoleId) => {
    localStorage.setItem(KEY, r);
    setId(r);
  }, []);
  const value = useMemo(() => ({ role: ROLES[id], setRoleId }), [id, setRoleId]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useRole(): RoleCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error('useRole must be used inside RoleProvider');
  return v;
}
