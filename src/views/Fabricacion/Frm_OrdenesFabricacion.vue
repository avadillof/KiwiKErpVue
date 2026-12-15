<template>
  <main class="order-page">
    <Toast />
    <ConfirmDialog />
    <header class="page-toolbar">
      <div class="toolbar-title">
        <span class="toolbar-icon"><i class="pi pi-wrench"></i></span>
        <div>
          <span class="breadcrumb">KiwiKERP / Fabricación</span>
          <h1>Órdenes de fabricación</h1>
          <p>Fabricación para stock: confirma la orden y se congelan la lista de materiales y la ruta vigentes.</p>
        </div>
      </div>
      <div class="toolbar-actions">
        <Button label="Fabricación" icon="pi pi-arrow-left" text severity="secondary" @click="router.push({ name: 'Fabricacion' })" />
      </div>
    </header>

    <section class="data-panel">
      <Toolbar class="maintenance-toolbar">
        <template #start>
          <div class="workspace-heading">
            <span>Órdenes de fabricación</span>
            <small>Borrador → Confirmada. Al confirmar se crean las órdenes de trabajo (una por operación); no se mueve el almacén.</small>
          </div>
        </template>
        <template #end>
          <Button class="new-document" label="Nueva orden manual" icon="pi pi-plus" size="small" @click="openNew" />
        </template>
      </Toolbar>
      <div class="table-shell">
        <GenericDataTable ref="table" endpoint="WebGetManufacturingOrders" :requestConfig="auth.portalRequestConfig" :params="tableParams"
          selectionMode="single" v-model:selection="selected" :showPaginator="true" :filterable="true" :showActions="true"
          :pageSize="10" :pageSizeOptions="[10, 25, 50]" @row-select="onRowSelect" @load-error="onLoadError">
          <template #panelOptions>
            <Select v-model="statusFilter" :options="statusFilterOptions" optionLabel="label" optionValue="value" placeholder="Todos los estados" class="order-filter" />
          </template>
          <template #headerActions>
            <Button icon="pi pi-refresh" text rounded title="Refrescar" @click="refresh(false)" />
          </template>
          <Column field="code" header="Orden" sortable style="width: 130px"><template #body="{ data }"><span class="code-pill">{{ data.code }}</span></template></Column>
          <Column field="productCode" header="Artículo" sortable style="min-width: 240px">
            <template #body="{ data }"><strong>{{ data.productCode }}</strong><small v-if="data.productDescription" class="muted"> · {{ data.productDescription }}</small></template>
          </Column>
          <Column header="Origen" style="width: 150px"><template #body="{ data }"><small class="muted">{{ data.parentCode ? "Hija de " + data.parentCode : data.origin === "SALES" ? "Pedido de cliente" : "Stock" }}</small></template></Column>
          <Column field="quantity" header="Cantidad" sortable style="width: 120px" bodyClass="text-right"><template #body="{ data }">{{ formatQuantity(data.quantity) }}</template></Column>
          <Column field="targetDate" header="Fecha objetivo" sortable style="width: 140px"><template #body="{ data }">{{ formatDate(data.targetDate) }}</template></Column>
          <Column field="priority" header="Prioridad" sortable style="width: 110px" bodyClass="text-right" />
          <Column field="destination" header="Destino" style="min-width: 150px" />
          <Column header="Revisiones" style="width: 160px">
            <template #body="{ data }"><small v-if="data.bomRevision" class="muted">Lista {{ data.bomRevision }} · Ruta {{ data.processRevision }}</small><small v-else class="muted">Sin fijar</small></template>
          </Column>
          <Column field="status" header="Estado" sortable style="width: 120px">
            <template #body="{ data }"><span :class="['status-tag', data.status === 'DRAFT' ? 'is-draft' : 'is-confirmed']">{{ ORDER_STATUS_LABELS[data.status] ?? data.status }}</span></template>
          </Column>
          <Column header="Acciones" style="width: 85px">
            <template #body="{ data }"><div class="row-actions"><Button icon="pi pi-ellipsis-v" text rounded title="Acciones de la orden" @click.stop="openRowMenu($event, data)" /></div></template>
          </Column>
        </GenericDataTable>
        <Menu ref="rowMenu" :model="rowMenuItems" popup />
      </div>
    </section>

    <Dialog v-model:visible="dialogVisible" modal :header="form.pkid ? `Orden ${form.code}` : 'Nueva orden manual'" :style="{ width: 'min(960px, 97vw)' }" :draggable="false" class="kiwik-dialog">
      <Tabs v-model:value="tab">
        <TabList>
          <Tab value="data">Datos</Tab>
          <Tab value="materials" :disabled="!isConfirmed">Materiales congelados</Tab>
          <Tab value="operations" :disabled="!isConfirmed">Operaciones y dependencias</Tab>
          <Tab value="release" :disabled="form.status !== 'CONFIRMED'">Reserva y liberación</Tab>
        </TabList>
        <TabPanels>
          <TabPanel value="data">
            <div v-if="!isConfirmed" class="dialog-intro"><i class="pi pi-info-circle"></i><p>El borrador se puede cambiar o borrar. Al confirmar se fijan la lista de materiales y la ruta activas, se crean las órdenes de trabajo y, por cada componente fabricable que el stock no cubra, una OF hija. Si falta una revisión activa la orden sigue en borrador y se te explica qué falta.</p></div>
            <div v-else class="dialog-intro is-ok"><i class="pi pi-lock"></i><p>Orden confirmada el {{ formatDateTime(form.confirmedAt) }} por {{ form.confirmedBy }}.<template v-if="form.parentCode"> Es hija de {{ form.parentCode }}.</template> Lista {{ form.bomRevision }} · Ruta {{ form.processCode }} rev. {{ form.processRevision }}. Ya no cambia aunque se publiquen revisiones nuevas.</p></div>
            <div v-if="form.outputAt" class="dialog-intro is-ok"><i class="pi pi-box"></i><p>Producto terminado: {{ formatQuantity(form.quantity) }} {{ form.productCode }} entraron en {{ form.destination }} el {{ formatDateTime(form.outputAt) }}.<template v-if="form.outputSerials"> Series generadas: {{ form.outputSerials }}.</template></p><Button v-if="form.outputSerials" icon="pi pi-print" label="Etiquetas" text size="small" @click="serialLabelVisible = true" /></div>
            <div class="order-form">
              <div class="wide-field">
                <FloatLabel variant="on"><Select id="ordProduct" v-model="form.productId" :options="productOptions" optionLabel="label" optionValue="pkid" filter showClear :loading="loadingProducts" :disabled="isConfirmed" class="w-full" @filter="onProductFilter" @show="loadProducts('')" /><label for="ordProduct">Artículo a fabricar *</label></FloatLabel>
                <small class="muted">Sólo artículos almacenables y de fabricación interna.</small>
              </div>
              <div>
                <FloatLabel variant="on"><InputNumber id="ordQty" v-model="form.quantity" :min="0" :minFractionDigits="0" :maxFractionDigits="6" locale="es-ES" :disabled="isConfirmed" class="w-full" :invalid="touched && !(form.quantity && form.quantity > 0)" /><label for="ordQty">Cantidad (unidad de stock) *</label></FloatLabel>
                <small class="muted">Con números de serie sólo se admiten piezas enteras.</small>
              </div>
              <FloatLabel variant="on"><DatePicker id="ordTarget" v-model="targetDate" dateFormat="dd/mm/yy" showIcon :minDate="today" :disabled="isConfirmed" class="w-full" /><label for="ordTarget">Fecha objetivo *</label></FloatLabel>
              <FloatLabel variant="on"><Select id="ordPriority" v-model="form.priority" :options="PRIORITY_OPTIONS" optionLabel="label" optionValue="value" :disabled="isConfirmed" class="w-full" /><label for="ordPriority">Prioridad interna</label></FloatLabel>
              <FloatLabel variant="on"><Select id="ordLocation" v-model="form.locationId" :options="locationOptions" optionLabel="label" optionValue="pkid" filter :disabled="isConfirmed" class="w-full" /><label for="ordLocation">Ubicación de destino *</label></FloatLabel>
              <FloatLabel variant="on"><InputText id="ordOrigin" :modelValue="ORDER_ORIGIN_LABELS[form.origin ?? 'STOCK']" disabled class="w-full" /><label for="ordOrigin">Origen</label></FloatLabel>
              <FloatLabel variant="on" class="wide-field"><Textarea id="ordNotes" v-model="form.notes" rows="3" maxlength="10000" autoResize :disabled="isConfirmed" class="w-full" /><label for="ordNotes">Observaciones</label></FloatLabel>
            </div>
          </TabPanel>
          <TabPanel value="materials">
            <DataTable :value="form.materials || []" size="small" dataKey="sequence">
              <template #empty><div class="empty-note">Sin materiales.</div></template>
              <Column field="sequence" header="Sec." style="width: 70px" />
              <Column header="Componente"><template #body="{ data }"><strong>{{ data.componentCode }}</strong><small v-if="data.componentDescription" class="muted"> · {{ data.componentDescription }}</small></template></Column>
              <Column header="Por unidad" style="width: 120px" bodyClass="text-right"><template #body="{ data }">{{ formatQuantity(data.unitQuantity) }}</template></Column>
              <Column header="Total orden" style="width: 120px" bodyClass="text-right"><template #body="{ data }"><strong>{{ formatQuantity(data.totalQuantity) }}</strong></template></Column>
              <Column field="uom" header="Unidad" style="width: 100px" />
              <Column header="Suministro" style="width: 190px"><template #body="{ data }">
                <span v-if="data.childCode" v-tooltip.top="data.supplyNote" class="code-pill">OF hija {{ data.childCode }}</span>
                <Tag v-else-if="data.supply === 'SHORT'" v-tooltip.top="data.supplyNote" severity="danger" value="Falta · no fabricable" />
                <Tag v-else-if="data.supply === 'STOCK'" v-tooltip.top="data.supplyNote" severity="success" value="Stock" />
                <Tag v-else-if="data.supply === 'NONE'" v-tooltip.top="data.supplyNote" severity="secondary" value="Sin stock propio" />
                <small v-else class="muted">—</small></template></Column>
              <Column header="Disponible en op." style="width: 130px"><template #body="{ data }">{{ data.availableSequence ?? "—" }}</template></Column>
              <Column header="Consumo en op." style="width: 130px"><template #body="{ data }">{{ data.consumeSequence ?? "—" }}</template></Column>
              <Column header="Consumido" style="width: 150px"><template #body="{ data }"><Tag v-if="data.consumedAt" severity="success" :value="formatDateTime(data.consumedAt)" /><small v-else class="muted">Pendiente</small></template></Column>
            </DataTable>
          </TabPanel>
          <TabPanel value="operations">
            <DataTable :value="form.operations || []" size="small" dataKey="sequence">
              <template #empty><div class="empty-note">Sin operaciones.</div></template>
              <Column field="sequence" header="Sec." style="width: 70px" />
              <Column header="Fase" style="min-width: 230px"><template #body="{ data }"><strong>{{ data.phaseCode }}</strong><small v-if="data.description || data.phase" class="muted"> · {{ data.description || data.phase }}</small></template></Column>
              <Column header="Centro" style="min-width: 130px"><template #body="{ data }">{{ data.workCenter || "Sin centro" }}</template></Column>
              <Column header="Prep." style="width: 80px" bodyClass="text-right"><template #body="{ data }">{{ formatQuantity(data.setupMinutes) }}</template></Column>
              <Column header="Unidad" style="width: 80px" bodyClass="text-right"><template #body="{ data }">{{ formatQuantity(data.unitMinutes) }}</template></Column>
              <Column header="Espera" style="width: 80px" bodyClass="text-right"><template #body="{ data }">{{ formatQuantity(data.waitMinutes) }}</template></Column>
              <Column header="Subcont." style="width: 90px" bodyClass="text-right"><template #body="{ data }">{{ formatQuantity(data.subcontractMinutes) }}</template></Column>
              <Column header="Operarios" style="width: 100px" bodyClass="text-right"><template #body="{ data }">{{ data.operators ?? 1 }}</template></Column>
              <Column header="Depende de" style="width: 120px"><template #body="{ data }">{{ data.predecessors?.length ? data.predecessors.join(", ") : "—" }}</template></Column>
              <Column header="Marcas" style="width: 130px"><template #body="{ data }"><Tag v-if="data.quality" value="Calidad" severity="info" /> <Tag v-if="data.finalOperation" value="Final" severity="success" /></template></Column>
            </DataTable>
          </TabPanel>
          <TabPanel value="release">
            <div v-if="releaseLoading" class="empty-note"><i class="pi pi-spin pi-spinner"></i> Consultando reservas…</div>
            <Message v-else-if="releaseError" severity="error" :closable="false">{{ releaseError }}</Message>
            <template v-else-if="releaseState && releaseStageMeta">
              <div class="release-head">
                <Tag :value="releaseStageMeta.label" :severity="releaseStageMeta.severity" />
                <span class="muted">{{ releaseStageMeta.hint }}</span>
              </div>
              <Message v-if="releaseState.released" severity="success" :closable="false" icon="pi pi-check-circle">Liberada el {{ formatDateTime(releaseState.releasedAt) }} por {{ releaseState.releasedBy }}.</Message>
              <Message v-if="releaseLost" severity="warn" :closable="false" icon="pi pi-exclamation-triangle">{{ releaseLost }}</Message>
              <Message v-if="!releaseState.releaseRequired" severity="info" :closable="false" icon="pi pi-info-circle">Esta OF se confirmó sin «Exigir liberación al taller»: sus fases se pueden iniciar sin liberarla. Puedes reservar material igualmente.</Message>
              <Message v-else-if="!releaseState.released" severity="warn" :closable="false" icon="pi pi-lock">Ninguna fase de esta OF se puede iniciar hasta liberarla. Una compra prevista o una OF hija sin terminar no habilitan la ejecución.</Message>
              <DataTable :value="releaseState.components" size="small" dataKey="productId">
                <template #empty><div class="empty-note">Esta OF no tiene material almacenable pendiente de consumir.</div></template>
                <Column header="Componente"><template #body="{ data }"><strong>{{ data.code }}</strong></template></Column>
                <Column header="Necesaria" style="width: 120px" bodyClass="text-right"><template #body="{ data }">{{ formatQuantity(data.needed) }}</template></Column>
                <Column header="Reservada para la OF" style="width: 160px" bodyClass="text-right"><template #body="{ data }">{{ formatQuantity(data.reserved) }}</template></Column>
                <Column header="Libre ahora" style="width: 120px" bodyClass="text-right"><template #body="{ data }">{{ formatQuantity(data.free) }}</template></Column>
                <Column header="Reservable ahora" style="width: 150px" bodyClass="text-right"><template #body="{ data }">{{ formatQuantity(data.canReserveNow) }}</template></Column>
                <Column header="Falta" style="width: 110px" bodyClass="text-right"><template #body="{ data }"><strong :class="{ 'release-missing': Number(data.missing) > 0 }">{{ formatQuantity(data.missing) }}</strong></template></Column>
              </DataTable>
              <small class="muted">Cantidades en la unidad de reserva (piezas en los artículos con número de serie). «Libre ahora» es físico menos todas las reservas; lo previsto de compras no cuenta.</small>
            </template>
          </TabPanel>
        </TabPanels>
      </Tabs>
      <template #footer>
        <div class="dialog-footer">
          <div class="kiwik-separator"></div>
          <div>
            <Button label="Cerrar" text severity="secondary" @click="dialogVisible = false" />
            <Button v-if="form.status === 'CONFIRMED' && form.pkid && canManageRelease" label="Reservar lo disponible" icon="pi pi-bookmark" severity="secondary" outlined :loading="releaseActing === 'reserve'" :disabled="!releaseState || !!releaseActing" @click="runRelease('reserve')" />
            <Button v-if="form.status === 'CONFIRMED' && form.pkid && canManageRelease" label="Liberar al taller" icon="pi pi-send" :loading="releaseActing === 'release'" :disabled="!releaseState || !!releaseActing" @click="runRelease('release')" />
            <Button v-if="form.status === 'CONFIRMED' && form.pkid" label="Ver cobertura de materiales" icon="pi pi-chart-bar" severity="secondary" outlined @click="openCoverage(form.pkid as number, String(form.code ?? ''))" />
            <Button v-if="form.status === 'CONFIRMED' && form.pkid" label="Actualizar a la revisión vigente" icon="pi pi-refresh" severity="secondary" outlined :loading="refreshing" @click="askRefresh({ pkid: form.pkid as number, code: String(form.code ?? '') }, true)" />
            <Button v-if="isConfirmed && form.pkid && form.origin !== 'COMPONENT'" label="Duplicar con la ruta vigente" icon="pi pi-copy" severity="secondary" outlined :loading="duplicating" @click="askDuplicate({ pkid: form.pkid as number, code: String(form.code ?? '') }, true)" />
            <Button v-if="!isConfirmed" label="Guardar borrador" icon="pi pi-save" severity="secondary" :loading="saving" :disabled="confirming" @click="save(false)" />
            <Button v-if="!isConfirmed" label="Confirmar orden" icon="pi pi-check" :loading="confirming" :disabled="saving" @click="save(true)" />
          </div>
        </div>
      </template>
    </Dialog>
    <DlgCoberturaMateriales v-model:visible="coverageVisible" :order="coverageOrder" />
    <DlgEtiquetasSerie v-model:visible="serialLabelVisible" :serials="outputSerialList(form.outputSerials)" />
  </main>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, reactive, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useToast } from "primevue/usetoast";
