import { useConnections } from '../../context/ConnectionsContext';
import { useClinicalStore } from '../../context/clinical';
import React from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { FileText } from 'lucide-react';
import { FormPageLayout } from '../../components/ui/FormPageLayout';
import { MedicalRecordForm } from '../../components/forms/MedicalRecordForm';
import { usePatients } from '../../context/PatientsContext';
import type { MedicalRecord } from '../../types';
import { todayKey } from '../../utils/date';


export const MedicalRecordFormPage: React.FC = () => {
  const store = useClinicalStore();
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const { getPatient, updatePatient } = usePatients();
  const patient = id ? getPatient(id) : undefined;

  const {config,ready,error}=useConnections();
  if(!config.internal)return <div className="space-y-3">
    <h1 className="section-title">{error || (ready?'Built-in EHR filing is disabled':'Checking EHR settings…')}</h1>
    <button className="ops-pill" onClick={()=>navigate('/patients/'+id)}>Back to patient</button>
  </div>;

  const handleSubmit = async (record: Partial<MedicalRecord>) => {
    if (!patient) return;
    const history = patient.medicalHistory ?? [];
    const newRecord = {
      ...record,
      id: `MR${String(history.length + 1).padStart(3, '0')}`,
      date: todayKey()
    } as MedicalRecord;
    updatePatient(patient.id, { medicalHistory: [newRecord, ...history] });
    if (await store.flush()) navigate(`/patients/${patient.id}`);
  };

  return (
    <FormPageLayout
      missing={!patient}
      title="Add Medical Record"
      subtitle={patient?.name}
      backLabel="Back to Patient"
      backTo={`/patients/${id}`}
      icon={<FileText className="w-5 h-5 text-white" />}
    >
      <MedicalRecordForm key={id}
        allergies={patient?.allergies}
        onSubmit={handleSubmit}
        onCancel={() => navigate(`/patients/${id}`)}
      />
    </FormPageLayout>
  );
};
