# Awari Voters Registration

A **private field registry prototype** for phone, tablet, and desktop review. It is separate from PNG Electoral Commission (PNGEC) enrolment and the official common roll.

See [the full development plan](DEVELOPMENT_PLAN.md) for the complete delivery sequence, acceptance checks and outstanding decisions. The supplied portrait has been prepared as a transparent web asset at [assets/awari-portrait-transparent.png](assets/awari-portrait-transparent.png).

## Try the prototype

Serve [prototype/index.html](prototype/index.html) on localhost or HTTPS, then open it in a browser. It uses fictional examples and keeps entries in this browser tab only. With separate consent, an officer can choose or take a registration photo and see it on the local record list. Resetting or refreshing clears the record and photo. There is no backend, account system, persistent storage, offline sync, live roll feed, file import, face recognition, fingerprint capture, or iris capture. Fingerprint and iris appear as disabled future facilities.

Screens: overview, new private visit, records, desktop monitor, households, roll comparison, official roll help, biometrics, and settings.

## Data boundaries

1. **Awari private entries:** a team's separately collected records with consent and an internal reference. A record here is not electoral enrolment.
2. **PNGEC roll snapshot:** a separately sourced, dated publication. The prototype uses fictional totals; actual source data requires confirmed access and permitted handling.
3. **Comparison cases:** possible name or ward discrepancies for a human to review and, if appropriate, refer to PNGEC's current correction process. The system cannot alter the official roll.

An actual import must retain the issuing body, publication date, area, source file checksum, fields, and use terms. Snapshot years and ward boundaries must be comparable before displaying count differences. A potential duplicate is never an automatic deletion.

## Biometric boundary

The demonstration previews a consented photo in the browser tab. It does not identify people from faces or collect fingerprints or iris images. A device's fingerprint unlock can authenticate a staff member, but does not enrol a person's fingerprint. Any live collection needs a documented lawful purpose, informed consent, suitable scanner hardware, security and retention controls, and an approved use independent of this demonstration.

## Public repository

**Never commit real voter information, household records, photographs, fingerprint files or templates, roll extracts, credentials, or database dumps here.** This repository is public. A production database belongs in a separately secured environment.

## Next implementation steps

- Agree on a data controller, privacy notice, consent and retention rules.
- Establish verified province, district, LLG, ward, and village reference data.
- Build separate private registry and official snapshot tables with restricted access.
- Add named staff accounts, area-based permissions, encrypted mobile storage, server-side validation, audit logging, backup, and conflict-aware sync.
- Obtain and document the terms for each common-roll copy before implementing a bulk import.
- Test matching quality and a human review process with fictional data first.
- Integrate a one-finger Bluetooth reader only after device and licence testing. Reserve iris integration for a later decision with appropriate camera hardware and SDK.

## Sources

- [PNGEC 2022 roll lookup factsheet](https://www.pngec.gov.pg/wp-content/uploads/2022/06/Fact-Sheet-5_FAQs-Voter-Roll-Look-Up-Application.pdf)
- [DICT announcement on electoral enrolment through SevisWallet](https://www.ict.gov.pg/citizens-to-access-electoral-enrolment-services-through-seviswallet/)
