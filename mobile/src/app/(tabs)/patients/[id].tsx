import React, { useMemo } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { usePatients } from '@shared/context/PatientsContext';
import { useAppointments } from '@shared/context/AppointmentsContext';
import { useAIActions } from '@shared/context/AIActionsContext';
import { todayKey } from '@shared/utils/date';
import { ActionCard } from '@/components/ActionCard';
import { Avatar, Badge, Card, Empty } from '@/components/ui';
import { useColors } from '@/theme';

export default function PatientDetail() {
  const c = useColors();
  const { id } = useLocalSearchParams<{ id: string }>();
  const patient = usePatients().getPatient(id);
  const { appointments } = useAppointments();
  const { allActions, statusOf } = useAIActions();

  const drafts = useMemo(() => allActions.filter(a => a.patientId === id && statusOf(a.id) === 'pending'), [allActions, statusOf, id]);
  const upcoming = useMemo(() => {
    const today = todayKey();
    return appointments
      .filter(a => a.patientId === id && a.status === 'Scheduled' && a.date >= today)
      .sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`));
  }, [appointments, id]);

  if (!patient) return <Empty title="Patient not found" />;

  const h = { color: c.muted, fontWeight: '600' as const, textTransform: 'uppercase' as const, fontSize: 12, marginTop: 8 };
  // undefined = nobody asked; [] = asked, none known. Never show one as the other.
  const allergies = patient.allergies === undefined ? 'Not recorded — ask before prescribing'
    : patient.allergies.length === 0 ? 'No known drug allergies'
    : patient.allergies.join(', ');

  return (
    <>
      <Stack.Screen options={{ title: patient.name }} />
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ padding: 16, gap: 12 }}>
        <Card style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}>
          <Avatar name={patient.name} uri={patient.avatar} size={56} />
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={{ color: c.text, fontSize: 18, fontWeight: '700' }}>{patient.name}</Text>
            <Text style={{ color: c.muted }}>
              {patient.id} · {patient.age} · {patient.gender} · {patient.bloodGroup}
            </Text>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              <Badge label={patient.status} color={patient.status === 'Critical' ? c.danger : c.muted} />
              {patient.aiRiskScore != null ? <Badge label={`AI risk ${patient.aiRiskScore}`} color={c.warning} /> : null}
            </View>
          </View>
        </Card>

        <Card>
          <Text style={{ color: c.muted, fontWeight: '600' }}>Allergies</Text>
          <Text style={{ color: patient.allergies?.length ? c.danger : c.text }}>{allergies}</Text>
        </Card>

        {drafts.length ? <Text style={h}>AI drafts for this patient</Text> : null}
        {drafts.map(a => <ActionCard key={a.id} action={a} />)}

        <Text style={h}>Upcoming</Text>
        {upcoming.length ? upcoming.slice(0, 3).map(a => (
          <Card key={a.id}>
            <Text style={{ color: c.text, fontWeight: '600' }}>{a.date} · {a.time}</Text>
            <Text style={{ color: c.muted }}>{a.doctorName} · {a.specialty} · {a.type}</Text>
          </Card>
        )) : <Text style={{ color: c.muted }}>Nothing booked.</Text>}

        <Text style={h}>Recent history</Text>
        {patient.medicalHistory?.length ? patient.medicalHistory.slice(0, 5).map(r => (
          <Card key={r.id}>
            <Text style={{ color: c.text, fontWeight: '600' }}>{r.diagnosis}</Text>
            <Text style={{ color: c.muted }}>{r.date}{r.visitType ? ` · ${r.visitType}` : ''}</Text>
            {r.medications.length ? <Text style={{ color: c.text }}>{r.medications.join(', ')}</Text> : null}
          </Card>
        )) : <Text style={{ color: c.muted }}>No visits on record.</Text>}
      </ScrollView>
    </>
  );
}
