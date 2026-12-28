# Awari contactless fingerprint SDK evaluation

**Requirement:** capture one labelled finger through a phone camera in the private Awari app, perform quality checks and extract a template suitable for a human-reviewed duplicate-candidate workflow. A photo preview alone is not biometric enrolment.

## Shortlist checked 28 December 2026

| Candidate | Evidence for one-finger use | Access and constraint |
|---|---|---|
| [TECH5 T5-AirSnap Finger](https://tech5.ai/t5-airsnap/) | Vendor lists a **single-finger** mode, mobile and browser SDK availability, operator-assisted capture, quality and liveness feedback. SevisPNG names TECH5 as a technical service provider, but does not publicly confirm which SDK build SevisWallet uses. | Request SDK documentation, evaluation build and private-use licence terms from TECH5. Public site does not publish a price or offer a self-serve production SDK. Confirm whether matching requires a separate component. |
| [Innovatrics IDV Toolkit + Enrollment SDK](https://developers.innovatrics.com/docs/embedded-biometrics/demos/contactless-fingerprints-demo/) | Its contactless demo performs on-device template extraction and matching. Partial capture can succeed with **one finger**. | Early-access demo and evaluation licence are available on request through sales; Android 12+ or iOS 17+ physical device. Confirm whether its capture UI can guide exactly one finger rather than a partial four-finger slap. |

## Recommendation

Start with a TECH5 evaluation request because the vendor explicitly documents a single-finger mode and is named as a technical service provider in SevisPNG's privacy policy. Request an Innovatrics evaluation in parallel as a comparison, especially if offline on-device matching is essential. Do not claim that either SDK is selected, free, licensed, or integrated until its terms and trial results are reviewed.

## Evaluation questions for each vendor

1. Do you license the SDK for a private campaign team's identity and duplicate-check use in Papua New Guinea?
2. Can it capture exactly one right-index finger on Android phones, with left-index fallback and a recorded finger position?
3. Which Android models, camera features, OS versions, native framework and offline modes are supported?
4. What biometric outputs are supplied: ridge image, ISO template, vendor template, quality score and liveness result? Which can be disabled or discarded?
5. Is one-to-many matching included, or does it require a separately licensed matcher/server? How does performance change as the private register grows?
6. What are the evaluation and production licence costs, per-device or per-enrolment limits, renewal terms, hosting restrictions and support conditions?
7. Can data be processed entirely on device and sent only to Awari-controlled storage? What telemetry or vendor data transfer occurs?
8. What test evidence is available for one-finger false matches, missed matches and failure-to-capture on the planned devices and in field lighting?

## Integration gate

The existing [camera step](../prototype/index.html) opens the phone camera and previews one image in memory. It does **not** produce a template or match a person. When an evaluation licence and SDK arrive, replace the image-only capture with the SDK component and implement the device-to-private-backend contract. Keep the reviewed private register separate from the PNGEC roll snapshot, which does not expose Awari-compatible fingerprint templates.

## Sources

- [TECH5 T5-AirSnap capabilities](https://tech5.ai/t5-airsnap/)
- [Innovatrics contactless demo and evaluation access](https://developers.innovatrics.com/docs/embedded-biometrics/demos/contactless-fingerprints-demo/)
- [SevisPNG privacy policy naming TECH5 as technical service provider](https://www.sevis.gov.pg/legal/sevispass/privacy)
- [NIST contactless fingerprint guidance](https://www.nist.gov/publications/contactless-fingerprint-capture-and-data-interchange-best-practice-recommendation-0)
