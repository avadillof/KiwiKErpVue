<template>
  <main class="mrp-page">
    <header class="page-toolbar">
      <div class="toolbar-title">
        <span class="toolbar-icon"><i class="pi pi-calculator"></i></span>
        <div>
          <span class="breadcrumb">KiwiKERP / Fabricación</span>
          <h1>Necesidades de fabricación (MRP)</h1>
          <p>Pedidos de cliente pendientes de artículos de fabricación (unidad «Unidad») menos stock, OF abiertas y solicitudes ya hechas. Solo propone: tú eliges qué solicitar. Las fechas de lanzamiento son una estimación: el plan real de la OF decide las fechas exactas.</p>
        </div>
      </div>
      <div class="toolbar-actions">
        <Button label="Fabricación" icon="pi pi-arrow-left" text severity="secondary" @click="router.push({ name: 'Fabricacion' })" />
      </div>
    </header>

    <section class="data-panel">
      <Toolbar class="maintenance-toolbar">
        <template #start>
          <div class="mrp-controls">
            <FloatLabel variant="on"><Select id="mrpDays" v-model="days" :options="MRP_HORIZONS" optionLabel="label" optionValue="value" class="mrp-days" :disabled="loading" @change="load" /><label for="mrpDays">Horizonte de entrega</label></FloatLabel>
            <Button icon="pi pi-refresh" label="Recalcular" size="small" outlined :loading="loading" @click="load" />
            <small v-if="result" class="muted">{{ result.lines }} línea(s) de pedido revisadas · hoy {{ formatDate(result.today) }}</small>
          </div>
        </template>
        <template #end>
          <Button label="Necesidades de material" icon="pi pi-box" size="small" outlined severity="secondary" class="mr-2" @click="router.push({ name: 'FabricacionNecesidades' })" />
          <Button label="Descartadas" icon="pi pi-eye-slash" size="small" outlined severity="secondary" :badge="result?.dismissedLines ? String(result.dismissedLines) : undefined" class="mr-2" @click="openDismissed" />
          <Button class="new-document" label="Crear solicitudes" icon="pi pi-inbox" size="small" :disabled="!selected.length || loading" @click="openCreate" />
        </template>
      </Toolbar>

      <div v-if="error" class="mrp-state mrp-error"><i class="pi pi-exclamation-triangle"></i><span>{{ error }}</span></div>
      <template v-else>
        <div v-if="issues.length" class="mrp-warning mrp-issues-bar">
          <i class="pi pi-exclamation-triangle"></i>
          <span><b>{{ issues.length }} incidencia(s) en el cálculo</b> · {{ issueSummary }}</span>
          <Button label="Ver detalle" icon="pi pi-list" size="small" text severity="warn" class="ml-auto" @click="issuesVisible = true" />
        </div>
        <DataTable v-model:expandedRows="expanded" :value="result?.proposals ?? []" dataKey="productId" size="small" stripedRows :loading="loading" class="mrp-table">
          <template #empty><div class="mrp-state"><i class="pi pi-check-circle"></i> No hay necesidades: los pedidos del horizonte están cubiertos.</div></template>
          <!-- Casillas propias: la elegibilidad la marca el backend (requestable), no el texto de la etiqueta. Las no solicitables se ven pero no se marcan. -->
          <Column style="width: 48px">
            <template #header>
              <Checkbox :modelValue="allSelectableChecked" :indeterminate="someSelectableChecked && !allSelectableChecked" binary :disabled="!selectableProposals.length || loading"
                aria-label="Seleccionar todas las necesidades solicitables" @update:modelValue="toggleAll" />
            </template>
            <template #body="{ data }">
              <Checkbox :modelValue="selectedIds.includes(data.productId)" binary :disabled="!data.requestable || loading" :aria-label="`Seleccionar ${data.productCode}`" @update:modelValue="(v: boolean) => toggleOne(data, v)" />
            </template>
          </Column>
          <Column expander style="width: 48px" />
          <Column header="Artículo" style="min-width: 260px">
            <template #body="{ data }"><strong>{{ data.productCode }}</strong><small v-if="data.productDescription" class="muted"> · {{ data.productDescription }}</small></template>
          </Column>
          <Column header="Suministro" style="width: 170px">
            <template #body="{ data }">
              <small class="muted">{{ MRP_STRATEGY_LABELS[data.strategy] ?? data.strategy }}</small>
              <Tag v-if="!data.requestable" v-tooltip.top="'Fabricación externa: las solicitudes y órdenes son internas, así que todavía no se puede solicitar desde aquí.'" severity="warn" value="No solicitable" class="ml-1" />
            </template>
          </Column>
          <Column header="Demanda" style="width: 110px" headerClass="text-right" bodyClass="text-right"><template #body="{ data }"><span v-tooltip.top="'Suma de lo pendiente de servir de todos los pedidos del horizonte para este artículo. Despliega la fila para ver cada pedido.'">{{ formatQuantity(data.demand) }}</span></template></Column>
          <Column header="Cubierto" style="width: 130px" headerClass="text-right" bodyClass="text-right"><template #body="{ data }">
            <div class="cov-cell" v-tooltip.top="mrpCoverageText(data, formatQuantity)">
              <span>{{ formatQuantity(data.covered) }}</span>
              <div class="cov-bar"><i :style="{ width: coveragePercent(data) + '%' }"></i></div>
            </div>
          </template></Column>
          <Column header="A fabricar" style="width: 120px" headerClass="text-right" bodyClass="text-right"><template #body="{ data }"><Tag :value="formatQuantity(data.quantity)" severity="success" class="make-tag" /></template></Column>
          <Column header="Se necesita" style="width: 125px"><template #body="{ data }">{{ data.neededDate ? formatDate(data.neededDate) : "Sin fecha" }}</template></Column>
          <Column header="Lanzamiento estimado (aprox.)" style="width: 150px">
            <template #body="{ data }"><span v-tooltip.top="`Si se aprueba ya, se podría lanzar el ${formatDate(data.estimatedRelease)}. Plazo estimado de la ruta: ${data.leadDays} d (jornada de 8 h, sin turnos ni festivos concretos); fin previsto ${formatDate(data.estimatedEnd)}. El plan real, cuando exista la OF, puede dar otra fecha.`">{{ formatDate(data.estimatedRelease) }}</span><small v-if="data.leadDays" class="muted"> → {{ formatDate(data.estimatedEnd) }}</small></template>
          </Column>
          <Column header="Fecha límite (aprox.)" style="width: 125px"><template #body="{ data }"><span v-tooltip.top="'Último día para lanzar la OF y llegar a la fecha de entrega (entrega menos el plazo estimado de la ruta, sin turnos ni festivos concretos).'">{{ data.releaseDate ? formatDate(data.releaseDate) : "—" }}</span></template></Column>
          <Column header="Situación" style="width: 140px">
            <template #body="{ data }">
              <Tag v-if="mrpTiming(data) === 'late'" severity="danger" value="Va tarde" />
              <Tag v-else-if="mrpTiming(data) === 'undated'" severity="secondary" value="Sin fecha" />
              <Tag v-else severity="success" value="A tiempo" />
            </template>
          </Column>
          <Column header="" style="width: 56px" bodyClass="text-right">
            <template #body="{ data }"><Button icon="pi pi-ellipsis-v" text rounded severity="secondary" :title="`Acciones de ${data.productCode}`" :disabled="loading" @click="openRowMenu($event, data)" /></template>
          </Column>
          <template #expansion="{ data }">
            <div class="mrp-detail">
              <div class="mrp-chips">
                <span class="mrp-chip"><i class="pi pi-box"></i> Stock libre <b>{{ formatQuantity(Math.max(0, data.freeStock ?? data.stock)) }}</b></span>
                <span v-if="Number(data.conditioned) > 0" class="mrp-chip"><i class="pi pi-verified"></i> Pendiente de certificado <b>{{ formatQuantity(data.conditioned) }}</b></span>
                <span v-if="Number(data.laboratory) > 0" class="mrp-chip"><i class="pi pi-truck"></i> En laboratorio, no disponible <b>{{ formatQuantity(data.laboratory) }}</b> {{ data.laboratoryForecast }}</span>
                <span class="mrp-chip"><i class="pi pi-cog"></i> OF abiertas <b>{{ formatQuantity(data.openOrders) }}</b></span>
                <span class="mrp-chip"><i class="pi pi-inbox"></i> Solicitudes <b>{{ formatQuantity(data.requests) }}</b></span>
                <span class="mrp-chip total"><i class="pi pi-calculator"></i> Demanda {{ formatQuantity(data.demand) }} − cubierto {{ formatQuantity(data.covered) }} = <b>{{ formatQuantity(data.demand - data.covered) }} sin cubrir</b></span>
              </div>
              <DataTable :value="data.demandLines?.length ? data.demandLines : data.shortfalls" size="small" stripedRows class="mrp-inner" sortField="orderCode" :sortOrder="-1"
                paginator :rows="10" :rowsPerPageOptions="[10, 25, 50]" :alwaysShowPaginator="false"
                paginatorTemplate="RowsPerPageDropdown FirstPageLink PrevPageLink CurrentPageReport NextPageLink LastPageLink"
                currentPageReportTemplate="{first}–{last} de {totalRecords} pedidos">
                <Column field="orderCode" header="Pedido" sortable style="width: 140px"><template #body="{ data: s }"><strong>{{ s.orderCode }}</strong></template></Column>
                <Column field="customer" header="Cliente" />
                <Column field="date" header="Entrega" sortable style="width: 120px"><template #body="{ data: s }">{{ s.date ? formatDate(s.date) : "Sin fecha" }}</template></Column>
                <template v-if="data.demandLines?.length">
                  <Column header="Pedido" style="width: 100px" headerClass="text-right" bodyClass="text-right"><template #body="{ data: s }">{{ formatQuantity(s.quantity) }}</template></Column>
                  <Column header="Reservado" style="width: 110px" headerClass="text-right" bodyClass="text-right"><template #body="{ data: s }">{{ formatQuantity(s.reserved) }}</template></Column>
                  <Column header="Stock / OF / solic." style="width: 140px" headerClass="text-right" bodyClass="text-right"><template #body="{ data: s }">{{ formatQuantity(s.fromPool) }}</template></Column>
                  <Column header="Sin cubrir" style="width: 110px" headerClass="text-right" bodyClass="text-right"><template #body="{ data: s }"><strong :class="{ 'miss-zero': !Number(s.missing) }">{{ formatQuantity(s.missing) }}</strong></template></Column>
                  <Column header="Estado" style="width: 110px"><template #body="{ data: s }"><Tag :value="Number(s.missing) > 0 ? 'Falta' : 'Cubierta'" :severity="Number(s.missing) > 0 ? 'warn' : 'success'" rounded /></template></Column>
                </template>
                <Column v-else header="Sin cubrir" style="width: 120px" headerClass="text-right" bodyClass="text-right"><template #body="{ data: s }">{{ formatQuantity(s.quantity) }}</template></Column>
              </DataTable>
            </div>
          </template>
        </DataTable>
      </template>
    </section>

    <PnResumenMrp :result="result" />

    <Dialog v-model:visible="createVisible" modal header="Crear solicitudes de fabricación" :style="{ width: 'min(620px, 97vw)' }" :draggable="false" class="kiwik-dialog">
      <div class="dialog-intro"><i class="pi pi-info-circle"></i><p>Se creará una solicitud <b>pendiente de aprobar</b> por cada artículo seleccionado ({{ selected.length }}), con la cantidad y la fecha recalculadas ahora. No se crea ninguna orden.</p></div>
      <FloatLabel variant="on"><Select id="mrpLocation" v-model="locationId" :options="locationOptions" optionLabel="label" optionValue="pkid" filter class="w-full" :disabled="creating || !locationOptions.length" /><label for="mrpLocation">Ubicación de destino *</label></FloatLabel>
      <small v-if="!locationId" class="mrp-field-error"><i class="pi pi-exclamation-circle"></i> {{ locationOptions.length ? 'Selecciona la ubicación de destino para continuar.' : 'No hay ubicaciones de almacenamiento activas disponibles.' }}</small>
      <template #footer>
        <div class="dialog-footer">
          <div class="kiwik-separator"></div>
          <div>
            <Button label="Cancelar" text severity="secondary" :disabled="creating" @click="createVisible = false" />
            <Button label="Crear solicitudes" icon="pi pi-check" :loading="creating" :disabled="creating || !locationId" @click="create" />
          </div>
        </div>
      </template>
    </Dialog>

    <Dialog v-model:visible="issuesVisible" modal header="Incidencias del cálculo" :style="{ width: 'min(1100px, 97vw)' }" :draggable="false" class="kiwik-dialog">
      <div class="issues-filters">
        <Select v-model="issueType" :options="issueTypeOptions" optionLabel="label" optionValue="value" placeholder="Todos los tipos" showClear class="issues-type" />
        <InputText v-model="issueSearch" placeholder="Buscar artículo, pedido o cliente" class="issues-search" />
        <small class="muted">{{ filteredIssues.length }} de {{ issues.length }}</small>
      </div>
      <DataTable :value="filteredIssues" size="small" stripedRows paginator :rows="10" :rowsPerPageOptions="[10, 25, 50]" class="issues-table">
        <template #empty><div class="mrp-state"><i class="pi pi-check-circle"></i> Ninguna incidencia con esos filtros.</div></template>
        <Column header="Tipo" style="width: 190px"><template #body="{ data }"><Tag :value="MRP_ISSUE_LABELS[data.type] ?? data.type" :severity="data.type === 'NO_ROUTE' ? 'warn' : data.type === 'LABORATORY' ? 'info' : 'secondary'" /></template></Column>
        <Column header="Artículo" style="min-width: 200px"><template #body="{ data }"><strong>{{ data.productCode }}</strong><small v-if="data.productDescription" class="muted"> · {{ data.productDescription }}</small></template></Column>
        <Column header="Pedido" style="width: 130px"><template #body="{ data }">{{ data.orderCode || "—" }}</template></Column>
        <Column header="Cliente" style="min-width: 160px"><template #body="{ data }">{{ data.customer || "—" }}</template></Column>
        <Column field="detail" header="Qué ocurre" style="min-width: 260px" />
        <Column header="" style="width: 56px" bodyClass="text-right">
          <template #body="{ data }"><Button v-if="data.lineId" icon="pi pi-ellipsis-v" text rounded severity="secondary" title="Acciones de la incidencia" @click="openIssueMenu($event, data)" /></template>
        </Column>
      </DataTable>
      <template #footer>
        <div class="dialog-footer">
          <div class="kiwik-separator"></div>
          <div><Button label="Cerrar" text severity="secondary" @click="issuesVisible = false" /></div>
        </div>
      </template>
    </Dialog>

    <Menu ref="rowMenu" :model="rowMenuItems" popup />
    <Menu ref="issueMenu" :model="issueMenuItems" popup />

    <Dialog v-model:visible="dismissVisible" modal :header="dismissIssue ? `Descartar línea · ${dismissIssue.orderCode ?? ''} · ${dismissIssue.productCode}` : `Descartar necesidad · ${dismissTarget?.productCode ?? ''}`" :style="{ width: 'min(640px, 97vw)' }" :draggable="false" class="kiwik-dialog">
      <Message severity="info" :closable="false" icon="pi pi-info-circle">
        <template v-if="dismissIssue">Se descartará esta línea del pedido {{ dismissIssue.orderCode }}: dejará de dar incidencia y de calcularse en el MRP. No cambia el pedido ni crea nada, y se puede restaurar.</template>
        <template v-else>Descartar solo oculta del MRP lo que falta hoy de este artículo ({{ formatQuantity(dismissTarget?.quantity ?? 0) }} uds.). No cambia el pedido ni crea nada, y se puede restaurar.</template>
      </Message>
      <div class="dismiss-options">
        <p><i class="pi pi-times-circle"></i> <b>Si ya no se quiere fabricar</b>, cambia o anula la línea del pedido de venta correspondiente: así la necesidad desaparece del todo.</p>
        <p><i class="pi pi-warehouse"></i> <b>Si se sirve desde stock</b>, reserva o sirve esa línea desde stock: el MRP la contará como cubierta.</p>
        <p class="muted">Si la línea se anula, se sirve o se reserva, el descarte se queda sin efecto solo. Si el pedido crece, lo nuevo vuelve a salir.</p>
      </div>
      <div class="dismiss-reason">
        <label for="mrp-dismiss-reason">Motivo del descarte<span class="required">*</span></label>
        <Textarea id="mrp-dismiss-reason" v-model="dismissReason" rows="3" maxlength="300" :invalid="dismissTouched && dismissReason.trim().length < 5" placeholder="Por qué se descarta (mínimo 5 caracteres)" />
        <small class="muted">{{ dismissReason.length }}/300</small>
      </div>
      <template #footer>
        <div class="dialog-footer">
          <div class="kiwik-separator"></div>
          <div>
            <Button label="Cancelar" text severity="secondary" :disabled="dismissing" @click="dismissVisible = false" />
            <Button :label="dismissIssue ? 'Descartar línea' : 'Descartar necesidad'" icon="pi pi-eye-slash" :loading="dismissing" :disabled="dismissing" @click="dismiss" />
          </div>
        </div>
      </template>
    </Dialog>

    <Dialog v-model:visible="dismissedVisible" modal header="Necesidades descartadas" :style="{ width: 'min(960px, 97vw)' }" :draggable="false" class="kiwik-dialog">
      <div v-if="dismissedLoading" class="mrp-state"><i class="pi pi-spin pi-spinner"></i> Cargando…</div>
      <DataTable v-else :value="dismissals" size="small" dataKey="id" stripedRows scrollable scrollHeight="50vh">
        <template #empty><div class="mrp-state"><i class="pi pi-check-circle"></i> No hay necesidades descartadas.</div></template>
        <Column header="Artículo" style="min-width: 200px"><template #body="{ data }"><strong>{{ data.productCode }}</strong><small v-if="data.productDescription" class="muted"> · {{ data.productDescription }}</small></template></Column>
        <Column field="orderCode" header="Pedido" style="width: 130px" />
        <Column header="Descartado" style="width: 110px" headerClass="text-right" bodyClass="text-right"><template #body="{ data }">{{ formatQuantity(data.dismissed) }}</template></Column>
        <Column header="Estado" style="width: 130px"><template #body="{ data }"><Tag :severity="data.effective ? 'warn' : 'secondary'" :value="data.effective ? 'Oculta ' + formatQuantity(data.hidden) : 'Sin efecto'" v-tooltip.top="data.effective ? 'Sigue ocultando esta cantidad del MRP.' : 'La línea ya no tiene pendiente (anulada, servida o cubierta).'" /></template></Column>
        <Column field="reason" header="Motivo" style="min-width: 200px" />
        <Column header="Quién y cuándo" style="width: 170px"><template #body="{ data }"><small>{{ data.createdBy || "—" }}<br />{{ data.createdAt ? formatDate(data.createdAt) : "" }}</small></template></Column>
        <Column header="" style="width: 56px" bodyClass="text-right"><template #body="{ data }"><Button icon="pi pi-undo" text rounded severity="secondary" title="Restaurar: vuelve a proponerse" :loading="restoringId === data.id" :disabled="restoringId !== null" @click="restore(data)" /></template></Column>
      </DataTable>
      <template #footer>
        <div class="dialog-footer">
          <div class="kiwik-separator"></div>
          <div><Button label="Cerrar" text severity="secondary" @click="dismissedVisible = false" /></div>
        </div>
      </template>
    </Dialog>
  </main>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useRouter } from "vue-router";
