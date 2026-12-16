import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, Check, CheckCircle2, ChevronRight, Circle, Compass, Sparkles } from 'lucide-react';
import { useSession } from '../../context/SessionContext';
import { useConnections } from '../../context/ConnectionsContext';
import { guideFor } from '../../data/onboarding';
import { GlassCard } from '../ui/GlassCard';
import { GlassButton } from '../ui/GlassButton';

type Progress = { done: string[]; skipped: string[]; active: string; paused: boolean; finished: boolean };
const initial: Progress = { done: [], skipped: [], active: '', paused: false, finished: false };
function read(key: string): Progress {
  try {
    const p = JSON.parse(localStorage.getItem(key) ?? 'null');
    if (Array.isArray(p?.done) && Array.isArray(p?.skipped) && typeof p.active === 'string') return p;
  } catch {
    /* use in-memory progress */
  }
  return initial;
}
export function GettingStarted() {
  const { workspace, workspaceId, role, accountId } = useSession();
  const id = ['guide-v1', workspaceId ?? workspace.slug, role.id, accountId ?? 'demo'].join('.');
  return <Guide storageKey={id} key={id} />;
}

function Guide({ storageKey }: { storageKey: string }) {
  const { role, workspace, isDemo } = useSession();
  const { ready, config } = useConnections();
  const steps = guideFor(role.id);
  const [state, set] = useState(() => read(storageKey));
  const [expanded, toggle] = useState(false);
  const [celebrate, show] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const home = location.pathname === role.home || location.pathname === '/';
  const settings = location.pathname === '/settings';
  const admin = role.id === 'admin';
  const completed = steps.filter((s) => state.done.includes(s.id)).length;
  const remaining = steps.filter((s) => !state.done.includes(s.id) && !state.skipped.includes(s.id));
  const active = steps.find((s) => s.id === state.active);
  const onStep =
    active &&
    (active.path === location.pathname + location.search ||
      active.path === location.pathname ||
      (active.id === 'workspace' && settings && !location.search));
  const percent = Math.round((100 * completed) / steps.length);
  function save(next: Progress) {
    set(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      /* keep the current session usable */
    }
  }
  function canLeave() {
    return (
      !document.querySelector('[data-ehr-unsaved="true"]') ||
      window.confirm('Discard unsaved EHR settings and continue the tour?')
    );
  }
  function visit(step: (typeof steps)[number]) {
    if (!canLeave()) return;
    save({ ...state, paused: false, active: step.id, finished: false });
    toggle(false);
    navigate(step.path);
  }
  function next(skip: boolean) {
    if (!active || !canLeave()) return;
    const rest = remaining.filter((s) => s.id !== active.id);
    const done = state.done.filter((x) => x !== active.id);
    const skipped = state.skipped.filter((x) => x !== active.id);
    (skip ? skipped : done).push(active.id);
    save({ ...state, done, skipped, active: rest[0]?.id ?? '' });
    navigate(rest[0]?.path ?? role.home);
  }
  if (celebrate)
    return (
      <section className="briefing reveal-pop mb-5 p-5 rounded-2xl flex gap-4 items-center flex-wrap">
        <CheckCircle2 size={28} />
        <div className="flex-1">
          <h2 className="font-semibold">Tour complete</h2>
          <p className="text-sm">
            {completed} of {steps.length} tasks completed · {workspace.name}
          </p>
        </div>
        <button className="briefing-button briefing-secondary" onClick={() => show(false)}>
          Done
        </button>
      </section>
    );
  if (state.finished && !expanded) {
    if (!settings && role.shell !== 'patient') return null;
    return (
      <button
        className="ops-pill mb-4 inline-flex items-center gap-2"
        onClick={() => {
          save(initial);
          toggle(true);
        }}
      >
        <Compass size={16} />
        Replay onboarding
      </button>
    );
  }
  if (!home && !settings && !active && !expanded) return null;
  if (state.paused && !expanded)
    return (
      <button className="ops-pill mb-4 inline-flex items-center gap-2" onClick={() => toggle(true)}>
        <Compass size={16} />
        Continue setup · {percent}%
      </button>
    );
  const reviewing = !remaining.length;
  if (!expanded && !active && !reviewing && !home)
    return (
      <button className="ops-pill mb-4" onClick={() => toggle(true)}>
        Open setup guide
      </button>
    );
  return (
    <section aria-label="Getting started" className="mb-5">
      <GlassCard padding="none" className="overflow-hidden">
        <div className="h-1 bg-primary/10">
          <div
            className="h-full bg-gradient-to-r from-indigo-500 to-teal-400 transition-all"
            style={{ width: percent + '%' }}
          />
        </div>
        <div className="p-4 sm:p-5 bg-gradient-to-br from-primary/10 via-transparent to-teal-500/5">
          <div className="flex gap-4 flex-wrap items-center">
            <div className="hidden sm:grid size-12 rounded-2xl bg-primary/10 text-indigo-300 place-items-center">
              <Sparkles size={23} />
            </div>
            <div className="flex-1 min-w-[180px]">
              <div className="text-xs text-app-muted mb-1 font-semibold">
                {role.name} · {completed} of {steps.length} complete
                {state.skipped.length ? ' · ' + state.skipped.length + ' skipped' : ''}
              </div>
              <h2 className="section-title">
                {expanded
                  ? 'Your setup checklist'
                  : (active?.title ?? (reviewing ? 'Review your setup' : 'Welcome to MediAI'))}
              </h2>
              <p className="mt-1 text-sm text-app-muted">
                {!expanded && active
                  ? active.description
                  : reviewing
                    ? 'Revisit skipped steps or finish your tour.'
                    : admin
                      ? 'Set up your hospital and choose how your team uses EHR.'
                      : 'Explore the tools available to your role.'}
                {isDemo && !active ? ' You’re exploring sample data.' : ''}
              </p>
              {admin && ready && (reviewing || active?.id === 'connections') && (
                <p className="mt-2 text-xs text-app-muted">
                  Saved preferences · Built-in EHR {config.internal ? 'on' : 'off'} · External EHR{' '}
                  {config.external ? 'on' : 'off'}
                </p>
              )}
            </div>
            <div className="flex gap-2 items-center flex-wrap">
              {!expanded && !reviewing && (
                <GlassButton
                  size="sm"
                  variant="primary"
                  onClick={() => (onStep ? next(false) : visit(active ?? remaining[0]))}
                >
                  {onStep ? 'Mark done' : active ? 'Return to step' : completed ? 'Continue' : 'Start tour'}
                  <ArrowRight size={15} />
                </GlassButton>
              )}
              {reviewing && (
                <GlassButton
                  size="sm"
                  variant="primary"
                  onClick={() => {
                    if (!canLeave()) return;
                    save({ ...state, finished: true, active: '' });
                    show(true);
                    navigate(role.home);
                  }}
                >
                  Finish tour <Check size={15} />
                </GlassButton>
              )}
              {onStep && !expanded && (
                <button className="ops-pill" onClick={() => next(true)}>
                  Skip step
                </button>
              )}
              <button className="ops-pill" aria-expanded={expanded} onClick={() => toggle(!expanded)}>
                {expanded ? 'Collapse' : 'Checklist'}
              </button>
              <button
                className="text-xs text-app-muted focus-ring px-2 py-2"
                onClick={() => {
                  save({ ...state, paused: true, active: '' });
                  toggle(false);
                }}
              >
                Save for later
              </button>
            </div>
          </div>
        </div>
        {expanded && (
          <div className="grid md:grid-cols-2 px-4 pb-3 gap-x-5 reveal">
            {steps.map((step) => (
              <button key={step.id} className="ops-row text-left focus-ring" onClick={() => visit(step)}>
                {state.done.includes(step.id) ? (
                  <CheckCircle2 size={17} className="text-teal-400" />
                ) : (
                  <Circle size={17} className="text-app-subtle" />
                )}
                <span className="flex-1">{step.title}</span>
                {state.skipped.includes(step.id) && <small>Skipped</small>}
                <ChevronRight size={16} />
              </button>
            ))}
          </div>
        )}
      </GlassCard>
    </section>
  );
}
