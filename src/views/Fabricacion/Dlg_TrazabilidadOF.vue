<template>
  <Dialog v-model:visible="visible" modal :header="header" :style="{ width: 'min(1320px, 97vw)', height: 'min(780px, 92vh)' }" :draggable="false" class="kiwik-dialog trace-dialog">
    <div v-if="loading" class="trace-state"><i class="pi pi-spin pi-spinner"></i> Cargando trazabilidad…</div>
    <div v-else-if="error" class="trace-state trace-error"><i class="pi pi-exclamation-triangle"></i> {{ error }}</div>
    <template v-else-if="trace">
      <div class="trace-head">
        <div class="trace-head-main">
          <span class="trace-head-icon"><i class="pi pi-box"></i></span>
          <div>
            <div class="trace-product">{{ trace.productCode }} <span>{{ trace.productDescription }}</span></div>
            <div class="trace-meta">
              <Tag :value="ORDER_STATUS_LABELS[trace.status] ?? trace.status" :severity="trace.status === 'FINISHED' ? 'success' : trace.status === 'CONFIRMED' ? 'info' : 'secondary'" />
              <span v-if="trace.targetDate" class="trace-chip"><i class="pi pi-calendar"></i>Objetivo {{ trace.targetDate }}</span>
              <span v-if="trace.destination" class="trace-chip"><i class="pi pi-warehouse"></i>{{ trace.destination }}</span>
            </div>
            <CantidadesOF :order="trace" class="mt-2" />
          </div>
        </div>
        <div class="trace-family" v-if="trace.family.length">
          <span class="trace-family-title">Familia de OF</span>
          <Button v-for="f in trace.family" :key="f.pkid" size="small" outlined severity="secondary" rounded :icon="f.relation === 'PARENT' ? 'pi pi-arrow-up' : 'pi pi-arrow-down'"
            :label="`${f.relation === 'PARENT' ? 'Madre' : 'Hija'} ${f.code} · ${ORDER_STATUS_LABELS[f.status] ?? f.status}`" @click="go(f.pkid)" />
        </div>
      </div>

      <Tabs v-model:value="tab" scrollable>
        <TabList>
          <Tab value="summary">Resumen</Tab>
          <Tab value="phases">Fases y OT <span class="trace-count">{{ trace.operations?.length ?? 0 }}</span></Tab>
          <Tab value="materials">Materiales <span class="trace-count">{{ trace.materials?.length ?? 0 }}</span></Tab>
          <Tab value="drawings">Planos <span class="trace-count">{{ drawingCount }}</span></Tab>
          <Tab v-if="canTests" value="tests">Ensayos por serie <span class="trace-count">{{ testCount }}</span></Tab>
          <Tab v-if="canOwn" value="own">Certificados propios</Tab>
          <Tab value="stock">Almacén y series <span class="trace-count">{{ trace.movements.length }}</span></Tab>
          <Tab value="history">Historial <span class="trace-count">{{ timeline.length }}</span></Tab>
        </TabList>
        <TabPanels>
          <TabPanel value="summary">
            <div class="trace-cards">
              <section class="trace-card">
                <h4><i class="pi pi-sitemap"></i> Origen y fabricación</h4>
                <dl class="trace-dl">
                  <div><dt>Código</dt><dd>{{ trace.code }}</dd></div>
                  <div><dt>Origen</dt><dd>{{ ORDER_ORIGIN_LABELS[trace.origin ?? ""] ?? trace.origin }}</dd></div>
                  <div><dt>Ruta</dt><dd>{{ trace.processCode ?? "—" }}<template v-if="trace.processRevision"> <Tag :value="`Rev. ${trace.processRevision}`" severity="secondary" /></template></dd></div>
                  <div><dt>Lista de materiales</dt><dd>{{ trace.bomRevision ? `Rev. ${trace.bomRevision}` : "—" }}</dd></div>
                  <div><dt>Política de materiales</dt><dd>{{ trace.materialPolicy === "BY_OPERATION" ? "Por operación" : "Disponibilidad completa" }}</dd></div>
                  <div><dt>Prioridad</dt><dd>{{ trace.priority }}</dd></div>
                </dl>
              </section>
              <section class="trace-card">
                <h4><i class="pi pi-clock"></i> Fechas</h4>
                <ol class="trace-dates">
                  <li class="is-done"><span class="trace-date-dot"></span><div><b>Creada</b><span>{{ when(trace.createdAt) }} <em>{{ trace.createdBy }}</em></span></div></li>
                  <li :class="trace.confirmedAt ? 'is-done' : 'is-todo'"><span class="trace-date-dot"></span><div><b>Confirmada</b><span>{{ when(trace.confirmedAt) }} <em>{{ trace.confirmedBy }}</em></span></div></li>
                  <li :class="trace.finishedAt ? 'is-done' : 'is-todo'"><span class="trace-date-dot"></span><div><b>Terminada</b><span>{{ trace.finishedAt ? when(trace.finishedAt) : "Pendiente" }}</span></div></li>
                  <li :class="trace.outputAt ? 'is-done' : 'is-todo'"><span class="trace-date-dot"></span><div><b>Entrada de producto</b><span>{{ trace.outputAt ? when(trace.outputAt) : "Pendiente" }}<template v-if="trace.outputQuantity"> · {{ formatQuantity(trace.outputQuantity) }} uds</template></span></div></li>
                </ol>
              </section>
            </div>
            <section class="trace-card trace-progress" v-if="trace.workOrders.length">
              <div class="trace-progress-head">
                <h4><i class="pi pi-list-check"></i> Avance de las fases</h4>
                <span class="trace-progress-count"><b>{{ phasesDone }}</b> de {{ trace.workOrders.length }} terminadas</span>
              </div>
              <ProgressBar :value="phasesPercent" :showValue="false" class="trace-bar" />
              <div class="trace-steps">
                <div v-for="w in trace.workOrders" :key="w.pkid" class="trace-step" :class="`is-${w.status.toLowerCase()}`" :title="w.code">
                  <span class="trace-step-n">{{ w.sequence }}</span>
                  <span class="trace-step-t">{{ phaseOf(w.sequence) }}</span>
                  <Tag :value="WORK_ORDER_STATUS_LABELS[w.status] ?? w.status" :severity="workOrderSeverity(w.status)" />
                </div>
              </div>
            </section>
            <div v-if="trace.outputSerials" class="trace-serials"><i class="pi pi-tag"></i> Series entregadas: <b>{{ trace.outputSerials }}</b><template v-if="trace.concededSerials?.length"> (por concesión: {{ trace.concededSerials.join(", ") }})</template><template v-if="trace.scrappedSerials?.length">. Desechadas: <b>{{ trace.scrappedSerials.join(", ") }}</b></template> <Button icon="pi pi-print" label="Etiquetas" text size="small" @click="serialLabelVisible = true" /></div>
            <p v-if="trace.notes" class="trace-notes"><i class="pi pi-align-left"></i> {{ trace.notes }}</p>
          </TabPanel>

          <TabPanel value="phases">
            <ol class="phase-list">
              <li v-for="row in phaseRows" :key="row.sequence" class="phase-item" :class="phaseClass(row.wo?.status)">
                <span class="phase-marker"><i :class="phaseIcon(row.wo?.status)"></i></span>
                <div class="phase-card">
                  <div class="phase-head">
                    <span class="phase-title"><b>{{ row.sequence }}</b> · {{ row.phase ?? row.phaseCode }}</span>
                    <Tag v-if="row.wo" :value="WORK_ORDER_STATUS_LABELS[row.wo.status] ?? row.wo.status" :severity="workOrderSeverity(row.wo.status)" />
                    <Tag v-else value="Sin OT" severity="secondary" />
                  </div>
                  <div class="phase-chips">
                    <span class="phase-chip"><i class="pi pi-cog"></i>{{ row.workCenter }}</span>
                    <span class="phase-chip"><i class="pi pi-users"></i>{{ row.operators ?? 1 }} {{ (row.operators ?? 1) === 1 ? "operario" : "operarios" }}</span>
                    <span v-if="row.wo" class="phase-chip"><i class="pi pi-ticket"></i>{{ row.wo.code }}</span>
                    <span v-if="row.predecessors?.length" class="phase-chip"><i class="pi pi-link"></i>Tras la fase {{ row.predecessors.join(", ") }}</span>
                  </div>
                  <div v-if="row.wo" class="phase-times">
                    <span><small>Inicio</small>{{ when(row.wo.startedAt) }}<em v-if="row.wo.startedBy"> {{ row.wo.startedBy }}</em></span>
                    <span><small>Fin</small>{{ when(row.wo.finishedAt) }}<em v-if="row.wo.finishedBy"> {{ row.wo.finishedBy }}</em></span>
                    <span><small>Registrado</small>{{ formatQuantity(row.wo.reportedQuantity) }} / {{ formatQuantity(trace.quantity) }}<em v-if="row.wo.reportCount"> ({{ row.wo.reportCount }} partes)</em></span>
                  </div>
                </div>
              </li>
            </ol>
            <div v-if="trace.reports.length" class="trace-section">Partes registrados</div>
            <DataTable v-if="trace.reports.length" :value="trace.reports" size="small" stripedRows class="trace-table">
              <Column field="workOrder" header="OT" />
              <Column header="Cantidad"><template #body="{ data }">{{ formatQuantity(data.quantity) }}</template></Column>
              <Column header="Fecha"><template #body="{ data }">{{ when(data.at) }}</template></Column>
              <Column field="user" header="Usuario" />
              <Column header="Entrega producto"><template #body="{ data }"><i v-if="data.deliversOutput" class="pi pi-check trace-ok"></i></template></Column>
              <Column field="serials" header="Series" />
            </DataTable>
          </TabPanel>

          <TabPanel value="materials">
            <DataTable :value="trace.materials ?? []" size="small" stripedRows class="trace-table">
              <Column field="sequence" header="#" style="width: 50px" />
              <Column header="Componente" style="min-width: 220px"><template #body="{ data }"><b>{{ data.componentCode }}</b> <span class="trace-sub">{{ data.componentDescription }}</span><small v-if="data.via" class="trace-sub block mt-1"><i class="pi pi-sitemap" aria-hidden="true"></i> {{ viaText(data) }}</small></template></Column>
              <Column header="Necesario"><template #body="{ data }">{{ formatQuantity(data.totalQuantity) }} {{ data.uom }}</template></Column>
              <Column header="Consumo real"><template #body="{ data }"><ConsumoMaterial :material="data" /></template></Column>
              <Column header="Origen"><template #body="{ data }">
                <Tag v-if="data.supply === 'CHILD'" severity="info" :value="`OF hija ${data.childCode ?? ''}`" />
                <Tag v-else-if="data.supply === 'SHORT'" severity="danger" value="Falta" />
                <Tag v-else-if="data.supply === 'NONE'" value="Sin stock propio" severity="secondary" />
                <Tag v-else value="Stock" severity="secondary" />
              </template></Column>
              <Column header="Se consume en"><template #body="{ data }">{{ data.consumeSequence ? `Fase ${data.consumeSequence}` : "—" }}</template></Column>
              <Column header="Último consumo"><template #body="{ data }">{{ when(data.consumedAt) }}</template></Column>
            </DataTable>
          </TabPanel>

          <TabPanel value="drawings"><PlanosOF v-if="currentId" :orderId="currentId" readOnly @count="drawingCount = $event" /></TabPanel>

          <TabPanel v-if="canOwn" value="own"><CertificadosDe v-if="tab === 'own'" :about="ownAbout" height="clamp(240px, calc(92vh - 560px), 380px)" /></TabPanel>
          <TabPanel v-if="canTests" value="tests"><MatrizEnsayos v-if="currentId" :orderId="currentId" height="clamp(260px, calc(92vh - 480px), 420px)" @count="testCount = $event" /></TabPanel>

          <TabPanel value="stock">
            <p v-if="!trace.movements.length" class="trace-state">Esta OF todavía no ha movido nada en el almacén.</p>
            <DataTable v-else :value="trace.movements" size="small" stripedRows class="trace-table">
              <Column header="Fecha"><template #body="{ data }">{{ when(data.at) }}</template></Column>
              <Column header="Tipo"><template #body="{ data }"><Tag :value="data.type" severity="secondary" /></template></Column>
              <Column header="Artículo" style="min-width: 200px"><template #body="{ data }"><b>{{ data.productCode }}</b> <span class="trace-sub">{{ data.productDescription }}</span></template></Column>
              <Column header="Cantidad"><template #body="{ data }">{{ formatQuantity(data.quantity) }}</template></Column>
              <Column field="from" header="Origen" />
              <Column field="to" header="Destino" />
              <Column header="Series"><template #body="{ data }"><span v-if="data.serials.length" class="trace-serials-list"><template v-for="(sn, i) in data.serials" :key="sn"><a href="#" :title="`Ver genealogía de ${sn}`" @click.prevent="openGen(sn)">{{ sn }}</a><template v-if="Number(i) < data.serials.length - 1">, </template></template></span></template></Column>
            </DataTable>
          </TabPanel>

          <TabPanel value="history">
            <p v-if="!timeline.length" class="trace-state">Sin historial todavía.</p>
            <ul v-else class="trace-timeline">
              <li v-for="(item, i) in timeline" :key="i" :class="`is-${item.severity}`">
                <span class="trace-dot"><i :class="item.icon"></i></span>
                <div>
                  <div class="trace-line"><b>{{ item.title }}</b><time>{{ when(item.at) }}</time></div>
                  <div v-if="item.detail" class="trace-sub">{{ item.detail }}</div>
                  <div v-if="item.user" class="trace-sub"><i class="pi pi-user"></i> {{ item.user }}</div>
                </div>
              </li>
            </ul>
          </TabPanel>
        </TabPanels>
      </Tabs>
    </template>
    <template #footer>
      <div class="dialog-footer">
        <div class="kiwik-separator"></div>
        <div>
          <Button v-if="history.length" label="Volver" icon="pi pi-arrow-left" text severity="secondary" @click="back" />
          <Button v-if="trace" :label="`Anexos${annexCount ? ` (${annexCount})` : ''}`" icon="pi pi-paperclip" outlined severity="secondary" @click="annexVisible = true" />
          <Button v-if="trace" label="Informe de trazabilidad" icon="pi pi-file-pdf" severity="danger" outlined :loading="reporting" @click="makeReport" />
          <Button label="Cerrar" icon="pi pi-times" @click="visible = false" />
        </div>
      </div>
    </template>
  </Dialog>
  <DlgEtiquetasSerie v-model:visible="serialLabelVisible" :serials="outputSerialList(trace?.outputSerials)" />
  <GenealogiaSerie v-model="genVisible" :serial="genSerial" />
  <AttachmentsDialog v-model:visible="annexVisible" :moduleFolder="TRACE_REPORT_FOLDER" :title="`Informes de trazabilidad · ${trace?.code ?? ''}`" :entityId="currentId ?? 0" accept=".pdf" @update:visible="onAnnexVisible" />
