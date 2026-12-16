import { createContext, useContext } from 'react';
import type { Consultation, PrescribedMedicine, Visit } from '../types/journey';
import type { VitalSigns } from '../types';

export interface DoctorRef {
  id: string;
  name: string;
  specialty: string;
}

export interface NewVisitInput {
  patientId: string;
  patientName: string;
  patientAvatar?: string;
  age: number;
  gender: string;
  reason: string;
  symptoms: string[];
  scheduledTime: string;
  priority: 'Routine' | 'Urgent';
}

export interface JourneyContextValue {
  visits: Visit[];
  /** A walk-in is already here: they join straight at Reception. */
  addWalkIn: (input: NewVisitInput) => void;
  checkIn: (visitId: string) => void;
  /** Triage readings; taking them again replaces the last set. */
  recordVitals: (visitId: string, vitals: VitalSigns, takenBy: string) => void;
  sendToDoctor: (visitId: string, doctor: DoctorRef) => void;
  updateConsultation: (visitId: string, consultationId: string, fields: Partial<Consultation>) => void;
  referToDoctor: (visitId: string, doctor: DoctorRef) => void;
  addPrescriptionItem: (visitId: string, item: Omit<PrescribedMedicine, 'id' | 'dispensed'>) => void;
  removePrescriptionItem: (visitId: string, itemId: string) => void;
  sendToPharmacy: (visitId: string) => void;
  dispenseMedicine: (visitId: string, rxId: string) => void;
  /** The store can't dispense something (an allergy, say): back to the last doctor to change it. */
  returnToDoctor: (visitId: string) => void;
  /** Ends the visit and closes its booking. */
  finishVisit: (visitId: string) => void;
  /** Takes a late patient off the board and records the no-show on the booking. */
  markNoShow: (visitId: string) => void;
}

export const JourneyContext = createContext<JourneyContextValue | undefined>(undefined);

export const useJourney = () => {
  const ctx = useContext(JourneyContext);
  if (!ctx) throw new Error('useJourney must be used within JourneyProvider');
  return ctx;
};
