# Patient voice deployment review

**Current status — synthetic data only.** The default demo uses browser speech services. The optional English ElevenLabs demo runs only on the local development server with Supabase settings absent. Connected portal booking disables both browser speech directions. No production voice processor is configured. Missing Supabase configuration starts the demo, so verify the deployment mode before any pilot. Never enter real patient data in demo mode.

## Local ElevenLabs data flow

- After explicit consent the browser requests a WebRTC token for a fixed private demo agent. The loopback development route checks origin, rejects request bodies, limits frequency and authenticates to ElevenLabs with the server key. These checks do not authenticate a patient.
- The ElevenLabs SDK streams audio over WebRTC. The portal uses the speaker role on message events to detect a new turn. It does not persist transcripts or record audio. The provider handles transcription and may retain conversation data depending on the agent settings and contract. The prompt and tools must be configured in the [private agent](elevenlabs-agent.md).
- Scheduling tools return up to three options from the synthetic directory with an option number, doctor, specialty, date and time. They can open a review, never submit a request. Closing the dialog or leaving the tab stops the active session. Connection failures leave typed search available.
- The demo management tool accepts only reschedule, cancel or receptionist. It closes the call before local review. Existing visits and callback details are never returned by the tool. The patient confirms each request on screen. The in-memory reception queue holds a synthetic identifier and any reviewed appointment times. No callback is placed. Demo role switching is for testing only and provides no identity verification.
- A production implementation needs a separate authenticated service and server-enforced authorization. Do not expose the local server to a network or enable this demo against a connected project.

## Before processing real appointment data

Record the owner, review date and evidence for each item in the hospital’s controlled compliance records. Keep patient information and signed agreements out of this repository.

- [ ] Map the flow of identifiable audio, transcripts, replies, appointment details and metadata through the browser, hosting, vendors, logs, monitoring, backups and support systems. Identify which parties handle electronic protected health information. Complete and document the risk analysis and mitigation plan. See [HHS cloud guidance](https://www.hhs.gov/hipaa/for-professionals/faq/may-a-hipaa-covered-entity-or-business-associate-use-cloud-service-to-store-or-process-ephi/index.html) and the [Security Rule summary](https://www.hhs.gov/hipaa/for-professionals/security/laws-regulations/index.html).
- [ ] Confirm applicable business associate agreements and the exact accounts, services and configurations covered. For [Supabase](https://supabase.com/docs/guides/platform/hipaa-projects), verify the signed BAA, HIPAA add-on and High Compliance project settings. For [ElevenLabs Agents](https://elevenlabs.io/docs/eleven-agents/legal/hipaa), verify the signed BAA, Zero Retention Mode, supported model, region and all subprocessors. The application does not verify those settings.
- [ ] Implement an approved speech path with authenticated, short-lived sessions. Keep permanent keys server-side. Disable recording, unnecessary tracing and transcript persistence. Check failure paths and network traffic with synthetic data. Fall back to typed selection when the approved provider is unavailable. Never fall back to browser speech for connected patients.
- [ ] Verify patient identity binding, staff permissions, tenant isolation, session expiry, encryption, protected audit trails for access and changes, and retention and deletion controls. Test cross-account access, interrupted sessions, denied access and stale slots. Keep booking authority in the database and require explicit patient review.
- [ ] Review the wider deployment, including staff dictation, AI drafting, analytics and notifications. Verify incident response, breach assessment, recovery procedures, workforce training and patient-facing disclosures with the hospital’s privacy and security leads before release.

## Regression checks

Run `node tests/elevenLabsBooking.check.mjs` for local token and simulated session checks. Run `node tests/bookingSpeech.check.mjs` to exercise the connected-mode speech block and simulated demo events. Run `node tests/portalBooking.check.mjs` and the disposable database test in `supabase/tests/portal_booking.sql` to check scheduling. These checks cover selected software behavior only.
