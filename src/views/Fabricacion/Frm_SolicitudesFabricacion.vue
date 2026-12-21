<template>
  <main class="req-page">
    <Toast />
    <header class="page-toolbar">
      <div class="toolbar-title">
        <span class="toolbar-icon"><i class="pi pi-inbox"></i></span>
        <div>
          <span class="breadcrumb">KiwiKERP / Fabricación</span>
          <h1>Solicitudes de fabricación</h1>
          <p>La necesidad de producir un artículo para una fecha: se aprueba y, aprobada, se convierte en una orden en borrador.</p>
        </div>
      </div>
      <div class="toolbar-actions">
        <Button label="Fabricación" icon="pi pi-arrow-left" text severity="secondary" @click="router.push({ name: 'Fabricacion' })" />
      </div>
    </header>

    <section class="count-row" aria-label="Solicitudes por estado">
      <button v-for="s in COUNT_ORDER" :key="s" type="button" class="count-card" :class="[s.toLowerCase(), { active: statusFilter === s }]" :aria-pressed="statusFilter === s" @click="statusFilter = statusFilter === s ? '' : s">
        <span class="count-icon" aria-hidden="true"><i :class="STATUS_ICON[s]"></i></span>
        <span class="count-text"><strong>{{ counts[s] ?? 0 }}</strong><span>{{ REQUEST_STATUS_LABELS[s] }}</span></span>
      </button>
    </section>

    <section class="data-panel">
      <Toolbar class="maintenance-toolbar">
        <template #start>
          <div class="workspace-heading">
            <span>Solicitudes</span>
            <small>Pendiente → Aprobada → Convertida en OF. Rechazar o cancelar cierra la solicitud.</small>
          </div>
        </template>
        <template #end><div class="toolbar-end"><Button label="Convertir las recomendadas en OF" icon="pi pi-bolt" size="small" outlined title="Crea en borrador las OF de las solicitudes aprobadas que el sistema recomienda lanzar ya" @click="openBatch" /><Button class="new-document" label="Nueva solicitud" icon="pi pi-plus" size="small" @click="openNew" /></div></template>
      </Toolbar>
      <div class="table-shell">
        <GenericDataTable ref="table" endpoint="WebGetManufacturingRequests" :requestConfig="auth.portalRequestConfig" :params="tableParams"
          selectionMode="single" v-model:selection="selected" :showPaginator="true" :filterable="true" :showActions="true"
          :pageSize="10" :pageSizeOptions="[10, 25, 50]" @row-select="onRowSelect" @load-error="onLoadError">
          <template #panelOptions>
            <label class="suggest-toggle" title="Pone arriba lo que conviene lanzar primero: menos margen hasta la fecha que se necesita"><ToggleSwitch v-model="bySuggestion" /> Ordenar por sugerencia</label>
            <Select v-model="statusFilter" :options="statusOptions" optionLabel="label" optionValue="value" placeholder="Todos los estados" class="req-filter" />
            <Select v-model="launchFilter" :options="launchOptions" optionLabel="label" optionValue="value" placeholder="Toda sugerencia" class="req-filter" title="Filtra por lo que el sistema sugiere hacer con la solicitud: solo las abiertas (pendientes o aprobadas) tienen sugerencia" />
          </template>
          <template #headerActions><Button icon="pi pi-refresh" text rounded title="Refrescar" @click="refresh(false)" /></template>
          <Column field="code" header="Solicitud" style="width: 120px"><template #body="{ data }"><span class="code-pill">{{ data.code }}</span></template></Column>
          <Column header="Artículo" style="min-width: 260px">
            <template #body="{ data }">
              <div class="cell-stack">
                <span class="art-line"><strong>{{ data.productCode }}</strong></span>
                <small v-if="data.productDescription" class="muted desc">{{ data.productDescription }}</small>
                <span v-if="data.customers?.length" class="chip-row" :title="data.customers.join(', ')"><span class="chip customer"><i class="pi pi-user" aria-hidden="true"></i>{{ data.customers[0] }}</span><span v-if="data.customers.length > 1" class="chip more">+{{ data.customers.length - 1 }}</span></span>
              </div>
            </template>
          </Column>
          <Column header="Cantidad" style="width: 90px" bodyClass="text-right"><template #body="{ data }"><strong class="qty">{{ formatQuantity(data.quantity) }}</strong></template></Column>
          <Column header="Se necesita para" style="width: 150px">
            <template #body="{ data }">
              <div class="cell-stack">
                <span class="date-line"><i class="pi pi-calendar" aria-hidden="true"></i>{{ formatDate(data.neededDate) }}</span>
                <span v-if="dueBadge(data)" class="chip" :class="dueBadge(data)?.tone">{{ dueBadge(data)?.text }}</span>
              </div>
            </template>
          </Column>
          <Column header="Sugerencia" style="width: 240px">
            <template #body="{ data }">
              <div v-if="data.launch" class="cell-stack" :title="data.launch.reasons.join('\n')">
                <span class="advice-top">
                  <Tag :value="LAUNCH_LABEL[data.launch.level]" :severity="LAUNCH_SEVERITY[data.launch.level]" rounded />
                  <small class="muted">{{ data.launch.rank }} de {{ data.launch.of }}</small>
                </span>
                <small class="advice-reason">{{ prettyReason(data.launch.reasons[0]) }}</small>
              </div>
              <small v-else class="muted">—</small>
            </template>
          </Column>
          <Column header="Prioridad" style="width: 100px"><template #body="{ data }"><Tag :value="data.priorityLabel" :severity="prioritySeverity(data.priority)" rounded /></template></Column>
          <Column header="Origen" style="width: 210px">
            <template #body="{ data }">
              <div class="cell-stack">
                <span class="origin-line"><i :class="data.source === 'SALES' ? 'pi pi-shopping-cart' : 'pi pi-pencil'" aria-hidden="true"></i>{{ REQUEST_SOURCE_LABELS[data.source] ?? data.source }}</span>
                <span v-if="data.salesOrders?.length" class="chip-row" :title="data.salesOrders.map((o: any) => o.code).join(', ')"><span v-for="o in data.salesOrders.slice(0, 2)" :key="o.code" class="chip order">{{ o.code }}</span><span v-if="data.salesOrders.length > 2" class="chip more">+{{ data.salesOrders.length - 2 }} pedidos</span></span>
              </div>
            </template>
          </Column>
          <Column header="Solicitó" style="width: 140px"><template #body="{ data }"><div class="cell-stack"><span class="who">{{ data.createdBy }}</span><small class="muted">{{ formatDate(data.createdAt) }}</small></div></template></Column>
          <Column header="Estado" style="width: 160px">
            <template #body="{ data }">
              <div class="cell-stack">
                <Tag :value="REQUEST_STATUS_LABELS[data.status as RequestStatus]" :severity="REQUEST_STATUS_SEVERITY[data.status as RequestStatus]" />
                <span v-if="data.orderCode" class="chip of"><i class="pi pi-cog" aria-hidden="true"></i>{{ data.orderCode }}</span>
              </div>
            </template>
          </Column>
          <Column header="Acciones" style="width: 85px">
            <template #body="{ data }"><div class="row-actions"><Button icon="pi pi-ellipsis-v" text rounded title="Acciones de la solicitud" @click.stop="openRowMenu($event, data)" /></div></template>
          </Column>
        </GenericDataTable>
        <Menu ref="rowMenu" :model="rowMenuItems" popup />
      </div>
    </section>

    <SolicitudesSugerenciaIA ref="aiSummary" />

    <SolicitudesResumen ref="summary" @filter="(status) => (statusFilter = status as RequestStatus)" />

    <Dialog v-model:visible="batchVisible" modal header="Convertir las recomendadas en OF" :style="{ width: 'min(860px, 97vw)' }" :draggable="false" class="kiwik-dialog">
      <div class="dialog-intro"><i class="pi pi-info-circle"></i><p>Se crean en borrador las OF de las solicitudes <strong>aprobadas</strong> en nivel «Ya no llega» o «Lanzar ya», en el orden calculado por el sistema (no depende de la IA). No se confirma ninguna OF ni se toca el plan del taller: después puedes revisarlas y usar «Replanificar taller».</p></div>
      <p v-if="batchLoading" class="muted"><i class="pi pi-spin pi-spinner"></i> Calculando las recomendadas...</p>
      <div v-else class="dlg-scroll">
        <p v-if="!batchRows.length" class="muted">No hay solicitudes aprobadas que convenga lanzar ya.</p>
        <DataTable v-else :value="batchRows" size="small" class="batch-table">
          <Column header="#" style="width: 60px"><template #body="{ data }">{{ data.launch.rank }}</template></Column>
          <Column header="Solicitud" style="width: 120px"><template #body="{ data }"><span class="code-pill">{{ data.code }}</span></template></Column>
          <Column header="Artículo"><template #body="{ data }"><strong>{{ data.productCode }}</strong><small class="muted"> · {{ formatQuantity(data.quantity) }} uds</small></template></Column>
          <Column header="Nivel" style="width: 130px"><template #body="{ data }"><Tag :value="LAUNCH_LABEL[data.launch.level]" :severity="LAUNCH_SEVERITY[data.launch.level]" rounded /></template></Column>
          <Column header="Motivo"><template #body="{ data }"><small>{{ prettyReason(data.launch.reasons[0]) }}</small></template></Column>
          <Column header="Resultado" style="width: 150px"><template #body="{ data }"><span v-if="batchResult[data.pkid]" :class="batchResult[data.pkid].ok ? 'ok' : 'bad'">{{ batchResult[data.pkid].text }}</span></template></Column>
        </DataTable>
        <p v-if="batchPending" class="muted batch-note"><i class="pi pi-clock"></i> {{ batchPending }} {{ batchPending === 1 ? "solicitud pendiente también conviene" : "solicitudes pendientes también convienen" }} lanzarse, pero primero hay que aprobarlas: no se convierten aquí.</p>
      </div>
      <template #footer>
        <div class="dialog-footer">
          <div class="kiwik-separator"></div>
          <div>
            <Button :label="batchDone ? 'Cerrar' : 'Cancelar'" text severity="secondary" :disabled="batchRunning" @click="batchVisible = false" />
            <Button v-if="!batchDone" :label="'Crear ' + batchRows.length + (batchRows.length === 1 ? ' OF en borrador' : ' OF en borrador')" icon="pi pi-bolt" :loading="batchRunning" :disabled="batchRunning || batchLoading || !batchRows.length" @click="runBatch" />
          </div>
        </div>
      </template>
    </Dialog>

    <Dialog v-model:visible="dialogVisible" modal :header="form.pkid ? `Solicitud ${form.code}` : 'Nueva solicitud de fabricación'" :style="{ width: 'min(820px, 97vw)' }" :draggable="false" class="kiwik-dialog">
      <div v-if="readOnly" class="dialog-intro"><i class="pi pi-lock"></i><p>Esta solicitud está {{ REQUEST_STATUS_LABELS[form.status].toLowerCase() }} y ya no se puede modificar.<template v-if="form.decidedBy"> Decidida por {{ form.decidedBy }} el {{ formatDate(form.decidedAt) }}.</template><template v-if="form.decisionNote"> Nota: {{ form.decisionNote }}</template></p></div>
      <div class="req-form">
        <div class="wide-field">
          <FloatLabel variant="on"><Select id="reqProduct" v-model="form.productId" :options="productOptions" optionLabel="label" optionValue="pkid" filter showClear :loading="loadingProducts" :disabled="readOnly" class="w-full" @filter="onProductFilter" @show="loadProducts('')" /><label for="reqProduct">Artículo a fabricar *</label></FloatLabel>
        </div>
        <FloatLabel variant="on"><InputNumber id="reqQty" v-model="quantityNumber" :min="0" :minFractionDigits="0" :maxFractionDigits="6" locale="es-ES" :disabled="readOnly" class="w-full" :invalid="touched && !(quantityNumber && quantityNumber > 0)" /><label for="reqQty">Cantidad (unidad de stock) *</label></FloatLabel>
        <FloatLabel variant="on"><DatePicker id="reqNeeded" v-model="neededDate" dateFormat="dd/mm/yy" showIcon :minDate="today" :disabled="readOnly" class="w-full" /><label for="reqNeeded">Se necesita para *</label></FloatLabel>
        <FloatLabel variant="on"><Select id="reqPriority" v-model="form.priority" :options="PRIORITY_OPTIONS" optionLabel="label" optionValue="value" :disabled="readOnly" class="w-full" /><label for="reqPriority">Prioridad</label></FloatLabel>
        <FloatLabel variant="on"><Select id="reqSource" v-model="form.source" :options="REQUEST_SOURCES" optionLabel="label" optionValue="value" :disabled="readOnly" class="w-full" /><label for="reqSource">Origen de la necesidad</label></FloatLabel>
        <div class="wide-field">
          <FloatLabel variant="on"><Select id="reqLocation" v-model="form.locationId" :options="locationOptions" optionLabel="label" optionValue="pkid" filter :disabled="readOnly" class="w-full" /><label for="reqLocation">Ubicación de destino *</label></FloatLabel>
        </div>
        <FloatLabel variant="on" class="wide-field"><Textarea id="reqReason" v-model="reasonText" rows="3" maxlength="300" autoResize :disabled="readOnly" class="w-full" /><label for="reqReason">Motivo o contexto (pedido, cliente, reposición…)</label></FloatLabel>
      </div>
      <template #footer>
        <div class="dialog-footer">
          <div class="kiwik-separator"></div>
          <div>
            <Button :label="readOnly ? 'Cerrar' : 'Cancelar'" text severity="secondary" :disabled="saving" @click="dialogVisible = false" />
            <Button v-if="!readOnly" :label="form.pkid ? 'Guardar cambios' : 'Crear solicitud'" icon="pi pi-check" :loading="saving" :disabled="saving" @click="save" />
          </div>
        </div>
      </template>
    </Dialog>

    <Dialog v-model:visible="decisionVisible" modal :header="decisionText.header" :style="{ width: 'min(520px, 96vw)' }" :draggable="false" class="kiwik-dialog">
      <p v-if="decisionRow" class="decision-title"><strong>{{ decisionRow.code }}</strong> · {{ decisionRow.productCode }} · {{ formatQuantity(decisionRow.quantity) }} uds</p>
      <div class="dialog-intro"><i class="pi pi-info-circle"></i><p>{{ decisionText.intro }}</p></div>
      <FloatLabel variant="on"><Textarea id="reqNote" v-model="decisionNote" rows="3" maxlength="300" autoResize class="w-full" :invalid="decisionTouched && !!decisionProblem" /><label for="reqNote">{{ decisionText.noteLabel }}</label></FloatLabel>
      <small v-if="decisionTouched && decisionProblem" class="req-error"><i class="pi pi-exclamation-circle"></i> {{ decisionProblem }}</small>
      <template #footer>
        <div class="dialog-footer">
          <div class="kiwik-separator"></div>
          <div>
            <Button label="Volver" text severity="secondary" :disabled="deciding" @click="decisionVisible = false" />
            <Button :label="decisionText.button" :icon="decisionText.icon" :severity="decisionAction === 'APPROVE' ? undefined : 'danger'" :loading="deciding" :disabled="deciding" @click="confirmDecision" />
          </div>
        </div>
      </template>
    </Dialog>
  </main>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, reactive, ref, watch } from "vue";
