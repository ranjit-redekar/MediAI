import { createContext, useContext } from 'react';
import type { LabTest } from '../types';

export interface NewLabOrder {
  patientId: string;
  patientName: string;
  testName: string;
  doctorId: string;
  doctorName: string;
  collectOn: string;
  priority?: LabTest['priority'];
}

export interface LabContextValue {
  tests: LabTest[];
  addOrder: (order: NewLabOrder) => LabTest;
  /** Withdraws an order — only while nothing has been done with it. */
  cancelOrder: (id: string) => void;
  /** Sample taken: the order moves from Pending to In Progress. */
  collect: (id: string) => void;
  /** Values in, flags computed from the catalogue ranges, order complete. */
  enterResults: (id: string, values: Record<string, number>) => void;
  /** The critical value was read back to the ordering clinician. */
  markCalled: (id: string, by: string) => void;
  /** A clinician signed the result off: the patient sees it, with this note. */
  release: (id: string, note: string) => void;
  /** Undo of a release: back to awaiting review. */
  withhold: (id: string) => void;
}

export const LabContext = createContext<LabContextValue | undefined>(undefined);

export const useLab = () => {
  const ctx = useContext(LabContext);
  if (!ctx) throw new Error('useLab must be used within a LabProvider');
  return ctx;
};
