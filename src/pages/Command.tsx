import { callbackId } from '../lib/demoVisit';
import { describe } from '../lib/portalBooking';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useCountUp } from '../hooks/useCountUp';
import { ArrowUpRight, ClipboardCheck } from 'lucide-react';
import { useSession } from '../context/SessionContext';
import { useAppointments } from '../context/AppointmentsContext';
import { useOperations } from '../context/operations';
import { useAIActions } from '../context/AIActionsContext';
import { useJourney } from '../context/JourneyContext';
import { usePharmacy } from '../context/PharmacyContext';
import { useBilling } from '../context/BillingContext';
import { useLab } from '../context/LabContext';
import { useClinicalState } from '../context/clinical';
import { todayKey } from '../utils/date';
import { daysUntilExpiry, stockStatus, targetStockOf } from '../data/pharmacy';
import { NAV_BY_ID } from '../data/navigation';
import { PageHeader } from '../components/ui/PageHeader';
import { GlassCard } from '../components/ui/GlassCard';
import { ShiftReport } from '../components/ai/ShiftReport';

function Counter({ value }: { value: number }) {
  const count = useCountUp(value, 420);
  return (
    <strong className="text-3xl block tabular-nums" aria-label={String(value)}>
      {Math.round(count)}
    </strong>
  );
}
export default function Command() {
  const { role, can, isDemo } = useSession();
  const { beds, requests, request, applyDemo, error, audit, busy } = useOperations();
  const { appointments } = useAppointments();
  const { pending } = useAIActions();
  const { visits } = useJourney();
  const { medicines } = usePharmacy();
  const { bills } = useBilling();
  const { tests } = useLab();
  const today = useClinicalState().data.today ?? todayKey();
  const [log, show] = useState(false);
  const [search, set] = useState('');
  const desk = ['admin', 'receptionist'].includes(role.id);
  const own = visits.filter(
    (v) =>
      !role.doctorId ||
      v.bookedDoctor?.id === role.doctorId ||
      v.consultations.some((c) => c.doctorId === role.doctorId),
  );
  const waiting = own.filter((v) => v.stage === 'Reception');
  const consults = own.filter((v) => v.stage === 'Consultation');
  const supply = medicines.filter((m) => daysUntilExpiry(m) <= 30 || stockStatus(m) !== 'In Stock');
  const labs = tests.filter(
    (t) =>
      t.status !== 'Completed' &&
      (t.collectOn ?? t.orderedDate) <= today &&
      (!role.doctorId || t.doctorId === role.doctorId),
  );
  const stats = [
    { id: 'queue', label: 'At reception', value: waiting.length },
    {
      id: 'journey',
      label: role.id === 'pharmacist' ? 'At pharmacy' : 'In consultation',
      value: role.id === 'pharmacist' ? own.filter((v) => v.stage === 'Pharmacy').length : consults.length,
    },
    { id: 'beds', label: 'Available beds', value: beds.filter((b) => b.status === 'Available').length },
    { id: 'laboratory', label: 'Open orders due', value: labs.length },
    { id: 'billing', label: 'Overdue invoices', value: bills.filter((b) => b.status === 'Overdue').length },
    { id: 'pharmacy', label: 'Stock alerts', value: supply.length },
    { id: 'approvals', label: 'My approvals', value: pending.length },
  ].filter((m) => can('/' + m.id));
  return (
    <div className="space-y-5">
      <PageHeader
        department="command"
        title="Command center"
        subtitle={role.name + ' · ' + today + (isDemo ? ' · Simulation' : '')}
        actions={
          can('/analytics') && (
            <Link className="ops-pill" to="/analytics">
              View trends ↗
            </Link>
          )
        }
      />
      {error && <p role="alert">{error}</p>}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3">
        {stats.map((m) => {
          const Icon = NAV_BY_ID[m.id]?.icon ?? ClipboardCheck;
          return (
            <Link
              key={m.id}
              to={'/' + m.id}
              className="glass-panel p-4 rounded-2xl border border-[var(--border)] hover:border-primary transition-all hover:-translate-y-1 focus-ring"
            >
              <div className="flex items-center justify-between mb-3">
                <span className="bg-primary/10 text-primary p-2 rounded-xl">
                  <Icon size={20} />
                </span>
                <ArrowUpRight size={16} />
              </div>
              <Counter value={m.value} />
              <span className="text-sm text-app-muted">{m.label}</span>
            </Link>
          );
        })}
      </div>
      <ShiftReport stats={stats} />
      {desk && (
        <GlassCard hover={false}>
          <h2 className="section-title">Appointment requests · {requests.length}</h2>
          <p className="text-sm text-app-muted">
            Confirm changes with the patient and update the booking before closing the request.
          </p>
          {requests.map((r) => {
            if (isDemo && r.booking === callbackId)
              return (
                <div className="ops-row flex-wrap" key={r.booking}>
                  <span>Receptionist callback · {r.patient} · Simulation only</span>
                  <button className="ops-pill" disabled={busy} onClick={() => request(r.booking, 'Reviewed')}>
                    Complete demo callback
                  </button>
                </div>
              );
            const a = appointments.find((x) => x.id === r.booking);
            return (
              <div className="ops-row flex-wrap" key={r.booking}>
                <Link
                  to={
                    a && !a.slotId ? '/appointments/' + encodeURIComponent(a.id) + '/edit' : '/appointments'
                  }
                >
                  {r.request} · {a?.patientName ?? r.booking} ·{' '}
                  {r.original ? describe(r.original) : a?.date + ' ' + a?.time} ↗
                </Link>
                {isDemo && r.original && (
                  <>
                    {r.replacement && (
                      <span>
                        Requested · {describe(r.replacement)} · {r.replacement.doctorName}
                      </span>
                    )}
                    <button className="ops-pill" disabled={busy} onClick={() => applyDemo(r.booking)}>
                      {r.replacement ? 'Apply new time' : 'Confirm cancellation'}
                    </button>
                  </>
                )}
                <button className="ops-pill" disabled={busy} onClick={() => request(r.booking, 'Reviewed')}>
                  Close request
                </button>
              </div>
            );
          })}
        </GlassCard>
      )}
      {can('/queue') && (
        <GlassCard hover={false}>
          <h2 className="section-title">
            {role.doctorId ? 'My active visits' : 'Active visits'} · {consults.length + waiting.length}
          </h2>
          {[...consults, ...waiting].map((v) => (
            <Link key={v.id} className="ops-row" to={'/journey?visit=' + encodeURIComponent(v.id)}>
              <span>
                {v.patientName}
                <small className="block text-app-muted">{v.bookedDoctor?.name}</small>
              </span>
              {v.stage} ↗
            </Link>
          ))}
        </GlassCard>
      )}
      {can('/pharmacy') && (
        <GlassCard hover={false}>
          <h2 className="section-title">Inventory watch</h2>
          <p className="text-sm text-app-muted">
            Stock levels and expiry within 30 days · Review reorder drafts in Approvals
          </p>
          {supply.map((m) => (
            <Link className="ops-row" key={m.id} to="/pharmacy">
              <span>
                {m.name}
                <small className="block text-app-muted">
                  {stockStatus(m)} · Expires {m.expiryDate}
                </small>
              </span>
              {daysUntilExpiry(m) <= 30
                ? 'Review expiry'
                : 'Reorder suggestion · ' + (targetStockOf(m) - m.stock)}
            </Link>
          ))}
        </GlassCard>
      )}
      {role.id === 'admin' && (
        <GlassCard hover={false}>
          <button className="ops-pill" aria-expanded={log} onClick={() => show(!log)}>
            Recent audit history ({audit.length})
          </button>
          {log && (
            <>
              <p className="text-xs mt-3 text-app-muted">
                {isDemo
                  ? 'Bed and portal activity in this demo session'
                  : 'Latest 100 clinical changes, decisions, bed and request events'}
              </p>
              <input
                className="ops-input mt-3"
                placeholder="Filter activity"
                aria-label="Filter activity"
                value={search}
                onChange={(e) => set(e.target.value)}
              />
              {audit
                .filter((a) => Object.values(a).join(' ').toLowerCase().includes(search.toLowerCase()))
                .map((a, i) => (
                  <div key={i} className="ops-row">
                    <span>
                      {a.entity} · {a.operation} · {a.key}
                      <small className="block text-app-muted">{a.actor || 'System'}</small>
                    </span>
                    {new Date(a.occurred_at).toLocaleString()}
                  </div>
                ))}
            </>
          )}
        </GlassCard>
      )}
    </div>
  );
}
