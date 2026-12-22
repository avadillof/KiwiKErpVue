<template>
  <section class="workshop-summary" aria-label="Resumen del taller">
    <header class="summary-header">
      <div>
        <h2><i class="pi pi-chart-pie" aria-hidden="true"></i> Resumen del taller</h2>
        <small v-if="loaded">Actualizado a las {{ data?.now.slice(11, 16) }}</small>
      </div>
      <div class="summary-tools">
        <DatePicker v-if="expanded" v-model="pickedDay" aria-label="Día del resumen" dateFormat="dd/mm/yy" showIcon iconDisplay="input"
          :minDate="minDay" :maxDate="maxDay" />
        <Button v-if="expanded" icon="pi pi-refresh" text rounded aria-label="Actualizar resumen" :loading="loading" @click="load" />
        <Button :icon="expanded ? 'pi pi-chevron-up' : 'pi pi-chevron-down'" text rounded
          :aria-label="expanded ? 'Colapsar resumen' : 'Expandir resumen'" :aria-expanded="expanded" @click="toggle" />
      </div>
    </header>

    <div v-if="expanded" class="summary-body" :aria-busy="loading">
      <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
      <div v-else-if="!loaded" class="summary-grid"><Skeleton v-for="i in 6" :key="i" height="9rem" /></div>
      <template v-else>
        <div class="summary-kpis">
          <span><b>{{ summary.atRisk }}</b> En riesgo</span>
          <span><b>{{ stats?.averagePercent == null ? "—" : stats.averagePercent + " %" }}</b> Ocupación prevista · 7 días</span>
          <span><b>{{ stats?.lateOrders.length ?? 0 }}</b> OF con retraso</span>
          <span><b>{{ stats?.unassigned ?? 0 }}</b> Sin máquina</span>
          <span><b>{{ when(stats?.planEnd) }}</b> Fin previsto del plan</span>
        </div>

        <div v-if="view" class="summary-grid">
          <article class="widget">
            <header><h3><i class="pi pi-lock" aria-hidden="true"></i> Bloqueos</h3><Tag :value="String(view.blocked.length)" severity="warn" /></header>
            <div v-if="view.blocked.length" class="segmented" role="group" aria-label="Filtrar bloqueos">
              <button v-for="kind in blockerKinds" :key="kind" type="button" :aria-pressed="blocker === kind" @click="blocker = kind">{{ kind }}</button>
            </div>
            <p v-if="!blocked.length" class="empty">{{ view.blocked.length ? "No hay bloqueos de este tipo." : "No hay fases bloqueadas." }}</p>
            <ul v-else class="widget-list">
              <li v-for="row in first(blocked, 'blocked')" :key="row.ot.pkid">
                <button class="widget-row" type="button" @click="emit('detail', row.ot.pkid)">
                  <span><b>{{ row.ot.operation }} · {{ row.ot.code }}</b><small>{{ row.ot.orderCode }} · {{ row.kind }}</small></span><i class="pi pi-angle-right" aria-hidden="true"></i>
                </button>
                <p class="row-note">{{ row.reasons[0] }}<template v-if="row.reasons.length > 1"> · {{ row.reasons.length - 1 }} motivo(s) más</template></p>
                <button v-for="child in row.children" :key="child.orderId" class="link-button" type="button" @click="openDelivery(child)">
                  {{ child.orderCode }} · {{ child.finish ? `lista el ${when(child.finish)}` : "sin fin previsto" }} <i class="pi pi-angle-right" aria-hidden="true"></i>
                </button>
                <p v-if="row.ot.canStartAt" class="row-note">Termina la espera el {{ when(row.ot.canStartAt) }}</p>
              </li>
            </ul>
            <button v-if="blocked.length > limit" class="link-button" type="button" @click="toggleList('blocked')">{{ more('blocked', blocked.length) }}</button>
          </article>

          <article class="widget">
            <header><h3><i class="pi pi-play-circle" aria-hidden="true"></i> Listas para lanzar</h3><Tag :value="String(view.ready.length)" severity="success" /></header>
            <p v-if="!view.ready.length" class="empty">No hay fases listas para iniciar.</p>
            <ul v-else class="widget-list">
              <li v-for="row in first(view.ready, 'ready')" :key="row.ot.pkid">
                <button class="widget-row" type="button" @click="row.plan?.start ? openPlan(row.plan.start, row.ot.code) : emit('detail', row.ot.pkid)">
                  <span>
                    <b>{{ row.ot.operation }} · {{ row.ot.code }}</b>
                    <small>{{ row.plan?.start ? when(row.plan.start) : "Sin hueco previsto" }}<template v-if="row.plan?.workMinutes != null"> · {{ hours(row.plan.workMinutes) }}</template></small>
                    <small>{{ collapseLabel(row.plan?.resource ?? "Sin máquina") }} · {{ row.plan?.operators.join(", ") || "Sin operario" }}</small>
                  </span>
                  <i class="pi pi-angle-right" aria-hidden="true"></i>
                </button>
                <small v-if="row.parallel.length" class="parallel"><i class="pi pi-sitemap" aria-hidden="true"></i> En paralelo en el plan con {{ row.parallel.join(", ") }}</small>
              </li>
            </ul>
            <button v-if="view.ready.length > limit" class="link-button" type="button" @click="toggleList('ready')">{{ more('ready', view.ready.length) }}</button>
          </article>

          <article class="widget capacity-widget">
            <header><h3><i class="pi pi-gauge" aria-hidden="true"></i> Carga y huecos</h3><span class="date-label">{{ date(day) }}</span></header>
            <div class="segmented" role="group" aria-label="Tipo de recurso">
              <button type="button" :aria-pressed="resourceType === 'machines'" @click="resourceType = 'machines'">Máquinas</button>
              <button type="button" :aria-pressed="resourceType === 'operators'" @click="resourceType = 'operators'">Operarios</button>
            </div>
            <p v-if="!capacity.length" class="empty">No hay recursos activos.</p>
            <p v-else-if="day < (data?.now.slice(0, 10) ?? '')" class="empty">El plan vigente muestra capacidad desde hoy.</p>
            <ul v-else class="widget-list">
              <li v-for="resource in first(capacity, 'capacity')" :key="resource.id">
                <button class="capacity-row" type="button" @click="openPlan(day, resource.label, resourceType)">
                  <span><b>{{ collapseLabel(resource.label) }}</b><strong>{{ resource.percent == null ? "Sin turno" : resource.percent + " %" }}</strong></span>
                  <div class="load-track" :class="{ full: (resource.percent ?? 0) >= 90 }" aria-hidden="true">
                    <div :style="{ width: Math.min(resource.percent ?? 0, 100) + '%' }"></div>
                  </div>
                  <small>{{ hours(resource.busy) }} planificadas · {{ hours(resource.available) }} de turno</small>
                  <small>{{ hours(resource.free) }} libres<template v-if="resource.next"> · Próximo hueco {{ resource.next }} ({{ hours(resource.nextMinutes ?? 0) }})</template></small>
                </button>
              </li>
            </ul>
            <button v-if="day >= (data?.now.slice(0, 10) ?? '') && capacity.length > limit" class="link-button" type="button" @click="toggleList('capacity')">{{ more('capacity', capacity.length) }}</button>
          </article>

          <article class="widget">
            <header>
              <h3><i class="pi pi-calendar-clock" aria-hidden="true"></i> Plan del día</h3>
              <button class="link-button" type="button" @click="openPlan(day)">Abrir plan <i class="pi pi-arrow-up-right" aria-hidden="true"></i></button>
            </header>
            <div class="segmented day-tabs" role="group" aria-label="Estado de las fases del día">
              <button v-for="option in dayOptions" :key="option.value" type="button" :aria-pressed="dayStatus === option.value" @click="dayStatus = option.value">
                <b>{{ option.count }}</b> {{ option.label }}
              </button>
            </div>
            <p v-if="!dayRows.length" class="empty">No hay fases de este estado para el día seleccionado.</p>
            <ul v-else class="widget-list">
              <li v-for="row in first(dayRows, 'day')" :key="row.pkid">
                <button class="widget-row" type="button" @click="dayStatus === 'done' ? emit('detail', row.pkid) : openPlan(day, row.code)">
                  <span><b>{{ row.operation || row.code }}</b><small>{{ row.code }} · {{ row.orderCode }}<template v-if="row.at"> · {{ when(row.at) }}</template></small></span><i class="pi pi-angle-right" aria-hidden="true"></i>
                </button>
              </li>
            </ul>
            <button v-if="dayRows.length > limit" class="link-button" type="button" @click="toggleList('day')">{{ more('day', dayRows.length) }}</button>
          </article>

          <article class="widget">
            <header><h3><i class="pi pi-flag" aria-hidden="true"></i> Entregas próximas</h3><Tag :value="String(view.deliveries.length)" severity="secondary" /></header>
            <p v-if="!view.deliveries.length" class="empty">No hay OF abiertas con fecha objetivo.</p>
            <ul v-else class="widget-list">
              <li v-for="row in first(view.deliveries, 'delivery')" :key="row.orderId">
                <button class="widget-row" type="button" @click="openDelivery(row)">
                  <span><b>{{ row.orderCode }} · {{ row.productCode }}</b><small>Objetivo {{ date(row.targetDate) }} · {{ row.finish ? `Fin ${when(row.finish)}` : (row.issue || "Sin fin previsto") }}</small></span>
                  <Tag :severity="row.margin === null ? 'secondary' : row.margin < 0 ? 'danger' : row.margin <= 1 ? 'warn' : 'success'" :value="marginLabel(row.margin)" />
                </button>
              </li>
            </ul>
            <button v-if="view.deliveries.length > limit" class="link-button" type="button" @click="toggleList('delivery')">{{ more('delivery', view.deliveries.length) }}</button>
          </article>

          <article class="widget">
            <header><h3><i class="pi pi-stopwatch" aria-hidden="true"></i> Desviación de tiempos</h3><span class="date-label">Últimos 30 días</span></header>
            <div class="segmented" role="group" aria-label="Agrupar desviaciones">
              <button type="button" :aria-pressed="deviationBy === 'center'" @click="deviationBy = 'center'">Por centro</button>
              <button type="button" :aria-pressed="deviationBy === 'phase'" @click="deviationBy = 'phase'">Por fase</button>
            </div>
            <p v-if="!deviations.length" class="empty">Aún no hay fases terminadas con tiempo estándar e historial completo.</p>
            <template v-else>
              <p class="row-note">Estándar de la ruta frente a tiempo activo registrado, sin pausas.</p>
              <ul class="widget-list">
                <li v-for="row in first(deviations, 'deviation')" :key="row.key">
                  <div class="widget-row">
                    <span><b>{{ row.label }}</b><small>{{ hours(Math.round(row.standard)) }} previstas · {{ hours(Math.round(row.actual)) }} reales · {{ row.sample }} {{ row.sample === 1 ? "fase" : "fases" }}</small></span>
                    <Tag :severity="row.delta > 0 ? 'warn' : 'success'" :value="`${row.percent > 0 ? '+' : ''}${row.percent} %`" />
                  </div>
                </li>
              </ul>
              <button v-if="deviations.length > limit" class="link-button" type="button" @click="toggleList('deviation')">{{ more('deviation', deviations.length) }}</button>
            </template>
          </article>
        </div>
        <details v-if="stats" class="weekly-overview">
          <summary>Estado de la cola y ocupación por máquina · 7 días</summary>
          <div class="summary-kpis">
            <span><b>{{ summary.ready }}</b> Listas</span>
            <span><b>{{ summary.inProgress }}</b> En curso</span>
            <span><b>{{ summary.blocked }}</b> Bloqueadas</span>
          </div>
          <div class="weekly-grid">
            <div v-for="machine in stats.loads" :key="machine.id" class="capacity-row">
              <span><b>{{ collapseLabel(machine.label) }}</b><strong>{{ machine.percent == null ? "Sin turno" : machine.percent + " %" }}</strong></span>
              <div class="load-track" :class="{ full: (machine.percent ?? 0) >= 90 }" aria-hidden="true">
                <div :style="{ width: (machine.percent ?? 0) + '%' }"></div>
              </div>
              <small>{{ hours(machine.busyMinutes) }} planificadas · {{ hours(machine.availableMinutes) }} de turno</small>
            </div>
          </div>
        </details>
      </template>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref, watch } from "vue";
