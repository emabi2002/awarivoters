import { config } from './config.js';
import { AwariApi, preparePhoto } from './api.js';
import { createModules } from './modules.js';
import { DraftVault } from './drafts.js';
import { setupGeographyForms } from './geography.js';

if ('serviceWorker' in navigator) {
  addEventListener('load', () => navigator.serviceWorker.register('./service-worker.js').catch(() => {}));
}

const $ = id => document.getElementById(id);
let api;
let staff;
let modules;
let currentPhotoUrl;
let currentPhotoBlob;
let cameraStream;
let recordPhotoUrls = [];
let editingId = null;
let vault = null;
let geographyForms = new Map();

function message(id, value, error = false) {
  $(id).textContent = value;
  $(id).classList.toggle('error', error);
}
function clearPreview() {
  stopCamera();
  if (currentPhotoUrl) URL.revokeObjectURL(currentPhotoUrl);
  currentPhotoUrl = null;
  currentPhotoBlob = null;
  $('photoPreview').removeAttribute('src');
  $('photoBox').hidden = true;
  $('takePhoto').disabled = true;
}
function stopCamera() {
  if (cameraStream) cameraStream.getTracks().forEach(track => track.stop());
  cameraStream = null;
  const video = $('cameraPreview');
  if (video) video.srcObject = null;
  if ($('cameraPanel')) $('cameraPanel').hidden = true;
  if ($('takePhoto')) $('takePhoto').disabled = true;
}
function clearRecordPhotos() {
  recordPhotoUrls.forEach(url => URL.revokeObjectURL(url));
  recordPhotoUrls = [];
}
function showTab(name) {
  if (name !== 'register') stopCamera();
  document.querySelectorAll('.tab').forEach(tab => { tab.hidden = tab.id !== name; });
  document.querySelectorAll('[data-tab]').forEach(button => {
    button.classList.toggle('active', button.dataset.tab === name);
  });
}
function field(form, name) {
  return form.elements.namedItem(name).value.trim();
}
function collectPerson(form, photo, id = undefined) {
  const now = new Date().toISOString();
  return {
    ...(id ? {id} : {}),
    full_name: field(form, 'full_name'),
    phone: field(form, 'phone') || null,
    province: field(form, 'province'),
    district: field(form, 'district'),
    llg: field(form, 'llg'),
    ward: field(form, 'ward'),
    village: field(form, 'village'),
    household_ref: field(form, 'household_ref') || null,
    household_id: field(form, 'household_id') || null,
    roll_assistance: field(form, 'roll_assistance'),
    consent_private_at: now,
    consent_photo_at: photo ? now : null,
    created_by: api.session.user.id
  };
}
async function blobBase64(blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  for (let start = 0; start < bytes.length; start += 8192) {
    binary += String.fromCharCode(...bytes.subarray(start, start + 8192));
  }
  return btoa(binary);
}
function base64Blob(value) {
  const binary = atob(value), bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], {type:'image/jpeg'});
}
async function renderDrafts() {
  const container = $('draftRows');
  container.replaceChildren();
  if (!vault) { container.textContent = 'Draft vault is locked.'; return; }
  const drafts = await vault.list();
  for (const draft of drafts) {
    const row = document.createElement('div'); row.className = 'record';
    const label = document.createElement('div');
    label.textContent = `${draft.person.full_name} • ${draft.person.ward} • saved locally ${new Date(draft.savedAt).toLocaleString()}`;
    const remove = document.createElement('button'); remove.type = 'button'; remove.textContent = 'Discard draft';
    remove.addEventListener('click', async () => {
      if (!window.confirm('Discard this encrypted local draft?')) return;
      await vault.delete(draft.id); await renderDrafts();
    });
    row.append(label, remove); container.append(row);
  }
  if (!drafts.length) container.textContent = 'No local drafts for this staff account.';
}
function applyScope() {
  const form = $('personForm');
  const area = ['province', 'district', 'llg', 'ward'];
  for (const key of area) {
    const input = form.elements.namedItem(key);
    input.value = '';
  }
  form.elements.namedItem('province').dispatchEvent(new Event('change'));
  $('staffLabel').textContent = 'Administrator • single-user test phase';
}
async function refreshRecords(name = '') {
  clearRecordPhotos();
  const container = $('recordRows');
  container.replaceChildren();
  const rows = await api.people(name);
  if (!name) {
    $('recentCount').textContent = rows.length;
    $('photoCount').textContent = rows.filter(row => row.photo_path).length;
  }
  if (!rows.length) {
    container.textContent = 'No visible records found.';
    return;
  }
  for (const row of rows) {
    const card = document.createElement('article');
    card.className = 'record';
    const picture = document.createElement('div');
    picture.className = 'no-photo';
    picture.textContent = row.photo_path ? 'Loading photo' : 'No photo';
    const detail = document.createElement('div');
    const title = document.createElement('strong');
    title.textContent = row.full_name;
    const area = document.createElement('small');
    area.textContent = `${row.village}, ${row.ward}, ${row.llg}, ${row.district}, ${row.province}`;
    const ref = document.createElement('small');
    ref.textContent = `Awari ID: ${row.id} • Household / family unit: ${row.household_ref || 'not recorded'}`;
    const roll = document.createElement('small');
    roll.textContent = `Official roll assistance: ${row.roll_assistance.replaceAll('_', ' ')}`;
    detail.append(title, area, ref, roll);
    if (row.consent_photo_at && !row.photo_path && row.created_by === api.session.user.id) {
      const retry = document.createElement('label');
      retry.className = 'photo-retry';
      retry.textContent = 'Attach consented photo';
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/jpeg,image/png,image/webp';
      input.setAttribute('capture','user');
      input.addEventListener('change', async () => {
        if (!input.files[0]) return;
        input.disabled = true;
        try {
          const photo = await preparePhoto(input.files[0]);
          await api.uploadPhoto(row.id, photo);
          message('recordMessage', `Photo attached to Awari record ${row.id}.`);
          await refreshRecords($('nameSearch').value);
          await modules?.counts();
        } catch (error) {
          message('recordMessage', `Photo attachment for ${row.id} failed: ${error.message}`, true);
          input.disabled = false;
        }
      });
      retry.append(input);
      detail.append(retry);
    }
    const review = document.createElement('button');
    review.type = 'button';
    review.textContent = 'Open review case';
    review.addEventListener('click', () => {
      $('reviewForm').elements.namedItem('person_id').value = row.id;
      showTab('reviews');
      $('reviewForm').elements.namedItem('note').focus();
    });
    detail.append(review);
    if (staff?.role === 'admin') {
      const edit = document.createElement('button');
      edit.type = 'button';
      edit.textContent = 'Correct record';
      edit.addEventListener('click', async () => {
        editingId = row.id;
        const form = $('editForm');
        for (const name of ['full_name','phone','village','household_ref','roll_assistance']) {
          form.elements.namedItem(name).value = row[name] || '';
        }
        await geographyForms.get('editForm').setValues(row);
        message('editMessage', '');
        $('editDialog').showModal();
      });
      detail.append(edit);
    }
    card.append(picture, detail);
    container.append(card);
    if (row.photo_path) {
      api.photo(row.photo_path).then(blob => {
        if (!picture.isConnected) return;
        const url = URL.createObjectURL(blob);
        recordPhotoUrls.push(url);
        const image = document.createElement('img');
        image.alt = `Registration photo for ${row.full_name}`;
        image.src = url;
        picture.replaceWith(image);
      }).catch(() => { picture.textContent = 'Photo unavailable'; });
    }
  }
}

