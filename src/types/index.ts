export interface Patient {
  id: string;
  name: string;
  age: number;
  gender: 'Male' | 'Female' | 'Other';
  bloodGroup: string;
  phone: string;
  email: string;
  address: string;
  registrationDate: string;
  lastVisit: string;
  status: 'Active' | 'Inactive' | 'Critical';
  avatar?: string;
  /**
   * Drug allergies. `undefined` means nobody has asked — which is not the same
   * as `[]`, "no known drug allergies", and must never be shown as if it were.
   */
  allergies?: string[];
  medicalHistory?: MedicalRecord[];
  aiRiskScore?: number;
}

export interface VitalSigns {
  bloodPressure?: string;
  heartRate?: number;
  temperature?: number;
  oxygenSaturation?: number;
  weight?: number;
  height?: number;
  bmi?: number;
}

export interface LabResultItem {
  parameter: string;
  value: string;
  unit: string;
  referenceRange: string;
  status: 'Normal' | 'Abnormal' | 'Critical';
}

export interface MedicalRecord {
  id: string;
  date: string;
  diagnosis: string;
  symptoms: string[];
  medications: string[];
  doctorId: string;
  notes: string;
  visitType?: 'Emergency' | 'Routine' | 'Follow-up' | 'Specialist' | 'Surgery' | 'Preventive';
  vitals?: VitalSigns;
  labResults?: LabResultItem[];
  followUpDate?: string;
}

export interface Doctor {
  id: string;
  name: string;
  /** Drives the avatar; unset shows initials. */
  gender?: Patient['gender'];
  specialty: string;
  qualification: string;
  experience: number;
  phone: string;
  email: string;
  schedule: Schedule[];
  status: 'Available' | 'Busy' | 'Offline';
  patientsCount: number;
  avatar?: string;
  department: string;
  bio?: string;
  achievements?: string[];
  languages?: string[];
  consultationFee?: number;
  joinedDate?: string;
}

export interface Schedule {
  day: string;
  startTime: string;
  endTime: string;
  isAvailable: boolean;
}

export interface Appointment {
  /** Hospital time zone for persisted calendar slots. */
  timeZone?: string;
  slotId?: string;
  id: string;
  patientId: string;
  patientName: string;
  doctorId: string;
  doctorName: string;
  specialty: string;
  date: string;
  time: string;
  status: 'Scheduled' | 'Completed' | 'Cancelled' | 'No-Show';
  type: 'In-Person' | 'Video' | 'Phone';
  notes?: string;
}

export interface Bill {
  id: string;
  patientId: string;
  patientName: string;
  date: string;
  items: BillItem[];
  subtotal: number;
  tax: number;
  discount: number;
  total: number;
  status: 'Paid' | 'Pending' | 'Overdue';
  paymentMethod?: string;
  /** The Today-board visit this invoice bills, so a visit is invoiced once. */
  visitId?: string;
  /** Date (YYYY-MM-DD) a payment reminder was last opened for this invoice. */
  remindedAt?: string;
}

export interface BillItem {
  id: string;
  description: string;
  quantity: number;
  unitPrice: number;
  total: number;
}

export interface Medicine {
  id: string;
  name: string;
  category: string;
  stock: number;
  unitPrice: number;
  expiryDate: string;
  manufacturer: string;
  description: string;
  /** Units at or below which the item counts as low and gets a reorder draft. */
  reorderLevel?: number;
}

export type StockStatus = 'In Stock' | 'Low Stock' | 'Out of Stock' | 'Expired';

export interface LabTest {
  id: string;
  patientId: string;
  patientName: string;
  testName: string;
  category: string;
  orderedDate: string;
  completedDate?: string;
  status: 'Pending' | 'In Progress' | 'Completed';
  results?: TestResult[];
  doctorId: string;
  doctorName: string;
  /** STAT orders jump the queue and have a 1-hour target. */
  priority?: 'STAT' | 'Routine';
  /** Epoch ms the order was placed — turnaround is measured from here. */
  orderedAt?: number;
  /** `YYYY-MM-DD` the sample is due; future orders wait under Upcoming. */
  collectOn?: string;
  /** A critical value was phoned to the ordering clinician (read-back done). */
  criticalCalledAt?: number;
  criticalCalledBy?: string;
  /** Results entered here wait for a clinician before the patient sees them. Seeded history is already reviewed. */
  awaitingReview?: boolean;
  /** What the patient reads in the portal once a clinician has signed the result off. */
  patientNote?: string;
  reviewedBy?: string;
}

export interface TestResult {
  parameter: string;
  value: string;
  unit: string;
  referenceRange: string;
  status: 'Normal' | 'Abnormal' | 'Critical';
}

export interface AIInsight {
  id: string;
  patientId: string;
  type: 'Risk Assessment' | 'Diagnosis Support' | 'Treatment Recommendation' | 'Anomaly Detection';
  confidence: number;
  description: string;
  recommendations: string[];
  createdAt: string;
  severity: 'Low' | 'Medium' | 'High' | 'Critical';
}

export interface NavItem {
  id: string;
  label: string;
  icon: string;
  path: string;
  badge?: number;
}

