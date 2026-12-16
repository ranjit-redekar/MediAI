import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowUpRight,
  Award,
  CalendarDays,
  CalendarPlus,
  ChevronDown,
  ChevronRight,
  Clock3,
  Globe,
  Mail,
  Pencil,
  Phone,
  Stethoscope,
  UserRound,
  Users,
  Video,
} from 'lucide-react';
import { GlassCard } from '../../components/ui/GlassCard';
import { GlassBadge } from '../../components/ui/GlassBadge';
import { SearchInput } from '../../components/ui/SearchInput';
import { useDoctors } from '../../context/DoctorsContext';
import { useAppointments } from '../../context/AppointmentsContext';
import { usePatients } from '../../context/PatientsContext';
import { useClinicalState } from '../../context/clinical';
import { nextFreeSlot } from '../../data/slots';
import { addDays, ageLabel, fromDateKey, todayKey } from '../../utils/date';
import { initialsAvatar } from '../../utils/avatar';
import { APPOINTMENT_STATUS, RISK_TEXT, riskLevel } from '../../utils/status';
import { cn } from '../../utils/cn';
import type { Appointment, Doctor, Patient } from '../../types';

const tabs = [
  ['overview', 'Overview', UserRound],
  ['appointments', 'Appointments', CalendarDays],
  ['schedule', 'Schedule', Clock3],
  ['patients', 'Patients', Users],
] as const;
const colors = {
  Scheduled: 'bg-indigo-500',
  Completed: 'bg-teal-500',
  Cancelled: 'bg-rose-400',
  'No-Show': 'bg-amber-400',
};
const statuses = Object.keys(colors) as Appointment['status'][];
const linkStyle =
  'inline-flex items-center gap-1.5 text-sm font-semibold text-indigo-300 hover:underline rounded focus-ring';
const primary =
  'inline-flex justify-center items-center gap-2 rounded-xl bg-[var(--primary-strong)] hover:bg-indigo-700 text-[color:var(--primary-contrast)] font-semibold text-sm px-4 py-3 focus-ring transition-colors';
