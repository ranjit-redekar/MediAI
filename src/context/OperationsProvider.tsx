import { useJourney } from './JourneyContext';
import { useAppointments } from './AppointmentsContext';
import { useDoctors } from './DoctorsContext';
import { callbackId, demoChange, visitRequest } from '../lib/demoVisit';
import type { Appointment } from '../types';
import type { Slot } from '../lib/portalBooking';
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
    beds: Array.from(
      { length: 16 },
      (_, i): Bed => ({
        label: (i < 8 ? 'North' : 'South') + ' / ' + (101 + (i % 8)),
        version: 1,
        status: i === 6 ? 'Cleaning' : i === 12 ? 'Maintenance' : 'Available',
      }),
    ),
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
  const { appointments, updateAppointment } = useAppointments();
  const { visits } = useJourney();
  const { doctors } = useDoctors();
  async function submitDemo(visit?: Appointment, replacement?: Slot) {
    if (!isDemo || supabase || role.id !== 'patient' || busy) return false;
    const row = visit
      ? visitRequest(visit, replacement)
      : { booking: callbackId, request: 'Receptionist callback', patient: 'P001' };
    if (
      visit
        ? !demoChange(row, doctors, appointments, data.requests, visits)
        : data.requests.some((r) => r.booking === callbackId)
    )
      return false;
    return save(
      'visit_request',
      {},
      { ...data, requests: [...data.requests, row] },
      'request',
      row.booking,
      row.request,
    );
  }
  async function applyDemo(booking: string) {
    if (!isDemo || supabase || !['admin', 'receptionist'].includes(role.id) || busy) return false;
    const row = data.requests.find((r) => r.booking === booking);
    const requests = data.requests.filter((r) => r.booking !== booking);
    const change = row && demoChange(row, doctors, appointments, requests, visits);
    if (!change) {
      warn('The visit or availability changed. Check the schedule before closing this request.');
      return false;
    }
    updateAppointment(booking, change);
    return save('visit_request', {}, { ...data, requests }, 'request', booking, 'Applied ' + row.request);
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
    <OperationsContext.Provider value={{ ...data, busy, error, change, request, submitDemo, applyDemo }}>
      {children}
    </OperationsContext.Provider>
  );
}
