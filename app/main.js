import { config } from './config.js';
import { AwariApi, preparePhoto, tally, areaSummary, deliverDraft } from './api.js';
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
    created_by: vault?.userId ?? api.session.user.id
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
  const owner=vault;
  const drafts = await owner.list();
  if(owner!==vault) return;
  container.replaceChildren();
  pendingAreas={};
  for(const draft of drafts) tally(pendingAreas,draft.person);
  paint();
  for (const draft of drafts) {
    const row = document.createElement('div'); row.className = 'record';
    const label = document.createElement('div');
    label.textContent = `${draft.person.full_name} • ${draft.person.ward} • saved locally ${new Date(draft.savedAt).toLocaleString()}`;
    const remove = document.createElement('button'); remove.type = 'button'; remove.textContent = 'Discard draft';
    remove.addEventListener('click', async () => {
      if(syncing)return;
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
          await modules?.counts(); refreshSummary();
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
    paint(); showTab('summary'); connection(); refreshSummary();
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
  clearTimeout(retryTimer);
  api.onRenew=null;
  if(vault) await vault.resumeToken(null);
  if(localOnly){vault?.lock();api.session=null;location.reload();return;}
  $('transfer').textContent=''; $('rememberSync').checked=false;
  summary=null; pendingAreas=null; revision++;
  $('draftRows').replaceChildren(); $('areaRows').replaceChildren();
  $('filterArea').value=''; $('staffLabel').textContent='';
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
  if($('saveDraft').disabled)return;
  if(vault || localOnly || !navigator.onLine){ $('saveDraft').click(); return; }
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
    await modules?.counts(); refreshSummary();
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
    localStorage.setItem('awari.offline.user',vault.userId);
    await configureResume($('rememberSync').checked);
    if(summary) await vault.snapshot(summary);
    else summary=await vault.snapshot();
    connection();
    await renderDrafts();
    message('draftMessage','Local storage ready. Keep Awari open to sync automatically.');
    schedule(100);
  } catch (error) { message('draftMessage', error.message, true); }
  finally { input.value = ''; }
});
$('saveDraft').addEventListener('click', async () => {
  const form = $('personForm');
  try {
    if ($('savePerson').disabled)return;
    if (!vault) throw new Error('Open Offline drafts and unlock with your local passphrase first. Return to Register to save this form.');
    $('saveDraft').disabled=true;
    if (!form.reportValidity()) return;
    modules?.validateHousehold(form);
    if (currentPhotoBlob && !$('photoConsent').checked) throw new Error('Ask for separate photo permission first.');
    const photo = currentPhotoBlob ? await preparePhoto(currentPhotoBlob) : null;
    const id = crypto.randomUUID();
    await vault.save({
      id, userId: vault.userId, savedAt: new Date().toISOString(),
      person: collectPerson(form, photo, id),
      photoBase64: photo ? await blobBase64(photo) : null,
      photoObjectId: photo ? 'registration' : null
    });
    clearPreview(); form.reset(); $('startCamera').disabled = true; applyScope();
    await renderDrafts();
    schedule(100);
    message('saveMessage', `Saved on this device. Check the transfer status above for server confirmation.`);
  } catch (error) { message('saveMessage', error.message, true); }
  finally { $('saveDraft').disabled=false; }
});
$('syncDrafts').onclick=()=>drain(true);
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
    await modules?.counts(); refreshSummary();
    message('recordMessage','Correction saved and audited.');
  } catch (error) { message('editMessage',error.message,true); }
});

