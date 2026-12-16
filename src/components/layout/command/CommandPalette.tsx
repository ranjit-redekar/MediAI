import { useConnections } from '../../../context/ConnectionsContext';
import { NAV_BY_ID } from '../../../data/navigation';
import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Command, Search, ArrowRight, CornerDownLeft, Users, UserRound,
  LayoutDashboard, Calendar, CreditCard, Pill, FlaskConical,
  Settings as SettingsIcon, Brain, Route, UserCog, Plus,
} from 'lucide-react';
import { cn } from '../../../utils/cn';
import { useSession } from '../../../context/SessionContext';
import { usePatients } from '../../../context/PatientsContext';
import { useBilling } from '../../../context/BillingContext';
import { useDoctors } from '../../../context/DoctorsContext';
import { ageLabel } from '../../../utils/date';

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
}

type Group = 'Actions' | 'Pages' | 'Patients' | 'Doctors' | 'Patient actions' | 'Invoices';

interface CommandAction {
  id: string;
  label: string;
  description: string;
  group: Group;
  icon: React.ReactNode;
  /** Extra text matched against the query but not displayed. */
  keywords?: string;
  patientId?: string;
  /** Route this entry needs. Entries a role cannot open are never listed. */
  path: string;
  onSelect: () => void;
}

const GROUP_ORDER: Group[] = ['Actions', 'Pages', 'Patients', 'Doctors', 'Patient actions', 'Invoices'];

