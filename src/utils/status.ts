import type { Appointment } from '../types';

/** One colour per appointment status, used by every screen that shows one. */
export const APPOINTMENT_STATUS: Record<Appointment['status'], {
  text: string; bg: string; border: string; dot: string; stripe: string;
  badge: 'primary' | 'success' | 'danger' | 'warning';
}> = {
  Scheduled: { text: 'text-indigo-300', bg: 'bg-indigo-500/15', border: 'border-indigo-500/30', dot: 'bg-indigo-400', stripe: 'bg-indigo-500', badge: 'primary' },
  Completed: { text: 'text-emerald-300', bg: 'bg-emerald-500/15', border: 'border-emerald-500/30', dot: 'bg-emerald-400', stripe: 'bg-emerald-500', badge: 'success' },
  Cancelled: { text: 'text-red-300', bg: 'bg-red-500/15', border: 'border-red-500/30', dot: 'bg-red-400', stripe: 'bg-red-500', badge: 'danger' },
  'No-Show': { text: 'text-amber-300', bg: 'bg-amber-500/15', border: 'border-amber-500/30', dot: 'bg-amber-400', stripe: 'bg-amber-500', badge: 'warning' },
};

/** The AI risk score bands, in one place: 70+ high, 40+ moderate. */
export type RiskLevel = 'High' | 'Moderate' | 'Low';
export const riskLevel = (score: number): RiskLevel => (score >= 70 ? 'High' : score >= 40 ? 'Moderate' : 'Low');
export const RISK_TEXT: Record<RiskLevel, string> = { High: 'text-red-400', Moderate: 'text-amber-400', Low: 'text-emerald-400' };
export const RISK_BAR: Record<RiskLevel, string> = { High: 'bg-red-500', Moderate: 'bg-amber-500', Low: 'bg-emerald-500' };
