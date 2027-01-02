import {historyPanel} from './history.js';
import { matchesScope, allowed, groups, levels as scopeKeys, sameAccess, accessPanel, managementSummary } from './access.js';
import { createAtlas } from './atlas.js';
import { fieldWorkspace } from './field.js';
import { config } from './config.js';
import { AwariApi, preparePhoto, tally, areaSummary, deliverDraft } from './api.js';
import { createModules } from './modules.js';
import { DraftVault } from './drafts.js';
import { setupGeographyForms } from './geography.js';

if ('serviceWorker' in navigator) {
  addEventListener('load', () => navigator.serviceWorker.register('./service-worker.js').catch(() => {}));
}

const $ = id => document.getElementById(id);
let openHistory;
let api, board, control, managementMap;
function applyAccess(){
  const role=staff.role;
  $('historyShortcut').hidden=!['admin','management'].includes(role);
  if(!$('historyShortcut').hidden){
    openHistory=historyPanel(()=>api);
    $('historyShortcut').onclick=()=>showTab('history');
  }
  for(const btn of document.querySelectorAll('[data-tab]'))btn.hidden=!allowed(role,btn.dataset.tab);
  for(const item of document.querySelectorAll('[data-admin]'))item.hidden=role!=='admin';
  $('staffLabel').textContent=groups[role]+(role==='officer'?' • '+staff.llg+' / '+(staff.wards?.join(', ')??staff.ward??'All wards'):'');
  if(role==='management'){
    $('summary').append($('helaReport'));
    $('totalLocal').parentElement.hidden=true;
    $('openQueue').hidden=true;
    $('areaCounts').querySelector('th:last-child').hidden=true;
    $('areaCounts').nextElementSibling.hidden=true;
    $('network').textContent='Management • Summary figures only';
    managementMap=createAtlas(()=>summary,()=>({rows:[]}));
  }
}
function restrictArea(form){
  if(staff?.role!=='officer')return;
  for(const level of scopeKeys)form.elements.namedItem(level).disabled=!(level==='ward' && (staff.ward===null || staff.wards?.length) && form.id==='personForm');
}
function setOfficerArea(){
  if(staff?.role==='officer')queueMicrotask(async()=>{
    await geographyForms.get('personForm').setValues(staff.wards?{...staff,ward:''}:staff);
    restrictArea($('personForm'));
  });
}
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
  if(!staff || !allowed(staff.role,name))return;
  if(name==='history')openHistory?.();
  if(name==='access')control?.load();
  if(name==='coverage'){board?.refresh();refreshSummary();}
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
    row.append(label);if(staff?.role==='admin')row.append(remove); container.append(row);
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
  setOfficerArea();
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
    if (staff?.role==='admin'||staff?.role==='officer') {
      const edit = document.createElement('button');
      edit.type = 'button';
      edit.textContent = 'Correct record';
      edit.addEventListener('click', async () => {
        editingId = row.id;
        const form = $('editForm');
        for (const name of ['full_name','phone','village','household_ref','roll_assistance']) {
          form.elements.namedItem(name).value = row[name] || '';
        }
        await geographyForms.get('editForm').setValues(row);restrictArea(form);
        message('editMessage', '');
        $('editDialog').showModal();
      });
      detail.append(edit);
      if(staff.role==='admin'){
        const del=document.createElement('button');del.type='button';del.textContent='Delete';
        del.onclick=()=>control.recycle(row);detail.append(del);
      }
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

const deviceUser=localStorage.getItem('awari.offline.user');
async function authenticate(form,expected){
  const client=new AwariApi(config);
  const user=await client.signIn(field(form,'email'),form.elements.namedItem('password').value);
  const record=await client.staff();
  if((expected && user.id!==expected) || !record?.active || !Object.hasOwn(groups,record.role) || record.user_id!==user.id){
    await client.signOut().catch(()=>{});
    throw Error('This account has no active access. Contact the administrator.');
  }
  if(expected && !sameAccess(staff,record)){await client.signOut().catch(()=>{});lockDevice();throw Error('Access changed. Sign in again.');}
  staff=record;
  api=client;
  return user.id;
}
$('loginForm').addEventListener('submit',async event=>{
  event.preventDefault();
  const form=event.currentTarget;
  $('enter').disabled=true;
  try{
    const email=field(form,'email').toLowerCase();
    const password=form.elements.namedItem('password').value;
    message('loginMessage','Signing in…');
    let uid,online=false;
    if(navigator.onLine){
      try{uid=await authenticate(form);online=true;}
      catch(err){
        if(!(err instanceof TypeError || err.name==='AbortError' || err.status>=500))throw err;
      }
    }
    if(!online){
      uid=deviceUser;
      if(!uid)throw Error('Connect to the internet for the first sign-in.');
    }
    if(online && staff.role==='management'){
      localStorage.removeItem('awari.offline.user');
      form.reset();applyAccess();$('loginPanel').hidden=true;$('workspace').hidden=false;
      $('lock').hidden=false;$('signOut').hidden=false;showTab('summary');
      await refreshSummary();
      setInterval(()=>{if(!document.hidden)refreshSummary();},60000);
      return;
    }
    const owner=await DraftVault.signIn(uid,email,password,online,$('previousKey').value);
    if(online){
      await owner.fieldData('permission',{...staff,checked:Date.now()});
      await owner.resumeToken(api.session.refresh_token);
      localStorage.setItem('awari.offline.user',uid);
      navigator.storage?.persist?.().catch(()=>{});
    }else{
      staff=await owner.fieldData('permission');
      if(!staff?.active || !['admin','officer'].includes(staff.role) || staff.user_id!==uid)throw Error('Connect to verify access before continuing.');
      const token=await owner.resumeToken();
      api.session=token?{user:{id:uid},refresh_token:token,expires_at_ms:0}:null;
    }
    api.onRenew=next=>owner.resumeToken(next.refresh_token);
    geographyForms=new Map(await setupGeographyForms([$('personForm'),$('areaForm'),$('editForm'),$('assignForm'),$('grantForm')]));
    vault=owner;
    applyAccess();
    if(staff.role==='admin'){
      control=accessPanel(()=>api,geographyForms.get('grantForm'),async()=>{await refreshRecords();await modules?.counts();await refreshSummary();});
      board=await fieldWorkspace(owner,()=>api,()=>pendingAreas?sum(pendingAreas):0,geographyForms.get('personForm'),()=>summary);
    }
    const cached=await vault.snapshot().catch(()=>null);
    summary=cached?.scope && sameAccess(staff,cached.scope)?cached:null;
    await renderDrafts();
    applyScope();form.reset();
    $('loginPanel').hidden=true;$('workspace').hidden=false;
    $('lock').hidden=false;$('signOut').hidden=false;
    $('renew').hidden=!!api.session;
    showTab('summary');connection();schedule(100);
  }catch(e){
    vault?.lock();vault=null;
    if(e.recover)$('recoverVault').hidden=false;
    message('loginMessage',e.message,true);
  }finally{$('enter').disabled=false;}
});
$('renew').onsubmit=async event=>{
  event.preventDefault();
  const form=event.currentTarget;
  const btn=form.querySelector('button');btn.disabled=true;
  try{
    await authenticate(form,vault.userId);
    const owner=vault;
    api.onRenew=next=>owner.resumeToken(next.refresh_token);
    await api.onRenew(api.session);
    form.reset();form.hidden=true;failures=0;
    modules?.dispose();modules=null;
    schedule(100);
  }catch(e){message('renewError',e.message,true);}
  finally{btn.disabled=false;}
};
function lockDevice(){
  clearTimeout(retryTimer);clearPreview();clearRecordPhotos();
  vault?.lock();vault=null;
  $('workspace').hidden=true;location.reload();
}
$('lock').onclick=lockDevice;
$('signOut').onclick=async()=>{
  clearTimeout(retryTimer);
  api.onRenew=null;
  await vault?.resumeToken(null);
  if(navigator.onLine && api.session?.access_token)api.signOut().catch(()=>{});
  lockDevice();
};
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

$('searchButton').addEventListener('click', () => refreshRecords($('nameSearch').value).catch(error => {
  $('recordRows').textContent = error.message;
}));
$('recentButton').addEventListener('click', () => {
  $('nameSearch').value = '';
  refreshRecords().catch(error => { $('recordRows').textContent = error.message; });
});
window.addEventListener('pagehide', () => { clearPreview(); clearRecordPhotos(); });
$('personForm').addEventListener('submit', async event=>{
  event.preventDefault();
  const form=event.currentTarget;
  if($('savePerson').disabled || !vault)return;
  $('savePerson').disabled=true;
  try{
    if (!form.reportValidity()) return;
    modules?.validateHousehold(form);
    if (currentPhotoBlob && !$('photoConsent').checked) throw new Error('Ask for separate photo permission first.');
    const photo = currentPhotoBlob ? await preparePhoto(currentPhotoBlob) : null;
    const id = crypto.randomUUID();
    const person=collectPerson(form,photo,id);
    if(staff?.role==='officer' && !matchesScope(staff,person))throw Error('Select a ward in your assigned area.');
    const assigned=board?.match(person);
    if(assigned)person.assignment_id=assigned.id;
    await vault.save({
      id, userId: vault.userId, savedAt: new Date().toISOString(),
      person,
      photoBase64: photo ? await blobBase64(photo) : null,
      photoObjectId: photo ? 'registration' : null
    });
    clearPreview(); form.reset(); $('startCamera').disabled = true; applyScope();
    message('saveMessage',staff?.role==='officer'?'Saved for '+person.ward+'.':assigned?'Saved for '+assigned.officer+' • '+assigned.ward:board?.assigned()?'Saved without assignment credit. This ward does not match the device assignments.':'Registration saved on this device. No assignment loaded.');
    schedule(100);
    await renderDrafts().catch(()=>statusLine('Registration saved. Reopen Awari to check transfers.'));
  } catch (error) { message('saveMessage', error.message, true); }
  finally { $('savePerson').disabled=false; }
});
$('syncDrafts').onclick=()=>drain(true);
$('cancelEdit').addEventListener('click', () => $('editDialog').close());
$('editForm').addEventListener('submit', async event => {
  event.preventDefault();
  if (!editingId || !['officer','admin'].includes(staff?.role)) return;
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

let reachable=false, summary=null, pendingAreas=null, revision=0, syncing=false;
const sum=groups=>Object.values(groups).reduce((n,g)=>n+g.count,0);
function paint(){
  board?.paintMap?.();managementMap?.();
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
    if(staff?.role!=='management')row.insertCell().textContent=pendingAreas?(local[key]?.count||0):'—';
  }
  if(!body.rows.length) {
    const cell=body.insertRow().insertCell();cell.colSpan=3;
    cell.textContent=filter?'No matching locations.':'No LLG counts to display.';
  }
}
function connection(){
  if(staff?.role==='management'){
    $('network').textContent=navigator.onLine?'Management • Summary figures only':'Offline • Last received totals';
    if(navigator.onLine)refreshSummary();return;
  }
  const live=reachable && navigator.onLine && !!api.session;
  $('network').textContent=live?'Connected • Automatic sync active':'Saving on this device • Transfers resume when connected';
  $('network').classList.toggle('connected',live);
  $('syncDrafts').disabled=!navigator.onLine || !vault || !api.session || syncing;
  $('reloadSummary').disabled=!live;
  $('householdSelect').disabled=!live;
  for(const b of document.querySelectorAll('[data-tab]')){
    if(!['register','summary','drafts','coverage','history'].includes(b.dataset.tab)) b.disabled=!live;
  }
  if(!live && !['register','summary','drafts','coverage','history'].some(id=>!$(id).hidden))showTab('summary');
}
async function refreshSummary(){
  if(!navigator.onLine || !api.session)return;
  const seq=++revision;
  $('asOf').textContent='Checking server totals…';
  try{
    const data=staff?.role==='management'?await managementSummary(api):await areaSummary(api);
    if(seq!==revision)return;
    summary=data;paint();
    if(vault) await vault.snapshot({...data,scope:staff});
  }catch(e){
    if(staff?.role==='management' && [401,403].includes(e.status)){lockDevice();return;}
    if(seq===revision){paint();$('asOf').textContent+=' Refresh or offline copy failed. Retry when connected.';}
  }
}
$('reloadSummary').onclick=refreshSummary;
$('mapSync').onclick=()=>{refreshSummary();board?.refresh();};
$('openQueue').onclick=()=>showTab('drafts');
$('filterArea').oninput=paint;
for(const name of ['online','offline'])window.addEventListener(name,()=>{
  if($('workspace').hidden)return;
  reachable=false;connection(); schedule(500+Math.random()*4000);
});
let retryTimer, failures=0, needsAnother=false;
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
    reachable=false;connection();
    statusLine(count+' queued on this device. Waiting for a connection.');
    schedule(30000);return;
  }
  if(!api.session || !$('renew').hidden){
    $('renew').hidden=false;statusLine('Sign in to resume transfers. Registrations stay on this device.');
    return;
  }

  syncing=true;needsAnother=false;
  $('signOut').disabled=true;connection();
  let sent=0, review=0, rejected=0, wait=0;
  try{
    if(count || !reachable)statusLine('Checking connection to Awari…');
    const active=await api.staff();
    if(!active?.active || active.user_id!==owner.userId || (staff && !sameAccess(staff,active))){
      await owner.fieldData('permission',null);await owner.resumeToken(null);lockDevice();return;
    }
    if(owner.fieldData)await owner.fieldData('permission',{...active,checked:Date.now()});
    if(owner!==vault)return;
    const restored=!reachable;
    reachable=true;staff=active;
    const queue=await owner.list();
    if(!modules){
      modules=createModules(api,staff,geographyForms);
    }
    if(restored && !queue.length){
      modules.load().catch(()=>{});
      refreshRecords().catch(()=>{});
      refreshSummary();
    }
    connection();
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
    statusLine(!queue.length?'All registrations on this device are synced.':sent+' confirmed this run • '+review+' possible duplicates • '+rejected+' need correction. '+(review?'Open Transfers and select Sync now to review.':''));
    if(sent===25 && queue.length>sent)wait=1000;
    else if(review || rejected)wait=300000;
  }catch(e){
    if([401,403].includes(e.status) || (e.status===400 && !sent)){
      reachable=false;$('renew').hidden=false;
      statusLine('Access needs verification. Sign in online again. Unsynced drafts remain encrypted.');
    }else{
      reachable=false;
      wait=Math.min(120000,5000*2**Math.min(failures++,5))+Math.random()*4000;
      statusLine('Transfer interrupted. Unsynced drafts retained. Retrying in '+Math.ceil(wait/1000)+' seconds.');
    }
  }finally{
    try{await renderDrafts();}
    catch{statusLine('Cannot read local queue. Keep this installation and check device storage.');}
    if(reachable)board?.refresh();
    syncing=false;$('signOut').disabled=false;connection();
    if((sent || manual) && wait!==1000 && reachable){refreshSummary();refreshRecords().catch(()=>{});modules?.load().catch(()=>{});}
    if(needsAnother)schedule(1000);else if(wait)schedule(wait);
    else if(reachable)schedule(90000+Math.random()*15000);
  }
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)schedule(500);});
window.addEventListener('pageshow',()=>schedule(500));
