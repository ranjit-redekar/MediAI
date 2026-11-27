// Native stand-in for src/lib/supabase.ts (swapped in by metro.config.js).
// localStorage (SQLite, unencrypted) keeps the app's own non-secret state; the
// Supabase session, which holds the refresh token, lives in the device keychain.
import 'expo-sqlite/localStorage/install';
import * as SecureStore from 'expo-secure-store';
import { createClient } from '@supabase/supabase-js';
import { AppState } from 'react-native';

// Some iOS releases refuse keychain values over ~2 KB and a session can be larger,
// so each value is stored as numbered chunks plus a count.
const CHUNK = 1800;
const safeKey = (k: string) => k.replace(/[^A-Za-z0-9._-]/g, '_');
const secureStorage = {
  async getItem(key: string) {
    const k = safeKey(key);
    const count = Number(await SecureStore.getItemAsync(`${k}.n`));
    if (!count) return null;
    const parts = await Promise.all(Array.from({ length: count }, (_, i) => SecureStore.getItemAsync(`${k}.${i}`)));
    return parts.some(p => p === null) ? null : parts.join('');
  },
  async setItem(key: string, value: string) {
    const k = safeKey(key);
    await secureStorage.removeItem(key);
    const parts = value.match(new RegExp(`[\\s\\S]{1,${CHUNK}}`, 'g')) ?? [''];
    await Promise.all(parts.map((p, i) => SecureStore.setItemAsync(`${k}.${i}`, p)));
    await SecureStore.setItemAsync(`${k}.n`, String(parts.length));
  },
  async removeItem(key: string) {
    const k = safeKey(key);
    const count = Number(await SecureStore.getItemAsync(`${k}.n`)) || 0;
    await Promise.all([`${k}.n`, ...Array.from({ length: count }, (_, i) => `${k}.${i}`)].map(x => SecureStore.deleteItemAsync(x)));
  },
};

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

/** Same contract as the web: both set → production, either missing → demo. */
export const supabase = url && key
  ? createClient(url, key, {
      auth: { storage: secureStorage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: false },
    })
  : null;
export const isDemo = supabase === null;

// Sessions saved before the keychain move sit unencrypted in SQLite: drop them (one more sign-in).
for (let i = localStorage.length - 1; i >= 0; i--) {
  const k = localStorage.key(i);
  if (k && /^sb-.+-auth-token/.test(k)) localStorage.removeItem(k);
}

// Token refresh only while the app is in the foreground.
AppState.addEventListener('change', state => {
  if (!supabase) return;
  if (state === 'active') supabase.auth.startAutoRefresh();
  else supabase.auth.stopAutoRefresh();
});
