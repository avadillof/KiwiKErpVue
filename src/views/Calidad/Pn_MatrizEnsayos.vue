<template>
  <div class="mx">
    <Message v-if="failed" severity="error" :closable="false">{{ failed }}</Message>
    <Skeleton v-else-if="!data" height="16rem" />
    <div v-else-if="!data.order.controls.length" class="mx-empty"><i class="pi pi-table" aria-hidden="true"></i><b>Esta orden no tiene ensayos</b><p>Se copian del artículo al confirmar la orden. Las que ya estaban confirmadas siguen sin ellos.</p></div>
    <template v-else>
      <div class="mx-head">
        <div class="mx-progress"><span><b>{{ data.done }}</b> de {{ data.total }} ensayos superados<small>{{ data.tests === 1 ? "1 ensayo realizado" : `${data.tests} ensayos realizados` }}{{ perUnit ? `, ${ready} de ${alive.length} ${alive.length === 1 ? "unidad completa" : "unidades completas"}` : "" }}</small></span><ProgressBar :value="data.total ? Math.round((data.done * 100) / data.total) : 0" :showValue="false" /></div>
        <div class="mx-filters">
          <IconField v-if="data.rows.length > 1"><InputIcon class="pi pi-search" /><InputText v-model="search" placeholder="Buscar serie o unidad" aria-label="Buscar serie o unidad" fluid /></IconField>
          <Select v-model="status" :options="STATUS" optionLabel="label" optionValue="value" aria-label="Situación" />
          <Select v-if="both" v-model="maker" :options="MAKER" optionLabel="label" optionValue="value" aria-label="Quién lo hace" />
        </div>
      </div>
      <p v-if="!rows.length" class="mx-none">Ninguna unidad coincide. <Button label="Quitar filtros" size="small" text @click="clear" /></p>
      <DataTable v-else :value="rows" dataKey="id" scrollable scrollHeight="flex" :paginator="rows.length > 50" :rows="50" size="small" class="mx-table custom-header-table" :style="{ height }" :tableStyle="{ minWidth: `${13 + columns.length * 11}rem` }">
        <Column frozen field="serial" header="Serie o unidad" style="width: 13rem; min-width: 13rem"><template #body="{ data: r }"><b>{{ rowName(r) }}</b><small>{{ r.scrapped ? "Desechada" : `${r.done} de ${r.total}${r.delivered ? ", entregada" : ""}` }}</small></template></Column>
        <Column v-for="c in columns" :key="c.id" style="min-width: 11rem">
          <template #header><span class="mx-col"><b>{{ c.name }}</b><small>{{ c.phase ?? c.workOrder }}</small><small><i :class="c.external ? 'pi pi-id-card' : 'pi pi-cog'" aria-hidden="true"></i> {{ c.external ? "Externo" : "Interno" }}{{ c.perUnit ? "" : ", toda la orden" }}</small></span></template>
          <template #body="{ data: r }"><button v-for="x in [cellOf(r, c.id)]" :key="c.id" type="button" class="mx-cell" :class="x.status.toLowerCase()" :aria-label="`${c.name}, ${rowName(r)}: ${CELL[x.status].label}${x.test ? `, ${x.test}` : ''}`" v-tooltip.top="x.note ?? undefined" @click="record?.show(c.id, r.id)"><span><i :class="CELL[x.status].icon" aria-hidden="true"></i> {{ CELL[x.status].label }}</span><small>{{ x.test ?? (x.attempts ? "Sin número" : x.note ?? "Sin ensayar") }}{{ x.attempts > 1 ? `, intento ${x.attempts}` : "" }}</small></button></template>
        </Column>
      </DataTable>
    </template>
    <DlgExpediente ref="record" :matrix="data" :canAct="canAct" @act="(control, unit) => controls?.show(orderId, { controlId: control, unitId: unit })" />
    <DlgControles ref="controls" />
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import Button from "primevue/button";
import Column from "primevue/column";
import DataTable from "primevue/datatable";
import IconField from "primevue/iconfield";
import InputIcon from "primevue/inputicon";
import InputText from "primevue/inputtext";
import Message from "primevue/message";
import ProgressBar from "primevue/progressbar";
import Select from "primevue/select";
import Skeleton from "primevue/skeleton";
import { CELL, qualityApi, qualityMessage, rowName, rowOpen, type CellStatus, type TestMatrix, type TestRow } from "@/services/Calidad/qualityControlsApi";
import { useQualityLive } from "@/services/Calidad/qualityLive";
import { PERM } from "@/services/Frm_Main/permissions";
import { useSecurityStore } from "@/stores/securityStore";
import DlgControles from "./Dlg_ControlesOF.vue";
import DlgExpediente from "./Dlg_ExpedienteEnsayo.vue";

