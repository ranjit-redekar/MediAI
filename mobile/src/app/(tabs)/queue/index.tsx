import React, { useMemo } from 'react';
import { Alert, SectionList, Text, View } from 'react-native';
import { Stack } from 'expo-router';
import { useAIActions } from '@shared/context/AIActionsContext';
import { useSession } from '@/context/SessionContext';
import { ActionCard } from '@/components/ActionCard';
import { Button, Empty } from '@/components/ui';
import { SignOutButton } from '@/components/SignOutButton';
import { useColors } from '@/theme';

/** The home screen: work the AI has already drafted for this role, waiting on a yes. */
export default function Queue() {
  const c = useColors();
  const { role } = useSession();
  const { allActions, pending, batchApprovable, approveMany, minutesSaved, statusOf, canAction } = useAIActions();

  const done = useMemo(
    () => allActions.filter(a => statusOf(a.id) !== 'pending' && canAction(a)),
    [allActions, statusOf, canAction],
  );
  const sections = [
    { title: 'Waiting on you', data: pending },
    ...(done.length ? [{ title: 'Done', data: done }] : []),
  ];

  const approveRoutine = () => {
    const minutes = batchApprovable.reduce((s, a) => s + a.minutesSaved, 0);
    Alert.alert(
      `Approve ${batchApprovable.length} routine drafts?`,
      `Administrative steps only — anything needing a clinician stays in the list. Saves ~${minutes} min.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Approve all', onPress: () => approveMany(batchApprovable.map(a => a.id)) },
      ],
    );
  };

  return (
    <>
      <Stack.Screen
        options={{
          title: 'For you',
          headerLargeTitle: true,
          headerRight: () => <SignOutButton />,
        }}
      />
      <SectionList
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ padding: 16, gap: 12 }}
        sections={sections}
        keyExtractor={a => a.id}
        stickySectionHeadersEnabled={false}
        ListHeaderComponent={
          <View style={{ gap: 12, marginBottom: 4 }}>
            <Text style={{ color: c.muted }}>
              {role.demoUser.name} · {role.name}
            </Text>
            <View style={{ backgroundColor: c.tint, borderRadius: 14, padding: 14, gap: 4 }}>
              <Text style={{ color: c.text, fontSize: 18, fontWeight: '700' }}>
                {pending.length ? `${pending.length} drafts ready` : 'All caught up'}
              </Text>
              <Text style={{ color: c.muted }}>{minutesSaved} min of manual work avoided today</Text>
            </View>
            {batchApprovable.length > 1 ? (
              <View style={{ flexDirection: 'row' }}>
                <Button label={`Approve ${batchApprovable.length} routine drafts`} onPress={approveRoutine} />
              </View>
            ) : null}
          </View>
        }
        renderSectionHeader={({ section }) => (
          <Text style={{ color: c.muted, fontWeight: '600', textTransform: 'uppercase', fontSize: 12, marginTop: 8 }}>
            {section.title}
          </Text>
        )}
        renderItem={({ item }) => <ActionCard action={item} />}
        ListEmptyComponent={<Empty title="Nothing to approve" body="New drafts appear here as the AI prepares them." />}
      />
    </>
  );
}
