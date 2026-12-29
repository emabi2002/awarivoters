import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deriveDraftKey, sealDraft, openDraft } from '../app/drafts.js';

test('offline draft encryption round trips and binds to its ID', async () => {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await deriveDraftKey('a-long-local-passphrase', salt);
  const sealed = await sealDraft(key, {person:{full_name:'Sample Citizen'}}, 'draft-1');
  assert.deepEqual(await openDraft(key, sealed, 'draft-1'), {person:{full_name:'Sample Citizen'}});
  await assert.rejects(() => openDraft(key, sealed, 'draft-2'));
  const wrong = await deriveDraftKey('a-different-passphrase', salt);
  await assert.rejects(() => openDraft(wrong, sealed, 'draft-1'));
});