const weekday = (date: string) => fromDateKey(date).toLocaleDateString('en-US', { weekday: 'long' });
const shortDate = (date: string) =>
  fromDateKey(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
const when = (a: Appointment) => a.date + ' ' + a.time;
const chronological = (a: Appointment, b: Appointment) => when(a).localeCompare(when(b));

function Portrait({ person, large = false }: { person: Pick<Patient, 'avatar' | 'name'>; large?: boolean }) {
  const fallback = initialsAvatar(person.name);
  return (
    <img
      alt=""
      src={person.avatar || fallback}
      onError={(e) => {
        if (e.currentTarget.src !== fallback) e.currentTarget.src = fallback;
      }}
      className={cn(
        'shrink-0 object-cover',
        large
          ? 'size-20 sm:size-28 rounded-3xl ring-4 ring-[var(--surface-1)] shadow-md'
          : 'size-10 rounded-full',
      )}
    />
  );
}

export function DoctorDetail() {
  const { id } = useParams();
  const doctor = useDoctors().getDoctor(id ?? '');
  if (!doctor)
    return (
      <div className="py-24 text-center">
        <h1 className="section-title mb-3">Doctor not found</h1>
        <Link className={linkStyle} to="/doctors">
          Back to doctors
        </Link>
      </div>
    );
  return <Profile key={doctor.id} doctor={doctor} />;
}

function Profile({ doctor: d }: { doctor: Doctor }) {
  const [params] = useSearchParams();
  const tab = tabs.find(([id]) => id === params.get('tab'))?.[0] ?? 'overview';
  const today = useClinicalState().data.today ?? todayKey();
  const { appointments } = useAppointments();
  const { patients } = usePatients();
  const visits = appointments.filter((a) => a.doctorId === d.id).sort(chronological);
  const ids = new Set(visits.map((a) => a.patientId));
  const roster = patients.filter((p) => ids.has(p.id)).sort((a, b) => a.name.localeCompare(b.name));
  const completed = visits.filter((a) => a.status === 'Completed').length;
  const finished = visits.filter((a) => a.status !== 'Scheduled').length;
  const slot = nextFreeSlot(d, visits);
  const booking = '/appointments/new?doctor=' + encodeURIComponent(d.id);
  const counts = { overview: null, schedule: null, appointments: visits.length, patients: roster.length };
  const stats = [
    ['Experience', d.experience + ' ' + (d.experience === 1 ? 'year' : 'years')],
    ['Patients with bookings', roster.length.toLocaleString()],
    ['Consultation fee', d.consultationFee == null ? '—' : '$' + d.consultationFee.toLocaleString()],
    ['Completion', finished ? Math.round((100 * completed) / finished) + '%' : '—'],
  ];
  return (
    <div className="mx-auto max-w-7xl space-y-5 text-app [overflow-wrap:anywhere]">
      <div className="flex items-center justify-between">
        <Link
          className="inline-flex items-center gap-2 text-app-muted hover:text-app rounded focus-ring text-sm"
          to="/doctors"
        >
          <ArrowLeft size={16} />
          Doctors
        </Link>
        <Link
          className="flex items-center gap-2 text-sm font-medium text-app-muted hover:text-app focus-ring rounded"
          to={'/doctors/' + encodeURIComponent(d.id) + '/edit'}
        >
          <Pencil size={15} />
          Edit profile
        </Link>
      </div>
      <GlassCard padding="none" className="overflow-hidden">
        <div className="relative isolate p-5 sm:p-7 bg-gradient-to-br from-teal-500/10 via-transparent to-indigo-500/10">
          <svg
            aria-hidden="true"
            viewBox="0 0 520 220"
            preserveAspectRatio="none"
            className="absolute -z-10 inset-y-0 right-0 w-1/2 h-full text-teal-500 opacity-[0.12] pointer-events-none"
          >
            {Array.from({ length: 18 }, (_, i) => (
              <path
                key={i}
                d={`M0 ${230 + i * 3} C180 ${210 - i * 7} 250 ${-35 + i * 12} 550 ${30 + i * 4}`}
                stroke="currentColor"
                fill="none"
              />
            ))}
          </svg>
          <div className="flex flex-col xl:flex-row xl:items-center gap-5">
            <div className="flex gap-4 sm:gap-6 items-center min-w-0 flex-1">
              <Portrait person={d} large />
              <div className="min-w-0">
                <div className="flex gap-2 items-center flex-wrap text-xs text-app-subtle">
                  <GlassBadge
                    size="sm"
                    variant={
                      d.status === 'Available' ? 'success' : d.status === 'Busy' ? 'warning' : 'default'
                    }
                  >
                    <span className="rounded-full size-1.5 bg-current" />
                    {d.status}
                  </GlassBadge>
                  <span>{d.department}</span>
                </div>
                <h1 className="text-xl sm:text-3xl font-bold tracking-tight mt-2">{d.name}</h1>
                <p className="mt-1 text-app-muted text-sm sm:text-base">
                  {[d.specialty, d.qualification].filter(Boolean).join(' · ')}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap xl:flex-col gap-3 items-center">
              <Link className={primary} to={booking}>
                <CalendarPlus size={17} />
                Book appointment
              </Link>
              {slot && (
                <Link to={booking + '&date=' + slot.date + '&time=' + slot.time} className={linkStyle}>
                  <Clock3 size={14} />
                  Next free · {shortDate(slot.date)}, {slot.time}
                  <ArrowUpRight size={14} />
                </Link>
              )}
            </div>
          </div>
        </div>
        <dl className="grid grid-cols-2 sm:grid-cols-4 gap-y-4 border-y border-line py-4">
          {stats.map(([label, value]) => (
            <div
              key={label}
              className="px-5 sm:px-7 even:border-l sm:[&:not(:first-child)]:border-l border-line"
            >
              <dt className="text-xs text-app-subtle">{label}</dt>
              <dd className="text-lg sm:text-xl font-semibold tracking-tight mt-1 tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
        <nav aria-label="Doctor sections" className="flex gap-5 sm:gap-8 px-5 sm:px-7 overflow-x-auto">
          {tabs.map(([id, label, Icon]) => (
            <Link
              key={id}
              to={id === 'overview' ? '?' : '?tab=' + id}
              aria-current={tab === id ? 'page' : undefined}
              className={cn(
                'flex items-center gap-2 py-4 whitespace-nowrap text-sm font-semibold border-b-2 transition-colors focus-visible:underline',
                tab === id
                  ? 'text-indigo-300 border-indigo-500'
                  : 'border-transparent text-app-muted hover:text-app',
              )}
            >
              <Icon size={16} className="hidden sm:block" />
              {label}
              {counts[id] !== null && (
                <span className="rounded-full px-2 text-xs bg-[var(--surface-2)]">{counts[id]}</span>
              )}
            </Link>
          ))}
        </nav>
      </GlassCard>
      <div key={tab} className="reveal">
        {tab === 'overview' && (
          <div className="grid lg:grid-cols-[minmax(0,1.55fr)_minmax(290px,1fr)] items-start gap-5">
            <div className="space-y-5 min-w-0">
              <Agenda visits={visits} today={today} />
              <Activity visits={visits} completed={completed} finished={finished} />
            </div>
            <div className="space-y-5 min-w-0">
              <GlassCard>
                <h2 className="section-title mb-4">Contact & practice</h2>
                <div className="space-y-4 text-sm text-app-muted [&>*]:flex [&>*]:items-center [&>*]:gap-3 [&_svg]:shrink-0 [&_svg]:text-app-subtle">
                  {d.phone && (
                    <a className="hover:underline focus-ring" href={'tel:' + d.phone}>
                      <Phone size={16} />
                      {d.phone}
                    </a>
                  )}
                  {d.email && (
                    <a className="hover:underline focus-ring" href={'mailto:' + d.email}>
                      <Mail size={16} />
                      {d.email}
                    </a>
                  )}
                  {!!d.languages?.length && (
                    <p>
                      <Globe size={16} />
                      {d.languages.join(', ')}
                    </p>
                  )}
                  {d.joinedDate && (
                    <p>
                      <CalendarDays size={16} />
                      Joined{' '}
                      {fromDateKey(d.joinedDate).toLocaleDateString('en-US', {
                        month: 'long',
                        year: 'numeric',
                      })}
                    </p>
                  )}
                </div>
              </GlassCard>
              <GlassCard>
                <h2 className="section-title flex gap-2 items-center mb-3">
                  <Stethoscope size={18} className="text-teal-400" />
                  Professional profile
                </h2>
                <p className="text-sm leading-6 text-app-muted">
                  {d.bio || [d.specialty, d.qualification].filter(Boolean).join(' · ')}
                </p>
                {!!d.achievements?.length && (
                  <details className="mt-4 pt-4 border-t border-line text-sm">
                    <summary className="font-semibold cursor-pointer focus-ring">
                      Credentials & awards ({d.achievements.length})
                    </summary>
                    {d.achievements.map((item, i) => (
                      <p key={i} className="mt-3 flex gap-2 text-app-muted">
                        <Award className="shrink-0 text-amber-400" size={16} />
                        {item}
                      </p>
                    ))}
                  </details>
                )}
              </GlassCard>
            </div>
          </div>
        )}
        {tab === 'schedule' && <Hours today={today} doctor={d} booking={booking} visits={visits} />}
        {tab === 'appointments' && (
          <Bookings visits={visits} initial={params.get('status')} month={params.get('month')} />
        )}
        {tab === 'patients' && <Roster patients={roster} visits={visits} />}
      </div>
    </div>
  );
}

function Agenda({ visits, today }: { visits: Appointment[]; today: string }) {
  const { getPatient } = usePatients();
  const [view, set] = useState('Today');
  const rows = visits.filter((a) =>
    view === 'Today' ? a.date === today : a.date > today && a.status === 'Scheduled',
  );
  return (
    <GlassCard>
      <div className="flex justify-between gap-3 flex-wrap items-center mb-3">
        <h2 className="section-title">Visit agenda</h2>
        <div className="flex bg-[var(--surface-2)] p-1 rounded-xl">
          {['Today', 'Upcoming'].map((v) => (
            <button
              className="rounded-lg px-3 py-2 text-xs text-app-muted aria-pressed:bg-[var(--surface-1)] aria-pressed:text-app aria-pressed:shadow-sm font-semibold focus-ring"
              key={v}
              aria-pressed={v === view}
              onClick={() => set(v)}
            >
              {v}
            </button>
          ))}
        </div>
      </div>
      {rows.slice(0, 5).map((a) => {
        const patient = getPatient(a.patientId);
        return (
          <Link
            to={'/patients/' + encodeURIComponent(a.patientId) + '?tab=appointments'}
            className="ops-row focus-ring"
            key={a.id}
          >
            <span className="tabular-nums font-semibold text-sm w-16 shrink-0">
              {a.time}
              {view !== 'Today' && <small className="block text-app-subtle">{shortDate(a.date)}</small>}
            </span>
            {patient && (
              <span className="hidden sm:block">
                <Portrait person={patient} />
              </span>
            )}
            <span className="flex-1">
              <strong>{a.patientName}</strong>
              <small className="block text-app-muted mt-1">{a.type}</small>
            </span>
            <GlassBadge size="sm" variant={APPOINTMENT_STATUS[a.status].badge}>
              {a.status}
            </GlassBadge>
            <ChevronRight size={16} className="hidden sm:block text-app-subtle" />
          </Link>
        );
      })}
      {!rows.length && (
        <div className="text-center py-7 text-sm text-app-muted">
          <CalendarDays className="mx-auto mb-3 text-teal-400" size={28} />
          {view === 'Today' ? 'No appointments today' : 'No future bookings'}
        </div>
      )}
      <div className="flex gap-3 flex-wrap justify-between mt-4">
        <Link className={linkStyle} to="?tab=schedule">
          Weekly hours
        </Link>
        <Link className={linkStyle} to="?tab=appointments">
          All appointments <ChevronRight size={16} />
        </Link>
      </div>
    </GlassCard>
  );
}

function Activity({
  visits,
  completed,
  finished,
}: {
  visits: Appointment[];
  completed: number;
  finished: number;
}) {
  const months = [...new Set(visits.map((a) => a.date.slice(0, 7)))].slice(-6);
  return (
    <GlassCard>
      <h2 className="section-title">Appointment activity</h2>
      <p className="text-sm text-app-muted mt-1">
        {finished
          ? completed + ' of ' + finished + ' closed appointments completed'
          : 'No closed appointments yet'}
      </p>
      <div className="flex rounded-full h-2 overflow-hidden my-5 bg-[var(--surface-2)]">
        {statuses.map((s) => (
          <span
            key={s}
            className={colors[s]}
            style={{
              width: (100 * visits.filter((a) => a.status === s).length) / (visits.length || 1) + '%',
            }}
          />
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2">
        {statuses.map((s) => (
          <Link
            key={s}
            to={'?tab=appointments&status=' + s}
            className="flex gap-2 items-center rounded-lg p-2 hover:bg-[var(--surface-2)] text-sm focus-ring"
          >
            <span className={cn('size-2 rounded-full', colors[s])} />
            {s}
            <strong className="ml-auto">{visits.filter((a) => a.status === s).length}</strong>
          </Link>
        ))}
      </div>
      {!!months.length && (
        <details className="mt-4 border-t border-line pt-4 text-sm">
          <summary className="cursor-pointer font-semibold focus-ring">Recent months</summary>
          {months.map((m) => {
            const rows = visits.filter((a) => a.date.startsWith(m));
            return (
              <Link className="ops-row" key={m} to={'?tab=appointments&month=' + m}>
                {fromDateKey(m + '-01').toLocaleDateString('en-US', { month: 'short', year: 'numeric' })}
                <span>
                  {rows.filter((a) => a.status === 'Completed').length} / {rows.length} completed ↗
                </span>
              </Link>
            );
          })}
        </details>
      )}
    </GlassCard>
  );
}

function Hours({
  doctor,
  today,
  booking,
  visits,
}: {
  doctor: Doctor;
  today: string;
  booking: string;
  visits: Appointment[];
}) {
  const [offset, set] = useState(0);
  const start = addDays(today, offset * 7 - ((fromDateKey(today).getDay() + 6) % 7));
  const dates = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const shifts = doctor.schedule.filter((s) => s.isAvailable);
  const minutes = (clock: string) => Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3, 5));
  const hours = shifts.reduce((sum, s) => sum + minutes(s.endTime) - minutes(s.startTime), 0) / 60;
  return (
    <GlassCard>
      <div className="flex flex-wrap gap-3 justify-between items-center mb-5">
        <div>
          <h2 className="section-title">Weekly hours</h2>
          <p className="text-sm text-app-muted mt-1">
            {shifts.length} working days · {hours.toLocaleString(undefined, { maximumFractionDigits: 2 })}{' '}
            hours
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button className="ops-pill" aria-label="Previous week" onClick={() => set(offset - 1)}>
            <ArrowLeft size={16} />
          </button>
          <button className="ops-pill" onClick={() => set(0)}>
            This week
          </button>
          <button className="ops-pill" aria-label="Next week" onClick={() => set(offset + 1)}>
            <ArrowLeft size={16} className="rotate-180" />
          </button>
        </div>
      </div>
      {dates.map((date) => {
        const day = weekday(date);
        const shift = shifts.find((s) => s.day === day);
        const count = visits.filter((a) => a.date === date && a.status === 'Scheduled').length;
        return (
          <div
            key={date}
            className={cn(
              'grid grid-cols-[1fr_1fr_auto] sm:grid-cols-[120px_1fr_130px_44px] gap-3 py-4 px-2 sm:px-4 items-center rounded-xl text-sm',
              date === today ? 'bg-teal-500/10' : 'even:bg-[var(--surface-2)]',
            )}
          >
            <div>
              <strong>{day}</strong>
              <p className="text-xs text-app-muted mt-1">
                {shortDate(date)}
                {date === today ? ' · Today' : ''}
              </p>
            </div>
            <div className="min-w-0">
              <span className="tabular-nums">
                {shift ? shift.startTime + ' – ' + shift.endTime : 'Off duty'}
              </span>
              <div className="relative h-2 mt-2 bg-[var(--surface-3)] rounded-full">
                {shift && (
                  <span
                    className="absolute inset-y-0 rounded-full bg-gradient-to-r from-teal-500 to-cyan-500"
                    style={{
                      left: minutes(shift.startTime) / 14.4 + '%',
                      width: (minutes(shift.endTime) - minutes(shift.startTime)) / 14.4 + '%',
                    }}
                  />
                )}
              </div>
              <small className="sm:hidden text-app-muted">{count} scheduled</small>
            </div>
            <span className="hidden sm:block text-app-muted">{count} scheduled</span>
            {shift && date >= today && (
              <Link
                to={booking + '&date=' + date}
                aria-label={'Book on ' + date}
                className="ops-pill justify-self-end"
              >
                <CalendarPlus size={16} />
              </Link>
            )}
          </div>
        );
      })}
    </GlassCard>
  );
}

function Bookings({
  visits,
  initial,
  month,
}: {
  visits: Appointment[];
  initial: string | null;
  month: string | null;
}) {
  const { getPatient } = usePatients();
  const [query, setQuery] = useState('');
  const scope =
    month && /^\d{4}-\d{2}$/.test(month) ? visits.filter((a) => a.date.startsWith(month)) : visits;
  const status = statuses.find((s) => s === initial) ?? 'All';
  const rows = scope.filter(
    (a) =>
      (status === 'All' || a.status === status) &&
      [a.patientName, a.id, a.date, a.patientId].join(' ').toLowerCase().includes(query.trim().toLowerCase()),
  );
  if (status !== 'Scheduled') rows.reverse();
  return (
    <GlassCard>
      <div className="flex items-center justify-between flex-wrap gap-3">
        <h2 className="section-title">Appointments · {rows.length}</h2>
        <SearchInput
          width="md"
          aria-label="Search appointments"
          placeholder="Patient, reference or date"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      <div className="flex flex-wrap gap-2 my-5">
        {['All', ...statuses].map((s) => (
          <Link
            className={cn('ops-pill', s === status && '!bg-primary/15 !border-primary/40 text-indigo-300')}
            aria-current={s === status ? 'page' : undefined}
            to={'?tab=appointments&status=' + s + (month ? '&month=' + encodeURIComponent(month) : '')}
            key={s}
          >
            {s} · {s === 'All' ? scope.length : scope.filter((a) => a.status === s).length}
          </Link>
        ))}
        {month && (
          <Link className={linkStyle} to="?tab=appointments">
            Clear month ({month}) ×
          </Link>
        )}
      </div>
      {!rows.length && <p className="py-8 text-center text-app-muted">No matching appointments</p>}
      {rows.map((a) => {
        const patient = getPatient(a.patientId);
        const records =
          patient?.medicalHistory?.filter((r) => r.date === a.date && r.doctorId === a.doctorId) ?? [];
        const Type = a.type === 'Video' ? Video : a.type === 'Phone' ? Phone : UserRound;
        return (
          <details key={a.id} className="group border-t border-line">
            <summary className="ops-row list-none cursor-pointer border-none rounded-xl focus-ring [&::-webkit-details-marker]:hidden">
              {patient && (
                <span className="hidden sm:block">
                  <Portrait person={patient} />
                </span>
              )}
              <span className="flex-1">
                <strong>{a.patientName}</strong>
                <span className="mt-1 block text-xs text-app-muted">
                  {a.date} · {a.time}
                </span>
              </span>
              <span className="hidden sm:inline-flex items-center gap-1 text-app-muted">
                <Type size={14} />
                {a.type}
              </span>
              <GlassBadge size="sm" variant={APPOINTMENT_STATUS[a.status].badge}>
                {a.status}
              </GlassBadge>
              <ChevronDown className="group-open:rotate-180 transition-transform shrink-0" size={16} />
            </summary>
            <div className="rounded-xl bg-[var(--surface-2)] p-4 mb-4 text-sm text-app-muted space-y-3">
              <p>
                {a.id} · {a.type} · {a.time} {a.timeZone}
                {patient?.phone && ' · ' + patient.phone}
              </p>
              {a.notes && (
                <p>
                  <strong>Appointment note</strong> · {a.notes}
                </p>
              )}
              {a.status === 'Completed' &&
                records.map((r) => (
                  <div key={r.id} className="space-y-1">
                    <p className="font-semibold text-app">
                      Record from {r.date} · {r.diagnosis}
                    </p>
                    <p>{r.notes}</p>
                    {!!r.medications?.length && <p>Prescribed · {r.medications.join(', ')}</p>}
                    {r.followUpDate && <p>Follow-up · {r.followUpDate}</p>}
                  </div>
                ))}
              <div className="flex flex-wrap gap-4">
                {patient && (
                  <Link className={linkStyle} to={'/patients/' + encodeURIComponent(patient.id)}>
                    View patient <ArrowUpRight size={14} />
                  </Link>
                )}
                {!a.slotId && (
                  <Link className={linkStyle} to={'/appointments/' + encodeURIComponent(a.id) + '/edit'}>
                    Edit appointment <Pencil size={14} />
                  </Link>
                )}
              </div>
            </div>
          </details>
        );
      })}
    </GlassCard>
  );
}

function Roster({ patients, visits }: { patients: Patient[]; visits: Appointment[] }) {
  const [query, set] = useState('');
  const rows = patients.filter((p) =>
    (p.name + ' ' + p.id).toLowerCase().includes(query.trim().toLowerCase()),
  );
  return (
    <GlassCard>
      <div className="flex justify-between items-center gap-3 flex-wrap mb-4">
        <h2 className="section-title">Patients with bookings · {rows.length}</h2>
        <SearchInput
          width="md"
          placeholder="Search by name or ID"
          aria-label="Search patients"
          value={query}
          onChange={(e) => set(e.target.value)}
        />
      </div>
      {!rows.length && <p className="text-center py-8 text-app-muted">No matching patients</p>}
      {rows.map((p) => {
        const history = visits.filter((a) => a.patientId === p.id);
        const last = history.filter((a) => a.status === 'Completed').at(-1);
        return (
          <Link
            key={p.id}
            className="ops-row flex-wrap rounded-lg"
            to={'/patients/' + encodeURIComponent(p.id) + '?tab=timeline'}
          >
            <Portrait person={p} />
            <div className="flex-1 min-w-[130px]">
              <strong>{p.name}</strong>{' '}
              <GlassBadge
                size="sm"
                variant={p.status === 'Active' ? 'success' : p.status === 'Critical' ? 'danger' : 'default'}
              >
                {p.status}
              </GlassBadge>
              <div className="text-xs mt-1 text-app-muted">
                {[p.id, ageLabel(p.age), p.gender, p.bloodGroup].filter(Boolean).join(' · ')}
              </div>
            </div>
            <div className="text-xs text-app-muted">
              {last ? 'Last completed · ' + last.date : 'No completed visits'}
              <div className="mt-1">
                {history.length} {history.length === 1 ? 'appointment' : 'appointments'}
              </div>
            </div>
            {p.aiRiskScore !== undefined && (
              <span className={cn('text-xs font-semibold', RISK_TEXT[riskLevel(p.aiRiskScore)])}>
                AI risk · {p.aiRiskScore}
              </span>
            )}
            <ChevronRight size={16} className="text-app-subtle" />
          </Link>
        );
      })}
    </GlassCard>
  );
}
