import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { buildPatientActions, buildStockActions } from '../data/aiActions';
import { ownsAction } from '../data/accessRoles';
import { useSession } from './SessionContext';
import { useAppointments } from './AppointmentsContext';
import { useLab } from './LabContext';
import { usePharmacy } from './PharmacyContext';
import { usePatients } from './PatientsContext';
import { useDoctors } from './DoctorsContext';
import { useJourney } from './JourneyContext';
import {
  buildFollowUpDrafts, buildInvoiceDrafts, buildLabDrafts, buildNoShowDrafts, buildReassignDrafts, buildRecordDrafts,
  buildReminderDrafts, slotPlanner,
} from '../data/workflowDrafts';
import { useBilling } from './BillingContext';
import { todayKey } from '../utils/date';
import { useToast } from './ToastContext';
import { supabase } from '../lib/supabase';
import type { AIAction, AIActionStatus } from '../types/aiActions';
import type { Patient } from '../types';

interface AIActionsContextValue {
  /** Every drafted action in the hospital, regardless of role. */
  allActions: AIAction[];
  statusOf: (id: string) => AIActionStatus;
  /** Pending actions this role is responsible for. */
  pending: AIAction[];
  approved: AIAction[];
  /** Pending actions safe to approve in bulk (no clinician sign-off needed). */
  batchApprovable: AIAction[];
  /** Manual minutes avoided by everything this role has approved. */
  minutesSaved: number;
  /** False when the signed-in role may not action this kind of work. */
  canAction: (action: AIAction) => boolean;
  approve: (id: string) => void;
  approveMany: (ids: string[]) => void;
  /** Approves every pending draft that needs no clinician, with one toast to undo them all. */
  approveAllSafe: () => void;
  dismiss: (id: string) => void;
  reset: (id: string) => void;
  resetMany: (ids: string[]) => void;
  /** Demo only; does nothing against a real backend. */
  resetAll: () => void;
  /** Replaces what the draft will do — its text, and the slot or order it carries. */
  amend: (id: string, changes: Partial<Pick<AIAction, 'detail' | 'booking' | 'labOrder'>>) => void;
  /**
   * Production only: asks the drafting function for this patient's follow-up
   * work and reloads the queue. Resolves to an error message, or null.
   */
  draftFor: (patient: Patient, signal?: string) => Promise<string | null>;
}

const AIActionsContext = createContext<AIActionsContextValue | undefined>(undefined);

interface ActionRow {
  id: string; patient_ref: string; patient_name: string; kind: AIAction['kind']; label: string;
  detail: string; rationale: string; source: string; confidence: number; minutes_saved: number;
  requires_clinician: boolean; booking: AIAction['booking'] | null; status: AIActionStatus;
}
const toAction = (r: ActionRow): AIAction => ({
  id: r.id, insightId: '', patientId: r.patient_ref, patientName: r.patient_name, kind: r.kind,
  label: r.label, detail: r.detail, rationale: r.rationale, source: r.source, confidence: r.confidence,
  minutesSaved: r.minutes_saved, requiresClinician: r.requires_clinician, booking: r.booking ?? undefined,
});

