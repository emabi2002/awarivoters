# Awari Voters Registration

A **private field registry prototype** for phone, tablet, and desktop review. It is separate from PNG Electoral Commission (PNGEC) enrolment and the official common roll.

See [the full development plan](DEVELOPMENT_PLAN.md) for the the complete delivery sequence, acceptance checks and outstanding decisions. The supplied portrait has been prepared as a transparent web asset at [assets/awari-portrait-transparent.png](assets/awari-portrait-transparent.png).\n\n## Try the prototype

Serve [prototype/index.html](prototype/index.html) on localhost or HTTPS, then open it in a browser. The camera preview needs a secure context and camera permission. It uses fictional examples and keeps any entries in memory only. Refreshing the page clears them. It has a consent-gated local photo preview which is discarded when cleared or saved. It also has a consent-gated **single-finger camera image preview** with retake and discard. For live camera access, serve the prototype on HTTPS or localhost. It has no backend, account system, offline sync, live roll feed, file import, fingerprint template extraction, fingerprint matching, or face recognition.

Screens: overview, new private visit, records, desktop monitor, households, roll comparison, official roll help, biometrics, and settings.

## Data boundaries

1. **Awari private entries:** a team's separately collected records with consent and an internal reference. A record here is not electoral enrolment.
2. **PNGEC roll snapshot:** a separately sourced, dated publication. The prototype uses fictional totals; actual source data requires confirmed access and permitted handling.
3. **Comparison cases:** possible name or ward discrepancies for a human to review and, if appropriate, refer to PNGEC's current correction process. The system cannot alter the official roll.

An actual import must retain the issuing body, publication date, area, source file checksum, fields, and use terms. Snapshot years and ward boundaries must be comparable before displaying count differences. A potential duplicate is never an automatic deletion.

## Biometric boundary

The demonstration does not collect or match voter faces or fingerprints. A device's fingerprint unlock can authenticate a staff member, but does not enrol a person's fingerprint. Any live collection needs a documented lawful purpose, informed consent, suitable scanner hardware, security and retention controls, and an approved use independent of this demonstration.

## Public repository

**Never commit real voter information, household records, photographs, fingerprint files or templates, roll extracts, credentials, or database dumps here.** This repository is public. A production database belongs in a separately secured environment.

## Next implementation steps

- Agree on a data controller, privacy notice, consent and retention rules.
- Establish verified province, district, LLG, ward, and village reference data.
- Build separate private registry and official snapshot tables with restricted access.
- Add named staff accounts, area-based permissions, encrypted mobile storage, server-side validation, audit logging, backup, and conflict-aware sync.
- Obtain and document the terms for each common-roll copy before implementing a bulk import.
- Test matching quality and a human review process with fictional data first.

## Sources

- [PNGEC 2022 roll lookup factsheet](https://www.pngec.gov.pg/wp-content/uploads/2022/06/Fact-Sheet-5_FAQs-Voter-Roll-Look-Up-Application.pdf)
- [DICT announcement on electoral enrolment through SevisWallet](https://www.ict.gov.pg/citizens-to-access-electoral-enrolment-services-through-seviswallet/)
