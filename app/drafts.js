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
  async snapshot(value) {
    const id = 'summary:'+this.userId;
    if (value) return write('meta',{id,...await sealDraft(this.key,value,id)});
    const row = await read('meta',id);
    return row ? openDraft(this.key,row,id) : null;
  }
  async save(draft) {
    if (draft.userId !== this.userId) throw new Error('Draft belongs to another staff member.');
    const sealed = await sealDraft(this.key, draft, draft.id);
    await write('drafts', { id: draft.id, userId: this.userId, ...sealed });
  }
  async list() {
    const rows = (await all('drafts')).filter(row => row.userId === this.userId);
    const result = [];
    for (const row of rows) result.push(await openDraft(this.key, row, row.id));
    return result;
  }
  async delete(id) {
    const row = await read('drafts', id);
    if (row?.userId !== this.userId) throw new Error('Draft belongs to another staff member.');
    await remove('drafts', id);
  }
  lock() { this.key = null; }
}