import Button from "primevue/button";
import DatePicker from "primevue/datepicker";
import Message from "primevue/message";
import Skeleton from "primevue/skeleton";
import Tag from "primevue/tag";
import { ordGet, ordMessage, type WorkOrderSummary } from "@/services/Fabricacion/ordersApi";
import { collapseLabel, hours } from "@/services/Fabricacion/planTimeline";
import { sequencerSummary } from "@/services/Fabricacion/sequencerSummary";
import { toIsoDate } from "@/services/Fabricacion/simulatorApi";
import { resourceCapacity, workshopView, type PlanningFocus, type WorkshopData } from "@/services/Fabricacion/workshopWidgets";

const props = defineProps<{ summary: WorkOrderSummary; revision: number }>();
const day = defineModel<string>("day", { required: true });
const emit = defineEmits<{ detail: [id: number]; order: [id: number]; plan: [focus: PlanningFocus] }>();
const key = "kiwik.board.summary.expanded";
function readExpanded() {
  try { return localStorage.getItem(key) !== "0"; } catch { return true; }
}
const expanded = ref(readExpanded());
function toggle() {
  expanded.value = !expanded.value;
  try { localStorage.setItem(key, expanded.value ? "1" : "0"); } catch { /* Preferencia opcional. */ }
}

const data = ref<WorkshopData | null>(null);
const error = ref("");
const loading = ref(false);
const loaded = computed(() => data.value?.day === day.value);
const pickedDay = computed({
  get: () => new Date(`${day.value}T12:00:00`),
  set: (value: Date | null) => { if (value) day.value = toIsoDate(value); },
});
const calendarDay = (offset: number) => {
  const start = new Date(`${data.value?.now.slice(0, 10) ?? toIsoDate(new Date())}T12:00:00`);
  start.setDate(start.getDate() + offset);
  return start;
};
const minDay = computed(() => calendarDay(-29));
const maxDay = computed(() => calendarDay(59));
let request = 0;
async function load() {
  const mine = ++request;
  const selected = day.value;
  loading.value = true;
  error.value = "";
  try {
    const result = await ordGet<WorkshopData>("/WebGetManufacturingWorkshopWidgets", { day: selected });
    if (mine === request) data.value = result;
  } catch (e) {
    if (mine === request) error.value = ordMessage(e) || "No se pudo cargar el resumen del taller.";
  } finally {
    if (mine === request) loading.value = false;
  }
}
let timer: ReturnType<typeof setTimeout>;
watch([expanded, day, () => props.revision], () => {
  ++request;
  clearTimeout(timer);
  if (expanded.value) timer = setTimeout(() => void load(), 140);
}, { immediate: true });
onBeforeUnmount(() => { ++request; clearTimeout(timer); });

