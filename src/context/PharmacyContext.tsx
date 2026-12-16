import { createContext, useContext } from 'react';
import type { Medicine } from '../types';

export type NewMedicineInput = Omit<Medicine, 'id'>;

export interface PharmacyContextValue {
  medicines: Medicine[];
  addMedicine: (input: NewMedicineInput) => Medicine;
  updateMedicine: (id: string, fields: Partial<Medicine>) => void;
  /**
   * A delivery arrives: adds the units and takes the new batch's expiry.
   * ponytail: one expiry per item, no batches — an expired remainder is
   * replaced, not tracked alongside. Model batches when dispensing needs FEFO.
   */
  receiveStock: (id: string, units: number, expiryDate: string) => void;
}

export const PharmacyContext = createContext<PharmacyContextValue | undefined>(undefined);

export const usePharmacy = () => {
  const ctx = useContext(PharmacyContext);
  if (!ctx) throw new Error('usePharmacy must be used within a PharmacyProvider');
  return ctx;
};
