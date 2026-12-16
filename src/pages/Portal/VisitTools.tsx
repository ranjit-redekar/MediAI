import { useState, useEffect } from 'react';
import { tokenFor } from '../../lib/operations';
import { QRCodeSVG } from 'qrcode.react';
import { useOperations } from '../../context/operations';
import { GlassModal } from '../../components/ui/GlassModal';
import type { Appointment } from '../../types';

export function VisitTools({ visits }: { visits: Appointment[] }) {
  const { requests, request, error, family, busy } = useOperations();
  const [now, tick] = useState(Date.now);
  useEffect(() => {
    if (!family.length) return;
    const t = setInterval(() => tick(Date.now()), 1000);
    return () => clearInterval(t);
  }, [family.length]);
  const [id, select] = useState('');
  const visit = visits.find((v) => v.id === id) ?? visits[0];
  const pending = requests.find((r) => r.booking === visit?.id);
  const [choice, choose] = useState('');
  return (
    <div className="space-y-4">
      {error && <p role="alert">{error}</p>}
      {visit && (
        <div className="glass-panel rounded-2xl p-5">
          <h2 className="section-title mb-3">Manage appointments</h2>
          <select
            className="ops-input w-full"
            aria-label="Choose appointment"
            value={visit.id}
            onChange={(e) => select(e.target.value)}
          >
            {visits.map((v) => (
              <option key={v.id} value={v.id}>
                {v.date} · {v.time} · {v.doctorName}
              </option>
            ))}
          </select>
          <div className="flex flex-wrap items-center gap-2 mt-3">
            {visit.type === 'In-Person' && (
              <button className="ops-pill" onClick={() => choose('QR')}>
                Check-in QR
              </button>
            )}
            {pending ? (
              <p role="status">{pending.request} requested · Awaiting staff review</p>
            ) : (
              ['Reschedule', 'Cancel'].map((c) => (
                <button key={c} className="ops-pill" onClick={() => choose(c)}>
                  {c === 'Cancel' ? 'Request cancellation' : 'Request new time'}
                </button>
              ))
            )}
          </div>
          {choice && (
            <GlassModal
              isOpen
              onClose={() => choose('')}
              title={choice === 'QR' ? 'Check in at reception' : choice + ' appointment?'}
              description={visit.date + ' · ' + visit.time + ' · ' + visit.doctorName}
            >
              {choice === 'QR' ? (
                <>
                  <QRCodeSVG value={'mediai:V-' + visit.id} size={190} marginSize={4} className="mx-auto" />
                  <p className="text-center mt-3 break-all">
                    Show this code to reception on the day of your appointment. After check-in, use token{' '}
                    {tokenFor('V-' + visit.id)}.<br />
                    mediai:V-{visit.id}
                  </p>
                </>
              ) : (
                <>
                  <p>Your appointment stays in place until the clinic confirms the change.</p>
                  <button
                    disabled={busy}
                    className="ops-pill mt-4"
                    onClick={async () => {
                      await request(visit.id, choice);
                      choose('');
                    }}
                  >
                    Submit request
                  </button>
                </>
              )}
            </GlassModal>
          )}
        </div>
      )}
      {family
        .filter((f) => Date.parse(f.expires) > now)
        .map((f, i) => (
          <div className="glass-panel rounded-2xl p-5" key={i}>
            <h2 className="section-title">Family · {f.name}</h2>
            <p className="text-xs text-app-muted">
              Schedule access through {new Date(f.expires).toLocaleDateString()}
            </p>
            {f.appointments?.map((a, j) => (
              <p className="ops-row" key={j}>
                {a.date} · {a.time} · {a.doctor}
              </p>
            )) ?? <p>No upcoming appointments</p>}
          </div>
        ))}
    </div>
  );
}
