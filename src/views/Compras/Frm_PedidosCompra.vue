<template>
  <div class="delivery-page">
    <header class="page-header">
      <div class="page-heading">
        <div class="page-icon"><i class="pi pi-shopping-cart"></i></div>
        <div><span class="breadcrumb">Compras / Operaciones</span><h1>Pedidos a proveedor</h1><p>Lo que pides al proveedor antes de que llegue el albarán. No mueve almacén.</p></div>
      </div>
      <nav class="header-actions"><Button type="button" label="Compras" icon="pi pi-arrow-left" severity="secondary" text @click="router.push({ name: 'Compras' })" /><Button type="button" label="Inicio" icon="pi pi-home" severity="secondary" text @click="router.push({ name: 'Dashboard' })" /></nav>
    </header>

    <section class="list-card">
      <Toolbar class="list-toolbar">
        <template #start><div class="workspace-heading"><span>Listado de pedidos</span><small>Un pedido confirmado queda bloqueado. Solo se puede anular si no tiene recepciones.</small></div></template>
        <template #end><div class="toolbar-actions"><Button v-if="canEdit" label="Nuevo pedido" icon="pi pi-plus" size="small" @click="openNew" /></div></template>
      </Toolbar>
      <Message v-if="tableLoadError" severity="error" :closable="false" class="table-error">No se pudo cargar el listado de pedidos. Comprueba que el backend esté reiniciado y la migración aplicada.</Message>
      <GenericDataTable ref="tableRef" class="delivery-table" dataKey="pkid" selectionMode="single" v-model:selection="selected" endpoint="WebGetPurchasesOrders" :params="{ state: selectedState || undefined }" :showPaginator="true" :filterable="true" :showActions="true" :requestConfig="portalConfig" @data-loaded="tableLoadError=false" @load-error="tableLoadError=true">
        <template #panelOptions><div class="delivery-filters"><Select v-model="selectedState" :options="states" optionLabel="label" optionValue="value" showClear placeholder="Estado: Todos" class="state-filter" /></div></template>
        <template #headerActions><Button icon="pi pi-refresh" text rounded title="Refrescar" @click="refresh" /></template>
        <Column field="code" sortField="code" header="Código" sortable style="width:15%"><template #body="{ data }"><span :class="{'draft-code':isDraft(data.state)}">{{ data.code }}</span></template></Column>
        <Column field="createDate" sortField="createDate" header="Fecha" sortable style="width:13%"><template #body="{ data }">{{ formatDate(data.createDate) }}</template></Column>
        <Column field="entityName" sortField="entityName" header="Proveedor" sortable style="width:22%" />
        <Column field="reference" sortField="reference" header="Referencia" sortable style="width:14%"><template #body="{ data }">{{ data.reference || '-' }}</template></Column>
        <Column field="deliveryDate" sortField="deliveryDate" header="Entrega prevista" sortable style="width:12%"><template #body="{ data }">{{ formatDay(data.deliveryDate) }}</template></Column>
        <Column field="state" sortField="state" header="Estado" sortable style="width:10%"><template #body="{ data }"><Tag :value="stateLabel(data.state)" :severity="stateSeverity(data.state)" rounded /></template></Column>
        <Column field="totalTotal" sortField="totalTotal" header="Total" sortable style="width:10%;text-align:right" bodyStyle="text-align:right"><template #body="{ data }">{{ currency(data.totalTotal) }}</template></Column>
        <Column header="" style="width:4rem"><template #body="{ data }"><Button icon="pi pi-ellipsis-v" text rounded @click="openMenu($event, data)" /></template></Column>
      </GenericDataTable>
      <Menu ref="rowMenu" :model="menuItems" popup />
    </section>

    <Dialog v-model:visible="dialogVisible" modal maximizable :header="dialogTitle" :style="{ width: 'min(1400px,98vw)', height: '90vh' }" :contentStyle="{ height: 'calc(90vh - 130px)', overflowY: 'auto' }" class="kiwik-dialog" :closable="!saving">
      <div v-if="dialogLoading" class="loading"><i class="pi pi-spin pi-spinner"></i> Cargando pedido...</div>
      <div v-else class="delivery-form">
        <div class="document-summary">
          <div><small>Proveedor *</small><SupplierLookup v-if="editable" v-model="form.entityId" :label="supplierLabel" @selected="selectSupplier" @cleared="form.entityId = null" /><strong v-else>{{ form.entityName || '-' }}</strong></div>
          <div><small>Fecha</small><DatePicker v-if="editable" v-model="form.date" dateFormat="dd/mm/yy" showIcon iconDisplay="input" fluid /><strong v-else>{{ formatDate(form.createDate) }}</strong></div>
          <div><small>Entrega prevista</small><DatePicker v-if="editable" v-model="form.deliveryDate" dateFormat="dd/mm/yy" showIcon iconDisplay="input" showButtonBar fluid /><strong v-else>{{ formatDay(form.deliveryDateRaw) }}</strong></div>
          <div><small>Estado</small><Tag :value="stateLabel(form.state)" :severity="stateSeverity(form.state)" rounded /></div>
        </div>
        <Message v-if="editable" severity="info" :closable="false">Pedido en borrador. Al confirmarlo se bloquea y no se generan movimientos de almacén: la mercancía entra cuando se recibe el albarán.</Message>
        <div v-if="editable" class="lines-toolbar"><Button label="Añadir línea" icon="pi pi-plus" size="small" @click="addLine" /></div>
        <DataTable :value="form.lines" size="small" stripedRows scrollable scrollHeight="flex" class="detail-lines">
          <Column header="Producto" style="width:22%"><template #body="{ data }"><ProductLookup v-if="editable" mode="purchase" v-model="data.productId" :label="data.productLabel" @selected="selectProduct(data, $event)" @cleared="clearProduct(data)" /><span v-else>{{ data.productLabel }}</span></template></Column>
          <Column header="Descripción"><template #body="{ data }"><InputText v-if="editable" v-model="data.description" maxlength="165" fluid /><span v-else>{{ data.description }}</span></template></Column>
          <Column header="Cantidad" style="width:14%;text-align:right" bodyStyle="text-align:right" headerStyle="text-align:right" headerClass="text-right"><template #body="{ data }"><template v-if="editable"><InputNumber v-model="data.quantity" :maxFractionDigits="3" locale="de-DE" fluid inputClass="text-right" :invalid="!!lineErrorOf(data)" /><small v-if="lineErrorOf(data)" class="line-error">{{ lineErrorOf(data) }}</small></template><span v-else>{{ quantity(data.quantity) }}</span></template></Column>
          <Column v-if="!editable" header="Recibido" style="width:10%;text-align:right" bodyStyle="text-align:right" headerStyle="text-align:right" headerClass="text-right"><template #body="{ data }">{{ quantity(data.received) }}</template></Column>
          <Column header="Coste" style="width:12%;text-align:right" bodyStyle="text-align:right" headerStyle="text-align:right" headerClass="text-right"><template #body="{ data }"><InputNumber v-if="editable" v-model="data.priceUnit" :min="0" :minFractionDigits="2" :maxFractionDigits="4" mode="currency" currency="EUR" locale="de-DE" fluid inputClass="text-right" /><span v-else>{{ currency(data.priceUnit) }}</span></template></Column>
          <Column header="IVA %" style="width:10%;text-align:right" bodyStyle="text-align:right" headerStyle="text-align:right" headerClass="text-right"><template #body="{ data }"><InputNumber v-if="editable" v-model="data.tax" :min="0" :max="100" :maxFractionDigits="2" suffix=" %" fluid inputClass="text-right" /><span v-else>{{ data.tax }} %</span></template></Column>
          <Column header="Importe" style="width:11%;text-align:right" bodyStyle="text-align:right" headerStyle="text-align:right" headerClass="text-right"><template #body="{ data }"><b>{{ currency(lineNet(data)) }}</b></template></Column>
          <Column v-if="editable" header="" style="width:3.2rem"><template #body="{ index }"><Button icon="pi pi-trash" severity="danger" text rounded title="Eliminar línea" @click="removeLine(index)" /></template></Column>
          <template #empty><div class="loading">Añade al menos una línea al pedido.</div></template>
        </DataTable>
        <div class="manual-detail">
          <div><small>Referencia</small><InputText v-if="editable" v-model="form.reference" maxlength="145" fluid /><strong v-else>{{ form.reference || '-' }}</strong></div>
          <div><small>Creado por</small><strong>{{ form.creatorName || '-' }}</strong></div>
          <div class="manual-observations"><small>Observaciones</small><Textarea v-if="editable" v-model="form.notes" rows="3" maxlength="500" class="w-full fixed-observations" /><p v-else>{{ form.notes || 'Sin observaciones' }}</p></div>
        </div>
        <div class="totals"><span>Neto <b>{{ currency(totals.net) }}</b></span><span>Impuestos <b>{{ currency(totals.tax) }}</b></span><span class="grand-total">Total <b>{{ currency(totals.total) }}</b></span></div>
      </div>
      <template #footer><div class="dialog-footer"><div class="kiwik-separator dialog-footer-separator"></div><div class="dialog-actions"><Button label="Cerrar" severity="secondary" text :disabled="saving" @click="dialogVisible = false" /><Button v-if="editable && canEdit" label="Guardar borrador" icon="pi pi-save" :loading="saving" @click="saveOrder(false)" /><Button v-if="editable && canEdit && canChangeState" label="Guardar y confirmar" icon="pi pi-check-circle" severity="success" :loading="saving" @click="confirmFromDialog" /></div></div></template>
    </Dialog>

    <Dialog v-model:visible="localConfirmVisible" modal :header="localConfirm.header || 'Confirmación'" :style="{ width: 'min(480px,94vw)' }" class="kiwik-dialog">
      <div class="local-confirm-body"><i :class="localConfirm.acceptIcon" /><p>{{ localConfirm.message }}</p></div>
      <template #footer><div class="dialog-footer"><div class="kiwik-separator dialog-footer-separator"></div><div class="dialog-actions"><Button label="Volver" severity="secondary" text @click="localConfirmVisible = false" /><Button :label="localConfirm.acceptLabel" :icon="localConfirm.acceptIcon" :severity="localConfirm.danger ? 'danger' : 'success'" :loading="localConfirmBusy" @click="runLocalConfirm" /></div></div></template>
    </Dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import { useRouter } from "vue-router";
