// Native stand-in for src/lib/supabase.ts (swapped in by metro.config.js).
// Gives the app a synchronous localStorage, which Supabase and the session use.
import 'expo-sqlite/localStorage/install';
import { createClient } from '@supabase/supabase-js';
import { AppState } from 'react-native';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

/** Same contract as the web: both set → production, either missing → demo. */
export const supabase = url && key
  ? createClient(url, key, {
      auth: { storage: localStorage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: false },
    })
  : null;
export const isDemo = supabase === null;

// Token refresh only while the app is in the foreground.
AppState.addEventListener('change', state => {
  if (!supabase) return;
  if (state === 'active') supabase.auth.startAutoRefresh();
  else supabase.auth.stopAutoRefresh();
});
