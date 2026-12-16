import { Widgets } from '../components/dashboard/Widgets';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, CalendarPlus, ChevronDown, Sparkles } from 'lucide-react';
import { AIActionQueue } from '../components/ai/AIActionQueue';
import { TodaySchedule } from '../components/dashboard/TodaySchedule';
import { InTheBuilding } from '../components/dashboard/InTheBuilding';
import { WorkspaceMetrics } from '../components/dashboard/WorkspaceMetrics';
import { useSession } from '../context/SessionContext';
import { useAIActions } from '../context/AIActionsContext';
import { useAppointments } from '../context/AppointmentsContext';
import { toDateKey } from '../utils/date';
import { clockNow, todayAt } from '../data/demoToday';

function BriefingArt() {
  return (
    <svg aria-hidden="true" viewBox="0 0 520 210" preserveAspectRatio="xMaxYMid slice"
      className="absolute inset-y-0 right-0 w-2/3 sm:w-1/2 h-full opacity-30 sm:opacity-90 pointer-events-none">
      <defs>
        <linearGradient id="ribbon">
          <stop stopColor="#c4b5fd" stopOpacity="0" />
          <stop offset=".46" stopColor="#ddd6fe" stopOpacity=".65" />
          <stop offset="1" stopColor="#5eead4" />
        </linearGradient>
      </defs>
      <g className="briefing-ribbon" fill="none" stroke="url(#ribbon)" strokeWidth="1">
        {Array.from({ length: 34 }, (_, i) => (
          <path key={i} d={`M0 ${135+i*3} C185 ${245-i*6} 210 ${-90+i*9} 350 ${75+i*2} S510 ${135-i*6} 580 ${-60+i*5}`} />
        ))}
      </g>
    </svg>
  );
}

export function Dashboard() {
  const { role, canSeeNav, can } = useSession();
  const { pending, batchApprovable } = useAIActions();
  const { appointments } = useAppointments();
  const [expanded, setExpanded] = useState(false);
  const showSchedule = canSeeNav('appointments');
  const [now, setNow] = useState(clockNow);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(clockNow()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  const day = toDateKey(now);
  const visits = showSchedule ? appointments
    .filter(a => a.date === day && (!role.doctorId || a.doctorId === role.doctorId))
    .sort((a, b) => a.time.localeCompare(b.time)) : [];
  const minute = Math.floor(now.getTime() / 60_000) * 60_000;
  const next = visits.find(a => a.status === 'Scheduled' && todayAt(a.time) >= minute);
  const individual = pending.length - batchApprovable.length;
  const today = now.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
  const greeting = now.getHours() < 12 ? 'Good morning' : now.getHours() < 17 ? 'Good afternoon' : 'Good evening';
  const firstName = role.demoUser.name.trim().replace(/^Dr\.\s+/, '').split(' ')[0];

  return (
    <div className="space-y-5 max-w-[1520px] mx-auto">
      <section aria-label="Daily briefing" className="briefing rounded-[20px] overflow-hidden shadow-card">
        <div className="relative p-5 sm:px-7 sm:py-6">
          <BriefingArt />
          <div className="relative">
            <p className="text-xs sm:text-sm font-medium flex flex-wrap items-center gap-2 opacity-90">
              {role.name}<span aria-hidden="true">·</span>{today}
            </p>
            <h1 className="mt-2 text-2xl sm:text-3xl xl:text-4xl font-bold tracking-tight break-words">{greeting}, {firstName}</h1>
            <p className="mt-2 text-sm sm:text-base">
              {pending.length ? `${pending.length} ${pending.length === 1 ? 'draft is' : 'drafts are'} ready for your review.` : 'Your review queue is clear.'}
              {next && ` Next scheduled visit at ${next.time}.`}
            </p>
            <div className="flex flex-wrap gap-2 mt-4">
              <button type="button" className="briefing-button" aria-expanded={expanded} aria-controls="briefing-detail" onClick={() => setExpanded(!expanded)}>
                <Sparkles className="w-4 h-4" /> AI briefing
                <ChevronDown className={`w-4 h-4 transition-transform ${expanded ? 'rotate-180' : ''}`} />
              </button>
              {can('/appointments/new') && (
                <Link className="briefing-button briefing-secondary" to="/appointments/new">
                  <CalendarPlus className="w-4 h-4" /> Book visit
                </Link>
              )}
            </div>
          </div>
        </div>
        <div id="briefing-detail" hidden={!expanded} className="border-t border-white/20 bg-black/20 p-5 sm:px-7">
          {expanded && (
            <div className="reveal flex flex-wrap items-center justify-between gap-3 text-sm">
              <div>
                <h2 className="font-semibold">Your review queue</h2>
                <p className="mt-1">{individual} for individual review · {batchApprovable.length} eligible for batch review</p>
                {pending.length > 0 && <p className="mt-1">First draft · {pending[0].label} · {pending[0].patientName}</p>}
              </div>
              <Link to="/approvals" className="briefing-button briefing-secondary">Open approvals <ArrowUpRight className="w-4 h-4" /></Link>
            </div>
          )}
        </div>
      </section>

      <Widgets items={{
        Metrics:<WorkspaceMetrics visits={visits}/>,
        Approvals:<AIActionQueue limit={showSchedule?3:5}/>,
        Schedule:showSchedule && (role.id==='nurse'?<InTheBuilding/>:<TodaySchedule visitsToday={visits} nextId={next?.id}/>)
      }}/>
    </div>
  );
}