import { useToast } from "primevue/usetoast";
import Button from "primevue/button";
import Checkbox from "primevue/checkbox";
import Column from "primevue/column";
import DataTable from "primevue/datatable";
import Dialog from "primevue/dialog";
import InputText from "primevue/inputtext";
import Menu from "primevue/menu";
import Message from "primevue/message";
import Textarea from "primevue/textarea";
import FloatLabel from "primevue/floatlabel";
import Select from "primevue/select";
import Tag from "primevue/tag";
import Toolbar from "primevue/toolbar";
import { useCompanyStore } from "@/stores/companyStore";
import PnResumenMrp from "./Pn_ResumenMrp.vue";
import { formatQuantity, ordGet, ordMessage, ordPost } from "@/services/Fabricacion/ordersApi";
import { MRP_HORIZONS, MRP_STRATEGY_LABELS, mrpCoverageText, mrpTiming, MRP_ISSUE_LABELS, type MrpDismissal, type MrpIssue, type MrpProposal, type MrpResult } from "@/services/Fabricacion/mrpApi";

const router = useRouter();
const toast = useToast();
const companyStore = useCompanyStore();
const notify = (severity: string, summary: string, detail?: string) =>
  toast.add({ severity: severity as any, summary, detail, life: companyStore.companyInfo.toastDuration ?? 3000 });
