import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, ChevronRight, Network, RefreshCw, Search } from 'lucide-react';
import { useSession } from '../../context/SessionContext';
import { useConnections } from '../../context/ConnectionsContext';
import { supabase } from '../../lib/supabase';
import { catalog, type Command, type Profile } from '../../../supabase/functions/_shared/careconnect.ts';
import { GlassModal } from '../ui/GlassModal';
import { GlassButton } from '../ui/GlassButton';
import { cn } from '../../utils/cn';

const examples = ['Epic', 'AdvancedMD (AMD)', 'Pure Psych'].map((label, i): Profile => ({
  label,
  provider: ['epic', 'amd', 'pure-psych'][i],
  profileId: 'preview-' + i,
  providerName: 'CareConnect preview',
  environment: 'sandbox',
  revision: '0'.repeat(64),
  state: 'available',
}));
const status = {
  available: 'Available',
  configured: 'Selected',
  disabled: 'Disabled',
  changed: 'Review changes',
};
const colors = [
  'bg-rose-500/15 text-rose-400',
  'bg-sky-500/15 text-sky-400',
  'bg-violet-500/15 text-violet-400',
  'bg-teal-500/15 text-teal-400',
];
function sampleSelection(key: string) {
  try {
    const selected = JSON.parse(localStorage.getItem(key) ?? '[]');
    if (Array.isArray(selected))
      return examples.map((p) =>
        selected.includes(p.profileId) ? { ...p, state: 'configured' as const } : p,
      );
  } catch {
    /* use defaults */
  }
  return examples;
}

