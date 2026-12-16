# MediAI mobile

Expo / React Native app for both sides of the hospital. Each person signs in to their own shell, as on the web:

- **Staff** (`src/app/(tabs)`): approve the AI's drafted work, see today's schedule, look up a patient.
  The tabs follow the role's `navIds`.
- **Patients** (`src/app/(portal)`): next appointment, past visits, lab results, bills. They can't reach
  staff screens; a staff URL sends them to their home tab.

```sh
cd mobile
npm ci
npx expo start        # i = iOS simulator, a = Android, or scan with Expo Go
```

Leave `EXPO_PUBLIC_SUPABASE_*` unset for the demo (role picker, mock data). Set both (see
`.env.example`) to sign in against the same Supabase project as the web app.

## Shared code

There is no copy of the data layer here. Screens import the web app's `../src` through `@shared/*`:
types, mock data, and the patients / appointments / lab / AI-actions contexts. Connected apps see the same bookings after refresh.
Demo changes stay on the current device for the session. `metro.config.js` makes this work:

- Bare imports from `../src` (`react`, `@supabase/supabase-js`) resolve from `mobile/node_modules`, so there's only one React.
- `lib/supabase`, `context/SessionContext` and `context/ToastContext` are browser-bound, so they
  are swapped for the native versions in `src/lib` and `src/context`, which have the same exports.

If you add a shared module that touches `window`, `document` or `import.meta.env`, give it a native
swap the same way.