</template>

<script setup lang="ts">
import { viaText } from "@/services/Fabricacion/bomBranches";
import { computed, ref, watch } from "vue";
import Button from "primevue/button";
import Column from "primevue/column";
import DataTable from "primevue/datatable";
import Dialog from "primevue/dialog";
import Tab from "primevue/tab";
import TabList from "primevue/tablist";
import TabPanel from "primevue/tabpanel";
import TabPanels from "primevue/tabpanels";
import Tabs from "primevue/tabs";
import Tag from "primevue/tag";
import ProgressBar from "primevue/progressbar";
import DlgEtiquetasSerie from "../Frm_Products/Frm_Etiquetas/Dlg_EtiquetasSerie.vue";
import GenealogiaSerie from "./Dlg_GenealogiaSerie.vue";
import { canSeeOwn } from "@/services/Calidad/ownCertificatesApi";
import CertificadosDe from "../Calidad/Pn_CertificadosDe.vue";
import MatrizEnsayos from "../Calidad/Pn_MatrizEnsayos.vue";
import { PERM } from "@/services/Frm_Main/permissions";
import { useSecurityStore } from "@/stores/securityStore";
import PlanosOF from "./Pn_PlanosOF.vue";
import CantidadesOF from "./CantidadesOF.vue";
import ConsumoMaterial from "./ConsumoMaterial.vue";
import AttachmentsDialog from "@/components/attachments/AttachmentsDialog.vue";
import { useQualityLive } from "@/services/Calidad/qualityLive";
import { useToast } from "primevue/usetoast";
import { useCompanyStore } from "@/stores/companyStore";
import { backendUrl } from "@/services/backendUrl";
import { TRACE_REPORT_FOLDER, generateAndStoreTraceReport } from "@/services/Informes/manufacturingTraceReport";
import {
  ORDER_ORIGIN_LABELS, ORDER_STATUS_LABELS, WORK_ORDER_STATUS_LABELS, buildTraceTimeline, formatQuantity, ordGet, ordMessage, workOrderSeverity,
  type OrderMaterial, type OrderTrace,
} from "@/services/Fabricacion/ordersApi";

