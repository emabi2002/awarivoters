# Awari contactless fingerprint SDK evaluation

**Requirement:** capture one labelled finger through a phone camera in the private Awari app, perform quality checks and extract a template suitable for a human-reviewed duplicate-candidate workflow. A photo preview alone is not biometric enrolment.

## Shortlist checked 28 December 2026

| Candidate | Evidence for one-finger use | Access and constraint |
|---|---|---|
| [Neurodactyl Mobile SDK](https://www.neurodactyl.com/mobileapp) | Explicit **1, 2 or 4 finger** modes, Android/iOS/web, quality check and standard-scan output. | Request its web demo and licence. Template extraction and matching on the device are optional by request, so confirm their scope and price. |
| [Innovatrics IDV Toolkit + Enrollment SDK](https://developers.innovatrics.com/docs/embedded-biometrics/demos/contactless-fingerprints-demo/) | Its contactless demo performs on-device template extraction and matching. Partial capture can succeed with **one finger**; the minimum can be configured from 1 to 4. | Early-access demo and evaluation licence are available on request through sales; Android 12+ or iOS 17+ physical device. Confirm whether the production SDK supports a one-finger guided view rather than a four-finger hand placeholder. |
| [Mobile-Technologies Fingerprint Xpress](https://mobile-technologies.com/products/isl-sdk-and-web-api/fingerprint-xpress/) | Explicit one-finger phone-camera capture, quality/liveness checks and an Android demo app. SDK supports Kotlin and React Native, among others. | Request SDK evaluation and quote. Public FAQ lists Android support only through Android 13, so test current field phones and get written confirmation for newer versions. Published pricing is by agent or transaction; no rates are shown. |

## Free production use and published costs

No complete, production-ready **free** one-finger phone-camera capture, quality, template and matching package has been verified. [SourceAFIS for Java](https://sourceafis.machinezoo.com/java) is Apache-2.0 licensed for production matching, but it expects an already suitable fingerprint image. It does not supply the guided contactless camera capture and quality pipeline. A public GitHub capture demo without an explicit production licence and measured performance is not a safe substitute.

| Option | Public cost evidence | Fit for Awari |
|---|---|---|
| SourceAFIS plus custom capture | Matcher licence is free; capture development, validation and operating costs are not quantified. | Research path, not a deployment choice until one-finger image quality and error rates are measured. |
| Fingerprint Xpress | Quote only. Vendor offers monthly **per agent** with unlimited transactions, or **per completed transaction** with unlimited agents. | Best first commercial quote for the exact single-finger workflow. Confirm current Android support in writing. |
| Neurodactyl Mobile SDK | Quote only; on-device template extraction and matching are optional by request. | Best alternate single-finger evaluation, especially if a browser/mobile workflow is needed. |
| Innovatrics IDV Toolkit + Enrollment SDK | Evaluation licence by request; production price not public. | Good technical comparison for local template matching, but confirm guided one-finger production UX. |
| Neurotechnology Slap Verification SDK | Published €1,390 SDK includes 1,000 registration and 1,000 quality/segmentation transactions; additional registration transactions start at €0.69 for 1,000–1,999. Prices exclude local tax. | A price benchmark, **not the recommended one-finger product**: its documented core capture uses a four-finger slap. |

There is no defensible lowest total price across the one-finger candidates without written quotes and a device/registration count. Request both per-agent and per-transaction quotations, including an offline activation option, matching, support, renewal, and deployment in PNG. Compare total cost at the same projected volume and pilot on the intended phones.

## Bluetooth scanner route for 100,000 registrations

A physical one-finger scanner avoids the unverified phone-camera capture pipeline. Current retailer list prices (USD, excluding delivery, import charges and support) are [SecuGen Unity 20 Bluetooth at $149](https://www.bayometric.com/unity-20-bluetooth-rechargeable-portable-scanner/) and [Futronic FS28 at $309](https://store.fulcrumbiometrics.com/products/futronic-fs28-fips201-piv-bluetooth-fingerprint-reader). Ten SecuGen units would be $1,490 in hardware at the listed unit price, subject to stock and a PNG shipping quote.

[SecuGen's Unity 20 Bluetooth](https://secugen.com/products/unity-20-bluetooth/) supports Android and desktop Bluetooth, and has a [free developer kit](https://secugen.com/request-free-software/). Its SDK licence permits embedding object code in an application compatible with SecuGen devices, subject to its terms; support is separately purchased. Confirm the exact Android Bluetooth model (SPP/BLE), current phone compatibility and production use directly with the manufacturer before buying. The scanner's internal capacity is **700 users**, not 100,000. Awari must store encrypted templates centrally and perform its own province-wide candidate search. SecuGen's free SecuSearch Pro is limited to 1,000 templates, while its WebAPI 1:N is a 60-day trial with a paid key thereafter. A separate matcher such as Apache-2.0 SourceAFIS is a possible development route if template/image interoperability and performance pass a representative pilot.

[Futronic FS28](https://futronic-tech.com/pro-detail.php?pro_id=1534) is an Android Bluetooth alternative with free integration tools, but its internal storage is also **1,000 templates**; the stated 100,000 figure refers to matching **records/logs**, not enrolled people. A retailer lists separate Futronic SDK products at $999, so confirm exactly which licence is needed for Awari's use before purchase.

For the pilot, buy at most one reader after vendor confirmation, scan a consented test set, verify export of a usable image/template, compare same-finger and different-finger samples, test offline capture and secure sync, and benchmark a server-side search at projected scale. No real fingerprint images or templates belong in this public repository.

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
- [SourceAFIS Java licence and image-input documentation](https://sourceafis.machinezoo.com/java)
- [Fingerprint Xpress pricing models](https://mobile-technologies.com/products/isl-sdk-and-web-api/fingerprint-xpress/)
- [Neurotechnology Slap Verification published price list](https://neurotechnology.com/prices-slap-verification.html)
- [NIST contactless fingerprint guidance](https://www.nist.gov/publications/contactless-fingerprint-capture-and-data-interchange-best-practice-recommendation-0)
