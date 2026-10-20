// Native stand-in for src/context/SessionContext.tsx (swapped in by metro.config.js).
// Same hook name and the fields shared code reads (role, workspaceId). Staff and
// patients both sign in here; sign-up and workspace admin stay on the web.
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { getRole } from '@shared/data/accessRoles';
import { loadMember, type Member } from '@shared/lib/member';
import type { AccessRole, RoleId } from '@shared/types/access';
import { isDemo, supabase } from '@/lib/supabase';

const STORAGE_KEY = 'mediai-session';

interface StoredSession { roleId: RoleId; username: string; signedInAt: string }

interface SessionContextValue {
  isDemo: boolean;
  /** True while a production session is being restored. */
  isLoading: boolean;
  role: AccessRole;
  session: StoredSession | null;
  isAuthenticated: boolean;
  workspaceId: string | null;
  /** Demo only: sign in as a role. */
  signInAs: (id: RoleId) => void;
  /** Production: resolves to an error message, or null. */
  signIn: (email: string, password: string) => Promise<string | null>;
  signOut: () => void;
}

const SessionContext = createContext<SessionContextValue | undefined>(undefined);

function readStored(): StoredSession | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as StoredSession) : null;
  } catch {
    return null;
  }
}

export const SessionProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [stored, setStored] = useState<StoredSession | null>(() => (isDemo ? readStored() : null));
  // Production: undefined = still restoring Supabase's stored session.
  const [member, setMember] = useState<Member | null | undefined>(isDemo ? null : undefined);

  useEffect(() => {
    if (!supabase) return;
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      if (event === 'TOKEN_REFRESHED') return; // same person, nothing to reload
      if (!s) { setMember(null); return; }
      // Deferred: Supabase calls made inside this callback can deadlock its auth lock.
      setTimeout(() => {
        loadMember(s.user.id, s.user.email ?? '')
          .then(m => setMember(m))
          .catch(() => setMember(null));
      }, 0);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const signInAs = useCallback((id: RoleId) => {
    if (!isDemo) return;
    const next = { roleId: id, username: getRole(id).credentials.username, signedInAt: new Date().toISOString() };
    setStored(next);
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch { /* storage unavailable */ }
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    if (!supabase) return 'Sign-in is not configured.';
    const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error) return error.message;
    const found = await loadMember(data.user.id, data.user.email ?? email.trim()).catch(() => null);
    if (!found) {
      await supabase.auth.signOut();
      return 'This account isn’t part of a hospital workspace yet.';
    }
    setMember(found);
    return null;
  }, []);

  const signOut = useCallback(() => {
    if (supabase) void supabase.auth.signOut().catch(() => undefined);
    try { localStorage.removeItem(STORAGE_KEY); } catch { /* storage unavailable */ }
    setStored(null);
    setMember(null);
  }, []);

  const value = useMemo<SessionContextValue>(() => {
    const session = isDemo
      ? stored
      : member ? { roleId: member.roleId, username: member.email, signedInAt: member.signedInAt } : null;
    const base = getRole(session?.roleId ?? 'admin');
    const role = member
      ? { ...base, demoUser: { ...base.demoUser, name: member.fullName, email: member.email } }
      : base;
    return {
      isDemo,
      isLoading: member === undefined,
      role,
      session,
      isAuthenticated: session !== null,
      workspaceId: member?.workspaceId ?? null,
      signInAs,
      signIn,
      signOut,
    };
  }, [stored, member, signInAs, signIn, signOut]);

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
};

export const useSession = () => {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error('useSession must be used within a SessionProvider');
  return ctx;
};
