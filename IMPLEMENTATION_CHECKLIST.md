# Awari remaining-work checklist

Updated 28 December 2026. This is the implementation queue for the private registry. A row marked **Built** still needs its stated acceptance test before live collection. The 2022 common roll is unavailable and does not block registration work.

| Priority | Task | State | Acceptance gate |
|---|---|---|---|
| 1 | Registration, household link, photo consent, duplicate warning, review action | Built in draft branch | Test on Android phone, tablet and desktop with fictional records |
| 2 | Interrupted photo attachment | Retry control and stable object path built | Test upload failure and retry by original officer; verify one private object and audit event |
| 3 | Named staff provisioning and MFA; disable public sign-up and leaked-password warning | Pending Auth configuration | Admin and two officers can sign in; MFA enforced; no public self-sign-up |
| 4 | Cross-ward RLS, photo and staff-disable tests | Pending two test Auth users | An officer cannot view or alter another ward; disabled user loses data access |
| 5 | Restricted staging website | Deployed to Netlify with team sign-in protection | Authenticated browser/device test remains; connect Git deployment after pilot review |
| 6 | Verified province/district/LLG/ward/village reference list | Pending authoritative pilot-area list | Field entry uses reviewed names; historic boundary/version mapping documented |
| 7 | Privacy notice, consent text and retention schedule | Pending operating approval | English and Tok Pisin notices reviewed; staff know correction/contact process |
| 8 | Correction, archival/deletion request and audit details | Partial | Documented reason and role approval; test lifecycle and privacy request |
| 9 | Offline encrypted draft, resume and sync | Pilot built | Test device restart, no coverage, expired session, duplicate warning, interrupted upload and lost device |
| 10 | Backup and restore, incident procedure and access review | Pending | Restore fictional records/photos; rotate/revoke access; document owner |
| 11 | Performance and accessibility | Pending | Load test around 100,000 fictional people; mobile camera, keyboard and low-bandwidth tests |
| 12 | Roll CSV import and comparison | Facility built, source deferred | Import only after permitted published copy is available, mapped and checked |
| 13 | Bluetooth fingerprint and iris | Deferred | Select hardware/SDK and separate consent before any capture |

Do not use the pilot for real registrations until priorities 3–11 pass. The connected Supabase project currently has no citizen, household or roll rows. The draft PR stays unmerged until the acceptance gate is complete. Staging: https://awari-registration-staging.netlify.app (Netlify team sign-in required). The current upload deploy is a snapshot and does not automatically follow GitHub pushes.