const stats = computed(() => data.value && sequencerSummary(data.value));
const view = computed(() => data.value && workshopView(data.value));
const blocker = ref("Todos");
const blockerKinds = computed(() => ["Todos", ...new Set(view.value?.blocked.map((row) => row.kind))]);
const blocked = computed(() => (view.value?.blocked ?? []).filter((row) => blocker.value === "Todos" || row.kind === blocker.value));
watch(blockerKinds, (kinds) => { if (!kinds.includes(blocker.value)) blocker.value = "Todos"; });
const resourceType = ref<"machines" | "operators">("machines");
const capacity = computed(() => data.value && view.value
  ? resourceCapacity(resourceType.value === "machines" ? data.value.capacityMachines : data.value.capacityOperators,
    view.value.jobs, day.value, data.value.now, resourceType.value === "operators") : []);
const dayStatus = ref<"plan" | "running" | "pending" | "done">("plan");
const dayOptions = computed(() => [
  { value: "plan", label: "En el plan", count: view.value?.dayJobs.length ?? 0 },
  { value: "done", label: "Terminadas", count: view.value?.finished.length ?? 0 },
  { value: "running", label: "En curso / pausa", count: view.value?.running.length ?? 0 },
  { value: "pending", label: "Por iniciar", count: view.value?.pending.length ?? 0 },
] as const);
const dayRows = computed<{ pkid: number; code: string; orderCode: string; operation: string | null; at: string | null }[]>(() => {
  if (dayStatus.value === "done") return (view.value?.finished ?? []).map((row) => ({ ...row, at: row.finishedAt }));
  const jobs = dayStatus.value === "running" ? view.value?.running : dayStatus.value === "pending" ? view.value?.pending : view.value?.dayJobs;
  return (jobs ?? []).map((row) => ({ ...row, at: row.start }));
});
const deviationBy = ref<"center" | "phase">("center");
const deviations = computed(() => view.value?.deviations(deviationBy.value) ?? []);
const limit = 4;
const openLists = reactive<Record<string, boolean>>({});
function toggleList(list: string) { openLists[list] = !openLists[list]; }
const first = <T,>(rows: T[], list: string) => openLists[list] ? rows : rows.slice(0, limit);
const more = (list: string, count: number) => openLists[list] ? "Ver menos" : `Ver ${count - limit} más`;
const date = (value?: string | null) => value ? `${value.slice(8, 10)}/${value.slice(5, 7)}` : "—";
const when = (value?: string | null) => value ? `${date(value)} ${value.slice(11, 16)}` : "—";
const marginLabel = (days: number | null) => days === null ? "Sin previsión" : days === 0 ? "Sin margen" : days < 0
  ? `${Math.abs(days)} d tarde` : `${days} d de margen`;