const props = defineProps<{ modelValue: boolean; orderId: number | null }>();
const emit = defineEmits<{ (e: "update:modelValue", value: boolean): void }>();

const visible = computed({ get: () => props.modelValue, set: (v: boolean) => emit("update:modelValue", v) });
const trace = ref<OrderTrace | null>(null);
const loading = ref(false);
const error = ref("");
const tab = ref("summary");
const drawingCount = ref(0);
const testCount = ref(0);
const security = useSecurityStore();
/** Los mismos permisos que deja consultar el Back. */
const ownAbout = computed(() => ({ title: trace.value!.code ?? "", orderId: trace.value!.pkid ?? 0, product: { id: trace.value!.productId ?? 0, code: trace.value!.productCode ?? "", description: trace.value!.productDescription ?? "", className: "" } }));
const canOwn = computed(() => canSeeOwn(security));
const canTests = computed(() => [PERM.CERTIFICATES_VIEW, PERM.CERTIFICATES_SETUP, PERM.CERTIFICATES_REGISTER, PERM.CERTIFICATES_VALIDATE, PERM.QUALITY_RESOLVE, PERM.QUALITY_CONCESSION, PERM.MANUFACTURING_EXECUTION, PERM.MANUFACTURING_ORDERS].some((p) => security.hasPermission(p)));
const currentId = ref<number | null>(null);
const history = ref<number[]>([]);
let loadSeq = 0;

