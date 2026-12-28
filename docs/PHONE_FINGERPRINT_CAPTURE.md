# Awari phone-camera fingerprint capture

**Feasibility:** yes. The published SevisWallet process uses a phone camera for contactless capture of all ten fingerprints. This is distinct from Android's built-in fingerprint unlock sensor. Awari can implement the same class of function with a suitably licensed capture SDK and independent private data handling. It will not copy SevisWallet software, connect to SevisPass, or use SevisPass biometric records.

## Confirmed reference workflow

The public SevisWallet guide describes demographic entry, live facial capture and contactless ten-fingerprint capture through the phone camera. It specifies at least an 8 MP real-resolution camera, autofocus and flash. These are a *starting point* for the Awari device test, not a guarantee that every 8 MP phone will produce acceptable prints.

## Proposed Awari workflow

1. Display the private-registry notice and obtain a recorded, separate decision about photo and fingerprint collection.
2. Register the person's private demographic, household, village and ward information.
3. Check camera support, lighting, focus and device space. Show positioning guidance.
4. Capture a live face photo with quality checks and a retake option. Whether face matching is necessary is a separate decision.
5. Guide the person through ten-finger contactless capture using the selected SDK. Record finger labels, quality result and retries.
6. If a finger cannot be captured, record an exception reason without denying the person's access to official electoral services.
7. Process and encrypt biometric output under a separate private access policy; avoid retaining raw frames when the approved design needs only templates.
8. Run private duplicate checks only after quality thresholds and human-review rules are tested. A biometric similarity score is a possible match, never an automatic merge or an official roll decision.
9. Issue an Awari private registration receipt that does not claim PNGEC enrolment.

## Software boundary

The mobile application calls an interchangeable `ContactlessFingerprintProvider` interface. The licensed SDK owns live capture, segmentation, quality scoring and template generation. Awari receives only the approved output format and per-finger metadata. The backend maintains a separately protected biometric store and audit log. The web/desktop app may display status and human review results but should not expose raw prints to general campaign users.

| Component | Required behaviour |
|---|---|
| Camera integration | Native Android/iOS camera access, live framing and device capability checks. A browser file upload is **not** an adequate fingerprint SDK. |
| Capture SDK | Ten-finger workflow, per-finger labels, image quality and retakes; documented output format, liveness/attack checks and licence for private use. |
| Data transport | Encryption in transit, authenticated device and operator, replay protection and no sensitive data in logs. |
| Storage | Separate encryption keys, limited roles, retention and deletion rules. Do not place biometric images or templates in GitHub. |
| Matcher | Tested false-match and missed-match rates on a representative population; possible matches reviewed by trained staff. |
| Offline mode | Define whether SDK capture can run offline, how encrypted pending captures expire, and how sync conflicts are resolved. |
| Accessibility | Alternative path for injuries, worn ridges, disability or a failed camera. |

## Proof of concept and acceptance

Before licensing or rollout, evaluate an SDK on the actual candidate phones, including indoor and outdoor light, low battery, no network and different skin and ridge conditions. Use volunteers who give informed consent or synthetic SDK fixtures; do not collect real campaign records in the public prototype. Measure ten-finger completion, recapture frequency, time per person, template compatibility, false-match and missed-match rates, and operational costs. Agree thresholds with the project owner before deciding whether camera capture is production-ready.

An ordinary photograph of fingers stored by the current HTML demonstration is **not** a usable fingerprint enrolment. The current prototype does not capture fingerprints. An SDK licence, native app bridge, secure storage and device testing are still needed.

## Sources

- [SevisWallet published capture steps](https://info.sevispass.gov.pg/)
- [SevisPNG enrolment guide](https://sevis.gov.pg/enroll)
- [Android fingerprint hardware security architecture](https://source.android.com/docs/security/features/authentication/fingerprint-hal)
- [NIST guidance for contactless fingerprint interchange](https://www.nist.gov/publications/contactless-fingerprint-capture-and-data-interchange-best-practice-recommendation-0)
- [Example commercial phone-camera capture SDK](https://tech5.ai/t5-airsnap/) (evaluation candidate; no licence or selection implied)
