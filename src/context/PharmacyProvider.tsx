import { useClinicalList, newId } from './clinical';
import React, { useCallback, useMemo, useRef } from 'react';
import { daysUntilExpiry, medicines as seed } from '../data/pharmacy';
import type { Medicine } from '../types';
import { PharmacyContext, type PharmacyContextValue, type NewMedicineInput } from './PharmacyContext';

export const PharmacyProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [medicines, setMedicines] = useClinicalList('medicines', seed);
  const lastId = useRef(Math.max(0, ...seed.map(m => Number(m.id.slice(1)) || 0)));

  const addMedicine = useCallback((input: NewMedicineInput) => {
    const medicine: Medicine = { ...input, id: newId('M-', `M${String(++lastId.current).padStart(3, '0')}`) };
    setMedicines(prev => [medicine, ...prev]);
    return medicine;
  }, [setMedicines]);

  const updateMedicine = useCallback((id: string, fields: Partial<Medicine>) => {
    setMedicines(prev => prev.map(m => (m.id === id ? { ...m, ...fields } : m)));
  }, [setMedicines]);

  const receiveStock = useCallback((id: string, units: number, expiryDate: string) => {
    setMedicines(prev => prev.map(m => {
      if (m.id !== id) return m;
      // Expired units are pulled, not topped up: the new count is the delivery.
      const expired = daysUntilExpiry(m) <= 0;
      return { ...m, stock: (expired ? 0 : m.stock) + units, expiryDate };
    }));
  }, [setMedicines]);

  const value = useMemo<PharmacyContextValue>(() => ({ medicines, addMedicine, updateMedicine, receiveStock }),
    [medicines, addMedicine, updateMedicine, receiveStock]);
  return <PharmacyContext.Provider value={value}>{children}</PharmacyContext.Provider>;
};
