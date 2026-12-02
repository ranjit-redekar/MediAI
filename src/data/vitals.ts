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
 * Awake heart-rate range by age in whole years (AHA PALS). Age 0 can't tell a
 * newborn from a 10-month-old, so it takes the newborn's wider range.
 */
const pulseRange = (age: number): [number, number] =>
  age < 1 ? [85, 205] : age < 2 ? [100, 190] : age <= 10 ? [60, 140] : age < 18 ? [60, 100] : [50, 100];

/** Systolic below this is hypotension (PALS: 70 under 1, 70 + 2 × age to 10, then 90). */
const lowSystolic = (age: number) => (age < 1 ? 70 : age <= 10 ? 70 + 2 * age : 90);

/**
 * Readings a doctor should see before anything else, in words. `age` in whole
 * years picks the child's ranges; unknown age is read as an adult.
 * ponytail: under 13 only low BP is flagged — high BP there needs height-percentile tables (AAP 2017); add them when visits record height for age.
 */
export function vitalFlags(v: VitalSigns, age = 18): string[] {
  const flags: string[] = [];
  const [sys, dia] = v.bloodPressure?.split('/').map(Number) ?? [];
  const forAge = age < 1 ? ' for an infant' : age < 18 ? ` for age ${age}` : '';
  if (age >= 13 && (sys >= 180 || dia >= 120)) flags.push(`BP ${v.bloodPressure} — hypertensive crisis range`);
  else if (age >= 13 && (sys >= 140 || dia >= 90)) flags.push(`BP ${v.bloodPressure} — high`);
  else if (sys < lowSystolic(age)) flags.push(`BP ${v.bloodPressure} — low${forAge}`);
  const [slow, fast] = pulseRange(age);
  if (v.heartRate !== undefined && (v.heartRate > fast || v.heartRate < slow)) flags.push(`Pulse ${v.heartRate} — ${v.heartRate > fast ? 'fast' : 'slow'}${forAge}`);
  // A fever in a baby is an emergency in itself, not just a reading to note.
  if (v.temperature !== undefined && v.temperature >= 100.4) flags.push(`Temp ${v.temperature}°F — ${age < 1 ? 'fever in an infant, urgent' : 'fever'}`);
  if (v.oxygenSaturation !== undefined && v.oxygenSaturation < 94) flags.push(`SpO₂ ${v.oxygenSaturation}% — low`);
  return flags;
}