import { useConfirm } from "primevue/useconfirm";
import Button from "primevue/button";
import Column from "primevue/column";
import ConfirmDialog from "primevue/confirmdialog";
import DataTable from "primevue/datatable";
import DatePicker from "primevue/datepicker";
import Dialog from "primevue/dialog";
import FloatLabel from "primevue/floatlabel";
import InputNumber from "primevue/inputnumber";
import InputText from "primevue/inputtext";
import Menu from "primevue/menu";
import Message from "primevue/message";
import Select from "primevue/select";
import Tab from "primevue/tab";
import TabList from "primevue/tablist";
import TabPanel from "primevue/tabpanel";
import TabPanels from "primevue/tabpanels";
import Tabs from "primevue/tabs";
import Tag from "primevue/tag";
import DlgCoberturaMateriales from "./Dlg_CoberturaMateriales.vue";
import DlgEtiquetasSerie from "../Frm_Products/Frm_Etiquetas/Dlg_EtiquetasSerie.vue";
import Textarea from "primevue/textarea";
import Toast from "primevue/toast";
import Toolbar from "primevue/toolbar";
import GenericDataTable from "@/components/shared/GenericDataTable.vue";
import { useAuthStore } from "@/stores/authStore";
import { useCompanyStore } from "@/stores/companyStore";
import { useSecurityStore } from "@/stores/securityStore";
import { PERM } from "@/services/Frm_Main/permissions";
import { RELEASE_STAGE_META, lostReservation, releaseStage, type ReleaseState } from "@/services/Fabricacion/releaseStage";
import {
  ORDER_ORIGIN_LABELS, ORDER_STATUS_LABELS, PRIORITY_OPTIONS, formatQuantity, fromIsoDate, newRequestKey, orderFormError, ordGet, ordMessage, ordPost, toIsoDate,
  type ManufacturingOrder,
} from "@/services/Fabricacion/ordersApi";

