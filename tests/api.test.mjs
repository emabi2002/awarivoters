import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AwariApi } from '../app/api.js';

test('staff sign-in, private record, photo upload and read use the user token', async () => {
  const calls = [];
  const userId = '11111111-1111-4111-8111-111111111111';
  const personId = '22222222-2222-4222-8222-222222222222';
  let uploadedPath;
  const mock = async (url, options) => {
    calls.push({ url, options });
    let body;
    if (url.includes('/auth/v1/token')) {
      body = { access_token: 'user-token', refresh_token: 'refresh', expires_in: 3600, user: { id: userId } };
    } else if (url.includes('/awari_staff')) {
      body = [{ user_id: userId, role: 'officer', active: true }];
    } else if (url.includes('/awari_people') && options.method === 'POST') {
      body = [{ id: personId }];
    } else if (url.includes('/awari_people') && options.method === 'PATCH') {
      uploadedPath = JSON.parse(options.body).photo_path;
      body = [{ id: personId, photo_path: uploadedPath }];
    } else if (url.includes('/storage/v1/object/awari-photos/')) {
      body = { Key: 'uploaded' };
    } else if (url.includes('/storage/v1/object/authenticated/')) {
      return new Response(new Blob(['image'], { type: 'image/jpeg' }), { status: 200 });
    } else {
      body = [];
    }
    return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
  const api = new AwariApi({ supabaseUrl: 'https://awari.example.test/', publishableKey: 'public-key' }, mock);
  await api.signIn('officer@example.test', 'password');
  assert.equal((await api.staff()).role, 'officer');
  assert.equal(await api.createPerson({ full_name: 'Sample Citizen', created_by: userId }), personId);
  const path = await api.uploadPhoto(personId, new Blob(['sample'], { type: 'image/jpeg' }));
  assert.equal(path, uploadedPath);
  assert.equal(path, `${personId}/registration.jpg`);
  assert.equal((await api.photo(path)).type, 'image/jpeg');
  for (const call of calls.filter(call => !call.url.includes('/auth/v1/token'))) {
    assert.equal(call.options.headers.Authorization, 'Bearer user-token');
    assert.equal(call.options.headers.apikey, 'public-key');
  }
});

test('configuration requires a public endpoint and key', () => {
  assert.throws(() => new AwariApi({ supabaseUrl: '', publishableKey: '' }), /Configure/);
});

test('default browser fetch keeps the global receiver during sign-in', async () => {
  const previousFetch = globalThis.fetch;
  globalThis.fetch = function (url) {
    assert.equal(this, globalThis);
    assert.match(url, /\/auth\/v1\/token\?grant_type=password$/);
    return Promise.resolve(new Response(JSON.stringify({
      access_token: 'user-token', refresh_token: 'refresh', expires_in: 3600,
      user: { id: 'staff' }
    }), { status: 200 }));
  };
  try {
    const api = new AwariApi({ supabaseUrl: 'https://awari.example.test', publishableKey: 'public-key' });
    assert.equal((await api.signIn('admin@example.test', 'password')).id, 'staff');
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test('duplicate candidates use the signed-in ward-scoped RPC', async () => {
  const calls = [];
  const mock = async (url, options) => {
    calls.push({url,options});
    const body = url.includes('/auth/v1/token')
      ? {access_token:'user-token',refresh_token:'refresh',expires_in:3600,user:{id:'staff'}}
      : [{id:'candidate'}];
    return new Response(JSON.stringify(body),{status:200,headers:{'Content-Type':'application/json'}});
  };
  const api = new AwariApi({supabaseUrl:'https://awari.example.test',publishableKey:'public-key'},mock);
  await api.signIn('staff@example.test','password');
  const person = {full_name:' Sample Citizen ',province:'Hela',district:'D',llg:'L',ward:'W'};
  assert.equal((await api.duplicateCandidates(person)).length,1);
  const request = calls[1];
  assert.match(request.url,/\/rest\/v1\/rpc\/awari_duplicate_candidates$/);
  assert.equal(request.options.headers.Authorization,'Bearer user-token');
  assert.deepEqual(JSON.parse(request.options.body),{
    candidate_name:person.full_name,candidate_province:'Hela',candidate_district:'D',candidate_llg:'L',candidate_ward:'W'
  });
});
