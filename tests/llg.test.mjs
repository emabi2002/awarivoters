import test from 'node:test';
import assert from 'node:assert/strict';
import {areaSummary,tally} from '../app/api.js';
test('LLG groups respect district and province across capped pages',async()=>{
 const a={province:'Hela',district:'Komo',llg:'Komo'};
 const pages=[[{...a,id:'1'}],[{...a,id:'2',llg:' KOMO '}],[{...a,id:'3',district:'Other'}],[]];
 const urls=[];
 const result=await areaSummary({request:async url=>{urls.push(url);return {json:async()=>pages.shift()}}});
 assert.deepEqual(Object.values(result.groups).map(x=>x.count),[2,1]);
 assert.match(urls[1],/id=gt.1/);
 const local={}; tally(local,a);assert.equal(Object.values(local)[0].count,1);
 assert.equal(Object.values(result.groups)[0].count,2);
});
test('interrupted counts reject partial results',async()=>{
 let n=0;
 await assert.rejects(areaSummary({request:async()=>{if(n++)throw Error('offline');return {json:async()=>[{id:'1'}]}}}),/offline/);
});
