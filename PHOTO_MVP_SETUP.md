# Awari photo registration milestone

The [photo-first application](app/index.html) is separate from the fictional [prototype](prototype/index.html). It uses the dedicated Awari Supabase project, named staff accounts, ward-scoped database policies and a private photo bucket. The migration was applied to the dedicated **Awari Voters Registration** project on 28 December 2026. The first administrator has been assigned in the project. There are no private records yet. Do not commit staff credentials or account identifiers here.

## Setup

1. Use the existing dedicated Awari Voters Registration Supabase project. Record who controls it and approve the registration notice, consent wording, retention period and staff assignment process before collecting real information.
2. [The migration](supabase/migrations/20261228043930_awari_photo_registry.sql) has been applied. It created staff, private people, audit events and a private 1 MB JPEG photo bucket with row-level policies. Do not run it a second time.
3. The first administrator account exists in Supabase Authentication and has an Awari admin assignment. Do not create officer accounts during this first test. Disable public self-signup and require MFA for the administrator before real collection.
4. The first administrator has already been provisioned. For a later replacement, use the SQL editor with that person's verified Auth ID:

   ```sql
   insert into public.awari_staff (user_id, role)
   values ('REPLACE-WITH-AUTH-USER-UUID', 'admin');
   ```

5. Officer assignments are deferred. This example applies only after the administrator-only pilot restriction is deliberately removed in a later migration:

   ```sql
   insert into public.awari_staff (user_id, role, province, district, llg, ward)
   values ('REPLACE-WITH-AUTH-USER-UUID', 'officer',
           'Verified Province', 'Verified District', 'Verified LLG', 'Verified Ward');
   ```

6. `app/config.js` now contains this project's URL and **publishable key**. Never use a secret or service-role key in a browser file. Serve the repository over HTTPS (or localhost for development). Keep this project separate from other clients' databases.
7. Sign in as the existing administrator and test fictional records and photos. Officer ward tests come in a later phase. Test that anonymous users cannot list private tables or the photo bucket. Check backup and deletion procedures before live collection.

## Current workflow

- A staff member signs in with email and password. Sessions are held in memory; a refresh requires signing in again.
- The officer enters name, geography, village and optional household/phone, records private-registry consent, and optionally records separate photo consent.
- A photo is resized to JPEG and limited to 1 MB before upload. The person record is saved first, then the image is uploaded to a private bucket and linked. A failed photo step leaves the record and displays its Awari ID for review.
- Recent records and exact-name lookup are subject to the officer's ward policy. Photo reads use the signed-in user's token. The desktop monitor shows 50 recent visible records and separate ward totals from the database.
- Fingerprint and iris controls remain disabled. Roll CSV staging and comparison are present, while face matching, bulk export and official enrolment are not implemented. An encrypted local draft and retryable sync pilot is present; it still needs real-device and interrupted-network validation.

## Production gaps

Before a province-wide rollout, validate geographic codes, complete account invitation and MFA, add a photo attachment retry and orphan cleanup job, deletion and retention workflow, backups and restore drills, offline reload and lost-device recovery for the draft pilot, conflict-aware sync, accessible English/Tok Pisin notices, and load tests at projected volume. An administrator must not treat this milestone as ready for 100,000 real registrations.

The repository is public. Never commit real people, photos, credentials, roll extracts, or project secrets.

## Extended modules

The [core migrations](supabase/migrations/) add households, geographic references, staff assignment, staged CSV roll snapshots, paginated exact-match comparison, review cases, administrator corrections, audit events and real ward counts. [FULL_SYSTEM_STATUS.md](FULL_SYSTEM_STATUS.md) tracks what still needs testing and completion. A published roll snapshot is immutable; a staged import can be resumed using the same CSV checksum. Import only a copy whose use terms have been reviewed.

## Encrypted draft pilot

After online sign-in, the officer can unlock local drafts with a separate passphrase of at least 12 characters, save a record and optional resized photo in encrypted browser storage, and sync the same draft ID when online. The passphrase stays in memory for that session. A synced draft is deleted locally only after the server record and photo are verified. An interrupted attempt can be retried. Browser storage may be cleared by the device; a fresh offline page cannot sign in. Do not use this as the sole record of a real field visit until recovery, conflict, loss and device tests are complete.

The administrator-only pilot migration `20261228065608_awari_single_admin_pilot.sql` prevents officer assignments and a second active staff user. The staff assignment screen has been removed for this phase.
