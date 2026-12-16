import React from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ClinicalProviders } from '@shared/context/ClinicalProviders';
import { SessionProvider, useSession } from '@/context/SessionContext';
import { ToastProvider } from '@/context/ToastContext';
import { useColors } from '@/theme';

function Gate() {
  const { isAuthenticated, isLoading, session, role } = useSession();
  const isPatient = role.shell === 'patient';
  const c = useColors();

  if (isLoading) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: c.bg }}>
        <ActivityIndicator color={c.primary} />
      </View>
    );
  }

  // Keyed on the sign-in, so the next person never sees the last one's approvals.
  return (
    <ClinicalProviders key={session?.signedInAt ?? 'signed-out'}>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg } }}>
        <Stack.Protected guard={isAuthenticated}>
          <Stack.Screen name="index" />
        </Stack.Protected>
        {/* Staff and patients get separate shells, as on the web. */}
        <Stack.Protected guard={isAuthenticated && !isPatient}>
          <Stack.Screen name="(tabs)" />
        </Stack.Protected>
        <Stack.Protected guard={isAuthenticated && isPatient}>
          <Stack.Screen name="(portal)" />
        </Stack.Protected>
        <Stack.Protected guard={!isAuthenticated}>
          <Stack.Screen name="login" />
        </Stack.Protected>
      </Stack>
    </ClinicalProviders>
  );
}

export default function RootLayout() {
  return (
    <SessionProvider>
      <ToastProvider>
        <StatusBar style="auto" />
        <Gate />
      </ToastProvider>
    </SessionProvider>
  );
}
