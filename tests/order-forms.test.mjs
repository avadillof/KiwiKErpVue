import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import * as Vue from 'vue';
import { compileTemplate, parse } from 'vue/compiler-sfc';
import { renderToString } from 'vue/server-renderer';

// Renderizamos las plantillas reales con dobles de PrimeVue, sin abrir el portal ni cargar datos.
function template(path) {
  const filename = new URL('../src/' + path, import.meta.url);
  const source = parse(readFileSync(filename, 'utf8')).descriptor.template.content;
  const { code, errors } = compileTemplate({
    source, filename: filename.pathname, id: 'form',
    compilerOptions: { mode: 'function', prefixIdentifiers: true },
  });
  assert.deepEqual(errors, []);
  return new Function('Vue', code);
}

const parts = new Map(
  ['OrderHeader', 'OrderFooter', 'OrderCondition', 'OrderSummary'].map(name =>
    [name, template('components/shared/orders/' + name + '.vue')]),
);

function form(path) {
  const resolveComponent = name => (props, { slots }) => {
    if (parts.has(name)) {
      const render = parts.get(name)({ ...Vue, resolveComponent });
      return render({ ...props, $slots: slots }, []);
    }
    if (name === 'Dialog') return props.visible
      ? Vue.h('dialog', [slots.header?.({ id: 'header' }), slots.default?.(), slots.footer?.()])
      : null;
    if (name === 'GenericDataTable' || name === 'Toolbar') return null;
    if (name === 'DataTable') return Vue.h('table', { 'data-height': props.scrollHeight }, slots.default());
    if (name === 'Column') return Vue.h('th', props.header ?? slots.header?.());
    if (name === 'Button') return Vue.h('button', props.label);
    if (name === 'CustomerLookup' || name === 'SupplierLookup') return Vue.h('span', props.label);
    if (name === 'Tag') return Vue.h('span', props.value);
    if (name === 'Textarea') return Vue.h('textarea', { id: props.id, rows: props.rows });
    return [slots.header?.({ id: 'header' }), slots.icons?.(), slots.default?.(), slots.footer?.()];
  };
  const render = template('views/' + path)({ ...Vue, resolveComponent });
  return async context => {
    const page = await renderToString(render(context, []));
    const html = page.match(/<dialog[^>]*>(.*?)<\/dialog>/s)[1];
    const values = tag => Array.from(html.matchAll(new RegExp(`<${tag}(?: [^>]*)?>(.*?)</${tag}>`, 'gs')),
      ([, text]) => text.replace(/<[^>]*>/g, '').trim());
    return { html, columns: values('th'), actions: values('button') };
  };
}

const sales = form('Ventas/Frm_Presupuestos/Frm_PresupuestoForm.vue');
const purchases = form('Compras/Frm_PedidosCompra.vue');
const salesContext = {
  visible: true, isEditable: true, canAddLine: true, isOrder: false,
  documentLabel: 'Presupuesto', quote: { lines: [] }, errors: {},
  totals: {}, formatCurrency: String, orderProgress: {},
  pricing: { busy: {}, error: {}, invalid: {}, confirmVisible: {}, batchBusy: {}, canKeep: {} },
};

test('Presupuestos conserva la tabla, el seguimiento comercial, las condiciones y las acciones', async () => {
  const { html, columns, actions } = await sales(salesContext);
  assert.deepEqual(columns, ['Producto', 'Descripción', 'Cant.', 'UOM', 'Precio', 'Dto. %', 'IVA %', 'Importe', '']);
  assert.deepEqual(actions, ['Aplicar tarifa', 'Añadir línea', 'Cancelar', 'Guardar borrador']);
  assert.match(html, /data-height="300px"/);
  assert.match(html, /Próxima acción comercial/);
  assert.match(html, /Válido hasta/);
  assert.match(html, /id="quote-terms" rows="7"/);
  assert.match(html, /id="quote-customer-terms" rows="7"/);
});

test('Ventas reserva el seguimiento para pedidos existentes y la fabricación para líneas vinculadas', async () => {
  const order = { ...salesContext, isOrder: true, documentLabel: 'Pedido de venta', customerLabel: 'Cliente de prueba',
    quote: { lines: [], state: 'Para Aprobar / To Approved Sale' } };
  const created = await sales(order);
  assert.deepEqual(created.columns, ['Producto', 'Descripción', 'Cant.', 'Unidad', 'Precio', 'Dto. %', 'IVA %', 'Importe', '']);
  assert.match(created.html, /Cliente de prueba/);
  assert.match(created.html, /Borrador/);
  assert.ok(created.actions.includes('Guardar pedido'));
  assert.doesNotMatch(created.html, /Próxima acción comercial/);
  const saved = { ...order, quote: { pkid: 42, lines: [{}], state: 'Confirmado' } };
  const tracking = ['Entregada', 'Facturada', 'Cancelada', 'Realizado sin cargo', 'Pendiente'];
  const existing = await sales(saved);
  assert.deepEqual(existing.columns.filter(name => tracking.includes(name)), tracking);
  assert.deepEqual(existing.columns.filter(name => !tracking.includes(name)), created.columns);
  const linked = await sales({ ...saved, hasLineFulfilment: true });
  assert.ok(linked.columns.includes('Fabricación'));
});

test('Compras respeta los permisos de edición y confirmación y la visibilidad de Recibida', async () => {
  const order = {
    dialogVisible: true, form: { lines: [{}], state: 'Borrador / Draft' }, access: {}, localConfirm: {},
    stateLabel: String, isDraft: () => true, supplierLabel: 'Proveedor de prueba',
    currency: String, quantity: String, totals: {}, editable: true,
  };
  const draft = await purchases(order);
  assert.match(draft.html, /Proveedor de prueba/);
  assert.doesNotMatch(draft.html, /po-notes/);
  assert.ok(!draft.columns.includes('Recibida'));
  assert.deepEqual(draft.actions, ['Añadir línea', 'Cancelar', 'Guardar borrador']);
  const permitted = await purchases({ ...order, canChangeState: true, access: { notes: true } });
  assert.match(permitted.html, /po-notes/);
  assert.ok(permitted.actions.includes('Guardar y confirmar'));
  const locked = await purchases({
    ...order, form: { pkid: 42, lines: [{}] }, isDraft: () => false, progress: {},
    showReceived: true, canChangeState: true, editable: false,
  });
  assert.ok(locked.columns.includes('Recibida'));
  assert.ok(locked.actions.includes('Cerrar'));
  assert.ok(!locked.actions.some(action => action.startsWith('Guardar')));
});

test('El resumen y el pie de Ventas presentan los importes recibidos y las condiciones con contenido', async () => {
  const { html } = await sales({
    ...salesContext, isOrder: true, documentLabel: 'Pedido de venta',
    quote: { lines: [{}], terms: 'Transporte incluido', customerTerms: '  ', state: 'Para Aprobar / To Approved Sale' },
    totals: { net: '1.000,00 €', tax: '210,00 €', discount: '20,00 €', retention: '15,00 €', total: '1.195,00 €' },
  });
  assert.equal(html.split('1.195,00 €').length - 1, 2);
  assert.match(html, /1 línea/);
  assert.match(html, /- 15,00 €/);
  assert.match(html, /- 20,00 €/);
  assert.equal(html.match(/Con contenido/g)?.length, 1);
});