import axios from "axios";
import { backendUrl } from "@/services/backendUrl";
import Button from "primevue/button";
import Column from "primevue/column";
import DataTable from "primevue/datatable";
import DatePicker from "primevue/datepicker";
import Dialog from "primevue/dialog";
import InputNumber from "primevue/inputnumber";
import InputText from "primevue/inputtext";
import Menu from "primevue/menu";
import Message from "primevue/message";
import Select from "primevue/select";
import Tag from "primevue/tag";
import Textarea from "primevue/textarea";
import Toolbar from "primevue/toolbar";
import { useToast } from "primevue/usetoast";
import GenericDataTable from "@/components/shared/GenericDataTable.vue";
import ProductLookup from "@/components/shared/ProductLookup.vue";
import SupplierLookup from "@/components/shared/SupplierLookup.vue";
import { useSecurityStore } from "@/stores/securityStore";
import { useAuthStore } from "@/stores/authStore";
import { PERM } from "@/services/Frm_Main/permissions";
import { isDraftOrder, orderLineError, orderLineErrors, orderAccess, orderEditable, orderMenuActions, orderStateLabel, orderStateSeverity, orderTotals, orderLineNet, ORDER_STATES } from "@/services/Compras/purchaseOrders";

const router = useRouter();
const toast = useToast();
const securityStore = useSecurityStore();
const authStore = useAuthStore();
// Mismas reglas que el servidor: leer = acceso a Pedidos; escribir y confirmar/anular exigen además su permiso.
const access = computed(() => orderAccess(code => securityStore.hasPermission(code), { nav: PERM.PURCHASE_NAV_ORDERS, edit: PERM.PURCHASE_ORDER_EDIT, state: PERM.PURCHASE_ORDER_STATE }));
const canEdit = computed(() => access.value.write);
const canChangeState = computed(() => access.value.state);