const router = useRouter();
const route = useRoute();
const toast = useToast();
const confirmService = useConfirm();
const auth = useAuthStore();
const companyStore = useCompanyStore();
const notify = (severity: string, summary: string, detail?: string) =>
  toast.add({ severity: severity as any, summary, detail, life: companyStore.companyInfo.toastDuration ?? 3000 });

const table = ref<InstanceType<typeof GenericDataTable>>();
const rowMenu = ref();
const selected = ref<any>(null);
const menuOrder = ref<any>(null);
const today = new Date();

const statusFilter = ref<"" | "DRAFT" | "CONFIRMED" | "FINISHED">("");
const statusFilterOptions = [
  { value: "", label: "Todos los estados" },
  { value: "DRAFT", label: "Borrador" },
  { value: "CONFIRMED", label: "Confirmada" },
  { value: "FINISHED", label: "Terminada" },
];
const tableParams = computed(() => ({ status: statusFilter.value || undefined }));
const refresh = (silent = true) => table.value?.refresh(silent);
watch(statusFilter, async () => {
  await nextTick();
  void table.value?.refreshFromStart(false);
});
const onLoadError = (error: unknown) => notify("error", "No se pudieron cargar las órdenes", ordMessage(error));

const formatDate = (value?: string | null) => (value ? value.substring(0, 10).split("-").reverse().join("/") : "");
const formatDateTime = (value?: string | null) => (value ? `${formatDate(value)} ${value.substring(11, 16)}` : "");

