import { nextFreeSlot, slotProblem } from './slots';
import { dateLabel, slotLabel } from './aiActions';
import { addDays } from '../utils/date';
import type { AIAction } from '../types/aiActions';
import type { Appointment, Bill, BillItem, Doctor, LabTest, MedicalRecord, Medicine, Patient } from '../types';
import type { Visit } from '../types/journey';

/**
 * Drafts for work the hospital already knows is due — a finished consult needs
 * its record, a follow-up date needs a booking, a no-show needs rebooking, a
 * new result needs a clinician before the patient sees it. Each is built from
 * live state, so it appears the moment the work exists and approving it does
 * the work.
 */

/**
 * Hands out free slots and remembers them, so two drafts built in the same pass
 * never offer the same doctor the same half hour.
 */
export function slotPlanner(appointments: Appointment[]) {
  const planned: Appointment[] = [];
  const hold = (doctor: Doctor, slot: { date: string; time: string }) => {
    planned.push({ id: `planned-${planned.length}`, patientId: '', patientName: '', doctorId: doctor.id, doctorName: doctor.name, specialty: doctor.specialty, status: 'Scheduled', type: 'In-Person', ...slot });
    return slot;
  };
  /** The doctor's next free slot from `from`, held for this draft. */
  const plan = (doctor: Doctor, from: Date = new Date()) => {
    const slot = nextFreeSlot(doctor, [...appointments, ...planned], from);
    return slot && hold(doctor, slot);
  };
  /** This exact slot, held if it's free (a booking the draft is replacing doesn't count against it). */
  plan.take = (doctor: Doctor, date: string, time: string, replacing?: string) =>
    slotProblem(doctor, [...appointments.filter(a => a.id !== replacing), ...planned], date, time) === null ? hold(doctor, { date, time }) : null;
  return plan;
}
type Plan = ReturnType<typeof slotPlanner>;

const bookingFor = (d: Doctor, slot: { date: string; time: string }) =>
  ({ doctorId: d.id, doctorName: d.name, specialty: d.specialty, date: slot.date, time: slot.time });
const at = (date: string, hour = 0) => new Date(`${date}T${String(hour).padStart(2, '0')}:00:00`);

/** A finished consultation becomes a visit record, filled in from what the doctor already typed. */
export function buildRecordDrafts(visits: Visit[], patients: Patient[], today: string): AIAction[] {
  return visits.flatMap(v => {
    const consults = v.consultations.filter(c => c.diagnosis.trim());
    if (v.stage !== 'Completed' || consults.length === 0) return [];
    const recordId = `MR-${v.id}`;
    const patient = patients.find(p => p.id === v.patientId);
    if (!patient || patient.medicalHistory?.some(r => r.id === recordId)) return [];
    const last = consults[consults.length - 1];
    const medications = v.prescription.map(p => `${p.name} — ${p.dosage}`);
    const record: MedicalRecord = {
      id: recordId,
      date: today,
      diagnosis: consults.map(c => c.diagnosis.trim()).join('; '),
      symptoms: v.symptoms,
      medications,
      // The nurse's triage readings, so nobody copies them over by hand.
      ...(v.vitals && { vitals: { bloodPressure: v.vitals.bloodPressure, heartRate: v.vitals.heartRate, temperature: v.vitals.temperature, oxygenSaturation: v.vitals.oxygenSaturation, weight: v.vitals.weight } }),
      doctorId: last.doctorId,
      notes: consults.map(c => c.notes.trim()).filter(Boolean).join('\n') || v.reason,
      visitType: /follow|review/i.test(v.reason) ? 'Follow-up' : 'Routine',
    };
    return [{
      id: `RECORD-${v.id}`, insightId: 'visit', patientId: v.patientId, patientName: v.patientName,
      kind: 'record', label: 'Sign visit record',
      detail: `${record.diagnosis} · ${medications.length ? `Rx: ${medications.join(', ')}` : 'no medicines'} · ${last.doctorName}`,
      rationale: 'Filled in from the consultation: diagnosis, notes, the prescription as given and the triage vitals. Signing files it on the patient\'s record — nobody re-types it.',
      source: `Visit finished: ${v.reason}`,
      confidence: 95, minutesSaved: 6, requiresClinician: true, record,
    }];
  });
}

