import { createContext, useContext } from 'react';
import type { Bill } from '../types';

export interface BillingContextValue {
  bills: Bill[];
  /** Files a new invoice and returns it with its id. */
  addBill: (bill: Omit<Bill, 'id'>) => Bill;
  updateBill: (id: string, data: Partial<Bill>) => void;
  /** Undo of a drafted invoice; issued invoices are otherwise never deleted. */
  removeBill: (id: string) => void;
}

export const BillingContext = createContext<BillingContextValue | undefined>(undefined);

export const useBilling = () => {
  const ctx = useContext(BillingContext);
  if (!ctx) throw new Error('useBilling must be used within BillingProvider');
  return ctx;
};
