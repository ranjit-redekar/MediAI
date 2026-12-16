import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useBilling } from '../../context/BillingContext';
import { useLab } from '../../context/LabContext';
import { useAppointments } from '../../context/AppointmentsContext';
import { useJourney } from '../../context/JourneyContext';
import { useSession } from '../../context/SessionContext';
import { useClinicalState } from '../../context/clinical';
import { canSummarizeVisits } from '../../lib/copilot';
import { todayKey } from '../../utils/date';
import type { Patient } from '../../types';

export function Patient360({ patient }: { patient: Patient }) {
  const { can, role } = useSession();
  const { bills } = useBilling();
  const { visits } = useJourney();
  const { tests } = useLab();
  const { appointments } = useAppointments();
  const today = useClinicalState().data.today ?? todayKey();
  const [filter, set] = useState('');
  const events: { kind: string; date: string; title: string; detail: string; path: string }[] = [];
  const own = (v: { patientId: string }) => v.patientId === patient.id;
  if (canSummarizeVisits(role))
    for (const r of patient.medicalHistory ?? []) {
      events.push({
        kind: 'Records',
        date: r.date,
        title: r.diagnosis,
        detail: r.visitType ?? 'Encounter',
        path: '?tab=history',
      });
      if (r.medications?.length)
        events.push({
          kind: 'Prescriptions',
          date: r.date,
          title: r.medications.join(', '),
          detail: 'From medical history',
          path: '?tab=history',
        });
    }
  if (can('/appointments'))
    for (const a of appointments.filter(own))
      events.push({
        kind: 'Visits',
        date: a.date,
        title: a.doctorName,
        detail: a.time + ' · ' + a.status,
        path: '?tab=appointments',
      });
  if (can('/journey'))
    for (const v of visits.filter(own).filter((v) => v.stage !== 'Scheduled'))
      events.push({
        kind: 'Today',
        date: today,
        title: v.stage,
        detail: v.scheduledTime,
        path: '/journey?visit=' + encodeURIComponent(v.id),
      });
  if (can('/laboratory'))
    for (const t of tests.filter(own))
      events.push({
        kind: 'Labs',
        date: t.completedDate ?? t.orderedDate,
        title: t.testName,
        detail: t.status + ' · ' + t.doctorName,
        path: '/laboratory',
      });
  if (can('/billing'))
    for (const b of bills.filter(own))
      events.push({
        kind: 'Billing',
        date: b.date,
        title: b.id + ' · ' + b.total.toLocaleString(),
        detail: b.status,
        path: '/billing?invoice=' + encodeURIComponent(b.id),
      });
  const list = events
    .filter((e) => !filter || filter === e.kind)
    .sort((a, b) => b.date.localeCompare(a.date));
  return (
    <section className="glass-panel border border-[var(--border)] rounded-3xl p-5">
      <h2 className="section-title">Patient 360°</h2>
      <div className="flex gap-2 flex-wrap my-4">
        {['', ...new Set(events.map((e) => e.kind))].map((k) => (
          <button key={k} aria-pressed={filter === k} onClick={() => set(k)} className="ops-pill">
            {k || 'All events'}
          </button>
        ))}
      </div>
      <div className="border-l-2 border-primary/20 ml-2">
        {list.map((e, i) => (
          <Link key={i} className="ops-row relative pl-5" to={e.path}>
            <span className="absolute -left-1.5 rounded-full w-2.5 h-2.5 bg-primary" />
            <span>
              <small className="text-primary font-semibold">
                {e.date} · {e.kind}
              </small>
              <strong className="block mt-1">{e.title}</strong>
              <span className="text-app-muted">{e.detail}</span>
            </span>
            ↗
          </Link>
        ))}
      </div>
      {!list.length && <p>No events in this view.</p>}
    </section>
  );
}