try { api = new AwariApi(config); }
catch (error) { message('loginMessage', error.message, true); $('loginForm').querySelector('button').disabled = true; }

$('loginForm').addEventListener('submit', async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const button = form.querySelector('button');
  button.disabled = true;
  message('loginMessage', 'Signing in…');
  try {
    await api.signIn(field(form, 'email'), field(form, 'password'));
    form.reset();
    staff = await api.staff();
    if (!staff?.active || staff.role !== 'admin') throw new Error('Only the assigned Awari administrator can sign in during this test phase.');
    geographyForms = new Map(await setupGeographyForms([
      $('personForm'), $('areaForm'), $('editForm')
    ]));
    modules = createModules(api, staff, geographyForms);
    applyScope();
    $('loginPanel').hidden = true;
    $('workspace').hidden = false;
    $('signOut').hidden = false;
    await refreshRecords();
    await modules.load();
  } catch (error) {
    const invalidCredentials = error.status === 400 && /invalid login credentials/i.test(error.message);
    message('loginMessage', invalidCredentials
      ? 'Email or password not recognised. Use your assigned Awari administrator account.'
      : error.message, true);
    await api.signOut().catch(() => {});
    $('workspace').hidden = true;
    $('loginPanel').hidden = false;
    $('signOut').hidden = true;
    clearRecordPhotos();
    modules?.dispose();
    modules = null;
    vault?.lock(); vault = null;
  } finally { button.disabled = false; }
});

