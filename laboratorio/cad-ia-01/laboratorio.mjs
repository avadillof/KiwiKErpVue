import { strict as assert } from 'node:assert';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync, lstatSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import XLSX from 'xlsx';
import { engineeringSheets, readEngineeringWorkbook, MAX_ROWS } from '../../src/services/Fabricacion/engineeringImport.ts';
import { extract } from './extraer.mjs';

export const here = dirname(fileURLToPath(import.meta.url));
export function readBundle(directory, includeEngineering = true) {
  const root = lstatSync(directory);
  assert(root.isDirectory() && !root.isSymbolicLink(), 'Se necesita una carpeta local de laboratorio');
  function load(name) {
    const path = resolve(directory, name);
    const stat = lstatSync(path);
    assert(stat.isFile() && !stat.isSymbolicLink() && stat.size <= 2_000_000, 'Fichero inválido o demasiado grande');
    return new TextDecoder('utf-8', { fatal: true }).decode(readFileSync(path));
  }
  return {
    structure: load('estructura.tsv'), properties: JSON.parse(load('propiedades.json')),
    inventory: JSON.parse(load('inventario.json')),
    engineering: includeEngineering ? JSON.parse(load('ingenieria.json')) : undefined,
  };
}

export function project(graph, engineering) {
  assert(!graph.issues.length, 'Referencias pendientes: ' + JSON.stringify(graph.issues));
  const { links, centers, phases, routes, bomRevision, unit } = engineering;
  assert(engineering.source && unit && bomRevision, 'Faltan decisiones de Ingeniería');
  const codes = Object.keys(graph.totals).map(ref => {
    assert(Object.hasOwn(links, ref) && /^LAB-[A-Z0-9-]+$/.test(links[ref]), 'Vínculo de laboratorio pendiente: ' + ref);
    return links[ref];
  });
  assert.equal(new Set(codes).size, codes.length, 'Confirmar antes de fusionar referencias');
  const parents = new Set(graph.bom.map(line => links[line.parent]));
  const processes = new Map();
  for (const route of routes) {
    assert(parents.has(route.article) && !processes.has(route.article), 'Ruta sin padre o repetida');
    processes.set(route.article, route);
  }
  const lines = graph.bom.map(({ parent, component, quantity }) => ({
    parent: links[parent], component: links[component], quantity, unit, revision: bomRevision,
  }));
  const rows = [
    centers, phases, routes.map(({ operations, ...process }) => process),
    routes.flatMap(route => route.operations.map(operation => ({ process: route.code, article: route.article, ...operation }))),
    lines, [...parents].map(article => {
      const route = processes.get(article);
      return route ? { article, process: route.code, routeRevision: route.revision, bomRevision } : { article, bomRevision };
    }),
  ];
  assert.equal(rows.length, engineeringSheets.length);
  assert(rows.reduce((n, sheet) => n + sheet.length, 0) <= MAX_ROWS, 'Supera el límite del lector');
  const book = XLSX.utils.book_new();
  const contract = [];
  for (const [i, sheet] of engineeringSheets.entries()) {
    const keys = sheet.columns.map(column => column.key);
    const labels = sheet.columns.map(column => column.label);
    contract.push('## ' + sheet.name, '', '| Columna | Campo | Obligatoria | Regla |', '|---|---|---|---|');
    for (const col of sheet.columns) contract.push('| ' + [col.label, col.key, col.required ? 'Sí' : 'Condicional u opcional', col.help].join(' | ') + ' |');
    contract.push('');
    const matrix = rows[i].map(row => {
      for (const field of Object.keys(row)) assert(keys.includes(field), 'Columna ajena al contrato: ' + field);
      return keys.map(k => {
        const value = row[k] ?? '';
        assert(typeof value === 'string' || Number.isFinite(value), 'Valor no escalar');
        assert(!/^[\s]*[=+@-]|[\u0000-\u001f]/u.test(String(value)), 'Celda peligrosa');
        return value;
      });
    });
    const tab = XLSX.utils.aoa_to_sheet([labels, ...matrix]);
    tab['!cols'] = labels.map(label => ({ wch: Math.max(label.length + 4, 22) }));
    XLSX.utils.book_append_sheet(book, tab, sheet.name);
  }
  const bytes = XLSX.write(book, { type:'buffer', bookType:'xlsx' });
  const result = readEngineeringWorkbook(XLSX, XLSX.read(bytes, { type:'buffer', cellFormula:true, cellText:true, cellNF:true }));
  assert.deepEqual(result.problems, []);
  assert.deepEqual(result.ignored, []);
  for (const [i, sheet] of engineeringSheets.entries()) {
    const actual = result.sheets[sheet.name];
    assert.deepEqual(actual.map(row => row.issues), rows[i].map(() => []));
    assert.deepEqual(actual.map(row => row.data), rows[i].map(row => Object.fromEntries(
      Object.entries(row).filter(([,v]) => v !== '').map(([field, value]) => [field, String(value)]))));
  }
  const input = { filename:'CAD-IA-01-LAB.xlsx', sheets:result.sheets, phaseCategory:'MEC', keep:[], revise:[], fingerprint:null };
  return { input, bytes, contract:contract.join('\n') };
}

function main() {
  // Solo el ejemplo controlado se convierte a XLSX. Una exportación externa termina en diagnóstico local.
  const external = process.argv[2];
  const bundle = readBundle(external ? resolve(external) : resolve(here, 'ejemplo'), !external);
  const graph = extract(bundle);
  const output = external ? mkdtempSync(resolve(tmpdir(), 'kiwi-cad-review-')) : resolve(here, 'salida');
  mkdirSync(output, { recursive:true });
  const json = (file, value) => writeFileSync(resolve(output, file), JSON.stringify(value, null, 2) + '\n');
  json('ensamblaje.json', graph);
  if (external) {
    console.log(output, graph.issues.length, 'incidencias. Solo lectura de datos exportados.');
    if (graph.issues.length) process.exitCode = 2;
    return;
  }
  const { input, bytes, contract } = project(graph, bundle.engineering);
  writeFileSync(resolve(output, input.filename), bytes);
  writeFileSync(resolve(output, 'contrato.md'), '# Seis hojas del lector de ingeniería\n\n' + contract);
  json('preview.json', input);
  json('procedencia.json', {
    source:bundle.engineering.source, decisions:bundle.engineering, state:'SIMULACIÓN LOCAL',
    materials:input.sheets[engineeringSheets[4].name].map(({row,data}) => ({
      row, parent:data.parent, component:data.component, quantitySource:'CAD_EXPORT:ensamblaje.json/bom',
      unitAndRevisionSource:'ingenieria.json', articleMapping:'ingenieria.json/links',
    })),
  });
  console.log(graph.totals, input.sheets[engineeringSheets[4].name].length, 'líneas de lista verificadas');
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) main();
