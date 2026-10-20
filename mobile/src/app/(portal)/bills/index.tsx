import React from 'react';
import { Alert, FlatList, Text, View } from 'react-native';
import { Stack } from 'expo-router';
import { bills } from '@shared/data/billing';
import { PORTAL_PATIENT_ID } from '@shared/data/accessRoles';
import { Badge, Button, Card, Empty } from '@/components/ui';
import { useColors } from '@/theme';

const mine = bills.filter(b => b.patientId === PORTAL_PATIENT_ID).sort((a, b) => b.date.localeCompare(a.date));

export default function Bills() {
  const c = useColors();
  const statusColor = { Paid: c.success, Pending: c.warning, Overdue: c.danger };

  return (
    <>
      <Stack.Screen options={{ title: 'My bills', headerLargeTitle: true }} />
      <FlatList
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ padding: 16, gap: 10 }}
        data={mine}
        keyExtractor={b => b.id}
        renderItem={({ item: b }) => (
          <Card>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={{ color: c.text, fontWeight: '600' }}>Invoice {b.id}</Text>
                <Text style={{ color: c.muted }}>{b.date} · {b.items.length} items</Text>
              </View>
              <Text style={{ color: c.text, fontSize: 18, fontWeight: '700' }}>${b.total.toFixed(2)}</Text>
            </View>
            {b.items.map(i => (
              <View key={i.id} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                <Text style={{ color: c.muted, flex: 1 }}>{i.description}{i.quantity > 1 ? ` ×${i.quantity}` : ''}</Text>
                <Text style={{ color: c.muted }}>${i.total.toFixed(2)}</Text>
              </View>
            ))}
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <Badge label={b.status} color={statusColor[b.status]} />
              {b.status !== 'Paid' ? (
                // ponytail: payments aren't connected yet, same as the web portal.
                <View style={{ flexDirection: 'row', width: 140 }}>
                  <Button label="Pay now" onPress={() => Alert.alert('Payments coming soon', `Paying $${b.total.toFixed(2)} for ${b.id} isn’t connected yet.`)} />
                </View>
              ) : null}
            </View>
          </Card>
        )}
        ListEmptyComponent={<Empty title="Nothing to pay" body="Invoices for your visits appear here." />}
      />
    </>
  );
}
