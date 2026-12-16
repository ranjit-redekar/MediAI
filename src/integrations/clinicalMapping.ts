import type { Collections } from '../lib/clinicalStore';
import type { BillItem, MedicalRecord, Schedule, TestResult, VitalSigns } from '../types';
import type { Consultation, PrescribedMedicine } from '../types/journey';
import type { ResourceKind } from './clinicalContract';

type Models = { [K in keyof Collections]: Collections[K][number] } & {
  records: MedicalRecord;
  consultations: Consultation;
  prescriptions: PrescribedMedicine;
  vitals: VitalSigns;
  schedules: Schedule;
  results: TestResult;
  invoiceLines: BillItem;
};

// Design inventory only. A mapping is not an export allowlist or a serializer.
type Mapping = {
  [M in keyof Models]: {
    [F in keyof Models[M]]-?: ResourceKind | 'link' | 'derived' | 'local'
  }
};

export const clinicalMapping = {
  patients: {
    id: 'link', name: 'patient', age: 'derived', gender: 'patient', bloodGroup: 'patient',
    phone: 'patient', email: 'patient', address: 'patient', registrationDate: 'patient',
    lastVisit: 'derived', status: 'local', avatar: 'local', allergies: 'allergies',
    medicalHistory: 'record', aiRiskScore: 'local',
  },
  doctors: {
    id: 'link', name: 'practitioner', gender: 'local', specialty: 'practitioner',
    qualification: 'practitioner', experience: 'local', phone: 'practitioner', email: 'practitioner',
    schedule: 'slot', status: 'local', patientsCount: 'derived', avatar: 'local',
    department: 'practitioner', bio: 'local', achievements: 'local', languages: 'practitioner',
    consultationFee: 'practitioner', joinedDate: 'local',
  },
  schedules: { day: 'slot', startTime: 'slot', endTime: 'slot', isAvailable: 'slot' },
  appointments: {
    id: 'link', timeZone: 'appointment', slotId: 'link', patientId: 'link', patientName: 'derived',
    doctorId: 'link', doctorName: 'derived', specialty: 'derived', date: 'appointment',
    time: 'appointment', status: 'appointment', type: 'appointment', notes: 'appointment',
  },
  visits: {
    id: 'link', patientId: 'link', patientName: 'derived', patientAvatar: 'derived', age: 'derived',
    gender: 'derived', reason: 'encounter', symptoms: 'encounter', scheduledTime: 'derived',
    priority: 'encounter', stage: 'encounter', checkedInAt: 'derived', scheduledAt: 'appointment',
    arrivedAt: 'encounter', bookedDoctor: 'appointment', consultations: 'record',
    prescription: 'prescription', vitals: 'vitals',
  },
  consultations: {
    id: 'link', doctorId: 'link', doctorName: 'derived', specialty: 'derived',
    diagnosis: 'record', notes: 'record', completed: 'local',
  },
  records: {
    id: 'link', date: 'record', diagnosis: 'record', symptoms: 'record', medications: 'record',
    doctorId: 'link', notes: 'record', visitType: 'record', vitals: 'vitals',
    labResults: 'labReport', followUpDate: 'record',
  },
  vitals: {
    bloodPressure: 'vitals', heartRate: 'vitals', temperature: 'vitals',
    oxygenSaturation: 'vitals', weight: 'vitals', height: 'vitals', bmi: 'vitals',
  },
  prescriptions: {
    id: 'link', medicineId: 'link', name: 'prescription', category: 'derived', dosage: 'prescription',
    prescribedBy: 'prescription', aiSuggested: 'local', rationale: 'local', dispensed: 'dispense',
  },
  medicines: {
    id: 'link', name: 'inventory', category: 'inventory', stock: 'inventory', unitPrice: 'inventory',
    expiryDate: 'inventory', manufacturer: 'inventory', description: 'inventory', reorderLevel: 'local',
  },
  labs: {
    id: 'link', patientId: 'link', patientName: 'derived', testName: 'labOrder', category: 'labOrder',
    orderedDate: 'labOrder', completedDate: 'labReport', status: 'labOrder', results: 'labReport',
    doctorId: 'link', doctorName: 'derived', priority: 'labOrder', orderedAt: 'labOrder',
    collectOn: 'labOrder', criticalCalledAt: 'local', criticalCalledBy: 'local',
    awaitingReview: 'local', patientNote: 'local', reviewedBy: 'local',
  },
  results: {
    parameter: 'labReport', value: 'labReport', unit: 'labReport',
    referenceRange: 'labReport', status: 'labReport',
  },
  bills: {
    id: 'link', patientId: 'link', patientName: 'derived', date: 'invoice', items: 'invoice',
    subtotal: 'invoice', tax: 'invoice', discount: 'invoice', total: 'invoice', status: 'invoice',
    paymentMethod: 'payment', visitId: 'link', remindedAt: 'local',
  },
  invoiceLines: {
    id: 'link', description: 'invoice', quantity: 'invoice', unitPrice: 'invoice', total: 'invoice',
  },
} satisfies Mapping;
