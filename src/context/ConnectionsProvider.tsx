import { useState, useEffect, useCallback, type ReactNode } from 'react';
import { useSession } from './SessionContext';
import { ConnectionsContext } from './ConnectionsContext';
import { supabase } from '../lib/supabase';
import { defaultConnections, validateConnections, type Connections } from '../data/connections';

export function ConnectionsProvider({ children }: { children: ReactNode }) {
  const { workspaceId, workspace, session, role } = useSession();
  const key = workspaceId ?? workspace.slug;
  return (
    <WorkspaceConnections
      key={workspaceId ? JSON.stringify([key, session?.signedInAt, role.id]) : key}
      storageKey={'mediai-connections-' + key}
    >
      {children}
    </WorkspaceConnections>
  );
}

function WorkspaceConnections({ children, storageKey }: { children: ReactNode; storageKey: string }) {
  const { workspaceId, role, isAuthenticated } = useSession();
  const staff = (!supabase || isAuthenticated) && role.shell === 'admin';
  const [config, set] = useState<Connections | null>(staff ? null : defaultConnections);
  const [error, warn] = useState('');
  const apply = useCallback((value: Connections) => {
    set((prev) => (prev && prev.version >= value.version ? prev : value));
    warn('');
  }, []);
  const load = useCallback(async () => {
    if (!staff) return;
    if (!supabase) {
      try {
        const obj = JSON.parse(localStorage.getItem(storageKey) ?? 'null');
        if (obj === null) {
          apply(defaultConnections);
          return;
        }
        if (
          typeof obj.internal !== 'boolean' ||
          typeof obj.external !== 'boolean' ||
          typeof obj.url !== 'string' ||
          !Number.isInteger(obj.version)
        )
          throw Error();
        apply(obj);
      } catch {
        warn('Could not read local EHR preferences. Check browser storage.');
      }
      return;
    }
    if (!workspaceId) return;
    const { data, error } = await supabase.rpc('ehr_settings', { hospital: workspaceId });
    if (error || !data) {
      warn('EHR settings unavailable. Check your connection and hospital migration.');
      return;
    }
    apply(data);
  }, [staff, workspaceId, storageKey, apply]);
  useEffect(() => {
    if (!staff) return;
    const refresh = () => {
      void load();
    };
    refresh();
    const storage = (e: StorageEvent) => {
      if (e.key === storageKey) refresh();
    };
    const db = supabase;
    let pending: number | undefined;
    const schedule = () => {
      if (pending === undefined)
        pending = window.setTimeout(() => {
          pending = undefined;
          refresh();
        }, 350);
    };
    const channel =
      db && workspaceId
        ? db
            .channel('ehr-' + workspaceId)
            .on(
              'postgres_changes',
              {
                event: '*',
                schema: 'public',
                table: 'workspace_updates',
                filter: 'workspace_id=eq.' + workspaceId,
              },
              schedule,
            )
            .subscribe()
        : null;
    const timer = db ? window.setInterval(refresh, 60000) : undefined;
    window.addEventListener('focus', refresh);
    window.addEventListener('storage', storage);
    return () => {
      clearTimeout(pending);
      clearInterval(timer);
      window.removeEventListener('focus', refresh);
      window.removeEventListener('storage', storage);
      if (db && channel) void db.removeChannel(channel);
    };
  }, [load, storageKey, staff, workspaceId]);
  async function save(value: Connections) {
    if (role.id !== 'admin' || !config || error)
      return 'Administrator access and current settings are required.';
    const invalid = validateConnections(value);
    if (invalid) return invalid;
    const next = { ...value, url: value.url.trim(), version: value.version + 1 };
    if (supabase) {
      const { data, error } = await supabase.rpc('configure_ehr', {
        hospital: workspaceId,
        builtin: value.internal,
        linked: value.external,
        address: next.url,
        expected: value.version,
      });
      if (error || !data) {
        void load();
        return error?.message ?? 'Unable to save connections.';
      }
      apply(data);
    } else {
      try {
        const current = JSON.parse(localStorage.getItem(storageKey) ?? 'null');
        if ((current?.version ?? 0) !== value.version) {
          void load();
          return 'Settings changed. Review the latest settings.';
        }
        localStorage.setItem(storageKey, JSON.stringify(next));
        apply(next);
      } catch {
        return 'Could not save EHR preferences. Check browser storage.';
      }
    }
    return null;
  }
  return (
    <ConnectionsContext.Provider
      value={{
        config: config && !error ? config : { ...defaultConnections, internal: false },
        ready: !!config && !error,
        error,
        save,
        retry: load,
      }}
    >
      {children}
    </ConnectionsContext.Provider>
  );
}
