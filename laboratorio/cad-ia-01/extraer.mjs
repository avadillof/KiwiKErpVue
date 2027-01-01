import { createHash } from 'node:crypto';
import { strict as assert } from 'node:assert';

const hash = text => createHash('sha256').update(text).digest('hex');
const key = (file, configuration) => JSON.stringify([file, configuration]);
const idPattern = /^[a-z0-9._-]{1,80}$/i;
const safeFile = file => {
  assert(typeof file === 'string' && /^[a-z0-9_-][a-z0-9_.-]*\.sld(asm|prt)$/i.test(file)
    && file.length <= 180 && !file.includes('..') && !/^(con|prn|aux|nul|com\d|lpt\d)\./i.test(file), 'Nombre CAD inseguro');
  return file.toLowerCase();
};

export function extract({ structure, properties, inventory }) {
  // Contrato acotado: una fila por grupo de ocurrencias del mismo padre. Nunca se abren las rutas del manifiesto.
  assert(Array.isArray(inventory) && inventory.length <= 5000 && Array.isArray(properties) && properties.length <= 20000, 'Límite de catálogo');
  const files = new Set(inventory.map(safeFile));
  assert.equal(files.size, inventory.length, 'Archivo duplicado en inventario');
  const metadata = new Map();
  for (const item of properties) {
    assert(typeof item.configuration === 'string' && item.configuration.trim() && item.configuration.length <= 128,
      'Configuración de propiedad inválida');
    assert(item.reference == null || (typeof item.reference === 'string' && item.reference.trim() === item.reference
      && !/[\x00-\x1f]/.test(item.reference)), 'Referencia CAD inválida');
    const k = key(safeFile(item.file), item.configuration);
    assert(!metadata.has(k), 'Propiedades duplicadas para archivo/configuración');
    metadata.set(k, item);
  }
  const lines = structure.trimEnd().replace(/^\uFEFF/, '').split(/\r?\n/);
  const fields = ['id','parent','file','configuration','quantity','state'];
  assert.equal(lines.shift(), fields.join('\t'), 'Cabecera TSV incorrecta');
  assert(lines.length && lines.length <= 20000, 'Número de filas fuera de límite');
  const nodes = new Map(), children = new Map(), issues = [];
  for (const [i, line] of lines.entries()) {
    const values = line.split('\t');
    assert.equal(values.length, fields.length, 'Fila incompleta ' + (i + 2));
    const [id, parent, file, configuration, quantity, state] = values;
    assert(idPattern.test(id) && (!parent || idPattern.test(parent)) && !nodes.has(id), 'ID duplicado o inválido: ' + id);
    assert(['included','excluded','suppressed'].includes(state), 'Estado no resuelto: ' + id);
    assert(/^[1-9]\d*$/.test(quantity) && Number.isSafeInteger(+quantity), 'Cantidad inválida: ' + id);
    assert(configuration.trim() && configuration.length <= 128, 'Falta configuración: ' + id);
    const filename = safeFile(file);
    const definition = key(filename, configuration);
    const source = metadata.get(definition);
    if (!files.has(filename)) issues.push({ type: 'missing-file', id, file });
    if (!source) issues.push({ type: 'unresolved-configuration', id, file, configuration });
    else if (!source.reference) issues.push({ type:'missing-reference', id, file, configuration });
    const node = { id, parent: parent || null, file, configuration, definition, state, quantity: +quantity,
      source: { document: 'estructura.tsv', row: i+2, propertyRow: source ? properties.indexOf(source)+1 : null },
      reference: source?.reference ?? null, children: [] };
    nodes.set(id, node);
    if (!children.has(parent)) children.set(parent, []);
    children.get(parent).push(node);
  }
  const roots = children.get('') ?? [];
  assert(roots.length === 1 && roots[0].quantity === 1 && roots[0].state === 'included'
    && /\.sldasm$/i.test(roots[0].file), 'Hace falta un único ensamblaje raíz');
  const totals = new Map(), definitions = new Map(), masters = new Map();
  function visit(node, multiplier, path, active) {
    assert(!path.has(node.definition), 'Ciclo CAD en ' + node.id);
    assert(path.size < 32, 'Estructura demasiado profunda');
    const next = new Set(path).add(node.definition);
    node.children = children.get(node.id) ?? [];
    node.included = active && node.state === 'included';
    node.total = node.included ? multiplier * node.quantity : 0;
    assert(Number.isSafeInteger(node.total), 'Desbordamiento de cantidad');
    if (node.included && node.reference) {
      const total = (totals.get(node.reference) ?? 0) + node.total;
      assert(Number.isSafeInteger(total), 'Total fuera de rango');
      totals.set(node.reference, total);
      if (masters.has(node.reference) && masters.get(node.reference) !== node.definition)
        issues.push({ type:'ambiguous-reference', id:node.id, reference:node.reference });
      masters.set(node.reference, node.definition);
    }
    for (const child of node.children) visit(child, node.total, next, node.included);
    if (!node.included || !node.reference) return;
    if (/\.sldprt$/i.test(node.file) && node.children.length) throw Error('Una pieza tiene hijos: ' + node.id);
    if (!/\.sldasm$/i.test(node.file)) return;
    const direct = new Map();
    for (const child of node.children.filter(c => c.included)) {
      const qty = (direct.get(child.definition) ?? 0) + child.quantity;
      assert(Number.isSafeInteger(qty), 'Desbordamiento de línea');
      direct.set(child.definition, qty);
    }
    if (!direct.size) issues.push({ type:'empty-assembly', id:node.id });
    // Cada aparición debe describir la misma lista por unidad. No sumar dos veces la lista de un subconjunto.
    const signature = JSON.stringify([...direct].sort(([a],[b]) => a.localeCompare(b)));
    const existing = definitions.get(node.definition);
    if (existing && existing.signature !== signature) issues.push({ type:'inconsistent-children', id:node.id });
    if (!existing) definitions.set(node.definition, { reference:node.reference, signature, direct });
  }
  visit(roots[0], 1, new Set(), true);
  // Detectar también grupos desconectados, incluidos ciclos de identificadores sin acceso desde la raíz.
  for (const node of nodes.values()) {
    if (node.total !== undefined) continue;
    const branch = new Set();
    let cursor = node;
    while (cursor && cursor.total === undefined) {
      assert(!branch.has(cursor.id), 'Ciclo de ocurrencias: ' + node.id);
      branch.add(cursor.id);
      cursor = nodes.get(cursor.parent);
    }
    throw Error('Padre inexistente: ' + node.id);
  }
  const linesByParent = [];
  for (const {reference, direct} of definitions.values()) {
    for (const [child, quantity] of direct) {
      linesByParent.push({ parent:reference, component:metadata.get(child)?.reference ?? null, quantity });
    }
  }
  return {
    version: 1, input: 'solidworks-structured-export/tsv-v1', origin: 'CAD_EXPORT',
    fingerprints: { structure:hash(structure), properties:hash(JSON.stringify(properties)), inventory:hash(JSON.stringify(inventory)) },
    tree:roots[0], properties, inventory, issues, bom:linesByParent, totals:Object.fromEntries(totals),
    pending: ['Vínculos ERP y clases', 'Naturaleza física o fantasma', 'Suministro y materias primas', 'Rutas, tiempos y controles', 'Consumo por fase y trazabilidad'],
  };
}
