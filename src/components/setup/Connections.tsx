import { ConnectorCatalog } from './ConnectorCatalog';
import { useState } from 'react';
import { ExternalLink, FileHeart, Plug, Save, ShieldCheck } from 'lucide-react';
import { useConnections } from '../../context/ConnectionsContext';
import { useSession } from '../../context/SessionContext';
import { useToast } from '../../context/ToastContext';
import { ehrLink, validateConnections } from '../../data/connections';
import { GlassCard } from '../ui/GlassCard';
import { GlassInput } from '../ui/GlassInput';
import { GlassButton } from '../ui/GlassButton';

export function ExternalEhr() {
  const { config, ready } = useConnections();
  const { role } = useSession();
  const url = ready && config.external && role.shell === 'admin' && ehrLink(config.url);
  if (!url) return null;
  return (
    <a
      href={url}
      rel="noopener noreferrer"
      target="_blank"
      title={'Open ' + new URL(url).host + ' in a new tab'}
      className="inline-flex gap-1.5 items-center text-sm font-semibold text-indigo-300 focus-ring rounded"
    >
      <ExternalLink size={16} />
      Open external EHR
    </a>
  );
}

export function Connections() {
  const { role } = useSession();
  const { ready, error, retry, config } = useConnections();
  if (role.id !== 'admin') return null;
  if (error)
    return (
      <GlassCard>
        <p role="alert">{error}</p>
        <button className="ops-pill mt-3" onClick={retry}>
          Retry
        </button>
      </GlassCard>
    );
  if (!ready) return <p role="status">Loading EHR settings…</p>;
  return <Editor key={config.version} />;
}

function Editor() {
  const { workspace, isDemo } = useSession();
  const { config, save } = useConnections();
  const { toast } = useToast();
  const [draft, set] = useState(config);
  const [busy, lock] = useState(false);
  const [error, warn] = useState('');
  const invalid = validateConnections(draft);
  const changed =
    draft.internal !== config.internal || draft.external !== config.external || draft.url !== config.url;
  const options = [
    {
      id: 'internal',
      title: 'Built-in EHR',
      icon: FileHeart,
      description:
        'Add medical records and file signed visit notes in MediAI. When off, existing history stays readable. Scheduling, active consultations and lab review continue.',
    },
    {
      id: 'external',
      title: 'External EHR',
      icon: Plug,
      description:
        'Manage CareConnect profiles and optionally show a sign-in link on patient profiles. Turning this off leaves existing CareConnect selections in place.',
    },
  ] as const;
  return (
    <GlassCard>
      <form
        data-ehr-unsaved={changed || busy}
        className="space-y-5"
        onSubmit={async (e) => {
          e.preventDefault();
          if (invalid || busy || !changed) return;
          lock(true);
          warn('');
          try {
            const problem = await save(draft);
            if (problem) warn(problem);
            else toast('EHR connections saved', { description: workspace.name });
          } finally {
            lock(false);
          }
        }}
      >
        <div>
          <h2 className="text-xl font-bold tracking-tight">EHR connections</h2>
          <p className="text-sm mt-1 text-app-muted">
            {workspace.name} · {isDemo ? 'Demo settings on this browser' : 'Applies to the whole hospital'}
          </p>
        </div>
        {options.map(({ id, title, icon: Icon, description }) => (
          <fieldset
            key={id}
            disabled={busy}
            className={
              'min-w-0 rounded-2xl border p-4 sm:p-5 transition-colors ' +
              (draft[id] ? 'border-primary/35 bg-primary/5' : 'border-line')
            }
          >
            <div className="flex gap-3 items-center">
              <span className="p-2.5 rounded-xl bg-primary/10 text-indigo-300">
                <Icon size={21} />
              </span>
              <h3 className="font-semibold flex-1">{title}</h3>
              <span className="text-xs text-app-muted">{draft[id] ? 'On' : 'Off'}</span>
              <button
                type="button"
                role="switch"
                aria-checked={draft[id]}
                aria-label={title}
                aria-describedby={'help-' + id}
                onClick={() => {
                  warn('');
                  set({ ...draft, [id]: !draft[id] });
                }}
                className="rounded-full w-12 p-1 bg-slate-500 aria-checked:bg-indigo-600 focus-ring transition-colors"
              >
                <span
                  className={
                    'block size-5 rounded-full bg-white shadow-sm transition-transform ' +
                    (draft[id] ? 'translate-x-5' : '')
                  }
                />
              </button>
            </div>
            <p id={'help-' + id} className="text-sm mt-3 leading-6 text-app-muted">
              {description}
            </p>
            {id === 'external' && (draft.external || draft.url) && (
              <div className="mt-4">
                <GlassInput
                  label="Staff sign-in address (optional)"
                  type="url"
                  placeholder="https://ehr.example.org/login"
                  value={draft.url}
                  maxLength={500}
                  error={invalid ?? undefined}
                  onChange={(e) => {
                    warn('');
                    set({ ...draft, url: e.target.value });
                  }}
                />
                <p className="text-xs mt-2 text-app-muted">
                  Use only the hospital’s public sign-in URL. Leave out tokens and patient information.
                </p>
              </div>
            )}
          </fieldset>
        ))}
        {!draft.internal && !draft.external && (
          <p className="text-sm text-amber-300">
            Both options are off. Staff will have read-only access to existing medical history.
          </p>
        )}
        <p className="text-xs text-app-muted flex items-center gap-2">
          <ShieldCheck size={16} />
          Only hospital administrators can change connections.
        </p>
        {error && <p role="alert">{error}</p>}
        <div className="flex items-center flex-wrap gap-3">
          {!changed && <ExternalEhr />}
          <div className="ml-auto flex gap-2">
            <GlassButton
              type="button"
              variant="ghost"
              disabled={busy || !changed}
              onClick={() => {
                set(config);
                warn('');
              }}
            >
              Discard
            </GlassButton>
            <GlassButton type="submit" variant="primary" disabled={busy || !!invalid || !changed}>
              <Save size={16} />
              {busy ? 'Saving…' : 'Save connections'}
            </GlassButton>
          </div>
        </div>
      </form>
      <div className="mt-6 pt-6 border-t border-line">
        <ConnectorCatalog unsaved={changed || busy} />
      </div>
    </GlassCard>
  );
}