// El servidor identifica al usuario por la sesión del portal: todas las llamadas de pedidos la envían.
const portalConfig = () => authStore.portalRequestConfig();
const tableRef = ref<any>(null);
const rowMenu = ref<any>(null);
const selected = ref<any>(null);
const selectedState = ref<string | null>(null);
const tableLoadError = ref(false);
const states = ORDER_STATES;
const isDraft = isDraftOrder;
const stateLabel = orderStateLabel;
const stateSeverity = orderStateSeverity;
const lineNet = orderLineNet;

// ---- diálogo de confirmación propio (con la línea verde antes de los botones) ----
const localConfirmVisible = ref(false);
const localConfirmBusy = ref(false);
const localConfirm = ref<{ header: string; message: string; acceptLabel: string; acceptIcon: string; danger: boolean; action: (() => Promise<void>) | null }>({
  header: '', message: '', acceptLabel: 'Aceptar', acceptIcon: 'pi pi-check', danger: false, action: null,
});
function askLocalConfirm(options: { header: string; message: string; acceptLabel: string; acceptIcon?: string; danger?: boolean; action: () => Promise<void> }) {
  localConfirm.value = { acceptIcon: 'pi pi-check', danger: false, ...options };
  localConfirmBusy.value = false;
  localConfirmVisible.value = true;
}
async function runLocalConfirm() {
  const action = localConfirm.value.action;
  if (!action) { localConfirmVisible.value = false; return; }
  localConfirmBusy.value = true;
  try { await action(); } finally { localConfirmBusy.value = false; localConfirmVisible.value = false; }
}

