import React from 'react';
import type { SortDirection } from '../components/ui/DataTable';

/**
 * Hook holding sort key + direction. Clicking the active column flips the
 * direction; clicking a new column sorts it ascending.
 */
export function useSort<T>(initialKey: string | null = null, initialDirection: SortDirection = 'asc') {
  const [sortKey, setSortKey] = React.useState<string | null>(initialKey);
  const [direction, setDirection] = React.useState<SortDirection>(initialDirection);

  const onSort = React.useCallback((key: string) => {
    setSortKey(prev => {
      if (prev === key) {
        setDirection(d => (d === 'asc' ? 'desc' : 'asc'));
        return prev;
      }
      setDirection('asc');
      return key;
    });
  }, []);

  const sortRows = React.useCallback(
    (rows: T[], accessors: Record<string, (row: T) => string | number>) => {
      if (!sortKey || !accessors[sortKey]) return rows;
      const get = accessors[sortKey];
      return [...rows].sort((a, b) => {
        const av = get(a);
        const bv = get(b);
        const result =
          typeof av === 'number' && typeof bv === 'number'
            ? av - bv
            : String(av).localeCompare(String(bv));
        return direction === 'asc' ? result : -result;
      });
    },
    [sortKey, direction]
  );

  return { sortKey, direction, onSort, sortRows };
}
