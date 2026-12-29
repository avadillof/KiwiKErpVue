<template>
  <Dialog v-model:visible="visible" modal class="kiwik-dialog" :header="data ? `Acta ${data.reference}` : 'Acta'" :style="{ width: 'min(1080px, 96vw)' }" :draggable="false" :closable="!busy">
    <Message v-if="failed" severity="error" :closable="false">{{ failed }}</Message>
    <Skeleton v-else-if="!data" height="18rem" />
    <div v-else class="fa">
      <header><dl><div v-for="[name, value] in facts" :key="name"><dt>{{ name }}</dt><dd>{{ value }}</dd></div></dl><Button :label="data.fileName" :icon="data.contentType === 'application/pdf' ? 'pi pi-file-pdf' : 'pi pi-image'" outlined severity="secondary" class="fa-doc" @click="see" /></header>
      <p v-if="data.notes" class="fa-notes">{{ data.notes }}</p>
      <Message v-if="lack" severity="warn" :closable="false" icon="pi pi-exclamation-circle">{{ lack === 1 ? "A un resultado le falta" : `A ${lack} resultados les falta` }} algo para poder validarlo. Lo tienes en su línea.</Message>
      <div class="fa-table">
        <GenericDataTable :localRows="rows" :showPaginator="rows.length > 25" :pageSize="25">
          <Column v-if="canResolve && waiting.length" header="" style="width: 3.2rem"><template #body="{ data: l }"><Checkbox v-if="l.ready" v-model="chosen" :value="l.resultId" :aria-label="`Elegir ${l.control}, ${l.unit}`" /></template></Column>
          <Column field="control" header="Ensayo" sortable style="min-width: 14rem"><template #body="{ data: l }"><b>{{ l.control }}</b><small>{{ l.test }}{{ l.attempt > 1 ? `, intento ${l.attempt}` : "" }}</small></template></Column>
          <Column field="unit" header="Serie o unidad" sortable style="min-width: 11rem" />
          <Column field="order" header="Orden" sortable style="min-width: 10rem"><template #body="{ data: l }">{{ l.order }}<small>{{ l.phase }}</small></template></Column>
          <Column field="state" header="Situación" sortable style="min-width: 15rem"><template #body="{ data: l }"><Tag :value="RESULT[l.state as ResultState].label" :severity="RESULT[l.state as ResultState].severity" /><small v-if="l.lacks" class="lack">Falta: {{ l.lacks }}</small><small v-else-if="!l.current">Después se repitió</small><small v-else>{{ l.measured ? "Con mediciones" : l.state === "NOK" ? "Sin mediciones" : "Conformidad del acta, sin mediciones" }}</small></template></Column>
          <Column header="" style="width: 4rem"><template #body="{ data: l }"><Button icon="pi pi-ellipsis-v" text rounded :aria-label="`Opciones de ${l.control}, ${l.unit}`" @click="toggle($event, l as unknown as ReportLine)" /></template></Column>
        </GenericDataTable>
      </div>
      <section v-if="data.history?.length"><h3>Recorrido</h3><Recorrido :log="data.history" /></section>
    </div>
    <Menu ref="menu" :model="items" popup />
    <DlgPaginas ref="pages" />
    <DlgMotivo ref="ask" />
    <DlgMediciones ref="measuring" @saved="changed('Mediciones guardadas')" />
    <DlgActa ref="adding" @saved="(r) => put(r, 'Añadido al acta')" />
    <template #footer><div class="dialog-footer"><div class="kiwik-separator"></div><div>
      <Button label="Cerrar" severity="secondary" text :disabled="busy" @click="visible = false" />
      <Button v-if="canManage && data" label="Ampara algo más" icon="pi pi-plus" text :disabled="busy" @click="adding?.open({ report: data })" />
      <template v-if="canResolve && waiting.length"><Button label="No validar" icon="pi pi-times" severity="danger" outlined :disabled="busy || !chosen.length" @click="refuse" /><Button :label="chosen.length ? `Validar ${chosen.length}` : 'Validar'" icon="pi pi-check" :loading="busy" :disabled="!chosen.length" @click="accept" /></template>
    </div></div></template>
  </Dialog>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import Button from "primevue/button";
import Checkbox from "primevue/checkbox";
import Column from "primevue/column";
import Dialog from "primevue/dialog";
import Menu from "primevue/menu";
import type { MenuItem } from "primevue/menuitem";
import Message from "primevue/message";
import Skeleton from "primevue/skeleton";
import Tag from "primevue/tag";
import { useToast } from "primevue/usetoast";
import GenericDataTable from "@/components/shared/GenericDataTable.vue";
import { lineName, ready, type ReportDetail, type ReportLine } from "@/services/Calidad/inspectionReports";
import { qualityApi, qualityMessage, RESULT, type ResultState } from "@/services/Calidad/qualityControlsApi";
import { day } from "@/services/Fabricacion/technicalSheetsApi";
import { PERM } from "@/services/Frm_Main/permissions";
import { useSecurityStore } from "@/stores/securityStore";
import DlgActa from "./Dlg_ActaInspeccion.vue";
import DlgMediciones from "./Dlg_MedicionesActa.vue";
import DlgPaginas from "./Dlg_PaginasSeguras.vue";
import DlgMotivo from "./Dlg_MotivoCertificado.vue";
import Recorrido from "./Pn_RecorridoCertificado.vue";

