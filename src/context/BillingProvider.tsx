import { useClinicalList, newId } from './clinical';
import React, { useCallback, useMemo, useRef } from 'react';
import type { Bill } from '../types';
import { bills as seed } from '../data/billing';
import { BillingContext, type BillingContextValue } from './BillingContext';

export const BillingProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [bills, setBills] = useClinicalList('bills', seed);
  const lastId = useRef(Math.max(0, ...seed.map(b => Number(b.id.slice(1)) || 0)));

  const addBill = useCallback((bill: Omit<Bill, 'id'>) => {
    const created = { ...bill, id: newId('B-', `B${String(++lastId.current).padStart(3, '0')}`) };
    setBills(prev => [created, ...prev]);
    return created;
  }, [setBills]);
  const updateBill = useCallback((id: string, data: Partial<Bill>) => {
    setBills(prev => prev.map(b => (b.id === id ? { ...b, ...data } : b)));
  }, [setBills]);
  const removeBill = useCallback((id: string) => {
    setBills(prev => prev.filter(b => b.id !== id));
  }, [setBills]);

  const value = useMemo<BillingContextValue>(() => ({ bills, addBill, updateBill, removeBill }), [bills, addBill, updateBill, removeBill]);
  return <BillingContext.Provider value={value}>{children}</BillingContext.Provider>;
};