/** A follow-up date on the latest record with nothing booked near it gets booked with the same doctor. */
export function buildFollowUpDrafts(patients: Patient[], appointments: Appointment[], doctors: Doctor[], today: string, plan: Plan = slotPlanner(appointments)): AIAction[] {
  return patients.flatMap(p => {
    const latest = p.medicalHistory?.[0];
    const due = latest?.followUpDate;
    // ponytail: 60-day horizon so a follow-up months away isn't booked yet; revisit when reminders exist.
    if (!latest || !due || due < today || due > addDays(today, 60)) return [];
    // Another doctor's visit that week isn't this follow-up: it's with whoever asked for it.
    const covered = appointments.some(a => a.patientId === p.id && a.doctorId === latest.doctorId && a.status === 'Scheduled'
      && a.date >= addDays(due, -7) && a.date <= addDays(due, 7));
    const doctor = doctors.find(d => d.id === latest.doctorId);
    if (covered || !doctor) return [];
    const slot = plan(doctor, due > today ? at(due) : new Date());
    if (!slot) return [];
    return [{
      id: `FOLLOWUP-${p.id}-${due}`, insightId: 'follow-up', patientId: p.id, patientName: p.name,
      kind: 'appointment', label: 'Book follow-up',
      detail: `${doctor.name} · ${slotLabel(slot.date, slot.time)} · 30 min`,
      rationale: `The ${latest.date} visit (${latest.diagnosis}) set a follow-up for ${due} and nothing is booked with that doctor within a week of it. First free slot with them from that date.`,
      source: `Follow-up due ${due}`,
      confidence: 90, minutesSaved: 7, requiresClinician: false, booking: bookingFor(doctor, slot),
    }];
  });
}

/** A recent no-show with nothing rebooked gets the next free slot with the same doctor, and a call script. */
export function buildNoShowDrafts(appointments: Appointment[], doctors: Doctor[], today: string, plan: Plan = slotPlanner(appointments)): AIAction[] {
  return appointments.flatMap(a => {
    if (a.status !== 'No-Show' || a.date < addDays(today, -14)) return [];
    const rebooked = appointments.some(b => b.patientId === a.patientId && b.doctorId === a.doctorId
      && b.status === 'Scheduled' && b.date >= a.date);
    const doctor = doctors.find(d => d.id === a.doctorId);
    if (rebooked || !doctor) return [];
    const slot = plan(doctor);
    if (!slot) return [];
    return [{
      id: `NOSHOW-${a.id}`, insightId: 'no-show', patientId: a.patientId, patientName: a.patientName,
      kind: 'appointment', label: 'Rebook missed visit',
      detail: `${doctor.name} · ${slotLabel(slot.date, slot.time)} · call script: "Hi ${a.patientName.split(' ')[0]}, we missed you on ${dateLabel(a.date)}. We've held ${slotLabel(slot.date, slot.time)} with ${doctor.name} — does that work?"`,
      rationale: `Missed ${a.date} ${a.time} (${a.notes || a.type}) and nothing has been rebooked with ${doctor.name}. Next free slot with the same doctor.`,
      source: `No-show on ${a.date}`,
      confidence: 85, minutesSaved: 8, requiresClinician: false, booking: bookingFor(doctor, slot),
    }];
  });
}

/** Plain words for the patient: what's out of range, and what happens next. */
export function patientNoteFor(test: LabTest): string {
  const off = (test.results ?? []).filter(r => r.status !== 'Normal');
  const critical = off.filter(r => r.status === 'Critical');
  if (critical.length) {
    return `One or more results need prompt attention (${critical.map(r => r.parameter).join(', ')}). Your care team will contact you today.`;
  }
  if (off.length) {
    return `Some results are outside the usual range (${off.map(r => r.parameter).join(', ')}). ${test.doctorName} will go through what this means with you.`;
  }
  return 'All results are within the usual range. No action is needed.';
}

/**
 * A new result waits for a clinician: one draft releases it to the patient with
 * a plain-language note; an abnormal or critical one also books a follow-up
 * with the ordering doctor.
 */