// ------------------------------------------------------------------------------------------------ ficha
const dialogVisible = ref(false);
const tab = ref("data");
const saving = ref(false);
const confirming = ref(false);
const touched = ref(false);
const emptyOrder = (): ManufacturingOrder => ({ pkid: null, status: "DRAFT", productId: null, quantity: null, targetDate: null, priority: 3, locationId: null, notes: "" });
const form = reactive<ManufacturingOrder>(emptyOrder());
const targetDate = computed<Date | null>({ get: () => fromIsoDate(form.targetDate), set: (value) => (form.targetDate = toIsoDate(value)) });
const isConfirmed = computed(() => form.status !== "DRAFT");
// Una clave por intento de alta: si se pulsa dos veces o se reintenta, el Back devuelve el mismo borrador.
let requestKey = newRequestKey();

const productOptions = ref<any[]>([]);
const locationOptions = ref<any[]>([]);
const loadingProducts = ref(false);
let filterTimer: number | undefined;

async function loadProducts(query: string) {
  loadingProducts.value = true;
  try {
    const found = await ordGet<any[]>("/WebGetManufacturingOrderProducts", { query: encodeURIComponent(query.trim()) });
    // El artículo ya elegido se conserva en la lista aunque la búsqueda actual no lo devuelva.
    const current = form.productId && form.productCode ? [{ pkid: form.productId, label: `${form.productCode} · ${form.productDescription ?? ""}` }] : [];
    productOptions.value = [...found, ...current.filter((c) => !found.some((f) => f.pkid === c.pkid))];
  } catch (error) {
    productOptions.value = [];
    notify("error", "No se pudo cargar la lista de artículos", ordMessage(error));
  } finally {
    loadingProducts.value = false;
  }
}
const onProductFilter = (event: { value: string }) => {
  window.clearTimeout(filterTimer);
  filterTimer = window.setTimeout(() => void loadProducts(event.value ?? ""), 300);
};
async function loadLocations() {
  try {
    locationOptions.value = await ordGet<any[]>("/WebGetManufacturingOrderLocations");
  } catch (error) {
    locationOptions.value = [];
    notify("error", "No se pudieron cargar las ubicaciones", ordMessage(error));
  }
}

