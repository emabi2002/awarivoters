# Awari system status

Updated 28 December 2026. Awari is a private election-team registry, separate from PNGEC enrolment. The connected Supabase project is **Awari Voters Registration**. The first administrator is assigned. A protected Netlify staging snapshot is deployed; no citizen or roll data is in the project.

| Module | Implemented in draft branch | Before live field use |
|---|---|---|
| Staff authentication and access | Existing administrator account only; app rejects non-admin assignments; database blocks officer roles and a second active staff row | Test administrator login; enable MFA and leaked-password protection; defer officer accounts and cross-ward tests |
| Photo registration | Separate consent, phone camera/file selection, JPEG resizing, private bucket, authenticated retrieval and original-officer retry using a stable object path | Test on field devices; notice/retention approval; orphan audit/cleanup; backup and deletion |
| People and households | Private person creation, indexed ward-scoped same-name candidate check, exact-name record lookup, household creation/link with matching reference, village and ward enforced in form and database, direct review action, admin correction and audit metadata | Verified geographic codes, broader search, merge/correction rules, data export approvals |
| Geographic references | Admin area list/create and active flag in database | Verify PNG administrative hierarchy and village spelling; constrain entry to approved codes |
| Common roll | CSV staging with source date, issuer, SHA-256, use basis, idempotent batches and immutable publish gate; remains empty | Deferred until a permitted published copy is available, then map columns and test large-file ingestion |
| Comparison | Paginated exact name/area candidate results and ward roll counts; human review | Test spelling variants and source quality; ensure only comparable years/boundaries are presented |
| Review and audit | Officer-created cases, admin resolution, record/photo/review/correction events | Train reviewers, add audit export and documented adjudication rules |
| Desktop reporting | Recent visible records, ward private totals, photo totals and selected roll counts | Population source/year, reconciled status metrics and performance at 100,000 records |
| Offline field work | Encrypted IndexedDB drafts with a separate passphrase, photo payload, stable draft IDs and retryable sync pilot | Test browser/device storage, interrupted uploads, reload while offline, lost-device controls and conflict handling before field use |
| Fingerprint and iris | Disabled future facilities | Select hardware/SDK, obtain separate consent and pilot only if needed |

## Verification so far

- Eight migrations applied to the dedicated Supabase project. Eight public Awari tables have RLS; a private JPEG photo bucket exists.
- Read-only queries confirmed that count and comparison functions execute on the empty database. Anonymous table SELECT privileges are absent. A read-only SQL simulation under the assigned administrator's authenticated role saw one staff row and evaluated admin access as true; this is not a browser login test.
- Seven local API, duplicate lookup, CSV parser, household validation and draft-encryption tests pass; source scripts pass syntax checks. The duplicate candidate RPC executes under the administrator's authenticated role on the empty project. A rolled-back database test accepted a matching fictional household and rejected a different village with the intended trigger error; no test records remain.
- The project security check currently reports **leaked-password protection disabled**. This Auth setting must be enabled before real field use.
- Browser end-to-end validation is pending because the available local Chromium executable could not launch. The existing administrator successfully signed in through Supabase Auth and read an active admin assignment with the returned user token; that test session was signed out. A browser login through the protected staging site has not been performed. Cross-ward testing is deferred until staff access is enabled.

## Next delivery gate

1. Use the protected staging site at https://awari-registration-staging.netlify.app and run administrator login with fictional people and photo files. Netlify team sign-in is required; this was a manual snapshot deploy.
2. Test the existing administrator with fictional registration, household and photo data, including audit events. Officer accounts are deferred.
3. Continue private registration testing without the common roll. Leave the upload facility empty until a permitted source is available.
4. Field-test the encrypted draft pilot, including offline reload, lost device and interrupted sync; complete retention/deletion, backups, performance testing and field training before collecting real registrations.

Do not put personal data, photos, roll extracts or secrets in the public GitHub repository.

The encrypted draft pilot requires an initial online sign-in. Drafts stay on the current device and use a local passphrase that is not sent to Supabase. Do not rely on it as the only copy of a field record: offline reload cannot establish a new staff session, browser storage can be cleared, and lost-device recovery has not been implemented.
