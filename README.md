# MediAI — AI-Powered Hospital Admin (Preview)

MediAI is a React + TypeScript command center for hospital operations: dashboards, patient and
doctor workspaces, scheduling, billing, pharmacy, laboratory, and an AI intelligence layer that
surfaces risk before it becomes an incident.

---

## ⚠️ About this repository

**Use synthetic data only.** This preview includes an in-memory clinical demo
and an optional Supabase backend shared by the web, mobile and desktop apps. The connected
workflows still need clinical, privacy and deployment validation. Free-text notes
and requests sent for AI drafting can contain identifying information.

### 📩 Requesting the complete application

**For the complete application — full source, backend
services, API integration, deployment setup, and licensing — please contact me directly.**

> **Contact:** Ranjit Redekar · [ranjitredekar8@gmail.com](mailto:ranjitredekar8@gmail.com)

Please get in touch before using this in a commercial or production setting.

---

## The concept

Hospital software has spent a decade getting better at *showing* people work. A ward round
generates a dozen notifications, a risk score, a dashboard tile, and a report — and at the end of
it a human still has to open a booking screen and type the appointment in themselves. The software
found the problem. The person still does the job. Every "AI-powered" layer added this way makes
the day *longer*: it adds a thing to read before the work starts.

**MediAI is built on the opposite bet — the AI should arrive with the work already done, and the
human's job should be to say yes.**

When an agent spots a deteriorating cardiac patient, it does not surface an alert reading
"cardiology consult recommended within 48 hours". It picks the specialist, checks their actual
rota, holds a slot, fills in the details, and puts one button in front of you:

> **Book specialist consult** — Dr. Maria Garcia · Cardiology · Thu 4 Sep, 10:30
> *Why this?* · **Edit** · **Dismiss** · **Approve**

Everything else in the product falls out of that one decision:

1. **Review before execution.** Structured drafts support specific actions. Free-text suggestions stay advisory.
   The approval queue counts the manual minutes each one removes, because that — not how much the
   system can tell you — is the measure of whether it works.
2. **One queue, not an inbox *and* a to-do list.** An alert you cannot act on is not worth a
   notification, so the notification *is* the action. The Approvals page is the only queue:
   the dashboard shows a slice of it and the header bell opens it.
3. **Clinical judgment stays human.** Medication and monitoring changes are flagged
   `Clinician sign-off`, deliberately excluded from bulk approval, and signable only by a doctor
   (medication) or a doctor or assistant doctor (monitoring) — never by an administrator, nurse,
   or pharmacist, whatever their queue. Administrative work —
   booking, referrals, labs, outreach, enrolment — clears in one click. Where that line sits is a
   product decision, not a settings toggle.
4. **The role subtracts work.** A pharmacist signs in to their stock drafts and a five-item
   sidebar, not every draft and thirteen nav entries belonging to other people. Signing in
   as a role removes what isn't yours rather than greying it out.
5. **Reasoning is available, never mandatory.** Every draft can explain the specialty match, the
   slot choice, and the signal it came from. You read it when you doubt it — not every time.

## Information design

Screens are built to answer one question first, then get out of the way. Three rules:

1. **Action before ambience.** The dashboard opens with what needs approving, not with charts.
   Nothing shows a chart or a number it can't back with real data.
2. **One decision per screen.** Login asks who you are — everything else on that page is a
   consequence of that choice, shown live rather than described.
3. **Collapsed rows carry three signals, not nine.** An AI insight row shows urgency, patient, and
   whether work is outstanding. Confidence and timing appear when you open it.

Nothing was deleted to achieve this — detail moved to where it is actually read, and content that
appeared on two screens now appears on one.

## Roles

Eight roles, chosen at login. The role is not a label — it changes the sidebar, the dashboard, the
command palette, the routes you may open, and **which drafted actions reach your queue**.

| Role | Username | Password | Approves | Queue |
| --- | --- | --- | --- | --- |
| Administrator | `admin@mediai.com` | `Admin@123` | Everything administrative — sees clinical drafts, can't sign them | 12 |
| Doctor | `doctor@mediai.com` | `Doctor@123` | Everything, including medication | 18 |
| Assistant Doctor | `assistant@mediai.com` | `Assist@123` | Everything **except** medication | 14 |
| Nurse | `nurse@mediai.com` | `Nurse@123` | Outreach, education, visits | 7 |
| Pharmacist | `pharmacist@mediai.com` | `Pharma@123` | Stock: expired-batch quarantine and reorders | 28 |
| Lab Technician | `lab@mediai.com` | `Lab@123` | Lab orders only | 2 |
| Receptionist | `reception@mediai.com` | `Front@123` | Bookings, referrals, outreach | 4 |
| Patient | `patient@mediai.com` | `Patient@123` | — (own portal) | — |

