import React, { useMemo } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import { Stack, router } from 'expo-router';
import { useClinicalState } from '@shared/context/clinical';
import { useAppointments } from '@shared/context/AppointmentsContext';
import { todayKey } from '@shared/utils/date';
import { useSession } from '@/context/SessionContext';
import { Badge, Card, Empty } from '@/components/ui';
import { useColors } from '@/theme';

export default function Today() {
  const c = useColors();
  const { role, isDemo } = useSession();
  const { appointments } = useAppointments();
  const { data: { today: hospitalDate } } = useClinicalState();
  const doctorId = isDemo ? role.doctorId : undefined;

  // Connected slots use the hospital's day even when the device is travelling.
  const today = useMemo(() => {
    const key = hospitalDate ?? todayKey();
    return appointments
      .filter(a => a.date === key && (!doctorId || a.doctorId === doctorId))
      .sort((a, b) => a.time.localeCompare(b.time));
  }, [appointments, hospitalDate, doctorId]);

  const statusColor = { Scheduled: c.primary, Completed: c.success, Cancelled: c.muted, 'No-Show': c.danger };
  const canOpenPatient = role.navIds.includes('patients');

  return (
    <>
      <Stack.Screen options={{ title: !isDemo ? 'Hospital bookings' : doctorId ? 'Your day' : 'Today', headerLargeTitle: true }} />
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
                    {doctorId ? item.specialty : item.doctorName} · {item.type}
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
