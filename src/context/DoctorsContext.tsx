import { createContext, useContext } from 'react';
import type { Doctor } from '../types';

export interface DoctorsContextValue {
  doctors: Doctor[];
  getDoctor: (id: string) => Doctor | undefined;
  addDoctor: (data: Partial<Doctor>) => Doctor;
  updateDoctor: (id: string, data: Partial<Doctor>) => void;
  removeDoctor: (id: string) => void;
  /** Doctors removed this session: their bookings still name them, and reassignment needs their specialty. */
  former: Doctor[];
}

export const DoctorsContext = createContext<DoctorsContextValue | undefined>(undefined);

export const useDoctors = () => {
  const ctx = useContext(DoctorsContext);
  if (!ctx) throw new Error('useDoctors must be used within DoctorsProvider');
  return ctx;
};
