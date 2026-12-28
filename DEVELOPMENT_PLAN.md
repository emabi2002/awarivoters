# Awari Voters Registration: development plan

**Status:** working plan, 28 December 2026. Emmanuel Mabi is the project owner, developer and campaign team's lead administrator. The operating legal entity, notice and retention policy still need to be recorded. Awari is a private registration and roll-comparison system. It does not enrol anyone with the PNG Electoral Commission (PNGEC), update its roll, or connect to a government identity service.

## What we are building

- One shared private registry with phone/tablet field entry and desktop entry and supervision.
- Separate household, village, ward, LLG, district and province reference records.
- A separate, read-only store for dated copies of the published PNGEC common roll, if and when a permitted copy is obtained.
- A human-review queue for possible record matches, duplicate entries and ward discrepancies.
- Aggregate reporting with explicit source, year, coverage and boundary definitions.
- Photo registration first, with separate consent and protected storage in production. Reserve one-fingerprint Bluetooth reader and iris camera integration behind future device/SDK decisions.
- No political preference, candidate affinity or tribe-based voter scoring. No actual voter data, photographs, fingerprint samples or roll files in this public GitHub repository.

## Delivery steps

Each step ends with an observable review or acceptance check. Fingerprint and iris integration are deferred substeps after field registration. Dependencies are listed at the end.

| # | Step | Result and acceptance check |
|---|---|---|
| 1 | Confirm pilot area and operating policy | Emmanuel Mabi is owner/developer and lead administrator. Record the operating legal entity, data steward, pilot wards and user groups; approve a plain-language notice, consent purposes and retention period. No live registration until these are signed off. |
| 2 | Confirm source and permission for the common roll | Record the issuer, format, publication date, allowed use and handling terms for each roll snapshot. Public inspection and permission for an electronic bulk copy are checked separately. |
| 3 | Specify photo capture and future biometrics | Prioritise a consented registration photo. Reserve a labelled one-finger reader workflow and optional iris workflow. Select and test each device/SDK before activating its capture. Record separate consent, failure alternatives, security and retention for each modality. |
| 4 | Confirm platforms and hosting | Select Android first or cross-platform mobile, desktop browser, database and hosting region; define offline duration, device inventory and expected volume. |
| 5 | Write detailed requirements | Map every screen and permission, draft English and Tok Pisin labels, define field rules and statuses, sample reports, error cases and the precise meaning of “registered” in Awari. |
| 6 | Establish development workflow | Keep source code and fictional fixtures in this repository; use a protected main branch, review branches, dependency checks, deployment environments and a secret scanner. Add a policy that excludes real voter data and roll files from Git. |
| 7 | Define data model and migrations | Create separate tables for private people, households, geography, consent, visits, review cases, roll snapshots, snapshot rows, audit events and devices. Isolate photo and any later fingerprint/iris references and metadata in a separately permissioned biometric store. Mark source and time for each field; avoid overwriting one source with another. |
| 8 | Build staff identity and permissions | Named accounts, multi-factor authentication, server-enforced roles and assigned geographic areas. Test that one ward officer cannot read another ward’s people and that administrators cannot casually export records. |
| 9 | Build geographic administration | Import a verified province/district/LLG/ward list, maintain village names and spelling aliases, and version boundaries so that historic roll totals are compared fairly. |
| 10 | Build desktop private registration | Create, search, edit and correct private entries; household/village/ward links; notice and consent record; required fields; duplicate warning; history of changes. A receipt clearly says private record only. |
| 11 | Build field registration and photo capture | Responsive phone/tablet workflow with large touch controls, assigned ward, consent, household entry, camera photo preview and review screen. Encrypted upload, retention and role restrictions precede live capture. Use the supplied transparent portrait asset for branding without obscuring the registration notice. |
| 11A | Future one-finger reader integration | Keep the scanner option disabled until a Bluetooth reader and SDK are selected and tested on field phones. Record finger position, quality, retry and exception; encrypt transfer/storage and test central duplicate-candidate search at 100,000 records with human review. A phone's built-in unlock sensor is not the capture source. |
| 11B | Future iris integration decision | Keep iris disabled. If needed, trial a dedicated near-infrared iris camera and SDK, quality checks, consent and matching before deciding whether collection is justified. Do not treat an ordinary eye photograph as an iris template. |
| 12 | Add offline work and sync | Encrypt local drafts, queue changes, use idempotent uploads and version checks, resolve conflicting edits with a reviewer, and revoke a lost device. Test several days without coverage and an interrupted upload. |
| 13 | Build internal quality review | Flag likely duplicate private entries by name, location and other appropriate non-biometric attributes. Human reviewers resolve, reject or defer possible duplicates with reasons; no automatic merge. |
| 14 | Build controlled roll import | Provide a staging preview, schema mapping, validation, source metadata, file checksum and immutable snapshot. Load permitted data into a separate read-only dataset. Reject malformed files and prevent duplicate import of the same snapshot. |
| 15 | Build roll reconciliation | Compare private entries with the selected dated snapshot and show possible match, different ward, not found in that snapshot, possible duplicate or unresolved. Make the reviewer record evidence and refer official corrections to PNGEC’s current process. No automated roll changes. |
| 16 | Build desktop reporting | Show private counts, roll snapshot counts, unresolved cases and referrals by comparable ward with source dates. Mark missing data as unavailable; suppress small groups where identification is possible. Do not label private counts as votes or predict election results. |
| 17 | Add privacy and security operations | Encrypted transit and backups, access logs, export approval, retention jobs, correction/deletion workflow, incident response, restore drills and monitoring. Separate the photo and future biometric store and its keys from private records and roll snapshots. |
| 18 | Test and pilot | Unit and integration tests for validation, permissions, import and sync; accessible user testing in English/Tok Pisin; device and poor-connectivity trial using fictional records, then a small authorised live pilot after governance sign-off. |
| 19 | Release production version | Review pilot issues, complete security assessment, rehearse backup/restore, train officers and supervisors, publish user guidance and support channels, and deploy to controlled hosting. |
| 20 | Operate and close out | Track sync failures, access reviews, data quality and consent requests; refresh roll snapshots only when released and permitted; archive/delete records under the agreed schedule after the election period. |