const formatDate = (value?: string | null) => (value ? value.substring(0, 10).split("-").reverse().join("/") : "");

const days = ref(30);
const loading = ref(false);
const error = ref("");
const result = ref<MrpResult | null>(null);
// Selección por artículo. Sólo se puede marcar lo que el backend declara solicitable (la fabricación externa no); «Seleccionar todo» marca sólo esas filas.
const selectedIds = ref<number[]>([]);
const selectableProposals = computed(() => (result.value?.proposals ?? []).filter((p) => p.requestable === true));
const selected = computed(() => selectableProposals.value.filter((p) => selectedIds.value.includes(p.productId)));
const allSelectableChecked = computed(() => selectableProposals.value.length > 0 && selected.value.length === selectableProposals.value.length);
const someSelectableChecked = computed(() => selected.value.length > 0);
function toggleOne(p: MrpProposal, checked: boolean) {
  if (!p.requestable) return;
  const without = selectedIds.value.filter((id) => id !== p.productId);
  selectedIds.value = checked ? [...without, p.productId] : without;
}
function toggleAll(checked: boolean) {
  selectedIds.value = checked ? selectableProposals.value.map((p) => p.productId) : [];
}
const expanded = ref<Record<string, boolean>>({});
const coveragePercent = (p: MrpProposal) => (p.demand > 0 ? Math.min(100, Math.max(0, Math.round((p.covered / p.demand) * 100))) : 0);

