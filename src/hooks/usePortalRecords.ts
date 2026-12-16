import { useMemo } from 'react';
import { useSession } from '../context/SessionContext';
import { usePatients } from '../context/PatientsContext';
import { useAppointments } from '../context/AppointmentsContext';
import { useBilling } from '../context/BillingContext';
import { useLab } from '../context/LabContext';
import { useClinicalState } from '../context/clinical';
import { portalLab } from '../data/portalLabs';

export function usePortalRecords() {
  const { isDemo, role, isAuthenticated, patient: link } = useSession();
  const { getPatient } = usePatients();
  const { appointments } = useAppointments();
  const { bills } = useBilling();
  const { tests } = useLab();
  const id = isDemo ? 'P001' : link?.id;
  const patient = id && isAuthenticated && role.shell === 'patient' ? getPatient(id) : undefined;
  const labs = useMemo(() => patient
    ? tests.filter(t => t.patientId === patient.id).map(portalLab)
    : [], [patient, tests]);
  return useMemo(() => ({
    patient,
    appointments: patient ? appointments.filter(a => a.patientId === patient.id) : [],
    bills: patient ? bills.filter(b => b.patientId === patient.id) : [],
    labs,
    resultCount: labs.filter(t => t.released).length,
  }), [patient, appointments, bills, labs]);
}

export function usePortalNotice() {
  const { patient, isDemo } = useSession();
  const { error, loaded } = useClinicalState();
  if (isDemo) return null;
  if (!patient) return { title: 'Patient record not linked', body: 'Contact your clinic to link your patient record to this account.' };
  if (error) return { title: 'Records unavailable', body: error };
  if (!loaded) return { title: 'Loading records', body: 'Connecting to your clinic…' };
  return null;
}
