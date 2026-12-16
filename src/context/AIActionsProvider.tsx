import { useConnections } from './ConnectionsContext';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import { useClinicalState, useClinicalStore } from './clinical';
import type { Patient } from '../types';
import { AIActionsContext, type AIActionsContextValue } from './AIActionsContext';

interface ActionRow {
  payload?: { op?: string; record?: AIAction['record']; invoice?: AIAction['invoice']; medicineId?: string; cost?: number };
  id: string; patient_ref: string; patient_name: string; kind: AIAction['kind']; label: string;
  detail: string; rationale: string; source: string; confidence: number; minutes_saved: number;
  requires_clinician: boolean; booking: AIAction['booking'] | null; status: AIActionStatus;
}
const toAction = (r: ActionRow): AIAction => ({
  oneAtATime: !!r.payload || r.kind === 'appointment' || r.kind === 'referral',
  record: r.payload?.record, invoice: r.payload?.invoice,
  stockItem: r.kind === 'stock' && r.payload?.medicineId
    ? { medicineId: r.payload.medicineId, op: r.payload.op === 'quarantine' ? 'quarantine' : 'reorder', cost: r.payload.cost }
    : undefined,
  id: r.id, insightId: '', patientId: r.patient_ref, patientName: r.patient_name, kind: r.kind,
  label: r.label, detail: r.detail, rationale: r.rationale, source: r.source, confidence: r.confidence,
  minutesSaved: r.minutes_saved, requiresClinician: r.requires_clinician, booking: r.booking ?? undefined,
});

