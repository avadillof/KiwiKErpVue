import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import { changeText, createdSummary, engineeringSheets, engineeringTemplate, parseTextNumber, readEngineeringWorkbook, reportRows } from '../src/services/Fabricacion/engineeringImport.ts';

const X = XLSX.default ?? XLSX;
/** Pasa por un .xlsx de verdad: es lo que recibe la pantalla. */
const reopen = book => X.read(X.write(book, { type: 'buffer', bookType: 'xlsx' }), { type: 'buffer', cellFormula: true, cellNF: true, cellText: true });

test('la plantilla descargada se puede volver a cargar rellena', () => {
    const book = engineeringTemplate(X, { units: ['Unidad'] });
    assert.deepEqual(book.SheetNames, ['Instrucciones', 'Centros', 'Fases', 'Procesos', 'Operaciones', 'Materiales', 'Vinculaciones']);
    X.utils.sheet_add_aoa(book.Sheets.Operaciones, [['FAB-ME-PF-134', '081-R32', 10, 'F-001', 0.1 + 0.2, '1,25', '', 'No', ''], ['FAB-ME-PF-134', '081-R32', 20, 'F-002', 5, 1.5, 60, 'Sí', '10;30']], { origin: 'A2' });
    const read = readEngineeringWorkbook(X, reopen(book));
    assert.deepEqual(read.problems, []);
    assert.deepEqual(read.sheets.Operaciones[0], { row: 2, issues: [], data: { process: 'FAB-ME-PF-134', article: '081-R32', sequence: '10', phase: 'F-001', setup: '0.3', unit: '1.25', waitMandatory: 'No' } });
    assert.equal(read.sheets.Operaciones[1].data.dependencies, '10;30');
});

test('los códigos conservan sus ceros y una dependencia que Excel convirtió en decimal no se interpreta', () => {
    const book = X.utils.book_new();
    X.utils.book_append_sheet(book, X.utils.aoa_to_sheet([['codigo', 'Descripción'], [{ t: 'n', v: 7, z: '000' }, 'Siete'], [], ['A 1/B', ' Fase ñ ']]), 'FASES');
    X.utils.book_append_sheet(book, X.utils.aoa_to_sheet([['Proceso', 'Secuencia', 'Fase', 'Depende de'], ['P', 30, '007', 10.2]]), 'operaciones');
    X.utils.book_append_sheet(book, X.utils.aoa_to_sheet([['x']]), 'Notas');
    const read = readEngineeringWorkbook(X, reopen(book));
    assert.deepEqual(read.sheets.Fases.map(r => [r.row, r.data.code, r.data.description]), [[2, '007', 'Siete'], [4, 'A 1/B', 'Fase ñ']]);
    assert.equal(read.sheets.Operaciones[0].data.dependencies, '10.2');
    assert.deepEqual(read.ignored, ['Notas']);
});

test('faltan columnas u hojas: se dice cuáles', () => {
    const book = X.utils.book_new();
    X.utils.book_append_sheet(book, X.utils.aoa_to_sheet([['Artículo padre', 'Componente'], ['A', 'B']]), 'Materiales');
    assert.match(readEngineeringWorkbook(X, book).problems[0], /Materiales: faltan? las columnas Cantidad, Unidad, Revisión de lista/);
    const other = X.utils.book_new(); X.utils.book_append_sheet(other, X.utils.aoa_to_sheet([['x']]), 'Hoja1');
    assert.match(readEngineeringWorkbook(X, other).problems[0], /ninguna hoja de la plantilla/);
});

test('números escritos como texto', () => {
    assert.equal(parseTextNumber('1.234,5'), '1234.5');
    assert.equal(parseTextNumber('0.125'), '0.125');
    assert.equal(parseTextNumber('-3'), '-3');
    assert.throws(() => parseTextNumber('1.234'), /miles o decimales/);
    assert.throws(() => parseTextNumber('12 min'), /no es un número/);
});

test('informe de incidencias y resumen', () => {
    const row = { id: 'Fases:2', sheet: 'Fases', row: 2, key: 'F1', label: 'Uno', status: 'CREATE', issues: [], notes: [], canKeep: false, kept: false };
    const review = { rows: [row, { ...row, row: 3, status: 'ERROR', issues: ['a', 'b'] }], imported: false };
    assert.deepEqual(reportRows(review, true), [['Fases', '3', 'F1', 'Uno', 'Error', 'a | b', '']]);
    assert.equal(createdSummary({ centers: 1, phases: 438, routes: 44, operations: 188, boms: 0, lines: 0, links: 0 }), '1 centro, 438 fases y 44 rutas con 188 operaciones');
    assert.equal(engineeringSheets.length, 6);
});

test('un «?» llega tal cual para que el Back lo señale como pendiente', () => {
    const book = X.utils.book_new();
    X.utils.book_append_sheet(book, X.utils.aoa_to_sheet([['Artículo padre', 'Componente', 'Cantidad', 'Unidad', 'Revisión de lista'], ['A', 'B', '?', '?', '01']]), 'Materiales');
    const [row] = readEngineeringWorkbook(X, book).sheets.Materiales;
    assert.equal(row.data.quantity, '?');
    assert.deepEqual(row.issues, []);
});

test('clase y estrategia: columnas opcionales de Vinculaciones, actual frente a propuesta', () => {
    const book = engineeringTemplate(X, { classes: ['Producto / Válvulas'] });
    X.utils.sheet_add_aoa(book.Sheets.Vinculaciones, [['AG4401FN', 'P1', '3', '', 'Válvulas', 'Fabricación interna'], ['081-R32', 'P2', '3']], { origin: 'A2' });
    const rows = readEngineeringWorkbook(X, reopen(book)).sheets.Vinculaciones;
    assert.deepEqual([rows[0].data.productClass, rows[0].data.strategy], ['Válvulas', 'Fabricación interna']);
    assert.equal('strategy' in rows[1].data, false);
    assert.equal(changeText({ field: 'Clase', before: 'Producto', after: 'Válvulas' }), 'Clase: Producto → Válvulas');
    assert.equal(changeText({ field: 'Clase', before: 'Válvulas', after: 'Válvulas' }), 'Clase: Válvulas (sin cambios)');
    assert.equal(createdSummary({ centers: 0, phases: 0, routes: 0, operations: 0, boms: 0, lines: 0, links: 0, articles: 1 }), '1 artículo actualizado');
});