async function load() {
  loading.value = true;
  error.value = "";
  try {
    result.value = await ordGet<MrpResult>("/WebGetManufacturingMrp", { days: days.value });
    // Al recalcular se conserva lo marcado que siga siendo solicitable; lo que ha desaparecido o ha dejado de serlo se desmarca.
    const eligible = new Set(selectableProposals.value.map((p) => p.productId));
    selectedIds.value = selectedIds.value.filter((id) => eligible.has(id));
    expanded.value = {};
  } catch (e) {
    result.value = null;
    selectedIds.value = [];
    error.value = `No se pudieron calcular las necesidades. ${ordMessage(e)}`;
  } finally {
    loading.value = false;
  }
}
onMounted(load);

// ------------------------------------------------------------------------------------------ crear solicitudes
const createVisible = ref(false);
const creating = ref(false);
const locationId = ref<number | null>(null);
const locationOptions = ref<any[]>([]);

async function openCreate() {
  try {
    locationOptions.value = await ordGet<any[]>("/WebGetManufacturingOrderLocations");
  } catch (e) {
    return notify("error", "No se pudieron cargar las ubicaciones", ordMessage(e));
  }
  if (!locationOptions.value.some((option) => option.pkid === locationId.value)) {
    locationId.value = locationOptions.value.length === 1 ? locationOptions.value[0].pkid : null;
  }
  createVisible.value = true;
}

