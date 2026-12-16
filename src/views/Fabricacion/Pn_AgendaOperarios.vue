<template>
  <section class="agenda">
    <div class="agenda-toolbar">
      <div class="agenda-range">
        <SelectButton v-model="rangeMode" :options="rangeOptions" optionLabel="label" optionValue="value" :allowEmpty="false" />
        <div class="agenda-nav">
          <Button icon="pi pi-angle-left" text rounded @click="shift(-1)" />
          <strong class="agenda-label">{{ rangeLabel }}</strong>
          <Button icon="pi pi-angle-right" text rounded @click="shift(1)" />
          <Button label="Hoy" text size="small" @click="goToday" />
        </div>
      </div>
      <div class="agenda-actions">
        <Chip v-if="orderFilter && filteredOrderCode" removable :label="`OF ${filteredOrderCode}`" @remove="clearOrderFilter" />
        <Button icon="pi pi-refresh" text rounded title="Recalcular" :loading="loading" @click="load" />
      </div>
    </div>

    <div v-if="loading" class="agenda-skeleton">
      <Skeleton v-for="i in 4" :key="i" height="4.5rem" class="agenda-skeleton-row" />
    </div>
    <Message v-else-if="error" severity="error" :closable="false">{{ error }}</Message>
    <template v-else>
      <p v-if="!operatorBuckets.length && !unassignedRows.length" class="agenda-empty">
        <i class="pi pi-calendar"></i> No hay fases abiertas en este rango{{ orderFilter ? " para esta OF" : "" }}.
      </p>
      <div v-else class="agenda-board">
        <article v-for="bucket in operatorBuckets" :key="bucket.id" class="agenda-operator">
          <header><i class="pi pi-user"></i><strong>{{ bucket.name }}</strong><Tag severity="secondary" :value="`${bucket.rows.length} fase(s)`" /></header>
          <div class="agenda-rows">
            <PlanRowCard v-for="row in bucket.rows" :key="row.pkid" :row="row" :selectable="canSelect(row)" :selected="selected.has(row.pkid)"
              :published-names="publishedNames(row)" :show-executed="showExecuted(row)" @toggle="toggle(row.pkid)" />
          </div>
        </article>
        <article v-if="unassignedRows.length" class="agenda-operator agenda-unassigned">
          <header><i class="pi pi-question-circle"></i><strong>Sin operario asignado</strong><Tag severity="warn" :value="`${unassignedRows.length} fase(s)`" /></header>
          <div class="agenda-rows">
            <PlanRowCard v-for="row in unassignedRows" :key="row.pkid" :row="row" :selectable="canSelect(row)" :selected="selected.has(row.pkid)"
              :published-names="publishedNames(row)" :show-executed="showExecuted(row)" @toggle="toggle(row.pkid)" />
          </div>
        </article>
      </div>
    </template>

    <div v-if="selected.size" class="agenda-bar">
      <span>{{ selected.size }} fase(s) seleccionada(s)</span>
      <div>
        <Button label="Quitar selección" text severity="secondary" size="small" @click="selected = new Set()" />
        <Button label="Publicar recursos" icon="pi pi-send" size="small" @click="publishVisible = true" />
      </div>
    </div>

    <DlgPublicarRecursos v-model="publishVisible" :workOrderIds="[...selected]" @published="onPublished" />
  </section>
</template>

<script setup lang="ts">
import { computed, defineComponent, h, onMounted, ref, watch } from "vue";
import Button from "primevue/button";
import Chip from "primevue/chip";
import Message from "primevue/message";
import SelectButton from "primevue/selectbutton";
import Skeleton from "primevue/skeleton";
import Tag from "primevue/tag";
import Checkbox from "primevue/checkbox";
import { ordGet, ordMessage, workOrderSeverity, WORK_ORDER_STATUS_LABELS } from "@/services/Fabricacion/ordersApi";
import type { PlanRow, PlanOperator } from "@/services/Fabricacion/ordersApi";
import DlgPublicarRecursos from "./Dlg_PublicarRecursos.vue";

const props = defineProps<{ orderId?: number | null }>();

const orderFilter = ref<number | null>(props.orderId ?? null);
watch(() => props.orderId, (v) => { orderFilter.value = v ?? null; });
function clearOrderFilter() { orderFilter.value = null; }

