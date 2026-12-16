import { supabase } from './supabase';
import type { Appointment, Bill, Doctor, LabTest, Medicine, Patient } from '../types';
import type { Visit } from '../types/journey';

export interface Collections {
  patients: Patient[];
  doctors: Doctor[];
  appointments: Appointment[];
  medicines: Medicine[];
  visits: Visit[];
  bills: Bill[];
  labs: LabTest[];
}
type Entity = keyof Collections;
interface Row { id: string }
type Change = { entity: Entity; prior?: Row; item?: Row };
const empty = (): Collections => ({
  patients: [], doctors: [], appointments: [], medicines: [], visits: [], bills: [], labs: [],
});

// A workspace owns one write queue. Changes from the same event (for example
// registration plus check-in) commit together. A failed batch invalidates
// dependent optimistic edits and reloads the server copy.
export class ClinicalStore {
  private snapshot = { data: empty() as Collections & { today?: string }, saving: false, loaded: false, error: '', revision: 0 };
  private listeners = new Set<() => void>();
  private pending: Change[] = [];
  private task?: Promise<boolean>;
  private generation = 0;
  private readonly hospital: string;
  private readonly warn: (message: string) => void;
  constructor(hospital: string, warn: (message: string) => void) {
    this.hospital = hospital;
    this.warn = warn;
  }

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  };
  read = () => this.snapshot;
  private publish(next: Partial<typeof this.snapshot>) {
    this.snapshot = { ...this.snapshot, ...next };
    this.listeners.forEach(fn => fn());
  }

  private fetch = async (revision: number, background = false) => {
    if (!supabase || !this.hospital) return;
    const token = ++this.generation;
    const { data, error } = await supabase.rpc('clinical_snapshot', { hospital: this.hospital });
    if (token !== this.generation) return;
    if (background && this.snapshot.loaded && error && (!error.code || error.code.startsWith('5'))) {
      this.publish({ error: 'Sync interrupted. Showing the last snapshot. Reconnecting…' });
      return;
    }
    if (error || !data) {
      this.publish({ data: empty(), error: 'Clinical data unavailable. Refresh to retry.', loaded: false, saving: false });
      this.warn(error?.message ?? 'Could not load records.');
      return;
    }
    this.publish({ data: { ...empty(), ...data }, loaded: true, error: '', saving: false, revision });
  };

  sync = async () => {
    if (this.task) await this.task;
    if (!this.task) await this.fetch(this.snapshot.revision + 1, true);
  };

  refresh = async () => {
    if (this.task) await this.task;
    if (!this.task) await this.fetch(this.snapshot.revision);
  };
  flush = () => this.task ?? Promise.resolve(!supabase || (this.snapshot.loaded && (typeof navigator === 'undefined' || navigator.onLine !== false)));

  update = <K extends Entity>(entity: K, change: (rows: Collections[K]) => Collections[K]) => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) { this.warn('Offline. Reconnect before saving.'); return; }
    if (!this.snapshot.loaded) { this.warn('Wait for records to load before editing.'); return; }
    const previous = this.snapshot.data[entity];
    const rows = change(previous);
    const before = new Map<string, Row>(previous.map(row => [row.id, row]));
    const edits: Change[] = [];
    for (const item of rows) {
      const prior = before.get(item.id);
      if (prior !== item) edits.push({ entity, prior, item });
      before.delete(item.id);
    }
    for (const prior of before.values()) edits.push({ entity, prior });
    if (!edits.length) return;
    this.generation++;
    this.pending.push(...edits);
    this.publish({ data: { ...this.snapshot.data, [entity]: rows }, saving: true });
    this.task ??= Promise.resolve().then(this.drain).finally(() => { this.task = undefined; });
  };

  private drain = async (): Promise<boolean> => {
    try {
      while (this.pending.length) {
        const changes = this.pending.splice(0);
        const { error } = await supabase!.rpc('save_clinical', { hospital: this.hospital, changes });
        if (error) throw error;
        if (!this.pending.length) await this.fetch(this.snapshot.revision + 1);
      }
      return true;
    } catch (error) {
      this.pending = [];
      this.publish({ data: empty(), loaded: false, saving: false });
      this.warn((error as Error).message || 'Unable to save changes.');
      await this.fetch(this.snapshot.revision + 1);
      return false;
    }
  };
}
