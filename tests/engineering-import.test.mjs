import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import { changeText, phaseOrders, createdSummary, engineeringSheets, parseTextNumber, readEngineeringWorkbook, reportRows } from '../src/services/Fabricacion/engineeringImport.ts';

import ExcelJS from 'exceljs';
import { buildEngineeringTemplate, engineeringExample } from '../src/services/Fabricacion/engineeringTemplate.ts';

const X = XLSX.default ?? XLSX;
/** La plantilla tal como se descarga, abierta después con el lector del importador. */
const template = async catalogs => X.read(await buildEngineeringTemplate(ExcelJS, catalogs).xlsx.writeBuffer(), { type: 'buffer', cellFormula: true, cellNF: true, cellText: true });
/** Pasa por un .xlsx de verdad: es lo que recibe la pantalla. */
const reopen = book => X.read(X.write(book, { type: 'buffer', bookType: 'xlsx' }), { type: 'buffer', cellFormula: true, cellNF: true, cellText: true });

test('la plantilla descargada se puede volver a cargar rellena', async () => {
    const book = await template({ units: ['Unidad'] });
    assert.deepEqual(book.SheetNames, ['Instrucciones', 'Ejemplo', 'Centros', 'Fases', 'Procesos', 'Operaciones', 'Materiales', 'Vinculaciones', 'Comprobaciones', 'Valores']);
    const empty = readEngineeringWorkbook(X, book);
    assert.deepEqual([empty.ignored, empty.problems], [[], ['El archivo no tiene filas de datos.']]);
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

test('clase y estrategia: columnas opcionales de Vinculaciones, actual frente a propuesta', async () => {
    const book = await template({ classes: ['Producto / Válvulas'] });
    X.utils.sheet_add_aoa(book.Sheets.Vinculaciones, [['AG4401FN', 'P1', '3', '', 'Válvulas', 'Fabricación interna'], ['081-R32', 'P2', '3']], { origin: 'A2' });
    const rows = readEngineeringWorkbook(X, reopen(book)).sheets.Vinculaciones;
    assert.deepEqual([rows[0].data.productClass, rows[0].data.strategy], ['Válvulas', 'Fabricación interna']);
    assert.equal('strategy' in rows[1].data, false);
    assert.equal(changeText({ field: 'Clase', before: 'Producto', after: 'Válvulas' }), 'Clase: Producto → Válvulas');
    assert.equal(changeText({ field: 'Clase', before: 'Válvulas', after: 'Válvulas' }), 'Clase: Válvulas (sin cambios)');
    assert.equal(createdSummary({ centers: 0, phases: 0, routes: 0, operations: 0, boms: 0, lines: 0, links: 0, articles: 1 }), '1 artículo actualizado');
});

test('una plantilla anterior, sin las columnas nuevas ni las hojas de ayuda, se sigue leyendo igual', () => {
    const book = X.utils.book_new();
    X.utils.book_append_sheet(book, X.utils.aoa_to_sheet([['Plantilla de ingeniería de fabricación']]), 'Instrucciones');
    X.utils.book_append_sheet(book, X.utils.aoa_to_sheet([['Artículo *', 'Proceso', 'Revisión de ruta', 'Revisión de lista'], ['A', 'P', '01', '01']]), 'Vinculaciones');
    const read = readEngineeringWorkbook(X, reopen(book));
    assert.deepEqual([read.problems, read.ignored], [[], []]);
    assert.deepEqual(read.sheets.Vinculaciones[0].data, { article: 'A', process: 'P', routeRevision: '01', bomRevision: '01' });
});

test('los desplegables usan los valores de KiwiKERP y admiten listas vacías', async () => {
    const lists = book => Object.fromEntries(book.worksheets.map(s => [s.name, Object.entries(s.dataValidations.model).map(([range, v]) => [range, v.formulae[0]])]));
    const full = buildEngineeringTemplate(ExcelJS, { units: ['Unidad', 'Metro', 'Unidad'], categories: ['Mecanizado'], classes: ['Producto / Válvulas', 'Producto / Ejes'] });
    assert.deepEqual(lists(full).Materiales, [['D2:D20001', 'Valores!$B$4:$B$5']]);
    assert.deepEqual(lists(full).Fases, [['D2:D20001', 'Valores!$C$4:$C$4']]);
    assert.deepEqual(lists(full).Vinculaciones, [['E2:E20001', 'Valores!$A$4:$A$5'], ['F2:F20001', 'Valores!$D$4:$D$8']]);
    assert.equal(full.getWorksheet('Valores').getCell('A4').value, 'Producto / Válvulas');
    assert.deepEqual(lists(buildEngineeringTemplate(ExcelJS)).Materiales, []);
});

test('los códigos van como texto para que Excel no los convierta en fechas o números', async () => {
    const book = buildEngineeringTemplate(ExcelJS);
    assert.equal(book.getWorksheet('Fases').getColumn(1).numFmt, '@');
    assert.equal(book.getWorksheet('Operaciones').getColumn(9).numFmt, '@');
    assert.notEqual(book.getWorksheet('Materiales').getColumn(3).numFmt, '@');
});

test('el ejemplo solo usa columnas de la plantilla y rellena las obligatorias', () => {
    const data = engineeringExample({ units: ['Unidad'] });
    for (const sheet of engineeringSheets) for (const row of data[sheet.name]) {
        for (const key of Object.keys(row)) assert.ok(sheet.columns.some(c => c.key === key), `${sheet.name}.${key}`);
        for (const c of sheet.columns.filter(x => x.required)) assert.ok(row[c.key] !== undefined, `${sheet.name}.${c.key}`);
    }
});

test('prioridad de origen: 0 es un dato, vacío no, y las plantillas de Cyca anteriores también la traen', () => {
    const read = head => { const book = X.utils.book_new(); X.utils.book_append_sheet(book, X.utils.aoa_to_sheet([['Código proceso *', 'Código fase *', head, 'Fase sin tiempo'], ['P', '33-1', 0], ['P', '53', null, 'No se aplica'], ['P', '9', '12']]), 'Operaciones'); return readEngineeringWorkbook(X, reopen(book)); };
    for (const head of ['Prioridad de origen', 'Prioridad', 'Prioridad (Cyca)']) {
        const { problems, sheets } = read(head);
        assert.deepEqual(problems, []);
        assert.deepEqual(sheets.Operaciones.map(r => r.data.priority), ['0', undefined, '12']);
        assert.equal(sheets.Operaciones[1].data.zeroTime, 'No se aplica');
    }
    assert.match(read('Otra cosa').problems[0], /falta la columna Secuencia o la columna Prioridad de origen/);
});

test('orden de fases: se marcan solo los pasos que cambian', () => {
    const c = { field: 'Orden de fases', before: '010 9 → 020 51 → 030 3-2', after: '010 9 → 020 3-2 → 030 51' };
    const [now, file] = phaseOrders(c);
    assert.deepEqual(now.steps.map(s => [s.sequence, s.phase, s.changed]), [['010', '9', false], ['020', '51', true], ['030', '3-2', true]]);
    assert.deepEqual(file.steps.filter(s => s.changed).map(s => s.phase), ['3-2', '51']);
    assert.equal(changeText(c), 'Orden de fases: ahora 010 9 → 020 51 → 030 3-2; archivo 010 9 → 020 3-2 → 030 51');
});