Each role has its own sign-in. Selecting a role on the login screen fills its credentials, and the
fields stay editable — the username you submit decides which workspace you land in, so the picker
is a shortcut rather than the authority. These are demo values checked in the browser; there is no
authentication behind them.

The role does not add a permissions screen — it removes work. See **The concept**, point 4.

Three details worth calling out:

- **Assistant Doctor vs Doctor is a real distinction, not cosmetic.** Residents get the full
  clinical picture but cannot sign medication orders — those drafts route to the attending instead.
- **Drafts belonging to another role stay visible but locked** ("Not your queue"), so nobody is left
  wondering where an action went.
- **Patients get a different shell entirely.** `PortalLayout` has no sidebar, no command palette —
  just their next visit, results, prescriptions, and bills. An admin
  console with most items hidden still reads like an admin console.

Switch roles from the account menu without signing out, which makes the differences easy to demo.

## Onboarding and EHR connections

The web app shows a role-specific guide on each user's home screen. **Start tour** opens the actual work screens. Save edits on each screen before marking a step done. Steps can be skipped or revisited from **Checklist**. Progress is kept in this browser by hospital, role and connected account. Replay the tour in Settings or, for patients, in the portal.

Hospital administrators manage both switches in **Settings → Connections**. They work independently.

- **Built-in EHR** defaults to on. Turning it off blocks new chart entries and signed visit filing. Existing history remains readable. Visit operations, lab reviews, scheduling and billing continue. Pending chart filing drafts are hidden until re-enabled.
- **External EHR** defaults to off. Turn it on and save to select multiple [CareConnect profiles](docs/ehr-sync.md). Optionally set a fixed HTTPS sign-in URL to show an external link on staff patient profiles. The link opens without a referrer, credentials or patient parameters. This does not implement single sign-on, FHIR synchronization or data import.

Apply migrations through `20261217020000_portal_booking.sql` for connected use. Connected settings are hospital-wide, versioned and audited. Missing configuration access disables filing in the web app until settings can load. Demo settings use browser storage and are cleared at demo logout. Use synthetic data only.

## Web operations

Use synthetic data throughout. The default demo keeps records and notification read state in memory. Dashboard layout and alert thresholds are device preferences. The new screens are in the web app, including its small-screen layout.

- Use **Customize** on the dashboard to hide and reorder widgets by dragging or using arrow buttons. Open **Command center** for the current worklists, stock watch, requests and recent administrator audit history.
- Open the bell to read or swipe away unread indicators. **Automate alerts** sets a queue threshold and expiry window for eligible roles. Reading a group never approves or changes its underlying tasks.
- **Analytics** compares the selected period with the preceding period of equal length. Select a day to open its records and follow a row to **Patient 360°**.
- **Patient queue** orders urgent visits first and then by arrival time. Wait estimates assume a single queue and the selected minutes per person. Scan an in-person booking QR with a keyboard scanner into the search box on the visit date. The code is a booking lookup only. Verify identity before check-in.
- **Bed management** groups labels such as `North / 101` by ward. Administrators and nurses can create beds, assign a patient and release a bed for cleaning. The demo has 16 sample beds. Connected hospitals start empty.
- Portal change requests stay open until staff review them. Closing a request leaves the booking untouched. A trusted operator can provision a time-limited, read-only family schedule after verifying authorization. The service-only `family_access` table requires a workspace, caregiver account UUID, dependent patient UUID and expiry timestamp. Delete the grant to revoke future reads.
- The privacy button hides the display. Use sign-out before leaving the device. Connected web sessions warn after 14 idle minutes and initiate sign-out at 15 minutes. This browser timer does not set a server session lifetime. Reconnect before editing offline records.

### English ElevenLabs demo

Use fictional details only, in a private space. ElevenLabs receives live microphone audio, including anything said nearby. The demo cannot redact speech before transmission. API usage may incur charges.