function apply(data: ManufacturingOrder) {
  Object.assign(form, emptyOrder(), data);
}

async function openNew() {
  apply(emptyOrder());
  requestKey = newRequestKey();
  touched.value = false;
  tab.value = "data";
  productOptions.value = [];
  await loadLocations();
  dialogVisible.value = true;
}

async function openEdit(id: number) {
  try {
    const data = await ordGet<ManufacturingOrder>(`/WebGetManufacturingOrder/${id}`);
    apply(data);
    touched.value = false;
    tab.value = "data";
    releaseState.value = null;
    releaseError.value = "";
    if (data.status === "CONFIRMED" && data.pkid) void loadRelease(data.pkid);
    productOptions.value = [{ pkid: data.productId, label: `${data.productCode} · ${data.productDescription ?? ""}` }];
    await loadLocations();
    // El destino de una orden confirmada puede haber dejado de ser elegible: se muestra igualmente.
    if (data.locationId && !locationOptions.value.some((l) => l.pkid === data.locationId)) {
      locationOptions.value = [{ pkid: data.locationId, label: data.destination ?? "Destino" }, ...locationOptions.value];
    }
    dialogVisible.value = true;
  } catch (error) {
    notify("error", "No se pudo abrir la orden", ordMessage(error));
  }
}