// ---- formato ----
const currency = (value?: number | null) => new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' }).format(Number(value) || 0);
const quantity = (value?: number | null) => new Intl.NumberFormat('de-DE', { maximumFractionDigits: 3 }).format(Number(value) || 0);
const pad = (value: number) => String(value).padStart(2, '0');
const parseServerDate = (value: any): Date | null => {
  if (value == null || value === '') return null;
  const d = typeof value === 'number' ? new Date(value) : new Date(String(value));
  return Number.isNaN(d.getTime()) ? null : d;
};
const formatDate = (value?: any) => { const d = parseServerDate(value); return d ? `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}` : '-'; };
const formatDay = (value?: any) => { const d = parseServerDate(value); return d ? `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}` : '-'; };
const isoDay = (d: Date | null) => d ? `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` : null;

const refresh = () => { selected.value = null; tableLoadError.value = false; tableRef.value?.refresh(); };

// ---- diálogo del pedido (alta, edición de borrador y consulta) ----
const dialogVisible = ref(false);
const dialogLoading = ref(false);
const saving = ref(false);
const newLine = () => ({ productId: null as number | null, productLabel: '', description: '', quantity: 1, priceUnit: 0, tax: 0, uomId: null as number | null, received: 0 });
const emptyForm = () => ({
  pkid: null as number | null, code: '', state: 'Borrador / Draft', entityId: null as number | null, entityName: '', salesTarifaId: null as number | null,
  date: new Date() as Date | null, createDate: null as any, deliveryDate: null as Date | null, deliveryDateRaw: null as any,
  reference: '', notes: '', creatorName: '', lines: [newLine()] as any[],
});
const form = ref<any>(emptyForm());
const selectedSupplier = ref<any>(null);
const editable = computed(() => orderEditable(!!form.value.pkid, form.value.state, access.value));
const dialogTitle = computed(() => form.value.pkid ? `Pedido ${form.value.code}` : 'Nuevo pedido a proveedor');
const supplierLabel = computed(() => selectedSupplier.value ? `${selectedSupplier.value.code ? `${selectedSupplier.value.code} — ` : ''}${selectedSupplier.value.name}` : form.value.entityName || '');
const totals = computed(() => orderTotals(form.value.lines));
// Errores junto a cada línea: la cantidad escrita mal se ve al momento; el resto (producto, vacío) tras intentar guardar.
const attempted = ref(false);
const lineErrorOf = (line: any) => orderLineError(line, attempted.value);

const selectSupplier = (supplier: any) => { selectedSupplier.value = supplier; };
const addLine = () => form.value.lines.push(newLine());
const removeLine = (index: number) => form.value.lines.splice(index, 1);
const selectProduct = (line: any, product: any) => {
  line.productId = product.pkid; line.productLabel = `${product.code} — ${product.description}`; line.description = product.description || '';
  line.uomId = product.uomId ?? null; line.priceUnit = Number(product.costPrice ?? 0); line.tax = Number(product.purchaseTaxValue ?? product.taxValue ?? 0);
};
const clearProduct = (line: any) => Object.assign(line, newLine());

