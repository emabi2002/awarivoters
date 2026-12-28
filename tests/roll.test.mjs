import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseRollCsv, householdMatches } from '../app/modules.js';

test('CSV parser keeps quoted commas and line numbers for resumable import', () => {
  const rows = parseRollCsv('\uFEFFfull_name,province,district,llg,ward,village\r\n"Doe, Sample",P,D,L,W,"Village, One"\r\nSample Two,P,D,L,W,V2\r\n');
  assert.equal(rows.length, 2);
  assert.deepEqual(rows[0], {
    source_line: 2, full_name: 'Doe, Sample', province: 'P', district: 'D',
    llg: 'L', ward: 'W', village: 'Village, One', source_reference: null
  });
  assert.equal(rows[1].source_line, 3);
});

test('CSV parser rejects missing geography and malformed quotes', () => {
  assert.throws(() => parseRollCsv('full_name,province,district,llg,ward\nA,P,D,L,\n'), /missing required/);
  assert.throws(() => parseRollCsv('full_name,province,district,llg,ward\n"A,P,D,L,W'), /unclosed/);
});

test('household links require the same reference, village and ward', () => {
  const household = {household_ref:'H-01',province:'Hela',district:'D',llg:'L',ward:'W1',village:'V1'};
  assert.equal(householdMatches({...household},household),true);
  assert.equal(householdMatches({...household,ward:'W2'},household),false);
  assert.equal(householdMatches({...household,village:'V2'},household),false);
  assert.equal(householdMatches({...household,household_ref:'H-02'},household),false);
});