/** Crea las solicitudes y cierra el diálogo; la lista se recalcula (lo recién solicitado ya cuenta como cubierto). */
async function create() {
  if (!locationId.value || creating.value) return;
  creating.value = true;
  try {
    const res = await ordPost<{ created: string[]; skippedProductIds: string[] }>("/WebCreateManufacturingRequestsFromMrp", {
      days: days.value, locationId: locationId.value, productIds: selected.value.map((p) => p.productId),
    });
    const skipped = res.skippedProductIds.length;
    notify(skipped ? "warn" : "success", `${res.created.length} solicitud(es) creada(s)`,
      skipped ? `${skipped} artículo(s) ya no tenían necesidad y se han omitido.` : res.created.join(", "));
    createVisible.value = false;
  } catch (e) {
    notify("error", "No se crearon las solicitudes; no se ha guardado nada", ordMessage(e));
  } finally {
    creating.value = false;
    await load();
  }
}

// ------------------------------------------------------------------------------------------ incidencias del cálculo
const issuesVisible = ref(false);
const issueType = ref<string | null>(null);
const issueSearch = ref("");
// Con un Back anterior (sin detalle) se muestran los textos de aviso como incidencias genéricas.
const issues = computed<MrpIssue[]>(() => result.value?.issues
  ?? (result.value?.warnings ?? []).map((w) => ({ type: "OTHER", productCode: "", productDescription: null, orderCode: null, customer: null, detail: w })));