const loadDefaultTarifa = async () => {
  try { form.value.salesTarifaId = (await axios.get(backendUrl('/WebLoadSalesQuoteCatalog'))).data?.defaultTarifaId ?? null; } catch { form.value.salesTarifaId = null; }
};
const openNew = async () => {
  form.value = emptyForm(); attempted.value = false; selectedSupplier.value = null; dialogLoading.value = false; dialogVisible.value = true;
  await loadDefaultTarifa();
};
const openOrder = async (item: any) => {
  if (!item?.pkid) return;
  dialogVisible.value = true; dialogLoading.value = true; selectedSupplier.value = null; attempted.value = false;
  try {
    const { data } = await axios.get(backendUrl(`/WebGetPurchasesOrder/${item.pkid}`), portalConfig());
    const day = parseServerDate(data.deliveryDate);
    form.value = {
      ...emptyForm(), pkid: data.pkid, code: data.code, state: data.state, entityId: data.entityId, entityName: data.entityName, salesTarifaId: data.salesTarifaId,
      date: parseServerDate(data.createDate), createDate: data.createDate, deliveryDate: day, deliveryDateRaw: data.deliveryDate,
      reference: data.reference || '', notes: data.notes || '', creatorName: data.creatorName || '',
      lines: (data.lines || []).map((l: any) => ({ productId: l.productId, productLabel: l.productCode ? `${l.productCode} — ${l.description}` : l.description, description: l.description, quantity: Number(l.quantity), priceUnit: Number(l.priceUnit), tax: Number(l.tax), uomId: l.uomId, received: Number(l.received || 0) })),
    };
  } catch (e: any) {
    dialogVisible.value = false;
    toast.add({ severity: 'error', summary: 'No se pudo abrir el pedido', detail: e.response?.data || 'Inténtalo de nuevo.', life: 5000 });
  } finally { dialogLoading.value = false; }
};

const validate = (): string | null => {
  attempted.value = true;
  if (!form.value.entityId) return 'Selecciona el proveedor del pedido.';
  if (!form.value.lines.length) return 'Añade al menos una línea.';
  const errors = orderLineErrors(form.value.lines, true);
  const first = errors.findIndex(e => e);
  if (first >= 0) return `Línea ${first + 1}: ${errors[first]} No se ha guardado nada.`;
  if (!form.value.salesTarifaId) return 'Configura una tarifa por defecto en Ventas → Lista de precios.';
  return null;
};

/** Guarda el borrador (alta o edición). Devuelve el id guardado o null si falla. Con close=true cierra el diálogo. */
const persist = async (): Promise<number | null> => {
  const problem = validate();
  if (problem) { toast.add({ severity: 'warn', summary: 'Revisa el pedido', detail: problem, life: 4500 }); return null; }
  const f = form.value;
  const payload = {
    userId: authStore.user?.pkid ?? null, entityId: f.entityId, salesTarifaId: f.salesTarifaId, dateCreate: (f.date || new Date()).toISOString(),
    deliveryDate: isoDay(f.deliveryDate), reference: f.reference, notes: f.notes,
    lines: f.lines.map((l: any) => ({ productId: l.productId, uomId: l.uomId, description: l.description, quantity: l.quantity, priceUnit: l.priceUnit, tax: l.tax })),
  };
  try {
    if (f.pkid) { await axios.put(backendUrl(`/WebUpdatePurchasesOrder/${f.pkid}`), payload, portalConfig()); return f.pkid; }
    const { data } = await axios.post(backendUrl('/WebCreatePurchasesOrder'), payload, portalConfig());
    f.pkid = data.pkid; f.code = data.code;
    return data.pkid;
  } catch (e: any) {
    toast.add({ severity: 'error', summary: 'No se pudo guardar el pedido', detail: e.response?.data || 'Revisa los datos introducidos.', life: 5000 });
    return null;
  }
};
const saveOrder = async (_confirm: boolean) => {
  if (saving.value) return;
  saving.value = true;
  try {
    const id = await persist();
    if (id == null) return;
    toast.add({ severity: 'success', summary: 'Pedido guardado', detail: `${form.value.code} se ha guardado como borrador.`, life: 3500 });
    dialogVisible.value = false; refresh();
  } finally { saving.value = false; }
};
const confirmMessage = 'El pedido quedará confirmado y no podrá editarse. La confirmación no genera movimientos de almacén.';
const confirmById = async (id: number) => {
  try {
    const { data } = await axios.post(backendUrl(`/WebConfirmPurchasesOrder/${id}`), {}, portalConfig());
    toast.add({ severity: 'success', summary: 'Pedido confirmado', detail: `${data.code} está confirmado.`, life: 3500 });
    dialogVisible.value = false; refresh();
  } catch (e: any) {
    toast.add({ severity: 'error', summary: 'No se pudo confirmar', detail: e.response?.data || 'Inténtalo de nuevo.', life: 5000 });
  }
};
const confirmFromDialog = () => {
  // Si hay un error se avisa antes de pedir confirmación y no se envía nada.
  const problem = validate();
  if (problem) { toast.add({ severity: 'warn', summary: 'Revisa el pedido', detail: problem, life: 4500 }); return; }
  askConfirmOrder();
};
const askConfirmOrder = () => askLocalConfirm({
  header: 'Confirmar pedido', message: confirmMessage, acceptLabel: 'Guardar y confirmar', acceptIcon: 'pi pi-check-circle',
  action: async () => { saving.value = true; try { const id = await persist(); if (id != null) await confirmById(id); } finally { saving.value = false; } },
});
const confirmRow = (item: any) => askLocalConfirm({
  header: 'Confirmar pedido', message: confirmMessage, acceptLabel: 'Confirmar pedido', acceptIcon: 'pi pi-check-circle',
  action: async () => { await confirmById(item.pkid); },
});
const cancelRow = (item: any) => askLocalConfirm({
  header: 'Anular pedido', message: 'El pedido quedará anulado y no podrá recuperarse. Solo es posible si no tiene recepciones registradas.', acceptLabel: 'Anular pedido', acceptIcon: 'pi pi-ban', danger: true,
  action: async () => {
    try {
      await axios.post(backendUrl(`/WebCancelPurchasesOrder/${item.pkid}`), {}, portalConfig());
      toast.add({ severity: 'success', summary: 'Pedido anulado', detail: `${item.code} ha quedado anulado.`, life: 3500 });
      refresh();
    } catch (e: any) {
      toast.add({ severity: 'error', summary: 'No se pudo anular', detail: e.response?.data || 'Inténtalo de nuevo.', life: 5000 });
    }
  },
});

