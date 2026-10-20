import React from 'react';
import { NativeTabs } from 'expo-router/native-tabs';
import { useSession } from '@/context/SessionContext';
import { useAIActions } from '@shared/context/AIActionsContext';

export default function TabsLayout() {
  const { role } = useSession();
  const { pending } = useAIActions();
  const sees = (navId: string) => role.navIds.includes(navId);

  return (
    <NativeTabs>
      <NativeTabs.Trigger name="queue">
        <NativeTabs.Trigger.Label>For you</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="sparkles" md="auto_awesome" />
        {pending.length > 0 ? <NativeTabs.Trigger.Badge>{String(pending.length)}</NativeTabs.Trigger.Badge> : null}
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="today" hidden={!sees('appointments')}>
        <NativeTabs.Trigger.Label>Today</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="calendar" md="calendar_today" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="patients" hidden={!sees('patients')}>
        <NativeTabs.Trigger.Label>Patients</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="person.2" md="group" />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
