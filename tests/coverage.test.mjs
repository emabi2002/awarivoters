import test from 'node:test';
import assert from 'node:assert/strict';
import {matchArea,totals} from '../app/field.js';
const a={device_id:'1',active:true,province:'Hela',district:'Tari',llg:'Tebi',ward:'A',target:10,registrations:6};
test('same device and all four matching levels required for credit',()=>{
  assert.equal(matchArea([a],'1',{...a,ward:' a '}),a);
  for(const k of ['ward','llg','district','province']) assert.equal(matchArea([a],'1',{...a,[k]:'other'}),undefined);
  assert.equal(matchArea([a],'2',a),undefined);
  assert.equal(matchArea([{...a,active:false}],'1',a),undefined);
});
test('GPS alone never satisfies a target, closed assignments excluded',()=>{
  assert.deepEqual(totals([a,{...a,registrations:0,recorded_at:'today'},{...a,registrations:12},{...a,active:false}]),{wards:3,done:1,saved:18,target:30});
});
