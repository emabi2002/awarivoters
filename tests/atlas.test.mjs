import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {coverage,outlines} from '../app/atlas.js';
const h=JSON.parse(readFileSync('app/data/png-geolist.json')).provinces.find(x=>x.province==='Hela');
test('distinguish no snapshot from a confirmed empty ward',()=>{
 const unknown=coverage(h,null);
 assert.equal(unknown.total,null);
 assert.equal(unknown.groups[0].wards[0].n,null);
 const report=coverage(h,{wards:{}});
 assert.equal(report.groups.length,18);
 assert.equal(report.groups.flatMap(x=>x.wards).filter(x=>x.n===0).length,296);
 assert.equal(outlines.filter(p=>report.groups.some(g=>g.llg===p.llg)).length,11);
});
test('count only synced rows and preserve unmapped entries separately',()=>{
 const r=coverage(h,{wards:{one:{names:['Komo Hulia','benalia','Davi Davi'],count:12},two:{names:['Other','Unknown','Test'],count:4}}});
 assert.equal(r.total,16);assert.equal(r.extra.length,1);assert.equal(r.groups[0].n,12);
 assert.equal(r.groups[0].wards.filter(w=>w.n===0).length,9);
});