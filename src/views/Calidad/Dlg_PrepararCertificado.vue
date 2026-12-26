<template>
  <Dialog v-model:visible="visible" modal class="kiwik-dialog" :header="editing ? `${editing.code}, ${rev(editing.number)}` : 'Preparar un certificado propio'" :style="{ width: 'min(1080px, 96vw)' }" :draggable="false" :closable="!saving">
    <form id="pc-form" class="pc" novalidate @submit.prevent="save">
      <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
      <div class="pc-grid">
        <FloatLabel v-if="!editing" variant="on"><SelArticulo v-model="product" inputId="pc-product" /><label for="pc-product">Artículo *</label></FloatLabel>
        <FloatLabel v-if="!editing" variant="on"><Select v-model="typeId" inputId="pc-type" :options="types" optionLabel="label" optionValue="id" :disabled="!product" :loading="loadingTypes" fluid emptyMessage="No hay ningún tipo que emita la empresa" /><label for="pc-type">Tipo de certificado *</label></FloatLabel>
        <FloatLabel variant="on"><AutoComplete v-model="customer" inputId="pc-customer" :suggestions="customers" optionLabel="name" forceSelection dropdown :delay="250" fluid @complete="searchCustomers" /><label for="pc-customer">Cliente</label></FloatLabel>
        <FloatLabel variant="on"><AutoComplete v-model="salesOrder" inputId="pc-sales" :suggestions="salesOrders" optionLabel="code" forceSelection dropdown :delay="250" fluid @complete="searchOrders" @optionSelect="customer = { id: $event.value.customerId, name: $event.value.customer }"><template #option="{ option }"><span><b>{{ option.code }}</b> <small class="muted">{{ option.customer }}</small></span></template></AutoComplete><label for="pc-sales">Pedido de cliente</label></FloatLabel>
        <FloatLabel variant="on"><DatePicker v-model="date" inputId="pc-date" dateFormat="dd/mm/yy" showIcon iconDisplay="input" fluid /><label for="pc-date">Fecha del certificado *</label></FloatLabel>
        <FloatLabel variant="on" class="wide"><Textarea id="pc-notes" v-model="notes" rows="1" autoResize :maxlength="1000" fluid /><label for="pc-notes">Notas para el certificado</label></FloatLabel>
      </div>
      <Message v-if="type && !type.template" severity="warn" :closable="false" icon="pi pi-exclamation-triangle">«{{ type.name }}» no tiene plantilla vigente. Puedes preparar el borrador, pero no se podrá validar hasta que la tenga.</Message>
      <section v-if="typeId" class="pc-units">
        <header><h3>Unidades que ampara</h3><span v-if="type" class="muted">{{ GROUPING[type.grouping] }}</span><b class="pc-count" aria-live="polite">{{ picked.length ? `${picked.length === 1 ? "1 elegida" : `${picked.length} elegidas`}` : "Ninguna elegida" }}</b></header>
        <div class="pc-filters">
          <Select v-model="orderFilter" :options="orderOptions" optionLabel="label" optionValue="value" filter aria-label="Orden" />
          <IconField><InputIcon class="pi pi-search" /><InputText v-model="search" placeholder="Buscar una serie o lote" aria-label="Buscar una serie o lote" /></IconField>
          <Button v-if="type?.grouping !== 'UNIT'" label="Elegir las que se ven" size="small" text type="button" :disabled="!free.length" @click="free.forEach((r) => pick(r.id, true))" />
          <Button label="Quitar todas" size="small" text severity="secondary" type="button" :disabled="!picked.length" @click="picked.forEach((r) => (r.on = false))" />
        </div>
        <Message v-if="clashes.length" severity="warn" :closable="false" icon="pi pi-clone" class="mb-3"><b>Estas unidades también están en otro certificado sin validar.</b><ul class="pc-clash"><li v-for="c in clashes" :key="c">{{ c }}</li></ul>Puedes guardarlo, pero solo se validarán los que quepan en lo que queda.</Message>
        <Skeleton v-if="loadingUnits" height="14rem" />
        <p v-else-if="!units.length" class="muted">Este artículo no tiene órdenes confirmadas ni terminadas.</p>
        <div v-else class="pc-shell">
          <GenericDataTable :localRows="shown" :showPaginator="shown.length > 50" :pageSize="50">
            <Column header="" style="width: 3.2rem"><template #body="{ data }"><Checkbox :modelValue="!!data.on" binary :disabled="!!data.taken" :aria-label="`Elegir ${data.name}`" @update:modelValue="pick(String(data.id), $event)" /></template></Column>
            <Column field="name" header="Serie o lote" sortable style="min-width: 13rem"><template #body="{ data }"><b>{{ data.name }}</b></template></Column>
            <Column field="order" header="Orden" sortable style="min-width: 11rem"><template #body="{ data }">{{ data.order }}<small class="muted">{{ data.route }}</small></template></Column>
            <Column field="salesOrder" header="Pedido" sortable style="min-width: 11rem"><template #body="{ data }">{{ data.salesOrder ?? "—" }}<small v-if="data.customer" class="muted">{{ data.customer }}</small></template></Column>
            <Column v-if="!serial" field="quantity" header="Por certificar" sortable style="min-width: 9rem"><template #body="{ data }"><b>{{ amount(data.quantity as number) }}</b> de {{ amount(data.total as number) }}</template></Column>
            <Column field="wanted" header="Cantidad" style="width: 9rem"><template #body="{ data }"><template v-if="data.serialId">1</template><InputNumber v-else :modelValue="Number(data.wanted)" :min="0" :max="Number(data.quantity)" :maxFractionDigits="6" locale="es-ES" size="small" fluid :disabled="!data.on" :aria-label="`Cantidad de ${data.name}`" @update:modelValue="quantity(String(data.id), $event)" /></template></Column>
            <Column field="situation" header="Situación" sortable style="min-width: 11rem"><template #body="{ data }"><Tag :value="data.situation" :severity="data.taken ? 'secondary' : data.made ? 'success' : 'info'" /><small v-if="(data.drafts as OwnDraft[]).length" class="pc-draft">Sin validar en {{ draftsText(data.drafts as OwnDraft[]) }}</small></template></Column>
          </GenericDataTable>
        </div>
      </section>
    </form>
    <template #footer><div class="dialog-footer"><div class="kiwik-separator"></div><div><Button label="Cancelar" severity="secondary" text :disabled="saving" @click="visible = false" /><Button :label="editing ? 'Guardar' : 'Crear borrador'" icon="pi pi-check" type="submit" form="pc-form" :loading="saving" /></div></div></template>
  </Dialog>
