import { useState } from 'react';
import { CheckCheck } from 'lucide-react';
import { useAIActions } from '../../context/AIActionsContext';
import { GlassButton } from '../ui/GlassButton';
import { GlassModal } from '../ui/GlassModal';

export function BatchReview() {
  const { batchApprovable, approveAllSafe } = useAIActions();
  const [snapshot, setSnapshot] = useState<string>();
  const [busy, setBusy] = useState(false);
  const count = batchApprovable.length;
  if (!count) return null;

  // A refresh must never silently add or replace work in a reviewed batch.
  const current = JSON.stringify(batchApprovable);
  const changed = snapshot !== current;
  const close = () => setSnapshot(undefined);
  const confirm = async () => {
    if (busy || changed) return;
    setBusy(true);
    try {
      await approveAllSafe();
      close();
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <GlassButton variant="outline" size="sm" disabled={busy} onClick={() => setSnapshot(current)}>
        <CheckCheck className="w-4 h-4" /> Review batch ({count})
      </GlassButton>
      <GlassModal
        isOpen={snapshot !== undefined}
        onClose={close}
        title="Review batch"
        description="Only the drafts listed here will be approved. Items requiring individual review are excluded."
        footer={
          <>
            <GlassButton variant="ghost" onClick={close}>Close</GlassButton>
            {changed && !busy ? (
              <GlassButton onClick={() => setSnapshot(current)}>Review updated list</GlassButton>
            ) : (
              <GlassButton variant="primary" disabled={busy} onClick={confirm}>
                {busy ? 'Approving…' : `Approve ${count} ${count === 1 ? 'draft' : 'drafts'}`}
              </GlassButton>
            )}
          </>
        }
      >
        {changed && !busy && <p role="alert" className="mb-3 text-sm font-semibold text-app">The queue changed. Review the updated list before approving.</p>}
        <ol className="divide-y divide-[var(--border)] text-sm text-app break-words">
          {batchApprovable.map(action => (
            <li key={action.id} className="py-3">
              <p className="font-semibold">{action.patientName} · {action.label}</p>
              <p className="mt-1 text-app-muted">{action.detail}</p>
            </li>
          ))}
        </ol>
      </GlassModal>
    </>
  );
}
