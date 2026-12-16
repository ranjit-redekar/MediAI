import { useClinicalList, newId } from './clinical';
import React, { useCallback, useMemo, useRef } from 'react';
import type { Appointment } from '../types';
import { appointments as seed } from '../data/appointments';
import { AppointmentsContext, type AppointmentsContextValue } from './AppointmentsContext';

export const AppointmentsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [appointments, setAppointments] = useClinicalList('appointments', seed);

  const lastId = useRef(Math.max(0, ...seed.map(a => Number(a.id.slice(1)) || 0)));

  const getAppointment = useCallback((id: string) => appointments.find(a => a.id === id), [appointments]);

  const addAppointment = useCallback((data: Partial<Appointment>) => {
    // The id is assigned before the state update so callers get it back (it used
    // to be set inside the updater, which runs later), and it counts on from the
    // highest id in use: `length + 1` collided with ids like A106 in a gapped list.
    const appointment = { ...data, id: newId('A-', `A${String(++lastId.current).padStart(3, '0')}`) } as Appointment;
    setAppointments(prev => [...prev, appointment]);
    return appointment;
  }, [setAppointments]);

  const updateAppointment = useCallback((id: string, data: Partial<Appointment>) => {
    setAppointments(prev => prev.map(a => (a.id === id ? { ...a, ...data } : a)));
  }, [setAppointments]);

  const removeAppointment = useCallback((id: string) => {
    setAppointments(prev => prev.filter(a => a.id !== id));
  }, [setAppointments]);

  const value = useMemo<AppointmentsContextValue>(
    () => ({ appointments, getAppointment, addAppointment, updateAppointment, removeAppointment }),
    [appointments, getAppointment, addAppointment, updateAppointment, removeAppointment]
  );

  return <AppointmentsContext.Provider value={value}>{children}</AppointmentsContext.Provider>;
};
