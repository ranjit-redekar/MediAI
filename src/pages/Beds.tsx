import { useState } from 'react';
import { BedDouble, Plus } from 'lucide-react';
import { useOperations, type Bed } from '../context/operations';
import { usePatients } from '../context/PatientsContext';
import { useSession } from '../context/SessionContext';
import { GlassModal } from '../components/ui/GlassModal';
import { PageHeader } from '../components/ui/PageHeader';

const colors = {
  Available: 'bg-emerald-500/10 border-emerald-500/40',
  Occupied: 'bg-indigo-500/15 border-indigo-500/50',
  Cleaning: 'bg-amber-500/15 border-amber-500/40',
  Maintenance: 'bg-slate-500/15 border-slate-500/50',
};
export default function Beds() {
  const { beds, change, error, busy } = useOperations();
  const { patients, getPatient } = usePatients();
  const { role } = useSession();
  const edit = ['admin', 'nurse'].includes(role.id);
  const [selected, select] = useState<Bed>();
  const [filter, set] = useState('');
  const [name, label] = useState('');
  const [patient, assign] = useState('');
  const wards = [...new Set(beds.map((b) => b.label.split('/')[0].trim()))];
  const available = patients.filter((p) => !beds.some((b) => b.patient === p.id));
  const stale =
    selected?.version && !beds.some((b) => b.label === selected.label && b.version === selected.version);
  async function save(status: Bed['status']) {
    if (!selected || stale) return;
    if (
      await change(
        selected.version ? selected : { ...selected, label: name.trim() },
        status,
        status === 'Occupied' ? patient : undefined,
      )
    )
      select(undefined);
  }
  return (
    <div className="space-y-6">
      <PageHeader
        department="beds"
        title="Bed management"
        subtitle={beds.length + ' beds · ' + wards.length + ' wards'}
        actions={
          edit && (
            <button
              className="ops-pill flex gap-2"
              onClick={() => {
                label('');
                select({ label: '', version: 0, status: 'Available' });
              }}
            >
              <Plus size={18} />
              Add bed
            </button>
          )
        }
      />
      {error && <p role="alert">{error}</p>}
      <div className="flex gap-2 flex-wrap">
        {['', ...Object.keys(colors)].map((s) => (
          <button key={s} className="ops-pill" aria-pressed={s === filter} onClick={() => set(s)}>
            {s || 'All'} · {beds.filter((b) => !s || b.status === s).length}
          </button>
        ))}
      </div>
      {wards.map((w) => {
        const list = beds.filter(
          (b) => b.label.split('/')[0].trim() === w && (!filter || filter === b.status),
        );
        return (
          !!list.length && (
            <section key={w} className="glass-panel rounded-3xl border p-5 border-[var(--border)]">
              <h2 className="section-title mb-4">
                {w} · {list.length}
              </h2>
              <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3">
                {list.map((b) => (
                  <button
                    key={b.label}
                    className={
                      'rounded-2xl border p-4 text-left focus-ring transition-transform hover:-translate-y-1 ' +
                      colors[b.status]
                    }
                    onClick={() => {
                      assign('');
                      select(b);
                    }}
                  >
                    <BedDouble className="mb-4" />
                    <strong className="block break-words">{b.label}</strong>
                    <small>{b.status}</small>
                    {b.patient && (
                      <span className="block text-sm mt-1 truncate">{getPatient(b.patient)?.name}</span>
                    )}
                  </button>
                ))}
              </div>
            </section>
          )
        );
      })}
      {!beds.some((b) => !filter || b.status === filter) && !error && <p>No beds in this view.</p>}
      {selected && (
        <GlassModal
          isOpen
          title={selected.label || 'Add a bed'}
          description={selected.version ? selected.status : 'Use ward / bed number to group beds.'}
          onClose={() => select(undefined)}
        >
          <div className="flex flex-wrap gap-3">
            {error && <p role="alert">{error}</p>}
            {stale ? (
              <p>This bed changed. Close and select it again.</p>
            ) : !selected.version ? (
              <>
                <input
                  className="ops-input w-full"
                  aria-label="Bed label"
                  maxLength={40}
                  placeholder="North / 101"
                  value={name}
                  onChange={(e) => label(e.target.value)}
                />
                <button
                  className="ops-pill"
                  disabled={busy || !name.trim() || beds.some((b) => b.label === name.trim())}
                  onClick={() => save('Available')}
                >
                  Create bed
                </button>
              </>
            ) : selected.status === 'Available' ? (
              edit ? (
                <>
                  <select
                    className="ops-input w-full"
                    aria-label="Assign patient"
                    value={patient}
                    onChange={(e) => assign(e.target.value)}
                  >
                    <option value="">Select patient</option>
                    {available.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} · {p.id}
                      </option>
                    ))}
                  </select>
                  <button
                    className="ops-pill"
                    disabled={busy || !available.some((p) => p.id === patient)}
                    onClick={() => save('Occupied')}
                  >
                    Assign bed
                  </button>
                  <button className="ops-pill" disabled={busy} onClick={() => save('Maintenance')}>
                    Block for maintenance
                  </button>
                </>
              ) : (
                <p>Available for assignment</p>
              )
            ) : selected.status === 'Occupied' ? (
              <>
                <p className="w-full">
                  {getPatient(selected.patient ?? '')?.name} · {selected.patient}
                </p>
                {edit && (
                  <button disabled={busy} className="ops-pill" onClick={() => save('Cleaning')}>
                    Release for cleaning
                  </button>
                )}
              </>
            ) : edit ? (
              <button className="ops-pill" disabled={busy} onClick={() => save('Available')}>
                Mark available
              </button>
            ) : (
              <p>Currently unavailable</p>
            )}
          </div>
        </GlassModal>
      )}
    </div>
  );
}
