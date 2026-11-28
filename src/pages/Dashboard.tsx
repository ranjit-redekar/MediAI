import React from 'react';
import { PageHeader } from '../components/ui/PageHeader';
import { AIActionQueue } from '../components/ai/AIActionQueue';
import { TodaySchedule } from '../components/dashboard/TodaySchedule';
import { InTheBuilding } from '../components/dashboard/InTheBuilding';
import { useSession } from '../context/SessionContext';
import { cn } from '../utils/cn';

/**
 * Opens on the work waiting for this role — drafts to approve, then the day's
 * list. No KPI tiles: a headcount or a growth sparkline is something to read,
 * not something to do, and it asked every role to scroll past it first.
 */
export const Dashboard: React.FC = () => {
  const { role, canSeeNav } = useSession();

  // Roles that run a clinic day get their list; pharmacy and lab do not.
  const showSchedule = canSeeNav('appointments');
  const firstName = role.demoUser.name.replace(/^Dr\.\s+/, '').split(' ')[0];

  return (
    <div className="space-y-5">
      <PageHeader
        title={`Good to see you, ${firstName}`}
        subtitle={role.persona}
        eyebrow={
          <span className={cn('inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold', role.accent.bg, role.accent.text)}>
            {role.name}
          </span>
        }
      />

      {showSchedule ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="min-w-0">
            <AIActionQueue limit={3} />
          </div>
          <div className="min-w-0">
            {/* A nurse preps whoever is here, not the hospital's booking list. */}
            {role.id === 'nurse' ? <InTheBuilding /> : <TodaySchedule />}
          </div>
        </div>
      ) : (
        <div className="max-w-3xl">
          <AIActionQueue limit={5} />
        </div>
      )}
    </div>
  );
};
