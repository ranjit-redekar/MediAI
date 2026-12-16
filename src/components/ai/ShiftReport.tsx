import { useState } from 'react';
import { Sparkles } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useSession } from '../../context/SessionContext';

export function ShiftReport({ stats }: { stats: { id: string; label: string; value: number }[] }) {
  const { workspaceId } = useSession();
  const [draft, set] = useState({ text: '', source: '' });
  const [busy, lock] = useState(false);
  const counts = Object.fromEntries(stats.map((s) => [s.id, s.value]));
  const source = JSON.stringify(counts);
  async function generate() {
    if (!supabase) return;
    lock(true);
    try {
      const { data, error } = await supabase.functions.invoke('shift-report', {
        body: { workspaceId, counts },
      });
      set({
        text: error || !data?.report ? 'Report unavailable. Review the counters above.' : data.report,
        source,
      });
    } finally {
      lock(false);
    }
  }
  return (
    <section className="briefing p-5 rounded-2xl">
      <h2 className="flex gap-2 items-center font-semibold mb-2">
        <Sparkles size={18} />
        Shift briefing
      </h2>
      <p className="text-sm">
        {stats
          .filter((m) => m.value)
          .map((m) => m.label + ' · ' + m.value)
          .join('　') || 'All counters are at zero.'}
      </p>
      {supabase && (
        <>
          <p className="text-xs my-3">
            Generate a draft using only the counters above with the configured AI service. Verify before use.
          </p>
          <button className="briefing-button briefing-secondary" disabled={busy} onClick={generate}>
            {busy ? 'Preparing…' : 'Generate AI handover'}
          </button>
          {draft.source === source && (
            <p role="status" className="whitespace-pre-line mt-4">
              {draft.text}
            </p>
          )}
        </>
      )}
    </section>
  );
}