export function ConnectorCatalog({ unsaved }: { unsaved: boolean }) {
  const { isDemo, workspaceId, workspace } = useSession();
  const { config } = useConnections();
  const key = 'mediai-careconnect-' + workspace.slug;
  const [profiles, set] = useState<Profile[]>(() => (isDemo ? sampleSelection(key) : []));
  const [busy, lock] = useState(!isDemo);
  const [notice, notify] = useState('');
  const [unbound, mark] = useState(false);
  const [query, search] = useState('');
  const [selectedOnly, filter] = useState(false);
  const [pending, confirm] = useState<Profile>();
  const [result, report] = useState<{ id: string; compatible: boolean }>();
  const [error, warn] = useState('');
  const run = useCallback(
    async (command: Command) => {
      const db = supabase;
      if (!db || !workspaceId) return;
      lock(true);
      warn('');
      notify('');
      report(undefined);
      try {
        const { data, error } = await db.functions.invoke('careconnect', { body: { workspaceId, command } });
        if (error || !data) throw Error();
        const rows = catalog(data.profiles);
        set(rows);
        mark(!!data.unbound);
        if (data.stale) notify('The profile changed. Review the latest details before continuing.');
        else if (command.action === 'check' && typeof data.compatible === 'boolean')
          report({ id: command.profileId, compatible: data.compatible });
        else if (command.action !== 'list' && !data.unbound) notify('CareConnect selections refreshed.');
      } catch {
        set([]);
        warn('Could not load CareConnect. Refresh to verify selections or check the clinic configuration.');
      } finally {
        lock(false);
      }
    },
    [workspaceId],
  );
  useEffect(() => {
    if (isDemo) return;
    const start = setTimeout(() => void run({ action: 'list' }), 0);
    return () => clearTimeout(start);
  }, [isDemo, run]);
  const preview = isDemo || !profiles.length;
  const rows = preview && !isDemo ? examples : profiles;
  const visible = rows.filter(
    (p) =>
      (!selectedOnly || p.state === 'configured') &&
      [p.label, p.providerName, p.provider].join(' ').toLowerCase().includes(query.trim().toLowerCase()),
  );
  const count = profiles.filter((p) => p.state === 'configured').length;
  function change(p: Profile) {
    confirm(undefined);
    const selected = p.state !== 'configured';
    if (isDemo) {
      const next = profiles.map((row): Profile =>
        row.profileId === p.profileId ? { ...row, state: selected ? 'configured' : 'disabled' } : row,
      );
      set(next);
      try {
        localStorage.setItem(
          key,
          JSON.stringify(next.filter((r) => r.state === 'configured').map((r) => r.profileId)),
        );
        notify('Demo selection saved in this browser.');
      } catch {
        notify('Demo selection saved for this session only.');
      }
      return;
    }
    void run({ action: selected ? 'select' : 'disable', profileId: p.profileId, revision: p.revision });
  }
  return (
    <section aria-label="CareConnect connectors" className="space-y-4">
      <div className="flex items-start gap-3">
        <span className="p-2.5 rounded-xl text-teal-400 bg-teal-500/10">
          <Network size={22} />
        </span>
        <div className="flex-1">
          <h3 className="font-semibold">CareConnect connectors</h3>
          <p className="text-xs mt-1 text-app-muted">
            {count} selected · {isDemo ? 'Demo catalog' : 'Clinic catalog'}
          </p>
        </div>
        {!isDemo && (
          <button
            type="button"
            aria-label="Refresh CareConnect catalog"
            disabled={busy}
            className="ops-pill"
            onClick={() => run({ action: 'list' })}
          >
            <RefreshCw size={16} className={busy ? 'animate-spin' : ''} />
          </button>
        )}
      </div>
      <p className="text-sm text-app-muted">
        {isDemo
          ? 'Try selecting multiple sample providers. These choices stay in the demo.'
          : unbound
            ? 'No CareConnect clinic is linked to this administrator.'
            : !profiles.length && !busy && !error
              ? 'No approved profiles for this clinic. The examples below are previews.'
              : 'CareConnect supplies the approved profiles for this clinic.'}{' '}
        Selections do not transfer patient records.
      </p>
      {(!config.external || unsaved) && (
        <p className="rounded-xl p-3 text-xs text-app-muted bg-[var(--surface-2)]">
          {unsaved
            ? 'Save or discard your settings before changing profiles.'
            : 'Turn on External EHR and save to select profiles. Turning it off preserves clinic selections.'}
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-rose-400">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="text-sm text-app-muted">
          {notice}
        </p>
      )}
      <div className="flex gap-2 items-center flex-wrap">
        <label className="ops-input flex gap-2 items-center flex-1 min-w-[140px]">
          <Search size={16} />
          <input
            className="min-w-0 w-full bg-transparent focus-ring"
            type="search"
            aria-label="Search EHR connectors"
            placeholder="Search connectors"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <button
          type="button"
          className="ops-pill"
          aria-pressed={selectedOnly}
          onClick={() => filter(!selectedOnly)}
        >
          Selected ({count})
        </button>
      </div>
      {busy && !profiles.length ? (
        <p role="status">Loading clinic profiles…</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {visible.map((p) => {
            const selected = p.state === 'configured';
            const disabled = busy || unsaved || (!isDemo && preview);
            return (
              <article
                key={p.profileId}
                className={cn(
                  'rounded-2xl border p-4 flex flex-col gap-3 transition-colors min-w-0',
                  selected ? 'border-teal-500/50 bg-teal-500/5' : 'border-line bg-[var(--surface-1)]',
                )}
              >
                <div className="flex gap-2 justify-between items-center flex-wrap">
                  <span
                    aria-hidden="true"
                    className={cn(
                      'size-10 grid place-items-center rounded-xl font-bold tracking-tight',
                      colors[rows.indexOf(p) % colors.length],
                    )}
                  >
                    {p.label
                      .split(' ')
                      .slice(0, 2)
                      .map((w) => w[0])
                      .join('')
                      .toUpperCase()}
                  </span>
                  <span
                    className={cn(
                      'text-xs font-medium flex items-center gap-1',
                      selected ? 'text-teal-400' : 'text-app-muted',
                    )}
                  >
                    {selected && <CheckCircle2 size={14} />}
                    {preview && !isDemo ? 'Preview' : status[p.state]}
                  </span>
                </div>
                <div className="flex-1 break-words">
                  <h4 className="font-semibold">{p.label}</h4>
                  <p className="text-xs mt-1 text-app-muted">
                    {preview ? 'Example provider' : p.providerName + ' · ' + p.environment}
                  </p>
                </div>
                {result?.id === p.profileId && (
                  <p role="status" className="text-xs">
                    {result.compatible
                      ? 'Metadata compatible. Patient access unverified.'
                      : 'Compatibility could not be confirmed.'}
                  </p>
                )}
                <div className="flex gap-2 items-center flex-wrap">
                  <button
                    type="button"
                    className="ops-pill flex items-center gap-1"
                    disabled={disabled || (!config.external && !selected)}
                    onClick={() => confirm(p)}
                  >
                    {selected ? 'Disable' : p.state === 'changed' ? 'Review' : 'Select'}
                    <ChevronRight size={14} />
                  </button>
                  {selected && !preview && (
                    <button
                      type="button"
                      disabled={disabled || !config.external}
                      className="ops-pill"
                      onClick={() => run({ action: 'check', profileId: p.profileId, revision: p.revision })}
                    >
                      Check metadata
                    </button>
                  )}
                </div>
              </article>
            );
          })}
          {!visible.length && <p className="text-sm text-app-muted">No matching profiles.</p>}
        </div>
      )}
      {pending && (
        <GlassModal
          isOpen
          title={(pending.state === 'configured' ? 'Disable ' : 'Select ') + pending.label + '?'}
          onClose={() => confirm(undefined)}
          description={isDemo ? 'Demo only' : pending.providerName + ' · ' + pending.environment}
        >
          <p className="text-sm text-app-muted">
            {isDemo
              ? 'This updates the example selection on this device.'
              : 'This changes the selection for all applications using this CareConnect clinic. No clinical data will be synchronized.'}
          </p>
          <div className="flex gap-2 justify-end mt-5">
            <GlassButton type="button" onClick={() => confirm(undefined)}>
              Cancel
            </GlassButton>
            <GlassButton
              type="button"
              variant="primary"
              disabled={busy || unsaved || (!config.external && pending.state !== 'configured')}
              onClick={() => change(pending)}
            >
              Confirm {pending.state === 'configured' ? 'disable' : 'selection'}
            </GlassButton>
          </div>
        </GlassModal>
      )}
    </section>
  );
}