const header = computed(() => (trace.value ? `Trazabilidad · ${trace.value.code}` : "Trazabilidad de la orden de fabricación"));
const phasesDone = computed(() => (trace.value?.workOrders ?? []).filter((w) => w.status === "DONE").length);
const phasesPercent = computed(() => { const n = trace.value?.workOrders.length ?? 0; return n ? Math.round((phasesDone.value * 100) / n) : 0; });
const timeline = computed(() => (trace.value ? buildTraceTimeline(trace.value) : []));
const phaseClass = (status?: string) => (status === "DONE" ? "is-done" : status === "IN_PROGRESS" ? "is-active" : status === "PAUSED" ? "is-paused" : "is-pending");
const phaseIcon = (status?: string) => (status === "DONE" ? "pi pi-check" : status === "IN_PROGRESS" ? "pi pi-play" : status === "PAUSED" ? "pi pi-pause" : "pi pi-clock");
const phaseRows = computed(() => (trace.value?.operations ?? []).map(op => ({ ...op, wo: trace.value!.workOrders.find(w => w.sequence === op.sequence) })));

const phaseOf = (sequence: number) => {
  const op = trace.value?.operations?.find(o => o.sequence === sequence);
  return op?.phase ?? op?.phaseCode ?? `Fase ${sequence}`;
};
const when = (value: string | null | undefined) => {
  if (!value || value === "null") return "—";
  const d = new Date(value.replace(" ", "T"));
  return Number.isNaN(d.getTime()) ? value : d.toLocaleString("es-ES", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
};

async function load(id: number) {
  const seq = ++loadSeq;
  loading.value = !trace.value || currentId.value !== id; // al releer la misma orden no se vacía la ficha
  error.value = "";
  try {
    const data = await ordGet<OrderTrace>(`/WebGetManufacturingOrderTrace/${id}`);
    if (seq !== loadSeq) return;
    trace.value = data;
    if (currentId.value !== id) tab.value = "summary";
    currentId.value = id;
  } catch (e) {
    if (seq !== loadSeq) return;
    error.value = ordMessage(e) || "No se pudo cargar la trazabilidad.";
  } finally {
    if (seq === loadSeq) loading.value = false;
  }
}

const genVisible = ref(false);
const genSerial = ref<string | null>(null);
const openGen = (serial: string) => { genSerial.value = serial; genVisible.value = true; };
const go = (id: number) => {
  if (currentId.value != null) history.value.push(currentId.value);
  load(id);
};
const back = () => {
  const id = history.value.pop();
  if (id != null) load(id);
};

watch(() => [props.modelValue, props.orderId] as const, ([open, id]) => {
  if (!open || id == null) return;
  history.value = [];
  trace.value = null;
  load(id);
}, { immediate: true });
useQualityLive(() => { if (props.modelValue && currentId.value != null) void load(currentId.value); });
const toast = useToast();
const companyStore = useCompanyStore();
const reporting = ref(false);
const annexVisible = ref(false);
const annexCount = ref(0);

async function loadAnnexCount(id: number | null) {
  annexCount.value = 0;
  if (id == null) return;
  try {
    const response = await fetch(backendUrl(`/api/gestdoc/list?entity=${TRACE_REPORT_FOLDER}&entityId=${id}`));
    if (response.ok) annexCount.value = ((await response.json()) as unknown[]).length;
  } catch { /* el contador es solo informativo */ }
}
const onAnnexVisible = (value: boolean) => { annexVisible.value = value; if (!value) void loadAnnexCount(currentId.value); };
watch(currentId, (id) => { void loadAnnexCount(id); });

// Genera el informe con lo que hay ahora, lo guarda como anexo de la OF y lo abre. Cada pulsación crea un archivo nuevo.
async function makeReport() {
  if (currentId.value == null || reporting.value) return;
  reporting.value = true;
  try {
    const { url, fileName } = await generateAndStoreTraceReport(currentId.value, {
      name: companyStore.companyInfo.nameCompany,
      slogan: companyStore.companyInfo.sloganCompany,
      logoUrl: companyStore.companyInfo.urlLogo,
    });
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 30000);
    toast.add({ severity: "success", summary: "Informe guardado como anexo", detail: fileName, life: companyStore.companyInfo.toastDuration ?? 3000 });
    void loadAnnexCount(currentId.value);
  } catch (e) {
    toast.add({ severity: "error", summary: "No se pudo generar el informe", detail: ordMessage(e), life: 5000 });
  } finally {
    reporting.value = false;
  }
}
const serialLabelVisible = ref(false);
const outputSerialList = (value?: string | null): string[] =>
  (value ?? "").split(",").map((c) => c.trim()).filter(Boolean);
