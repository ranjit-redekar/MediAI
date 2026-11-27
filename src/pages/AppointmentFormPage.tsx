import React from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Plus, Edit } from 'lucide-react';
import { FormPageLayout } from '../components/ui/FormPageLayout';
import { AppointmentForm } from '../components/forms/AppointmentForm';
import { useAppointments } from '../context/AppointmentsContext';
import type { Appointment } from '../types';

export const AppointmentFormPage: React.FC = () => {
  const navigate = useNavigate();
  const { id } = useParams();
  const { getAppointment, addAppointment, updateAppointment } = useAppointments();
  const editing = id ? getAppointment(id) : undefined;
  const isEdit = !!id;
  const [params] = useSearchParams();
  const prefill = { patientId: params.get('patient') ?? undefined, doctorId: params.get('doctor') ?? undefined, date: params.get('date') ?? undefined };

  const handleSubmit = (data: Partial<Appointment>) => {
    if (isEdit && editing) updateAppointment(editing.id, data);
    else addAppointment(data);
    navigate('/appointments');
  };

  return (
    <FormPageLayout
      missing={isEdit && !editing}
      title={isEdit ? 'Edit Appointment' : 'Add New Appointment'}
      subtitle={isEdit ? `${editing?.patientName} · ${editing?.date}` : 'Schedule a new appointment'}
      backLabel="Back to Appointments"
      backTo="/appointments"
      icon={isEdit ? <Edit className="w-5 h-5 text-white" /> : <Plus className="w-5 h-5 text-white" />}
    >
      <AppointmentForm
        appointment={editing}
        prefill={isEdit ? undefined : prefill}
        onSubmit={handleSubmit}
        onCancel={() => navigate('/appointments')}
      />
    </FormPageLayout>
  );
};