const rangeOptions = [{ label: "Día", value: "day" }, { label: "Semana", value: "week" }];
const rangeMode = ref<"day" | "week">("day");
const anchorDate = ref(new Date());
const toIso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const startOfWeek = (d: Date) => { const date = new Date(d); const diff = (date.getDay() + 6) % 7; date.setDate(date.getDate() - diff); return date; };
const rangeDays = computed(() => {
  const start = rangeMode.value === "day" ? new Date(anchorDate.value) : startOfWeek(anchorDate.value);
  const count = rangeMode.value === "day" ? 1 : 7;
  const days: string[] = [];
  for (let i = 0; i < count; i++) { const d = new Date(start); d.setDate(d.getDate() + i); days.push(toIso(d)); }
  return days;
});
const DAY_NAMES = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const MONTH_NAMES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const longDate = (iso: string) => { const [y, m, d] = iso.split("-").map(Number); return `${DAY_NAMES[new Date(y, m - 1, d).getDay()]} ${d} de ${MONTH_NAMES[m - 1]}`; };
const rangeLabel = computed(() => rangeMode.value === "day" ? longDate(rangeDays.value[0])
  : `Semana del ${longDate(rangeDays.value[0])} al ${longDate(rangeDays.value[6])}`);
function shift(dir: number) { const d = new Date(anchorDate.value); d.setDate(d.getDate() + dir * (rangeMode.value === "day" ? 1 : 7)); anchorDate.value = d; }
function goToday() { anchorDate.value = new Date(); }

const loading = ref(false);
const error = ref("");
const rows = ref<PlanRow[]>([]);
const operatorNames = ref<Map<number, string>>(new Map());

async function load() {
  loading.value = true;
  error.value = "";
  try {
    const [plan, options] = await Promise.all([
      ordGet<{ content: PlanRow[] }>("/WebGetManufacturingPlan", { page: 0, size: 1000, sort: "start" }),
      ordGet<{ operators: PlanOperator[] }>("/WebGetManufacturingSimulatorOptions"),
    ]);
    rows.value = plan.content ?? [];
    operatorNames.value = new Map((options.operators ?? []).map((o) => [o.id, o.name]));
  } catch (e) {
    error.value = ordMessage(e) || "No se pudo cargar el plan.";
  } finally {
    loading.value = false;
  }
}
onMounted(load);

const filteredRows = computed(() => rows.value.filter((r) => !orderFilter.value || r.orderId === orderFilter.value));
const filteredOrderCode = computed(() => rows.value.find((r) => r.orderId === orderFilter.value)?.orderCode ?? null);
const visibleRows = computed(() => filteredRows.value.filter((r) => r.start && rangeDays.value.includes(r.start.substring(0, 10))));
const noTimeRows = computed(() => filteredRows.value.filter((r) => !r.start));

type OperatorBucket = { id: number; name: string; rows: PlanRow[] };
const operatorBuckets = computed<OperatorBucket[]>(() => {
  const map = new Map<number, OperatorBucket>();
  for (const row of [...visibleRows.value, ...noTimeRows.value]) {
    for (const opId of row.operatorIds) {
      if (!map.has(opId)) map.set(opId, { id: opId, name: operatorNames.value.get(opId) ?? `Operario ${opId}`, rows: [] });
      map.get(opId)!.rows.push(row);
    }
  }
  for (const bucket of map.values()) bucket.rows.sort((a, b) => (a.start ?? "").localeCompare(b.start ?? ""));
  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name, "es"));
});
const unassignedRows = computed(() => [...visibleRows.value, ...noTimeRows.value].filter((r) => !r.operatorIds.length));

const selected = ref<Set<number>>(new Set());
function canSelect(row: PlanRow) { return row.canPin && (row.status === "PENDING" || row.status === "READY"); }
function toggle(pkid: number) { const s = new Set(selected.value); if (s.has(pkid)) s.delete(pkid); else s.add(pkid); selected.value = s; }
const publishVisible = ref(false);
function onPublished() { selected.value = new Set(); void load(); }

function publishedNames(row: PlanRow): string {
  return (row.publishedEmployeeIds ?? []).map((id) => operatorNames.value.get(id) ?? `#${id}`).join(", ") || "—";
}
function showExecuted(row: PlanRow): boolean {
  if (!row.publishedEmployeeIds || row.status === "PENDING" || row.status === "READY") return false;
  const published = [...row.publishedEmployeeIds].sort().join(",");
  const real = [...row.operatorIds].sort().join(",");
  return published !== real || row.publishedMachineId !== row.machineId;
}

