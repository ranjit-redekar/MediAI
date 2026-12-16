import { View } from 'react-native';
import { Empty } from '@/components/ui';
import { SignOutButton } from '@/components/SignOutButton';
import { useColors } from '@/theme';
import { usePortalRecords, usePortalNotice } from '@shared/hooks/usePortalRecords';
import React from 'react';
import { NativeTabs } from 'expo-router/native-tabs';

/** The patient shell: only their own care, no staff tabs. */
export default function PortalLayout() {
  const notice = usePortalNotice();
  const c = useColors();
  const { bills } = usePortalRecords();
  if (notice) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24, backgroundColor: c.bg }}>
        <Empty title={notice.title} body={notice.body} />
        <SignOutButton />
      </View>
    );
  }
  const unpaid = bills.filter(b => b.status !== 'Paid').length;
  return (
    <NativeTabs>
      <NativeTabs.Trigger name="home">
        <NativeTabs.Trigger.Label>Home</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="house" md="home" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="results">
        <NativeTabs.Trigger.Label>Results</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="testtube.2" md="science" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="bills">
        <NativeTabs.Trigger.Label>Bills</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="creditcard" md="receipt_long" />
        {unpaid > 0 ? <NativeTabs.Trigger.Badge>{String(unpaid)}</NativeTabs.Trigger.Badge> : null}
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
