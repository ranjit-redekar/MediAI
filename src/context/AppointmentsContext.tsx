import { createContext, useContext } from 'react';
import type { Appointment } from '../types';

export interface AppointmentsContextValue {
  appointments: Appointment[];
  getAppointment: (id: string) => Appointment | undefined;
  addAppointment: (data: Partial<Appointment>) => Appointment;
  updateAppointment: (id: string, data: Partial<Appointment>) => void;
  removeAppointment: (id: string) => void;
}

export const AppointmentsContext = createContext<AppointmentsContextValue | undefined>(undefined);

export const useAppointments = () => {
  const ctx = useContext(AppointmentsContext);
  if (!ctx) throw new Error('useAppointments must be used within AppointmentsProvider');
  return ctx;
};
