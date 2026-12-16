import React, { useState } from 'react';
import {
  CalendarPlus, FlaskConical, Pill, Stethoscope, Activity, Send, GraduationCap,
  Check, X, Pencil, Info, Undo2, ShieldCheck, Clock, Lock, Package, FileSignature, Receipt,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { GlassButton } from '../ui/GlassButton';
import { GlassInput } from '../ui/GlassInput';
import { useAIActions } from '../../context/AIActionsContext';
import { isDemo } from '../../lib/supabase';
import { useToast } from '../../context/ToastContext';
import { useDoctors } from '../../context/DoctorsContext';
import { useAppointments } from '../../context/AppointmentsContext';
import { dateLabel, slotLabel } from '../../data/aiActions';
import { slotProblem } from '../../data/slots';
import { todayKey } from '../../utils/date';
import { usePatients } from '../../context/PatientsContext';
import { allergyConflict, isPregnant, pregnancyConflict } from '../../../supabase/functions/_shared/drugSafety.ts';
import { cn } from '../../utils/cn';
import type { AIAction, AIActionKind } from '../../types/aiActions';

const KIND_META: Record<AIActionKind, { icon: LucideIcon; tint: string; ring: string; verb: string }> = {
  appointment: { icon: CalendarPlus,  tint: 'text-indigo-400',  ring: 'bg-indigo-500/15',  verb: 'Booked' },
  referral:    { icon: Stethoscope,   tint: 'text-cyan-400',    ring: 'bg-cyan-500/15',    verb: 'Referred' },
  lab:         { icon: FlaskConical,  tint: 'text-violet-400',  ring: 'bg-violet-500/15',  verb: 'Ordered' },
  medication:  { icon: Pill,          tint: 'text-amber-400',   ring: 'bg-amber-500/15',   verb: 'Sent to prescriber' },
  monitoring:  { icon: Activity,      tint: 'text-rose-400',    ring: 'bg-rose-500/15',    verb: 'Escalated' },
  outreach:    { icon: Send,          tint: 'text-emerald-400', ring: 'bg-emerald-500/15', verb: 'Sent' },
  education:   { icon: GraduationCap, tint: 'text-teal-400',    ring: 'bg-teal-500/15',    verb: 'Enrolled' },
  stock:       { icon: Package,       tint: 'text-orange-400',  ring: 'bg-orange-500/15',  verb: 'Actioned' },
  record:      { icon: FileSignature, tint: 'text-sky-400',     ring: 'bg-sky-500/15',     verb: 'Signed' },
  billing:     { icon: Receipt,       tint: 'text-lime-400',    ring: 'bg-lime-500/15',    verb: 'Done' },
};

/**
 * One AI-drafted step, presented as work that is already done pending approval
 * — not as advice the user has to go and act on somewhere else.
 */
/**
 * `stacked` puts the buttons on their own row. Used in narrow containers (the
 * approval drawer) where the screen is wide but the card is not, so a
 * breakpoint alone would squeeze the text to one word per line.
 */
/** `hidePatient` where a heading above already names the patient (patient page, grouped approvals). */
export const AIActionCard: React.FC<{ action: AIAction; index?: number; stacked?: boolean; hidePatient?: boolean }> = ({ action, index = 0, stacked = false, hidePatient = false }) => {
  const { statusOf, approve, dismiss, reset, amend, canAction } = useAIActions();
  const { toast } = useToast();
  const [showWhy, setShowWhy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(action.detail);
  // A draft that books or orders is edited as its slot, so the text and what gets done can't disagree.
  const [date, setDate] = useState(action.booking?.date ?? action.labOrder?.collectOn ?? '');
  const [time, setTime] = useState(action.booking?.time ?? '');
  const { doctors } = useDoctors();
  const { appointments } = useAppointments();
  const bookingDoctor = action.booking && doctors.find(d => d.id === action.booking!.doctorId);
  const problem = !date
    ? 'Pick a date.'
    : date < todayKey()
      ? 'That date has passed.'
      : action.booking && bookingDoctor && (date !== action.booking.date || time !== action.booking.time)
        ? slotProblem(bookingDoctor, appointments, date, time)
        : null;

  const status = statusOf(action.id);
  const { icon: Icon, tint, ring, verb: demoVerb } = KIND_META[action.kind];
  const verb = isDemo ? demoVerb : action.booking ? 'Booked' : 'Approved';
  // Who it's for, on every state of the card. Stock drafts have no patient.
  const forWhom = action.patientId && !hidePatient && <span className="font-normal text-app-muted"> · {action.patientName}</span>;
  // A clinical draft can't be signed blind: the first click opens the reasoning, the second signs.
  const approveLabel = action.requiresClinician ? 'Sign & approve'
    : action.reassign ? 'Move visit'
    : action.booking ? 'Book visit'
    : action.invoice ? 'Issue invoice'
    : action.reminder ? 'Open email'
    : action.labOrder ? 'Order test'
    : 'Approve';
  const mustReview = action.requiresClinician && !showWhy;
  // A role only approves the kinds of work it owns; everything else is visible
  // but read-only, so nobody is left wondering where a draft went.
  const owned = canAction(action);

  // Medication drafts are checked against the patient as they are now, and again after every edit.
  const patient = usePatients().getPatient(action.patientId);
  const orderText = `${action.label} ${action.detail}`;
  const allergy = action.kind === 'medication' ? allergyConflict(orderText, patient?.allergies) : undefined;
  const pregnancy = action.kind === 'medication' && isPregnant(patient?.medicalHistory, todayKey()) ? pregnancyConflict(orderText) : undefined;

  const handleApprove = async () => {
    if (!await approve(action.id)) return;
    toast(`${verb}: ${action.label}`, {
      description: `${action.patientName} · ${action.detail}`,
      variant: 'ai',
      action: { label: 'Undo', onClick: () => reset(action.id) },
    });
  };

  const handleDismiss = async () => {
    if (!await dismiss(action.id)) return;
    toast('Draft dismissed', {
      description: `${action.label} for ${action.patientName} was not actioned.`,
      variant: 'warning',
      action: { label: 'Undo', onClick: () => reset(action.id) },
    });
  };

  /** Swaps the old slot's text for the new one; appends it if the text no longer contains it. */
  const retext = (from: string, to: string) =>
    from === to ? action.detail : action.detail.includes(from) ? action.detail.replaceAll(from, to) : `${action.detail} · ${to}`;

  const cancelEdit = () => {
    setDraft(action.detail);
    setDate(action.booking?.date ?? action.labOrder?.collectOn ?? '');
    setTime(action.booking?.time ?? '');
    setEditing(false);
  };

  const saveEdit = () => {
    if (action.booking) {
      if (problem) return;
      amend(action.id, {
        booking: { ...action.booking, date, time },
        detail: retext(slotLabel(action.booking.date, action.booking.time), slotLabel(date, time)),
      });
    } else if (action.labOrder) {
      if (problem) return;
      amend(action.id, {
        labOrder: { ...action.labOrder, collectOn: date },
        detail: retext(dateLabel(action.labOrder.collectOn), dateLabel(date)),
      });
    } else {
      amend(action.id, { detail: draft.trim() || action.detail });
    }
    setEditing(false);
    toast('Draft updated', { description: 'Your changes replaced the AI’s suggestion.', variant: 'info' });
  };

  if (status === 'dismissed') {
    return (
      <div
        className="reveal flex items-center gap-3 p-3.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] opacity-70"
        style={{ animationDelay: `${index * 50}ms` }}
      >
        <X className="w-4 h-4 text-app-subtle flex-shrink-0" />
        <p className="text-sm text-app-subtle flex-1 min-w-0 truncate line-through">{action.label}</p>
        <button
          onClick={() => reset(action.id)}
          className="text-xs font-semibold text-app-muted hover:text-app transition-colors focus-ring rounded inline-flex items-center gap-1"
        >
          <Undo2 className="w-3 h-3" /> Restore
        </button>
      </div>
    );
  }

  if (status === 'approved') {
    return (
      <div
        className="reveal flex items-center gap-3 p-3.5 rounded-xl border border-emerald-500/25 bg-emerald-500/[0.07]"
        style={{ animationDelay: `${index * 50}ms` }}
      >
        <div className="w-7 h-7 rounded-lg bg-emerald-500/15 flex items-center justify-center flex-shrink-0">
          <Check className="w-4 h-4 text-emerald-400" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium text-app truncate">{verb} — {action.label}{forWhom}</p>
          <p className="text-xs text-app-subtle truncate">{action.detail}</p>
        </div>
        <button
          onClick={() => reset(action.id)}
          className="text-xs font-semibold text-app-muted hover:text-app transition-colors focus-ring rounded inline-flex items-center gap-1 flex-shrink-0"
        >
          <Undo2 className="w-3 h-3" /> Undo
        </button>
      </div>
    );
  }

  if (!owned) {
    return (
      <div
        className="reveal rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 p-3.5 flex items-start gap-3"
        style={{ animationDelay: `${index * 50}ms` }}
      >
        <div className={cn('w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 opacity-60', ring)}>
          <Icon className={cn('w-4 h-4', tint)} />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium text-app-muted">{action.label}{forWhom}</p>
          <p className="text-xs text-app-subtle mt-0.5 leading-relaxed">{action.detail}</p>
        </div>
        <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-semibold bg-[var(--surface-3)] text-app-subtle flex-shrink-0">
          <Lock className="w-2.5 h-2.5" />
          Not your queue
        </span>
      </div>
    );
  }

  return (
    <div
      className="reveal rounded-xl border border-[var(--border)] bg-[var(--surface-1)] overflow-hidden"
      style={{ animationDelay: `${index * 50}ms` }}
    >
      {/* Actions wrap under the text on narrow screens instead of squeezing it to one word per line. */}
      <div className={cn('p-3.5 flex flex-wrap items-start gap-3', !stacked && 'sm:flex-nowrap')}>
        <div className={cn('w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0', ring)}>
          <Icon className={cn('w-4 h-4', tint)} />
        </div>

        <div className={cn('flex-1 min-w-0 basis-[calc(100%-2.75rem)]', !stacked && 'sm:basis-0')}>
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-semibold text-app">{action.label}{forWhom}</p>
            {action.requiresClinician && (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-xs font-semibold bg-amber-500/15 text-amber-300">
                <ShieldCheck className="w-2.5 h-2.5" /> Clinician sign-off
              </span>
            )}
            {action.minutesSaved > 0 && <span className="inline-flex items-center gap-1 text-xs text-app-subtle">
              <Clock className="w-2.5 h-2.5" /> saves ~{action.minutesSaved} min
            </span>}
          </div>

          {!isDemo && action.booking && <p className="text-xs text-app-muted mt-1">Requested · {action.source}</p>}
          {editing ? (
            <div className="mt-2">
              <div className="flex flex-col sm:flex-row gap-2">
                {action.booking || action.labOrder ? (
                  <>
                    <GlassInput
                      type="date"
                      value={date}
                      min={todayKey()}
                      onChange={e => setDate(e.target.value)}
                      aria-label={action.booking ? 'Visit date' : 'Collection date'}
                      className="h-9 text-xs"
                    />
                    {action.booking && (
                      <GlassInput
                        type="time"
                        step={1800}
                        value={time}
                        onChange={e => setTime(e.target.value)}
                        aria-label="Visit time"
                        className="h-9 text-xs"
                      />
                    )}
                  </>
                ) : (
                  <GlassInput
                    value={draft}
                    onChange={e => setDraft(e.target.value)}
                    aria-label={`Edit details for ${action.label}`}
                    className="h-9 text-xs"
                  />
                )}
                <div className="flex gap-2 flex-shrink-0">
                  <GlassButton size="sm" variant="primary" onClick={saveEdit} disabled={!!problem && !!(action.booking || action.labOrder)}>Save</GlassButton>
                  <GlassButton size="sm" variant="ghost" onClick={cancelEdit}>
                    Cancel
                  </GlassButton>
                </div>
              </div>
              {problem && (action.booking || action.labOrder) && (
                <p role="alert" className="text-sm text-amber-500 mt-1.5">{problem}</p>
              )}
            </div>
          ) : (
            <p className="text-sm text-app-muted mt-1 leading-relaxed">{action.detail}</p>
          )}
          {allergy && (
            <p role="alert" className="mt-2 px-2.5 py-1.5 rounded-lg border border-red-500/30 bg-red-500/10 text-sm font-semibold text-app">
              Can't approve: {action.patientName} has a recorded {allergy} allergy. Edit the drug or dismiss the draft.
            </p>
          )}
          {pregnancy && !allergy && (
            <p role="alert" className="mt-2 px-2.5 py-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 text-sm font-semibold text-app">
              {action.patientName} is pregnant: {pregnancy} are avoided in pregnancy. Approve only if you mean to.
            </p>
          )}

          <button
            onClick={() => setShowWhy(v => !v)}
            aria-expanded={showWhy}
            className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-app-subtle hover:text-app transition-colors focus-ring rounded"
          >
            <Info className="w-3 h-3" />
            {showWhy ? 'Hide reasoning' : 'Why this?'}
          </button>

          {showWhy && (
            <div className="mt-2 p-2.5 rounded-lg bg-[var(--surface-2)] border border-[var(--border)]">
              <p className="text-sm text-app-muted leading-relaxed">{action.rationale}</p>
              <p className="text-sm text-app-subtle mt-1.5 italic">Source signal: “{action.source}”</p>
            </div>
          )}
        </div>

        {!editing && (
          <div className={cn('flex flex-wrap items-center justify-end gap-1 w-full', !stacked && 'sm:w-auto')}>
            {/* ponytail: a filed record or patient note isn't edited here yet — the text would change, not what's filed. */}
            {!action.record && !action.labReview && (isDemo || !action.oneAtATime) && (
              <button
                onClick={() => setEditing(true)}
                aria-label={`Edit ${action.label}`}
                className="p-2.5 rounded-lg text-app-muted hover:text-app hover:bg-[var(--surface-2)] transition-colors focus-ring"
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              onClick={handleDismiss}
              aria-label={`Dismiss ${action.label}`}
              className="p-2.5 rounded-lg text-app-muted hover:text-red-400 hover:bg-red-500/10 transition-colors focus-ring"
            >
              <X className="w-3.5 h-3.5" />
            </button>
            {mustReview ? (
              <GlassButton size="sm" variant="outline" onClick={() => setShowWhy(true)} disabled={!!allergy} className="ml-1">
                <ShieldCheck className="w-3.5 h-3.5" /> Review
              </GlassButton>
            ) : (
              <GlassButton size="sm" variant="primary" onClick={handleApprove} disabled={!!allergy} className="ml-1">
                <Check className="w-3.5 h-3.5" /> {approveLabel}
              </GlassButton>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
