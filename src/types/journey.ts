// Patient Journey workflow types — orchestrates a visit from scheduling
// through reception, doctor consultation(s), and the pharmacy/medical store.
import type { VitalSigns } from './index';

export type JourneyStage =
  | 'Scheduled'
  | 'Reception'
  | 'Consultation'
  | 'Pharmacy'
  | 'Completed';

export const JOURNEY_STAGES: JourneyStage[] = [
  'Scheduled',
  'Reception',
  'Consultation',
  'Pharmacy',
  'Completed'
];

export interface PrescribedMedicine {
  id: string;
  medicineId: string;
  name: string;
  category: string;
  dosage: string;
  prescribedBy: string;
  aiSuggested: boolean;
  rationale?: string;
  dispensed: boolean;
}

export interface Consultation {
  id: string;
  doctorId: string;
  doctorName: string;
  specialty: string;
  diagnosis: string;
  notes: string;
  completed: boolean;
}


export interface Visit {
  id: string;
  patientId: string;
  patientName: string;
  patientAvatar?: string;
  age: number;
  gender: string;
  reason: string;
  symptoms: string[];
  scheduledTime: string;
  priority: 'Routine' | 'Urgent';
  stage: JourneyStage;
  checkedInAt?: string;
  /** Epoch ms of the slot, for "late" — absent on walk-ins. */
  scheduledAt?: number;
  /** Epoch ms of check-in, for "waiting". */
  arrivedAt?: number;
  /** The doctor the appointment was booked with, so reception doesn't re-pick. */
  bookedDoctor?: { id: string; name: string; specialty: string };
  consultations: Consultation[];
  prescription: PrescribedMedicine[];
  /** Taken at triage, before the doctor; carried into the visit record. */
  vitals?: VitalSigns & { takenAt: string; takenBy: string };
}

export interface MedicineSuggestion {
  medicineId: string;
  name: string;
  category: string;
  dosage: string;
  rationale: string;
  confidence: number;
}
