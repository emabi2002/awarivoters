# Awari photo-first biometric roadmap

## Current prototype

- Registration photo with a separate permission checkbox. The officer can take or choose an image; the photo appears beside the fictional private record in the same browser tab. It is not uploaded or kept after reset/refresh. No face recognition runs.
- Fingerprint and iris are visible as disabled future facilities. The prototype must not ask for an eye image or finger image.

## Production photo workflow

1. Explain the private registry and ask separate photo permission. Record notice version, timestamp, officer and consent status.
2. Capture a normal face photo with framing and image review. Allow retake or a documented exception.
3. Upload only to a protected private store with restricted roles, encryption, audit, retention and deletion procedures. Keep the original registration record and photo access separate.
4. Show the image to authorised staff for human identity review. Do not claim automated face matching until an independently tested module is added.
5. Test the workflow on low-cost Android phones in field lighting and poor connectivity before live collection.

## Future one-finger option

A Bluetooth reader can provide a labelled single-finger scan. The reader's internal template capacity is not the Awari population capacity. A central, secured matching workflow must handle possible duplicate candidates among approximately 100,000 private records. Pilot device/SDK compatibility, template or image export, consent, quality, offline operation and performance before switching the module on. See [SDK evaluation](SDK_EVALUATION.md).

## Iris decision

“Iris capture” means an image of the patterned iris suitable for biometric recognition, not an ordinary photo of someone's eye. NIST's PIV specification uses dedicated infrared illumination and says normal visible-light face cameras are unsuitable for that use. Some commercial algorithms can process visible-light smartphone images under suitable conditions, but their vendor notes that near-infrared capture gives the best accuracy. A mobile [Iris ID OU500](https://irisid.com/products/hardware-products/ou500/) illustrates the dedicated camera and SDK route. None is selected or active for Awari.

If iris is later justified, first compare its added value against photo and fingerprint, trial a compatible near-infrared camera, obtain separate consent and a specific retention rule, measure failure rates on the intended population and phones, and verify the full device plus matcher cost. The private common-roll comparison does not require iris data.

## References

- [NIST PIV biometric specification, iris capture](https://nvlpubs.nist.gov/nistpubs/SpecialPublications/NIST.SP.800-76-2.pdf)
- [Neurotechnology VeriEye requirements](https://www.neurotechnology.com/verieye-system-requirements.html)
- [Iris ID OU500 mobile camera](https://irisid.com/products/hardware-products/ou500/)