const issueTypeOptions = computed(() => [...new Set(issues.value.map((i) => i.type))].map((t) => ({ value: t, label: MRP_ISSUE_LABELS[t] ?? t })));
const issueSummary = computed(() => issueTypeOptions.value
  .map((o) => `${issues.value.filter((i) => i.type === o.value).length} ${o.label.toLowerCase()}`).join(" · "));
const filteredIssues = computed(() => {
  const q = issueSearch.value.trim().toLowerCase();
  return issues.value.filter((i) => (!issueType.value || i.type === issueType.value)
    && (!q || [i.productCode, i.productDescription, i.orderCode, i.customer].some((v) => (v ?? "").toLowerCase().includes(q))));
});

// ------------------------------------------------------------------------------------------ descartar necesidades
const rowMenu = ref<any>(null);
const menuRow = ref<MrpProposal | null>(null);
const rowMenuItems = computed(() => [{ label: "Descartar necesidad", icon: "pi pi-eye-slash", command: () => openDismiss(menuRow.value) }]);
function openRowMenu(event: Event, row: MrpProposal) {
  menuRow.value = row;
  rowMenu.value?.toggle(event);
}

const dismissVisible = ref(false);
const dismissing = ref(false);
const dismissTouched = ref(false);
const dismissReason = ref("");
const dismissTarget = ref<MrpProposal | null>(null);
const dismissIssue = ref<MrpIssue | null>(null);
const issueMenu = ref<any>(null);
const menuIssue = ref<MrpIssue | null>(null);
const issueMenuItems = computed(() => [{ label: "Descartar línea del pedido", icon: "pi pi-eye-slash", command: () => openDismissIssue(menuIssue.value) }]);
function openIssueMenu(event: Event, issue: MrpIssue) {
  menuIssue.value = issue;
  issueMenu.value?.toggle(event);
}
function openDismissIssue(issue: MrpIssue | null) {
  if (!issue?.lineId) return;
  dismissIssue.value = issue;
  dismissTarget.value = null;
  dismissReason.value = "";
  dismissTouched.value = false;
  dismissVisible.value = true;
}
function openDismiss(row: MrpProposal | null) {
  if (!row) return;
  dismissIssue.value = null;
  dismissTarget.value = row;
  dismissReason.value = "";
  dismissTouched.value = false;
  dismissVisible.value = true;
}
/** Una única petición; al terminar se cierra el diálogo y se recalcula. Si falla, se conserva el motivo para reintentar. */
async function dismiss() {
  dismissTouched.value = true;
  if (dismissing.value || (!dismissTarget.value && !dismissIssue.value) || dismissReason.value.trim().length < 5) return;
  dismissing.value = true;
  try {
    const issue = dismissIssue.value;
    const res = issue
      ? await ordPost<{ dismissedLines: number; units: number | string }>("/WebDismissManufacturingMrpLine", { lineId: issue.lineId, reason: dismissReason.value.trim() })
      : await ordPost<{ dismissedLines: number; units: number | string }>("/WebDismissManufacturingMrp", {
          days: days.value, productIds: [dismissTarget.value!.productId], reason: dismissReason.value.trim(),
        });
    dismissVisible.value = false;
    const code = issue ? issue.productCode : dismissTarget.value!.productCode;
    notify(res.dismissedLines ? "success" : "warn", res.dismissedLines ? (issue ? "Línea descartada" : "Necesidad descartada") : "Nada que descartar",
      res.dismissedLines ? `${code}: ${formatQuantity(res.units)} uds. ocultas. Puedes restaurarlas en «Descartadas».` : "Esa necesidad ya no estaba propuesta.");
    void load();
  } catch (e) {
    notify("error", "No se pudo descartar; no se ha guardado nada", ordMessage(e));
  } finally {
    dismissing.value = false;
  }
}

