import React from 'react';
import { Image, Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { useColors } from '@/theme';

/** Photo when there is one; the web's initials avatars are SVG data URIs, which Image can't draw. */
export function Avatar({ name, uri, size = 40 }: { name: string; uri?: string; size?: number }) {
  const c = useColors();
  const box = { width: size, height: size, borderRadius: size / 2 };
  if (uri?.startsWith('http')) return <Image source={{ uri }} style={box} accessibilityIgnoresInvertColors />;
  const initials = name.replace(/^Dr\.?\s+/i, '').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]!.toUpperCase()).join('');
  return (
    <View style={[box, { backgroundColor: c.primary, alignItems: 'center', justifyContent: 'center' }]}>
      <Text style={{ color: c.onPrimary, fontWeight: '600', fontSize: size * 0.38 }}>{initials || '?'}</Text>
    </View>
  );
}

export function Card({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  const c = useColors();
  return <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }, style]}>{children}</View>;
}

export function Badge({ label, color }: { label: string; color: string }) {
  return (
    <View style={[styles.badge, { borderColor: color }]}>
      <Text style={[styles.badgeText, { color }]}>{label}</Text>
    </View>
  );
}

export function Button({ label, onPress, variant = 'primary', disabled }: {
  label: string; onPress: () => void; variant?: 'primary' | 'ghost'; disabled?: boolean;
}) {
  const c = useColors();
  const primary = variant === 'primary';
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        styles.button,
        primary ? { backgroundColor: c.primary } : { borderColor: c.border, borderWidth: 1 },
        (pressed || disabled) && { opacity: 0.6 },
      ]}
    >
      <Text style={{ color: primary ? c.onPrimary : c.text, fontWeight: '600' }}>{label}</Text>
    </Pressable>
  );
}

export function Empty({ title, body }: { title: string; body?: string }) {
  const c = useColors();
  return (
    <View style={{ padding: 32, alignItems: 'center', gap: 6 }}>
      <Text style={{ color: c.text, fontWeight: '600', fontSize: 16 }}>{title}</Text>
      {body ? <Text style={{ color: c.muted, textAlign: 'center' }}>{body}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, padding: 14, gap: 8 },
  badge: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, alignSelf: 'flex-start' },
  badgeText: { fontSize: 12, fontWeight: '600' },
  button: { flex: 1, minHeight: 44, borderRadius: 10, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14 },
});
