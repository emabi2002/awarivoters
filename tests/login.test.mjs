import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {webcrypto} from 'node:crypto';
if(!globalThis.crypto)globalThis.crypto=webcrypto;
const contents=path=>readFileSync(path,'utf8');
const source=contents('app/drafts.js').replace(/async function transaction[\s\S]*?(?=const read =)/,`
const rows=new Map();
async function transaction(table,mode,action){
 const key=id=>table+':'+id;
 return action({
 get:id=>rows.get(key(id)),
 put:r=>rows.set(key(r.id),r),
 add:r=>{if(rows.has(key(r.id)))throw Error('collision');rows.set(key(r.id),r);}
 });
}
`);
const {DraftVault}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
test('first login needs online authentication, then the same login works offline',async()=>{
 const uid='test',email='pilot@example.invalid',pw='test-only!';
 await assert.rejects(DraftVault.signIn(uid,email,pw,false));
 const a=await DraftVault.signIn(uid,email,pw,true);
 await a.snapshot({count:8});a.lock();
 await assert.rejects(DraftVault.signIn(uid,email,'incorrect',false));
 await assert.rejects(DraftVault.signIn(uid,'other@example.invalid',pw,false));
 const b=await DraftVault.signIn(uid,email,pw,false);
 assert.equal((await b.snapshot()).count,8);
 const c=await DraftVault.signIn(uid,email,'replacement',true,pw);
 assert.equal((await c.snapshot()).count,8);
 await assert.rejects(DraftVault.signIn(uid,email,pw,false));
});
test('recover prior encrypted data without replacing it',async()=>{
 const a=await DraftVault.unlock('legacy','test legacy local phrase');
 await a.fieldData('outbox',[123]);a.lock();
 const login=(old)=>DraftVault.signIn('legacy','legacy@example.invalid','test pass',true,old);
 await assert.rejects(login(),e=>e.recover===true);
 const b=await login('test legacy local phrase');
 assert.deepEqual(await b.fieldData('outbox'),[123]);
});
test('no setup step or automatic Android registration',()=>{
 assert.doesNotMatch(contents('app/index.html'),/set up device|id="localKey"/i);
 assert.doesNotMatch(contents('app/field.js').split("$('enlist').onclick")[0],/device=crypto.randomUUID/);
});
