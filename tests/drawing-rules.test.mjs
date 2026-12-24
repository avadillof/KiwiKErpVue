import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fromFileName, nextLabel, pastedCodes } from '../src/services/Productos/drawingRules.ts';

test('propone la revisión siguiente', () => {
    assert.deepEqual(['A', 'z', 'AZ', '1', '03', '09', 'C2', 'R-09', 'FINAL', '', 'ZZ'].map(nextLabel), ['B', 'AA', 'BA', '2', '04', '10', 'C3', 'R-10', '', '', 'AAA']);
});
test('saca el código y la revisión del nombre del archivo', () => {
    const f = n => Object.values(fromFileName(n)).join('|');
    assert.deepEqual(['pl-0123_Rev B.pdf', 'PL-01 rev.03.PDF', 'cuerpo dn400.pdf', 'PREVIO.pdf', 'X-1-revisión-A.pdf'].map(f), ['PL-0123|B', 'PL-01|03', 'CUERPO DN400|', 'PREVIO|', 'X-1|A']);
});
test('códigos pegados desde Excel o separados por comas', () => {
    assert.deepEqual(pastedCodes('081-R52\tEje\r\n 081-R53 \n\n081-r52\nCOD CON ESPACIO'), ['081-r52', '081-R53', 'COD CON ESPACIO']);
    assert.deepEqual(pastedCodes('A1, A2;A3'), ['A1', 'A2', 'A3']);
    assert.deepEqual(pastedCodes('  \n'), []);
});