// Tarjeta de una fase dentro de la agenda: hora, OF/OT, máquina, estado, lo previsto/ejecutado y el bloqueo de material si lo hay.
const formatHm = (value: string | null) => (value ? value.substring(11, 16) : null);
const PlanRowCard = defineComponent({
  props: { row: { type: Object as () => PlanRow, required: true }, selectable: Boolean, selected: Boolean, publishedNames: String, showExecuted: Boolean },
  emits: ["toggle"],
  setup(p, { emit }) {
    return () => h("div", { class: ["agenda-card", { "agenda-card-selected": p.selected }] }, [
      p.selectable ? h(Checkbox, { modelValue: p.selected, binary: true, onChange: () => emit("toggle") }) : h("span", { class: "agenda-card-spacer" }),
      h("div", { class: "agenda-card-body" }, [
        h("div", { class: "agenda-card-time" }, p.row.start ? `${formatHm(p.row.start)}–${formatHm(p.row.end)}` : "Sin horario"),
        h("div", { class: "agenda-card-main" }, [
          h("strong", p.row.code), h("small", { class: "muted" }, ` · ${p.row.productCode} · ${p.row.orderCode}`),
          h("br"),
          h("small", { class: "muted" }, p.row.resource ?? "Sin máquina"),
        ]),
        h(Tag, { severity: workOrderSeverity(p.row.status), value: WORK_ORDER_STATUS_LABELS[p.row.status] ?? p.row.status, class: "agenda-card-status" }),
        p.row.materialBlock ? h(Tag, { severity: "warn", value: "Provisional · pendiente de material", class: "agenda-card-tag", title: p.row.materialBlock }) : null,
        p.row.issue ? h("small", { class: "agenda-card-issue" }, p.row.issue) : null,
        p.row.publishedEmployeeIds ? h("small", { class: "agenda-card-published" }, [
          h("i", { class: "pi pi-check-circle" }), ` Previsto: ${p.publishedNames}`,
          p.showExecuted ? h("span", { class: "agenda-card-executed" }, ` · Ejecutado: ${p.row.operators.join(", ") || "—"}`) : null,
        ]) : null,
      ]),
    ]);
  },
});
</script>

<style scoped>
.agenda { display: flex; flex-direction: column; gap: 1rem; }
.agenda-toolbar { display: flex; align-items: center; justify-content: space-between; gap: 1rem; flex-wrap: wrap; }
.agenda-range { display: flex; align-items: center; gap: 1rem; flex-wrap: wrap; }
.agenda-nav { display: flex; align-items: center; gap: 0.3rem; }
.agenda-label { min-width: 230px; }
.agenda-actions { display: flex; align-items: center; gap: 0.5rem; }
.agenda-skeleton { display: flex; flex-direction: column; gap: 0.6rem; }
.agenda-empty { padding: 2rem; text-align: center; color: var(--p-text-muted-color); }
.agenda-board { display: flex; flex-direction: column; gap: 1.1rem; }
.agenda-operator header { display: flex; align-items: center; gap: 0.5rem; margin-bottom: 0.5rem; color: #44522f; }
.agenda-operator header i { color: #7d9e0b; }
.agenda-unassigned header { color: #8a5a14; }
.agenda-unassigned header i { color: #c96a1e; }
.agenda-rows { display: flex; flex-direction: column; gap: 0.5rem; }
.agenda-card { display: flex; gap: 0.8rem; align-items: flex-start; padding: 0.7rem 0.9rem; border: 1px solid var(--p-surface-200); border-radius: 10px; background: #fff; }
.agenda-card-selected { border-color: #9cc10a; background: #fbfdf7; }
.agenda-card-spacer { width: 1.3rem; flex: 0 0 auto; }
.agenda-card-body { display: flex; align-items: flex-start; gap: 0.9rem; flex-wrap: wrap; flex: 1; }
.agenda-card-time { font-weight: 700; min-width: 110px; }
.agenda-card-main { min-width: 220px; }
.muted { color: var(--p-text-muted-color); }
.agenda-card-issue { display: block; margin-top: 0.2rem; color: #c0392b; }
.agenda-card-published { display: block; width: 100%; margin-top: 0.2rem; color: #2875b6; }
.agenda-card-executed { color: #16846e; font-weight: 600; }
.agenda-bar { position: sticky; bottom: 0; display: flex; align-items: center; justify-content: space-between; gap: 1rem; padding: 0.7rem 1rem; border: 1px solid #dfe8c8; border-radius: 10px; background: #fbfdf7; box-shadow: 0 -4px 14px rgba(31,41,55,.08); }
@media (max-width: 720px) { .agenda-toolbar { flex-direction: column; align-items: flex-start; } .agenda-card { flex-wrap: wrap; } }
</style>
