# EHR synchronization design

Phase 1 defines a proposed exchange format. No connection is enabled. The
[contract](../src/integrations/clinicalContract.ts) is independent of React and
database types. The [field inventory](../src/integrations/clinicalMapping.ts)
classifies the current MediAI collections and selected nested models. TypeScript
checks their keys during the web build. A field classification identifies its
destination for design review. It grants no permission to read or send data.

## Adding a feature

1. Identify the owning resource, external field, units, identifier and lifecycle.
   Mark display projections as derived and private workflow fields as local.
2. Define supported directions and a single authority per resource and clinic.
   Start disabled, then enable import only for verified connector capabilities.
   Reject unsupported settings. Standalone mode continues using local records.
3. Describe missing values, conflicting changes, corrections and cancellations.
   Require a reviewed mapping before enabling any new external write.

## Identity and delivery

A verified server-side binding joins one MediAI workspace to an authorized
CareConnect organisation, clinic and connection. Resolve it from the caller's
membership and connection configuration. Never trust scope from a payload alone.
Key external links by that scope, resource kind and external ID. Resolve referenced
patients and practitioners within the same binding. Hold ambiguous matches or
missing dependencies for review. Names alone cannot establish identity.

Deduplicate events by scope, origin and event ID. Preserve source revisions as
opaque tokens. If either side changed since the last confirmed pair of versions,
fetch current state and reconcile before writing. Queue concurrent edits for
review. Retirements preserve history. Never infer deletion from a missing page
of results. Imported events must not be echoed back to their source.

Track delivery separately from clinical approval. Confirm only on acknowledgement
from the destination. Display the last confirmed time and flag stale records.
Recheck permissions, signatures and source freshness before a write. AI drafts,
approval history and risk scores stay local. Only the resulting authorized
clinical resource can be considered for export.

## Mapping decisions and gaps

| Area | Rule for the first adapters |
| --- | --- |
| Patients | Preserve structured names, birth date and scoped identifiers. CareConnect requires given name, family name and birth date. Hold incomplete registrations. Never infer birth date from age or split display names automatically. |
| Allergies | Keep unknown, explicitly none known and reported substances distinct. Missing data must not clear existing allergies. |
| Calendar | Preserve offset timestamps and clinic time zone. A recurring weekly schedule alone cannot establish an available dated slot. |
| Visits | Derive dashboard queues from appointments and encounters. Keep pharmacy routing local within an active encounter. Only signed notes qualify as final records. |
| Vitals | Preserve units, observation time and recorder. A display time alone is insufficient. |
| Prescriptions and dispensing | Separate the signed order from fulfillment. A dispensed flag cannot supply quantity, unit or dispensing time. |
| Labs | Separate orders, reports and portal release. Withhold unknown, preliminary and withdrawn results. Require local release checks for corrected reports. |
| Finance and inventory | Preserve source totals, currency, units and batch identity. Never infer a payment transaction from a paid invoice or apply local invoice tax to imports. |
| Documents | Reserve an opaque content reference. Document storage and access checks remain future work. |
| Portal | Project only the linked patient's authorized data. Do not create a separate patient feed from dashboard snapshots. |

## Next implementation boundary

CareConnect should own the published schema and runtime validation. Generate
the MediAI client from that schema before connecting the applications. Use a
synthetic read-only patient import first. Verify duplicate delivery, clinic
isolation, missing demographics, identity conflicts and stale revisions before
expanding to other resources. The current TypeScript draft cannot validate
external messages at runtime.
