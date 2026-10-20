import React from 'react';
import { Alert, Pressable, Text } from 'react-native';
import { useSession } from '@/context/SessionContext';
import { useColors } from '@/theme';

export function SignOutButton() {
  const c = useColors();
  const { signOut } = useSession();
  const confirm = () =>
    Alert.alert('Sign out?', undefined, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: signOut },
    ]);
  return (
    <Pressable onPress={confirm} accessibilityRole="button" hitSlop={8}>
      <Text style={{ color: c.primary, fontWeight: '600' }}>Sign out</Text>
    </Pressable>
  );
}
