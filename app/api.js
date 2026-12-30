export class AwariApi {
  constructor(config, fetcher = (url, options) => globalThis.fetch(url, options)) {
    this.url = config.supabaseUrl.replace(/\/$/, '');
    this.key = config.publishableKey;
    this.fetcher = fetcher;
    this.session = null;
    if (!/^https:\/\//.test(this.url) || !this.key) {
      throw new Error('Configure the Awari Supabase URL and publishable key first.');
    }
  }

  async raw(path, options = {}) {
    const headers = { apikey: this.key, ...options.headers };
    const controller=new AbortController();
    const timeout=path.startsWith('/rest/v1/awari_staff?')?12000:60000;
    const timer=setTimeout(()=>controller.abort(),timeout);
    let response;
    try {
      response=await this.fetcher(this.url+path,{...options,headers,signal:controller.signal});
      // Keep the deadline active if signal drops after headers but before the body.
      if(response.body && typeof response.arrayBuffer==='function'){
        response=new Response(await response.arrayBuffer(),{status:response.status,headers:response.headers});
      }
    } finally { clearTimeout(timer); }
    if (!response.ok) {
      let detail = '';
      try {
        const body = await response.json();
        detail = body.message || body.msg || body.error_description || body.error || '';
      } catch { /* The status is sufficient. */ }
      const error = new Error(detail || `Request failed (${response.status}).`);
      error.status = response.status;
      throw error;
    }
    return response;
  }

  async signIn(email, password) {
    const response = await this.raw('/auth/v1/token?grant_type=password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });
    this.session = await response.json();
    this.session.expires_at_ms = Date.now() + this.session.expires_in * 1000;
    return this.session.user;
  }

  async ensureSession() {
    if (!this.session) throw new Error('Sign in again.');
    if (Date.now() < this.session.expires_at_ms - 30000) return;
    if (!this.refreshing) this.refreshing=this.renew(this.session).finally(()=>{this.refreshing=null;});
    await this.refreshing;
  }

  async renew(previous) {
    const response = await this.raw('/auth/v1/token?grant_type=refresh_token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: this.session.refresh_token })
    });
    const next=await response.json();
    if(previous!==this.session || next.user.id!==previous.user.id) throw Error('Session changed. Sign in again.');
    next.expires_at_ms=Date.now()+next.expires_in*1000;
    this.session=next;
    await this.onRenew?.(next);
  }

  async request(path, options = {}) {
    await this.ensureSession();
    return this.raw(path, {
      ...options,
      headers: { Authorization: `Bearer ${this.session.access_token}`, ...options.headers }
    });
  }

  async signOut() {
    if (this.session) {
      try { await this.request('/auth/v1/logout?scope=local', { method: 'POST' }); }
      finally { this.session = null; }
    }
  }

  async staff() {
    const userId = this.session?.user?.id;
    const params = new URLSearchParams({
      select: 'user_id,role,province,district,llg,ward,wards,active',
      user_id: `eq.${userId}`,
      limit: '1'
    });
    const response = await this.request(`/rest/v1/awari_staff?${params}`);
    return (await response.json())[0] || null;
  }

  async people(name = '') {
    const params = new URLSearchParams({
      select: 'id,full_name,phone,province,district,llg,ward,village,household_ref,roll_assistance,consent_photo_at,photo_path,created_by,created_at',
      order: 'created_at.desc',
      limit: '50'
    });
    if (name.trim()) params.set('full_name', `eq.${name.trim()}`);
    const response = await this.request(`/rest/v1/awari_people?${params}`);
    return response.json();
  }

  async duplicateCandidates(person) {
    const response = await this.request('/rest/v1/rpc/awari_duplicate_candidates', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        candidate_name: person.full_name,
        candidate_province: person.province,
        candidate_district: person.district,
        candidate_llg: person.llg,
        candidate_ward: person.ward
      })
    });
    return response.json();
  }

  async createPerson(person) {
    const response = await this.request('/rest/v1/awari_people?select=id', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Prefer: 'return=representation' },
      body: JSON.stringify(person)
    });
    const rows = await response.json();
    if (!rows[0]?.id) throw new Error('The record was not returned. Check the ward assignment.');
    return rows[0].id;
  }

  async person(personId) {
    const params = new URLSearchParams({ select: 'id,photo_path', id: `eq.${personId}`, limit: '1' });
    const response = await this.request(`/rest/v1/awari_people?${params}`);
    return (await response.json())[0] || null;
  }

  async uploadPhoto(personId, blob, objectId = 'registration') {
    const path = `${personId}/${objectId}.jpg`;
    try {
      await this.request(`/storage/v1/object/awari-photos/${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'no-store' },
        body: blob
      });
    } catch (error) {
      if (error.status !== 409) throw error; // Same immutable path from an interrupted sync.
    }
    const params = new URLSearchParams({ id: `eq.${personId}`, select: 'id,photo_path' });
    const response = await this.request(`/rest/v1/awari_people?${params}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Prefer: 'return=representation' },
      body: JSON.stringify({ photo_path: path })
    });
    const rows = await response.json();
    if (rows[0]?.photo_path !== path) throw new Error('Photo uploaded but could not be linked; ask an administrator to review.');
    return path;
  }

  async photo(path) {
    const encoded = path.split('/').map(encodeURIComponent).join('/');
    const response = await this.request(`/storage/v1/object/authenticated/awari-photos/${encoded}`, {
      cache: 'no-store'
    });
    return response.blob();
  }
}