function openPlan(at?: string | null, query?: string, group?: PlanningFocus["group"]) {
  emit("plan", { day: at?.slice(0, 10), query, group });
}
function openDelivery(row: { orderId: number; orderCode: string }) {
  const firstJob = view.value?.jobs.filter((job) => job.orderId === row.orderId && job.start)
    .sort((a, b) => a.start!.localeCompare(b.start!))[0];
  if (firstJob) openPlan(firstJob.start, row.orderCode, "orders");
  else emit("order", row.orderId);
}
</script>

<style scoped>
.workshop-summary { margin-top: 14px; border: 1px solid #dfe6d7; border-radius: 14px; background: #fff; color: #233049; }
.summary-header { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: .75rem; padding: 12px 16px; }
.summary-header h2 { margin: 0; font-size: 1rem; }
.summary-header h2 i { color: #be4f75; margin-right: 4px; }
.summary-header small, .date-label { color: #566479; }
.summary-tools { display: flex; align-items: center; gap: 5px; }
.summary-tools :deep(.p-datepicker) { width: 10rem; }
.summary-body { padding: 12px 16px 16px; border-top: 1px solid #e8eee1; }
.summary-kpis { display: flex; flex-wrap: wrap; gap: .45rem .7rem; margin-bottom: .8rem; }
.summary-kpis span { border: 1px solid #e6eddb; border-radius: 7px; padding: 5px 9px; background: #f7faf1; font-size: .79rem; }
.summary-kpis b { margin-right: 4px; color: #41580e; font-variant-numeric: tabular-nums; }
.summary-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: .75rem; align-items: start; }
.widget { min-width: 0; border: 1px solid #e1e9d8; border-radius: 10px; padding: .8rem .85rem; background: #fff; }
.widget > header { display: flex; justify-content: space-between; align-items: center; gap: .35rem; min-height: 28px; }
.widget h3 { margin: 0; font-size: .91rem; }
.widget h3 i { margin-right: .25rem; color: #6a8615; }
.date-label { font-size: .74rem; white-space: nowrap; }
.segmented { display: flex; gap: .3rem; flex-wrap: wrap; margin-top: .5rem; }
.segmented button { border: 1px solid #e3e9db; background: #f7f9f5; border-radius: 6px; padding: 4px 7px; color: #425168; font-size: .73rem; cursor: pointer; }
.segmented button[aria-pressed="true"] { border-color: #b6cc77; background: #edf5d9; color: #3d540d; }
.widget-list { list-style: none; padding: 0; margin: .45rem 0 0; }
.widget-list li + li { border-top: 1px solid #edf0e9; }
.widget-list li { padding: 4px 0; }
.widget-row, .capacity-row { width: 100%; color: inherit; background: transparent; padding: 6px 3px; border: 0; text-align: left; }
.widget-row { display: flex; justify-content: space-between; align-items: center; gap: 7px; }
.widget-row span:first-child { min-width: 0; }
.widget-row b, .capacity-row b { font-size: .79rem; overflow-wrap: anywhere; }
.widget-row small, .capacity-row small { display: block; color: #566479; font-size: .75rem; overflow-wrap: anywhere; }
button.widget-row, .capacity-row, .link-button { cursor: pointer; border-radius: 5px; }
button.widget-row:hover, .capacity-row:hover, .link-button:hover { background: #f2f7e8; }
button:focus-visible { outline: 2px solid #6c881b; outline-offset: 1px; }
.empty, .row-note { margin: .5rem 0 .15rem; color: #526179; font-size: .78rem; }
.row-note { margin: 2px 3px 4px; }
.link-button { display: inline-flex; gap: 4px; align-items: center; background: transparent; border: 0; padding: 4px 5px; color: #496217; font-size: .74rem; font-weight: 650; }
.parallel { display: inline-block; margin: 1px 3px 4px; color: #22624b; font-size: .72rem; }
.capacity-row > span { display: flex; align-items: center; justify-content: space-between; gap: .45rem; }
.capacity-row strong { font-size: .75rem; white-space: nowrap; }
.load-track { height: 6px; margin: 4px 0; overflow: hidden; border-radius: 6px; background: #e9eee4; }
.load-track div { height: 100%; border-radius: inherit; background: #8fac24; }
.load-track.full div { background: #c67437; }
.weekly-overview { margin-top: .8rem; border: 1px solid #e1e9d8; border-radius: 9px; padding: .65rem .85rem; }
.weekly-overview summary { cursor: pointer; font-size: .82rem; font-weight: 650; }
.weekly-overview .summary-kpis { margin: .65rem 0 .4rem; }
.weekly-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(13rem, 1fr)); gap: .45rem .9rem; }
.weekly-grid .capacity-row { cursor: default; }
@media (max-width: 1120px) { .summary-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 690px) { .summary-grid { grid-template-columns: minmax(0, 1fr); } .summary-header, .summary-body { padding-inline: 10px; } }
</style>