export const CommandPalette: React.FC<CommandPaletteProps> = ({ isOpen, onClose }) => {
  const navigate = useNavigate();
  const inputRef = React.useRef<HTMLInputElement>(null);
  const closeRef = React.useRef<HTMLButtonElement>(null);
  const listRef = React.useRef<HTMLDivElement>(null);
  const [query, setQuery] = React.useState('');
  const [activeIndex, setActiveIndex] = React.useState(0);
  const { can,role } = useSession();
  const {config:{internal}}=useConnections();
  const { patients } = usePatients();
  const { doctors } = useDoctors();
  const { bills } = useBilling();
  const listId = React.useId();

  const go = React.useCallback((path: string) => () => navigate(path), [navigate]);

  const actions: CommandAction[] = React.useMemo(() => {
    if (!isOpen) return [];
    const quickActions: CommandAction[] = [
      { id: 'new-patient', path: '/patients/new', label: 'Add new patient', description: 'Create a patient record', group: 'Actions', keywords: 'create register admit', icon: <Plus className="w-4 h-4 text-emerald-400" />, onSelect: go('/patients/new') },
      { id: 'new-appointment', path: '/appointments/new', label: 'Book an appointment', description: 'Schedule a new visit', group: 'Actions', keywords: 'create schedule booking', icon: <Plus className="w-4 h-4 text-emerald-400" />, onSelect: go('/appointments/new') },
      { id: 'new-doctor', path: '/doctors/new', label: 'Add a doctor', description: 'Onboard a clinician', group: 'Actions', keywords: 'create hire staff', icon: <Plus className="w-4 h-4 text-emerald-400" />, onSelect: go('/doctors/new') },
    ];

    const pages: CommandAction[] = [
      ...['analytics','queue','beds','command'].map(id=>{
        const {path,label,icon:Icon}=NAV_BY_ID[id];
        return { id:'p-'+id,path,label,description:'Hospital operations',group:'Pages' as const,icon:<Icon size={16}/>,onSelect:go(path) };
      }),
      { id: 'p-dash', path: '/', label: 'Dashboard', description: 'Daily briefing and approvals', group: 'Pages', icon: <LayoutDashboard className="w-4 h-4 text-app-subtle" />, onSelect: go('/') },
      { id: 'p-patients', path: '/patients', label: 'Patients', description: 'Patient roster', group: 'Pages', icon: <Users className="w-4 h-4 text-app-subtle" />, onSelect: go('/patients') },
      { id: 'p-doctors', path: '/doctors', label: 'Doctors', description: 'Clinician directory', group: 'Pages', icon: <UserRound className="w-4 h-4 text-app-subtle" />, onSelect: go('/doctors') },
      { id: 'p-appts', path: '/appointments', label: 'Appointments', description: 'Calendar and booking', group: 'Pages', keywords: 'appointments calendar', icon: <Calendar className="w-4 h-4 text-app-subtle" />, onSelect: go('/appointments') },
      { id: 'p-journey', path: '/journey', label: 'Today', description: 'Arrivals, consults and the medical store', group: 'Pages', icon: <Route className="w-4 h-4 text-app-subtle" />, onSelect: go('/journey') },
      { id: 'p-staff', path: '/staff', label: 'Team', description: 'Who can sign in, and invites', group: 'Pages', icon: <UserCog className="w-4 h-4 text-app-subtle" />, onSelect: go('/staff') },
      { id: 'p-billing', path: '/billing', label: 'Billing', description: 'Invoices and payments', group: 'Pages', keywords: 'invoice finance revenue', icon: <CreditCard className="w-4 h-4 text-app-subtle" />, onSelect: go('/billing') },
      { id: 'p-pharmacy', path: '/pharmacy', label: 'Pharmacy', description: 'Medicine inventory', group: 'Pages', keywords: 'stock medicine drugs', icon: <Pill className="w-4 h-4 text-app-subtle" />, onSelect: go('/pharmacy') },
      { id: 'p-lab', path: '/laboratory', label: 'Laboratory', description: 'Lab orders and results', group: 'Pages', keywords: 'tests results', icon: <FlaskConical className="w-4 h-4 text-app-subtle" />, onSelect: go('/laboratory') },
      { id: 'p-approvals', path: '/approvals', label: 'Approvals', description: 'Drafted work waiting on you', group: 'Pages', icon: <Brain className="w-4 h-4 text-violet-400" />, onSelect: go('/approvals') },
      { id: 'p-settings', path: '/settings', label: 'Settings', description: 'Profile, theme, notifications', group: 'Pages', keywords: 'preferences theme appearance', icon: <SettingsIcon className="w-4 h-4 text-app-subtle" />, onSelect: go('/settings') },
    ];

    if(role.id==='admin')pages.push({id:'connections',path:'/settings',label:'EHR connections',description:'Built-in and external EHR settings',group:'Pages',icon:<SettingsIcon size={16}/>,onSelect:go('/settings?tab=connections')});
    const patientItems: CommandAction[] = patients.map(p => ({
      id: `patient-${p.id}`,
      patientId: p.id,
      path: '/patients',
      label: p.name,
      description: `${p.id} · ${ageLabel(p.age)} · ${p.status}`,
      group: 'Patients',
      keywords: `${p.id} ${p.phone} ${p.phone.replace(/\D/g, '')} ${p.email}`,
      icon: <Users className="w-4 h-4 text-cyan-400" />,
      onSelect: go(`/patients/${p.id}`),
    }));

    const doctorItems: CommandAction[] = doctors.map(d => ({
      id: `doctor-${d.id}`,
      path: '/doctors',
      label: d.name,
      description: `${d.specialty} · ${d.department}`,
      group: 'Doctors',
      keywords: `${d.id} ${d.specialty} ${d.department}`,
      icon: <UserRound className="w-4 h-4 text-indigo-400" />,
      onSelect: go(`/doctors/${d.id}`),
    }));

    const invoices: CommandAction[] = can('/billing') ? bills.map(bill => ({
      id: `invoice-${bill.id}`,
      path: '/billing',
      label: `Invoice ${bill.id}`,
      description: `${bill.patientName} · ${bill.date} · ${bill.status}`,
      group: 'Invoices',
      keywords: `bill ${bill.patientId}`,
      icon: <CreditCard className="w-4 h-4 text-app-muted" />,
      onSelect: go(`/billing?invoice=${encodeURIComponent(bill.id)}`),
    })) : [];

    return [...quickActions, ...pages, ...patientItems, ...doctorItems, ...invoices].filter(a => can(a.path));
  }, [go, can, patients, doctors, bills, isOpen,role.id]);

  const q = query.trim().toLowerCase();
  const filtered = React.useMemo(() => {
    if (!q) return actions.filter(a => a.group === 'Actions' || a.group === 'Pages');

    const terms = (/^[+()\d.\s-]+$/.test(q) && /\d/.test(q) ? q.replace(/\D/g, '') : q).split(/\s+/);
    const matches = (text: string) => terms.every(term => text.toLowerCase().includes(term));
    const results = actions.filter(a => matches(`${a.label} ${a.description} ${a.keywords ?? ''}`));

    // Only offer shortcuts when at least one term identifies a patient.
    const shortcuts: CommandAction[] = [];
    for (const patient of actions) {
      if (!patient.patientId) continue;
      const identity = `${patient.label} ${patient.keywords}`.toLowerCase();
      if (!terms.some(term => term.length >= 2 && identity.includes(term))) continue;
      const id = encodeURIComponent(patient.patientId);
      const profile = `/patients/${id}`;
      const options = [
        { label: 'Lab results', keywords: 'labs tests reports', path: profile, url: profile + '?tab=labs', icon: FlaskConical },
        { label: 'Medical history', keywords: 'timeline visits', path: profile, url: profile + '?tab=history', icon: Route },
        { label: 'Book appointment', keywords: 'schedule visit booking', path: '/appointments/new', url: '/appointments/new?patient=' + id, icon: Calendar },
        { label: 'Add record', keywords: 'new note', path: profile + '/records/new', url: profile + '/records/new', icon: Plus },
      ];
      for (const { label, keywords, path, url, icon: Icon } of options) {
        if (!internal && path.endsWith('/records/new')) continue;
        if (!can(path) || !matches(`${identity} ${label} ${keywords}`)) continue;
        shortcuts.push({
          id: url, label: `${label} · ${patient.label}`, description: patient.description,
          group: 'Patient actions', path, icon: <Icon className="w-4 h-4 text-app-muted" />, onSelect: go(url),
        });
      }
      if (shortcuts.length >= 12) break;
    }
    return [...results.slice(0, 30), ...shortcuts];
  }, [actions, q, can, go,internal]);

  // Ordered groups, preserving GROUP_ORDER, used for rendering headers.
  const grouped = React.useMemo(() => {
    const map = new Map<Group, CommandAction[]>();
    for (const action of filtered) {
      const list = map.get(action.group) ?? [];
      list.push(action);
      map.set(action.group, list);
    }
    return GROUP_ORDER.filter(g => map.has(g)).map(g => [g, map.get(g)!] as const);
  }, [filtered]);

  // Flat order matching what's rendered, so arrow keys track the visible list.
  const flat = React.useMemo(() => grouped.flatMap(([, items]) => items), [grouped]);

  // Each opening starts clean. Adjusted during render, not in an effect, so the
  // stale list never paints first (react.dev: "storing information from previous renders").
  const [wasOpen, setWasOpen] = React.useState(isOpen);
  if (isOpen !== wasOpen) {
    setWasOpen(isOpen);
    setQuery('');
    setActiveIndex(0);
  }

  React.useEffect(() => {
    if (!isOpen) return;
    const opener = document.activeElement;
    inputRef.current?.focus();
    return () => { if (opener instanceof HTMLElement) opener.focus({ preventScroll: true }); };
  }, [isOpen]);

  React.useEffect(() => {
    if (!isOpen) return;
    const handler = (event: KeyboardEvent) => {
      if (event.isComposing) return;
      if (event.key === 'Tab') {
        event.preventDefault();
        if (event.target === inputRef.current && closeRef.current?.offsetWidth) closeRef.current.focus();
        else inputRef.current?.focus();
      } else if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      } else if (event.target !== inputRef.current) {
        return;
      } else if (event.key === 'ArrowDown') {
        event.preventDefault();
        setActiveIndex(i => (flat.length === 0 ? 0 : (i + 1) % flat.length));
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        setActiveIndex(i => (flat.length === 0 ? 0 : (i - 1 + flat.length) % flat.length));
      } else if (event.key === 'Enter') {
        event.preventDefault();
        const action = flat[activeIndex];
        if (action) { action.onSelect(); onClose(); }
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [isOpen, onClose, flat, activeIndex]);

  // Keep the highlighted row inside the scroll viewport.
  React.useEffect(() => {
    listRef.current
      ?.querySelector<HTMLElement>(`[data-index="${activeIndex}"]`)
      ?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex, q, isOpen]);

  let renderIndex = -1;

  return (
    <div
      className={cn(
        'fixed inset-0 z-50 transition-colors duration-200 p-4',
        isOpen ? 'bg-black/60 pointer-events-auto' : 'bg-transparent pointer-events-none'
      )}
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        // Closed panels stay mounted (for the slide animation) but must not take
        // Tab focus or be read out while invisible.
        inert={!isOpen}
        aria-hidden={!isOpen || undefined}
        onClick={e => e.stopPropagation()}
        className={cn(
          'mx-auto mt-[10vh] w-full max-w-2xl rounded-3xl border glass-modal backdrop-blur-2xl p-4 shadow-lifted transition-all duration-200',
          isOpen ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-6'
        )}
      >
        <div className="flex items-center gap-3 border-b border-[var(--border)] pb-3">
          <div className="p-2 rounded-2xl bg-[var(--surface-2)]">
            <Search className="w-5 h-5 text-app-muted" />
          </div>
          <input
            ref={inputRef}
            value={query}
            onChange={e => { setQuery(e.target.value); setActiveIndex(0); }}
            placeholder="Search by name, ID or phone…"
            aria-label="Search patients, doctors, and actions"
            role="combobox"
            aria-expanded={isOpen}
            aria-controls={listId}
            aria-activedescendant={flat[activeIndex] ? `${listId}-${activeIndex}` : undefined}
            aria-autocomplete="list"
            className="flex-1 bg-transparent text-app placeholder:text-app-subtle text-lg focus:outline-none min-w-0"
          />
          <div className="hidden sm:flex items-center gap-1 text-xs text-app-subtle border border-[var(--border)] rounded-lg px-2 py-1 flex-shrink-0">
            <Command className="w-3 h-3" />K
          </div>
        </div>

        <div ref={listRef} id={listId} role="listbox" aria-label="Results" className="max-h-[55vh] overflow-y-auto mt-3 -mx-1 px-1">
          {flat.length === 0 ? (
            <div className="text-center py-10">
              <p className="text-app-muted">No results for “{query}”</p>
              <p className="text-app-subtle text-sm mt-1">Try a name, phone number, or record ID.</p>
            </div>
          ) : (
            grouped.map(([group, items]) => (
              <div key={group} className="mb-2 last:mb-0">
                <p className="px-3 pt-2 pb-1 text-xs uppercase tracking-wider font-semibold text-app-subtle">
                  {group}
                </p>
                {items.map(action => {
                  renderIndex += 1;
                  const index = renderIndex;
                  const isActive = index === activeIndex;
                  return (
                    <button
                      key={action.id}
                      id={`${listId}-${index}`}
                      tabIndex={-1}
                      data-index={index}
                      role="option"
                      aria-selected={isActive}
                      onMouseEnter={() => setActiveIndex(index)}
                      onClick={() => { action.onSelect(); onClose(); }}
                      className={cn(
                        'w-full text-left px-3 py-2.5 rounded-xl flex items-center gap-3 transition-colors',
                        isActive ? 'bg-primary/15' : 'hover:bg-[var(--surface-2)]'
                      )}
                    >
                      <div className="p-2 rounded-lg bg-[var(--surface-2)] flex-shrink-0">{action.icon}</div>
                      <div className="min-w-0 flex-1">
                        <p className="text-app font-medium truncate">{action.label}</p>
                        <p className="text-sm text-app-subtle truncate">{action.description}</p>
                      </div>
                      {isActive && <CornerDownLeft className="w-4 h-4 text-app-subtle flex-shrink-0" />}
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-4 pt-3 mt-1 border-t border-[var(--border)] text-xs text-app-subtle">
          <span className="hidden sm:flex items-center gap-1.5"><kbd className="px-1.5 py-0.5 rounded border border-[var(--border)]">↑↓</kbd> navigate</span>
          <span className="hidden sm:flex items-center gap-1.5"><kbd className="px-1.5 py-0.5 rounded border border-[var(--border)]">↵</kbd> open</span>
          <span className="hidden sm:flex items-center gap-1.5"><kbd className="px-1.5 py-0.5 rounded border border-[var(--border)]">esc</kbd> close</span>
          <button ref={closeRef} type="button" className="sm:hidden focus-ring text-app-muted font-semibold p-2" onClick={onClose}>Close</button>
          <span role="status" className="ml-auto flex items-center gap-1.5">
            <ArrowRight className="w-3 h-3" />
            {flat.length} result{flat.length === 1 ? '' : 's'}
          </span>
        </div>
      </div>
    </div>
  );
};