/** Guarda el borrador y, si se pide, lo confirma. Se cierra el diálogo al terminar. */
async function save(andConfirm: boolean) {
  touched.value = true;
  const problem = orderFormError(form);
  if (problem) return notify("warn", "Revisa los datos", problem);
  if (saving.value || confirming.value) return;
  saving.value = !andConfirm;
  confirming.value = andConfirm;
  let draftId: number | null = form.pkid;
  try {
    const saved = await ordPost<ManufacturingOrder>("/WebSaveManufacturingOrder", {
      pkid: form.pkid, productId: form.productId, quantity: form.quantity === null ? null : String(form.quantity), targetDate: form.targetDate,
      priority: form.priority, locationId: form.locationId, notes: form.notes, requestKey: form.pkid ? undefined : requestKey,
    });
    draftId = saved.pkid;
    if (andConfirm) {
      const confirmed = await ordPost<ManufacturingOrder>(`/WebConfirmManufacturingOrder/${saved.pkid}`);
      notify("success", `Orden ${confirmed.code} confirmada`, `Lista ${confirmed.bomRevision} · Ruta ${confirmed.processCode} rev. ${confirmed.processRevision}`);
    } else {
      notify("success", "Borrador guardado", saved.code);
    }
    dialogVisible.value = false;
    void refresh();
  } catch (error) {
    if (andConfirm && draftId) {
      // El borrador ya está guardado: se explica qué falta y la orden queda en la lista como borrador.
      notify("error", "No se pudo confirmar; la orden sigue en borrador", ordMessage(error));
      dialogVisible.value = false;
      void refresh();
    } else {
      notify("error", "No se pudo guardar la orden", ordMessage(error));
    }
  } finally {
    saving.value = false;
    confirming.value = false;
  }
}

// Desde el tablero de taller: ?abrir=<id> abre la OF y ?nueva=1 el alta manual.
onMounted(() => {
  const open = Number(route.query.abrir);
  if (open > 0) void openEdit(open);
  else if (route.query.nueva) void openNew();
});

// ------------------------------------------------------------------------------------- menú de la tabla
const openRowMenu = (event: Event, order: any) => {
  menuOrder.value = order;
  rowMenu.value?.toggle(event);
};
const onRowSelect = (event: any) => {
  void openEdit(event.data.pkid);
  selected.value = null;
};

async function confirmFromList(order: any) {
  try {
    const confirmed = await ordPost<ManufacturingOrder>(`/WebConfirmManufacturingOrder/${order.pkid}`);
    notify("success", `Orden ${confirmed.code} confirmada`, `Lista ${confirmed.bomRevision} · Ruta ${confirmed.processCode} rev. ${confirmed.processRevision}`);
  } catch (error) {
    notify("error", "No se pudo confirmar; la orden sigue en borrador", ordMessage(error));
  } finally {
    void refresh();
  }
}

const refreshing = ref(false);

/** Vuelve a congelar la OF con la ruta y la lista vigentes ahora; el servidor la rechaza si ya hay trabajo hecho o hijas. */
function askRefresh(order: { pkid: number; code: string }, closeDialog = false) {
  confirmService.require({
    header: "Actualizar a la revisión vigente",
    message: `Se volverán a copiar a ${order.code} la ruta y la lista de materiales vigentes ahora (con sus tiempos). Solo es posible si ninguna fase ha empezado y no hay OF hijas. ¿Continuar?`,
    icon: "pi pi-refresh",
    acceptLabel: "Actualizar",
    rejectLabel: "Cancelar",
    accept: async () => {
      refreshing.value = true;
      try {
        const updated = await ordPost<ManufacturingOrder>(`/WebRefreshManufacturingOrder/${order.pkid}`);
        notify("success", `Orden ${updated.code} actualizada`, `Lista ${updated.bomRevision} · Ruta ${updated.processCode} rev. ${updated.processRevision}`);
        if (closeDialog) dialogVisible.value = false;
      } catch (error) {
        notify("error", "No se pudo actualizar la orden", ordMessage(error));
      } finally {
        refreshing.value = false;
        void refresh();
      }
    },
  });
}

const duplicating = ref(false);