export function buildLabDrafts(tests: LabTest[], appointments: Appointment[], doctors: Doctor[], plan: Plan = slotPlanner(appointments)): AIAction[] {
  return tests.flatMap(t => {
    if (!t.awaitingReview || !t.results?.length) return [];
    const note = patientNoteFor(t);
    const flagged = t.results.filter(r => r.status !== 'Normal');
    const values = flagged.map(r => `${r.parameter} ${r.value}${r.unit ? ` ${r.unit}` : ''} (${r.status.toLowerCase()}, ref ${r.referenceRange})`);
    const drafts: AIAction[] = [{
      id: `LABREVIEW-${t.id}`, insightId: 'lab', patientId: t.patientId, patientName: t.patientName,
      kind: 'record', label: `Release ${t.testName} result`,
      detail: `${values.length ? values.join('; ') : 'All normal'} · note to patient: "${note}"`,
      rationale: `Results stay hidden from the patient portal until a clinician signs them off. The note is written from the flags on each value.${t.criticalCalledAt ? ` Critical value phoned to ${t.doctorName} by ${t.criticalCalledBy}.` : ''}`,
      source: `${t.testName} resulted (${t.id})`,
      confidence: 92, minutesSaved: 4, requiresClinician: true, labReview: { testId: t.id, note },
    }];
    const doctor = doctors.find(d => d.id === t.doctorId);
    const booked = appointments.some(a => a.patientId === t.patientId && a.doctorId === t.doctorId && a.status === 'Scheduled' && a.date >= t.orderedDate);
    const slot = flagged.length && doctor && !booked ? plan(doctor) : null;
    if (doctor && slot) {
      drafts.push({
        id: `LABFOLLOWUP-${t.id}`, insightId: 'lab', patientId: t.patientId, patientName: t.patientName,
        kind: 'appointment', label: 'Book result follow-up',
        detail: `${doctor.name} · ${slotLabel(slot.date, slot.time)} · 30 min · to discuss ${t.testName}`,
        rationale: `${flagged.length} value${flagged.length === 1 ? '' : 's'} out of range and nothing booked with the ordering doctor since the test. First free slot.`,
        source: `${t.testName}: ${values.join('; ')}`,
        confidence: 88, minutesSaved: 7, requiresClinician: false, booking: bookingFor(doctor, slot),
      });
    }
    return drafts;
  });
}

/**
 * A removed doctor's future bookings move to a colleague in the same specialty:
 * at the same time if one is free then, otherwise the colleague's next free slot.
 * With nobody in that specialty there is no draft — a different specialty isn't
 * a substitute, and the removal warning says so.
 */
export function buildReassignDrafts(appointments: Appointment[], doctors: Doctor[], former: Doctor[], today: string, plan: Plan = slotPlanner(appointments)): AIAction[] {
  const present = new Set(doctors.map(d => d.id));
  return appointments
    .filter(a => a.status === 'Scheduled' && a.date >= today && !present.has(a.doctorId))
    .sort((x, y) => `${x.date}${x.time}`.localeCompare(`${y.date}${y.time}`))
    .flatMap(a => {
      // The booking's own specialty is free text ("OB/GYN"); the departed doctor's record is the truth.
      const specialty = former.find(d => d.id === a.doctorId)?.specialty ?? a.specialty;
      const colleagues = doctors.filter(d => d.specialty === specialty);
      let slot: { date: string; time: string } | null = null;
      const sameTime = colleagues.find(d => (slot = plan.take(d, a.date, a.time, a.id)));
      const fallback = sameTime ? null : colleagues[0];
      if (fallback) slot = plan(fallback);
      const to = sameTime ?? fallback;
      if (!to || !slot) return [];
      return [{
        id: `REASSIGN-${a.id}`, insightId: 'reassign', patientId: a.patientId, patientName: a.patientName,
        kind: 'appointment' as const, label: 'Reassign booking',
        detail: `${a.doctorName} → ${to.name} · ${slotLabel(slot.date, slot.time)}`,
        rationale: sameTime
          ? `${a.doctorName} has left. ${to.name} (${specialty}) is free at the same time, so the patient keeps their slot.`
          : `${a.doctorName} has left and no ${specialty} colleague is free at ${a.time}. ${to.name}'s next free slot.`,
        source: `Booked with ${a.doctorName}, ${slotLabel(a.date, a.time)}`,
        confidence: sameTime ? 95 : 85, minutesSaved: 6, requiresClinician: false,
        booking: bookingFor(to, slot),
        reassign: { appointmentId: a.id, from: { doctorId: a.doctorId, doctorName: a.doctorName, date: a.date, time: a.time } },
      }];
    });
}

/** Future bookings a removal would orphan, and whether anyone in the specialty can take them. */
export function orphanedBy(doctor: Doctor, appointments: Appointment[], doctors: Doctor[], today: string) {
  const count = appointments.filter(a => a.doctorId === doctor.id && a.status === 'Scheduled' && a.date >= today).length;
  const covered = doctors.some(d => d.id !== doctor.id && d.specialty === doctor.specialty);
  return { count, covered };
}