// ---- menú "..." de la fila ----
const menuItems = computed(() => {
  const item = selected.value;
  if (!item) return [];
  const definitions: Record<string, any> = {
    open: { label: 'Abrir pedido', icon: 'pi pi-eye', command: () => openOrder(item) },
    edit: { label: 'Editar pedido', icon: 'pi pi-pencil', command: () => openOrder(item) },
    confirm: { label: 'Confirmar pedido', icon: 'pi pi-check-circle', command: () => confirmRow(item) },
    cancel: { label: 'Anular pedido', icon: 'pi pi-ban', command: () => cancelRow(item) },
  };
  const actions = orderMenuActions(item.state, access.value);
  const groups: any[][] = [[definitions[actions[0]]], ...actions.slice(1).map(action => [definitions[action]])].filter(group => group[0]);
  return groups.flatMap((group, index) => index ? [{ separator: true }, ...group] : group);
});
const openMenu = (event: Event, item: any) => { selected.value = item; rowMenu.value?.toggle(event); };
</script>

<style scoped>
.delivery-page { width: 100%; padding: 18px 16px 94px; color: #243044; background: linear-gradient(180deg,#fdf8f4 0%,#fff 32%); }
.page-header { position: relative; isolation: isolate; overflow: hidden; display: flex; align-items: center; justify-content: space-between; gap: 24px; padding: 15px 20px; border: 1px solid #f0ddc8; border-radius: 15px; background: #fff; box-shadow: 0 6px 18px rgba(31, 41, 55, 0.055); margin-bottom: 14px; }
.page-header::after { content: ""; position: absolute; z-index: 0; width: 300px; height: 300px; right: 20px; top: 50%; transform: translateY(-50%); background: url("/logos/logo512.png") center/contain no-repeat; filter: grayscale(1); opacity: 0.075; pointer-events: none; }
.page-header > * { position: relative; z-index: 1; }
.page-heading { display: flex; align-items: center; gap: 14px; }
.page-icon { display: grid; width: 48px; height: 48px; place-items: center; border-radius: 12px; color: #fff; background: linear-gradient(135deg, #e8a25c, #c96a1e); box-shadow: 0 7px 16px rgba(201, 106, 30, 0.22); }
.page-icon i { font-size: 1.25rem; }
.breadcrumb { color: #8a93a2; font-size: 0.82rem; font-weight: 650; }
.page-heading h1 { margin: 3px 0 0; color: #202939; font-size: 1.45rem; }
.page-heading p { margin: 2px 0 0; color: #778192; font-size: 0.85rem; }
.header-actions { display: flex; gap: 4px; }
.list-card { border: 1px solid #dfe4ea; border-radius: 14px; background: #fff; box-shadow: 0 5px 18px rgba(30, 41, 59, 0.055); overflow: hidden; }
.list-toolbar { padding: 12px 16px; border: 0; border-bottom: 1px solid #e8ecf0; border-radius: 0; }
.workspace-heading { display: flex; flex-direction: column; gap: 3px; }
.workspace-heading span { color: #344054; font-size: 1rem; font-weight: 800; }
.workspace-heading small { color: #7d8797; font-size: 0.84rem; }
.toolbar-actions { display: flex; align-items: center; gap: 0.8rem; }
.delivery-table { min-height: 480px; }
.delivery-filters { display: flex; align-items: center; gap: 0.55rem; }
.state-filter { width: 220px; }
.invoice-filter { width: 230px; }
.delivery-code { display: inline-flex; align-items: center; gap: 0.4rem; white-space: nowrap; }
.orders-cell { display: inline-flex; align-items: center; gap: 0.3rem; max-width: 100%; font-size: 0.78rem; }
.invoice-code-tag { font-size: 0.72rem !important; }
.draft-code { display: inline-block; padding: 0.25rem 0.5rem; border-radius: 5px; background: #fff3cd; color: #8a5a00; font-weight: 700; border: 1px solid #ffe08a; }
.notes-indicator { color: #7b8f22; font-size: 0.95rem; }
.table-error { margin: 10px 12px 0; }
.loading { display: flex; align-items: center; justify-content: center; gap: 0.55rem; padding: 2rem; color: #687386; }
.delivery-form { display: flex; flex-direction: column; gap: 1rem; }
.document-summary { display: grid; grid-template-columns: 1.4fr 1.2fr 0.8fr 0.8fr; gap: 0.8rem; padding: 1rem; background: #fffaf5; border: 1px solid #f0ddc8; border-radius: 10px; }
.document-summary small, .document-summary strong { display: block; }
.document-summary small { margin-bottom: 0.3rem; color: #7b8492; }
.document-summary strong { color: #303b32; }
.manual-detail { display: grid; grid-template-columns: 1fr 1fr; gap: 0.85rem; padding: 1rem; background: #fffdf8; border: 1px solid #f0ddc8; border-left: 4px solid #dc7c22; border-radius: 8px; }
.manual-detail small, .manual-detail strong { display: block; }
.manual-detail small { margin-bottom: 0.3rem; color: #7b8492; }
.manual-detail strong { color: #303b32; }
.manual-observations { grid-column: 1 / -1; }
.manual-observations p { margin: 0.2rem 0 0; color: #4b5563; white-space: pre-wrap; line-height: 1.5; }
.detail-lines { flex: 1 1 auto; min-height: 220px; overflow: hidden; border: 1px solid #e5e7eb; border-radius: 8px; }
.lines-toolbar { display: flex; justify-content: flex-end; margin-bottom: 0.5rem; }
.totals { display: flex; justify-content: flex-end; gap: 1.2rem; align-items: center; }
.totals span { color: #687386; }
.totals b { margin-left: 0.3rem; color: #26312a; }
.grand-total { padding: 0.6rem 0.8rem; border-radius: 8px; background: #fdf0e3; font-size: 1.05rem; }
.dialog-footer { width: 100%; }
.dialog-footer-separator { width: 100%; min-height: 1px; margin: 0 0 0.75rem; border-top: 1px solid var(--surface-300); }
.dialog-actions { display: flex; justify-content: flex-end; gap: 0.5rem; width: 100%; }
.fixed-observations { height: 82px !important; min-height: 82px !important; max-height: 82px !important; resize: none !important; overflow-y: auto !important; }
.local-confirm-body { display: flex; align-items: flex-start; gap: 0.8rem; }
.local-confirm-body i { font-size: 1.6rem; color: #c96a1e; margin-top: 0.15rem; }
.local-confirm-body p { margin: 0; line-height: 1.5; }
.line-error { display:block; margin-top:.2rem; color:#c0392b; font-size:.76rem; text-align:right; }
.order-hint { color:#7d8797; font-size:.84rem; }
:deep(.p-datatable-mask){background:rgba(255,255,255,.92);backdrop-filter:blur(2px)}
</style>
