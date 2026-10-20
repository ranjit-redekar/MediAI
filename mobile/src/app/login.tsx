import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ACCESS_ROLES, STAFF_ROLES } from '@shared/data/accessRoles';
import type { AccessRole } from '@shared/types/access';
import { useSession } from '@/context/SessionContext';
import { Button, Card } from '@/components/ui';
import { useColors } from '@/theme';

export default function Login() {
  const { isDemo, signInAs, signIn } = useSession();
  const c = useColors();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    setError(await signIn(email, password));
    setBusy(false);
  };

  const heading = { color: c.muted, fontWeight: '600' as const, textTransform: 'uppercase' as const, fontSize: 12, marginTop: 4 };
  const roleCard = (role: AccessRole) => (
    <Pressable key={role.id} onPress={() => signInAs(role.id)} accessibilityRole="button">
      {({ pressed }) => (
        <Card style={{ opacity: pressed ? 0.6 : 1 }}>
          <Text style={{ color: c.text, fontWeight: '600', fontSize: 16 }}>{role.shell === 'patient' ? role.demoUser.name : role.name}</Text>
          <Text style={{ color: c.muted }}>{role.persona}</Text>
        </Card>
      )}
    </Pressable>
  );

  const input = { borderWidth: 1, borderColor: c.border, borderRadius: 10, padding: 12, color: c.text, backgroundColor: c.card };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: 20, gap: 16 }} keyboardShouldPersistTaps="handled">
          <View style={{ gap: 4, marginTop: 24 }}>
            <Text style={{ color: c.text, fontSize: 30, fontWeight: '700' }}>MediAI</Text>
            <Text style={{ color: c.muted }}>Your hospital, in your pocket.</Text>
          </View>

          {isDemo ? (
            <>
              <Text style={{ color: c.muted }}>Demo — pick who to sign in as:</Text>
              <Text style={heading}>Patient</Text>
              {ACCESS_ROLES.filter(r => r.shell === 'patient').map(roleCard)}
              <Text style={heading}>Hospital staff</Text>
              {STAFF_ROLES.map(roleCard)}
            </>
          ) : (
            <Card>
              <TextInput
                style={input} placeholder="Email" placeholderTextColor={c.muted}
                autoCapitalize="none" autoComplete="email" keyboardType="email-address" textContentType="emailAddress"
                value={email} onChangeText={setEmail} accessibilityLabel="Email"
              />
              <TextInput
                style={input} placeholder="Password" placeholderTextColor={c.muted}
                secureTextEntry autoComplete="password" textContentType="password"
                value={password} onChangeText={setPassword} onSubmitEditing={submit} accessibilityLabel="Password"
              />
              {error ? <Text style={{ color: c.danger }} accessibilityLiveRegion="polite">{error}</Text> : null}
              <View style={{ flexDirection: 'row' }}>
                <Button label={busy ? 'Signing in…' : 'Sign in'} onPress={submit} disabled={busy || !email || !password} />
              </View>
            </Card>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
