import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAppointments } from '../context/AppointmentsContext';
import { useBilling } from '../context/BillingContext';
import { useLab } from '../context/LabContext';
import { useSession } from '../context/SessionContext';
import { useClinicalState } from '../context/clinical';
import { todayKey, addDays } from '../utils/date';
import { series } from '../lib/operations';
import { GlassCard } from '../components/ui/GlassCard';
import { PageHeader } from '../components/ui/PageHeader';

export default function Analytics() {
  const { can, role } = useSession();
  const { appointments } = useAppointments();
  const { tests } = useLab();
  const { bills } = useBilling();
  const today = useClinicalState().data.today ?? todayKey();
  const [end, setEnd] = useState(today);
  const [days, setDays] = useState(7);
  const [picked, pick] = useState('');
  const [metric, choose] = useState('');
  const data = [
    {
      title: 'Appointments',
      path: '/appointments',
      rows: appointments
        .filter((a) => !role.doctorId || a.doctorId === role.doctorId)
        .map((a) => ({ ...a, label: a.time + ' · ' + a.doctorName })),
    },
    {
      title: 'Lab orders',
      path: '/laboratory',
      rows: tests
        .filter((t) => !role.doctorId || t.doctorId === role.doctorId)
        .map((t) => ({ ...t, date: t.orderedDate, label: t.testName })),
    },
    { title: 'Invoices', path: '/billing', rows: bills.map((b) => ({ ...b, label: b.id })) },
  ].filter((m) => can(m.path));
  const selected = data.find((m) => m.title === metric) ?? data[0];
  const points = series(selected.rows, end, days);
  const max = Math.max(1, ...points.flatMap((p) => [p.current, p.previous]));
  const date = points.some((p) => p.date === picked) ? picked : end;
  const total = points.reduce((s, p) => s + p.current, 0);
  const previous = points.reduce((s, p) => s + p.previous, 0);
  return (
    <div className="space-y-5">
      <PageHeader
        department="analytics"
        title="Analytics"
        subtitle={role.doctorId ? 'Your activity' : 'Hospital activity'}
        actions={
          <div className="flex gap-2 flex-wrap">
            <select
              aria-label="Period"
              className="ops-input"
              value={days}
              onChange={(e) => setDays(+e.target.value)}
            >
              {[7, 14, 30].map((n) => (
                <option key={n} value={n}>
                  {n} days
                </option>
              ))}
            </select>
            <input
              type="date"
              aria-label="Through date"
              className="ops-input"
              value={end}
              min="1900-01-01"
              max="2100-12-31"
              onChange={(e) => {
                if (e.target.validity.valid && e.target.value) setEnd(e.target.value);
              }}
            />
          </div>
        }
      />
      <div className="flex flex-wrap gap-2">
        {data.map((m) => (
          <button
            className="ops-pill"
            aria-pressed={selected === m}
            key={m.title}
            onClick={() => choose(m.title)}
          >
            {m.title}
          </button>
        ))}
      </div>
      <GlassCard hover={false}>
        <div className="flex flex-wrap gap-4 items-center justify-between">
          <div>
            <div className="text-4xl font-bold tabular-nums">{total}</div>
            <p className="text-sm text-app-muted mt-1">
              {selected.title} · {points[0].date} – {end}
            </p>
          </div>
          <div className="text-sm">
            <span className="text-primary font-bold">
              {total > previous ? '+' : ''}
              {total - previous}
            </span>{' '}
            vs. previous {days} days ({previous})
          </div>
        </div>
        <div className="overflow-x-auto">
          <div className="flex gap-1 mt-6" style={{ minWidth: days * 34 }}>
            {points.map((p) => (
              <button
                key={p.date}
                aria-pressed={p.date === date}
                aria-label={p.date + ', ' + p.current + ' current, ' + p.previous + ' previous'}
                onClick={() => pick(p.date)}
                className="flex-1 rounded-xl aria-pressed:bg-primary/10 hover:bg-primary/5 focus-ring text-xs pb-2"
              >
                <span className="flex h-48 justify-center items-end gap-0.5 pb-3">
                  <span
                    className="w-1/4 max-w-8 bg-slate-400/50 rounded-t-lg transition-all"
                    style={{ height: Math.max(1, (95 * p.previous) / max) + '%' }}
                  />
                  <span
                    className="w-1/4 max-w-8 bg-gradient-to-t from-indigo-600 to-violet-400 rounded-t-lg transition-all"
                    style={{ height: Math.max(1, (95 * p.current) / max) + '%' }}
                  />
                </span>
                {p.date.slice(-2)}
              </button>
            ))}
          </div>
        </div>
        <p className="text-xs text-app-muted mt-4">
          Purple · selected period · Gray · previous period · Select a day for details.
        </p>
      </GlassCard>
      <GlassCard hover={false}>
        <h2 className="section-title">
          {date} · {selected.title}
        </h2>
        <p className="text-sm text-app-muted mb-3">
          {points.find((p) => p.date === date)?.current} records ·{' '}
          {points.find((p) => p.date === date)?.previous} on {addDays(date, -days)}
        </p>
        {selected.rows
          .filter((r) => r.date === date)
          .map((r) => (
            <Link
              className="ops-row"
              key={r.id}
              to={'/patients/' + encodeURIComponent(r.patientId) + '?tab=timeline'}
            >
              <span>
                {r.patientName}
                <small className="block text-app-muted">{r.label}</small>
              </span>
              {r.status} ↗
            </Link>
          ))}
      </GlassCard>
    </div>
  );
}
