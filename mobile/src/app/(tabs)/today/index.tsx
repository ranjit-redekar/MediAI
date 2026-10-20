import React, { useMemo } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import { Stack, router } from 'expo-router';
import { useAppointments } from '@shared/context/AppointmentsContext';
import { todayKey } from '@shared/utils/date';
import { useSession } from '@/context/SessionContext';
import { Badge, Card, Empty } from '@/components/ui';
import { useColors } from '@/theme';

export default function Today() {
  const c = useColors();
  const { role } = useSession();
  const { appointments } = useAppointments();

  // Clinicians see their own list; desk roles see the whole day — same rule as the web.
  const today = useMemo(() => {
    const key = todayKey();
    return appointments
      .filter(a => a.date === key && (!role.doctorId || a.doctorId === role.doctorId))
      .sort((a, b) => a.time.localeCompare(b.time));
  }, [appointments, role.doctorId]);

  const statusColor = { Scheduled: c.primary, Completed: c.success, Cancelled: c.muted, 'No-Show': c.danger };
  const canOpenPatient = role.navIds.includes('patients');

  return (
    <>
      <Stack.Screen options={{ title: role.doctorId ? 'Your day' : 'Today', headerLargeTitle: true }} />
      <FlatList
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ padding: 16, gap: 10 }}
        data={today}
        keyExtractor={a => a.id}
        renderItem={({ item }) => (
          <Pressable
            disabled={!canOpenPatient}
            onPress={() => router.push({ pathname: '/patients/[id]', params: { id: item.patientId } })}
            accessibilityRole={canOpenPatient ? 'button' : undefined}
          >
            {({ pressed }) => (
              <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 14, opacity: pressed ? 0.6 : 1 }}>
                <Text style={{ color: c.text, fontWeight: '700', fontSize: 16, width: 52 }}>{item.time}</Text>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={{ color: c.text, fontWeight: '600' }}>{item.patientName}</Text>
                  <Text style={{ color: c.muted }}>
                    {role.doctorId ? item.specialty : item.doctorName} · {item.type}
                  </Text>
                </View>
                <Badge label={item.status} color={statusColor[item.status]} />
              </Card>
            )}
          </Pressable>
        )}
        ListEmptyComponent={<Empty title="No appointments today" />}
      />
    </>
  );
}
