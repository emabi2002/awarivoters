import test from 'node:test';
import assert from 'node:assert/strict';
import {allowed,sameAccess,managementSummary} from '../app/access.js';
test('management uses aggregate endpoint only',async()=>{
 for(const tab of ['access','records','register','households','coverage','audit','roll','reviews','drafts'])assert.equal(allowed('management',tab),false);
 assert.ok(allowed('management','summary'));
 const api={request:async path=>{assert.equal(path,'/rest/v1/rpc/awari_dashboard_totals');return {json:async()=>['A','B'].map(ward=>({province:'Hela',district:'Tari',llg:'Tebi',ward,total:6}))}}};
 const result=await managementSummary(api);
 assert.equal(Object.values(result.groups)[0].count,12);
 assert.equal(Object.keys(result.wards).length,2);
});
test('registration access is ward specific and admin tabs stay restricted',()=>{
 const a={active:true,user_id:'id',role:'officer',ward:'A'};
 assert.equal(sameAccess(a,{...a,ward:'B'}),false);
 assert.equal(sameAccess(a,{...a,active:false}),false);
 assert.equal(sameAccess(a,{...a,role:'admin'}),false);
 for(const tab of ['records','register','drafts','households'])assert.ok(allowed('officer',tab));
 for(const tab of ['access','coverage','audit','roll']){assert.ok(!allowed('officer',tab));assert.ok(allowed('admin',tab));}
 assert.ok(!allowed('unknown','records'));
});
