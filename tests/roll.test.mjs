import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseRollCsv } from '../app/modules.js';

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
