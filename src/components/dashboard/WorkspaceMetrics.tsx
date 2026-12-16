import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowUpRight, CalendarDays, ClipboardCheck, FlaskConical, Pill, Receipt, Users, type LucideIcon } from 'lucide-react';
import { useSession } from '../../context/SessionContext';
import { usePatients } from '../../context/PatientsContext';
import { useLab } from '../../context/LabContext';
import { useBilling } from '../../context/BillingContext';
import { usePharmacy } from '../../context/PharmacyContext';
import { useAIActions } from '../../context/AIActionsContext';
import { stockStatus } from '../../data/pharmacy';
import { useCountUp, formatCount } from '../../hooks/useCountUp';
import type { Appointment } from '../../types';
import { GlassModal } from '../ui/GlassModal';
import { GlassButton } from '../ui/GlassButton';

type Metric = {
  title: string;
  icon: LucideIcon;
  color: string;
  path: string;
  link: string;
  parts: [string, number][];
};

function MetricTile({ metric, open }: { metric: Metric; open: () => void }) {
  const { title, icon: Icon, color, parts } = metric;
  const total = parts.reduce((sum, [, count]) => sum + count, 0);
  const animated = useCountUp(total, 420);
  const [label, count] = parts[0];
  const share = total ? count / total : 0;
  return (
    <button type="button" onClick={open} aria-haspopup="dialog"
      aria-label={`${title}, ${total}. ${label}, ${count}. View breakdown`}
      className="metric-tile glass-card focus-ring group min-w-0 rounded-2xl border p-3 sm:p-4 text-left">
      <span className="flex items-center justify-between gap-1 text-xs sm:text-sm font-semibold text-app-muted">
        {title}
        <ArrowUpRight className="w-4 h-4 shrink-0 text-app-subtle transition-transform motion-safe:group-hover:translate-x-0.5 motion-safe:group-hover:-translate-y-0.5" />
      </span>
      <span className="flex items-center justify-between gap-1 mt-2">
        <span className="min-w-0 break-words text-2xl sm:text-3xl tracking-tight font-bold tabular-nums">{formatCount(animated)}</span>
        <span aria-hidden="true" className="relative grid place-items-center shrink-0 w-10 h-10" style={{ color }}>
          <svg className="absolute inset-0 -rotate-90" viewBox="0 0 40 40" fill="none" stroke="currentColor" strokeWidth="3">
            <circle cx="20" cy="20" r="18" opacity=".15" />
            <circle cx="20" cy="20" r="18" pathLength="1" strokeDasharray="1" strokeDashoffset={1 - share} className="metric-arc" />
          </svg>
          <Icon className="w-[18px] h-[18px]" />
        </span>
      </span>
      <span className="block mt-1 text-xs text-app-muted">{count.toLocaleString()} {label.toLowerCase()}</span>
    </button>
  );
}

export function WorkspaceMetrics({ visits }: { visits: Appointment[] }) {
  const { role, canSeeNav, can } = useSession();
  const { patients } = usePatients();
  const { pending, batchApprovable } = useAIActions();
  const { bills } = useBilling();
  const { tests } = useLab();
  const { medicines } = usePharmacy();
  const [selected, setSelected] = useState<string>();
  const navigate = useNavigate();
  const metrics: Metric[] = [];
  if (canSeeNav('patients')) metrics.push({
    title: 'Patients', icon: Users, color: '#6366f1', path: '/patients', link: 'View patients',
    parts: ['Active', 'Critical', 'Inactive'].map(status => [status, patients.filter(p => p.status === status).length]),
  });
  if (canSeeNav('appointments')) metrics.push({
    title: role.doctorId ? 'My visits today' : 'Visits today', icon: CalendarDays, color: '#0d9488', path: '/appointments', link: 'Open calendar',
    parts: ['Completed', 'Scheduled', 'Cancelled', 'No-Show'].map(status => [status, visits.filter(a => a.status === status).length]),
  });
  if (can('/approvals')) metrics.push({
    title: 'Pending drafts', icon: ClipboardCheck, color: '#9560e8', path: '/approvals', link: 'Review drafts',
    parts: [['For individual review', pending.length - batchApprovable.length], ['Eligible for batch review', batchApprovable.length]],
  });
  if (canSeeNav('billing')) {
    metrics.push({
      title: 'Open invoices', icon: Receipt, color: '#d97706', path: '/billing', link: 'Open billing',
      parts: ['Overdue', 'Pending'].map(status => [status, bills.filter(b => b.status === status).length]),
    });
  } else if (canSeeNav('laboratory')) {
    const scoped = role.doctorId ? tests.filter(t => t.doctorId === role.doctorId) : tests;
    metrics.push({
      title: role.doctorId ? 'My open tests' : 'Open lab tests', icon: FlaskConical, color: '#0284c7', path: '/laboratory', link: 'Open laboratory',
      parts: ['In Progress', 'Pending'].map(status => [status, scoped.filter(t => t.status === status).length]),
    });
  } else if (canSeeNav('pharmacy')) {
    const inventory = medicines.map(stockStatus);
    metrics.push({
      title: 'Inventory items', icon: Pill, color: '#0d9488', path: '/pharmacy', link: 'Open pharmacy',
      parts: ['In Stock', 'Low Stock', 'Out of Stock', 'Expired'].map(status => [status, inventory.filter(s => s === status).length]),
    });
  }
  const detail = metrics.find(metric => metric.path === selected);
  const total = detail?.parts.reduce((sum, [, count]) => sum + count, 0) ?? 0;
  return (
    <section aria-label="Workspace summary" className={`grid grid-cols-2 gap-3 sm:gap-4 ${metrics.length === 3 ? 'sm:grid-cols-3' : 'md:grid-cols-4'}`}>
      {metrics.map(metric => <MetricTile key={metric.path} metric={metric} open={() => setSelected(metric.path)} />)}
      {detail && (
        <GlassModal isOpen onClose={() => setSelected(undefined)} size="sm" title={detail.title}
          description={`${total.toLocaleString()} total`}
          footer={<GlassButton variant="primary" onClick={() => navigate(detail.path)}>{detail.link}<ArrowUpRight className="w-4 h-4" /></GlassButton>}>
          <div className="space-y-5">
            {detail.parts.map(([label, count]) => (
              <div key={label}>
                <div className="flex justify-between text-sm mb-2"><span>{label}</span><strong className="tabular-nums">{count.toLocaleString()}</strong></div>
                <div className="h-2 rounded-full bg-[var(--surface-3)] overflow-hidden">
                  <div className="h-full rounded-full origin-left metric-bar" style={{ width: total ? `${count / total * 100}%` : 0, background: detail.color }} />
                </div>
              </div>
            ))}
          </div>
        </GlassModal>
      )}
    </section>
  );
}