import { useRouter } from "vue-router";
import { useToast } from "primevue/usetoast";
import Button from "primevue/button";
import Column from "primevue/column";
import DatePicker from "primevue/datepicker";
import DataTable from "primevue/datatable";
import Dialog from "primevue/dialog";
import FloatLabel from "primevue/floatlabel";
import InputNumber from "primevue/inputnumber";
import Menu from "primevue/menu";
import Select from "primevue/select";
import Tag from "primevue/tag";
import ToggleSwitch from "primevue/toggleswitch";
import SolicitudesResumen from "./SolicitudesResumen.vue";
import SolicitudesSugerenciaIA from "./SolicitudesSugerenciaIA.vue";
import Textarea from "primevue/textarea";
import Toast from "primevue/toast";
import Toolbar from "primevue/toolbar";
import GenericDataTable from "@/components/shared/GenericDataTable.vue";
import { useAuthStore } from "@/stores/authStore";
import { useCompanyStore } from "@/stores/companyStore";
import { PRIORITY_OPTIONS, formatQuantity, fromIsoDate, newRequestKey, ordGet, ordMessage, ordPost, toIsoDate } from "@/services/Fabricacion/ordersApi";
import {
  REQUEST_ACTION_TEXT, REQUEST_SOURCES, REQUEST_SOURCE_LABELS, REQUEST_STATUS_LABELS, REQUEST_STATUS_SEVERITY, requestCan, requestFormError,
  type ManufacturingRequest, type RequestAction, type RequestStatus,
} from "@/services/Fabricacion/requestsApi";

