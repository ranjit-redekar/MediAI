import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUp, ArrowDown, GripVertical, SlidersHorizontal } from 'lucide-react';
import { useSession } from '../../context/SessionContext';
import { NAV_BY_ID } from '../../data/navigation';
const keys = ['Metrics', 'Approvals', 'Schedule', 'Shortcuts'];
type Preferences = { order: string[]; hidden: string[] };
const initial = { order: keys, hidden: [] };
function read(key: string): Preferences {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? 'null');
    if (
      Array.isArray(saved?.order) &&
      saved.order.length === keys.length &&
      keys.every((k) => saved.order.includes(k)) &&
      Array.isArray(saved.hidden)
    )
      return saved;
  } catch {
    /* Private browsing */
  }
  return initial;
}
export function Widgets({ items }: { items: Record<string, ReactNode> }) {
  const { role, workspaceId, accountId, canSeeNav } = useSession();
  const key = 'widgets-' + (workspaceId ?? 'demo') + '-' + role.id + '-' + (accountId ?? 'demo');
  const [prefs, set] = useState(() => read(key));
  const [edit, toggle] = useState(false);
  const order = prefs.order.filter((k) => k === 'Shortcuts' || items[k]);
  function save(next: Preferences) {
    set(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      /* Session only */
    }
  }
  function move(k: string, to: string) {
    if (!to || !order.includes(k) || k === to) return;
    const next = prefs.order.filter((n) => n !== k);
    next.splice(prefs.order.indexOf(to), 0, k);
    save({ ...prefs, order: next });
  }
  return (
    <section className="space-y-4">
      <div className="flex justify-between items-center">
        <h2 className="section-title">My workspace</h2>
        <button
          className="ops-pill flex items-center gap-2"
          aria-expanded={edit}
          onClick={() => toggle(!edit)}
        >
          <SlidersHorizontal size={15} />
          {edit ? 'Done' : 'Customize'}
        </button>
      </div>
      {edit && (
        <div className="glass-panel rounded-2xl px-4 pb-3">
          {order.map((k, i) => (
            <div
              key={k}
              draggable
              onDragStart={(e) => e.dataTransfer.setData('text/plain', k)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                move(e.dataTransfer.getData('text/plain'), k);
              }}
              className="ops-row"
            >
              <GripVertical className="cursor-grab" size={18} />
              <label className="flex-1">
                <input
                  type="checkbox"
                  className="mr-2"
                  checked={!prefs.hidden.includes(k)}
                  onChange={(e) =>
                    save({
                      ...prefs,
                      hidden: e.target.checked ? prefs.hidden.filter((x) => x !== k) : [...prefs.hidden, k],
                    })
                  }
                />
                {k}
              </label>
              <button
                className="ops-pill"
                disabled={!i}
                aria-label={'Move ' + k + ' up'}
                onClick={() => move(k, order[i - 1])}
              >
                <ArrowUp size={16} />
              </button>
              <button
                className="ops-pill"
                disabled={i === order.length - 1}
                aria-label={'Move ' + k + ' down'}
                onClick={() => move(k, order[i + 1])}
              >
                <ArrowDown size={16} />
              </button>
            </div>
          ))}
          <button className="ops-pill mt-3" onClick={() => save(initial)}>
            Restore defaults
          </button>
        </div>
      )}
      <div className="grid lg:grid-cols-2 gap-5 items-start">
        {order
          .filter((k) => !prefs.hidden.includes(k))
          .map((k) => (
            <div
              key={k}
              className={
                ['Metrics', 'Shortcuts'].includes(k) ||
                order.filter((x) => ['Schedule', 'Approvals'].includes(x) && !prefs.hidden.includes(x))
                  .length < 2
                  ? 'lg:col-span-2 min-w-0'
                  : 'min-w-0'
              }
            >
              {k !== 'Shortcuts' ? (
                items[k]
              ) : (
                <div className="flex gap-2 flex-wrap">
                  {['command', 'queue', 'beds', 'analytics', 'pharmacy', 'laboratory']
                    .filter(canSeeNav)
                    .map((id) => {
                      const { icon: Icon, label, path } = NAV_BY_ID[id];
                      return (
                        <Link key={id} to={path} className="ops-pill inline-flex items-center gap-2">
                          <Icon size={16} className="text-primary" />
                          {label}
                        </Link>
                      );
                    })}
                </div>
              )}
            </div>
          ))}
      </div>
    </section>
  );
}
