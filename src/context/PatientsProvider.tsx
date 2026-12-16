import { useConnections } from './ConnectionsContext';
import { isDemo } from '../lib/supabase';
import { useClinicalList, newId } from './clinical';
import React, { useCallback, useMemo, useRef } from 'react';
import type { Patient } from '../types';
import { patients as seed } from '../data/patients';
import { todayKey } from '../utils/date';
import { avatarFor } from '../utils/avatar';
import { PatientsContext, type PatientsContextValue } from './PatientsContext';


export const PatientsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { config: { internal } } = useConnections();
  const [patients, setPatients] = useClinicalList('patients', seed);

  const getPatient = useCallback((id: string) => patients.find(p => p.id === id), [patients]);

  const lastId = useRef(Math.max(0, ...seed.map(p => Number(p.id.slice(1)) || 0)));

  const addPatient = useCallback((data: Partial<Patient>) => {
    // Id from a counter past the highest in use, assigned before the update so the caller gets it.
    const id = newId('', `P${String(++lastId.current).padStart(3, '0')}`);
    const patient = {
      ...data,
      id,
      registrationDate: todayKey(),
      lastVisit: todayKey(),
      avatar: avatarFor(data.name ?? '', isDemo ? data.gender : undefined),
      medicalHistory: internal ? data.medicalHistory ?? [] : []
    } as Patient;
    setPatients(prev => [...prev, patient]);
    return patient;
  }, [setPatients, internal]);

  const updatePatient = useCallback((id: string, data: Partial<Patient>) => {
    setPatients(prev => prev.map(p => {
      if (p.id !== id) return p;
      const next = { ...p, ...data };
      if (!internal) next.medicalHistory = p.medicalHistory;
      return { ...next, avatar: avatarFor(next.name, isDemo ? next.gender : undefined) };
    }));
  }, [setPatients, internal]);


  const value = useMemo<PatientsContextValue>(
    () => ({ patients, getPatient, addPatient, updatePatient }),
    [patients, getPatient, addPatient, updatePatient]
  );

  return <PatientsContext.Provider value={value}>{children}</PatientsContext.Provider>;
};