const router = useRouter();
const toast = useToast();
const auth = useAuthStore();
const companyStore = useCompanyStore();
const notify = (severity: string, summary: string, detail?: string) =>
  toast.add({ severity: severity as any, summary, detail, life: companyStore.companyInfo.toastDuration ?? 3000 });

const table = ref<InstanceType<typeof GenericDataTable>>();
const rowMenu = ref();
const selected = ref<any>(null);
const menuRow = ref<any>(null);
const today = new Date();
const formatDate = (value?: string | null) => (value ? value.substring(0, 10).split("-").reverse().join("/") : "");

// ------------------------------------------------------------------------------------------ listado y contadores
const COUNT_ORDER: RequestStatus[] = ["PENDING", "APPROVED", "CONVERTED", "REJECTED", "CANCELLED"];
const STATUS_ICON: Record<string, string> = { PENDING: "pi pi-clock", APPROVED: "pi pi-check-circle", CONVERTED: "pi pi-cog", REJECTED: "pi pi-times-circle", CANCELLED: "pi pi-ban" };
const LAUNCH_LABEL: Record<string, string> = { LATE: "Ya no llega", NOW: "Lanzar ya", SOON: "Pronto", LATER: "Sin prisa" };
const LAUNCH_SEVERITY: Record<string, "danger" | "warn" | "info" | "secondary"> = { LATE: "danger", NOW: "warn", SOON: "info", LATER: "secondary" };
const bySuggestion = ref(false);
/** Filtro por sugerencia: «Aprobar ya» junta «Lanzar ya» y «Ya no llega», lo que conviene mirar primero. */
const launchOptions = [
  { label: "Toda sugerencia", value: "" },
  { label: "Aprobar ya (lanzar ya o ya no llega)", value: "NOW,LATE" },
  { label: "Pronto", value: "SOON" },
  { label: "Sin prisa", value: "LATER" },
];
const launchFilter = ref<string>("");
const prioritySeverity = (p: number) => (p <= 1 ? "danger" : p === 2 ? "warn" : "secondary");
// Plazo de las solicitudes abiertas: la fecha es de calendario, se compara por día sin pasar por zonas horarias.
const dueBadge = (r: { status: string; neededDate: string | null }) => {
  if (!r.neededDate || !["PENDING", "APPROVED"].includes(r.status)) return null;
  const [y, m, d] = r.neededDate.substring(0, 10).split("-").map(Number);
  const now = new Date();
  const days = Math.round((Date.UTC(y, m - 1, d) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 86400000);
  if (days < 0) return { tone: "late", text: days === -1 ? "Vencida ayer" : "Vencida hace " + -days + " días" };
  if (days === 0) return { tone: "soon", text: "Hoy" };
  if (days <= 7) return { tone: "soon", text: days === 1 ? "Mañana" : "En " + days + " días" };
  return null;
};
const counts = reactive<Record<string, number>>({});
const statusFilter = ref<"" | RequestStatus>("PENDING");
const statusOptions = [{ value: "", label: "Todos los estados" }, ...COUNT_ORDER.map((s) => ({ value: s, label: REQUEST_STATUS_LABELS[s] }))];
const tableParams = computed(() => ({ status: statusFilter.value || undefined, sort: bySuggestion.value ? "launch" : undefined, launch: launchFilter.value || undefined }));

async function loadCounts() {
  try {
    Object.assign(counts, await ordGet<Record<string, number>>("/WebGetManufacturingRequestCounts"));
  } catch {
    // Los contadores son informativos: la tabla sigue funcionando sin ellos.
  }
}
const summary = ref<InstanceType<typeof SolicitudesResumen> | null>(null);
/** Solo presentación: las fechas del motivo (2026-12-18) se muestran como 18/12/2026. El texto lo sigue calculando el servidor. */
const prettyReason = (text: string | undefined): string => (text ?? "").replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, "$3/$2/$1");
const aiSummary = ref<InstanceType<typeof SolicitudesSugerenciaIA> | null>(null);
const refresh = (silent = true) => {
  void loadCounts();
  void summary.value?.load();
  void aiSummary.value?.load();
  return table.value?.refresh(silent);
};
watch([statusFilter, bySuggestion, launchFilter], async () => {
  await nextTick();
  void table.value?.refreshFromStart(false);
});
const onLoadError = (error: unknown) => notify("error", "No se pudieron cargar las solicitudes", ordMessage(error));
onMounted(loadCounts);

