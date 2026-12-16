import { isDemo } from '../lib/supabase';
import { useClinicalList, newId } from './clinical';
import React, { useCallback, useMemo, useRef, useState } from 'react';
import type { Doctor } from '../types';
import { doctors as seed } from '../data/doctors';
import { avatarFor } from '../utils/avatar';
import { DoctorsContext, type DoctorsContextValue } from './DoctorsContext';

const defaultSchedule = [
  { day: 'Monday', startTime: '09:00', endTime: '17:00', isAvailable: true },
  { day: 'Tuesday', startTime: '09:00', endTime: '17:00', isAvailable: true },
  { day: 'Wednesday', startTime: '09:00', endTime: '17:00', isAvailable: true },
  { day: 'Thursday', startTime: '09:00', endTime: '17:00', isAvailable: true },
  { day: 'Friday', startTime: '09:00', endTime: '16:00', isAvailable: true }
];

export const DoctorsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [doctors, setDoctors] = useClinicalList('doctors', seed);
  const [former, setFormer] = useState<Doctor[]>([]);

  const getDoctor = useCallback((id: string) => doctors.find(d => d.id === id), [doctors]);

  const lastId = useRef(Math.max(0, ...seed.map(d => Number(d.id.slice(1)) || 0)));

  const addDoctor = useCallback((data: Partial<Doctor>) => {
    // Id from a counter past the highest in use: `length + 1` reuses an id after a delete.
    const doctor = {
      ...data,
      id: newId('D-', `D${String(++lastId.current).padStart(3, '0')}`),
      avatar: avatarFor(data.name ?? '', isDemo ? data.gender : undefined),
      schedule: data.schedule ?? defaultSchedule
    } as Doctor;
    setDoctors(prev => [...prev, doctor]);
    return doctor;
  }, [setDoctors]);

  const updateDoctor = useCallback((id: string, data: Partial<Doctor>) => {
    setDoctors(prev => prev.map(d => {
      if (d.id !== id) return d;
      const next = { ...d, ...data };
      return { ...next, avatar: avatarFor(next.name, isDemo ? next.gender : undefined) };
    }));
  }, [setDoctors]);

  const removeDoctor = useCallback((id: string) => {
    const gone = doctors.find(d => d.id === id);
    if (gone) setFormer(prev => [...prev, gone]);
    setDoctors(prev => prev.filter(d => d.id !== id));
  }, [doctors, setDoctors]);

  const value = useMemo<DoctorsContextValue>(
    () => ({ doctors, getDoctor, addDoctor, updateDoctor, removeDoctor, former }),
    [doctors, getDoctor, addDoctor, updateDoctor, removeDoctor, former]
  );

  return <DoctorsContext.Provider value={value}>{children}</DoctorsContext.Provider>;
};