</template>

<script setup lang="ts">
import { computed, provide, ref, watch } from "vue";
import AutoComplete from "primevue/autocomplete";
import Button from "primevue/button";
import Checkbox from "primevue/checkbox";
import Column from "primevue/column";
import DatePicker from "primevue/datepicker";
import Dialog from "primevue/dialog";
import FloatLabel from "primevue/floatlabel";
import IconField from "primevue/iconfield";
import InputIcon from "primevue/inputicon";
import InputNumber from "primevue/inputnumber";
import InputText from "primevue/inputtext";
import Message from "primevue/message";
import Select from "primevue/select";
import Skeleton from "primevue/skeleton";
import Tag from "primevue/tag";
import Textarea from "primevue/textarea";
import GenericDataTable from "@/components/shared/GenericDataTable.vue";
import { certificateMessage, GROUPING } from "@/services/Calidad/certificatesApi";
import { amount } from "@/services/Calidad/certificateRecordsApi";
import { draftsText, ownApi, type OwnDetail, type OwnDraft, type OwnInput, type OwnOrder, type OwnRevision, type OwnType, type OwnUnit } from "@/services/Calidad/ownCertificatesApi";
import { isoDay } from "@/services/Calidad/qualityControlsApi";
import { certificateTemplatesApi, rev, SHEETS_API, type ProductOption } from "@/services/Fabricacion/technicalSheetsApi";
import SelArticulo from "@/views/Fabricacion/Sel_ArticuloFicha.vue";

