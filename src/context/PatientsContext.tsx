import { createContext, useContext } from 'react';
import type { Patient } from '../types';

export interface PatientsContextValue {
  patients: Patient[];
  getPatient: (id: string) => Patient | undefined;
  addPatient: (data: Partial<Patient>) => Patient;
  updatePatient: (id: string, data: Partial<Patient>) => void;
}

export const PatientsContext = createContext<PatientsContextValue | undefined>(undefined);

export const usePatients = () => {
  const ctx = useContext(PatientsContext);
  if (!ctx) throw new Error('usePatients must be used within PatientsProvider');
  return ctx;
};
