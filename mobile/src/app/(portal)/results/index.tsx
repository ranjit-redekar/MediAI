import { usePortalRecords } from '@shared/hooks/usePortalRecords';
import React, { useMemo } from 'react';
import { FlatList, Text, View } from 'react-native';
import { Stack } from 'expo-router';
import { Badge, Card, Empty } from '@/components/ui';
import { useColors } from '@/theme';

export default function Results() {
  const c = useColors();
  const { labs } = usePortalRecords();
  const mine = useMemo(
    () => [...labs].sort((a, b) => b.orderedDate.localeCompare(a.orderedDate)),
    [labs],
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
          return (
            <Card style={t.criticalMessage ? { borderColor: c.warning } : undefined}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={{ color: c.text, fontWeight: '600' }}>{t.testName}</Text>
                  <Text style={{ color: c.muted }}>Ordered by {t.doctorName} · {t.orderedDate}</Text>
                </View>
                <Badge label={t.status} color={t.released ? c.success : c.warning} />
              </View>
              {t.patientNote ? <Text style={{ color: c.text }}>{t.patientNote}</Text> : null}
              {t.results?.map(r => (
                <View key={r.parameter} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                  <Text style={{ color: c.muted, flex: 1 }}>{r.parameter}</Text>
                  <Text style={{ color: flag[r.status], fontWeight: '600' }} accessibilityLabel={`${r.value} ${r.unit}, ${r.status}`}>
                    {r.value} {r.unit}{r.status === 'Normal' ? '' : ` · ${r.status}`}
                  </Text>
                </View>
              ))}
              {t.criticalMessage ? (
                <Text style={{ color: c.warning }}>
                  {t.criticalMessage}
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