/** Every invoice on file is taxed at 8%. */
const TAX_RATE = 0.08;
const money = (n: number) => Math.round(n * 100) / 100;

/**
 * A finished visit becomes an invoice: each consultation at that doctor's fee and
 * each dispensed medicine at its catalogue price — the prices the hospital
 * already keeps. Lab tests carry no price on file, so they aren't billed here.
 */
export function buildInvoiceDrafts(visits: Visit[], bills: Bill[], doctors: Doctor[], medicines: Medicine[], today: string): AIAction[] {
  const billed = new Set(bills.map(b => b.visitId).filter(Boolean));
  return visits.flatMap(v => {
    if (v.stage !== 'Completed' || billed.has(v.id)) return [];
    const seen = v.consultations.length ? v.consultations.map(c => ({ id: c.doctorId, name: c.doctorName }))
      : v.bookedDoctor ? [{ id: v.bookedDoctor.id, name: v.bookedDoctor.name }] : [];
    const items: BillItem[] = [];
    for (const s of seen) {
      const fee = doctors.find(d => d.id === s.id)?.consultationFee;
      if (fee) items.push({ id: `I-${v.id}-${items.length}`, description: `Consultation — ${s.name}`, quantity: 1, unitPrice: fee, total: fee });
    }
    for (const rx of v.prescription.filter(p => p.dispensed)) {
      const price = medicines.find(m => m.id === rx.medicineId)?.unitPrice;
      if (price) items.push({ id: `I-${v.id}-${items.length}`, description: `Prescription - ${rx.name}`, quantity: 1, unitPrice: price, total: price });
    }
    if (items.length === 0) return [];
    const subtotal = money(items.reduce((sum, i) => sum + i.total, 0));
    const tax = money(subtotal * TAX_RATE);
    const invoice: Omit<Bill, 'id'> = {
      patientId: v.patientId, patientName: v.patientName, date: today, items, subtotal, tax, discount: 0,
      total: money(subtotal + tax), status: 'Pending', visitId: v.id,
    };
    return [{
      id: `INVOICE-${v.id}`, insightId: 'billing', patientId: v.patientId, patientName: v.patientName,
      kind: 'billing' as const, label: 'Issue invoice',
      detail: `${items.map(i => `${i.description} $${i.total.toFixed(2)}`).join(' · ')} · total $${invoice.total.toFixed(2)} incl. tax`,
      rationale: "Built from the visit as it happened: each consultation at the doctor's fee on file, each dispensed medicine at its catalogue price, 8% tax as on every invoice.",
      source: `Visit finished: ${v.reason}`,
      confidence: 96, minutesSaved: 5, requiresClinician: false, invoice,
    }];
  });
}

/**
 * An overdue invoice gets a reminder email, written and addressed. Approving
 * opens it in the user's own mail app to send — this app sends no email itself —
 * so these are approved one at a time. A reminder isn't redrafted for a week.
 */
export function buildReminderDrafts(bills: Bill[], patients: Patient[], today: string): AIAction[] {
  return bills.flatMap(b => {
    if (b.status !== 'Overdue' || (b.remindedAt && b.remindedAt > addDays(today, -7))) return [];
    const patient = patients.find(p => p.id === b.patientId);
    if (!patient?.email) return [];
    const subject = `Invoice ${b.id} is overdue`;
    const body = [
      `Dear ${b.patientName.split(' ')[0]},`,
      '',
      `Our records show invoice ${b.id} from ${dateLabel(b.date)} for $${b.total.toFixed(2)} is still unpaid. You can pay at the clinic desk, or reply to this email if you think this is a mistake.`,
      '',
      'Thank you.',
    ].join('\n');
    return [{
      id: `REMIND-${b.id}-${b.remindedAt ?? 'first'}`, insightId: 'billing', patientId: b.patientId, patientName: b.patientName,
      kind: 'billing' as const, label: 'Email payment reminder',
      detail: `To ${patient.email} · "${subject}" · $${b.total.toFixed(2)} from ${dateLabel(b.date)}`,
      rationale: `Overdue and ${b.remindedAt ? `last reminded ${b.remindedAt}` : 'not yet reminded'}. Approving opens the email in your mail app, ready to send.`,
      source: `Invoice ${b.id} overdue`,
      confidence: 97, minutesSaved: 4, requiresClinician: false, oneAtATime: true,
      reminder: { billId: b.id, email: patient.email, subject, body },
    }];
  });
}
