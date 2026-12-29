const DB_NAME = 'awari-encrypted-drafts-v1';
const encoder = new TextEncoder();
const decoder = new TextDecoder();

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      db.createObjectStore('meta', { keyPath: 'id' });
      db.createObjectStore('drafts', { keyPath: 'id' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
async function transaction(storeName, mode, action) {
  const db = await openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, mode);
      const request = action(tx.objectStore(storeName));
      let result;
      request.onsuccess = () => { result = request.result; };
      request.onerror = () => reject(request.error);
      tx.oncomplete = () => resolve(result);
      tx.onabort = () => reject(tx.error);
      tx.onerror = () => reject(tx.error);
    });
  } finally { db.close(); }
}
const read = (store, key) => transaction(store, 'readonly', object => object.get(key));
const write = (store, value) => transaction(store, 'readwrite', object => object.put(value));
const remove = (store, key) => transaction(store, 'readwrite', object => object.delete(key));
const all = store => transaction(store, 'readonly', object => object.getAll());

export async function deriveDraftKey(passphrase, salt) {
  const material = await crypto.subtle.importKey('raw', encoder.encode(passphrase), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 310000 },
    material, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']
  );
}
export async function sealDraft(key, value, associatedId) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const bytes = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: encoder.encode(associatedId) },
    key, encoder.encode(JSON.stringify(value))
  );
  return { iv, bytes };
}
export async function openDraft(key, sealed, associatedId) {
  const bytes = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: sealed.iv, additionalData: encoder.encode(associatedId) },
    key, sealed.bytes
  );
  return JSON.parse(decoder.decode(bytes));
}

export class DraftVault {
  constructor(userId, key) { this.userId = userId; this.key = key; }
  static async signIn(userId,email,password,verified,previous='') {
    const name=email.trim().toLowerCase();
    const id='login:'+userId;
    const meta=await read('meta','user:'+userId);
    const envelope=await read('meta',id);
    const denied=()=>new Error('Sign in online first, or check the login ID and password.');
    if(!verified && (!envelope || !meta))throw denied();
    const unwrap=async secret=>{
      const wrapping=await deriveDraftKey(secret,envelope.salt);
      return openDraft(wrapping,envelope,id+':'+name);
    };
    let secret;
    if(envelope){
      try{secret=await unwrap(password);}
      catch{
        if(!verified)throw denied();
        if(previous)try{secret=await unwrap(previous);}catch{}
      }
    }else if(meta && verified && previous) secret=previous;
    if(meta && !secret)throw Object.assign(Error('Enter the previous local passphrase or password once to unlock existing records.'),{recover:true});
    if(!secret){
      if(!verified)throw denied();
      secret=Array.from(crypto.getRandomValues(new Uint8Array(32))).join('.');
    }
    let owner;
    if(meta)owner=await DraftVault.unlock(userId,secret,true);
    if(verified){
      const salt=crypto.getRandomValues(new Uint8Array(16));
      const key=await deriveDraftKey(password,salt);
      const login={id,salt,...await sealDraft(key,secret,id+':'+name)};
      if(meta)await write('meta',login);
      else {
        const vaultSalt=crypto.getRandomValues(new Uint8Array(16));
        const vaultKey=await deriveDraftKey(secret,vaultSalt);
        const vaultId='user:'+userId;
        const verifier=await sealDraft(vaultKey,{marker:'awari-v1'},vaultId);
        await transaction('meta','readwrite',store=>{
          store.add({id:vaultId,salt:vaultSalt,verifier});
          return store.add(login);
        });
        owner=new DraftVault(userId,vaultKey);
      }
    }
    return owner;
  }
  static async unlock(userId, passphrase, existingOnly = false) {
    if (passphrase.length < 12) throw new Error('Choose a local passphrase of at least 12 characters.');
    const id = `user:${userId}`;
    let meta = await read('meta', id);
    if (!meta && existingOnly) throw new Error('Set up offline access online first.');
    if (!meta) {
      const salt = crypto.getRandomValues(new Uint8Array(16));
      const key = await deriveDraftKey(passphrase, salt);
      const verifier = await sealDraft(key, { marker: 'awari-v1' }, id);
      meta = { id, salt, verifier };
      await write('meta', meta);
      return new DraftVault(userId, key);
    }
    const key = await deriveDraftKey(passphrase, meta.salt);
    try {
      const verified = await openDraft(key, meta.verifier, id);
      if (verified.marker !== 'awari-v1') throw new Error('Incorrect local passphrase.');
    } catch { throw new Error('Incorrect local passphrase or damaged draft vault.'); }
    return new DraftVault(userId, key);
  }
  async fieldData(name,value) {
    const id='field:'+this.userId+':'+name;
    if(value!==undefined)return write('meta',{id,...await sealDraft(this.key,value,id)});
    const row=await read('meta',id);
    return row?openDraft(this.key,row,id):null;
  }
  async snapshot(value) {
    const id = 'summary:'+this.userId;
    if (value) return write('meta',{id,...await sealDraft(this.key,value,id)});
    const row = await read('meta',id);
    return row ? openDraft(this.key,row,id) : null;
  }
  async resumeToken(value) {
    const id='resume:'+this.userId;
    if(value===null)return remove('meta',id);
    if(value)return write('meta',{id,...await sealDraft(this.key,value,id)});
    const row=await read('meta',id);
    return row?openDraft(this.key,row,id):null;
  }
  async load(id) {
    const row=await read('drafts',id);
    if(!row || row.userId!==this.userId)return null;
    return openDraft(this.key,row,id);
  }
  async save(draft) {
    if (draft.userId !== this.userId) throw new Error('Draft belongs to another staff member.');
    const sealed = await sealDraft(this.key, draft, draft.id);
    const {photoBase64,...info}=draft;
    const header=await sealDraft(this.key,info,'header:'+draft.id);
    await transaction('drafts','readwrite',store=>store.add({id:draft.id,userId:this.userId,header,...sealed}));
    this.headers?.set(draft.id,info);
  }
  async list() {
    if(this.headers){
      const ids=await transaction('drafts','readonly',store=>store.getAllKeys());
      const valid=new Set(ids);
      for(const id of this.headers.keys())if(!valid.has(id))this.headers.delete(id);
      for(const id of ids)if(!this.headers.has(id)){
        const item=await this.load(id);
        if(item){const {photoBase64,...info}=item;this.headers.set(id,info);}
      }
      return [...this.headers.values()].sort((a,b)=>a.savedAt.localeCompare(b.savedAt));
    }
    const db=await openDatabase();
    const headers=[];
    try {
      await new Promise((resolve,reject)=>{
        const tx=db.transaction('drafts','readonly');
        tx.oncomplete=resolve; tx.onabort=()=>reject(tx.error);
        tx.objectStore('drafts').openCursor().onsuccess=e=>{
          const cursor=e.target.result;
          if(!cursor)return;
          const row=cursor.value;
          if(row.userId===this.userId)headers.push([row.header||row,row.header?'header:'+row.id:row.id]);
          cursor.continue();
        };
      });
    }finally{db.close();}
    const result=[];
    for(const [item,id] of headers) {
      const {photoBase64,...info}=await openDraft(this.key,item,id);
      result.push(info);
    }
    this.headers=new Map(result.map(info=>[info.id,info]));
    return result.sort((a,b)=>a.savedAt.localeCompare(b.savedAt));
  }
  async delete(id) {
    const row = await read('drafts', id);
    if (row?.userId !== this.userId) throw new Error('Draft belongs to another staff member.');
    await remove('drafts', id);
  }
  lock() { this.key = null; this.headers=null; }
}
