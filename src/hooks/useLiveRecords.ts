import { useEffect } from 'react';
import { supabase } from '../lib/supabase';
import type { ClinicalStore } from '../lib/clinicalStore';

export function useLiveRecords(store: ClinicalStore, hospital: string, staff: boolean) {
  useEffect(() => {
    const db = supabase;
    if (!db || !hospital || typeof document === 'undefined') return;
    let timer: number | undefined;
    let stopped = false;
    let busy = false;
    const refresh = () => {
      if (stopped || document.hidden || timer !== undefined) return;
      timer = window.setTimeout(async () => {
        timer = undefined;
        if (busy) return refresh();
        // Keep the original snapshot while a form is open, so the database
        // can reject a stale edit using the actual version the user saw.
        if (
          store.read().loaded &&
          (document.querySelector('main form, [role="dialog"] form') ||
            document.activeElement?.matches('textarea, [contenteditable="true"]'))
        )
          return;
        busy = true;
        try {
          await store.sync();
        } finally {
          busy = false;
        }
      }, 400);
    };
    const channel = staff
      ? db
          .channel('workspace-' + hospital)
          .on(
            'postgres_changes',
            {
              event: '*',
              schema: 'public',
              table: 'workspace_updates',
              filter: 'workspace_id=eq.' + hospital,
            },
            refresh,
          )
          .subscribe((status) => {
            if (status === 'SUBSCRIBED') refresh();
          })
      : null;
    const poll = window.setInterval(refresh, 60000);
    window.addEventListener('online', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      stopped = true;
      clearInterval(poll);
      clearTimeout(timer);
      window.removeEventListener('online', refresh);
      document.removeEventListener('visibilitychange', refresh);
      if (channel) void db.removeChannel(channel);
    };
  }, [store, hospital, staff]);
}
