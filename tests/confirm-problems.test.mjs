import { test } from 'node:test';
import assert from 'node:assert/strict';
import { phaseRows, productRows } from '../src/services/Fabricacion/confirmProblems.ts';

const item = (sequence, phaseCode, kind = 'NO_CENTER', centerName = null) => ({ sequence, phaseCode, phaseName: `Fase ${phaseCode}`, problem: '', kind, centerName });
const group = (productId, productCode, items) => ({ productId, productCode, processId: productId, processCode: `FAB-${productCode}`, revisionId: productId, revision: '01', items });
const eje = group(2, 'EJE', [item(10, 'TOR'), item(20, 'TOR'), item(30, 'FRE', 'NO_MACHINES', 'Fresado')]);
const info = { orderCode: 'OF-1', productId: 1, productCode: 'VALV', groups: [eje, group(1, 'VALV', [item(10, 'MON'), item(20, 'TOR')]), eje] };

test('por artículo: el de la orden primero y sin repetir el que cuelga de dos ramas', () => {
    assert.deepEqual(productRows(info).map(r => [r.productCode, r.main, r.items.length, r.kinds.length]), [['VALV', true, 2, 1], ['EJE', false, 3, 2]]);
});
test('por fase: agrupa la misma fase de varios artículos, la más repetida primero', () => {
    const rows = phaseRows(info);
    assert.deepEqual(rows.map(r => [r.phaseCode, r.count, r.products.length]), [['TOR', 3, 2], ['FRE', 1, 1], ['MON', 1, 1]]);
    assert.deepEqual(rows[0].products.find(p => p.productCode === 'EJE').sequences, [10, 20]);
});
test('el buscador encuentra por artículo, proceso, fase o centro', () => {
    assert.deepEqual(productRows(info, 'fresado').map(r => r.productCode), ['EJE']);
    assert.deepEqual(productRows(info, 'fab-valv').map(r => r.productCode), ['VALV']);
    assert.deepEqual(phaseRows(info, 'valv').map(r => r.phaseCode), ['TOR', 'MON']);
});
