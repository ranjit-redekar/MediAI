import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Clock, Inbox, RotateCcw, ShieldCheck } from 'lucide-react';
import { GlassButton } from '../components/ui/GlassButton';
import { GlassBadge } from '../components/ui/GlassBadge';
import { EmptyState } from '../components/ui/EmptyState';
import { PageHeader } from '../components/ui/PageHeader';
import { BatchReview } from '../components/ai/BatchReview';
import { AIActionCard } from '../components/ai/AIActionCard';
import { useAIActions } from '../context/AIActionsContext';
import { aiInsights } from '../data/aiMockData';
import { isDemo } from '../lib/supabase';
import type { AIAction } from '../types/aiActions';

const SEVERITY_BADGE = { Critical: 'danger', High: 'warning', Medium: 'info', Low: 'success' } as const;

/**
 * The one place drafted work waits for this role: grouped by patient, with what
 * the AI noticed shown once above that patient's drafts. The dashboard shows a
 * slice of the same queue; the header bell opens this page.
 */
export const Approvals: React.FC = () => {
  const { pending, approved, minutesSaved, resetAll, reload } = useAIActions();
  const clinicianCount = pending.filter(a => a.requiresClinician).length;

  const groups = useMemo(() => {
    const map = new Map<string, { name: string; items: AIAction[] }>();
    for (const action of pending) {
      const entry = map.get(action.patientId) ?? { name: action.patientName, items: [] };
      entry.items.push(action);
      map.set(action.patientId, entry);
    }
    return [...map.entries()];
  }, [pending]);

  return (
    <div className="space-y-5">
      <PageHeader
        department="approvals"
        title="Approvals"
        subtitle={pending.length > 0
          ? `${pending.length} drafted action${pending.length === 1 ? '' : 's'} waiting on you`
          : 'Nothing is waiting on you'}
        actions={
          <>
            {!isDemo && <GlassButton onClick={() => void reload()}>Refresh</GlassButton>}
            {isDemo && approved.length > 0 && (
              <GlassButton variant="ghost" onClick={resetAll} title="Reset the demo queue">
                <RotateCcw className="w-4 h-4" /> Replay demo
              </GlassButton>
            )}
            <BatchReview />
          </>
        }
      />

      {(minutesSaved > 0 || clinicianCount > 0) && (
        <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-app-muted">
          {minutesSaved > 0 && (
            <span className="flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-emerald-400" />
              {approved.length} approved · about {minutesSaved} min of manual work avoided
            </span>
          )}
          {clinicianCount > 0 && (
            <span className="flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-amber-400" />
              {clinicianCount} clinical action{clinicianCount === 1 ? ' is' : 's are'} held back from bulk approval; a prescriber signs each one.
            </span>
          )}
        </div>
      )}

      {!isDemo && approved.some(a => a.oneAtATime) && (
        <section className="space-y-2">
          <h2 className="font-semibold text-app">Approved operations</h2>
          {approved.filter(a => a.oneAtATime).map(action => <AIActionCard key={action.id} action={action} />)}
        </section>
      )}

      {groups.length === 0 ? (
        <EmptyState
          icon={Inbox}
          title="Inbox zero"
          description="Everything the AI drafted for you has been handled. New drafts appear here as soon as they're made."
          action={isDemo ? { label: 'Replay demo queue', onClick: resetAll } : undefined}
        />
      ) : (
        <div className="space-y-6">
          {groups.map(([patientId, group]) => {
            // ponytail: the signal comes from the demo insights; production drafts carry their reason in each card's rationale.
            const signal = aiInsights.find(i => group.items.some(a => a.insightId === i.id));
            return (
              <section key={patientId || 'stock'} className="reveal">
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 mb-2 px-1">
                  {patientId
                    ? <Link to={`/patients/${patientId}`} className="font-semibold text-app hover:underline focus-ring rounded">{group.name}</Link>
                    : <span className="font-semibold text-app">{group.name}</span>}
                  <span className="text-xs text-app-subtle">{group.items.length} action{group.items.length === 1 ? '' : 's'}</span>
                  {signal && (
                    <GlassBadge size="sm" variant={SEVERITY_BADGE[signal.severity]}>{signal.severity} · {signal.type}</GlassBadge>
                  )}
                </div>
                {signal && <p className="text-sm text-app-muted mb-3 px-1 leading-relaxed">{signal.description}</p>}
                <div className="space-y-2">
                  {group.items.map((action, i) => (
                    <AIActionCard key={action.id} action={action} index={i} hidePatient />
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
};