// ------------------------------------------------------------------------------------------ ficha
const dialogVisible = ref(false);
const saving = ref(false);
const touched = ref(false);
const emptyRequest = (): ManufacturingRequest => ({ pkid: null, status: "PENDING", source: "MANUAL", productId: null, quantity: null, neededDate: null, priority: 3, locationId: null, reason: "" });
const form = reactive<ManufacturingRequest>(emptyRequest());
const readOnly = computed(() => !!form.pkid && !requestCan(form.status).edit);
const quantityNumber = computed<number | null>({
  get: () => (form.quantity === null || form.quantity === "" ? null : Number(form.quantity)),
  set: (value) => (form.quantity = value),
});
const neededDate = computed<Date | null>({ get: () => fromIsoDate(form.neededDate), set: (value) => (form.neededDate = toIsoDate(value)) });
const reasonText = computed<string>({ get: () => form.reason ?? "", set: (value) => (form.reason = value) });
let requestKey = newRequestKey();

const productOptions = ref<any[]>([]);
const locationOptions = ref<any[]>([]);
const loadingProducts = ref(false);
let filterTimer: number | undefined;

async function loadProducts(query: string) {
  loadingProducts.value = true;
  try {
    const found = await ordGet<any[]>("/WebGetManufacturingOrderProducts", { query: encodeURIComponent(query.trim()) });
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

async function openNew() {
  Object.assign(form, emptyRequest());
  requestKey = newRequestKey();
  touched.value = false;
  productOptions.value = [];
  await loadLocations();
  dialogVisible.value = true;
}

async function openEdit(id: number) {
  try {
    const data = await ordGet<ManufacturingRequest>(`/WebGetManufacturingRequest/${id}`);
    Object.assign(form, emptyRequest(), data);
    touched.value = false;
    productOptions.value = [{ pkid: data.productId, label: `${data.productCode} · ${data.productDescription ?? ""}` }];
    await loadLocations();
    if (data.locationId && !locationOptions.value.some((l) => l.pkid === data.locationId)) {
      locationOptions.value = [{ pkid: data.locationId, label: data.destination ?? "Destino" }, ...locationOptions.value];
    }
    dialogVisible.value = true;
  } catch (error) {
    notify("error", "No se pudo abrir la solicitud", ordMessage(error));
  }
}

/** Guarda y cierra el diálogo. */
async function save() {
  touched.value = true;
  const problem = requestFormError(form);
  if (problem) return notify("warn", "Revisa los datos", problem);
  if (saving.value) return;
  saving.value = true;
  try {
    const saved = await ordPost<ManufacturingRequest>("/WebSaveManufacturingRequest", {
      pkid: form.pkid, productId: form.productId, quantity: String(form.quantity), neededDate: form.neededDate, priority: form.priority,
      locationId: form.locationId, source: form.source, reason: form.reason, requestKey: form.pkid ? undefined : requestKey,
    });
    notify("success", form.pkid ? "Solicitud actualizada" : "Solicitud creada", saved.code);
    dialogVisible.value = false;
    void refresh();
  } catch (error) {
    notify("error", "No se pudo guardar la solicitud", ordMessage(error));
  } finally {
    saving.value = false;
  }
}

const onRowSelect = (event: any) => {
  void openEdit(event.data.pkid);
  selected.value = null;
};

// ------------------------------------------------------------------------------------------ decisiones
const decisionVisible = ref(false);
const decisionRow = ref<any>(null);
const decisionAction = ref<RequestAction>("APPROVE");
const decisionNote = ref("");
const decisionTouched = ref(false);
const deciding = ref(false);
const decisionText = computed(() => REQUEST_ACTION_TEXT[decisionAction.value]);
const decisionProblem = computed(() => {
  const text = decisionNote.value.trim();
  if (decisionText.value.noteRequired && text.length < 5) return "Indica el motivo (mínimo 5 caracteres).";
  return text.length > 300 ? "La nota admite hasta 300 caracteres." : "";
});

function openDecision(row: any, action: RequestAction) {
  decisionRow.value = row;
  decisionAction.value = action;
  decisionNote.value = "";
  decisionTouched.value = false;
  decisionVisible.value = true;
}

/** Envía la decisión y cierra el diálogo. */
async function confirmDecision() {
  decisionTouched.value = true;
  if (decisionProblem.value || deciding.value || !decisionRow.value) return;
  deciding.value = true;
  try {
    const done = await ordPost<ManufacturingRequest>(`/WebDecideManufacturingRequest/${decisionRow.value.pkid}`, { action: decisionAction.value, note: decisionNote.value.trim() });
    notify("success", `Solicitud ${REQUEST_STATUS_LABELS[done.status].toLowerCase()}`, done.code);
    decisionVisible.value = false;
    // Al aprobar, el filtro pasa a «Aprobada» para ver que la solicitud ha quedado ahí.
    if (done.status === "APPROVED") statusFilter.value = "APPROVED";
  } catch (error) {
    notify("error", "No se pudo registrar la decisión; la solicitud no ha cambiado", ordMessage(error));
  } finally {
    deciding.value = false;
    void refresh();
  }
}

async function convert(row: any) {
  try {
    const done = await ordPost<ManufacturingRequest>(`/WebConvertManufacturingRequest/${row.pkid}`);
    notify("success", `Orden ${done.orderCode} creada en borrador`, `Desde la solicitud ${done.code}. Revísala y confírmala en Órdenes de fabricación.`);
  } catch (error) {
    notify("error", "No se pudo crear la orden; la solicitud sigue aprobada", ordMessage(error));
  } finally {
    void refresh();
  }
}

// ------------------------------------------------------------------------------------------ convertir las recomendadas
const batchVisible = ref(false);
const batchLoading = ref(false);
const batchRunning = ref(false);
const batchDone = ref(false);
const batchRows = ref<any[]>([]);
const batchPending = ref(0);
const batchResult = reactive<Record<number, { ok: boolean; text: string }>>({});
async function openBatch() {
  batchVisible.value = true;
  batchLoading.value = true;
  batchDone.value = false;
  for (const k of Object.keys(batchResult)) delete batchResult[Number(k)];
  try {
    // El nivel y el orden salen del motor: no se usa el texto de la IA.
    const page = await ordGet<{ content: any[] }>("/WebGetManufacturingRequests", { size: 200, page: 0, sort: "launch" });
    const urgent = (r: any) => r.launch && (r.launch.level === "LATE" || r.launch.level === "NOW");
    batchRows.value = page.content.filter((r) => r.status === "APPROVED" && urgent(r));
    batchPending.value = page.content.filter((r) => r.status === "PENDING" && urgent(r)).length;
  } catch (error) {
    batchRows.value = [];
    notify("error", "No se pudieron calcular las recomendadas", ordMessage(error));
  } finally {
    batchLoading.value = false;
  }
}
// Una a una y en el orden calculado: la conversión de cada solicitud es idempotente, así que repetir el proceso no duplica OF.
async function runBatch() {
  batchRunning.value = true;
  let created = 0;
  for (const row of batchRows.value) {
    try {
      const done = await ordPost<ManufacturingRequest>(`/WebConvertManufacturingRequest/${row.pkid}`);
      batchResult[row.pkid] = { ok: true, text: done.orderCode ? `Creada ${done.orderCode}` : "Creada" };
      created++;
    } catch (error) {
      batchResult[row.pkid] = { ok: false, text: ordMessage(error) };
    }
  }
  batchRunning.value = false;
  batchDone.value = true;
  notify(created === batchRows.value.length ? "success" : "warn", `${created} de ${batchRows.value.length} OF creadas en borrador`, "Revísalas y confírmalas en Órdenes de fabricación.");
  void refresh();
}

// ------------------------------------------------------------------------------------------ menú «…»
const openRowMenu = (event: Event, row: any) => {
  menuRow.value = row;
  rowMenu.value?.toggle(event);
};
const rowMenuItems = computed(() => {
  const row = menuRow.value;
  if (!row) return [];
  const can = requestCan(row.status);
  const items: any[] = [{ label: can.edit ? "Ver / editar" : "Ver", icon: "pi pi-pencil", command: () => void openEdit(row.pkid) }];
  if (can.approve) items.push({ label: "Aprobar", icon: "pi pi-check", command: () => openDecision(row, "APPROVE") });
  if (can.reject) items.push({ label: "Rechazar", icon: "pi pi-times", command: () => openDecision(row, "REJECT") });
  if (can.convert) items.push({ label: "Crear orden de fabricación", icon: "pi pi-wrench", command: () => void convert(row) });
  if (can.openOrder && row.orderId) items.push({ label: row.orderCode ? `Ver orden ${row.orderCode}` : "Ver orden", icon: "pi pi-external-link", command: () => router.push({ name: "FabricacionOrdenes", query: { abrir: String(row.orderId) } }) });
  if (can.cancel) items.push({ separator: true }, { label: "Cancelar solicitud", icon: "pi pi-ban", command: () => openDecision(row, "CANCEL") });
  return items;
});
</script>

<style scoped>
.req-page { width: 100%; padding: 18px 16px 94px; color: #243044; background: linear-gradient(180deg, #f7faf1 0%, #fff 32%); }
.page-toolbar { position: relative; overflow: hidden; display: flex; align-items: center; justify-content: space-between; gap: 24px; padding: 18px 20px; border: 1px solid #dfe8c8; border-radius: 15px; background: #fff; box-shadow: 0 6px 18px rgba(31, 41, 55, 0.055); }
.toolbar-title { display: flex; align-items: center; gap: 15px; }
.toolbar-icon { display: grid; width: 50px; height: 50px; flex: 0 0 auto; place-items: center; border-radius: 13px; color: #fff; background: linear-gradient(135deg, #8d78dc, #6250ad); box-shadow: 0 7px 16px rgba(98, 80, 173, 0.22); }
.breadcrumb { color: #7d9e0b; font-size: 0.76rem; font-weight: 750; }
.toolbar-title h1 { margin: 2px 0 0; font-size: 1.45rem; }
.toolbar-title p { margin: 3px 0 0; color: #778192; font-size: 0.84rem; }
.toolbar-actions { display: flex; align-items: center; gap: 7px; }
.count-row { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 10px; margin-top: 14px; }
.count-card { --tone: #94a3b8; --tint: #f1f5f9; display: flex; align-items: center; gap: 12px; padding: 11px 14px; border: 1px solid #e3e8d2; border-left: 4px solid var(--tone); border-radius: 11px; color: inherit; background: #fff; text-align: left; font: inherit; cursor: pointer; transition: box-shadow 0.15s, background 0.15s; }
.count-card:hover { box-shadow: 0 4px 12px rgba(31, 41, 55, 0.09); }
.count-card:focus-visible { outline: 2px solid var(--tone); outline-offset: 2px; }
.count-card.pending { --tone: #f59e0b; --tint: #fef3c7; }
.count-card.approved { --tone: #2563eb; --tint: #dbeafe; }
.count-card.converted { --tone: #16a34a; --tint: #dcfce7; }
.count-card.rejected { --tone: #dc2626; --tint: #fee2e2; }
.count-card.cancelled { --tone: #94a3b8; --tint: #f1f5f9; }
.count-icon { display: grid; width: 36px; height: 36px; flex: 0 0 auto; place-items: center; border-radius: 10px; color: var(--tone); background: var(--tint); }
.count-text { display: flex; flex-direction: column; }
.count-text strong { font-size: 1.4rem; line-height: 1.1; }
.count-text span { color: #596475; font-size: 0.82rem; }
.count-card.active { background: var(--tint); box-shadow: 0 0 0 1px var(--tone) inset; }
.data-panel { overflow: hidden; margin-top: 16px; border: 1px solid #dde4d1; border-radius: 14px; background: #fff; box-shadow: 0 5px 18px rgba(31, 41, 55, 0.055); }
.maintenance-toolbar { padding: 13px 17px; border: 0; border-bottom: 1px solid #e8ecf0; border-radius: 0; background: #fff; }
.workspace-heading { display: flex; flex-direction: column; gap: 3px; }
.workspace-heading span { color: #344054; font-size: 1rem; font-weight: 800; }
.workspace-heading small { color: #8a93a2; font-size: 0.82rem; }
.maintenance-toolbar :deep(.new-document) { border-color: #9cc10a; background: #9cc10a; color: #253000; }
.table-shell { height: 650px; }
.req-filter { width: 200px; }
.toolbar-end { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.suggest-toggle { display: inline-flex; align-items: center; gap: 8px; color: #475569; font-size: 0.88rem; cursor: pointer; }
.advice-top { display: inline-flex; align-items: center; gap: 8px; }
.advice-reason { color: #5b6677; line-height: 1.3; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.code-pill { display: inline-flex; padding: 4px 8px; border-radius: 6px; color: #315f7d; background: #e8f5fb; font-size: 0.78rem; font-weight: 800; }
.row-actions { display: flex; gap: 2px; }
.muted { color: #8a93a2; }
.cell-stack { display: flex; flex-direction: column; align-items: flex-start; gap: 3px; min-width: 0; }
.desc { line-height: 1.3; }
.qty { font-size: 1rem; }
.who { font-weight: 600; }
.date-line, .origin-line { display: inline-flex; align-items: center; gap: 6px; }
.date-line i, .origin-line i { color: #8a93a2; font-size: 0.82rem; }
.chip { display: inline-flex; align-items: center; gap: 5px; max-width: 100%; padding: 2px 9px; border-radius: 999px; font-size: 0.78rem; font-weight: 650; white-space: nowrap; }
.chip-row { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; max-width: 100%; }
.chip.customer { max-width: 100%; overflow: hidden; text-overflow: ellipsis; }
.chip.more { color: #475569; background: #e8ecf0; }
.chip i { font-size: 0.72rem; }
.chip.customer { color: #475569; background: #f1f5f9; }
.chip.order { color: #3f5a00; background: #ecf6c8; }
.chip.of { color: #166534; background: #dcfce7; }
.chip.late { color: #b42318; background: #fee2e2; }
.chip.soon { color: #92400e; background: #fef3c7; }
@media (max-width: 900px) { .count-row { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 680px) { .page-toolbar { align-items: flex-start; flex-direction: column; } .req-filter { width: 100%; } }
</style>

<!-- Estilos de los diálogos: van fuera de la tabla (teleport), así que no pueden ser "scoped". -->
<style>
.kiwik-dialog .dlg-scroll { max-height: calc(100vh - 17rem); overflow-y: auto; }
.kiwik-dialog .code-pill { display: inline-flex; padding: 4px 8px; border-radius: 6px; color: #315f7d; background: #e8f5fb; font-size: 0.78rem; font-weight: 800; }
.kiwik-dialog .muted { color: #8a93a2; }
.kiwik-dialog .batch-note { margin-top: 0.8rem; }
.kiwik-dialog .batch-table .ok { color: #15803d; font-weight: 650; }
.kiwik-dialog .batch-table .bad { color: #b42318; font-weight: 650; }
.kiwik-dialog .req-form { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1.2rem 1rem; padding-top: 0.4rem; }
.kiwik-dialog .req-form .wide-field { grid-column: 1 / -1; }
.kiwik-dialog .decision-title { margin: 0 0 0.8rem; }
.kiwik-dialog .req-error { display: block; margin-top: 0.3rem; color: #c0392b; }
@media (max-width: 700px) { .kiwik-dialog .req-form { grid-template-columns: 1fr; } }
</style>
