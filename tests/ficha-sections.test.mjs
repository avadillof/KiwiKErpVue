import { test } from 'node:test';
import assert from 'node:assert/strict';
import { groupSections, manufacturingSections } from '../src/services/Productos/fichaSections.ts';

const base = { phantom: false, natureLabel: 'Producto físico', process: true, phases: 12, applicablePhases: 11, pendingTimes: 0, bomRevision: '01', bomLines: 23, bomInvalid: 0, deliveryLabel: '23 de 23', deliveryWarn: false, technicalClass: true, technicalTotal: 8, technicalFilled: 8, technicalMissing: 0, certificate: true, quality: true };
const get = (facts, key) => manufacturingSections({ ...base, ...facts }).find(s => s.key === key);

test('pieza completa: seis secciones en tres grupos y ningún aviso', () => {
    const list = manufacturingSections(base);
    assert.deepEqual(groupSections(list).map(g => g.items.map(i => i.key)), [['general', 'proceso', 'tecnicas'], ['materiales', 'entrega'], ['calidad']]);
    assert.ok(list.every(s => !s.warn));
    assert.equal(get({}, 'materiales').status, 'Rev. 01, 23 componentes');
});
test('un conjunto fantasma no enseña proceso, entrega ni calidad', () => {
    assert.deepEqual(manufacturingSections({ ...base, phantom: true }).map(s => s.key), ['general', 'tecnicas', 'materiales']);
});
test('la ficha técnica solo sale con permiso, también en un fantasma', () => {
    assert.equal(get({}, 'ficha'), undefined);
    assert.equal(get({ phantom: true, sheet: { status: 'Desactualizada', warn: true } }, 'ficha').warn, true);
});
test('avisa de lo que falta', () => {
    assert.deepEqual([get({ process: false }, 'proceso').status, get({ process: false }, 'proceso').warn], ['Sin proceso', true]);
    assert.equal(get({ pendingTimes: 1 }, 'proceso').status, '1 tiempo sin definir');
    assert.equal(get({ bomInvalid: 2 }, 'materiales').status, '2 líneas no válidas');
    assert.equal(get({ bomRevision: null, bomLines: 0 }, 'materiales').status, 'Sin lista');
    assert.equal(get({ process: false }, 'entrega').status, 'Falta el proceso');
    assert.equal(get({ technicalMissing: 1 }, 'tecnicas').warn, true);
});