</script>

<style scoped>
:global(.trace-dialog.kiwik-dialog .p-dialog-content) { flex: 1 1 auto !important; min-height: 0 !important; overflow-y: auto !important; }
.trace-state { padding: 1.5rem; text-align: center; color: var(--p-text-muted-color); }
.trace-error { color: var(--p-red-500); }
.trace-head { display: flex; justify-content: space-between; align-items: center; gap: 1rem; flex-wrap: wrap; margin-bottom: 0.9rem; padding: 0.9rem 1.1rem; border: 1px solid #dfe8c8; border-left: 5px solid #9cc10a; border-radius: 12px; background: linear-gradient(180deg, #f9fbf2 0%, #fff 100%); box-shadow: 0 3px 10px rgba(31, 41, 55, 0.06); }
.trace-head-main { display: flex; align-items: center; gap: 0.9rem; min-width: 0; }
.trace-head-icon { display: grid; width: 46px; height: 46px; flex: none; place-items: center; border-radius: 12px; color: #fff; font-size: 1.2rem; background: linear-gradient(135deg, #a9cf1c, #6f8d06); box-shadow: 0 5px 12px rgba(111, 141, 6, 0.3); }
.trace-product { font-size: 1.25rem; font-weight: 700; color: #233346; }
.trace-product span { font-weight: 400; color: var(--p-text-muted-color); font-size: 0.95rem; }
.trace-meta { display: flex; gap: 0.5rem; align-items: center; flex-wrap: wrap; margin-top: 0.4rem; color: var(--p-text-muted-color); }
.trace-chip { display: inline-flex; align-items: center; gap: 0.35rem; padding: 0.15rem 0.6rem; border-radius: 999px; background: #eef2e4; color: #41571a; font-size: 0.85rem; }
.trace-chip i { font-size: 0.8rem; }
.trace-family { display: flex; flex-wrap: wrap; gap: 0.4rem; align-items: center; }
.trace-family-title { font-size: 0.75rem; text-transform: uppercase; letter-spacing: 0.05em; color: var(--p-text-muted-color); margin-right: 0.25rem; }
.trace-count { margin-left: 0.35rem; font-size: 0.72rem; padding: 0 0.4rem; border-radius: 999px; background: var(--p-surface-200, #e5e7eb); }
.trace-cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(340px, 1fr)); gap: 0.9rem; margin: 0.4rem 0 0.9rem; }
.trace-card { padding: 0.9rem 1.1rem; border: 1px solid var(--p-content-border-color, #e5e7eb); border-radius: 12px; background: #fff; box-shadow: 0 2px 8px rgba(31, 41, 55, 0.05); }
.trace-card h4 { display: flex; align-items: center; gap: 0.5rem; margin: 0 0 0.75rem; font-size: 0.98rem; color: #3b4d12; }
.trace-card h4 i { color: #7d9e0b; }
.trace-dl { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 0.8rem 1rem; margin: 0; }
.trace-dl dt { font-size: 0.74rem; color: var(--p-text-muted-color); margin-bottom: 0.15rem; }
.trace-dl dd { margin: 0; font-weight: 600; color: #233346; }
.trace-dates { list-style: none; margin: 0; padding: 0; }
.trace-dates li { position: relative; display: flex; gap: 0.75rem; padding: 0 0 0.7rem; }
.trace-dates li:last-child { padding-bottom: 0; }
.trace-dates li:not(:last-child)::before { content: ""; position: absolute; left: 6px; top: 16px; bottom: -2px; width: 2px; background: #dfe5dc; }
.trace-date-dot { width: 14px; height: 14px; flex: none; margin-top: 3px; border-radius: 50%; border: 2px solid #c9d3bd; background: #fff; }
.trace-dates .is-done .trace-date-dot { border-color: #7d9e0b; background: #9cc10a; }
.trace-dates b { display: block; font-size: 0.88rem; color: #233346; }
.trace-dates span:not(.trace-date-dot) { font-size: 0.85rem; color: #243044; }
.trace-dates .is-todo span:not(.trace-date-dot) { color: var(--p-text-muted-color); font-style: italic; }
.trace-dates em, .trace-table em { font-style: normal; color: var(--p-text-muted-color); font-size: 0.8rem; margin-left: 0.25rem; }
.trace-progress-head { display: flex; justify-content: space-between; align-items: baseline; gap: 1rem; }
.trace-progress-head h4 { margin-bottom: 0.5rem; }
.trace-progress-count { color: var(--p-text-muted-color); font-size: 0.88rem; }
.trace-progress-count b { color: #3b4d12; font-size: 1.05rem; }
.trace-bar { height: 0.55rem; margin-bottom: 0.9rem; }
.trace-steps { display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 0.6rem; }
.trace-step { display: flex; flex-direction: column; gap: 0.3rem; align-items: flex-start; padding: 0.6rem 0.75rem; border: 1px solid var(--p-content-border-color, #e5e7eb); border-left-width: 4px; border-radius: 10px; background: #fafbf7; }
.trace-step.is-done { border-left-color: var(--p-green-500); background: #f3faf2; }
.trace-step.is-in_progress { border-left-color: var(--p-blue-500); background: #eff6fe; box-shadow: 0 3px 10px rgba(59, 130, 246, 0.18); }
.trace-step.is-paused { border-left-color: var(--p-orange-500); }
.trace-step.is-ready { border-left-color: var(--p-cyan-500); }
.trace-step-n { display: inline-grid; min-width: 1.6rem; height: 1.6rem; place-items: center; padding: 0 0.3rem; border-radius: 999px; background: #e6ebdc; color: #41571a; font-size: 0.75rem; font-weight: 700; }
.trace-step-t { font-weight: 600; color: #233346; line-height: 1.25; }
.trace-section { display: block; margin: 1rem 0 0.4rem; font-weight: 600; }
.trace-serials, .trace-notes { margin-top: 0.9rem; color: var(--p-text-muted-color); }
.trace-sub { color: var(--p-text-muted-color); font-size: 0.85rem; }
.trace-ok { color: var(--p-green-600); font-weight: 600; }
.trace-serials-list { font-family: monospace; font-size: 0.8rem; white-space: nowrap; }
.phase-list { list-style: none; margin: 0.25rem 0 1rem; padding: 0; position: relative; }
.phase-item { display: flex; gap: 0.85rem; position: relative; padding-bottom: 0.6rem; }
.phase-item::before { content: ""; position: absolute; left: 15px; top: 32px; bottom: -2px; width: 2px; background: var(--p-content-border-color); }
.phase-item:last-child::before { display: none; }
.phase-marker { flex: 0 0 32px; height: 32px; border-radius: 50%; display: flex; align-items: center; justify-content: center; background: var(--p-surface-100); color: var(--p-text-muted-color); font-size: 0.8rem; z-index: 1; }
.is-done .phase-marker { background: #9cc10a; color: #fff; }
.is-done::before { background: #9cc10a; }
.is-active .phase-marker { background: var(--p-blue-500); color: #fff; }
.is-paused .phase-marker { background: var(--p-orange-400); color: #fff; }
.phase-card { flex: 1; min-width: 0; border: 1px solid var(--p-content-border-color); border-radius: 10px; padding: 0.55rem 0.8rem; background: var(--p-content-background); }
.is-active .phase-card { border-color: var(--p-blue-400); }
.phase-head { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; }
.phase-title { font-size: 0.95rem; }
.phase-chips { display: flex; flex-wrap: wrap; gap: 0.35rem; margin-top: 0.4rem; }
.phase-chip { display: inline-flex; align-items: center; gap: 0.3rem; font-size: 0.78rem; padding: 0.1rem 0.5rem; border-radius: 999px; background: var(--p-surface-100); color: var(--p-text-muted-color); }
.phase-chip i { font-size: 0.72rem; }
.phase-times { display: flex; flex-wrap: wrap; gap: 0.4rem 1.6rem; margin-top: 0.5rem; padding-top: 0.45rem; border-top: 1px dashed var(--p-content-border-color); font-size: 0.85rem; }
.phase-times small { display: block; font-size: 0.7rem; color: var(--p-text-muted-color); }
.phase-times em { font-style: normal; color: var(--p-text-muted-color); font-size: 0.8rem; }
.trace-table :deep(td), .trace-table :deep(th) { white-space: nowrap; }
.trace-timeline { list-style: none; margin: 0.5rem 0 0; padding: 0; }
.trace-timeline li { display: flex; gap: 0.75rem; padding: 0.45rem 0; position: relative; }
.trace-timeline li:not(:last-child)::before { content: ""; position: absolute; left: 15px; top: 2.2rem; bottom: -0.2rem; width: 2px; background: var(--p-content-border-color, #e5e7eb); }
.trace-dot { width: 32px; height: 32px; flex: none; border-radius: 50%; display: grid; place-items: center; background: var(--p-surface-100, #f3f4f6); }
.trace-timeline .is-success .trace-dot { background: var(--p-green-100, #dcfce7); color: var(--p-green-700, #15803d); }
.trace-timeline .is-info .trace-dot { background: var(--p-blue-100, #dbeafe); color: var(--p-blue-700, #1d4ed8); }
.trace-timeline .is-warn .trace-dot { background: var(--p-orange-100, #ffedd5); color: var(--p-orange-700, #c2410c); }
.trace-line { display: flex; justify-content: space-between; gap: 1rem; }
.trace-line time { color: var(--p-text-muted-color); font-size: 0.8rem; white-space: nowrap; }
</style>