$('signOut').addEventListener('click', async () => {
  if ($('editDialog').open) $('editDialog').close();
  clearPreview();
  clearRecordPhotos();
  modules?.dispose();
  modules = null;
  vault?.lock(); vault = null;
  $('draftPassphrase').value = '';
  $('syncDrafts').disabled = true;
  $('recordRows').replaceChildren();
  $('personForm').reset();
  $('workspace').hidden = true;
  $('loginPanel').hidden = false;
  $('signOut').hidden = true;
  staff = null;
  try { await api.signOut(); }
  catch { /* Local session is cleared by signOut even on network error. */ }
  message('loginMessage', 'Signed out.');
});
document.querySelectorAll('[data-tab]').forEach(button => button.addEventListener('click', () => showTab(button.dataset.tab)));
$('photoConsent').addEventListener('change', event => {
  $('startCamera').disabled = !event.target.checked;
  if (!event.target.checked) clearPreview();
});
$('startCamera').addEventListener('click', async () => {
  if (!$('photoConsent').checked) {
    message('saveMessage', 'Ask for separate photo permission before opening the camera.', true);
    return;
  }
  if (!navigator.mediaDevices?.getUserMedia) {
    message('saveMessage', 'This browser cannot access a camera. Open Awari in a current browser over HTTPS.', true);
    return;
  }
  try {
    stopCamera();
    cameraStream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: 'user' }, width: { ideal: 1280 }, height: { ideal: 960 } }
    });
    const video = $('cameraPreview');
    video.srcObject = cameraStream;
    $('cameraPanel').hidden = false;
    await video.play();
    $('takePhoto').disabled = false;
    message('saveMessage', 'Camera is ready. Position the person and take the photo.');
  } catch (error) {
    stopCamera();
    const detail = error.name === 'NotAllowedError'
      ? 'Allow camera access in the browser to take a Photo ID.'
      : error.name === 'NotFoundError'
        ? 'No camera was found on this device.'
        : `Could not open the camera: ${error.message}`;
    message('saveMessage', detail, true);
  }
});
$('takePhoto').addEventListener('click', async () => {
  const video = $('cameraPreview');
  if (!cameraStream || !video.videoWidth || !video.videoHeight) {
    message('saveMessage', 'Wait for the live camera picture, then try again.', true);
    return;
  }
  const canvas = document.createElement('canvas');
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
  const photo = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.9));
  if (!photo) {
    message('saveMessage', 'The camera photo could not be captured. Try again.', true);
    return;
  }
  if (currentPhotoUrl) URL.revokeObjectURL(currentPhotoUrl);
  currentPhotoBlob = photo;
  currentPhotoUrl = URL.createObjectURL(photo);
  $('photoPreview').src = currentPhotoUrl;
  $('photoBox').hidden = false;
  stopCamera();
  message('saveMessage', 'Photo captured. Review it below or retake it before saving.');
});
$('closeCamera').addEventListener('click', stopCamera);
$('retakePhoto').addEventListener('click', () => {
  if (currentPhotoUrl) URL.revokeObjectURL(currentPhotoUrl);
  currentPhotoUrl = null;
  currentPhotoBlob = null;
  $('photoPreview').removeAttribute('src');
  $('photoBox').hidden = true;
  $('startCamera').click();
});
$('removePhoto').addEventListener('click', clearPreview);

