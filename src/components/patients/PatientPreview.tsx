import { Link } from 'react-router-dom';
import { ArrowUpRight, CalendarDays, CalendarPlus, FileText, User } from 'lucide-react';
import { useAppointments } from '../../context/AppointmentsContext';
import { useSession } from '../../context/SessionContext';
import type { Patient } from '../../types';
import { ageLabel, todayKey } from '../../utils/date';
import { GlassModal } from '../ui/GlassModal';
import { GlassBadge } from '../ui/GlassBadge';
import { AllergyRow } from './AllergyRow';

export function PatientPreview({ patient, close }: { patient: Patient; close: () => void }) {
  const { can } = useSession();
  const { appointments } = useAppointments();
  const profile = `/patients/${encodeURIComponent(patient.id)}`;
  const visits = (patient.medicalHistory ?? []).slice().sort((a,b) => b.date.localeCompare(a.date)).slice(0, 3);
  const today = todayKey();
  const scheduled = appointments.filter(a => a.patientId === patient.id && a.status === 'Scheduled' && a.date >= today)
    .sort((a,b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time)).slice(0, 3);
  return (
    <GlassModal isOpen drawer onClose={close} title="Patient preview" footer={
      <>
        {can('/appointments/new') && <Link className="inline-flex items-center gap-2 rounded-xl focus-ring text-sm font-semibold text-app-muted px-3 py-2" to={`/appointments/new?patient=${encodeURIComponent(patient.id)}`}>
          <CalendarPlus className="w-4 h-4" /> Book visit
        </Link>}
        <Link className="inline-flex items-center gap-2 rounded-xl focus-ring text-sm font-semibold bg-indigo-600 text-[color:var(--primary-contrast)] px-4 py-2.5" to={profile}>
          Full profile <ArrowUpRight className="w-4 h-4" />
        </Link>
      </>
    }>
      <div className="space-y-6">
        <section className="p-4 rounded-2xl bg-primary/5 border border-primary/15">
          <div className="flex items-center gap-3">
            {patient.avatar ? <img src={patient.avatar} alt="" className="h-14 w-14 rounded-2xl object-cover" /> : <User />}
            <div className="min-w-0 break-words">
              <h3 className="text-xl font-semibold">{patient.name}</h3>
              <p className="text-sm text-app-muted">{patient.id} · {ageLabel(patient.age)} · {patient.gender}</p>
            </div>
          </div>
          <div className="flex gap-2 items-center flex-wrap mt-4 text-sm">
            <GlassBadge size="sm" variant={patient.status === 'Critical' ? 'danger' : patient.status === 'Active' ? 'success' : 'default'}>{patient.status}</GlassBadge>
            {patient.bloodGroup && <span>Blood group {patient.bloodGroup}</span>}
          </div>
          <AllergyRow allergies={patient.allergies} />
        </section>
        {can('/appointments') && <section>
          <h3 className="section-title flex items-center gap-2"><CalendarDays className="w-4 h-4 text-teal-500" /> Scheduled visits</h3>
          {!scheduled.length && <p className="text-sm mt-2 text-app-muted">No visits scheduled for today or later.</p>}
          {scheduled.map(a => <div key={a.id} className="mt-3 p-3 rounded-xl bg-[var(--surface-2)] text-sm">
            <p className="font-semibold tabular-nums">{a.date} · {a.time}</p>
            <p className="text-app-muted">{a.doctorName} · {a.type}</p>
          </div>)}
        </section>}
        <section>
          <h3 className="section-title flex items-center gap-2"><FileText className="w-4 h-4 text-indigo-400" /> Recent records</h3>
          {!visits.length && <p className="text-sm mt-2 text-app-muted">No visits recorded yet.</p>}
          {visits.map(v => <div key={v.id} className="py-3 border-b border-line text-sm">
            <p className="text-xs text-app-muted tabular-nums">{v.date}</p>
            <p className="mt-1 font-medium break-words">{v.diagnosis}</p>
          </div>)}
        </section>
        <div className="flex flex-wrap gap-4 text-sm font-semibold text-primary-light">
          <Link className="focus-ring" to={profile + '?tab=history'}>Medical history</Link>
          <Link className="focus-ring" to={profile + '?tab=labs'}>Lab results</Link>
        </div>
      </div>
    </GlassModal>
  );
}
