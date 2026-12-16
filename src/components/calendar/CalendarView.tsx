import { Link } from 'react-router-dom';
import React, { useState, useMemo } from 'react';
import {
  ChevronLeft, ChevronRight, Clock, Video, Phone, UserRound,
  Calendar, Stethoscope, FileText, Edit, CheckCircle, XCircle,
  TrendingUp
} from 'lucide-react';
import { GlassCard } from '../ui/GlassCard';
import { MiniStat } from '../ui/StatCard';
import { GlassBadge } from '../ui/GlassBadge';
import type { Appointment } from '../../types';
import { toDateKey, todayKey } from '../../utils/date';
import { APPOINTMENT_STATUS } from '../../utils/status';
import { usePatients } from '../../context/PatientsContext';

interface CalendarViewProps {
  appointments: Appointment[];
  onSelectAppointment?: (appointment: Appointment) => void;
  onDateSelect: (date: string) => void;
}

const daysOfWeek = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const TYPE_ICON = {
  'In-Person': <UserRound className="w-3 h-3" />,
  'Video':     <Video className="w-3 h-3" />,
  'Phone':     <Phone className="w-3 h-3" />,
};

const TYPE_COLOR = {
  'In-Person': 'text-indigo-300',
  'Video':     'text-violet-300',
  'Phone':     'text-cyan-300',
};

