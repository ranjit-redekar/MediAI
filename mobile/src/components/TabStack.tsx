import React from 'react';
import { Stack } from 'expo-router';
import { useColors } from '@/theme';

/** Each tab is its own stack, so it gets a header and can push detail screens. */
export default function TabStack() {
  const c = useColors();
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: c.bg },
        headerTintColor: c.text,
        headerShadowVisible: false,
        contentStyle: { backgroundColor: c.bg },
      }}
    />
  );
}