export const AIActionsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Demo: drafts built from mock data, decisions in memory. Production: drafts
  // come from `ai_actions` and every decision goes through decide_action(),
  // where the database — not this file — enforces who may sign what.
  const [rows, setActions] = useState<AIAction[]>(() => (supabase ? [] : buildPatientActions()));
  const store = useClinicalStore();
  const { revision } = useClinicalState();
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
  const {config:{internal}}=useConnections();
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
    return all.filter(a=>internal || !a.record).map(a => (edits[a.id] ? { ...a, ...edits[a.id] } : a));
  }, [internal, rows, medicines, edits, decided, visits, patients, tests, appointments, doctors, former, bills]);
  const { role, workspaceId } = useSession();
  const { toast } = useToast();

  const request = useRef(0);
  const load = useCallback(() => {
    if (!supabase || !workspaceId || role.shell === 'patient') return Promise.resolve();
    const version = ++request.current;
    return Promise.resolve(supabase.from('ai_actions').select('*')
      .eq('workspace_id', workspaceId).order('created_at', { ascending: false })).then(({ data, error }) => {
      if (version !== request.current) return;
      if (error) { toast('Couldn’t load drafts', { description: error.message, variant: 'warning' }); return; }
      const rows = data as ActionRow[];
      setActions(rows.map(toAction));
      setStatuses(Object.fromEntries(rows.filter(r => r.status !== 'pending').map(r => [r.id, r.status])));
    });
  }, [workspaceId, role.shell, toast]);

  useEffect(() => { void load(); }, [load, revision]);
  const reload = useCallback(async () => {
    await Promise.all([store.refresh(), load()]);
  }, [store, load]);

  // Do not replay server operations locally. Only demo decisions use the in-memory handlers.
  const inFlight = useRef(new Set<string>());
  const persist = useCallback(async (
    ids: string[], decision: AIActionStatus, detailOf?: (id: string) => string,
  ): Promise<string[]> => {
    const client = supabase;
    if (!client) return ids;
    const pending = [...new Set(ids)].filter(id => !inFlight.current.has(id));
    if (!pending.length) return [];
    pending.forEach(id => inFlight.current.add(id));
    try {
      const results = await Promise.all(pending.map(async id => {
        const { error } = await client.rpc('decide_action', {
          action_id: id, decision, final_detail: detailOf?.(id) ?? null,
        });
        return { id, error };
      }));
      const failure = results.find(r => r.error)?.error;
      if (failure) toast('Decision not saved', { description: failure.message, variant: 'warning' });
      const accepted = results.filter(r => !r.error).map(r => r.id);
      setStatuses(prev => ({ ...prev, ...Object.fromEntries(accepted.map(id => [id, decision])) }));
      await reload();
      return accepted;
    } catch {
      toast('Could not confirm the decision', { description: 'Refresh the queue before retrying.', variant: 'warning' });
      return [];
    } finally {
      pending.forEach(id => inFlight.current.delete(id));
    }
  }, [toast, reload]);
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
        release(a.labReview.testId, a.labReview.note);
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
  }, [actions, addAppointment, updateAppointment, addOrder, medicines, updateMedicine, patients, updatePatient, release, addBill, updateBill]);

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

  const approve = useCallback(async (id: string) => {
    const action = actions.find(a => a.id === id);
    if (!action || !ownsAction(role, action) || statusOf(id) !== 'pending') return false;
    if (supabase) return (await persist([id], 'approved', detailOf)).includes(id);
    keep([id]);
    setStatus(id, 'approved');
    carryOut([id]);
    return true;
  }, [actions, role, statusOf, carryOut, setStatus, persist, detailOf, keep]);

  const dismiss = useCallback(async (id: string) => {
    if (supabase) return (await persist([id], 'dismissed')).includes(id);
    keep([id]);
    setStatus(id, 'dismissed');
    return true;
  }, [setStatus, persist, keep]);

  const resetMany = useCallback((ids: string[]) => {
    if (supabase) { void persist(ids, 'pending'); return; }
    forget(ids);
    undoBookings(ids);
    setStatuses(prev => {
      const next = { ...prev };
      for (const id of ids) delete next[id];
      return next;
    });
  }, [undoBookings, persist, forget]);
  const reset = useCallback((id: string) => resetMany([id]), [resetMany]);

  const approveMany = useCallback(async (requested: string[]) => {
    const selected = new Set(requested);
    const ids = actions.filter(a => selected.has(a.id) && statusOf(a.id) === 'pending'
      && ownsAction(role, a) && !a.requiresClinician && !a.oneAtATime).map(a => a.id);
    if (!ids.length) return [];
    if (supabase) return persist(ids, 'approved', detailOf);
    keep(ids);
    carryOut(ids);
    setStatuses(prev => {
      const next = { ...prev };
      for (const id of ids) next[id] = 'approved';
      return next;
    });
    return ids;
  }, [actions, role, statusOf, carryOut, persist, detailOf, keep]);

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
    if (!await store.flush()) return 'Save the patient record first.';
    const { error } = await supabase.functions.invoke('draft-actions', {
      body: { workspaceId, patient: { ref: patient.id, signal } },
    });
    if (error) {
      // The function answers with {error}; surface its message, not the transport's.
      const body = await (error as { context?: Response }).context?.json?.().catch(() => null);
      return body?.error ?? error.message;
    }
    load();
    return null;
  }, [workspaceId, load, store]);

  const value = useMemo<AIActionsContextValue>(() => {
    const mine = (a: AIAction) => ownsAction(role, a);

    const allPending = actions.filter(a => (statuses[a.id] ?? 'pending') === 'pending');
    const pending = allPending.filter(mine);
    const approved = actions.filter(a => statuses[a.id] === 'approved' && mine(a));
    // Clinical drafts need a signer each, and a draft that opens something for the user goes one at a time.
    const batchApprovable = pending.filter(a => !a.requiresClinician && !a.oneAtATime);
    const approveAllSafe = async () => {
      const ids = await approveMany(batchApprovable.map(a => a.id));
      if (ids.length === 0) return;
      const saved = batchApprovable.filter(a => ids.includes(a.id)).reduce((sum, a) => sum + a.minutesSaved, 0);
      toast(`${ids.length} action${ids.length === 1 ? '' : 's'} approved`, {
        description: `Roughly ${saved} minutes of manual work avoided.`,
        variant: 'ai',
        action: { label: 'Undo all', onClick: () => resetMany(ids) },
      });
    };

    return {
      reload,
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
  }, [reload, actions, statuses, statusOf, role, approve, approveMany, dismiss, reset, resetMany, resetAll, amend, draftFor, toast]);

  return <AIActionsContext.Provider value={value}>{children}</AIActionsContext.Provider>;
};
