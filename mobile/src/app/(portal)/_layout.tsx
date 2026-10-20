import React from 'react';
import { NativeTabs } from 'expo-router/native-tabs';
import { bills } from '@shared/data/billing';
import { PORTAL_PATIENT_ID } from '@shared/data/accessRoles';

/** The patient shell: only their own care, no staff tabs. */
export default function PortalLayout() {
  const unpaid = bills.filter(b => b.patientId === PORTAL_PATIENT_ID && b.status !== 'Paid').length;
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
