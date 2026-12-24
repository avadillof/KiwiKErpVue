import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fromFileName, nextLabel } from '../src/services/Productos/drawingRules.ts';

test('propone la revisión siguiente', () => {
    assert.deepEqual(['A', 'z', 'AZ', '1', '03', '09', 'C2', 'R-09', 'FINAL', '', 'ZZ'].map(nextLabel), ['B', 'AA', 'BA', '2', '04', '10', 'C3', 'R-10', '', '', 'AAA']);
});
test('saca el código y la revisión del nombre del archivo', () => {
    const f = n => Object.values(fromFileName(n)).join('|');
    assert.deepEqual(['pl-0123_Rev B.pdf', 'PL-01 rev.03.PDF', 'cuerpo dn400.pdf', 'PREVIO.pdf', 'X-1-revisión-A.pdf'].map(f), ['PL-0123|B', 'PL-01|03', 'CUERPO DN400|', 'PREVIO|', 'X-1|A']);
});