export const CalendarView: React.FC<CalendarViewProps> = ({
  appointments,
  onSelectAppointment,
  onDateSelect,
}) => {
  const { patients } = usePatients();
  // Open on today, with today selected, so the side panel shows the day's list
  // instead of an empty "click a date" prompt.
  const [currentDate, setCurrentDate] = useState(() => new Date());
  const [selectedDate, setSelectedDate] = useState<string | null>(() => toDateKey());
  const [selectedApt, setSelectedApt] = useState<Appointment | null>(null);

  const [filter, setFilter] = useState<'all' | 'scheduled' | 'completed' | 'missed'>('all');
  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();

  // Build 42-cell grid
  const days = useMemo(() => {
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const daysInPrevMonth = new Date(year, month, 0).getDate();
    const result: { date: number; month: 'prev' | 'current' | 'next'; fullDate: string }[] = [];

    for (let i = firstDay - 1; i >= 0; i--) {
      const d = new Date(year, month - 1, daysInPrevMonth - i);
      result.push({ date: daysInPrevMonth - i, month: 'prev', fullDate: toDateKey(d) });
    }
    for (let i = 1; i <= daysInMonth; i++) {
      const d = new Date(year, month, i);
      result.push({ date: i, month: 'current', fullDate: toDateKey(d) });
    }
    const remaining = 42 - result.length;
    for (let i = 1; i <= remaining; i++) {
      const d = new Date(year, month + 1, i);
      result.push({ date: i, month: 'next', fullDate: toDateKey(d) });
    }
    return result;
  }, [year, month]);

  // Month-scope stats
  const monthApts = useMemo(() => {
    const prefix = `${year}-${String(month + 1).padStart(2, '0')}`;
    return appointments.filter(a => a.date.startsWith(prefix));
  }, [appointments, year, month]);

  const scheduled = monthApts.filter(a => a.status === 'Scheduled').length;
  const completed  = monthApts.filter(a => a.status === 'Completed').length;
  const cancelled  = monthApts.filter(a => a.status === 'Cancelled').length;
  const noShow     = monthApts.filter(a => a.status === 'No-Show').length;

  const today = todayKey();

  const byDate = useMemo(() => {
    const map = new Map<string, Appointment[]>();
    for (const apt of appointments) {
      if (filter === 'scheduled' && apt.status !== 'Scheduled') continue;
      if (filter === 'completed' && apt.status !== 'Completed') continue;
      if (filter === 'missed' && apt.status !== 'Cancelled' && apt.status !== 'No-Show') continue;
      const list = map.get(apt.date) ?? [];
      list.push(apt);
      map.set(apt.date, list);
    }
    for (const list of map.values()) list.sort((a, b) => a.time.localeCompare(b.time));
    return map;
  }, [appointments, filter]);
  const getDateApts = (date: string) => byDate.get(date) ?? [];

  const navigateMonth = (dir: 'prev' | 'next') => {
    const target = new Date(year, month + (dir === 'next' ? 1 : -1), 1);
    setCurrentDate(target);
    handleDateClick(toDateKey(target));
  };

  const handleDateClick = (fullDate: string) => {
    setSelectedDate(fullDate);
    setSelectedApt(null);
    onDateSelect(fullDate);
  };

  const handleAptClick = (e: React.MouseEvent, apt: Appointment) => {
    e.stopPropagation();
    setSelectedApt(apt);
    setSelectedDate(apt.date);
  };

  const monthName = currentDate.toLocaleString('default', { month: 'long', year: 'numeric' });
  const selectedDateApts = selectedDate ? getDateApts(selectedDate) : [];

  return (
    <div className="space-y-5">

      {/* ── Month Stats Bar ─────────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {([
          ['all', 'Month total', monthApts.length, Calendar, 'text-primary-light', 'bg-primary/10'],
          ['scheduled', 'Scheduled', scheduled, TrendingUp, 'text-indigo-400', 'bg-indigo-500/10'],
          ['completed', 'Completed', completed, CheckCircle, 'text-emerald-400', 'bg-emerald-500/10'],
          ['missed', 'Cancelled / no-show', cancelled + noShow, XCircle, 'text-red-400', 'bg-red-500/10'],
        ] as const).map(([key, label, value, icon, tint, ring]) => (
          <button key={key} type="button" aria-pressed={filter === key} className="rounded-2xl focus-ring text-left"
            onClick={() => { setFilter(filter === key ? 'all' : key); setSelectedApt(null); }}>
            <MiniStat icon={icon} label={label} value={value} tint={tint} ring={ring} />
          </button>
        ))}
      </div>

      {/* ── Calendar + Side Panel ────────────────────────────────────────────── */}
      <div className="flex flex-col xl:flex-row gap-5">

        {/* Calendar */}
        <div className="flex-1 min-w-0 space-y-3">
          {/* Navigation */}
          <div className="flex flex-wrap items-center justify-between gap-1">
            <h2 className="text-base sm:text-xl font-bold text-app">{monthName}</h2>
            <div className="flex gap-1">
              <button aria-label="Previous month" onClick={() => navigateMonth('prev')} className="p-2 hover:bg-white/10 rounded-xl transition-colors">
                <ChevronLeft className="w-5 h-5 text-white" />
              </button>
              <button
                onClick={() => { setCurrentDate(new Date()); handleDateClick(today); }}
                className="px-4 py-2 text-sm font-medium text-white hover:bg-white/10 rounded-xl transition-colors border border-white/10"
              >
                Today
              </button>
              <button aria-label="Next month" onClick={() => navigateMonth('next')} className="p-2 hover:bg-white/10 rounded-xl transition-colors">
                <ChevronRight className="w-5 h-5 text-white" />
              </button>
            </div>
          </div>

          <GlassCard padding="none" className="overflow-hidden">
            {/* Day headers */}
            <div className="grid grid-cols-7 border-b border-white/10">
              {daysOfWeek.map(d => (
                <div key={d} className="py-3 text-center text-xs font-semibold text-white/50 uppercase tracking-wider">{d}</div>
              ))}
            </div>

            {/* Day cells */}
            <div className="grid grid-cols-7">
              {days.map((day, idx) => {
                const apts = getDateApts(day.fullDate);
                const isToday    = day.fullDate === today;
                const isSelected = day.fullDate === selectedDate;
                const isOther    = day.month !== 'current';
                const isWeekend  = idx % 7 === 0 || idx % 7 === 6;

                return (
                  <div
                    key={idx}
                    onClick={() => handleDateClick(day.fullDate)}
                    className={`
                      min-h-[66px] sm:min-h-[112px] p-1 sm:p-1.5 border-r border-b border-line cursor-pointer
                      transition-all duration-150
                      ${isWeekend && !isOther && !isSelected ? 'bg-[var(--surface-2)]' : ''}
                      ${isToday   ? 'bg-indigo-500/10' : ''}
                      ${isSelected ? 'bg-primary/10 ring-inset ring-2 ring-primary' : 'hover:bg-primary/5'}
                    `}
                  >
                    {/* Date number — only this dims outside the month; the visits don't */}
                    <button type="button" aria-pressed={isSelected}
                      aria-label={`${day.fullDate}, ${apts.length} visits`} className={`
                      focus-ring mx-auto sm:mx-0 w-7 h-7 flex items-center justify-center rounded-full text-sm font-semibold mb-1.5
                      ${isToday ? 'bg-indigo-500 text-white shadow-lg shadow-indigo-500/40' : isOther ? 'text-white/40' : 'text-white/80'}
                    `}>
                      {day.date}
                    </button>

                    {apts.length > 0 && (
                      <div className="sm:hidden mx-auto w-fit px-1.5 rounded-md text-xs font-semibold bg-primary/10 text-primary-light">{apts.length}</div>
                    )}
                    <div className="hidden sm:block space-y-1">
                      {apts.slice(0, 2).map(apt => {
                        const sc = APPOINTMENT_STATUS[apt.status];
                        return (
                          <button type="button" key={apt.id} onClick={e => handleAptClick(e, apt)}
                            title={`${apt.time} · ${apt.patientName} · ${apt.status}`}
                            aria-label={`${apt.time} · ${apt.patientName} · ${apt.status}`}
                            className={`focus-ring w-full flex items-center justify-center gap-1 py-0.5 rounded-md border hover:brightness-95 ${sc.bg} ${sc.border}`}>
                            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${sc.dot}`} />
                            <span className={`text-xs tabular-nums font-semibold ${sc.text}`}>{apt.time}</span>
                          </button>
                        );
                      })}
                      {apts.length > 2 && <p className="text-xs text-center text-app-muted">+{apts.length - 2} more</p>}
                    </div>
                  </div>
                );
              })}
            </div>
          </GlassCard>

          {/* Legend */}
          <div className="flex flex-wrap items-center gap-4 px-1">
            {(Object.keys(APPOINTMENT_STATUS) as (keyof typeof APPOINTMENT_STATUS)[]).map(status => (
              <div key={status} className="flex items-center gap-1.5">
                <div className={`w-2 h-2 rounded-full ${APPOINTMENT_STATUS[status].dot}`} />
                <span className="text-xs text-white/40">{status}</span>
              </div>
            ))}
            <div className="ml-auto flex items-center gap-3">
              {(['In-Person', 'Video', 'Phone'] as const).map(t => (
                <div key={t} className={`flex items-center gap-1 text-xs ${TYPE_COLOR[t]}`}>
                  {TYPE_ICON[t]} {t}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* ── Right Side Panel ──────────────────────────────────────────────── */}
        <div className="xl:w-[34%] flex-shrink-0 min-w-0 space-y-4">

          {/* Selected Date Detail */}
          {selectedDate ? (
            <GlassCard padding="sm" className="space-y-4">
              <div className="flex items-center gap-2 pb-3 border-b border-white/10">
                <Calendar className="w-4 h-4 text-indigo-400" />
                <div>
                  <p className="text-sm font-semibold text-white">
                    {new Date(selectedDate + 'T00:00:00').toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}
                  </p>
                  <p className="text-xs text-white/40">{selectedDateApts.length} appointment{selectedDateApts.length !== 1 ? 's' : ''}</p>
                </div>
                {onSelectAppointment && <Link to={`/appointments/new?date=${selectedDate}`} className="ml-auto shrink-0 text-xs font-semibold text-primary-light hover:underline focus-ring rounded">
                  Book this day
                </Link>}
              </div>

              {selectedDateApts.length === 0 ? (
                <div className="text-center py-6">
                  <Calendar className="w-10 h-10 text-white/10 mx-auto mb-2" />
                  <p className="text-sm text-white/30">{filter === 'all' ? 'No appointments' : 'No matching visits on this day'}</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {selectedDateApts.map(apt => {
                      const sc = APPOINTMENT_STATUS[apt.status];
                      const patient = patients.find(p => p.id === apt.patientId);
                      const isActive = selectedApt?.id === apt.id;
                      return (
                        <div
                          key={apt.id}
                          onClick={() => setSelectedApt(isActive ? null : apt)}
                          className={`
                            rounded-2xl border cursor-pointer transition-all duration-200
                            ${isActive ? `${sc.bg} ${sc.border}` : 'border-line hover:bg-[var(--surface-2)]'}
                          `}
                        >
                          {/* Summary row */}
                          <div className="flex items-center gap-2 p-2.5">
                            {patient?.avatar ? (
                              <img src={patient.avatar} alt={apt.patientName} className="w-9 h-9 rounded-xl border border-white/10 flex-shrink-0 object-cover" />
                            ) : (
                              <div className="w-9 h-9 rounded-xl bg-white/10 flex items-center justify-center flex-shrink-0">
                                <UserRound className="w-4 h-4 text-white/40" />
                              </div>
                            )}
                            <div className="flex-1 min-w-0">
                              <button type="button" aria-expanded={isActive} className="focus-ring text-left text-sm font-semibold text-app break-words">{apt.patientName}</button>
                              <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                                <Clock className="w-3 h-3 text-white/30" />
                                <span className="text-xs text-white/50">{apt.time}</span>
                                <span className={`flex items-center gap-0.5 text-xs whitespace-nowrap ${TYPE_COLOR[apt.type]}`}>
                                  {TYPE_ICON[apt.type]} {apt.type}
                                </span>
                              </div>
                            </div>
                            <GlassBadge variant={sc.badge} size="sm">{apt.status}</GlassBadge>
                          </div>

                          {/* Expanded detail */}
                          {isActive && (
                            <div className="px-3 pb-3 space-y-2 border-t border-white/10 pt-3">
                              <div className="flex items-center gap-2 text-xs text-white/60">
                                <Stethoscope className="w-3.5 h-3.5 text-indigo-400" />
                                <span>{apt.doctorName}</span>
                                <span className="text-white/30">·</span>
                                <span>{apt.specialty}</span>
                              </div>
                              {apt.notes && (
                                <div className="flex items-start gap-2 text-xs text-white/50">
                                  <FileText className="w-3.5 h-3.5 flex-shrink-0 mt-0.5 text-white/30" />
                                  <span className="italic">{apt.notes}</span>
                                </div>
                              )}
                              {patient && (
                                <div className="flex items-center gap-2 text-xs text-white/40 pt-1">
                                  <span>Age {patient.age}</span>
                                  <span>·</span>
                                  <span>{patient.gender}</span>
                                  <span>·</span>
                                  <span>{patient.bloodGroup}</span>
                                </div>
                              )}
                              {onSelectAppointment && !apt.slotId && <div className="flex gap-2 pt-1">
                                <button
                                  onClick={e => { e.stopPropagation(); onSelectAppointment(apt); }}
                                  className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-300 text-xs font-medium transition-colors border border-indigo-500/30"
                                >
                                  <Edit className="w-3 h-3" /> Edit
                                </button>
                              </div>}
                            </div>
                          )}
                        </div>
                      );
                    })}
                </div>
              )}
            </GlassCard>
          ) : (
            <GlassCard className="text-center py-8">
              <Calendar className="w-10 h-10 text-white/10 mx-auto mb-3" />
              <p className="text-sm text-white/30">Click a date to see appointments</p>
            </GlassCard>
          )}
        </div>
      </div>
    </div>
  );
};