/** Crea un borrador nuevo con los datos de la OF y lo abre, para confirmarlo con la ruta y la lista vigentes. */
function askDuplicate(order: { pkid: number; code: string }, closeDialog = false) {
  confirmService.require({
    header: "Duplicar con la ruta vigente",
    message: `Se creará un borrador nuevo con el mismo artículo, cantidad, destino y prioridad que ${order.code}. Al confirmarlo congelará la ruta y la lista vigentes. ¿Continuar?`,
    icon: "pi pi-copy",
    acceptLabel: "Duplicar",
    rejectLabel: "Cancelar",
    accept: async () => {
      duplicating.value = true;
      try {
        const copy = await ordPost<ManufacturingOrder>(`/WebDuplicateManufacturingOrder/${order.pkid}`, { requestKey: newRequestKey() });
        notify("success", `Borrador ${copy.code} creado`, `Duplicado de ${order.code}`);
        if (closeDialog) dialogVisible.value = false;
        void refresh();
        if (copy.pkid) await openEdit(copy.pkid);
      } catch (error) {
        notify("error", "No se pudo duplicar la orden", ordMessage(error));
      } finally {
        duplicating.value = false;
      }
    },
  });
}

function askDelete(order: any) {
  confirmService.require({
    header: "Borrar borrador",
    message: `¿Borrar el borrador ${order.code}? No se puede deshacer.`,
    icon: "pi pi-exclamation-triangle",
    acceptLabel: "Borrar",
    rejectLabel: "Cancelar",
    accept: async () => {
      try {
        await ordPost(`/WebDeleteManufacturingOrder/${order.pkid}`);
        notify("success", "Borrador borrado", order.code);
      } catch (error) {
        notify("error", "No se pudo borrar", ordMessage(error));
      } finally {
        void refresh();
      }
    },
  });
}

const rowMenuItems = computed(() => {
  const order = menuOrder.value;
  if (!order) return [];
  const draft = order.status === "DRAFT";
  return [
    { label: draft ? "Editar borrador" : "Ver orden", icon: draft ? "pi pi-pencil" : "pi pi-eye", command: () => openEdit(order.pkid) },
    ...(draft
      ? [
          { label: "Confirmar orden", icon: "pi pi-check", command: () => confirmFromList(order) },
          { label: "Borrar borrador", icon: "pi pi-trash", command: () => askDelete(order) },
        ]
      : [
          ...(order.status === "CONFIRMED" ? [{ label: "Ver cobertura de materiales", icon: "pi pi-chart-bar", command: () => openCoverage(order.pkid, order.code) }] : []),
          ...(order.status === "CONFIRMED" ? [{ label: "Actualizar a la revisión vigente", icon: "pi pi-refresh", command: () => askRefresh(order) }] : []),
          ...(order.origin !== "COMPONENT" ? [{ label: "Duplicar con la ruta vigente", icon: "pi pi-copy", command: () => askDuplicate(order) }] : []),
        ]),
  ];
});

const securityStore = useSecurityStore();
const canManageRelease = computed(() => securityStore.hasPermission(PERM.MANUFACTURING_ORDERS));
const releaseState = ref<ReleaseState | null>(null);
const releaseLoading = ref(false);
const releaseError = ref("");
const releaseActing = ref<"" | "reserve" | "release">("");
const releaseStageMeta = computed(() => (releaseState.value ? RELEASE_STAGE_META[releaseStage(releaseState.value)] : null));
const releaseLost = computed(() => (releaseState.value ? lostReservation(releaseState.value) : null));

async function loadRelease(orderId: number) {
  releaseLoading.value = true;
  releaseError.value = "";
  try {
    releaseState.value = await ordGet<ReleaseState>(`/WebGetManufacturingOrderRelease/${orderId}`);
  } catch (error) {
    releaseState.value = null;
    releaseError.value = ordMessage(error, "No se pudo consultar la reserva de material.");
  } finally {
    releaseLoading.value = false;
  }
}

/** Reservar lo disponible o liberar al taller. El Back decide y devuelve qué falta si no alcanza; aquí solo se muestra. */
async function runRelease(kind: "reserve" | "release") {
  if (!form.pkid || releaseActing.value) return;
  releaseActing.value = kind;
  tab.value = "release";
  try {
    const path = kind === "reserve" ? "WebReserveManufacturingOrder" : "WebReleaseManufacturingOrder";
    const result = await ordPost<ReleaseState & { message?: string }>(`/${path}/${form.pkid}`);
    releaseState.value = result;
    releaseError.value = "";
    toast.add({ severity: "success", summary: kind === "reserve" ? "Material reservado" : "OF liberada", detail: result.message, life: companyStore.companyInfo.toastDuration ?? 3000 });
  } catch (error) {
    toast.add({ severity: "warn", summary: kind === "reserve" ? "No se pudo reservar" : "No se puede liberar", detail: ordMessage(error), life: 15000 });
    await loadRelease(form.pkid);
  } finally {
    releaseActing.value = "";
  }
}

