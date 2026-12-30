import type { Visit } from '../types/journey';
import type { Appointment, Doctor } from '../types';
import type { RequestRow } from '../context/operations';
import { demoSchedule, searchSlots, type Slot } from './portalBooking';
import { toDateKey } from '../utils/date';

export type VisitIntent = 'reschedule' | 'cancel' | 'receptionist';
export const callbackId = 'demo-callback-P001';

export function visitIntent(text: string): VisitIntent | undefined {
  if (/\b(receptionist|reception|front desk|human|real person|agent|call me back|call ?back)\b/i.test(text))
    return 'receptionist';
  if (/\b(reschedule|re-schedule|move|change (?:my |the |an )?(?:appointment|visit|booking))\b/i.test(text))
    return 'reschedule';
  if (/\b(cancel|cancellation)\b/i.test(text)) return 'cancel';
}

export function upcomingVisits(
  appointments: Appointment[],
  requests: RequestRow[],
  journey: Pick<Visit, 'id' | 'stage'>[],
  now = new Date(),
) {
  const current = toDateKey(now) + now.toTimeString().slice(0, 5);
  return appointments
    .filter(
      (a) =>
        a.patientId === 'P001' &&
        a.status === 'Scheduled' &&
        !journey.some((v) => v.id === 'V-' + a.id && v.stage !== 'Scheduled') &&
        a.date + a.time > current &&
        !requests.some((r) => r.booking === a.id),
    )
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
}

export function availableSchedule(
  doctors: Doctor[],
  appointments: Appointment[],
  requests: RequestRow[],
  pending: Slot[],
  now = new Date(),
) {
  const schedule = demoSchedule(doctors, appointments, 'P001', pending, now);
  const proposed = new Set(
    requests.flatMap((r) => (r.replacement ? [r.replacement.date + r.replacement.time] : [])),
  );
  schedule.options = schedule.options.filter((s) => !proposed.has(s.date + s.time));
  return schedule;
}

export function visitRequest(a: Appointment, replacement?: Slot): RequestRow {
  const { id, doctorId, date, time, type } = a;
  return {
    booking: id,
    patient: 'P001',
    request: replacement ? 'Reschedule' : 'Cancel',
    original: { doctorId, date, time, type },
    replacement,
  };
}

// Check the reviewed snapshot both when queuing and when staff apply it.
export function demoChange(
  row: RequestRow,
  doctors: Doctor[],
  appointments: Appointment[],
  otherRequests: RequestRow[],
  journey: Pick<Visit, 'id' | 'stage'>[],
  now = new Date(),
): Partial<Appointment> | undefined {
  const a = upcomingVisits(appointments, otherRequests, journey, now).find((v) => v.id === row.booking);
  const { original, replacement } = row;
  if (
    !a ||
    !original ||
    row.patient !== a.patientId ||
    original.doctorId !== a.doctorId ||
    original.date !== a.date ||
    original.time !== a.time ||
    original.type !== a.type
  )
    return;
  if (row.request === 'Cancel' && !replacement) return { status: 'Cancelled' };
  if (row.request !== 'Reschedule' || !replacement || replacement.doctorId !== a.doctorId) return;
  const schedule = availableSchedule(
    doctors.filter((d) => d.id === a.doctorId),
    appointments,
    otherRequests,
    [],
    now,
  );
  const match = searchSlots(schedule, '').find(
    (s) => s.slotId === replacement.slotId && s.date === replacement.date && s.time === replacement.time,
  );
  if (match) return { date: match.date, time: match.time, slotId: undefined, timeZone: match.timeZone };
}