## Data boundaries

```mermaid
flowchart TD
  A[Private Awari entries] --> C[Human review cases]
  B[Permitted dated roll snapshot] --> C
  C --> D[Aggregate quality report]
  C --> E[Referral to official process]
```

The comparison does not write back to the roll. A private record does not establish eligibility; a possible match does not prove that two records refer to one person. Staff biometric unlock is different from capturing a citizen's biometric data.

## Current implementation milestone

The [photo-first application](app/index.html), [migration](supabase/migrations/20261228043930_awari_photo_registry.sql) and [setup guide](PHOTO_MVP_SETUP.md) have been added to the development branch. They implement staff sign-in calls, ward-scoped policies, private records, separate photo consent, image resizing, private photo access, households, area references, staff assignments, staged roll CSV imports, exact-match comparison, review cases, administrator corrections, audit and ward counts. An encrypted local draft/sync pilot has also been added. Seven local API, duplicate lookup, CSV, household and encryption tests pass. The dedicated Awari Voters Registration Supabase project is connected. The first administrator is assigned. Core tables for areas, households, roll snapshots, review cases and audit are installed with RLS, alongside the private photo bucket. No citizen or roll records exist. The database security check flags leaked-password protection as disabled; no other warning was returned. Sign-in, photo upload, cross-ward behaviour, real-device behaviour and the 100,000-record load have not been verified. The application is **not ready for live registrations**.

The next acceptance gate uses fictional records in the connected project: two named users in different wards must be unable to read each other's records/photos, photo failure must preserve a reviewable record, and an administrator must be able to audit actions. The draft pilot needs offline reload, storage-loss, interrupted-upload and conflict testing; retention/deletion controls remain separate work before field use. The 2022 roll import is deferred until a permitted source becomes available, and does not block private registration testing. Linked household details are checked in the app and database; indexed same-name candidates within a ward are shown for human review.

## Decisions that affect implementation

1. Which dedicated database and hosting environment will hold private data?
2. Android only initially, or Android plus iOS?
3. Which provinces and wards will be in the pilot, and who provides the verified reference list?
4. Which common-roll file or publication format will be available, and what are its use terms?
5. Which Bluetooth fingerprint reader and SDK will be tested later, and what central matching method can handle 100,000 records?
6. Is iris collection necessary later, and which dedicated camera/SDK would be suitable?

## Source references

- [PNGEC 2022 roll lookup factsheet](https://www.pngec.gov.pg/wp-content/uploads/2022/06/Fact-Sheet-5_FAQs-Voter-Roll-Look-Up-Application.pdf)
- [DICT announcement on planned SevisWallet electoral enrolment](https://www.ict.gov.pg/citizens-to-access-electoral-enrolment-services-through-seviswallet/)
- [Android fingerprint sensor security architecture](https://source.android.com/docs/security/features/authentication/fingerprint-hal)
- [NIST contactless fingerprint capture guidance](https://www.nist.gov/publications/contactless-fingerprint-capture-and-data-interchange-best-practice-recommendation-0)
- [SevisWallet published ten-fingerprint phone-camera process](https://info.sevispass.gov.pg/)
- [SevisPNG enrolment guide](https://sevis.gov.pg/enroll)

See [the earlier phone-camera fingerprint research](docs/PHONE_FINGERPRINT_CAPTURE.md), [the Bluetooth reader evaluation](docs/SDK_EVALUATION.md), and [the biometric roadmap](docs/BIOMETRIC_ROADMAP.md).
