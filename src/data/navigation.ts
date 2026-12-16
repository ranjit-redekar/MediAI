import {
  PanelsTopLeft,
  BedDouble,
  ListOrdered,
  ChartColumn,
  LayoutDashboard, Users, UserRound, Calendar, Route, UserCog, CreditCard,
  Pill, FlaskConical, Settings,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

export interface NavItem {
  id: string;
  label: string;
  icon: LucideIcon;
  path: string;
}

export const clinicalNav: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, path: '/' },
  { id: 'patients', label: 'Patients', icon: Users, path: '/patients' },
  { id: 'doctors', label: 'Doctors', icon: UserRound, path: '/doctors' },
  // Two screens, two jobs: Today runs the day in the building; Appointments books it.
  { id: 'journey', label: 'Today', icon: Route, path: '/journey' },
  { id: 'appointments', label: 'Appointments', icon: Calendar, path: '/appointments' },
];

export const departmentNav: NavItem[] = [
  { id: 'command', label: 'Command center', icon: PanelsTopLeft, path: '/command' },
  { id: 'beds', label: 'Bed management', icon: BedDouble, path: '/beds' },
  { id: 'queue', label: 'Patient queue', icon: ListOrdered, path: '/queue' },
  { id: 'analytics', label: 'Analytics', icon: ChartColumn, path: '/analytics' },
  { id: 'pharmacy', label: 'Pharmacy', icon: Pill, path: '/pharmacy' },
  { id: 'laboratory', label: 'Laboratory', icon: FlaskConical, path: '/laboratory' },
];

export const operationalNav: NavItem[] = [
  { id: 'staff', label: 'Team', icon: UserCog, path: '/staff' },
  { id: 'billing', label: 'Billing', icon: CreditCard, path: '/billing' },
  { id: 'settings', label: 'Settings', icon: Settings, path: '/settings' },
];

export const navSections = [
  { id: 'clinical', title: 'Clinical Operations', items: clinicalNav },
  { id: 'departments', title: 'Departments', items: departmentNav },
  { id: 'ops', title: 'Administrative', items: operationalNav },
];

/** Flat lookup used by the login preview and anywhere a nav id needs a label. */
export const NAV_BY_ID: Record<string, NavItem> = Object.fromEntries(
  [...clinicalNav, ...departmentNav, ...operationalNav].map(item => [item.id, item])
);
