import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CalendarDays, Clock, Video, Phone, UserRound, CheckCircle2,
  XCircle, AlertCircle, ArrowUpRight, Play, Plus,
} from 'lucide-react';
import { GlassCard } from '../ui/GlassCard';
import { GlassButton } from '../ui/GlassButton';
import { EmptyState } from '../ui/EmptyState';
import { FilterTabs } from '../ui/FilterTabs';
import { useSession } from '../../context/SessionContext';
import { useJourney } from '../../context/JourneyContext';
import { usePatients } from '../../context/PatientsContext';
import { cn } from '../../utils/cn';
import type { Appointment } from '../../types';


const TYPE_ICON = {
  'In-Person': UserRound,
  Video,
  Phone,
} as const;

const STATUS_STYLE: Record<Appointment['status'], { tint: string; label: string; icon: React.ReactNode }> = {
  Scheduled: { tint: 'text-indigo-400', label: 'Scheduled', icon: <Clock className="w-3 h-3" /> },
  Completed: { tint: 'text-emerald-400', label: 'Done', icon: <CheckCircle2 className="w-3 h-3" /> },
  Cancelled: { tint: 'text-red-400', label: 'Cancelled', icon: <XCircle className="w-3 h-3" /> },
  'No-Show': { tint: 'text-amber-400', label: 'No-show', icon: <AlertCircle className="w-3 h-3" /> },
};

/**
 * The clinician's own list for today. Desk roles without a linked doctor see
 * the whole day instead, which is what a receptionist actually needs.
 */