1. Follow the [private agent setup](docs/elevenlabs-agent.md) to configure the English prompt and three client tools. Set `ELEVENLABS_DEMO=1`, `ELEVENLABS_API_KEY` and `ELEVENLABS_AGENT_ID` in the ignored `.env.local`. Leave both Supabase variables empty. Never prefix these credentials with `VITE_`.
2. Restart `npm run dev` and open the printed localhost URL. Select **Patient → Find a time → Check availability → English → Talk with ElevenLabs**. Read the disclosure, check the box, then select **Start call** and allow the microphone.
3. Try “Can I see a cardiologist tomorrow afternoon?” Change the day, ask for more options or pick one. Choosing an option ends the call and opens a separate review. **Confirm request** saves a simulated request in memory. No appointment is reserved.
4. Use **Mute** or **End call** as needed. Closing the dialog, hiding the tab or reaching five minutes also closes the client session. Disable the demo by removing the opt-in flag and restarting the server.

The local Vite middleware obtains a [WebRTC token](https://elevenlabs.io/docs/eleven-agents/api-reference/conversations/get-webrtc-token) for the configured agent. ElevenLabs voice is excluded from production builds and unavailable with Supabase. Keep the development server local. See the [privacy review](docs/patient-voice-privacy.md) before any deployment.

Run `node tests/elevenLabsBooking.check.mjs` for simulated HTTP, SDK lifecycle and tool checks. For a browser simulation run `node tests/elevenLabsDemo.mjs` and follow the same steps on the printed localhost URL. The fixture substitutes a local SDK stub and blocks microphone and camera access. Check the three cardiology slots, try **Mute** and **Unmute**, then **Simulate option two**. Confirm that the second visit opens for review. Stop the test server with Ctrl+C.

### Synthetic visit changes and receptionist handoff

In **Patient → Find a time**, choose **Reschedule**, **Cancel visit** or **Receptionist**. You can also use English speech or text after **Check availability**. Try “Move my appointment”, “Cancel my visit” or “Speak to reception”. ElevenLabs ends the call before showing existing visits. Pick a visit on screen and review any change. Rescheduling offers available times with the same doctor. Receptionist handoff queues a simulated callback without placing a call.

After confirming, select **Done → Switch to demo reception**. In **Command center**, apply the new time, confirm cancellation or complete the simulated callback. Closing a request alone leaves the appointment unchanged. The queue and appointment edits live in memory and reset on refresh or sign-out. Use the account menu to switch roles in the same tab.

Run `node tests/demoVisit.check.mjs` to check eligibility and conflicting changes.

### Browser speech and text booking

In the synthetic demo, sign in as Patient, then open **Find a time → Check availability**. Choose English, Hindi or Marathi and tap the microphone for each turn. Try “Cardiology tomorrow”, “कल हृदय रोग विशेषज्ञ” or “उद्या हृदयरोग तज्ज्ञ”. Follow up with “option two”, “दूसरा विकल्प” or “दुसरा पर्याय”. Review the clinic time and tap **Confirm request**. Typing and buttons work without a microphone. The assistant recognizes a limited set of scheduling phrases. Voice recognition and playback depend on browser and device language support. Clinic names, specialties and some controls remain in English.

In English, try “Cardiology Friday after two” and choose AM or PM. Follow up with “Actually, Monday morning” to keep cardiology selected. “After” and “before” exclude the stated time. “From” and “by” include it. Weekdays refer to the closest occurrence, including today. “Next” skips today if it is the named day. When the window is unavailable, **Other times** clears the day and time while keeping the practitioner or specialty. **All times** clears every preference.

Use synthetic data only. Browser speech services may process audio and spoken replies remotely. MediAI sends the selected slot to Supabase without a transcript or recording. The browser speech demo uses scheduling rules and needs no AI API key. New booking requests last only while the portal is mounted.

Connected accounts use text and buttons only. The appointment assistant disables both browser speech recognition and synthesis because their processing destinations are outside the booking service’s control. Keep all modes synthetic until the [patient voice deployment review](docs/patient-voice-privacy.md) is complete.

Connected mode requires the portal booking migration, a linked patient account and hospital-provided appointment slots. Search covers the next 100 eligible slots across specialties. Requests appear in Approvals. A pending request does not reserve the slot. Staff approval rechecks availability and creates the in-person visit.

Run `node tests/portalBooking.check.mjs` for search checks and `node tests/bookingSpeech.check.mjs` for multilingual commands and simulated speech events. Run `supabase/tests/portal_booking.sql` on a disposable migrated database to check permissions, conflicts, duplicate submission and approval.

### Connected setup and verification

Apply migrations through `20261217020000_portal_booking.sql` in order. Only `workspace_updates` (workspace ID and counter) needs Realtime publication. Clinical changes trigger role-scoped reads. A visible tab polls every minute as a fallback and on reconnect, with refresh deferred during form editing. The portal uses polling. The administrator audit panel shows the latest 100 recorded events.

Deploy the optional `shift-report` function with the configured Anthropic API key and an accessible `REPORT_MODEL`. Generating a draft sends the displayed numeric counters under fixed labels. Review the output against those counters. The server caps report reservations at 30 per hospital per hour. The demo shows a local briefing. No external delivery is performed.

Run `node tests/operations.check.mjs` and `node tests/screens.check.mjs` with demo settings. Run `supabase/tests/operations.sql` only in an isolated migrated test database. The SQL fixtures roll back. The existing local Edge Function stub suite also exercises shift reports.

## MediAI Copilot

Open the floating **Copilot** button in the staff web app. Try “Show my appointments
today”, then “What about tomorrow?” and “Completed”. On a patient profile, eligible
roles can view recent recorded visits. The assistant links back to the source screens.

The browser matches English questions to supported reports using local rules and
example similarity. It reads the current workspace snapshot. It cannot answer arbitrary
questions, give clinical advice or approve work. Refresh connected records before
relying on a time-sensitive count. The last eight turns stay in memory and are
cleared on close, navigation or a session change.

**Prepare a booking** opens a form for review in demo mode. In connected mode,
eligible staff can explicitly submit a separate scheduling request to the existing
`draft-actions` AI service. This produces a draft for review in Approvals. The
conversation itself is not submitted. Use synthetic data only.

Dictation is optional in supporting browsers. The browser may send audio to its speech service. Use generic commands only. For authorized roles, the local document tool ranks up to four verbatim excerpts from pasted text or a plain text file up to 32 KB. It can omit context and does not interpret clinical findings.

Run `node tests/copilot.check.mjs` for role and report checks.

## Key Features

- **Unified shell** — responsive sidebar + header, compact mode, skip-to-content link, and a
  keyboard-first command palette (`⌘K` / `Ctrl+K`).
- **Command palette** — fuzzy search across patients, doctors, modules, and quick actions, with
  full arrow-key navigation and `↵` to open.
- **Dashboards that open on work** — the approval queue first, then the day's list for roles that
  run a clinic. No KPI tiles to scroll past.
- **Today** — every in-person patient in the building, from arrival through consultation to the
  medical store, built from the same appointment book as every other screen. All mock dates are
  anchored to the current date at load, so the demo never drifts into the past.
- **Patients & doctors** — rosters sorted riskiest-first, and patient pages that lead with allergies
  and the AI drafts for that patient, approvable in place. Patients are archived, never deleted.
- **Appointments** — calendar and agenda views, rich filtering, and full booking/edit flows.
- **Billing** — sortable invoice ledger, an overdue-first alert banner, and a detailed invoice modal
  with line items, totals and "Record payment". Every finished visit drafts its invoice
  (consultation fees and dispensed medicines at the prices on file, 8% tax), and each overdue
  invoice drafts a reminder email that opens in your mail app to send — approved one at a time.
- **Pharmacy** — a 200-line formulary in a sortable, paged table that opens on the items needing
  action (expired, out, below each item's own reorder level). Status is derived from stock and
  expiry, never stored; add items and receive deliveries in place; quarantine and reorder drafts
  are approvable from the row or the queue.
- **Laboratory** — order queue with expandable results and critical-value flagging.
- **Approvals** — every AI-drafted action in one place, grouped by patient with what the AI
  noticed shown above, batch approve for non-clinical work, inline editing, per-action reasoning,
  and undo for whoever decided, within 10 minutes.
- **Work drafted from what already happened** — a finished consultation drafts its visit record
  (diagnosis, notes, prescription) for the doctor to sign; a follow-up date with nothing booked
  drafts the booking; a no-show drafts a rebooking with a call script; a new lab result drafts its
  release to the patient with a plain-language note (results stay hidden from the portal until a
  clinician signs), plus a follow-up booking when something is out of range. Removing a doctor
  drafts their upcoming bookings over to another doctor in the same specialty, at the same time when
  one is free. New bookings opened from a patient, doctor or calendar day start filled in. No two
  drafts offer the same slot.
- **Team** — who can sign in and who has been invited. Invitees create their account at `/join`;
  an administrator can remove someone's access, which takes effect immediately.
- **Drug safety** — one allergy matcher (by drug and by class, however the allergy is written) runs
  at prescribing, in visit records, at the medical store, on AI medication drafts, and in the drafting
  function, which drops allergic drafts. Drugs to avoid in pregnancy are skipped in suggestions and
  need a second pick to prescribe. Consultations need a diagnosis, and only a doctor signs a
  prescription for the store.
- **Light and dark themes** — light by default, both checked against WCAG AA text contrast.
- **Login that previews the app** — every role has its own username and password. Picking one fills
  the credentials and renders a live miniature of that person's workspace — their real sidebar and
  their real approval queue, built from the same data the app runs on. Arrow keys walk the roles.
- **Patient portal** — a separate, minimal shell: next visit, lab results with plain-language
  flags, prescriptions and bills. Changes go through the clinic by phone until messaging exists.

## Design System

All colors, surfaces, borders, shadows, and radii are CSS custom properties defined in
`src/index.css`. Components read semantic tokens (`text-app`, `text-app-muted`, `bg-[var(--surface-2)]`)
rather than hard-coded colors, so a new theme is a block of variable overrides and requires no
component changes.

Shared primitives live in `src/components/ui`:

| Component | Purpose |
| --- | --- |
| `GlassCard`, `GlassButton`, `GlassBadge` | Core surfaces and controls |
| `GlassInput`, `GlassSelect`, `SearchInput` | Form and search fields |
| `GlassModal` | Accessible dialog — focus trap, `Esc` to close, scroll lock, focus restore |
| `EmptyState` | Standard empty/filtered-out state with a way out |
| `FilterTabs` | Segmented status filters used across list pages |
| `DataTable` (`SortableHeader`, `useSort`) | Sortable table headers with `aria-sort` |
| `Skeleton`, `RouteFallback` | Loading placeholders for code-split routes |
| `StatCard`, `MiniStat`, `Sparkline` | Animated metric tiles |
| `AIActionCard` | One drafted action — approve, edit, dismiss, or read the reasoning |
| `AIActionQueue` | Dashboard slice of the approval queue (the full view is `pages/Approvals`) |
| `RoleGuard` | Blocks routes outside a role, with an explanation rather than a blank page |
| `PortalLayout` | The patient-facing shell — no admin chrome |

## Accessibility

- Skip-to-content link and a focusable `<main>` landmark
- Focus trap, `Esc`, scroll lock, and focus restoration in modals
- `aria-sort` on sortable columns, `role="listbox"`/`option` in the command palette
- Labelled icon-only buttons throughout
- Visible focus rings via a shared `.focus-ring` utility
- Full `prefers-reduced-motion` support — all animation is disabled when requested

## Tech Stack

- React 19 + React Router 7 (lazy-loaded routes)
- TypeScript (strict, bundler resolution)
- Vite 8 build tooling
- Tailwind CSS 3.4 layered over CSS custom properties
- Recharts for charts, Lucide for icons
- ESLint flat config, PostCSS/Autoprefixer, `clsx` + `tailwind-merge`

## Getting Started

### Prerequisites

- Node.js **22.24.0** (CI) or **24** and npm. Web, mobile and desktop each have an npm lockfile.

### Installation & Scripts

```sh
npm ci               # install locked dependencies
npm run dev          # start the Vite dev server with HMR
npm run build        # type-check + production build
npm run preview      # preview the built app locally
npm run lint         # run ESLint
```

### Check dependencies before pushing

Run `./.githooks/pre-push --check` to validate the web and mobile lockfiles in
your working tree. To enable automatic checks in a clone with the default Git
hooks directory, run `cp -n .githooks/pre-push .git/hooks/pre-push`. If you already
use a pre-push hook, integrate the check into it instead.

Each branch push checks the outgoing commit with a Linux x64 dry run of
`npm ci` using Node 22.24.0 and npm 10.9.9. The first run may download these
tools. The check uses temporary copies and leaves installed dependencies alone.
When changing dependencies, commit the manifest and lockfile together.

### Performance

Routes are code-split with `React.lazy`, so the initial bundle carries only the shell. Recharts
loads on demand, which keeps it off the login screen entirely.

| | Initial JS (gzip) |
| --- | --- |
| Single bundle | ~291 kB |
| Code-split | ~96 kB |

## Desktop preview

MediAI Desktop bundles the React workspace in Electron. It runs without a local web server.
Use Node.js 24 and run these commands from the repository root after `npm ci`.

```sh
npm run desktop:setup
npm run desktop:start
npm run desktop:test
npm run desktop:package
```

The package appears under `desktop/release/` for the build machine's OS and CPU.
Open MediAI.app on macOS, MediAI.exe on Windows or the MediAI executable on Linux.
Keep the Windows and Linux package directories intact. The manual **Desktop previews**
GitHub Actions workflow builds all three platforms. These are development previews
without automatic updates or production signing. Mac builds use an ad hoc signature.

Desktop keeps its own session and preferences. Use synthetic data only. For a connected
build, set the same Supabase values as the web app and set `VITE_PUBLIC_APP_URL` in
`.env.desktop.local` to your deployed HTTPS web app including its base path.
Allow the site, join page and account recovery URLs in Supabase Auth. Email links
open the web app. Sign in separately on desktop after verifying your account.

## Deploying to GitHub Pages

The repo ships with a Pages workflow at `.github/workflows/deploy.yml`. Every push to `main`
builds and publishes automatically.

**One-time setup** — in the repository, go to **Settings → Pages** and set **Source** to
**GitHub Actions**. Nothing deploys until this is done; it cannot be set from a commit.

The site then lives at **https://ranjit-redekar.github.io/MediAI/**.

### How the sub-path is handled

Pages serves project sites from `/<repo>/`, which breaks three things by default. All three are
already handled:

| Problem | Fix |
| --- | --- |
| Assets 404 under the sub-path | `base: '/MediAI/'` in `vite.config.ts` |
| Router doesn't know about the prefix | `<BrowserRouter basename={import.meta.env.BASE_URL}>` |
| Deep links 404 on refresh (no server rewrite) | Build emits `404.html` as a copy of `index.html`, so Pages serves the SPA shell and the router takes over |

A `.nojekyll` file is emitted too, otherwise Pages strips Vite's `_`-prefixed asset files.

### Deploying somewhere else

The base path is overridable, so a custom domain or user site (`<user>.github.io`) works without
editing the config:

```sh
BASE_PATH=/ npm run build
```

### Checking the build locally

`npm run preview` serves at the same sub-path the deployed site uses, so deep links and asset
paths behave exactly as they will in production:

```sh
npm run build && npm run preview   # → http://localhost:4173/MediAI/
```

## Demo vs connected mode

The same build runs in two modes, chosen by environment variables:

| | Demo (default) | Connected |
| --- | --- | --- |
| Trigger | `VITE_SUPABASE_*` unset | `VITE_SUPABASE_URL` + `VITE_SUPABASE_PUBLISHABLE_KEY` set |
| Sign-in | Role picker, demo credentials | Supabase Auth (email + password) |
| Hospital, invites | This browser's `localStorage` | Postgres, isolated per hospital by row-level security |
| Joining a hospital | Pick a role | Invited staff create an account at `/join`; a confirmed email claims the invite (`accept_invites()`) |
| AI drafts | Built from mock insights | `draft-actions` Edge Function (Claude Opus 5.5) → `ai_actions` table |
| Approvals | In memory | `decide_action()` — the database checks the signer's role (medication: doctors only), decides only pending drafts, lets only the decider undo within 10 minutes, and appends to `ai_action_log` |
| Removing access | — | `remove_member()` — admins only, never themselves |
| Clinical data | Mock | Workspace data via `clinical_snapshot` and `save_clinical`. Drafting reads the stored patient summary. |

### Patient accounts in connected mode

Apply the patient identity migration before signing in as a patient. Provisioning
is a trusted backend operation. After verifying the account and patient identity,
create a `workspace_members` row with role `patient`, create or select the hospital's
`patients` row, and insert the matching `workspace_id`, Auth `user_id` and
`patient_id` into `patient_accounts` in one transaction. Staff invitations do
not create patient links. Removing membership removes the link but preserves the
patient record. Sign in again after linking to refresh the profile.

Connected portals display the linked profile or a message to contact the clinic.
Linked patients can see their appointments, bills and released lab results.

### Connected appointment bookings

Follow the rollout order below. Set each workspace's `time_zone` (default UTC) and
provision `appointment_slots` through a trusted backend using a workspace ID,
the same doctor ID used by the manual calendar, doctor name, specialty and a `starts_at` timestamp with offset.
Slots start on the hour or half hour in hospital time. Close a slot by setting
`available` to false. Provision a new slot for a changed time.

In web Appointments, an administrator, doctor or assistant doctor can select a
hospital patient and describe a scheduling preference. The model receives the
request and the next 100 available slots. The server resolves the returned slot
ID and saves a pending draft. A suggestion does not reserve the slot. Staff
review the exact time in Approvals. A conflict leaves the draft pending.
Undo by the original approver within ten minutes cancels a future booking and
returns the draft to pending. The staff web app listens for workspace changes and polls as a fallback.

Connected bookings appear in the hospital calendar and mobile Today view.
Manual appointments share the same calendar. Scheduling checks for both doctor
and patient conflicts. General patient-summary drafts exclude bookings and referrals.

### Run connected mode locally (needs Docker)

```sh
npx supabase start                        # local Postgres + Auth, applies supabase/migrations
cp .env.example .env.local                # paste PUBLISHABLE_KEY from `npx supabase status`
npm run dev
node supabase/tests/tenancy.check.mjs     # tenant isolation, invites, and who may sign which draft
```

The drafting function calls Claude. Serve it with a key, or with a stub for the checks:

```sh
# real calls (billed to the key's account)
echo 'ANTHROPIC_API_KEY=sk-ant-...' > supabase/functions/.env   # gitignored
npx supabase functions serve --env-file supabase/functions/.env

# no key: the check runs its own stub model on port 54499
printf 'ANTHROPIC_API_KEY=stub\nANTHROPIC_BASE_URL=http://host.docker.internal:54499\n' > /tmp/stub.env
npx supabase functions serve --env-file /tmp/stub.env
node supabase/tests/draft-actions.check.mjs
```

In a hosted project: `npx supabase secrets set ANTHROPIC_API_KEY=...` then
`npx supabase functions deploy draft-actions`.

`node tests/safety.check.mjs` covers the UI-side rules (sign-off, stock, allergies, pregnancy, dates,
booking) without any backend, and runs in CI before every deploy.

Secrets (Supabase secret key, Stripe, Claude) never go in the frontend or this repo — they live in
Supabase project secrets and are read by Edge Functions only.

## Connected rollout and workflow limits

The [EHR synchronization design](docs/ehr-sync.md) covers planned CareConnect
integration. The current connected mode uses Supabase only.

1. Apply all migrations in timestamp order through
   `20261216080000_clinical_writes.sql` in a development project.
2. Configure the AI secret and deploy the matching `draft-actions` function before
   updating either client. Set the hospital time zone, assign staff roles and
   provision patient links and appointment slots as described above.
3. Use synthetic profiles to validate role permissions, approvals, undo and
   concurrent edits before considering any wider rollout.

The shared clinical store batches related edits. A conflicting write rolls back
the batch and reloads server data. The web app refreshes in the background outside editing forms.
Clinical edits in demo mode last only for the current session.

- Lab approvals create same-day orders from the shared catalogue. Collection
  prevents order undo. Results need clinician review before release.
- Completed visits produce record and invoice drafts. Doctors sign prescriptions
  on transfer to pharmacy. Approving a medication suggestion alone cannot prescribe.
- Dispensing consumes one stock unit per medicine line. Invoices use consultation
  fees, dispensed items and an assumed 8% tax. Payment status is recorded locally
  in the hospital database. No payment processor is connected.
- Reorders are internal requests. No supplier orders or outreach emails are sent.

GitHub Actions runs web lint, safety checks and build, mobile lint and type
checking, and local Supabase tenancy and drafting checks using a model stub.
Pages deployment on main depends on all three jobs. Deploy the database and
Edge Function separately.

---

© Ranjit Redekar. UI preview — **contact me for the complete application.**
