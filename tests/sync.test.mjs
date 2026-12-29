import test from 'node:test';
import assert from 'node:assert/strict';
import {deliverDraft,AwariApi} from '../app/api.js';
const user={id:'pilot'};
function phone(id,db){
 const draft={id,userId:user.id,person:{id,created_by:user.id},photoBase64:'photo',photoObjectId:'registration'};
 const owner={userId:user.id,deleted:false,async delete(key){assert.equal(key,id);this.deleted=true;}};
 const client={session:{user},person:async key=>db.get(key),duplicateCandidates:async()=>[],
 async createPerson(p){assert.ok(!db.has(p.id));db.set(p.id,{id:p.id});},
 async uploadPhoto(key){db.get(key).photo_path=key+'/registration.jpg';}};
 return {owner,client,send:()=>deliverDraft(client,owner,draft,v=>v)};
}
test('20 simulated devices retry lost confirmations without duplicate inserts',async()=>{
 const db=new Map();
 await Promise.all(Array.from({length:20},async(_,n)=>{
   const p=phone('device-'+n,db);
   const action=n%2?'createPerson':'uploadPhoto';
   const original=p.client[action];
   p.client[action]=async(...args)=>{await original(...args);throw Error('lost signal');};
   await assert.rejects(p.send(),/lost signal/);
   assert.equal(p.owner.deleted,false);
   p.client[action]=original;
   assert.equal(await p.send(),'sent');
   assert.equal(p.owner.deleted,true);
 }));
 assert.equal(db.size,20);
 for(const row of db.values())assert.equal(row.photo_path,row.id+'/registration.jpg');
});
test('duplicate review, rejected identity and missing photo stay local',async()=>{
 const db=new Map(), p=phone('one',db);
 p.client.duplicateCandidates=async()=>[{}];
 assert.equal(await p.send(),'review');assert.equal(db.size,0);
 p.client.duplicateCandidates=async()=>[];p.client.uploadPhoto=async()=>{};
 await assert.rejects(p.send(),/Photo confirmation/);
 p.client.session.user={id:'other'};
 await assert.rejects(p.send(),/identity/);assert.equal(p.owner.deleted,false);
});
test('concurrent server checks renew the session just once',async()=>{
 let calls=0;
 const api=new AwariApi({supabaseUrl:'https://example.invalid',publishableKey:'test'},async()=>{calls++;return {ok:true,json:async()=>({user,expires_in:3600,refresh_token:'new'})}});
 api.session={user,expires_at_ms:0,refresh_token:'old'};
 let saved;
 api.onRenew=session=>{saved=session.refresh_token;};
 await Promise.all([api.ensureSession(),api.ensureSession()]);
 assert.equal(calls,1);assert.equal(saved,'new');
});