/** Borrador de un certificado propio: a quién, de qué fecha y qué unidades exactas ampara. Lo demás sale de lo que está registrado. */
type Row = OwnUnit & { id: string; on: boolean; wanted: number; name: string; order: string; orderId: number; route: string | null; customer: string | null; salesOrder: string | null; situation: string };
type Start = { product?: ProductOption; productId?: number; typeId?: number; orderId?: number };
const emit = defineEmits<{ saved: [detail: OwnDetail, created: boolean] }>();
provide(SHEETS_API, certificateTemplatesApi);
const visible = ref(false);
const saving = ref(false);
const error = ref("");
const editing = ref<OwnRevision>();
const product = ref<ProductOption | null>(null);
const typeId = ref<number | null>(null);
const types = ref<(OwnType & { label: string })[]>([]);
const type = computed(() => types.value.find((t) => t.id === typeId.value));
const customer = ref<{ id: number; name: string } | null>(null);
const salesOrder = ref<{ id: number; code: string; customerId?: number; customer?: string } | null>(null);
const customers = ref<{ id: number; name: string }[]>([]);
const salesOrders = ref<{ id: number; code: string; customerId: number; customer: string }[]>([]);
const date = ref<Date | null>(new Date());
const notes = ref("");
const found = ref<OwnOrder[]>([]);
const units = ref<Row[]>([]);
const loadingTypes = ref(false);
const loadingUnits = ref(false);
const orderFilter = ref(0);
const search = ref("");
const picked = computed(() => units.value.filter((r) => r.on));
const plain = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const shown = computed(() => units.value.filter((r) => (!orderFilter.value || r.orderId === orderFilter.value) && plain(`${r.name} ${r.order}`).includes(plain(search.value.trim()))));
const free = computed(() => shown.value.filter((r) => !r.taken && !r.on));
const serial = computed(() => units.value.length > 0 && units.value.every((r) => r.serialId));
/** Elegidas que no alcanzan para este certificado y los que ya las piden sin validar. */
const clashes = computed(() => picked.value.filter((r) => r.drafts.length && (r.serialId || r.wanted + r.drafts.reduce((s, d) => s + Number(d.quantity), 0) > r.quantity))
  .map((r) => (r.serialId ? `${r.name}: ${draftsText(r.drafts)}` : `${r.order}, ${r.name.toLowerCase()}: quedan ${amount(r.quantity)} por certificar, este pide ${amount(r.wanted)} y ya las piden ${draftsText(r.drafts)}.`)));
const orderOptions = computed(() => [{ value: 0, label: "Todas las órdenes" }, ...found.value.map((o) => ({ value: o.orderId, label: o.order }))]);
/** La tabla trabaja con copias de las filas: se cambia la original. */
function pick(id: string, on: boolean) {
  const row = units.value.find((r) => r.id === id);
  if (!row) return;
  if (on && type.value?.grouping === "UNIT") picked.value.forEach((r) => { r.on = false; });
  row.on = on;
  const from = found.value.find((o) => o.orderId === row.orderId);
  if (on && !customer.value && !salesOrder.value && from?.customerId) {
    customer.value = { id: from.customerId, name: from.customer ?? "" };
    if (from.salesOrderId) salesOrder.value = { id: from.salesOrderId, code: from.salesOrder ?? "" };
  }
}
function quantity(id: string, value: number | null) { const row = units.value.find((r) => r.id === id); if (row) row.wanted = Number(value ?? 0); }
const keyOf = (orderId: number, u: Pick<OwnUnit, "serialId" | "lotId">) => `${orderId}:${u.serialId ?? ""}:${u.lotId ?? ""}`;
let turn = 0;
async function loadTypes(wanted: number | null) {
  const mine = ++turn, id = product.value?.id ?? editing.value?.productId;
  types.value = [];
  if (!id) { typeId.value = null; return; }
  loadingTypes.value = true;
  try {
    const list = await ownApi.types(id);
    if (mine !== turn) return;
    types.value = list.map((t) => ({ ...t, label: t.required ? `${t.name} (exigido)` : t.name }));
    typeId.value = wanted && list.some((t) => t.id === wanted) ? wanted : list.length === 1 ? list[0]!.id : null;
  } catch (e) { if (mine === turn) error.value = certificateMessage(e); } finally { if (mine === turn) loadingTypes.value = false; }
}
let step = 0;
async function loadUnits(orderId?: number) {
  const mine = ++step, id = product.value?.id ?? editing.value?.productId;
  units.value = [];
  found.value = [];
  if (!id || !typeId.value) return;
  loadingUnits.value = true;
  try {
    const list = await ownApi.units(id, typeId.value, editing.value?.id ?? 0);
    if (mine !== step) return;
    const chosen = new Map((editing.value?.lines ?? []).map((l) => [keyOf(l.orderId, l), Number(l.quantity)]));
    found.value = list;
    units.value = list.flatMap((o) => o.units.map((u) => {
      const key = keyOf(o.orderId, u), before = chosen.get(key);
      return { ...u, id: key, on: before != null, wanted: before ?? Number(u.quantity), quantity: Math.max(Number(u.quantity), before ?? 0), name: u.serial ?? (u.lot ? `Lote ${u.lot}` : u.made ? "Sin lote" : "Por fabricar"), order: o.order, orderId: o.orderId, route: o.route, customer: o.customer, salesOrder: o.salesOrder,
        situation: u.taken ? `En ${u.taken}` : u.made ? "Fabricada" : "En fabricación" };
    }));
    const lost = [...chosen.keys()].filter((k) => !units.value.some((r) => r.id === k)).length;
    if (lost) error.value = lost === 1 ? "Una de las unidades que tenía ya no se puede amparar y se ha quitado." : `${lost} de las unidades que tenía ya no se pueden amparar y se han quitado.`;
    orderFilter.value = orderId && list.some((o) => o.orderId === orderId) ? orderId : 0;
  } catch (e) { if (mine === step) error.value = certificateMessage(e); } finally { if (mine === step) loadingUnits.value = false; }
}
let opening = false;
watch(() => product.value?.id, () => { if (!opening && visible.value && !editing.value) void loadTypes(null); });
watch(typeId, () => { if (!opening && visible.value) void loadUnits(); });
async function look(query: string) { try { return await ownApi.customers(query); } catch (e) { error.value = certificateMessage(e); return { customers: [], orders: [] }; } }
async function searchCustomers(e: { query: string }) { customers.value = (await look(e.query)).customers; }
async function searchOrders(e: { query: string }) { salesOrders.value = (await look(e.query)).orders; }

