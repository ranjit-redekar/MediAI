// Draft exchange contract. Keep independent of React, database rows and vendor SDKs.
// All references inside a payload are IDs in the source connection's namespace.
type PersonName = { display: string; given?: string[]; family?: string };
type PatientRef = { patientId: string };
type EncounterRef = PatientRef & { encounterId?: string };
type Price = { amount: string; currency: string }; // exact decimal, ISO currency
type Measurement = { name: string; value: string; unit?: string; code?: string };
type StaffRef = { practitionerId: string };

// Missing means unknown. An empty imported list does not establish absence.
type AllergyHistory =
  | { status: 'unknown' | 'none-known' }
  | { status: 'reported'; substances: [string, ...string[]] };

export interface ClinicalResources {
  patient: {
    name: PersonName; birthDate?: string; gender?: string; bloodGroup?: string;
    identifiers: { system: string; value: string }[];
    phone?: string; email?: string; address?: string; registeredOn?: string; active?: boolean;
  };
  allergies: PatientRef & { history: AllergyHistory; recordedAt?: string };
  practitioner: {
    name: PersonName; department?: string; specialty?: string; qualification?: string;
    phone?: string; email?: string; languages?: string[]; fee?: Price;
  };
  slot: StaffRef & { startsAt: string; endsAt: string; timeZone: string; available: boolean };
  appointment: PatientRef & StaffRef & {
    slotId?: string; startsAt: string; endsAt?: string; timeZone: string;
    status: 'scheduled' | 'completed' | 'cancelled' | 'no-show'; modality: string; notes?: string;
  };
  encounter: PatientRef & {
    appointmentId?: string; startedAt: string; endedAt?: string;
    status: 'arrived' | 'in-progress' | 'completed' | 'cancelled';
    reason?: string; symptoms?: string[]; priority?: string; practitionerIds: string[];
  };
  record: EncounterRef & StaffRef & {
    date: string; diagnoses: string[]; symptoms?: string[]; notes?: string;
    medications?: string[]; visitType?: string; followUpDate?: string;
    status: 'final' | 'amended' | 'entered-in-error';
  };
  vitals: EncounterRef & { observedAt: string; recordedBy?: string; values: Measurement[] };
  prescription: EncounterRef & StaffRef & {
    medicine: string; medicineId?: string; dosage: string; instructions?: string;
    issuedAt: string; status: 'active' | 'completed' | 'stopped' | 'cancelled';
  };
  dispense: EncounterRef & {
    prescriptionId: string; dispensedAt: string; quantity: string; unit: string; batchId?: string;
  };
  labOrder: EncounterRef & StaffRef & {
    test: string; category?: string; priority?: string; orderedAt: string;
    collectOn?: string; status: 'pending' | 'in-progress' | 'completed' | 'cancelled';
  };
  labReport: EncounterRef & {
    orderId?: string; test: string; issuedAt: string;
    status: 'preliminary' | 'final' | 'corrected' | 'withdrawn';
    results: (Measurement & { referenceRange?: string; interpretation?: string })[];
    release: 'withheld' | 'released' | 'unknown';
  };
  inventory: {
    medicine: string; category?: string; manufacturer?: string; description?: string;
    batchId?: string; expiresOn?: string; quantity: string; unit: string; unitPrice?: Price;
  };
  invoice: EncounterRef & {
    date: string; lines: { description: string; quantity: string; unitPrice: Price; total: Price }[];
    subtotal: Price; tax: Price; discount: Price; total: Price;
    status: 'pending' | 'overdue' | 'paid' | 'void';
  };
  payment: PatientRef & {
    invoiceId: string; amount: Price; method?: string; postedAt: string; status: 'posted' | 'reversed';
  };
  document: EncounterRef & { title: string; mimeType: string; contentId: string; issuedAt: string };
}

export type ResourceKind = keyof ClinicalResources;

export interface ConnectionScope {
  workspaceId: string;
  organisationId: string;
  clinicId: string;
  connectionId: string;
}

// A mapped union keeps each resource discriminant paired with its own payload.
export type ClinicalChange = ConnectionScope & {
  schemaVersion: 1;
  eventId: string;
  occurredAt: string;
  sourceVersion: string;
  sourceId: string;
  origin: 'mediai' | 'external';
} & {
  [K in ResourceKind]: { resource: K } & (
    | { operation: 'upsert'; data: ClinicalResources[K] }
    | { operation: 'retire'; reason: string; data?: never }
  )
}[ResourceKind];

export type SyncPolicy =
  | { direction: 'local'; authority: 'mediai' }
  | { direction: 'import'; authority: 'external' }
  | { direction: 'export'; authority: 'mediai' }
  | { direction: 'both'; authority: 'external' | 'mediai' };

export type ConnectionPlan = ConnectionScope & {
  resources: Partial<Record<ResourceKind, SyncPolicy>>; // omitted = disabled
};

export type SyncStatus = 'local' | 'pending' | 'syncing' | 'confirmed' | 'failed' | 'conflict';

export type RecordLink = ConnectionScope & {
  resource: ResourceKind;
  localId: string;
  externalId: string;
  externalVersion: string;
  localVersion: string;
  lastConfirmedAt?: string;
  status: SyncStatus;
};
