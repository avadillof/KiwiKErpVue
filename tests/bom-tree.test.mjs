import { test } from 'node:test';
import assert from 'node:assert/strict';
import { allKeys, trackingOf, trackingText, processStatusText, treeLook, treeSummary } from '../src/services/Fabricacion/bomTree.ts';

const node = (key, nature = 'PHYSICAL', process = '', children = []) => ({ key, data: { level: 0, code: key, description: '', quantity: 1, unit: '', nature, natureLabel: '', process }, children });
const tree = [node('bloque', 'PHANTOM', '', [node('cuerpo', 'PHYSICAL', 'P1 · Rev. 3', [node('base')]), node('tornillo')])];

test('cada nodo se distingue: fantasma, con ruta, conjunto y pieza', () => {
    assert.equal(treeLook(tree[0]).kind, 'phantom');
    assert.equal(treeLook(tree[0].children[0]).kind, 'made');
    assert.equal(treeLook(node('x', 'PHYSICAL', '', [node('y')])).kind, 'assembly');
    assert.equal(treeLook(node('x')).kind, 'part');
});

test('se despliegan solo los que tienen hijos', () => {
    assert.deepEqual(allKeys(tree), { bloque: true, cuerpo: true });
});

test('resumen', () => {
    assert.equal(treeSummary(tree), '3 líneas físicas, 1 con ruta, 1 conjunto fantasma');
    assert.equal(treeSummary([node('x')]), '1 línea física');
});

test('control de almacén: solo de artículos con existencia propia', () => {
    assert.equal(trackingOf({ trackable: false, tracking: 'NONE' }), null);
    assert.equal(trackingOf({}), null);
    assert.deepEqual(trackingOf({ trackable: true, tracking: 'LOT', serialIssue: 'motivo' }), { tracking: 'LOT', serialLabelMode: 'NO', serialIssue: 'motivo' });
});

test('texto de serie o lote en el reporte', () => {
    const c = tracking => ({ tracking, serialLabelMode: 'NO', serialIssue: null });
    assert.deepEqual([trackingText('PHYSICAL', c('SERIAL')), trackingText('PHYSICAL', c('LOT')), trackingText('PHYSICAL', c('NONE')), trackingText('PHANTOM', null), trackingText('PHYSICAL', null)], ['Por serie', 'Por lote', 'Ninguno', 'No aplica', '—']);
});

test('estado del proceso', () => {
    assert.deepEqual(['DRAFT', 'ACTIVE', 'OBSOLETE', null].map(processStatusText), ['Borrador', 'Vigente', 'Obsoleta', '']);
});
