import type { TestResult } from '../types';

import type { LabParameter, LabTestDefinition } from '../../supabase/functions/_shared/labCatalog';
export * from '../../supabase/functions/_shared/labCatalog';

/** "< 0.04", "> 40", or "3.5–5.1": how the range reads on a report. */
export function rangeLabel(p: LabParameter): string {
  if (p.low === 0) return `< ${p.high}`;
  if (p.high >= 999) return `> ${p.low}`; // no upper limit
  return `${p.low}–${p.high}`;
}

/** Flags one value against its parameter. Critical beats abnormal. */
export function flagValue(p: LabParameter, value: number): TestResult['status'] {
  if ((p.critLow !== undefined && value < p.critLow) || (p.critHigh !== undefined && value > p.critHigh)) return 'Critical';
  if (value < p.low || value > p.high) return 'Abnormal';
  return 'Normal';
}

/** Results for a test from raw entries; blanks and non-numbers are rejected by the caller. */
export function resultsFor(def: LabTestDefinition, values: Record<string, number>): TestResult[] {
  return def.params.map(p => ({
    parameter: p.name,
    value: String(values[p.name]),
    unit: p.unit,
    referenceRange: rangeLabel(p),
    status: flagValue(p, values[p.name]),
  }));
}
