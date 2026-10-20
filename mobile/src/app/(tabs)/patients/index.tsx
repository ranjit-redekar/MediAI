import React, { useMemo, useState } from 'react';
import { FlatList, Pressable, Text, TextInput, View } from 'react-native';
import { Stack, router } from 'expo-router';
import { usePatients } from '@shared/context/PatientsContext';
import { Avatar, Badge, Card, Empty } from '@/components/ui';
import { useColors } from '@/theme';

export default function Patients() {
  const c = useColors();
  const { patients } = usePatients();
  const [q, setQ] = useState('');

  // Highest risk first: on a phone the person you need is usually the sickest one.
  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return patients
      .filter(p => !needle || p.name.toLowerCase().includes(needle) || p.id.toLowerCase().includes(needle) || p.phone.includes(needle))
      .sort((a, b) => (b.aiRiskScore ?? 0) - (a.aiRiskScore ?? 0));
  }, [patients, q]);

  return (
    <>
      <Stack.Screen options={{ title: 'Patients', headerLargeTitle: true }} />
      <FlatList
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 16, gap: 10 }}
        data={list}
        keyExtractor={p => p.id}
        ListHeaderComponent={
          <TextInput
            value={q}
            onChangeText={setQ}
            placeholder="Search name, ID or phone"
            placeholderTextColor={c.muted}
            autoCorrect={false}
            clearButtonMode="while-editing"
            accessibilityLabel="Search patients"
            style={{ borderWidth: 1, borderColor: c.border, borderRadius: 10, padding: 12, color: c.text, backgroundColor: c.card }}
          />
        }
        renderItem={({ item: p }) => (
          <Pressable onPress={() => router.push({ pathname: '/patients/[id]', params: { id: p.id } })} accessibilityRole="button">
            {({ pressed }) => (
              <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12, opacity: pressed ? 0.6 : 1 }}>
                <Avatar name={p.name} uri={p.avatar} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={{ color: c.text, fontWeight: '600' }}>{p.name}</Text>
                  <Text style={{ color: c.muted }}>{p.id} · {p.age} · {p.gender}</Text>
                </View>
                {p.status === 'Critical' ? <Badge label="Critical" color={c.danger} />
                  : p.aiRiskScore != null ? <Badge label={`Risk ${p.aiRiskScore}`} color={p.aiRiskScore >= 70 ? c.warning : c.muted} />
                  : null}
              </Card>
            )}
          </Pressable>
        )}
        ListEmptyComponent={<Empty title="No matching patients" />}
      />
    </>
  );
}
