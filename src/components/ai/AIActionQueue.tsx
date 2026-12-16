import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Sparkles, ArrowUpRight, Inbox, Clock } from 'lucide-react';
import { GlassCard } from '../ui/GlassCard';
import { FilterTabs } from '../ui/FilterTabs';
import { BatchReview } from './BatchReview';
import { EmptyState } from '../ui/EmptyState';
import { AIActionCard } from './AIActionCard';
import { useAIActions } from '../../context/AIActionsContext';
import { isDemo } from '../../lib/supabase';

/**
 * Dashboard-sized slice of the AI action queue. The point is that the day's
 * work can be cleared from here without navigating into another module.
 */
export const AIActionQueue: React.FC<{ limit?: number }> = ({ limit = 4 }) => {
  const { pending, batchApprovable, minutesSaved, resetAll } = useAIActions();
  const navigate = useNavigate();

  const [filter, setFilter] = React.useState('all');
  const individual = pending.filter(a => a.requiresClinician || a.oneAtATime);
  const mixed = individual.length > 0 && batchApprovable.length > 0;
  const active = mixed ? filter : 'all';
  const filtered = active === 'individual' ? individual : active === 'batch' ? batchApprovable : pending;
  const visible = filtered.slice(0, limit);


  return (
    <GlassCard hover={false} padding="sm" className="relative overflow-hidden reveal min-w-0 flex flex-col" style={{ animationDelay: '120ms' }}>
      <div className="absolute inset-0 bg-gradient-to-b from-violet-500/[0.05] to-transparent h-36 pointer-events-none" />

      <div className="relative flex flex-col flex-1 min-h-0">
        <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-1.5 rounded-lg bg-violet-500/15 flex-shrink-0">
              <Sparkles className="w-4 h-4 text-violet-400" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-semibold text-app">AI action center</h3>
              <p className="text-xs text-app-subtle">
                {pending.length > 0
                  ? `${pending.length} action${pending.length === 1 ? '' : 's'} drafted${minutesSaved > 0 ? ` · ${minutesSaved} min saved so far` : ''}`
                  : `Queue clear · ${minutesSaved} min saved today`}
              </p>
            </div>
          </div>

          {active !== 'individual' && <BatchReview />}
        </div>

        {mixed && (
          <FilterTabs
            className="mb-4"
            label="Filter drafts by review type"
            value={active}
            onChange={setFilter}
            tabs={[
              { value: 'all', label: 'All', count: pending.length },
              { value: 'individual', label: 'Individual', count: individual.length },
              { value: 'batch', label: 'Batch', count: batchApprovable.length },
            ]}
          />
        )}

        {visible.length === 0 ? (
          <EmptyState
            compact
            icon={Inbox}
            title="Nothing waiting on you"
            description="New drafts for your role will appear here."
            action={isDemo ? { label: 'Replay demo queue', onClick: resetAll } : undefined}
          />
        ) : (
          <>
            <div className="space-y-3">
              {visible.map((action, i) => (
                <AIActionCard key={action.id} action={action} index={i} stacked />
              ))}
            </div>

            <div className="flex items-center justify-between flex-wrap gap-3 mt-4 pt-3 border-t border-[var(--border)]">
              <p className="text-xs text-app-subtle flex items-center gap-1.5">
                <Clock className="w-3 h-3" />
                ~{filtered.reduce((s, a) => s + a.minutesSaved, 0)} min of manual work in this list
              </p>
              <button
                onClick={() => navigate('/approvals')}
                className="text-sm text-app-muted hover:text-app transition-colors flex items-center gap-1.5 focus-ring rounded"
              >
                Review all {pending.length} <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </>
        )}
      </div>
    </GlassCard>
  );
};
