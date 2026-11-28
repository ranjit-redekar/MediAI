import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import type { Consultation, PrescribedMedicine, Visit } from '../types/journey';
import type { VitalSigns } from '../types';
import { initialVisits, mergeWithBook } from '../data/journeyMock';
import { useAppointments } from './AppointmentsContext';
import { usePatients } from './PatientsContext';
import { clockNow } from '../data/demoToday';

interface DoctorRef {
  id: string;
  name: string;
  specialty: string;
}

interface NewVisitInput {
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

interface JourneyContextValue {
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

const JourneyContext = createContext<JourneyContextValue | undefined>(undefined);

/** Arrival stamp: the clock time shown on the card and the instant waiting counts from. */
const stamp = () => {
  const now = clockNow();
  return { checkedInAt: now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), arrivedAt: now.getTime() };
};

let seq = 100;
const uid = (prefix: string) => `${prefix}-${++seq}`;

export const JourneyProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { appointments, updateAppointment } = useAppointments();
  const { patients } = usePatients();
  const [stored, setVisits] = useState<Visit[]>(initialVisits);
  const visits = useMemo(() => mergeWithBook(stored, appointments, patients), [stored, appointments, patients]);

  // A visit that joined from the book isn't in `stored` yet; it's added on its first step.
  const patch = useCallback((visitId: string, updater: (v: Visit) => Visit) => {
    setVisits(prev => mergeWithBook(prev, appointments, patients).map(v => (v.id === visitId ? updater(v) : v)));
  }, [appointments, patients]);

  const addWalkIn = useCallback((input: NewVisitInput) => {
    const visit: Visit = {
      id: uid('V'),
      ...input,
      ...stamp(),
      stage: 'Reception',
      consultations: [],
      prescription: [],
    };
    setVisits(prev => [visit, ...prev]);
  }, []);

  const checkIn = useCallback((visitId: string) => {
    patch(visitId, v => ({ ...v, stage: 'Reception', ...(v.arrivedAt ? {} : stamp()) }));
  }, [patch]);

  const recordVitals = useCallback((visitId: string, vitals: VitalSigns, takenBy: string) => {
    patch(visitId, v => ({ ...v, vitals: { ...vitals, takenAt: stamp().checkedInAt, takenBy } }));
  }, [patch]);

  const sendToDoctor = useCallback((visitId: string, doctor: DoctorRef) => {
    patch(visitId, v => ({
      ...v,
      stage: 'Consultation',
      consultations: v.consultations.length
        ? v.consultations
        : [{
            id: uid('C'),
            doctorId: doctor.id,
            doctorName: doctor.name,
            specialty: doctor.specialty,
            diagnosis: '',
            notes: '',
            completed: false
          }]
    }));
  }, [patch]);

  const updateConsultation = useCallback((visitId: string, consultationId: string, fields: Partial<Consultation>) => {
    patch(visitId, v => ({
      ...v,
      consultations: v.consultations.map(c => (c.id === consultationId ? { ...c, ...fields } : c))
    }));
  }, [patch]);

  const referToDoctor = useCallback((visitId: string, doctor: DoctorRef) => {
    patch(visitId, v => ({
      ...v,
      consultations: [
        ...v.consultations.map(c => ({ ...c, completed: true })),
        {
          id: uid('C'),
          doctorId: doctor.id,
          doctorName: doctor.name,
          specialty: doctor.specialty,
          diagnosis: '',
          notes: '',
          completed: false
        }
      ]
    }));
  }, [patch]);

  const addPrescriptionItem = useCallback((visitId: string, item: Omit<PrescribedMedicine, 'id' | 'dispensed'>) => {
    patch(visitId, v => {
      if (v.prescription.some(p => p.medicineId === item.medicineId)) return v;
      return { ...v, prescription: [...v.prescription, { ...item, id: uid('RX'), dispensed: false }] };
    });
  }, [patch]);

  const removePrescriptionItem = useCallback((visitId: string, itemId: string) => {
    patch(visitId, v => ({ ...v, prescription: v.prescription.filter(p => p.id !== itemId) }));
  }, [patch]);

  /** The consult is over, so the booking is too — every screen reading the book agrees. */
  const closeBooking = useCallback((visitId: string) => {
    if (visitId.startsWith('V-A')) updateAppointment(visitId.slice(2), { status: 'Completed' });
  }, [updateAppointment]);

  const sendToPharmacy = useCallback((visitId: string) => {
    patch(visitId, v => ({
      ...v,
      stage: 'Pharmacy',
      consultations: v.consultations.map(c => ({ ...c, completed: true }))
    }));
    closeBooking(visitId);
  }, [patch, closeBooking]);

  const dispenseMedicine = useCallback((visitId: string, rxId: string) => {
    patch(visitId, v => {
      const prescription = v.prescription.map(p => (p.id === rxId ? { ...p, dispensed: true } : p));
      return { ...v, prescription };
    });
  }, [patch]);

  const returnToDoctor = useCallback((visitId: string) => {
    patch(visitId, v => ({
      ...v,
      stage: 'Consultation',
      consultations: v.consultations.map((c, i, all) => (i === all.length - 1 ? { ...c, completed: false } : c)),
    }));
  }, [patch]);

  /** Ends the visit — straight from the consult, or after the store has dispensed. */
  const finishVisit = useCallback((visitId: string) => {
    patch(visitId, v => ({
      ...v,
      stage: 'Completed',
      consultations: v.consultations.map(c => ({ ...c, completed: true })),
    }));
    closeBooking(visitId);
  }, [patch, closeBooking]);

  const markNoShow = useCallback((visitId: string) => {
    // Booked visits leave the board through the book (see mergeWithBook);
    // a walk-in has no booking, so it is simply removed.
    if (visitId.startsWith('V-A')) updateAppointment(visitId.slice(2), { status: 'No-Show' });
    else setVisits(prev => prev.filter(v => v.id !== visitId));
  }, [updateAppointment]);

  const value = useMemo<JourneyContextValue>(() => ({
    visits,
    addWalkIn,
    checkIn,
    recordVitals,
    sendToDoctor,
    updateConsultation,
    referToDoctor,
    addPrescriptionItem,
    removePrescriptionItem,
    sendToPharmacy,
    dispenseMedicine,
    returnToDoctor,
    finishVisit,
    markNoShow,
  }), [visits, addWalkIn, checkIn, recordVitals, sendToDoctor, updateConsultation, referToDoctor, addPrescriptionItem, removePrescriptionItem, sendToPharmacy, dispenseMedicine, returnToDoctor, finishVisit, markNoShow]);

  return <JourneyContext.Provider value={value}>{children}</JourneyContext.Provider>;
};

export const useJourney = () => {
  const ctx = useContext(JourneyContext);
  if (!ctx) throw new Error('useJourney must be used within JourneyProvider');
  return ctx;
};
