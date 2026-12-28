# Awari contactless fingerprint SDK evaluation

**Requirement:** capture one labelled finger through a phone camera in the private Awari app, perform quality checks and extract a template suitable for a human-reviewed duplicate-candidate workflow. A photo preview alone is not biometric enrolment.

## Shortlist checked 28 December 2026

| Candidate | Evidence for one-finger use | Access and constraint |
|---|---|---|
| [Neurodactyl Mobile SDK](https://www.neurodactyl.com/mobileapp) | Explicit **1, 2 or 4 finger** modes, Android/iOS/web, quality check and standard-scan output. | Request its web demo and licence. Template extraction and matching on the device are optional by request, so confirm their scope and price. |
| [Innovatrics IDV Toolkit + Enrollment SDK](https://developers.innovatrics.com/docs/embedded-biometrics/demos/contactless-fingerprints-demo/) | Its contactless demo performs on-device template extraction and matching. Partial capture can succeed with **one finger**; the minimum can be configured from 1 to 4. | Early-access demo and evaluation licence are available on request through sales; Android 12+ or iOS 17+ physical device. Confirm whether the production SDK supports a one-finger guided view rather than a four-finger hand placeholder. |
| [Mobile-Technologies Fingerprint Xpress](https://mobile-technologies.com/products/isl-sdk-and-web-api/fingerprint-xpress/) | Explicit one-finger phone-camera capture, quality/liveness checks and an Android demo app. SDK supports Kotlin and React Native, among others. | Request SDK evaluation and quote. Public FAQ lists Android support only through Android 13, so test current field phones and get written confirmation for newer versions. Published pricing is by agent or transaction; no rates are shown. |

## Recommendation

Start by requesting Neurodactyl's one-finger web demonstration and Innovatrics' evaluation build. The first directly fits a one-finger capture screen; the second demonstrates local template extraction and matching. Test Fingerprint Xpress if the vendor confirms support for the team's actual Android versions. TECH5 is not required. Do not claim that any SDK is selected, free, licensed, or integrated until its terms and trial results are reviewed.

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

- [Neurodactyl Mobile SDK one-finger mode](https://www.neurodactyl.com/mobileapp)
- [Innovatrics contactless demo and evaluation access](https://developers.innovatrics.com/docs/embedded-biometrics/demos/contactless-fingerprints-demo/)
- [Fingerprint Xpress one-finger SDK and device requirements](https://mobile-technologies.com/products/isl-sdk-and-web-api/fingerprint-xpress/)
- [NIST contactless fingerprint guidance](https://www.nist.gov/publications/contactless-fingerprint-capture-and-data-interchange-best-practice-recommendation-0)
