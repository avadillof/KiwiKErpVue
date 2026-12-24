import { test } from 'node:test';
import assert from 'node:assert/strict';
import { documentSections, fileSize, groupSections, manufacturingSections } from '../src/services/Productos/fichaSections.ts';

const base = { phantom: false, natureLabel: 'Producto físico', process: true, phases: 12, applicablePhases: 11, pendingTimes: 0, bomRevision: '01', bomLines: 23, bomInvalid: 0, deliveryLabel: '23 de 23', deliveryWarn: false, certificate: true, quality: true };
const get = (facts, key) => manufacturingSections({ ...base, ...facts }).find(s => s.key === key);

test('pieza completa: cinco secciones en tres grupos y ningún aviso', () => {
    const list = manufacturingSections(base);
    assert.deepEqual(groupSections(list).map(g => g.items.map(i => i.key)), [['general', 'proceso'], ['materiales', 'entrega'], ['calidad']]);
    assert.ok(list.every(s => !s.warn));
    assert.equal(get({}, 'materiales').status, 'Rev. 01, 23 componentes');
});
test('un conjunto fantasma no enseña proceso, entrega ni calidad', () => {
    assert.deepEqual(manufacturingSections({ ...base, phantom: true }).map(s => s.key), ['general', 'materiales']);
});
test('documentación: cada apartado solo con su permiso y sin depender de fabricación', () => {
    assert.deepEqual(documentSections({}), []);
    assert.deepEqual(documentSections({ files: { count: 2 } }).map(s => [s.key, s.status]), [['documentos', '2 documentos']]);
    const both = documentSections({ sheet: { status: 'Desactualizada', warn: true }, files: { count: 0 } });
    assert.deepEqual(both.map(s => s.status), ['Desactualizada', 'Sin documentos']);
    assert.equal(both[0].warn, true);
    assert.deepEqual(documentSections({ sheet: { status: '', warn: false }, drawings: { status: '3 planos', warn: false }, files: { count: 0 } }).map(s => s.key), ['ficha', 'planos', 'documentos']);
});
test('tamaño de los archivos', () => {
    assert.deepEqual([0, 900, 1536, 5 * 1024 * 1024].map(fileSize), ['0 bytes', '900 bytes', '1,5 KB', '5 MB']);
});
test('avisa de lo que falta', () => {
    assert.deepEqual([get({ process: false }, 'proceso').status, get({ process: false }, 'proceso').warn], ['Sin proceso', true]);
    assert.equal(get({ pendingTimes: 1 }, 'proceso').status, '1 tiempo sin definir');
    assert.equal(get({ bomInvalid: 2 }, 'materiales').status, '2 líneas no válidas');
    assert.equal(get({ bomRevision: null, bomLines: 0 }, 'materiales').status, 'Sin lista');
    assert.equal(get({ process: false }, 'entrega').status, 'Falta el proceso');
});
