import React, { useMemo } from 'react';
import { Alert, ScrollView, Text, View } from 'react-native';
import { Stack } from 'expo-router';
import { useAppointments } from '@shared/context/AppointmentsContext';
import { usePatients } from '@shared/context/PatientsContext';
import { useLab } from '@shared/context/LabContext';
import { bills } from '@shared/data/billing';
import { PORTAL_PATIENT_ID } from '@shared/data/accessRoles';
import { fromDateKey, todayKey } from '@shared/utils/date';
import { useSession } from '@/context/SessionContext';
import { SignOutButton } from '@/components/SignOutButton';
import { Badge, Button, Card, Empty } from '@/components/ui';
import { useColors } from '@/theme';

// ponytail: requests are acknowledged, not sent — same as the web portal until there's a backend for them.
const demoNotice = (title: string, body: string) => Alert.alert(title, body);

export default function PortalHome() {
  const c = useColors();
  const { role } = useSession();
  const patient = usePatients().getPatient(PORTAL_PATIENT_ID);
  const { appointments } = useAppointments();
  const { tests } = useLab();

  const mine = useMemo(() => appointments.filter(a => a.patientId === PORTAL_PATIENT_ID), [appointments]);
  const next = useMemo(() => {
    const today = todayKey();
    return mine
      .filter(a => a.status === 'Scheduled' && a.date >= today)
      .sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`))[0];
  }, [mine]);
  const past = useMemo(
    () => mine.filter(a => a.status !== 'Scheduled').sort((a, b) => b.date.localeCompare(a.date)),
    [mine],
  );
  const resultCount = tests.filter(t => t.patientId === PORTAL_PATIENT_ID).length;
  const due = bills.filter(b => b.patientId === PORTAL_PATIENT_ID && b.status !== 'Paid').reduce((s, b) => s + b.total, 0);
  const prescriptions = [...new Set((patient?.medicalHistory ?? []).flatMap(r => r.medications))].length;

  const stat = (label: string, value: string, color = c.text) => (
    <Card style={{ flex: 1, gap: 2 }}>
      <Text style={{ color: c.muted, fontSize: 12 }}>{label}</Text>
      <Text style={{ color, fontSize: 18, fontWeight: '700' }}>{value}</Text>
    </Card>
  );
  const h = { color: c.muted, fontWeight: '600' as const, textTransform: 'uppercase' as const, fontSize: 12, marginTop: 8 };
  const statusColor = { Completed: c.success, Cancelled: c.muted, 'No-Show': c.danger, Scheduled: c.primary };

  return (
    <>
      <Stack.Screen
        options={{ title: `Hi, ${role.demoUser.name.split(' ')[0]}`, headerLargeTitle: true, headerRight: () => <SignOutButton /> }}
      />
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ padding: 16, gap: 12 }}>
        {next ? (
          <Card style={{ backgroundColor: c.tint, borderColor: c.primary }}>
            <Badge label="Next appointment" color={c.primary} />
            <Text style={{ color: c.text, fontSize: 18, fontWeight: '700' }}>{next.doctorName}</Text>
            <Text style={{ color: c.muted }}>{next.specialty}</Text>
            <Text style={{ color: c.text }}>
              {fromDateKey(next.date).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}
              {' · '}{next.time} · {next.type}
            </Text>
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
              <Button
                label="Reschedule" variant="ghost"
                onPress={() => demoNotice('Reschedule requested', 'The clinic will confirm a new slot shortly.')}
              />
              {next.type === 'Video' ? (
                <Button label="Join call" onPress={() => demoNotice('Video room', 'Your clinician will join at the scheduled time.')} />
              ) : null}
            </View>
          </Card>
        ) : (
          <Card>
            <Empty title="No upcoming appointments" body="When your clinic books your next visit, it appears here." />
            <View style={{ flexDirection: 'row' }}>
              <Button label="Request an appointment" onPress={() => demoNotice('Request sent', 'The clinic will contact you to confirm a time.')} />
            </View>
          </Card>
        )}

        <View style={{ flexDirection: 'row', gap: 8 }}>
          {stat('Prescriptions', String(prescriptions))}
          {stat('Results', String(resultCount))}
          {stat('Amount due', `$${due.toFixed(2)}`, due > 0 ? c.warning : c.success)}
        </View>

        <Card>
          <Text style={{ color: c.text, fontWeight: '600' }}>Have a question about your care?</Text>
          <Text style={{ color: c.muted }}>Message your care team — replies usually arrive within a working day.</Text>
          <View style={{ flexDirection: 'row' }}>
            <Button label="Message care team" variant="ghost" onPress={() => demoNotice('Message sent', 'Your care team will reply shortly.')} />
          </View>
        </Card>

        <Text style={h}>Past visits</Text>
        {past.length ? past.map(a => (
          <Card key={a.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ color: c.text, fontWeight: '600' }}>{a.doctorName}</Text>
              <Text style={{ color: c.muted }}>{a.specialty} · {a.date}</Text>
            </View>
            <Badge label={a.status} color={statusColor[a.status]} />
          </Card>
        )) : <Text style={{ color: c.muted }}>Your visit history will build up here.</Text>}
      </ScrollView>
    </>
  );
}
