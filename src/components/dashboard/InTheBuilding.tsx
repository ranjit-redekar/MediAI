import React from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, ArrowUpRight, HeartPulse, Users } from 'lucide-react';
import { GlassCard } from '../ui/GlassCard';
import { GlassButton } from '../ui/GlassButton';
import { EmptyState } from '../ui/EmptyState';
import { useJourney } from '../../context/JourneyContext';
import { clockNow } from '../../data/demoToday';
import { vitalFlags } from '../../data/vitals';
import { cn } from '../../utils/cn';

/**
 * The nurse's list: patients here now, waiting or with a doctor — the ones to
 * prep and observe. Urgent first, then anyone still needing vitals, then
 * whoever has waited longest. Tapping a row opens the visit to take them.
 */
export const InTheBuilding: React.FC = () => {
  const navigate = useNavigate();
  const now = clockNow().getTime();
  const here = useJourney().visits
    .filter(v => v.stage === 'Reception' || v.stage === 'Consultation')
    .sort((a, b) => Number(b.priority === 'Urgent') - Number(a.priority === 'Urgent')
      || Number(!b.vitals) - Number(!a.vitals)
      || (a.arrivedAt ?? now) - (b.arrivedAt ?? now));
  const due = here.filter(v => !v.vitals).length;

  return (
    <GlassCard hover={false} padding="sm" className="h-full flex flex-col">
      <div className="flex items-start justify-between gap-3 mb-4">
        <div className="flex items-center gap-2 min-w-0">
          <div className="p-1.5 rounded-lg bg-rose-500/15 flex-shrink-0">
            <Users className="w-4 h-4 text-rose-400" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-app">In the building</h3>
            <p className="text-[11px] text-app-subtle">{here.length === 0 ? 'Nobody waiting' : `${here.length} checked in${due ? ` · ${due} need vitals` : ''}`}</p>
          </div>
        </div>
        <GlassButton variant="ghost" size="sm" onClick={() => navigate('/journey')}>
          Today board <ArrowUpRight className="w-3 h-3" />
        </GlassButton>
      </div>

      {here.length === 0 ? (
        <EmptyState compact icon={Users} title="Nobody checked in" description="Patients appear here as reception checks them in." />
      ) : (
        <div className="space-y-1.5">
          {here.slice(0, 8).map(v => {
            const waited = v.arrivedAt === undefined ? 0 : Math.floor((now - v.arrivedAt) / 60_000);
            const withDoctor = v.consultations.find(c => !c.completed)?.doctorName;
            const flags = v.vitals ? vitalFlags(v.vitals, v.age) : [];
            return (
              <button
                key={v.id}
                onClick={() => navigate(`/journey?visit=${v.id}`)}
                className="w-full flex items-center gap-3 p-2.5 rounded-xl bg-[var(--surface-2)] border border-transparent hover:border-[var(--border)] text-left focus-ring"
              >
                {v.patientAvatar && <img src={v.patientAvatar} alt="" className="w-7 h-7 rounded-lg flex-shrink-0" />}
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-app truncate flex items-center gap-1.5">
                    {v.patientName}
                    {v.priority === 'Urgent' && <AlertTriangle className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" aria-label="Urgent" />}
                  </p>
                  {flags.length > 0
                    ? <p className="text-[11px] font-semibold text-amber-500 truncate">{flags.join(' · ')}</p>
                    : <p className="text-[11px] text-app-subtle truncate">{v.reason}</p>}
                </div>
                <span className="flex flex-col items-end flex-shrink-0 gap-0.5">
                  {!v.vitals && (
                    <span className="flex items-center gap-1 text-[11px] font-semibold text-rose-500">
                      <HeartPulse className="w-3 h-3" /> Vitals due
                    </span>
                  )}
                  <span className={cn('text-[11px] font-semibold', withDoctor ? 'text-app-muted' : waited >= 30 ? 'text-red-400' : waited >= 15 ? 'text-amber-400' : 'text-app-muted')}>
                    {withDoctor ? `With ${withDoctor}` : `Waiting ${waited} min`}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      )}
    </GlassCard>
  );
};
