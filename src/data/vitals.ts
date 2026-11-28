import type { VitalSigns } from '../types';

export type VitalsForm = { bloodPressure: string; heartRate: string; temperature: string; oxygenSaturation: string; weight: string };

/** Plausible human ranges: outside them it's a typo (984 for 98.4), not a reading. */
const RANGE = {
  heartRate: [20, 250, 'Pulse'],
  temperature: [90, 110, 'Temperature (°F)'],
  oxygenSaturation: [50, 100, 'SpO₂'],
  weight: [1, 350, 'Weight (kg)'],
} as const;

/** Turns the nurse's typing into vitals, or says what's wrong. Blank fields are skipped; at least one is needed. */
export function parseVitals(f: VitalsForm): { vitals: VitalSigns } | { error: string } {
  const vitals: VitalSigns = {};
  const bp = f.bloodPressure.trim();
  if (bp) {
    const m = /^(\d{2,3})\s*\/\s*(\d{2,3})$/.exec(bp);
    if (!m || +m[1] < 50 || +m[1] > 260 || +m[2] < 20 || +m[2] > 160 || +m[2] >= +m[1]) return { error: 'Blood pressure should look like 120/80.' };
    vitals.bloodPressure = `${+m[1]}/${+m[2]}`;
  }
  for (const key of Object.keys(RANGE) as (keyof typeof RANGE)[]) {
    const raw = f[key].trim();
    if (!raw) continue;
    const n = Number(raw);
    const [lo, hi, label] = RANGE[key];
    if (!Number.isFinite(n) || n < lo || n > hi) return { error: `${label} should be between ${lo} and ${hi}.` };
    vitals[key] = n;
  }
  return Object.keys(vitals).length ? { vitals } : { error: 'Enter at least one reading.' };
}

/**
 * Readings a doctor should see before anything else, in words.
 * ponytail: adult thresholds only; add paediatric ranges by age when children are seen.
 */
export function vitalFlags(v: VitalSigns): string[] {
  const flags: string[] = [];
  const [sys, dia] = v.bloodPressure?.split('/').map(Number) ?? [];
  if (sys >= 180 || dia >= 120) flags.push(`BP ${v.bloodPressure} — hypertensive crisis range`);
  else if (sys >= 140 || dia >= 90) flags.push(`BP ${v.bloodPressure} — high`);
  else if (sys < 90) flags.push(`BP ${v.bloodPressure} — low`);
  if (v.heartRate !== undefined && (v.heartRate > 100 || v.heartRate < 50)) flags.push(`Pulse ${v.heartRate} — ${v.heartRate > 100 ? 'fast' : 'slow'}`);
  if (v.temperature !== undefined && v.temperature >= 100.4) flags.push(`Temp ${v.temperature}°F — fever`);
  if (v.oxygenSaturation !== undefined && v.oxygenSaturation < 94) flags.push(`SpO₂ ${v.oxygenSaturation}% — low`);
  return flags;
}
