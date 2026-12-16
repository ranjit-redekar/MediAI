import type { ReactNode } from 'react';
import {
  PanelsTopLeft,
  BedDouble,
  ListOrdered,
  ChartColumn,
  CalendarDays, ClipboardCheck, FlaskConical, HeartPulse, Pill, Receipt,
  Settings2, Stethoscope, UserCog, Users,
} from 'lucide-react';
import { cn } from '../../utils/cn';

const departments = {
  command: [PanelsTopLeft, '#4f46e5'],
  beds: [BedDouble, '#4f46e5'],
  queue: [ListOrdered, '#4f46e5'],
  analytics: [ChartColumn, '#4f46e5'],
  patients: [Users, '#6366f1'],
  doctors: [Stethoscope, '#0d9488'],
  appointments: [CalendarDays, '#4f46e5'],
  today: [HeartPulse, '#db2777'],
  pharmacy: [Pill, '#059669'],
  laboratory: [FlaskConical, '#0284c7'],
  billing: [Receipt, '#0f766e'],
  team: [UserCog, '#7c3aed'],
  settings: [Settings2, '#475569'],
  approvals: [ClipboardCheck, '#7c3aed'],
} as const;

interface PageHeaderProps {
  department: keyof typeof departments;
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  className?: string;
}

export function PageHeader({ department, title, subtitle, actions, className }: PageHeaderProps) {
  const [Icon, color] = departments[department];
  return (
    <header className={cn('department-header flex flex-wrap items-center justify-between gap-4 p-4 sm:p-5', className)}
      style={{ '--department': color } as React.CSSProperties}>
      <div className="flex items-center gap-3 sm:gap-4 min-w-0 flex-auto sm:basis-72">
        <span className="department-icon shrink-0 grid place-items-center w-11 h-11 sm:w-14 sm:h-14 rounded-2xl">
          <Icon className="w-6 h-6" strokeWidth={1.8} aria-hidden />
        </span>
        <div className="min-w-0">
          <h1 className="page-title">{title}</h1>
          {subtitle && <p className="mt-1 text-app-muted text-sm break-words">{subtitle}</p>}
        </div>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}
