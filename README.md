# Awari Voters Registration

A **private field registry prototype** for phone, tablet, and desktop review. It is separate from PNG Electoral Commission (PNGEC) enrolment and the official common roll.

See [the full development plan](DEVELOPMENT_PLAN.md) for the complete delivery sequence, acceptance checks and outstanding decisions. The supplied portrait has been prepared as a transparent web asset at [assets/awari-portrait-transparent.png](assets/awari-portrait-transparent.png).

## Photo-first application

The [connected application](app/index.html) now includes administrator sign-in for the first test, private person records, server-enforced access, consented photo capture and retry, households, area references, staff assignments, dated roll CSV staging for a later permitted copy, paginated comparison, review cases, administrator corrections, audit history, desktop ward counts, and encrypted local draft/sync pilot. The [database migration](supabase/migrations/20261228043930_awari_photo_registry.sql) has been applied to the dedicated Awari Voters Registration Supabase project, and the application uses its public project URL and publishable key. The first phase is limited to the existing administrator; staff assignment is disabled until a later access review. Follow the [setup guide](PHOTO_MVP_SETUP.md) for the test workflow. No secret key or real records are in this repository. Run the API, CSV and encryption tests with `npm test` (Node 20+). The first administrator is assigned. No citizen or roll records have been entered, and the workflows have not yet been field tested. The roll upload remains available for later; private registration does not depend on a 2022 file. Use only fictional data during validation.

See [the current module status](FULL_SYSTEM_STATUS.md) and [fictional CSV format](examples/fictional_roll.csv). The GitHub branch remains a draft pull request. A [protected staging deploy](https://awari-registration-staging.netlify.app) is available to the Netlify team; it is a manual snapshot and does not automatically follow GitHub pushes. No real voter data has been entered.

## Try the fictional prototype

Serve [prototype/index.html](prototype/index.html) on localhost or HTTPS, then open it in a browser. It uses fictional examples and keeps entries in this browser tab only. With separate consent, an officer can choose or take a registration photo and see it on the local record list. Resetting or refreshing clears the record and photo. There is no backend, account system, persistent storage, offline sync, live roll feed, file import, face recognition, fingerprint capture, or iris capture. Fingerprint and iris appear as disabled future facilities.

Screens: overview, new private visit, records, desktop monitor, households, roll comparison, official roll help, biometrics, and settings.

## Data boundaries

1. **Awari private entries:** a team's separately collected records with consent and an internal reference. A record here is not electoral enrolment.
2. **PNGEC roll snapshot:** a separately sourced, dated publication. The prototype uses fictional totals; actual source data requires confirmed access and permitted handling.
3. **Comparison cases:** possible name or ward discrepancies for a human to review and, if appropriate, refer to PNGEC's current correction process. The system cannot alter the official roll.

An actual import must retain the issuing body, publication date, area, source file checksum, fields, and use terms. Snapshot years and ward boundaries must be comparable before displaying count differences. A potential duplicate is never an automatic deletion.

## Biometric boundary

The fictional demonstration previews a consented photo in the browser tab. The separate application can upload a photo only after staff sign-in and database setup. It does not identify people from faces or collect fingerprints or iris images. A device's fingerprint unlock can authenticate a staff member, but does not enrol a person's fingerprint. Any live collection needs a documented lawful purpose, informed consent, suitable scanner hardware, security and retention controls, and an approved use independent of this demonstration.

## Public repository

**Never commit real voter information, household records, photographs, fingerprint files or templates, roll extracts, credentials, or database dumps here.** This repository is public. A production database belongs in a separately secured environment.

## Next implementation steps

- Agree on a data controller, privacy notice, consent and retention rules.
- Establish verified province, district, LLG, ward, and village reference data.
- Field-test the separate private registry and dated snapshot tables with two ward-scoped staff sessions.
- Test the existing administrator in the dedicated project; validate the encrypted draft pilot on devices and complete backup, retention, deletion and conflict-aware sync before a field rollout. Add officer accounts and area policies in a later phase.
- Keep the roll import empty until a permitted published copy exists; then document its terms and exact columns before importing.
- Test matching quality and a human review process with fictional data first.
- Integrate a one-finger Bluetooth reader only after device and licence testing. Reserve iris integration for a later decision with appropriate camera hardware and SDK.

## Sources

- [PNGEC 2022 roll lookup factsheet](https://www.pngec.gov.pg/wp-content/uploads/2022/06/Fact-Sheet-5_FAQs-Voter-Roll-Look-Up-Application.pdf)
- [DICT announcement on electoral enrolment through SevisWallet](https://www.ict.gov.pg/citizens-to-access-electoral-enrolment-services-through-seviswallet/)