const dismissedVisible = ref(false);
const dismissedLoading = ref(false);
const dismissals = ref<MrpDismissal[]>([]);
const restoringId = ref<number | null>(null);
async function loadDismissals() {
  dismissedLoading.value = true;
  try {
    dismissals.value = (await ordGet<{ dismissals: MrpDismissal[] }>("/WebGetManufacturingMrpDismissals")).dismissals;
  } catch (e) {
    dismissals.value = [];
    notify("error", "No se pudieron cargar los descartes", ordMessage(e));
  } finally {
    dismissedLoading.value = false;
  }
}
function openDismissed() {
  dismissedVisible.value = true;
  void loadDismissals();
}
async function restore(item: MrpDismissal) {
  if (restoringId.value !== null) return;
  restoringId.value = item.id;
  try {
    await ordPost(`/WebRestoreManufacturingMrpDismissal/${item.id}`, {});
    notify("success", "Descarte restaurado", `${item.productCode} vuelve a proponerse en el MRP si sigue haciendo falta.`);
    await loadDismissals();
    void load();
  } catch (e) {
    notify("error", "No se pudo restaurar", ordMessage(e));
  } finally {
    restoringId.value = null;
  }
}
</script>

<style scoped>
.dismiss-options { display: grid; gap: .5rem; margin: .9rem 0; padding: .75rem 1rem; border-left: 4px solid #9cc10a; border-radius: 8px; background: var(--p-surface-50, #f8fafc); }
.dismiss-options p { margin: 0; display: flex; gap: .5rem; align-items: baseline; }
.dismiss-options i { color: #7d9c08; }
.dismiss-reason { display: grid; gap: .35rem; }
.mrp-issues-bar { align-items: center; }
.issues-filters { display: flex; gap: .75rem; align-items: center; flex-wrap: wrap; margin-bottom: .75rem; }
.issues-type { min-width: 220px; }
.issues-search { min-width: 260px; }
.dismiss-reason label { font-weight: 600; }
.required { color: var(--p-red-500, #ef4444); margin-left: .15rem; }
.mrp-page { width: 100%; padding: 18px 16px 94px; color: #243044; background: linear-gradient(180deg, #f7faf1 0%, #fff 32%); }
.page-toolbar { position: relative; overflow: hidden; display: flex; align-items: center; justify-content: space-between; gap: 24px; padding: 18px 20px; border: 1px solid #dfe8c8; border-radius: 15px; background: #fff; box-shadow: 0 6px 18px rgba(31, 41, 55, 0.055); }
.toolbar-title { display: flex; align-items: center; gap: 15px; }
.toolbar-icon { display: grid; width: 50px; height: 50px; flex: 0 0 auto; place-items: center; border-radius: 13px; color: #fff; background: linear-gradient(135deg, #42b99b, #16846e); box-shadow: 0 7px 16px rgba(22, 132, 110, 0.22); }
.breadcrumb { color: #7d9e0b; font-size: 0.76rem; font-weight: 750; }
.toolbar-title h1 { margin: 2px 0 0; font-size: 1.45rem; }
.toolbar-title p { margin: 3px 0 0; color: #778192; font-size: 0.84rem; }
.toolbar-actions { display: flex; align-items: center; gap: 7px; }
.data-panel { overflow: hidden; margin-top: 16px; border: 1px solid #dde4d1; border-radius: 14px; background: #fff; box-shadow: 0 5px 18px rgba(31, 41, 55, 0.055); }
.maintenance-toolbar { padding: 13px 17px; border: 0; border-bottom: 1px solid #e8ecf0; border-radius: 0; background: #fff; }
.maintenance-toolbar :deep(.new-document) { border-color: #9cc10a; background: #9cc10a; color: #253000; }
.mrp-controls { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
.mrp-days { width: 170px; }
.mrp-state { display: flex; align-items: center; gap: 8px; padding: 1.4rem; color: #8a93a2; }
.mrp-error { color: #c0392b; }
.mrp-warning { display: flex; gap: 8px; align-items: flex-start; margin: 10px 16px 0; padding: 9px 12px; border: 1px solid #f3dca8; border-radius: 9px; color: #8a5a14; background: #fff8e8; font-size: 0.84rem; }
.mrp-detail { padding: 10px 16px 14px 60px; display: flex; flex-direction: column; gap: 10px; background: #f9fbf4; border-top: 1px solid #e6edd3; }
.mrp-chips { display: flex; gap: 8px; flex-wrap: wrap; }
.mrp-chip { display: inline-flex; align-items: center; gap: 6px; padding: 4px 11px; border: 1px solid #dfe8c8; border-radius: 999px; background: #fff; font-size: 0.82rem; color: #4a566b; }
.mrp-chip i { color: #7d9c08; }
.mrp-chip.total { margin-left: auto; border-color: #f3dca8; background: #fff8e8; color: #8a5a14; }
.mrp-chip.total i { color: #c27f0a; }
.mrp-inner :deep(.p-paginator) { justify-content: flex-end; padding: 6px 4px 0; background: transparent; font-size: 0.82rem; }
.mrp-table :deep(th.text-right .p-datatable-column-header-content), .mrp-inner :deep(th.text-right .p-datatable-column-header-content) { justify-content: flex-end; }
.mrp-table :deep(.p-datatable-thead > tr > th) { font-weight: 600; color: #3b475c; background: #f6f9ef; }
.cov-cell { display: inline-flex; flex-direction: column; align-items: flex-end; gap: 3px; min-width: 70px; }
.cov-bar { width: 70px; height: 4px; border-radius: 99px; background: #e6ebd8; overflow: hidden; }
.cov-bar i { display: block; height: 100%; border-radius: 99px; background: #9cc10a; }
.make-tag { font-weight: 700; min-width: 2.2rem; justify-content: center; }
.miss-zero { color: #9aa5b5; font-weight: 400; }
.muted { color: #8a93a2; }
@media (max-width: 680px) { .page-toolbar { align-items: flex-start; flex-direction: column; } }
</style>

<style>
.kiwik-dialog .mrp-field-error { display: block; margin-top: 0.3rem; color: #c0392b; }
</style>
