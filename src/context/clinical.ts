import { createContext, useCallback, useContext, useState, useSyncExternalStore } from 'react';
import { ClinicalStore, type Collections } from '../lib/clinicalStore';
import { isDemo } from '../lib/supabase';

export const StoreContext = createContext<ClinicalStore | null>(null);

export function useClinicalStore() {
  const store = useContext(StoreContext);
  if (!store) throw new Error('ClinicalProviders is required');
  return store;
}

export function useClinicalState() {
  const store = useClinicalStore();
  return useSyncExternalStore(store.subscribe, store.read, store.read);
}

export function useClinicalList<K extends keyof Collections>(entity: K, seed: Collections[K]) {
  const [demo, setDemo] = useState(seed);
  const store = useClinicalStore();
  const state = useClinicalState();
  const update = useCallback((fn: (rows: Collections[K]) => Collections[K]) => {
    if (isDemo) setDemo(fn);
    else store.update(entity, fn);
  }, [entity, store]);
  return [isDemo ? demo : state.data[entity], update] as const;
}

export function newId(prefix: string, sample: string) {
  return isDemo ? sample : prefix + crypto.randomUUID();
}
