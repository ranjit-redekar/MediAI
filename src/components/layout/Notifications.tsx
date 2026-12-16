import { usePreference } from '../../hooks/usePreference';
import { SwipeRead } from './SwipeRead';
import { useOperations } from '../../context/operations';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, ArrowUpRight, CircleCheck } from 'lucide-react';
import { useSession } from '../../context/SessionContext';
import { useBilling } from '../../context/BillingContext';
import { useAIActions } from '../../context/AIActionsContext';
import { useJourney } from '../../context/JourneyContext';
import { useLab } from '../../context/LabContext';
import { usePharmacy } from '../../context/PharmacyContext';
import { useClinicalState } from '../../context/clinical';
import { stockStatus, daysUntilExpiry } from '../../data/pharmacy';
import { todayKey } from '../../utils/date';
import { GlassModal } from '../ui/GlassModal';

export function Notifications() {
  const { can, role } = useSession();
  const { requests } = useOperations();
  const limits = [1, 3, 5, 10, 15, 20];
  const windows = [7, 14, 30, 60, 90];
  const [capacity, limit] = usePreference('queue', 5, limits);
  const [expiry, days] = usePreference('expiry', 30, windows);
  const { pending } = useAIActions();
  const { visits } = useJourney();
  const { bills } = useBilling();
  const { tests } = useLab();
  const { medicines } = usePharmacy();
  const state = useClinicalState();
  const day = state.data.today ?? todayKey();
  const [read, mark] = useState<string[]>([]);
  const [open, show] = useState(false);
  const [unread, filter] = useState(false);
  const groups: { title: string; path: string; id: string; count: number }[] = [];
  function add(title: string, path: string, rows: { id: string }[]) {
    if (can(path) && rows.length)
      groups.push({
        title,
        path,
        count: rows.length,
        id: JSON.stringify([day, title, rows.map((x) => x.id).sort()]),
      });
  }
  const labs = tests.filter((t) => !role.doctorId || role.doctorId === t.doctorId);
  add(
    'STAT orders due',
    '/laboratory',
    labs.filter(
      (t) => t.priority === 'STAT' && t.status !== 'Completed' && (t.collectOn ?? t.orderedDate) <= day,
    ),
  );
  add(
    'Results awaiting review',
    '/laboratory',
    labs.filter((t) => t.awaitingReview),
  );
  if (['admin', 'receptionist'].includes(role.id))
    add(
      'Appointment requests',
      '/command',
      requests.map((r) => ({ id: r.booking + r.request })),
    );
  add('Drafts awaiting approval', '/approvals', pending);
  const waiting = visits.filter(
    (v) => v.stage === 'Reception' && (!role.doctorId || v.bookedDoctor?.id === role.doctorId),
  );
  add(waiting.length >= capacity ? 'Queue threshold reached' : 'Waiting at reception', '/queue', waiting);
  if (waiting.length >= capacity && can('/queue')) groups.unshift(...groups.splice(groups.length - 1, 1));
  if (can('/pharmacy'))
    add(
      'Prescriptions at pharmacy',
      '/journey',
      visits.filter((v) => v.stage === 'Pharmacy'),
    );
  add(
    'Overdue invoices',
    '/billing',
    bills.filter((b) => b.status === 'Overdue'),
  );
  add(
    'Low or empty stock',
    '/pharmacy',
    medicines.filter((m) => ['Low Stock', 'Out of Stock'].includes(stockStatus(m))),
  );
  add(
    'Expired or expiring within ' + expiry + ' days',
    '/pharmacy',
    medicines.filter((m) => daysUntilExpiry(m) <= expiry),
  );
  const fresh = groups.filter((g) => !read.includes(g.id));
  const visible = unread ? fresh : groups;
  return (
    <>
      <button
        aria-label={'Notifications, ' + fresh.length + ' unread'}
        onClick={() => show(true)}
        className="focus-ring relative rounded-xl grid place-items-center w-10 h-10 hover:bg-[var(--surface-2)]"
      >
        <Bell size={18} />
        {!!fresh.length && (
          <span className="absolute right-0 top-0 text-xs rounded-full bg-primary text-white px-1.5">
            {fresh.length}
          </span>
        )}
      </button>
      <GlassModal
        isOpen={open}
        onClose={() => show(false)}
        drawer
        title="Notifications"
        description="Grouped by task · Reading leaves work open"
        footer={
          <Link to="/approvals" onClick={() => show(false)} className="text-primary font-semibold">
            Open approvals ({pending.length}) →
          </Link>
        }
      >
        <div className="flex gap-3 mb-5 text-sm items-center">
          {['All', 'Unread'].map((x, i) => (
            <button
              key={x}
              aria-pressed={unread === !!i}
              className="focus-ring rounded-full px-3 py-2 aria-pressed:bg-primary/15 aria-pressed:text-primary"
              onClick={() => filter(!!i)}
            >
              {x}
            </button>
          ))}
          <button
            className="ml-auto focus-ring text-primary disabled:opacity-50"
            disabled={!fresh.length}
            onClick={() => mark(groups.map((g) => g.id))}
          >
            Mark all read
          </button>
        </div>
        {(can('/queue') || can('/pharmacy')) && (
          <details className="mb-4 text-sm">
            <summary className="cursor-pointer text-app-muted">Automate alerts</summary>
            {can('/queue') && (
              <label className="ops-row">
                Pin reception when waiting reaches
                <select className="ops-input" value={capacity} onChange={(e) => limit(+e.target.value)}>
                  {limits.map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </select>
              </label>
            )}
            {can('/pharmacy') && (
              <label className="ops-row">
                Warn before expiry
                <select className="ops-input" value={expiry} onChange={(e) => days(+e.target.value)}>
                  {windows.map((n) => (
                    <option key={n} value={n}>
                      {n} days
                    </option>
                  ))}
                </select>
              </label>
            )}
            <p className="mt-2 text-xs text-app-muted">
              Saved on this device. Swipe a notification left to read it.
            </p>
          </details>
        )}
        {state.error && <p role="alert">{state.error}</p>}
        {!visible.length && !state.error && (
          <div className="py-16 text-center text-app-muted">
            <CircleCheck className="mx-auto mb-3 text-emerald-500" />
            No {unread ? 'unread ' : ''}notifications
          </div>
        )}
        {visible.map((g) => (
          <SwipeRead key={g.id} read={read.includes(g.id)} onRead={() => mark([...read, g.id])}>
            <Link
              to={g.path}
              onClick={() => {
                mark([...read, g.id]);
                show(false);
              }}
              className="flex items-center gap-3 rounded-2xl p-4 border border-[var(--border)] hover:border-primary focus-ring"
            >
              <span className="bg-primary/10 text-primary rounded-xl p-3 font-bold">{g.count}</span>
              <span className="flex-1 font-medium">{g.title}</span>
              {!read.includes(g.id) && (
                <span aria-label="Unread" className="rounded-full w-2 h-2 bg-primary" />
              )}
              <ArrowUpRight size={16} />
            </Link>
          </SwipeRead>
        ))}
      </GlassModal>
    </>
  );
}
