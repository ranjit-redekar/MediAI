import { useState, useEffect, type ReactNode } from 'react';
import { useLiveRecords } from '../hooks/useLiveRecords';
import { useClinicalStore, useClinicalState } from './clinical';
import { useSession } from './SessionContext';
import { supabase } from '../lib/supabase';
import { OperationsContext, type Operations, type Bed } from './operations';
const empty: Operations = { beds: [], requests: [], audit: [], family: [] };
function sample() {
  return {
    ...empty,
    beds: Array.from({ length: 16 }, (_, i): Bed => ({
      label: (i < 8 ? 'North' : 'South') + ' / ' + (101 + (i % 8)),
      version: 1,
      status: i === 6 ? 'Cleaning' : i === 12 ? 'Maintenance' : 'Available',
    })),
  };
}
export function OperationsProvider({ children }: { children: ReactNode }) {
  const { workspaceId: hospital, role, isDemo } = useSession();
  useLiveRecords(useClinicalStore(), hospital ?? '', role.shell === 'admin');
  const { revision, loaded } = useClinicalState();
  const [data, set] = useState<Operations>(isDemo ? sample : empty);
  const [busy, lock] = useState(false);
  const [error, warn] = useState('');
  const [reload, bump] = useState(0);

  useEffect(() => {
    if (!supabase || !hospital || !loaded) return;
    let cancelled = false;
    void supabase.rpc('operations', { hospital }).then(({ data: rows, error }) => {
      if (cancelled) return;
      if (error) {
        set(empty);
        warn('Operations unavailable. Check the connection and database migrations.');
        return;
      }
      set({
        beds: rows.beds ?? [],
        requests: rows.requests ?? [],
        family: rows.family ?? [],
        audit: rows.audit ?? [],
      });
      warn('');
    });
    return () => {
      cancelled = true;
    };
  }, [hospital, revision, reload, loaded]);
  async function save(
    name: string,
    args: Record<string, unknown>,
    next: Operations,
    entity: string,
    key: string,
    operation: string,
  ) {
    if (busy) return false;
    lock(true);
    warn('');
    try {
      if (supabase) {
        const { error } = await supabase.rpc(name, { hospital, ...args });
        if (error) {
          warn('Change failed. Check the latest status and try again.');
          return false;
        }
        bump((n) => n + 1);
      } else
        set({
          ...next,
          audit: [
            { entity, key, actor: role.name, operation, occurred_at: new Date().toISOString() },
            ...data.audit,
          ],
        });
      return true;
    } finally {
      lock(false);
    }
  }
  function change(bed: Bed, status: Bed['status'], person?: string) {
    const next = { ...bed, version: bed.version + 1, status, patient: person };
    const beds = bed.version
      ? data.beds.map((b) => (b.label === bed.label ? next : b))
      : [...data.beds, next];
    return save(
      'change_bed',
      { bed: bed.label, expected: bed.version, target: status, person: person ?? null },
      { ...data, beds },
      'bed',
      bed.label,
      status,
    );
  }
  function request(booking: string, choice: string) {
    const requests =
      choice === 'Reviewed'
        ? data.requests.filter((r) => r.booking !== booking)
        : [...data.requests, { booking, request: choice, patient: 'P001' }];
    return save(
      'visit_request',
      { appointment: booking, choice },
      { ...data, requests },
      'request',
      booking,
      choice,
    );
  }
  return (
    <OperationsContext.Provider value={{ ...data, busy, error, change, request }}>
      {children}
    </OperationsContext.Provider>
  );
}
