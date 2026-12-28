/* Awari pilot camera preview. This does not extract, store, or match fingerprints.
   A licensed contactless SDK must replace the image-only capture step before live use. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const consent = $('fingerprintConsent');
  const open = $('openFingerCapture');
  const start = $('startFingerCamera');
  const capture = $('captureFingerFrame');
  const retake = $('retakeFingerFrame');
  const stop = $('stopFingerCamera');
  const video = $('fingerVideo');
  const preview = $('fingerPreview');
  const status = $('fingerStatus');
  let stream = null;

  function tell(message) { status.textContent = message; }
  function stopCamera() {
    if (stream) stream.getTracks().forEach(track => track.stop());
    stream = null;
    video.srcObject = null;
    video.hidden = true;
    capture.disabled = true;
    stop.disabled = true;
  }
  function discard() {
    stopCamera();
    preview.removeAttribute('src');
    preview.hidden = true;
    retake.disabled = true;
    tell('No finger image is stored. This camera step is a local demonstration.');
  }

  consent.addEventListener('change', () => {
    open.disabled = !consent.checked;
    start.disabled = !consent.checked;
    if (!consent.checked) discard();
  });
  open.addEventListener('click', () => window.show('biometrics'));
  start.addEventListener('click', async () => {
    if (!consent.checked) { tell('Return to registration and record separate fingerprint permission first.'); return; }
    if (!navigator.mediaDevices?.getUserMedia) {
      tell('Live camera access requires HTTPS or localhost and a browser with camera support.');
      return;
    }
    discard();
    try {
      const obtained = await navigator.mediaDevices.getUserMedia({ audio: false, video: {
        facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 }
      }});
      if (!consent.checked || !$('biometrics').classList.contains('active')) {
        obtained.getTracks().forEach(track => track.stop());
        return;
      }
      stream = obtained;
      video.srcObject = stream;
      video.hidden = false;
      capture.disabled = false;
      stop.disabled = false;
      await video.play();
      tell('Place one finger in the centre, in even light. This preview does not validate fingerprint quality.');
    } catch (error) {
      stopCamera();
      tell(error?.name === 'NotAllowedError' ? 'Camera permission was denied.' : 'Camera unavailable. Check permission and device support.');
    }
  });
  capture.addEventListener('click', () => {
    if (!stream || !video.videoWidth || !video.videoHeight) { tell('Wait for the camera to become ready.'); return; }
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
    preview.src = canvas.toDataURL('image/jpeg', 0.85);
    preview.hidden = false;
    retake.disabled = false;
    canvas.width = canvas.height = 0;
    stopCamera();
    tell('One finger image previewed locally. No fingerprint template was extracted or saved.');
  });
  retake.addEventListener('click', () => { discard(); start.click(); });
  stop.addEventListener('click', discard);
  $('visitForm').addEventListener('reset', () => setTimeout(() => { open.disabled = true; start.disabled = true; discard(); }, 0));
  window.addEventListener('pagehide', discard);
  window.awariFinger = { leave: discard };
})();
