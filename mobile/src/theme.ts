import { useColorScheme } from 'react-native';

const light = {
  bg: '#f2f4f8',
  card: '#ffffff',
  text: '#0f172a',
  muted: '#64748b',
  border: '#e2e8f0',
  primary: '#4f46e5',
  onPrimary: '#ffffff',
  success: '#059669',
  warning: '#b45309',
  danger: '#dc2626',
  tint: '#eef2ff',
};

const dark: typeof light = {
  bg: '#0b1020',
  card: '#151b2e',
  text: '#e2e8f0',
  muted: '#94a3b8',
  border: '#26304a',
  primary: '#818cf8',
  onPrimary: '#0b1020',
  success: '#34d399',
  warning: '#fbbf24',
  danger: '#f87171',
  tint: '#1e2545',
};

export type Colors = typeof light;

export const useColors = (): Colors => (useColorScheme() === 'dark' ? dark : light);
