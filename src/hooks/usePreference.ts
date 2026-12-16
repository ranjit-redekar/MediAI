import { useState } from 'react';
import { useSession } from '../context/SessionContext';

// Only non-clinical layout and threshold preferences belong in this store.
export function usePreference(name: string, fallback: number, options: number[]) {
  const { role, workspaceId, accountId } = useSession();
  const key = ['preferences', workspaceId ?? 'demo', role.id, accountId ?? 'demo', name].join('.');
  const [value, set] = useState(() => {
    try {
      const stored = localStorage.getItem(key);
      return stored !== null && options.includes(+stored) ? +stored : fallback;
    } catch {
      return fallback;
    }
  });
  return [
    value,
    (next: number) => {
      if (!options.includes(next)) return;
      set(next);
      try {
        localStorage.setItem(key, String(next));
      } catch {
        /* Memory only */
      }
    },
  ] as const;
}
