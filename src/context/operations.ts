import type { Appointment } from '../types';
import type { Slot } from '../lib/portalBooking';
import { createContext, useContext } from 'react';
export type Bed = {
  label: string;
  version: number;
  status: 'Available' | 'Occupied' | 'Cleaning' | 'Maintenance';
  patient?: string | null;
};
export type RequestRow = {
  booking: string;
  request: string;
  patient: string;
  original?: Pick<Appointment, 'doctorId' | 'date' | 'time' | 'type'>;
  replacement?: Slot;
};
export type Activity = { entity: string; key: string; actor: string; operation: string; occurred_at: string };
export type Operations = {
  beds: Bed[];
  requests: RequestRow[];
  audit: Activity[];
  family: {
    name: string;
    expires: string;
    appointments: { date: string; time: string; doctor: string }[] | null;
  }[];
};
export const OperationsContext = createContext<
  | (Operations & {
      error: string;
      busy: boolean;
      change: (bed: Bed, status: Bed['status'], person?: string) => Promise<boolean>;
      submitDemo: (visit?: Appointment, replacement?: Slot) => Promise<boolean>;
      applyDemo: (booking: string) => Promise<boolean>;
      request: (booking: string, choice: string) => Promise<boolean>;
    })
  | null
>(null);
export function useOperations() {
  const value = useContext(OperationsContext);
  if (!value) throw Error('Operations provider required');
  return value;
}