/** Un acta, lo que ampara y su validación. Lo que no se marca al validar se queda como está. */
const emit = defineEmits<{ changed: []; control: [orderId: number, controlId: number, unitId: number | null] }>();
const toast = useToast();
const security = useSecurityStore();
const canResolve = computed(() => security.hasPermission(PERM.QUALITY_RESOLVE));
const canManage = computed(() => canResolve.value || security.hasPermission(PERM.CERTIFICATES_REGISTER));
const visible = ref(false);
const busy = ref(false);
const failed = ref("");
const data = ref<ReportDetail>();
const chosen = ref<number[]>([]);
const waiting = computed(() => data.value?.lines.filter((l) => l.state === "WAITING") ?? []);
const lack = computed(() => waiting.value.filter((l) => !ready(l)).length);
const rows = computed(() => (data.value?.lines ?? []).map((l) => ({ ...l, id: l.resultId, unit: lineName(l), ready: ready(l), lacks: l.state === "WAITING" ? [l.measuresMissing ? "las mediciones" : "", ...l.missing].filter(Boolean).join(", ") : "" })));
const facts = computed(() => { const d = data.value!; return ([["Registro", d.code], ["Organismo", d.body], ["Inspector", d.inspector], ["Ensayos", day(d.testedOn)], ["Recibida", `${day(d.receivedOn)}, ${d.createdBy}`]] as [string, string | null][]).filter(([, v]) => v); });
function set(d: ReportDetail) { data.value = d; chosen.value = d.lines.filter(ready).map((l) => l.resultId); }
let turn = 0;
async function show(id: number) {
  const mine = ++turn;
  data.value = undefined;
  failed.value = "";
  visible.value = true;
  try { const d = await qualityApi.report(id); if (mine === turn) set(d); } catch (e) { if (mine === turn) failed.value = qualityMessage(e); }
}
function put(d: ReportDetail, summary: string) { set(d); toast.add({ severity: "success", summary, life: 3000 }); emit("changed"); }
async function changed(summary: string) { try { put(await qualityApi.report(data.value!.id), summary); } catch (e) { failed.value = qualityMessage(e); } }
async function accept() {
  busy.value = true;
  try { put(await qualityApi.reviewReport(data.value!.id, chosen.value, true, null), "Validado"); if (!waiting.value.length) visible.value = false; } catch (e) { toast.add({ severity: "error", summary: "No se ha podido validar", detail: qualityMessage(e), life: 7000 }); } finally { busy.value = false; }
}
const ask = ref<InstanceType<typeof DlgMotivo>>();
const measuring = ref<InstanceType<typeof DlgMediciones>>();
const adding = ref<InstanceType<typeof DlgActa>>();
const refuse = () => ask.value?.open({ title: chosen.value.length === 1 ? "No validar el resultado" : `No validar ${chosen.value.length} resultados`, action: "No validar", danger: true, warning: "Quedan como no conformes y cada uno abre su incidencia. Lo demás del acta no cambia.", run: async ({ reason }) => put(await qualityApi.reviewReport(data.value!.id, chosen.value, false, reason), "Marcado como no conforme") });
const menu = ref<InstanceType<typeof Menu>>();
const items = ref<MenuItem[]>([]);
function toggle(event: Event, l: ReportLine) {
  items.value = [...(l.measuresMissing && canManage.value ? [{ label: "Pasar las mediciones", icon: "pi pi-pencil", command: () => measuring.value?.open(l) }] : []), { label: "Ir al control", icon: "pi pi-list-check", command: () => { visible.value = false; emit("control", l.orderId, l.controlId, l.unitId); } }];
  menu.value?.toggle(event);
}
const pages = ref<InstanceType<typeof DlgPaginas>>();
async function see() { try { await pages.value?.show(data.value!.id, data.value!.fileName); } catch (e) { toast.add({ severity: "error", summary: "No se ha podido abrir", detail: qualityMessage(e), life: 6000 }); } }
defineExpose({ show });
</script>

<style scoped>
.fa { display: grid; gap: 1rem; min-width: 0; }
.fa header { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 1rem 2rem; }
.fa dl { display: flex; flex-wrap: wrap; gap: 0.6rem 1.8rem; margin: 0; }
.fa dt { color: var(--p-text-muted-color); font-size: 0.85rem; }
.fa dd { margin: 0; font-weight: 600; }
.fa-doc { max-width: 20rem; }
.fa-doc :deep(.p-button-label) { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.fa-notes { margin: 0; }
.fa h3 { margin: 0 0 0.7rem; font-size: 1rem; }
.fa-table small { display: block; color: var(--p-text-muted-color); }
.fa-table small.lack { color: var(--p-orange-700); font-weight: 600; }
</style>