/** Ensayos de una orden por unidad: una columna por cada control de su ruta congelada. Al pulsar una celda se abre su expediente. */
const props = withDefaults(defineProps<{ orderId: number; height?: string }>(), { height: "clamp(320px, calc(100dvh - 520px), 700px)" });
const emit = defineEmits<{ /** Cuántos ensayos distintos tiene la orden. */ count: [total: number] }>();
const security = useSecurityStore();
const canAct = computed(() => [PERM.MANUFACTURING_EXECUTION, PERM.CERTIFICATES_REGISTER, PERM.QUALITY_RESOLVE, PERM.QUALITY_CONCESSION].some((p) => security.hasPermission(p)));
const data = ref<TestMatrix>();
const failed = ref("");
const record = ref<InstanceType<typeof DlgExpediente>>();
const controls = ref<InstanceType<typeof DlgControles>>();
const search = ref("");
const status = ref<"ALL" | "OPEN" | CellStatus>("ALL");
const maker = ref<"ALL" | "own" | "external">("ALL");
const STATUS = [{ value: "ALL", label: "Todas las situaciones" }, { value: "OPEN", label: "Con algo pendiente" }, ...(["PENDING", "RUNNING", "HELD", "DONE", "WAITING", "NOK", "OK", "RESOLVED"] as CellStatus[]).map((value) => ({ value, label: CELL[value].label }))];
const MAKER = [{ value: "ALL", label: "Internos y externos" }, { value: "own", label: "Solo internos" }, { value: "external", label: "Solo externos" }];
const both = computed(() => new Set(data.value?.order.controls.map((c) => c.external)).size > 1);
const perUnit = computed(() => !!data.value?.rows.some((r) => r.number != null));
const alive = computed(() => data.value?.rows.filter((r) => !r.scrapped) ?? []);
const ready = computed(() => alive.value.filter((r) => !rowOpen(r)).length);
const columns = computed(() => data.value?.order.controls.filter((c) => maker.value === "ALL" || c.external === (maker.value === "external")) ?? []);
const cellOf = (r: TestRow, control: number) => r.cells.find((c) => c.controlId === control)!;
const rows = computed(() => (data.value?.rows ?? []).filter((r) => rowName(r).toLowerCase().includes(search.value.trim().toLowerCase()) && (status.value === "ALL" || (status.value === "OPEN" ? !r.scrapped && rowOpen(r) : columns.value.some((c) => cellOf(r, c.id).status === status.value)))));
function clear() { search.value = ""; status.value = "ALL"; }
let turn = 0;
async function load(quiet = false) {
  const mine = ++turn;
  if (!quiet) data.value = undefined;
  failed.value = "";
  try { const d = await qualityApi.matrix(props.orderId); if (mine === turn) { data.value = d; emit("count", d.order.controls.length); } } catch (e) { if (mine === turn && !quiet) failed.value = qualityMessage(e); }
}
watch(() => props.orderId, () => { clear(); maker.value = "ALL"; void load(); }, { immediate: true });
useQualityLive(() => void load(true));
</script>

<style scoped>
.mx { display: grid; gap: 0.9rem; min-width: 0; }
.mx small { color: var(--p-text-muted-color); }
.mx-head { display: flex; flex-wrap: wrap; align-items: end; justify-content: space-between; gap: 0.9rem 1.5rem; }
.mx-progress { display: grid; flex: 1 1 18rem; gap: 0.4rem; max-width: 30rem; }
.mx-progress b { font-size: 1.25rem; }
.mx-progress small { display: block; }
.mx-progress :deep(.p-progressbar) { height: 0.5rem; }
.mx-filters { display: flex; flex-wrap: wrap; gap: 0.6rem; }
.mx-table { overflow: hidden; border: 1px solid var(--p-content-border-color); border-radius: 10px; }
.mx-table :deep(td) { padding: 0.4rem 0.5rem; vertical-align: middle; }
.mx-table :deep(td small), .mx-col small { display: block; font-weight: 400; }
.mx-table :deep(th) { text-transform: none !important; letter-spacing: normal !important; }
.mx-table :deep(th small) { color: inherit; }
.mx-col { display: grid; gap: 0.1rem; line-height: 1.3; }
.mx-cell { display: grid; width: 100%; gap: 0.1rem; min-height: 2.9rem; padding: 0.35rem 0.6rem; border: 1px solid transparent; border-radius: 8px; background: var(--p-surface-50); color: var(--p-text-color); font: inherit; text-align: left; cursor: pointer; }
.mx-cell span { font-weight: 600; white-space: nowrap; }
.mx-cell span i { font-size: 0.85rem; }
.mx-cell:hover { border-color: currentColor; }
.mx-cell:focus-visible { outline: 2px solid var(--p-primary-color); outline-offset: 1px; }
.mx-cell.ok, .mx-cell.resolved { background: var(--p-green-50); }
.mx-cell.ok span, .mx-cell.resolved span { color: var(--p-green-800); }
.mx-cell.nok { background: var(--p-red-50); }
.mx-cell.nok span { color: var(--p-red-700); }
.mx-cell.waiting { background: var(--p-blue-50); }
.mx-cell.waiting span { color: var(--p-blue-800); }
.mx-cell.held, .mx-cell.done { background: var(--p-orange-50); }
.mx-cell.held span, .mx-cell.done span { color: var(--p-orange-800); }
.mx-cell.na { background: none; }
.mx-cell.na span { color: var(--p-text-muted-color); font-weight: 400; }
.mx-none { margin: 0; }
.mx-empty { display: grid; justify-items: center; gap: 0.5rem; padding: 3rem 1.5rem; text-align: center; }
.mx-empty i { color: var(--p-primary-color); font-size: 2.2rem; }
.mx-empty p { max-width: 60ch; margin: 0; color: var(--p-text-muted-color); }
</style>
