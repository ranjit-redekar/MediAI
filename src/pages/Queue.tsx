import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useSession } from '../context/SessionContext';
import { useJourney } from '../context/JourneyContext';
import { queueRows, tokenFor } from '../lib/operations';
import { clockNow } from '../data/demoToday';
import { PageHeader } from '../components/ui/PageHeader';
import { GlassCard } from '../components/ui/GlassCard';

export default function Queue() {
  const { role } = useSession();
  const { visits, checkIn } = useJourney();
  const [now, setNow] = useState(clockNow);
  const [query, setQuery] = useState('');
  const [minutes, setMinutes] = useState(10);
  const [mine, scope] = useState(!!role.doctorId);
  useEffect(() => {
    const t = setInterval(() => setNow(clockNow()), 30000);
    return () => clearInterval(t);
  }, []);
  const rows = queueRows(visits, now.getTime(), minutes);
  const desk = ['admin', 'nurse', 'receptionist'].includes(role.id);
  const search = query.trim().toLowerCase();
  const qr = query.trim().startsWith('mediai:');
  const match = (v: (typeof visits)[number]) =>
    (!mine ||
      v.bookedDoctor?.id === role.doctorId ||
      v.consultations.some((c) => c.doctorId === role.doctorId)) &&
    (qr
      ? 'mediai:' + v.id === query.trim()
      : [v.patientName, v.id, tokenFor(v.id), v.bookedDoctor?.name].some((x) =>
          x?.toLowerCase().includes(search),
        ));
  const due = visits
    .filter((v) => v.stage === 'Scheduled' && match(v))
    .sort(
      (a, b) => (a.scheduledAt ?? 0) - (b.scheduledAt ?? 0) || a.scheduledTime.localeCompare(b.scheduledTime),
    );
  const waiting = rows.filter((r) => match(r.visit));
  return (
    <div className="space-y-5">
      <PageHeader
        department="queue"
        title="Patient queue"
        subtitle="Today · Urgent first, then arrival order"
        actions={
          <Link className="ops-pill" to="/journey">
            Open Today →
          </Link>
        }
      />
      <div className="flex gap-3 flex-wrap items-center">
        <input
          className="ops-input flex-1 min-w-0"
          placeholder="Patient, token or QR scanner…"
          aria-label="Find visit"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        {role.doctorId && (
          <button className="ops-pill" aria-pressed={mine} onClick={() => scope(!mine)}>
            My patients
          </button>
        )}
        <select
          className="ops-input"
          aria-label="Average service time"
          value={minutes}
          onChange={(e) => setMinutes(+e.target.value)}
        >
          {[5, 10, 15, 20, 30].map((n) => (
            <option key={n} value={n}>
              {n} min / patient
            </option>
          ))}
        </select>
      </div>
      <div className="grid lg:grid-cols-2 gap-5 items-start">
        <GlassCard hover={false}>
          <h2 className="section-title">Waiting · {waiting.length}</h2>
          <p className="text-xs my-3 text-app-muted">
            Estimates assume one line at the selected pace. Filtered patients keep their place.
          </p>
          {waiting.map(({ visit: v, waited, estimate }) => (
            <Link key={v.id} className="ops-row" to={'/journey?visit=' + encodeURIComponent(v.id)}>
              <span>
                <strong className="text-primary">{tokenFor(v.id)}</strong> · {v.patientName}
                <small className="block text-app-muted">
                  {v.priority} · {waited === undefined ? 'Arrival unavailable' : waited + ' min elapsed'}
                </small>
              </span>
              <span className="font-semibold">{estimate ? '~' + estimate + ' min' : 'Next'} →</span>
            </Link>
          ))}
          {!waiting.length && <p className="py-6 text-app-muted">No matching patients waiting</p>}
        </GlassCard>
        <GlassCard hover={false}>
          <h2 className="section-title">Expected · {due.length}</h2>
          {due.map((v) => (
            <div key={v.id} className="ops-row">
              <Link to={'/journey?visit=' + encodeURIComponent(v.id)}>
                {v.patientName}
                <small className="block text-app-muted">
                  {v.scheduledTime} · {v.bookedDoctor?.name}
                </small>
              </Link>
              {desk && (
                <button
                  className="ops-pill"
                  onClick={() => {
                    if (
                      !qr ||
                      window.confirm('Confirm the identity of ' + v.patientName + ' before check-in.')
                    )
                      checkIn(v.id);
                  }}
                >
                  Check in
                </button>
              )}
            </div>
          ))}
          {!due.length && <p className="py-6 text-app-muted">No matching bookings</p>}
        </GlassCard>
      </div>
    </div>
  );
}