let localOnly=false, summary=null, pendingAreas=null, revision=0, syncing=false;
const sum=groups=>Object.values(groups).reduce((n,g)=>n+g.count,0);
function paint(){
  const online=summary?.groups||{}, local=pendingAreas||{};
  $('totalServer').textContent=summary?sum(online).toLocaleString():'Unknown';
  $('totalLLG').textContent=summary?Object.values(online).filter(g=>g.area[2]!=='Unspecified').length:'Unknown';
  $('totalLocal').textContent=pendingAreas?sum(local):'Locked';
  $('asOf').textContent=summary?'Server totals as of '+new Date(summary.at).toLocaleString():'No saved server totals yet.';
  const filter=$('filterArea').value.trim().toLowerCase();
  const body=$('areaRows');body.replaceChildren();
  const keys=[...new Set([...Object.keys(online),...Object.keys(local)])].sort((a,b)=>(online[b]?.count||0)-(online[a]?.count||0)||a.localeCompare(b));
  for(const key of keys){
    const [province,district,llg]=(online[key]||local[key]).area;
    if(![province,district,llg].join(' ').toLowerCase().includes(filter)) continue;
    const row=body.insertRow(), label=row.insertCell(), detail=document.createElement('small');
    detail.textContent=district+' / '+province;
    label.append(llg,detail);
    row.insertCell().textContent=summary?(online[key]?.count||0).toLocaleString():'—';
    row.insertCell().textContent=pendingAreas?(local[key]?.count||0):'—';
  }
  if(!body.rows.length) {
    const cell=body.insertRow().insertCell();cell.colSpan=3;
    cell.textContent=filter?'No matching locations.':'No LLG counts to display.';
  }
}
function connection(){
  const live=!localOnly && navigator.onLine;
  $('network').textContent=localOnly?(navigator.onLine?'Local workspace • Server access limited to synchronisation and totals.':'Offline workspace • Save encrypted drafts on this device.'):
    live?'Online mode • Unlock Offline drafts for automatic transfers.':'Offline • Unlock Offline drafts before saving. Server features require internet.';
  $('network').classList.toggle('connected',live);
  $('syncDrafts').disabled=!navigator.onLine || !vault || !api.session || syncing;
  $('unlockDrafts').disabled=!!vault;
  $('rememberSync').disabled=!!vault;
  $('reloadSummary').disabled=!live;
  $('savePerson').textContent=vault?'Save on device & auto-sync':live?'Save private record':'Save encrypted offline draft';
  $('saveDraft').hidden=!!vault || !live;
  if(vault && live) $('network').textContent='Automatic sync enabled • Registrations save locally first.';
  $('householdSelect').disabled=!live;
  if(!live) $('householdSelect').value='';
  for(const b of document.querySelectorAll('[data-tab]')){
    if(!['register','summary','drafts'].includes(b.dataset.tab)) b.disabled=!live;
  }
  if(!live && !['register','summary','drafts'].some(id=>!$(id).hidden))showTab('summary');
}
async function refreshSummary(){
  if(!navigator.onLine || !api.session)return;
  const seq=++revision;
  $('asOf').textContent='Checking server totals…';
  try{
    const data=await areaSummary(api);
    if(seq!==revision)return;
    summary=data;paint();
    if(vault) await vault.snapshot(data);
  }catch(e){
    if(seq===revision){paint();$('asOf').textContent+=' Refresh or offline copy failed. Retry when connected.';}
  }
}
$('reloadSummary').onclick=refreshSummary;
$('openQueue').onclick=()=>showTab('drafts');
$('filterArea').oninput=paint;
for(const name of ['online','offline'])window.addEventListener(name,()=>{
  if($('workspace').hidden)return;
  connection(); schedule(500+Math.random()*4000);
  if(navigator.onLine && !vault)refreshSummary();
});
$('localLogin').onsubmit=async e=>{
  e.preventDefault();
  const key=$('localKey').value; $('localKey').value='';
  const button=e.currentTarget.querySelector('button');
  button.disabled=true;
  try{
    const uid=localStorage.getItem('awari.offline.user');
    if(!uid)throw Error('Sign in online and unlock Offline drafts once on this device.');
    const opened=await DraftVault.unlock(uid,key,true);
    geographyForms=new Map(await setupGeographyForms([$('personForm')]));
    summary=await opened.snapshot();
    vault=opened; localOnly=true;
    const token=await opened.resumeToken();
    if(token){
      api.session={user:{id:uid},refresh_token:token,expires_at_ms:0};
      api.onRenew=next=>opened.resumeToken(next.refresh_token);
    }
    $('rememberSync').parentElement.hidden=true;
    await renderDrafts();
    applyScope(); $('staffLabel').textContent='Local drafts only';
    $('householdSelect').disabled=true;
    $('unlockDrafts').hidden=true; $('draftPassphrase').parentElement.hidden=true;
    $('loginPanel').hidden=true; $('workspace').hidden=false; $('signOut').hidden=false;
    showTab('summary');connection();schedule(300);
   }catch(err){localOnly=false;api.session=null;api.onRenew=null;vault?.lock();vault=null;message('loginMessage',err.message,true);}
  finally{button.disabled=false;}
};

