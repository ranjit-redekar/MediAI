import { NavLink } from 'react-router-dom';
import { useSession } from '../../context/SessionContext';
import { NAV_BY_ID } from '../../data/navigation';
export function MobileNav() {
  const { role, canSeeNav } = useSession();
  const ids = [...new Set(['dashboard', role.home.slice(1), 'queue', 'patients', 'command'])]
    .filter(canSeeNav)
    .slice(0, 4);
  return (
    <nav
      aria-label="Mobile shortcuts"
      className="fixed bottom-0 inset-x-0 z-20 flex sm:hidden glass-panel border-t border-[var(--border)] pr-16 pb-[env(safe-area-inset-bottom)]"
    >
      {ids.map((id) => {
        const { icon: Icon, path, label } = NAV_BY_ID[id];
        return (
          <NavLink
            key={id}
            to={path}
            className="flex flex-col items-center py-3 flex-1 min-w-0 text-[11px] gap-1 text-app-muted aria-[current=page]:text-primary focus-ring"
          >
            <Icon size={18} />
            <span className="max-w-full truncate">
              {id === 'dashboard' ? 'Home' : id === 'queue' ? 'Queue' : id === 'command' ? 'Hub' : label}
            </span>
          </NavLink>
        );
      })}
    </nav>
  );
}