export async function preparePhoto(file) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    throw new Error('Choose a JPEG, PNG or WebP photo.');
  }
  if (file.size > 8 * 1024 * 1024) throw new Error('Choose a photo smaller than 8 MB.');
  let bitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const scale = Math.min(1, 1200 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.84, 0.72, 0.60]) {
      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', quality));
      if (blob && blob.size <= 1024 * 1024) return blob;
    }
    throw new Error('Photo remains too large. Take another photo.');
  } finally {
    bitmap?.close();
  }
}

export function tally(groups, person, amount=1) {
  const area=['province','district','llg'].map(k=>person[k]?.trim() || 'Unspecified');
  const key=JSON.stringify(area.map(v=>v.toLowerCase()));
  if(!groups[key]) groups[key]={area,count:0};
  groups[key].count+=amount;
}

// Read only geography and the pagination cursor. Never cache the individual rows.
export async function areaSummary(api) {
  const groups={},wards={};
  let cursor='';
  for (;;) {
    const params=new URLSearchParams({select:'id,province,district,llg,ward',order:'id.asc',limit:'1000'});
    if(cursor) params.set('id','gt.'+cursor);
    const page=await (await api.request('/rest/v1/awari_people?'+params)).json();
    if(!page.length) break;
    for(const row of page){
      tally(groups,row);
      if(row.province?.trim().toLowerCase()!=='hela')continue;
      const names=[row.district,row.llg,row.ward].map(n=>n?.trim()||'Unspecified');
      const k=JSON.stringify(names.map(n=>n.toLowerCase()));
      wards[k]??={names,count:0};
      wards[k].count++;
    }
    const next=page.at(-1).id;
    if(!next || next===cursor) throw new Error('Unable to complete registration count.');
    cursor=next;
  }
  return {groups,wards,at:Date.now()};
}

// The draft UUID remains the server primary key, including after a lost acknowledgement.
export async function deliverDraft(client, owner, draft, decode, approve=()=>false) {
  if(!draft || draft.userId!==owner.userId || draft.person.created_by!==owner.userId ||
     client.session?.user.id!==owner.userId || draft.id!==draft.person.id) throw Error('Draft identity mismatch.');
  let row=await client.person(draft.id);
  if(!row){
    const possible=await client.duplicateCandidates(draft.person);
    if(possible.length && !approve(draft))return 'review';
    try { await client.createPerson(draft.person); }
    catch(e){ if(e.status!==409)throw e; }
    row=await client.person(draft.id);
  }
  if(row?.id!==draft.id)throw Error('Server confirmation pending.');
  if(draft.photoBase64){
    if(!row.photo_path){
      await client.uploadPhoto(draft.id,decode(draft.photoBase64),draft.photoObjectId);
      row=await client.person(draft.id);
    }
    if(row?.photo_path!==draft.id+'/'+draft.photoObjectId+'.jpg') throw Error('Photo confirmation pending.');
  }
  if(client.session?.user.id!==owner.userId)throw Error('Session ended.');
  await owner.delete(draft.id);
  return 'sent';
}
