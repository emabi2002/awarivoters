import test from 'node:test';
import assert from 'node:assert/strict';
import {matchesScope,allowed,sameAccess,managementSummary} from '../app/access.js';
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

test('explicit whole LLG includes multiple wards but no neighbouring LLG or blank ward',()=>{
 const officer={user_id:'test',active:true,role:'officer',province:'Hela',district:'Tari Pori',llg:'Tebi',ward:null};
 const row={...officer,ward:'A'};
 assert.ok(matchesScope(officer,row));
 assert.ok(matchesScope(officer,{...row,ward:'B'}));
 for(const k of ['province','district','llg'])assert.equal(matchesScope(officer,{...row,[k]:'Other'}),false);
 assert.equal(matchesScope(officer,{...row,ward:''}),false);
 assert.equal(matchesScope({...officer,ward:'B'},row),false);
 assert.equal(matchesScope({...officer,ward:undefined},row),false);
 assert.equal(sameAccess(officer,{...officer,ward:'A'}),false);
});
test('multi-ward grants allow only the selected wards within one LLG',()=>{
 const a={active:true,user_id:'test',role:'officer',province:'Hela',district:'Tari',llg:'Tebi',ward:'A',wards:['A','C']};
 assert.ok(matchesScope(a,a));assert.ok(matchesScope(a,{...a,ward:'C'}));
 assert.equal(matchesScope(a,{...a,ward:'B'}),false);
 assert.equal(matchesScope(a,{...a,llg:'Other',ward:'C'}),false);
 assert.equal(sameAccess(a,{...a,wards:['A','B']}),false);
 assert.equal(sameAccess(a,{...a,wards:null}),false);
});

import {share,matchArea} from '../app/history.js';
test('first preferences use local formal votes and keep missing results unknown',()=>{
 assert.equal(share(118113,214106),'55.17%');
 assert.equal(share(9027,13355),'67.59%');
 assert.equal(share(null,100),'—');
 assert.equal(share(0,100),'0.00%');
 assert.equal(share(5,0),'—');
});
test('historical names match the right current area only',()=>{
 const pori={province:'Hela',district:'Tari Pori',llg:'Pori'};
 assert.ok(matchArea(pori,'Hela','Tari','PORI'));
 assert.ok(!matchArea(pori,'Hela','Tari','TEBI'));
 assert.ok(!matchArea(pori,'Madang','Bogia','PORI'));
 assert.ok(matchArea({province:'Madang',district:'Bogia',llg:'Yawar'},'Madang','Bogia','YAWAR'));
});

import {provinceScores} from '../app/history.js';
test('2022 map separates ballots, partial coverage, zero shares and missing data',()=>{
 const r={province:'Hela',seat:'Hela Provincial',status:'ok',formal:100,candidates:[['A','One',75],['B','Two',25]]};
 const data=[r,{...r,seat:'Tari Open',formal:500,candidates:[['C','One',500]]},{...r,seat:'Komo Open',status:'check'}];
 const rows=provinceScores(data,false,'One');
 assert.equal(rows.length,22);assert.equal(new Set(rows.map(r=>r.name)).size,22);
 assert.equal(rows.find(x=>x.name==='Hela').ratio,.75);
 assert.equal(rows.find(x=>x.name==='Madang').ratio,null);
 const open=provinceScores(data,true,'Two').find(x=>x.name==='Hela');
 assert.deepEqual([open.total,open.ratio,open.complete,open.seats],[500,0,1,2]);
 assert.ok(allowed('management','history')&&allowed('admin','history')&&!allowed('officer','history'));
});

import {localScore} from '../app/history.js';
import {readFileSync} from 'node:fs';
test('district polygons and LLG keys remain unique and scoped',()=>{
 const maps=Array.from({length:22},(_,i)=>JSON.parse(readFileSync('app/data/areas-'+i+'.json','utf8')));
 const districts=maps.flatMap(m=>m.districts);assert.equal(new Set(districts.map(r=>r[0])).size,96);
 for(const m of maps){
  for(const [d,l,x,y,path] of [...m.districts,...m.llgs]){
   assert.ok(m.districts.some(v=>v[0]===d)&&Number.isFinite(x)&&Number.isFinite(y)&&path.startsWith('M'));
  }
 }
 const row={status:'ok',formal:100,candidates:[['Test Name','Ind',24],['Other','Ind',0]]};
 assert.equal(localScore(row,'test name'),24);assert.equal(localScore(row,'Other'),0);
 assert.equal(localScore(row,'Unknown'),null);assert.equal(localScore({...row,status:'check'},'Test Name'),null);
});