const serialLabelVisible = ref(false);
const coverageVisible = ref(false);
const coverageOrder = ref<{ pkid: number; code: string } | null>(null);
function openCoverage(pkid: number, code: string) {
  coverageOrder.value = { pkid, code };
  coverageVisible.value = true;
}
const outputSerialList = (value?: string | null): string[] =>
  (value ?? "").split(",").map((c) => c.trim()).filter(Boolean);
</script>

<style scoped>
.release-head { display: flex; align-items: center; gap: .75rem; flex-wrap: wrap; margin-bottom: .75rem; }
.release-missing { color: var(--p-red-600, #dc2626); }
.order-page { width: 100%; padding: 18px 16px 94px; color: #243044; background: linear-gradient(180deg, #f7faf1 0%, #fff 32%); }
.page-toolbar { position: relative; overflow: hidden; display: flex; align-items: center; justify-content: space-between; gap: 24px; padding: 18px 20px; border: 1px solid #dfe8c8; border-radius: 15px; background: #fff; box-shadow: 0 6px 18px rgba(31, 41, 55, 0.055); }
.toolbar-title { display: flex; align-items: center; gap: 15px; }
.toolbar-icon { display: grid; width: 50px; height: 50px; flex: 0 0 auto; place-items: center; border-radius: 13px; color: #fff; background: linear-gradient(135deg, #e8a25c, #c96a1e); box-shadow: 0 7px 16px rgba(201, 106, 30, 0.22); }
.breadcrumb { color: #7d9e0b; font-size: 0.76rem; font-weight: 750; }
.toolbar-title h1 { margin: 2px 0 0; font-size: 1.45rem; }
.toolbar-title p { margin: 3px 0 0; color: #778192; font-size: 0.84rem; }
.toolbar-actions { display: flex; align-items: center; gap: 7px; }
.data-panel { overflow: hidden; margin-top: 16px; border: 1px solid #dde4d1; border-radius: 14px; background: #fff; box-shadow: 0 5px 18px rgba(31, 41, 55, 0.055); }
.maintenance-toolbar { padding: 13px 17px; border: 0; border-bottom: 1px solid #e8ecf0; border-radius: 0; background: #fff; }
.workspace-heading { display: flex; flex-direction: column; gap: 3px; }
.workspace-heading span { color: #344054; font-size: 1rem; font-weight: 800; }
.workspace-heading small { color: #8a93a2; font-size: 0.82rem; }
.maintenance-toolbar :deep(.new-document) { border-color: #9cc10a; background: #9cc10a; color: #253000; }
.table-shell { height: 650px; }
.order-filter { width: 200px; }
.code-pill { display: inline-flex; padding: 4px 8px; border-radius: 6px; color: #315f7d; background: #e8f5fb; font-size: 0.78rem; font-weight: 800; }
.status-tag { display: inline-flex; padding: 4px 8px; border-radius: 999px; font-size: 0.72rem; font-weight: 750; }
.is-confirmed { color: #22774a; background: #dcf7e7; }
.is-draft { color: #8a5a14; background: #fdf0d9; }
.row-actions { display: flex; gap: 2px; }
.muted { color: #8a93a2; }
@media (max-width: 680px) { .page-toolbar { align-items: flex-start; flex-direction: column; } .order-filter { width: 100%; } }
</style>

<!-- Estilos del diálogo: va fuera de la tabla (teleport), así que no puede ser "scoped". -->
<style>
.kiwik-dialog .dialog-intro { display: flex; align-items: flex-start; gap: 10px; margin: 6px 0 18px; padding: 11px 13px; border: 1px solid #cbdafd; border-radius: 9px; color: #2758a5; background: #f0f6ff; }
.kiwik-dialog .dialog-intro.is-ok { border-color: #c9e8d4; color: #22774a; background: #effaf3; }
.kiwik-dialog .dialog-intro p { margin: 0; font-size: 0.82rem; }
.kiwik-dialog .order-form { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1.2rem 1rem; padding-top: 0.4rem; }
.kiwik-dialog .order-form .wide-field { grid-column: 1 / -1; }
.kiwik-dialog .muted { color: #8a93a2; font-size: 0.8rem; }
.kiwik-dialog .empty-note { padding: 1rem; color: #8a93a2; text-align: center; }
.kiwik-dialog .dialog-footer { width: 100%; }
.kiwik-dialog .dialog-footer > div:last-child { display: flex; justify-content: flex-end; gap: 8px; }
.kiwik-dialog .kiwik-separator { height: 1.5px; margin: 4px 0 12px; background: #9cc10a; }
@media (max-width: 700px) { .kiwik-dialog .order-form { grid-template-columns: 1fr; } }
</style>
