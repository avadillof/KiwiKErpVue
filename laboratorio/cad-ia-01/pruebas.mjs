import test from 'node:test';
import { strict as assert } from 'node:assert';
import { extract } from './extraer.mjs';
import { readBundle, project, here } from './laboratorio.mjs';
import { engineeringSheets } from '../../src/services/Fabricacion/engineeringImport.ts';

const bundle = () => readBundle(here + '/ejemplo');
function change(data, id, fields) {
  const rows = data.structure.trimEnd().split(/\r?\n/).map(line => line.split('\t'));
  const row = rows.find(cells => cells[0] === id);
  assert(row, 'Fila de prueba: ' + id);
  for (const [field, value] of Object.entries(fields)) row[rows[0].indexOf(field)] = String(value);
  data.structure = rows.map(row => row.join('\t')).join('\n');
}
test('Subconjuntos repetidos: cantidades directas y acumuladas distintas', () => {
  const graph = extract(bundle());
  assert.deepEqual(graph.issues, []);
  assert.equal(graph.totals['S-C'], 2);
  assert.equal(graph.bom.length, 7);
  assert.equal(graph.bom.find(x => x.parent === 'S-C' && x.component === 'M6').quantity, 3);
  assert.equal(graph.totals.M6, 2 * 3 + 4 + 1);
  assert.equal(graph.tree.children[0].children[1].source.row, 7);
  assert.equal(graph.tree.children[0].parent, graph.tree.id);
});
test('Configuraciones, propiedades con unidades, estado individual y propiedades desconocidas', () => {
  const g = extract(bundle());
  assert.equal(g.totals.P100, 2);
  assert.equal(g.totals.P200, 1);
  assert.deepEqual(g.properties.find(p => p.reference === 'P100').mass, {value:320, unit:'g'});
  assert.equal(g.properties.find(p => p.reference === 'P200').mass, undefined);
  assert.equal(g.tree.children.filter(c => !c.included).length, 2);
  assert(!('GUIA' in g.totals));
  assert.equal(g.tree.children.at(-1).state, 'suppressed');
});
test('Cantidades agrupadas por rama: se multiplica el total, no la lista unitaria', () => {
  const data = bundle();
  change(data, 'B', { quantity:3 });
  const result = extract(data);
  assert.equal(result.totals.P200, 3);
  assert.equal(result.totals.M6, 19);
  assert.equal(result.bom.find(x => x.parent === 'S-L' && x.component === 'M6').quantity, 4);
});
test('Sin inventario completo se obtiene diagnóstico por ocurrencia y se bloquea el Excel', () => {
  const data = bundle();
  data.inventory = data.inventory.filter(name => !name.startsWith('Fijacion.'));
  const g = extract(data);
  assert.equal(g.issues.filter(issue => issue.type === 'missing-file').length, 5);
  assert.throws(() => project(g, data.engineering), /Referencias pendientes/);
});
test('No se sustituye una configuración desconocida por la predeterminada', () => {
  const data = bundle();
  change(data,'B.1',{ configuration:'300' });
  assert(extract(data).issues.some(i => i.type === 'unresolved-configuration'));
});

test('Falta el código aunque sí exista la configuración: queda pendiente y conserva la fila', () => {
  const data = bundle();
  delete data.properties.find(p => p.reference === 'P200').reference;
  const graph = extract(data);
  assert(graph.issues.some(issue => issue.type === 'missing-reference' && issue.id === 'B.1'));
  assert.equal(graph.tree.children[2].children[0].reference, null);
  assert.throws(() => project(graph, data.engineering), /Referencias pendientes/);
});

test('Límites de profundidad, expansión y propiedades duplicadas', () => {
  const deep = bundle();
  for (let i=0; i<35; i++) {
    deep.structure = deep.structure.trimEnd() + '\n' +
      ['X' + i, i ? 'X' + (i-1) : 'R', 'X' + i + '.SLDASM', 'A', 1, 'included'].join('\t');
  }
  assert.throws(() => extract(deep), /profunda/);
  const huge = bundle();
  change(huge, 'B', {quantity:Number.MAX_SAFE_INTEGER});
  assert.throws(() => extract(huge));
  const conflict = bundle();
  conflict.properties.push({...conflict.properties[0]});
  assert.throws(() => extract(conflict), /duplicadas/);
});
test('Se bloquean listas divergentes de la misma configuración y colisiones de referencia', () => {
  const data = bundle();
  change(data,'A2.2',{ quantity:4 });
  assert(extract(data).issues.some(i => i.type === 'inconsistent-children'));
  const other = bundle();
  other.properties.find(p => p.reference === 'P200').reference = 'P100';
  assert(extract(other).issues.some(i => i.type === 'ambiguous-reference'));
});
test('Los descendientes de una rama excluida no se incorporan a la lista', () => {
  const data = bundle();
  change(data, 'B', {state:'excluded'});
  const g = extract(data);
  assert.equal(g.totals.M6, 7);
  assert.equal(g.totals.P200, undefined);
  assert(!g.bom.some(line => line.parent === 'S-L'));
});
test('Un ciclo CAD y un ciclo sin conexión con la raíz quedan detectados', () => {
  const data = bundle();
  change(data, 'B.1', {file:'Bastidor.SLDASM', configuration:'Prueba'});
  assert.throws(() => extract(data), /Ciclo CAD/);
  const orphan = bundle();
  change(orphan,'A1',{parent:'A1.1'});
  assert.throws(() => extract(orphan), /Ciclo de ocurrencias/);
});
test('Rechaza identificadores duplicados, padre inexistente, rutas inseguras y cantidades dudosas', () => {
  for (const fields of [{ id:'A1' }, {parent:'XYZ'}, {file:'../archivo.SLDPRT'}, {file:'D:/pieza.SLDPRT'},
    {file:'https://example.invalid/P.SLDPRT'}, {quantity:0}, {quantity:'1.2'}, {quantity:'?'}, {state:'unknown'}]) {
    const data = bundle();
    change(data, 'B.1', fields);
    assert.throws(() => extract(data));
  }
  const duplicate = bundle();
  duplicate.inventory.push(duplicate.inventory[0].toLowerCase());
  assert.throws(() => extract(duplicate), /duplicado/);
});
test('Sin decisiones explícitas, sin salida ERP. Rechaza fórmulas', () => {
  const data = bundle();
  const g = extract(data);
  delete data.engineering.links.M6;
  assert.throws(() => project(g, data.engineering), /pendiente/);
  const unsafe = bundle();
  unsafe.engineering.centers[0].description = '=1+2';
  assert.throws(() => project(g, unsafe.engineering), /peligrosa/);
});
test('XLSX real → lector de Ingeniería: seis hojas, cantidades y revisión de lista', () => {
  const data = bundle();
  const {input, bytes} = project(extract(data), data.engineering);
  assert.equal(bytes.subarray(0,2).toString(), 'PK');
  assert.deepEqual(Object.keys(input.sheets), engineeringSheets.map(sheet => sheet.name));
  assert.deepEqual(Object.values(input.sheets).map(rows => rows.length), [1,2,1,2,7,3]);
  const lines = input.sheets[engineeringSheets[4].name];
  assert.deepEqual(lines.filter(r => r.data.component === 'LAB-M6').map(r => r.data.quantity).sort(), ['1','3','4']);
  assert(lines.every(r => r.data.revision === '01'));
  assert.equal(input.fingerprint, null);
});