async function open(start: Start = {}) { await begin(undefined, start); }
async function edit(r: OwnRevision) { await begin(r, {}); }
async function begin(r: OwnRevision | undefined, start: Start) {
  opening = true;
  editing.value = r;
  error.value = "";
  search.value = "";
  units.value = [];
  found.value = [];
  typeId.value = null;
  product.value = r ? null : start.product ?? null;
  customer.value = r?.customerId ? { id: r.customerId, name: r.customer ?? "" } : null;
  salesOrder.value = r?.salesOrderId ? { id: r.salesOrderId, code: r.salesOrder ?? "" } : null;
  date.value = r?.date ? new Date(`${r.date.slice(0, 10)}T00:00:00`) : new Date();
  notes.value = r?.notes ?? "";
  visible.value = true;
  await loadTypes(r?.typeId ?? start.typeId ?? null);
  // Un tipo desactivado después de crear el borrador ya no se ofrece, pero el borrador sigue siendo suyo.
  if (r) typeId.value = r.typeId;
  await loadUnits(start.orderId);
  opening = false;
}
async function save() {
  if (!editing.value && (!product.value || !typeId.value)) { error.value = "Elige el artículo y el tipo de certificado."; return; }
  if (!date.value) { error.value = "Indica la fecha del certificado."; return; }
  if (!picked.value.length) { error.value = "Elige qué unidades ampara."; return; }
  if (picked.value.some((r) => !r.serialId && !(r.wanted > 0))) { error.value = "Indica la cantidad de cada lote elegido."; return; }
  const input: OwnInput = { customerId: customer.value?.id ?? null, salesOrderId: salesOrder.value?.id ?? null, date: isoDay(date.value), notes: notes.value.trim() || null, lines: picked.value.map((r) => ({ orderId: r.orderId, serialId: r.serialId, lotId: r.lotId, quantity: r.serialId ? 1 : r.wanted })) };
  saving.value = true;
  error.value = "";
  try {
    const saved = editing.value ? await ownApi.save(editing.value.revisionId, { ...input, version: editing.value.version }) : await ownApi.create({ ...input, productId: product.value!.id, typeId: typeId.value! });
    visible.value = false;
    emit("saved", saved, !editing.value);
  } catch (e) { error.value = certificateMessage(e); } finally { saving.value = false; }
}
defineExpose({ open, edit });
</script>

<style scoped>
.pc { display: grid; gap: 1.1rem; min-width: 0; }
.pc-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1.1rem 1rem; padding-top: 0.35rem; }
.pc-units { min-width: 0; }
.pc-units header { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0.3rem 0.9rem; margin-bottom: 0.7rem; }
.pc-units h3 { margin: 0; font-size: 1.05rem; }
.pc-count { margin-left: auto; }
.pc-clash { margin: 0.3rem 0; padding-left: 1.2rem; }
.pc-draft { color: var(--p-orange-700); }
.pc-filters { display: flex; flex-wrap: wrap; align-items: center; gap: 0.6rem; margin-bottom: 0.7rem; }
.pc-shell { height: clamp(240px, 42vh, 420px); }
.muted { color: var(--p-text-muted-color); }
.pc-shell small { display: block; }
@media (max-width: 640px) { .pc-grid { grid-template-columns: minmax(0, 1fr); } }
</style>
