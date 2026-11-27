import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import type { Bill } from '../types';
import { bills as seed } from '../data/billing';

interface BillingContextValue {
  bills: Bill[];
  /** Files a new invoice and returns it with its id. */
  addBill: (bill: Omit<Bill, 'id'>) => Bill;
  updateBill: (id: string, data: Partial<Bill>) => void;
  /** Undo of a drafted invoice; issued invoices are otherwise never deleted. */
  removeBill: (id: string) => void;
}

const BillingContext = createContext<BillingContextValue | undefined>(undefined);

export const BillingProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [bills, setBills] = useState<Bill[]>(seed);
  const lastId = useRef(Math.max(0, ...seed.map(b => Number(b.id.slice(1)) || 0)));

  const addBill = useCallback((bill: Omit<Bill, 'id'>) => {
    const created = { ...bill, id: `B${String(++lastId.current).padStart(3, '0')}` };
    setBills(prev => [created, ...prev]);
    return created;
  }, []);
  const updateBill = useCallback((id: string, data: Partial<Bill>) => {
    setBills(prev => prev.map(b => (b.id === id ? { ...b, ...data } : b)));
  }, []);
  const removeBill = useCallback((id: string) => {
    setBills(prev => prev.filter(b => b.id !== id));
  }, []);

  const value = useMemo(() => ({ bills, addBill, updateBill, removeBill }), [bills, addBill, updateBill, removeBill]);
  return <BillingContext.Provider value={value}>{children}</BillingContext.Provider>;
};

export const useBilling = () => {
  const ctx = useContext(BillingContext);
  if (!ctx) throw new Error('useBilling must be used within BillingProvider');
  return ctx;
};
