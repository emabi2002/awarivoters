import { config } from './config.js';
import { AwariApi, preparePhoto } from './api.js';
import { createModules } from './modules.js';

const $ = id => document.getElementById(id);
let api;
let staff;
let modules;
let currentPhotoUrl;
let recordPhotoUrls = [];
let editingId = null;

function message(id, value, error = false) {
  $(id).textContent = value;
  $(id).classList.toggle('error', error);
}
function clearPreview() {
  if (currentPhotoUrl) URL.revokeObjectURL(currentPhotoUrl);
  currentPhotoUrl = null;
  $('photoPreview').removeAttribute('src');
  $('photoBox').hidden = true;
  $('photoInput').value = '';
}
function clearRecordPhotos() {
  recordPhotoUrls.forEach(url => URL.revokeObjectURL(url));
  recordPhotoUrls = [];
}
function showTab(name) {
  document.querySelectorAll('.tab').forEach(tab => { tab.hidden = tab.id !== name; });
  document.querySelectorAll('[data-tab]').forEach(button => {
    button.classList.toggle('active', button.dataset.tab === name);
  });
}
function field(form, name) {
  return form.elements.namedItem(name).value.trim();
}
function applyScope() {
  const form = $('personForm');
  const area = ['province', 'district', 'llg', 'ward'];
  for (const key of area) {
    const input = form.elements.namedItem(key);
    input.value = staff.role === 'officer' ? staff[key] : '';
    input.readOnly = staff.role === 'officer';
  }
  $('staffLabel').textContent = staff.role === 'admin'
    ? 'Administrator • all assigned areas'
    : `Officer • ${staff.province} / ${staff.district} / ${staff.llg} / ${staff.ward}`;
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
    ref.textContent = `Awari ID: ${row.id} • Household: ${row.household_ref || 'not recorded'}`;
    const roll = document.createElement('small');
    roll.textContent = `Official roll assistance: ${row.roll_assistance.replaceAll('_', ' ')}`;
    detail.append(title, area, ref, roll);
    if (staff?.role === 'admin') {
      const edit = document.createElement('button');
      edit.type = 'button';
      edit.textContent = 'Correct record';
      edit.addEventListener('click', () => {
        editingId = row.id;
        const form = $('editForm');
        for (const name of ['full_name','phone','province','district','llg','ward','village','household_ref','roll_assistance']) {
          form.elements.namedItem(name).value = row[name] || '';
        }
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
    if (!staff?.active) throw new Error('This account has no active Awari assignment.');
    modules = createModules(api, staff);
    applyScope();
    $('loginPanel').hidden = true;
    $('workspace').hidden = false;
    $('signOut').hidden = false;
    await refreshRecords();
    await modules.load();
  } catch (error) {
    message('loginMessage', error.message, true);
    await api.signOut().catch(() => {});
    $('workspace').hidden = true;
    $('loginPanel').hidden = false;
    $('signOut').hidden = true;
    clearRecordPhotos();
    modules?.dispose();
    modules = null;
  } finally { button.disabled = false; }
});

$('signOut').addEventListener('click', async () => {
  if ($('editDialog').open) $('editDialog').close();
  clearPreview();
  clearRecordPhotos();
  modules?.dispose();
  modules = null;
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
  $('photoInput').disabled = !event.target.checked;
  if (!event.target.checked) clearPreview();
});
$('photoInput').addEventListener('change', event => {
  clearPreviewUrlOnly();
  const file = event.target.files[0];
  if (!file) return;
  if (!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size > 8 * 1024 * 1024) {
    clearPreview();
    message('saveMessage', 'Choose a JPEG, PNG or WebP photo smaller than 8 MB.', true);
    return;
  }
  currentPhotoUrl = URL.createObjectURL(file);
  $('photoPreview').src = currentPhotoUrl;
  $('photoBox').hidden = false;
});
function clearPreviewUrlOnly() {
  if (currentPhotoUrl) URL.revokeObjectURL(currentPhotoUrl);
  currentPhotoUrl = null;
  $('photoPreview').removeAttribute('src');
  $('photoBox').hidden = true;
}
$('removePhoto').addEventListener('click', clearPreview);

$('personForm').addEventListener('submit', async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const button = $('savePerson');
  button.disabled = true;
  message('saveMessage', 'Checking and saving…');
  try {
    if (!form.reportValidity()) return;
    const file = $('photoInput').files[0];
    if (file && !$('photoConsent').checked) throw new Error('Ask for separate photo permission first.');
    const photo = file ? await preparePhoto(file) : null;
    const name = field(form, 'full_name');
    const ward = field(form, 'ward');
    const existing = await api.people(name);
    if (existing.some(person => person.ward.toLowerCase() === ward.toLowerCase())) {
      if (!window.confirm('A record with this exact name and ward exists. Review before saving another. Continue?')) {
        message('saveMessage', 'Possible duplicate. Open Records to review.');
        return;
      }
    }
    const now = new Date().toISOString();
    const person = {
      full_name: name,
      phone: field(form, 'phone') || null,
      province: field(form, 'province'),
      district: field(form, 'district'),
      llg: field(form, 'llg'),
      ward,
      village: field(form, 'village'),
      household_ref: field(form, 'household_ref') || null,
      household_id: field(form, 'household_id') || null,
      roll_assistance: field(form, 'roll_assistance'),
      consent_private_at: now,
      consent_photo_at: photo ? now : null,
      created_by: api.session.user.id
    };
    const id = await api.createPerson(person);
    let photoFailure = '';
    if (photo) {
      try { await api.uploadPhoto(id, photo); }
      catch (error) { photoFailure = error.message; }
    }
    clearPreview();
    form.reset();
    applyScope();
    await refreshRecords();
    await modules?.counts();
    showTab('records');
    message('recordMessage', photoFailure
      ? `Record ${id} saved, but the photo needs review: ${photoFailure}`
      : `Private Awari record ${id} saved. This is not official electoral enrolment.`, !!photoFailure);
    if (photoFailure) window.alert(`Record saved, but photo attachment failed. Reference: ${id}`);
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
