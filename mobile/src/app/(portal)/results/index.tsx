import React, { useMemo } from 'react';
import { FlatList, Text, View } from 'react-native';
import { Stack } from 'expo-router';
import { useLab } from '@shared/context/LabContext';
import { PORTAL_PATIENT_ID } from '@shared/data/accessRoles';
import { Badge, Card, Empty } from '@/components/ui';
import { useColors } from '@/theme';

export default function Results() {
  const c = useColors();
  const { tests } = useLab();
  const mine = useMemo(
    () => tests.filter(t => t.patientId === PORTAL_PATIENT_ID).sort((a, b) => b.orderedDate.localeCompare(a.orderedDate)),
    [tests],
  );
  const flag = { Normal: c.success, Abnormal: c.warning, Critical: c.danger };

  return (
    <>
      <Stack.Screen options={{ title: 'My results', headerLargeTitle: true }} />
      <FlatList
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ padding: 16, gap: 10 }}
        data={mine}
        keyExtractor={t => t.id}
        renderItem={({ item: t }) => {
          const critical = t.results?.some(r => r.status === 'Critical');
          return (
            <Card style={critical ? { borderColor: c.warning } : undefined}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={{ color: c.text, fontWeight: '600' }}>{t.testName}</Text>
                  <Text style={{ color: c.muted }}>Ordered by {t.doctorName} · {t.orderedDate}</Text>
                </View>
                <Badge label={t.status} color={t.status === 'Completed' ? c.success : c.warning} />
              </View>
              {t.results?.map(r => (
                <View key={r.parameter} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                  <Text style={{ color: c.muted, flex: 1 }}>{r.parameter}</Text>
                  <Text style={{ color: flag[r.status], fontWeight: '600' }} accessibilityLabel={`${r.value} ${r.unit}, ${r.status}`}>
                    {r.value} {r.unit}{r.status === 'Normal' ? '' : ` · ${r.status}`}
                  </Text>
                </View>
              ))}
              {critical ? (
                <Text style={{ color: c.warning }}>
                  Your clinician has been told about a result outside the normal range and will contact you.
                </Text>
              ) : null}
            </Card>
          );
        }}
        ListEmptyComponent={<Empty title="No results yet" body="Results appear here as soon as your clinician releases them." />}
      />
    </>
  );
}