export const TodaySchedule: React.FC<{ visitsToday: Appointment[]; nextId?: string }> = ({ visitsToday: mine, nextId }) => {
  const [filter, setFilter] = useState('all');
  const [expanded, setExpanded] = useState(false);
  const { role } = useSession();
  const navigate = useNavigate();
  const { visits, checkIn, sendToDoctor } = useJourney();
  const { patients } = usePatients();

  const remaining = mine.filter(a => a.status === 'Scheduled');
  const done = mine.filter(a => a.status === 'Completed');
  const filtered = filter === 'scheduled' ? remaining : filter === 'done' ? done : mine;
  const visible = expanded ? filtered : filtered.slice(0, 6);

  const heading = role.doctorId ? 'Your schedule today' : "Today's schedule";
  // Only clinicians start a consultation; everyone else sees where it stands.
  const canConsult = role.id === 'doctor' || role.id === 'assistant-doctor';

  /**
   * Starting an in-person visit moves it to "With doctor" on the Today board and
   * opens it there, so the dashboard and the board are one state, not two.
   */
  const start = (apt: Appointment) => {
    // Phone visits never reach the board, so starting one is placing the call.
    if (apt.type === 'Phone') {
      const phone = patients.find(p => p.id === apt.patientId)?.phone;
      if (phone) window.location.href = `tel:${phone.replace(/[^\d+]/g, '')}`;
      return;
    }
    const visitId = `V-${apt.id}`;
    const visit = visits.find(v => v.id === visitId);
    // Only a visit that hasn't reached the doctor moves forward; a finished one is just opened.
    if (visit && (visit.stage === 'Scheduled' || visit.stage === 'Reception')) {
      checkIn(visitId);
      sendToDoctor(visitId, { id: apt.doctorId, name: apt.doctorName, specialty: apt.specialty });
    }
    navigate(`/journey?visit=${visitId}`);
  };

  return (
    <GlassCard hover={false} padding="sm" className="reveal min-w-0 flex flex-col" style={{ animationDelay: '140ms' }}>
      <div className="flex flex-wrap items-start justify-between gap-2 mb-4">
        <div className="flex items-center gap-2 min-w-0">
          <div className="p-1.5 rounded-lg bg-emerald-500/15 flex-shrink-0">
            <CalendarDays className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="min-w-0">
            <h3 className="section-title truncate">{heading}</h3>
            <p className="text-xs text-app-subtle">
              {mine.length === 0
                ? 'Nothing booked'
                : `${remaining.length} to go · ${done.length} done`}
            </p>
          </div>
        </div>

        <GlassButton variant="ghost" size="sm" onClick={() => navigate('/journey')}>
          Full day <ArrowUpRight className="w-3 h-3" />
        </GlassButton>
      </div>

      {mine.length === 0 ? (
        <EmptyState
          compact
          icon={CalendarDays}
          title="No visits today"
          description={role.doctorId
            ? 'Your list is clear. Anything booked in will appear here.'
            : 'Nothing is on the schedule for today yet.'}
          action={{ label: 'Book a visit', onClick: () => navigate('/appointments/new'), icon: Plus }}
        />
      ) : (
        <div className="space-y-1.5 flex-1">
          <FilterTabs label="Filter today’s visits" className="mb-4" value={filter}
            onChange={value => { setFilter(value); setExpanded(false); }}
            tabs={[
              { label: 'All', value: 'all', count: mine.length },
              { label: 'Scheduled', value: 'scheduled', count: remaining.length },
              { label: 'Done', value: 'done', count: done.length },
            ]} />
          {filtered.length === 0 && <p className="py-6 text-center text-sm text-app-muted">{filter === 'done' ? 'No completed visits yet.' : 'No scheduled visits remaining.'}</p>}
          {visible.map((apt, i) => {
            const TypeIcon = TYPE_ICON[apt.type] ?? UserRound;
            const status = STATUS_STYLE[apt.status];
            const isNext = nextId === apt.id;
            const patient = patients.find(p => p.id === apt.patientId);

            return (
              <div
                key={apt.id}
                className={cn(
                  'reveal flex items-center gap-2 sm:gap-3 py-3 px-2 rounded-xl border transition-colors',
                  isNext
                    ? 'bg-primary/[0.08] border-primary/30'
                    : 'border-transparent hover:bg-[var(--surface-2)] hover:border-[var(--border)]'
                )}
                style={{ animationDelay: `${Math.min(i, 5) * 25}ms` }}
              >
                <div className="text-center flex-shrink-0 w-11">
                  <p className={cn('text-sm font-bold tabular-nums leading-none', isNext ? 'text-app' : 'text-app-muted')}>
                    {apt.time}
                  </p>
                  {isNext && (
                    <span className="text-xs font-bold text-primary-light uppercase tracking-wide">Next</span>
                  )}
                </div>

                <div className={cn('w-1 h-9 rounded-full shrink-0', isNext ? 'bg-primary' : apt.status === 'Completed' ? 'bg-teal-500' : 'bg-[var(--border-strong)]')} />

                <button
                  onClick={() => navigate(`/patients/${apt.patientId}`)}
                  className="flex items-center gap-2 min-w-0 flex-1 text-left focus-ring rounded-lg"
                >
                  {patient?.avatar && (
                    <img src={patient.avatar} alt="" className="hidden sm:block w-8 h-8 rounded-full object-cover flex-shrink-0" />
                  )}
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-app truncate">{apt.patientName}</p>
                    <p className="text-xs text-app-subtle truncate flex items-center gap-1">
                      <TypeIcon className="w-2.5 h-2.5 flex-shrink-0" />
                      <span className="truncate">{apt.notes || apt.type}</span>
                    </p>
                  </div>
                </button>

                {/* ponytail: no video integration yet, so video visits get no button rather than a fake "Join". */}
                {apt.status === 'Scheduled' && canConsult && apt.type !== 'Video' ? (
                  <GlassButton
                    variant={isNext ? 'primary' : 'default'}
                    size="sm"
                    className="flex-shrink-0 h-8 px-2.5"
                    onClick={() => start(apt)}
                  >
                    {apt.type === 'Phone'
                      ? <><Phone className="w-3 h-3" /> Call</>
                      : <><Play className="w-3 h-3" /> Start</>}
                  </GlassButton>
                ) : (
                  <span className={cn('flex items-center gap-1 text-xs font-semibold flex-shrink-0 px-2', status.tint)}>
                    {status.icon} {status.label}
                  </span>
                )}
              </div>
            );
          })}

          {filtered.length > 6 && (
            <button
              onClick={() => setExpanded(!expanded)}
              aria-expanded={expanded}
              className="w-full text-center text-xs text-app-subtle hover:text-app transition-colors py-1.5 focus-ring rounded-lg"
            >
              {expanded ? 'Show fewer visits' : `Show ${filtered.length - 6} more visits`}
            </button>
          )}
        </div>
      )}
    </GlassCard>
  );
};
