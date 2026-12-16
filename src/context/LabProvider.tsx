import { useClinicalList, newId } from './clinical';
import React, { useCallback, useMemo, useRef } from 'react';
import { labTests as seed } from '../data/laboratory';
import { matchTest, resultsFor, testDefinition } from '../data/labCatalog';
import { clockNow } from '../data/demoToday';
import { canReleaseLab } from '../data/accessRoles';
import { useSession } from './SessionContext';
import type { LabTest } from '../types';
import { LabContext, type NewLabOrder } from './LabContext';

export const LabProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { role, isAuthenticated, isDemo } = useSession();
  const [tests, setTests] = useClinicalList('labs', seed);
  const lastId = useRef(Math.max(0, ...seed.map(t => Number(t.id.slice(1)) || 0)));

  const patch = useCallback((id: string, fn: (t: LabTest) => LabTest) => {
    setTests(prev => prev.map(t => (t.id === id ? fn(t) : t)));
  }, [setTests]);

  const addOrder = useCallback((o: NewLabOrder) => {
    const def = testDefinition(o.testName) ?? matchTest(o.testName);
    const test: LabTest = {
      id: newId('L-', `L${String(++lastId.current).padStart(3, '0')}`),
      patientId: o.patientId,
      patientName: o.patientName,
      testName: def?.name ?? o.testName,
      category: def?.category ?? 'General',
      orderedDate: o.collectOn,
      status: 'Pending',
      doctorId: o.doctorId,
      doctorName: o.doctorName,
      priority: o.priority ?? 'Routine',
      orderedAt: clockNow().getTime(),
      collectOn: o.collectOn,
    };
    setTests(prev => [test, ...prev]);
    return test;
  }, [setTests]);

  const cancelOrder = useCallback((id: string) => {
    setTests(prev => prev.filter(t => t.id !== id || t.status !== 'Pending'));
  }, [setTests]);

  const collect = useCallback((id: string) => patch(id, t => (t.status === 'Pending' ? { ...t, status: 'In Progress' } : t)), [patch]);

  const enterResults = useCallback((id: string, values: Record<string, number>) => {
    patch(id, t => {
      const def = testDefinition(t.testName);
      if (!def) return t;
      return {
        ...t, status: 'Completed', completedDate: t.collectOn ?? t.orderedDate,
        results: resultsFor(def, values), awaitingReview: true,
        reviewedBy: undefined, patientNote: undefined, criticalCalledAt: undefined, criticalCalledBy: undefined,
      };
    });
  }, [patch]);

  const markCalled = useCallback((id: string, by: string) => {
    patch(id, t => ({ ...t, criticalCalledAt: clockNow().getTime(), criticalCalledBy: by }));
  }, [patch]);

  const release = useCallback((id: string, note: string) => {
    if (!isDemo || !isAuthenticated || !canReleaseLab(role)) return;
    patch(id, t => t.status === 'Completed' && t.awaitingReview && t.results?.length
      ? { ...t, awaitingReview: false, patientNote: note, reviewedBy: role.demoUser.name }
      : t);
  }, [patch, isDemo, isAuthenticated, role]);

  const withhold = useCallback((id: string) => {
    patch(id, t => ({ ...t, awaitingReview: true, patientNote: undefined, reviewedBy: undefined }));
  }, [patch]);

  const value = useMemo(() => ({ tests, addOrder, cancelOrder, collect, enterResults, markCalled, release, withhold }),
    [tests, addOrder, cancelOrder, collect, enterResults, markCalled, release, withhold]);
  return <LabContext.Provider value={value}>{children}</LabContext.Provider>;
};