let retryTimer, failures=0, needsAnother=false;
async function configureResume(remember){
  const owner=vault;
  api.onRenew=remember?next=>owner.resumeToken(next.refresh_token):null;
  await owner.resumeToken(remember?api.session.refresh_token:null);
  navigator.storage?.persist?.().catch(()=>{});
}
function schedule(ms){
  if(!vault)return;
  if(syncing){needsAnother=true;return;}
  clearTimeout(retryTimer);
  retryTimer=setTimeout(()=>drain(false),ms);
}
function statusLine(value){$('transfer').textContent=value;}
async function drain(manual){
  if(!vault || syncing)return;
  const owner=vault;
  clearTimeout(retryTimer);
  const count=pendingAreas?sum(pendingAreas):0;
  if(!navigator.onLine){
    statusLine(count+' queued on this device. Waiting for a connection.');
    schedule(30000);return;
  }
  if(!api.session){
    statusLine('Automatic access unavailable. Sign in online and unlock Offline drafts to sync.');
    return;
  }
  if(!manual && !count){statusLine('No pending transfers on this device.');refreshSummary();return;}
  syncing=true;needsAnother=false;
  $('signOut').disabled=true;connection();
  let sent=0, review=0, rejected=0, wait=0;
  try{
    statusLine('Checking connection to Awari…');
    const active=await api.staff();
    if(!active?.active || active.role!=='admin' || active.user_id!==owner.userId)
      throw Object.assign(Error('Access unavailable'),{status:403});
    const queue=await owner.list();
    for(const item of queue){
      if(sent>=25)break;
      if(!navigator.onLine)throw Error('Connection lost');
      statusLine('Sending registrations • '+sent+' confirmed of '+queue.length);
      const draft=await owner.load(item.id);
      if(!draft)continue;
      try{
        const result=await deliverDraft(api,owner,draft,base64Blob,d=>manual &&
          confirm('Possible duplicate: '+d.person.full_name+' in '+d.person.ward+'. Have you verified this is a different person? Cancel keeps the draft.'));
        if(result==='sent')sent++;else review++;
      }catch(e){
        if([400,409,413,422].includes(e.status)){rejected++;continue;}
        throw e;
      }
    }
    failures=0;
    statusLine(sent+' confirmed this run • '+review+' possible duplicates • '+rejected+' need correction. '+(review?'Open Offline drafts and select Sync now to review.':''));
    if(sent===25 && queue.length>sent)wait=1000;
    else if(review || rejected)wait=300000;
  }catch(e){
    if([401,403].includes(e.status) || (e.status===400 && !sent)){
      statusLine('Access needs verification. Sign in online again. Unsynced drafts remain encrypted.');
    }else{
      wait=Math.min(120000,5000*2**Math.min(failures++,5))+Math.random()*4000;
      statusLine('Transfer interrupted. Unsynced drafts retained. Retrying in '+Math.ceil(wait/1000)+' seconds.');
    }
  }finally{
    try{await renderDrafts();}
    catch{statusLine('Cannot read local queue. Keep this installation and check device storage.');}
    syncing=false;$('signOut').disabled=false;connection();
    if((sent || manual) && wait!==1000)refreshSummary();
    if(needsAnother)schedule(1000);else if(wait)schedule(wait);
  }
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)schedule(500);});
window.addEventListener('pageshow',()=>schedule(500));