export const AIActionsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Demo: drafts built from mock data, decisions in memory. Production: drafts
  // come from `ai_actions` and every decision goes through decide_action(),
  // where the database — not this file — enforces who may sign what.
  const [rows, setActions] = useState<AIAction[]>(() => (supabase ? [] : buildPatientActions()));
  const [statuses, setStatuses] = useState<Record<string, AIActionStatus>>({});
  // A person's edits, by draft id, laid over whatever the draft is rebuilt from.
  const [edits, setEdits] = useState<Record<string, Partial<AIAction>>>({});
  // A decided draft is kept as it was: the work it did (a booking, a filed record)
  // can be the very thing that stops it being drafted again, and it must stay undoable.
  const [decided, setDecided] = useState<Record<string, AIAction>>({});
  const { medicines, updateMedicine } = usePharmacy();
  const { patients, updatePatient } = usePatients();
  const { doctors, former } = useDoctors();
  const { visits } = useJourney();
  const { appointments, addAppointment, updateAppointment, removeAppointment } = useAppointments();
  const { tests, addOrder, cancelOrder, release, withhold } = useLab();
  const { bills, addBill, updateBill, removeBill } = useBilling();
  // ponytail: drafts built from local state (stock, visits, follow-ups, no-shows,
  // results) are demo-only until those records live in the database — decide_action
  // needs an ai_actions row, so the server must draft them there.
  const actions = useMemo(() => {
    const today = todayKey();
    // One planner for every booking draft, so no two drafts offer the same slot.
    const plan = slotPlanner(appointments);
    const derived = supabase ? [] : [
      ...buildRecordDrafts(visits, patients, today),
      ...buildReassignDrafts(appointments, doctors, former, today, plan),
      ...buildLabDrafts(tests, appointments, doctors, plan),
      ...buildNoShowDrafts(appointments, doctors, today, plan),
      ...buildFollowUpDrafts(patients, appointments, doctors, today, plan),
      ...buildInvoiceDrafts(visits, bills, doctors, medicines, today),
      ...buildReminderDrafts(bills, patients, today),
      ...buildStockActions(medicines),
    ];
    const live = [...rows, ...derived];
    const ids = new Set(live.map(a => a.id));
    const all = [...live, ...Object.values(decided).filter(a => !ids.has(a.id))];
    return all.map(a => (edits[a.id] ? { ...a, ...edits[a.id] } : a));
  }, [rows, medicines, edits, decided, visits, patients, tests, appointments, doctors, former, bills]);
  const { role, workspaceId } = useSession();
  const { toast } = useToast();

  const load = useCallback(() => {
    if (!supabase || !workspaceId) return;
    supabase.from('ai_actions').select('*').eq('workspace_id', workspaceId).order('created_at')
      .then(({ data, error }) => {
        if (error) { toast('Couldn’t load drafts', { description: error.message, variant: 'warning' }); return; }
        const rows = data as ActionRow[];
        setActions(rows.map(toAction));
        setStatuses(Object.fromEntries(rows.filter(r => r.status !== 'pending').map(r => [r.id, r.status])));
      });
  }, [workspaceId, toast]);

  useEffect(load, [load]);

  /**
   * Saves a decision and then runs `then` on the ids the server accepted, so
   * the work an approval does (a booking, a lab order) only happens once the
   * decision stands. If the server refuses, reload its truth and say why.
   */
  const persist = useCallback((
    ids: string[], decision: AIActionStatus, then?: (accepted: string[]) => void, detailOf?: (id: string) => string,
  ) => {
    if (!supabase) { then?.(ids); return; }
    const client = supabase;
    Promise.all(ids.map(id =>
      client.rpc('decide_action', { action_id: id, decision, final_detail: detailOf?.(id) ?? null })
        .then(({ error }) => ({ id, error }))
    )).then(results => {
      const refused = results.filter(r => r.error);
      then?.(results.filter(r => !r.error).map(r => r.id));
      if (refused.length === 0) return;
      toast('Not saved', { description: refused[0].error!.message, variant: 'warning' });
      load();
    });
  }, [toast, load]);
  const detailOf = useCallback((id: string) => actions.find(a => a.id === id)?.detail ?? '', [actions]);
  // Approval is the work, not a checkmark: a booking draft becomes a real
  // appointment on the calendar, and undo takes it back off.
  const booked = useRef(new Map<string, string>()); // action id → appointment id
  const ordered = useRef(new Map<string, string>()); // action id → lab order id
  const pulled = useRef(new Map<string, { medicineId: string; units: number }>()); // quarantine → units taken off the shelf
  const filed = useRef(new Map<string, { patientId: string; recordId: string; lastVisit: string }>()); // record → what to take back
  const released = useRef(new Set<string>()); // result-review drafts whose result the patient can now see
  const moved = useRef(new Map<string, NonNullable<AIAction['reassign']>>()); // reassignment → where the booking was
  const invoiced = useRef(new Map<string, string>()); // invoice draft → bill id
  const reminded = useRef(new Map<string, { billId: string; before?: string }>()); // reminder → previous reminder date
  // Undo runs from a toast created earlier, so it reads the latest records, not the ones it closed over.
  const latest = useRef({ patients, actions, bills });
  useEffect(() => { latest.current = { patients, actions, bills }; }, [patients, actions, bills]);

  const statusOf = useCallback((id: string) => statuses[id] ?? 'pending', [statuses]);

  const setStatus = useCallback((id: string, status: AIActionStatus) => {
    setStatuses(prev => ({ ...prev, [id]: status }));
  }, []);
  const keep = useCallback((ids: string[]) => setDecided(prev => {
    const next = { ...prev };
    for (const id of ids) { const a = actions.find(x => x.id === id); if (a) next[id] = a; }
    return next;
  }), [actions]);
  const forget = useCallback((ids: string[]) => setDecided(prev => {
    const next = { ...prev };
    for (const id of ids) delete next[id];
    return next;
  }), []);

  const carryOut = useCallback((ids: string[]) => {
    for (const id of ids) {
      const a = actions.find(x => x.id === id);
      // Quarantine takes the expired units off the shelf; undo puts them back.
      if (a?.stockItem?.op === 'quarantine' && !pulled.current.has(id)) {
        const m = medicines.find(x => x.id === a.stockItem!.medicineId);
        if (m) {
          pulled.current.set(id, { medicineId: m.id, units: m.stock });
          updateMedicine(m.id, { stock: 0 });
        }
      }
      // A signed visit record is filed on the patient; undo takes it back off.
      if (a?.record && !filed.current.has(id)) {
        const patient = patients.find(p => p.id === a.patientId);
        if (patient && !patient.medicalHistory?.some(r => r.id === a.record!.id)) {
          filed.current.set(id, { patientId: patient.id, recordId: a.record.id, lastVisit: patient.lastVisit });
          updatePatient(patient.id, { medicalHistory: [a.record, ...(patient.medicalHistory ?? [])], lastVisit: a.record.date });
        }
      }
      // A signed result review releases the result to the patient portal with its note.
      if (a?.labReview && !released.current.has(id)) {
        released.current.add(id);
        release(a.labReview.testId, a.labReview.note, role.demoUser.name);
      }
      if (a?.labOrder && !ordered.current.has(id)) {
        ordered.current.set(id, addOrder({ patientId: a.patientId, patientName: a.patientName, ...a.labOrder }).id);
      }
      // An invoice draft issues the invoice; undo withdraws it.
      if (a?.invoice && !invoiced.current.has(id)) {
        invoiced.current.set(id, addBill(a.invoice).id);
      }
      // A reminder opens the written email in the user's mail app and notes the date on the invoice.
      if (a?.reminder && !reminded.current.has(id)) {
        const { billId, email, subject, body } = a.reminder;
        reminded.current.set(id, { billId, before: latest.current.bills.find(b => b.id === billId)?.remindedAt });
        updateBill(billId, { remindedAt: todayKey() });
        window.location.href = `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
      }
      // A reassignment moves the existing booking; undo moves it back.
      if (a?.reassign && a.booking && !moved.current.has(id)) {
        moved.current.set(id, a.reassign);
        const { doctorId, doctorName, specialty, date, time } = a.booking;
        updateAppointment(a.reassign.appointmentId, { doctorId, doctorName, specialty, date, time });
        continue;
      }
      if (!a?.booking || a.reassign || booked.current.has(id)) continue;
      const appt = addAppointment({
        patientId: a.patientId, patientName: a.patientName,
        doctorId: a.booking.doctorId, doctorName: a.booking.doctorName, specialty: a.booking.specialty,
        date: a.booking.date, time: a.booking.time, status: 'Scheduled', type: 'In-Person',
        notes: `${a.label} — booked from AI draft`,
      });
      booked.current.set(id, appt.id);
    }
  }, [actions, addAppointment, updateAppointment, addOrder, medicines, updateMedicine, patients, updatePatient, release, role, addBill, updateBill]);

  const undoBookings = useCallback((ids: string[]) => {
    for (const id of ids) {
      const apptId = booked.current.get(id);
      if (apptId) removeAppointment(apptId);
      booked.current.delete(id);
      const orderId = ordered.current.get(id);
      if (orderId) cancelOrder(orderId);
      ordered.current.delete(id);
      const shelf = pulled.current.get(id);
      if (shelf) updateMedicine(shelf.medicineId, { stock: shelf.units });
      pulled.current.delete(id);
      const record = filed.current.get(id);
      const patient = record && latest.current.patients.find(p => p.id === record.patientId);
      if (record && patient) {
        updatePatient(patient.id, { medicalHistory: (patient.medicalHistory ?? []).filter(r => r.id !== record.recordId), lastVisit: record.lastVisit });
      }
      filed.current.delete(id);
      const review = released.current.has(id) ? latest.current.actions.find(a => a.id === id)?.labReview : undefined;
      if (review) withhold(review.testId);
      released.current.delete(id);
      const was = moved.current.get(id);
      if (was) updateAppointment(was.appointmentId, { doctorId: was.from.doctorId, doctorName: was.from.doctorName, date: was.from.date, time: was.from.time });
      moved.current.delete(id);
      const billId = invoiced.current.get(id);
      if (billId) removeBill(billId);
      invoiced.current.delete(id);
      // The email may already be sent; undo only clears the date so the reminder can be drafted again.
      const reminder = reminded.current.get(id);
      if (reminder) updateBill(reminder.billId, { remindedAt: reminder.before });
      reminded.current.delete(id);
    }
  }, [removeAppointment, updateAppointment, cancelOrder, updateMedicine, updatePatient, withhold, removeBill, updateBill]);

  const approve = useCallback((id: string) => {
    keep([id]);
    setStatus(id, 'approved');
    persist([id], 'approved', carryOut, detailOf);
  }, [carryOut, setStatus, persist, detailOf, keep]);
  const dismiss = useCallback((id: string) => {
    keep([id]);
    setStatus(id, 'dismissed');
    persist([id], 'dismissed');
  }, [setStatus, persist, keep]);

  const reset = useCallback((id: string) => {
    forget([id]);
    persist([id], 'pending', undoBookings);
    setStatuses(prev => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
  }, [undoBookings, persist, forget]);

  const approveMany = useCallback((ids: string[]) => {
    keep(ids);
    persist(ids, 'approved', carryOut, detailOf);
    setStatuses(prev => {
      const next = { ...prev };
      for (const id of ids) next[id] = 'approved';
      return next;
    });
  }, [carryOut, persist, detailOf, keep]);

  /** Undo exactly these decisions — what a batch's "Undo all" means. */
  const resetMany = useCallback((ids: string[]) => {
    forget(ids);
    persist(ids, 'pending', undoBookings);
    setStatuses(prev => {
      const next = { ...prev };
      for (const id of ids) delete next[id];
      return next;
    });
  }, [undoBookings, persist, forget]);

  /** Demo only: replay the mock queue. A real hospital's history isn't wiped from a button. */
  const resetAll = useCallback(() => {
    if (supabase) return;
    undoBookings([...new Set([...booked.current.keys(), ...ordered.current.keys(), ...pulled.current.keys(), ...filed.current.keys(), ...released.current, ...moved.current.keys(), ...invoiced.current.keys(), ...reminded.current.keys()])]);
    setStatuses({});
    setDecided({});
  }, [undoBookings]);

  const amend = useCallback((id: string, changes: Partial<Pick<AIAction, 'detail' | 'booking' | 'labOrder'>>) => {
    setEdits(prev => ({ ...prev, [id]: { ...prev[id], ...changes } }));
  }, []);

  const draftFor = useCallback(async (patient: Patient, signal?: string) => {
    if (!supabase || !workspaceId) return 'Drafting needs the live service.';
    // ponytail: the summary travels from the browser until patients live in the database.
    const history = (patient.medicalHistory ?? []).slice(0, 5).map(r => ({
      date: r.date, diagnosis: r.diagnosis, notes: r.notes, symptoms: r.symptoms,
    }));
    const { error } = await supabase.functions.invoke('draft-actions', {
      body: {
        workspaceId,
        patient: {
          ref: patient.id, name: patient.name, age: patient.age, gender: patient.gender,
          allergies: patient.allergies ?? null, status: patient.status, riskScore: patient.aiRiskScore ?? null,
          medications: [...new Set((patient.medicalHistory ?? []).flatMap(r => r.medications))],
          history, signal,
        },
      },
    });
    if (error) {
      // The function answers with {error}; surface its message, not the transport's.
      const body = await (error as { context?: Response }).context?.json?.().catch(() => null);
      return body?.error ?? error.message;
    }
    load();
    return null;
  }, [workspaceId, load]);

  const value = useMemo<AIActionsContextValue>(() => {
    const mine = (a: AIAction) => ownsAction(role, a);

    const allPending = actions.filter(a => (statuses[a.id] ?? 'pending') === 'pending');
    const pending = allPending.filter(mine);
    const approved = actions.filter(a => statuses[a.id] === 'approved' && mine(a));
    // Clinical drafts need a signer each, and a draft that opens something for the user goes one at a time.
    const batchApprovable = pending.filter(a => !a.requiresClinician && !a.oneAtATime);
    const approveAllSafe = () => {
      const ids = batchApprovable.map(a => a.id);
      if (ids.length === 0) return;
      const saved = batchApprovable.reduce((sum, a) => sum + a.minutesSaved, 0);
      approveMany(ids);
      toast(`${ids.length} action${ids.length === 1 ? '' : 's'} approved`, {
        description: `Roughly ${saved} minutes of manual work avoided.`,
        variant: 'ai',
        action: { label: 'Undo all', onClick: () => resetMany(ids) },
      });
    };

    return {
      allActions: actions,
      statusOf,
      pending,
      approved,
      batchApprovable,
      minutesSaved: approved.reduce((sum, a) => sum + a.minutesSaved, 0),
      canAction: mine,
      approve,
      approveMany,
      approveAllSafe,
      dismiss,
      reset,
      resetMany,
      resetAll,
      amend,
      draftFor,
    };
  }, [actions, statuses, statusOf, role, approve, approveMany, dismiss, reset, resetMany, resetAll, amend, draftFor, toast]);

  return <AIActionsContext.Provider value={value}>{children}</AIActionsContext.Provider>;
};

export const useAIActions = () => {
  const ctx = useContext(AIActionsContext);
  if (!ctx) throw new Error('useAIActions must be used within an AIActionsProvider');
  return ctx;
};