$('personForm').addEventListener('submit', async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const button = $('savePerson');
  button.disabled = true;
  message('saveMessage', 'Checking and saving…');
  try {
    if (!form.reportValidity()) return;
    modules?.validateHousehold(form);
    if (currentPhotoBlob && !$('photoConsent').checked) throw new Error('Ask for separate photo permission first.');
    const photo = currentPhotoBlob ? await preparePhoto(currentPhotoBlob) : null;
    const person = collectPerson(form, photo);
    const existing = await api.duplicateCandidates(person);
    if (existing.length) {
      if (!window.confirm(`${existing.length}${existing.length === 20 ? '+' : ''} possible same-name record(s) in this ward. Review Records before saving another. Continue?`)) {
        message('saveMessage', 'Possible duplicate. Open Records to review.');
        return;
      }
    }
    const id = await api.createPerson(person);
    let photoFailure = '';
    if (photo) {
      try { await api.uploadPhoto(id, photo); }
      catch (error) { photoFailure = error.message; }
    }
    clearPreview();
    form.reset();
    $('startCamera').disabled = true;
    applyScope();
    await refreshRecords();
    await modules?.counts();
    showTab('records');
    message('recordMessage', photoFailure
      ? `Record ${id} saved, but the photo needs review: ${photoFailure}`
      : `Private Awari record ${id} saved. This is not official electoral enrolment.`, !!photoFailure);
  } catch (error) {
    message('saveMessage', error.message, true);
  } finally { button.disabled = false; }
});
$('searchButton').addEventListener('click', () => refreshRecords($('nameSearch').value).catch(error => {
  $('recordRows').textContent = error.message;
}));
$('recentButton').addEventListener('click', () => {
  $('nameSearch').value = '';
  refreshRecords().catch(error => { $('recordRows').textContent = error.message; });
});
window.addEventListener('pagehide', () => { clearPreview(); clearRecordPhotos(); });
$('unlockDrafts').addEventListener('click', async () => {
  const input = $('draftPassphrase');
  try {
    vault = await DraftVault.unlock(api.session.user.id, input.value);
    input.value = '';
    $('syncDrafts').disabled = false;
    await renderDrafts();
    message('draftMessage', 'Local drafts unlocked for this session.');
  } catch (error) { message('draftMessage', error.message, true); }
  finally { input.value = ''; }
});
$('saveDraft').addEventListener('click', async () => {
  const form = $('personForm');
  try {
    if (!vault) throw new Error('Unlock local drafts first.');
    if (!form.reportValidity()) return;
    modules?.validateHousehold(form);
    if (currentPhotoBlob && !$('photoConsent').checked) throw new Error('Ask for separate photo permission first.');
    const photo = currentPhotoBlob ? await preparePhoto(currentPhotoBlob) : null;
    const id = crypto.randomUUID();
    await vault.save({
      id, userId: api.session.user.id, savedAt: new Date().toISOString(),
      person: collectPerson(form, photo, id),
      photoBase64: photo ? await blobBase64(photo) : null,
      photoObjectId: photo ? 'registration' : null
    });
    clearPreview(); form.reset(); $('startCamera').disabled = true; applyScope();
    await renderDrafts();
    message('saveMessage', `Encrypted draft ${id} saved on this device. It is not yet on the server.`);
  } catch (error) { message('saveMessage', error.message, true); }
});
$('syncDrafts').addEventListener('click', async () => {
  const button = $('syncDrafts'); button.disabled = true;
  try {
    if (!vault || !navigator.onLine) throw new Error('Unlock drafts and connect to the internet first.');
    const drafts = await vault.list();
    let completed = 0;
    for (const draft of drafts) {
      if (draft.userId !== api.session.user.id) throw new Error('Sign in as the original officer.');
      let existing = await api.person(draft.id);
      if (!existing) {
        const candidates = await api.duplicateCandidates(draft.person);
        if (candidates.length && !window.confirm(`Draft ${draft.person.full_name} may duplicate a record in this ward. Continue syncing? Cancel keeps the draft for review.`)) {
          message('draftMessage', `Draft ${draft.id} remains on this device for duplicate review.`);
          continue;
        }
        await api.createPerson(draft.person);
        existing = await api.person(draft.id);
        if (!existing) throw new Error(`Cannot verify saved record ${draft.id}; try again later.`);
      }
      if (draft.photoBase64 && !existing.photo_path) {
        await api.uploadPhoto(draft.id, base64Blob(draft.photoBase64), draft.photoObjectId);
      }
      await vault.delete(draft.id);
      completed++;
      message('draftMessage', `Synced ${completed} of ${drafts.length} drafts.`);
    }
    await renderDrafts();
    await refreshRecords();
    await modules?.counts();
    message('draftMessage', `Synced ${completed} drafts. Remaining drafts stay encrypted on this device.`);
  } catch (error) { message('draftMessage', error.message, true); }
  finally { button.disabled = !vault; }
});
$('cancelEdit').addEventListener('click', () => $('editDialog').close());
$('editForm').addEventListener('submit', async event => {
  event.preventDefault();
  if (!editingId || staff?.role !== 'admin') return;
  const form = event.currentTarget;
  const changes = {};
  for (const name of ['full_name','province','district','llg','ward','village','roll_assistance']) changes[name] = field(form,name);
  for (const name of ['phone','household_ref']) changes[name] = field(form,name) || null;
  try {
    const params = new URLSearchParams({id:`eq.${editingId}`,select:'id'});
    const response = await api.request(`/rest/v1/awari_people?${params}`, {
      method:'PATCH', headers:{'Content-Type':'application/json',Prefer:'return=representation'},
      body:JSON.stringify(changes)
    });
    if (!(await response.json()).length) throw new Error('Correction was not applied.');
    $('editDialog').close();
    editingId = null;
    await refreshRecords();
    await modules?.counts();
    message('recordMessage','Correction saved and audited.');
  } catch (error) { message('editMessage',error.message,true); }
});
