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
      <div v-else-if="!loaded" class="summary-grid"><Skeleton v-for="i in 6" :key="i" height="17rem" /></div>
      <template v-else-if="view && state">
        <div class="verdict" :class="state.tone">
          <i :class="VERDICT_ICON[state.tone]" aria-hidden="true"></i>
          <div><strong>{{ state.title }}</strong><p>{{ state.facts.join(" · ") }}</p></div>
        </div>

        <div class="summary-grid">
          <article class="widget">
            <header><h3>{{ dayTitle }}</h3><button class="link-button" type="button" @click="openPlan(day)">Abrir plan <i class="pi pi-arrow-up-right" aria-hidden="true"></i></button></header>
            <p v-if="!dayTotal" class="empty">{{ day < today ? "No se terminó ninguna fase." : "No hay fases previstas." }}</p>
            <div v-else class="day">
              <div class="ring"><Chart type="doughnut" :data="ringData" :options="ringOptions" role="img" :aria-label="`${view.finished.length} de ${dayTotal} fases terminadas`" /><span aria-hidden="true"><b>{{ Math.round(view.finished.length / dayTotal * 100) }} %</b>terminado</span></div>
              <ul class="legend">
                <li v-for="part in dayParts" :key="part.key"><button type="button" :disabled="!part.count" @click="show(part.key)"><i :style="{ background: part.color }" aria-hidden="true"></i><b>{{ part.count }}</b>{{ part.label }}</button></li>
              </ul>
            </div>
            <footer v-if="view.ready.length" class="next">
              <button type="button" @click="show('ready')"><i class="pi pi-play-circle" aria-hidden="true"></i><span><b>{{ view.ready.length === 1 ? "1 fase puede" : `${view.ready.length} fases pueden` }} empezar ya</b><small>{{ view.ready[0].ot.operation }}{{ view.ready[0].plan?.resource ? ` en ${collapseLabel(view.ready[0].plan.resource)}` : "" }}</small></span><i class="pi pi-angle-right" aria-hidden="true"></i></button>
            </footer>
            <p v-else-if="day >= today && dayTotal" class="foot">Ninguna fase puede empezar ahora mismo.</p>
          </article>

          <article class="widget">
            <header><h3>Qué frena el trabajo</h3><span v-if="view.blocked.length" class="date-label">{{ view.blocked.length === 1 ? "1 fase" : `${view.blocked.length} fases` }} sin poder empezar</span></header>
            <p v-if="!groups.length" class="empty good"><i class="pi pi-check-circle" aria-hidden="true"></i>Nada frena el trabajo.</p>
            <ul v-else class="bars">
              <li v-for="group in groups" :key="group.kind">
                <button type="button" @click="show('blocked', group.kind)">
                  <span><i v-if="group.action" class="pi pi-exclamation-triangle" aria-hidden="true"></i>{{ group.label }}</span><b>{{ group.rows.length }}</b>
                  <i class="track" aria-hidden="true"><i :class="{ action: group.action }" :style="{ width: group.percent + '%' }"></i></i>
                </button>
              </li>
            </ul>
            <p v-if="groups.length" class="foot">{{ groups.some((group) => group.action) ? "En naranja, lo que necesita que alguien actúe. En gris, lo que solo espera a la fase anterior." : "Todo espera a que acabe lo anterior; no hay que hacer nada." }}</p>
          </article>

          <article class="widget">
            <header><h3>¿Llegamos a las entregas?</h3><span v-if="stats?.planEnd" class="date-label">Fin del plan {{ date(stats?.planEnd) }}</span></header>
            <p v-if="!scale.rows.length" class="empty">No hay OF abiertas con fecha objetivo.</p>
            <template v-else>
              <ul class="deliveries">
                <li v-for="row in scale.rows.slice(0, LIMIT)" :key="row.orderId">
                  <button type="button" v-tooltip.top="deliveryText(row)" :aria-label="deliveryText(row)" @click="openDelivery(row)">
                    <span class="d-name"><b>{{ row.orderCode }}</b><small>{{ row.productCode }}</small></span>
                    <span class="d-line" aria-hidden="true">
                      <i v-if="row.end !== null" class="span" :class="marginTone(row.margin)" :style="{ left: Math.min(row.end, row.target) + '%', width: Math.abs(row.target - row.end) + '%' }"></i>
                      <i class="goal" :style="{ left: row.target + '%' }"></i>
                      <i v-if="row.end !== null" class="end" :class="marginTone(row.margin)" :style="{ left: row.end + '%' }"></i>
                    </span>
                    <span class="d-margin" :class="marginTone(row.margin)">{{ marginLabel(row.margin) }}</span>
                  </button>
                </li>
              </ul>
              <div class="d-axis" aria-hidden="true"><span></span><span><i>{{ date(scale.from) }}</i><i>{{ date(scale.to) }}</i></span><span></span></div>
              <p class="foot key"><span><i class="end ok"></i>Fin previsto</span><span><i class="goal"></i>Fecha objetivo</span>
                <button v-if="scale.rows.length > LIMIT" class="link-button" type="button" @click="show('deliveries')">Ver las {{ scale.rows.length }}</button></p>
            </template>
          </article>

          <article class="widget">
            <header><h3>Carga</h3><SelectButton v-model="resourceType" :options="resourceOptions" optionLabel="label" optionValue="value" :allowEmpty="false" size="small" aria-label="Tipo de recurso" /></header>
            <template v-if="resourceType === 'machines'">
              <p v-if="!grid.rows.length || !grid.dates.length" class="empty">Ninguna máquina tiene turno en los próximos 7 días.</p>
              <div v-else class="heat" :style="{ gridTemplateColumns: `minmax(5.5rem, 1.5fr) repeat(${grid.dates.length}, minmax(2.2rem, 1fr))` }">
                <span></span><span v-for="d in grid.dates" :key="d" class="h-day" :class="{ today: d === today }">{{ weekday(d) }}</span>
                <template v-for="row in gridRows" :key="row.id">
                  <span class="h-name" :title="row.label">{{ collapseLabel(row.label) }}</span>
                  <button v-for="cell in row.cells" :key="cell.date" type="button" class="cell" :class="heatTone(cell.percent)" v-tooltip.top="loadText(cell, cell.date)" :aria-label="`${collapseLabel(row.label)}, ${date(cell.date)}: ${loadText(cell, cell.date)}`" @click="openPlan(cell.date, row.label, 'machines')">{{ cell.percent == null ? "–" : `${cell.percent}%` }}</button>
                </template>
              </div>
              <p class="foot">{{ stats?.averagePercent == null ? "" : `Ocupación media a 7 días: ${stats.averagePercent} %.` }}
                <button v-if="grid.rows.length > LIMIT" class="link-button" type="button" :aria-expanded="allMachines" @click="allMachines = !allMachines">{{ allMachines ? "Ver menos" : `Ver las ${grid.rows.length} máquinas` }}</button></p>
            </template>
            <template v-else>
              <p v-if="day < today" class="empty">El plan solo tiene la carga desde hoy.</p>
              <p v-else-if="!people.length" class="empty">No hay operarios activos.</p>
              <ul v-else class="bars">
                <li v-for="person in people.slice(0, LIMIT)" :key="person.id"><button type="button" v-tooltip.top="loadText(person, day)" @click="openPlan(day, person.label, 'operators')">
                  <span>{{ person.label }}</span><b>{{ person.percent == null ? "Sin turno" : `${person.percent} %` }}</b>
                  <i class="track" aria-hidden="true"><i :class="(person.percent ?? 0) >= 90 ? 'action' : 'load'" :style="{ width: Math.min(100, person.percent ?? 0) + '%' }"></i></i></button></li>
              </ul>
              <p v-if="people.length && day >= today" class="foot">Turno ocupado el {{ date(day) }}. <button v-if="people.length > LIMIT" class="link-button" type="button" @click="show('people')">Ver los {{ people.length }}</button></p>
            </template>
          </article>

          <article class="widget">
            <header><h3>Ritmo del taller</h3><span class="date-label">Últimos 14 días</span></header>
            <p v-if="pace.average === null && !pace.points.some((point) => point.count)" class="empty">Aún no hay fases terminadas en este periodo.</p>
            <template v-else>
              <p class="big"><b>{{ pace.average ?? "–" }}</b> fases terminadas al día, de media</p>
              <div class="pace"><Chart type="bar" :data="paceData" :options="paceOptions" role="img" :aria-label="paceText" /></div>
              <p class="foot">Hoy van {{ pace.points[pace.points.length - 1].count }}. La media no cuenta hoy ni los días sin actividad.</p>
            </template>
          </article>

          <article class="widget">
            <header><h3>¿Se cumplen los tiempos?</h3><SelectButton v-model="deviationBy" :options="deviationOptions" optionLabel="label" optionValue="value" :allowEmpty="false" size="small" aria-label="Agrupar tiempos" /></header>
            <p v-if="!deviations.length" class="empty">Aún no hay fases terminadas con tiempo previsto e historial completo.</p>
            <template v-else>
              <ul class="devs">
                <li v-for="row in deviations.slice(0, LIMIT)" :key="row.key" v-tooltip.top="deviationText(row)" tabindex="0" :aria-label="`${row.label}: ${deviationText(row)}`">
                  <span :title="row.label">{{ row.label }}</span>
                  <i class="axis" aria-hidden="true"><i :class="row.percent > 0 ? 'slow' : 'fast'" :style="{ width: Math.min(100, Math.abs(row.percent)) / 2 + '%' }"></i></i>
                  <b>{{ row.percent > 0 ? "+" : "" }}{{ row.percent }} %</b>
                </li>
              </ul>
              <p class="foot key"><span><i class="k fast"></i>Más rápido que la ruta</span><span><i class="k slow"></i>Más lento</span><span>30 días</span>
                <button v-if="deviations.length > LIMIT" class="link-button" type="button" @click="show('deviations')">Ver los {{ deviations.length }}</button></p>
            </template>
          </article>
        </div>
      </template>
    </div>

    <Drawer
      v-model:visible="panelOpen"
      position="right"
      :style="{ width: 'min(41rem, 100vw)' }"
      :aria-labelledby="panelHeadingId"
      :pt="{ header: { class: 'workshop-drawer-header' }, content: { class: 'workshop-drawer-content' }, mask: { class: 'workshop-drawer-mask' } }"
    >
      <template #header>
        <div class="detail-title">
          <span class="detail-icon" :class="{ 'detail-icon--warning': panelGroup?.action }">
            <i :class="panelGroup?.action ? 'pi pi-exclamation-triangle' : 'pi pi-list-check'" aria-hidden="true"></i>
          </span>
          <div>
            <h2 :id="panelHeadingId">{{ panelTitle }}</h2>
            <p v-if="panel?.what === 'blocked'">
              {{ panelBlocked.length === 1 ? "1 fase" : `${panelBlocked.length} fases` }}
              en {{ blockedOrders.length === 1 ? "1 orden de fabricación" : `${blockedOrders.length} órdenes de fabricación` }}
            </p>
          </div>
        </div>
      </template>

      <div v-if="panel?.what === 'blocked'" class="blocked-orders">
        <details v-for="(order, index) in blockedOrders" :key="order.id" class="blocked-order" :open="index === 0">
          <summary class="blocked-order-heading">
            <i class="pi pi-chevron-right order-chevron" aria-hidden="true"></i>
            <strong>{{ order.code }}</strong>
            <Tag :value="order.phases.length === 1 ? '1 fase' : `${order.phases.length} fases`" severity="secondary" />
          </summary>
          <div v-if="order.common.length" class="shared-blocks">
            <strong>Motivos comunes</strong>
            <MotivosBloqueo :reasons="order.common" />
          </div>
          <ul class="phase-list">
            <li v-for="{ row, reasons } in order.phases" :key="row.ot.pkid" class="phase-card">
              <button class="widget-row" type="button" @click="go(() => emit('detail', row.ot.pkid))">
                <span><b>{{ row.ot.operation || row.ot.code }}</b><small>{{ row.ot.code }}</small></span>
                <i class="pi pi-arrow-right" aria-hidden="true"></i>
              </button>
              <div v-if="reasons.length || row.children.length || row.ot.canStartAt" class="phase-notes">
                <MotivosBloqueo v-if="reasons.length" :reasons="reasons" />
                <button v-for="child in row.children" :key="child.orderId" class="link-button" type="button" @click="go(() => openDelivery(child))">
                  {{ child.orderCode }} · {{ child.finish ? `lista el ${when(child.finish)}` : "sin fin previsto" }}
                  <i class="pi pi-arrow-right" aria-hidden="true"></i>
                </button>
                <p v-if="row.ot.canStartAt" class="wait-note"><i class="pi pi-clock" aria-hidden="true"></i> Termina la espera el {{ when(row.ot.canStartAt) }}</p>
              </div>
            </li>
          </ul>
        </details>
      </div>
      <ul v-else-if="panel && view" class="widget-list">
        <template v-if="panel.what === 'ready'">
          <li v-for="row in view.ready" :key="row.ot.pkid">
            <button class="widget-row" type="button" @click="go(() => row.plan?.start ? openPlan(row.plan.start, row.ot.code) : emit('detail', row.ot.pkid))"><span><b>{{ row.ot.operation }}</b><small>{{ row.ot.code }} · {{ row.plan?.start ? when(row.plan.start) : "Sin hueco previsto" }}<template v-if="row.plan?.workMinutes != null"> · {{ hours(row.plan.workMinutes) }}</template></small><small>{{ collapseLabel(row.plan?.resource ?? "Sin máquina") }} · {{ row.plan?.operators.join(", ") || "Sin operario" }}</small></span><i class="pi pi-angle-right" aria-hidden="true"></i></button>
            <small v-if="row.parallel.length" class="parallel"><i class="pi pi-sitemap" aria-hidden="true"></i> A la vez que {{ row.parallel.join(", ") }}</small>
          </li>
        </template>
        <template v-else-if="panel.what === 'deliveries'">
          <li v-for="row in scale.rows" :key="row.orderId"><button class="widget-row" type="button" @click="go(() => openDelivery(row))"><span><b>{{ row.orderCode }}</b><small>{{ row.productCode }}</small><small>{{ deliveryText(row) }}</small></span><Tag :severity="MARGIN_SEVERITY[marginTone(row.margin)]" :value="marginLabel(row.margin)" /></button></li>
        </template>
        <template v-else-if="panel.what === 'people'">
          <li v-for="person in people" :key="person.id"><button class="widget-row" type="button" @click="go(() => openPlan(day, person.label, 'operators'))"><span><b>{{ person.label }}</b><small>{{ loadText(person, day) }}</small></span><b>{{ person.percent == null ? "Sin turno" : `${person.percent} %` }}</b></button></li>
        </template>
        <template v-else-if="panel.what === 'deviations'">
          <li v-for="row in deviations" :key="row.key"><div class="widget-row"><span><b>{{ row.label }}</b><small>{{ deviationText(row) }}</small></span><Tag :severity="row.percent > 0 ? 'warn' : 'success'" :value="`${row.percent > 0 ? '+' : ''}${row.percent} %`" /></div></li>
        </template>
        <template v-else>
          <li v-for="row in panelPhases" :key="row.pkid"><button class="widget-row" type="button" @click="go(() => panel?.what === 'done' ? emit('detail', row.pkid) : openPlan(day, row.code))"><span><b>{{ row.operation || row.code }}</b><small>{{ row.code }} · {{ row.orderCode }}<template v-if="row.at"> · {{ when(row.at) }}</template></small></span><i class="pi pi-angle-right" aria-hidden="true"></i></button></li>
        </template>
      </ul>
    </Drawer>
  </section>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, useId, watch } from "vue";
import Button from "primevue/button";
import Chart from "primevue/chart";
import DatePicker from "primevue/datepicker";
import Drawer from "primevue/drawer";
import Message from "primevue/message";
import SelectButton from "primevue/selectbutton";
import Skeleton from "primevue/skeleton";
import Tag from "primevue/tag";
import { ordGet, ordMessage } from "@/services/Fabricacion/ordersApi";
import { setMilestones } from "@/services/Fabricacion/qualityMilestones";
import { collapseLabel, hours } from "@/services/Fabricacion/planTimeline";
import { sequencerSummary } from "@/services/Fabricacion/sequencerSummary";
import { toIsoDate } from "@/services/Fabricacion/simulatorApi";
import { blockGroups, deliveryScale, headline, loadGrid, rhythm, type Blocked, type Delivery } from "@/services/Fabricacion/workshopVisuals";
import { resourceCapacity, workshopView, type PlanningFocus, type WorkshopData } from "@/services/Fabricacion/workshopWidgets";
import MotivosBloqueo from "./Pn_MotivosBloqueo.vue";

const props = defineProps<{ revision: number }>();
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
    if (mine === request) { data.value = result; setMilestones(result.milestones); }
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
const today = computed(() => data.value?.now.slice(0, 10) ?? toIsoDate(new Date()));
const LIMIT = 6;

const VERDICT_ICON = { ok: "pi pi-check-circle", warn: "pi pi-exclamation-triangle", bad: "pi pi-exclamation-circle" };
const state = computed(() => view.value && headline(view.value, stats.value?.unassigned ?? 0));

// ------------------------------------------------------------------ el día
const COLORS = { done: "#7f8b99", running: "#147452", pending: "#7c9c12" };
const dayTitle = computed(() => (day.value === today.value ? "Hoy" : new Date(`${day.value}T12:00:00`).toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" })));
const dayParts = computed(() => [
  { key: "done" as const, label: "Terminadas", count: view.value?.finished.length ?? 0, color: COLORS.done },
  { key: "running" as const, label: "En curso o en pausa", count: view.value?.running.length ?? 0, color: COLORS.running },
  { key: "pending" as const, label: "Por empezar", count: view.value?.pending.length ?? 0, color: COLORS.pending },
]);
const dayTotal = computed(() => dayParts.value.reduce((sum, part) => sum + part.count, 0));
const ringData = computed(() => ({ labels: dayParts.value.map((part) => part.label), datasets: [{ data: dayParts.value.map((part) => part.count), backgroundColor: dayParts.value.map((part) => part.color), borderColor: "#fff", borderWidth: 2 }] }));
const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? (false as const) : { duration: 300 };
const ringOptions = { responsive: true, maintainAspectRatio: false, cutout: "72%", animation: still, plugins: { legend: { display: false } } };

const groups = computed(() => blockGroups(view.value?.blocked ?? []));
const scale = computed(() => deliveryScale(view.value?.deliveries ?? [], today.value));

// ------------------------------------------------------------------ carga
const resourceType = ref<"machines" | "operators">("machines");
const resourceOptions = [{ label: "Máquinas", value: "machines" }, { label: "Operarios", value: "operators" }];
const allMachines = ref(false);
const grid = computed(() => (data.value && view.value ? loadGrid(data.value, view.value.jobs) : { dates: [], rows: [] }));
const gridRows = computed(() => (allMachines.value ? grid.value.rows : grid.value.rows.slice(0, LIMIT)));
const people = computed(() => (data.value && view.value ? resourceCapacity(data.value.capacityOperators, view.value.jobs, day.value, data.value.now, true) : []));
const heatTone = (percent: number | null) => (percent === null ? "off" : percent >= 90 ? "full" : percent >= 60 ? "l4" : percent >= 30 ? "l3" : percent >= 10 ? "l2" : percent > 0 ? "l1" : "l0");
type Load = { available: number; busy: number; free: number; next: string | null; nextMinutes: number | null };
const loadText = (row: Load, at: string) => (!row.available && !row.busy ? "Sin turno"
  : `${hours(row.busy)} de ${hours(row.available)} de turno, ${hours(row.free)} libres${row.next && at === today.value ? `. Próximo hueco a las ${row.next} (${hours(row.nextMinutes ?? 0)})` : ""}`);
const weekday = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("es-ES", { weekday: "short", day: "numeric" });

// ------------------------------------------------------------------ ritmo
const pace = computed(() => rhythm(data.value?.completed ?? [], today.value));
const paceData = computed(() => ({ labels: pace.value.points.map((point) => weekday(point.date)), datasets: [{ data: pace.value.points.map((point) => point.count), backgroundColor: pace.value.points.map((point) => (point.date === today.value ? "#c3d38c" : COLORS.pending)), borderRadius: 4, maxBarThickness: 22 }] }));
const paceText = computed(() => `Fases terminadas por día: ${pace.value.points.map((point) => `${date(point.date)}, ${point.count}`).join("; ")}`);
const paceOptions = {
  responsive: true, maintainAspectRatio: false, animation: still,
  plugins: { legend: { display: false }, tooltip: { displayColors: false, callbacks: { label: (item: { parsed: { y: number } }) => `${item.parsed.y} ${item.parsed.y === 1 ? "fase terminada" : "fases terminadas"}` } } },
  scales: { x: { grid: { display: false }, ticks: { color: "#566479", font: { size: 11 }, maxRotation: 0, autoSkipPadding: 8 } }, y: { beginAtZero: true, grid: { color: "#edf0e9" }, border: { display: false }, ticks: { precision: 0, maxTicksLimit: 4, color: "#566479", font: { size: 11 } } } },
};

const deviationBy = ref<"center" | "phase">("center");
const deviationOptions = [{ label: "Centro", value: "center" }, { label: "Fase", value: "phase" }];
const deviations = computed(() => view.value?.deviations(deviationBy.value) ?? []);
const deviationText = (row: { standard: number; actual: number; sample: number }) => `${hours(Math.round(row.standard))} previstas, ${hours(Math.round(row.actual))} reales, ${row.sample} ${row.sample === 1 ? "fase" : "fases"}`;

// ------------------------------------------------------------------ el detalle, en un panel lateral
type Panel = "done" | "running" | "pending" | "ready" | "blocked" | "deliveries" | "people" | "deviations";
const PANEL_TITLE: Record<Panel, string> = { done: "Fases terminadas", running: "En curso o en pausa", pending: "Por empezar", ready: "Pueden empezar ya", blocked: "Fases bloqueadas", deliveries: "Entregas", people: "Carga de los operarios", deviations: "Tiempos previstos y reales" };
const panel = ref<{ what: Panel; kind?: string } | null>(null);
const panelHeadingId = useId();
const panelOpen = computed({ get: () => !!panel.value, set: (open: boolean) => { if (!open) panel.value = null; } });
const show = (what: Panel, kind?: string) => { panel.value = { what, kind }; };
const panelGroup = computed(() => groups.value.find((group) => group.kind === panel.value?.kind));
const panelBlocked = computed(() => panelGroup.value?.rows ?? []);
const panelTitle = computed(() => (!panel.value ? "" : panel.value.what === "blocked" ? panelGroup.value?.label ?? PANEL_TITLE.blocked : PANEL_TITLE[panel.value.what]));
const blockedOrders = computed(() => {
  const orders = new Map<number, { id: number; code: string; rows: Blocked[] }>();
  for (const row of panelBlocked.value) {
    const { orderId, orderCode } = row.ot;
    const order = orders.get(orderId) ?? { id: orderId, code: orderCode, rows: [] };
    order.rows.push(row);
    orders.set(orderId, order);
  }
  return [...orders.values()].map(({ id, code, rows }) => {
    const common = rows.length > 1 ? rows[0]!.reasons.filter((reason) => rows.every((row) => row.reasons.includes(reason))) : [];
    return { id, code, common, phases: rows.map((row) => ({ row, reasons: row.reasons.filter((reason) => !common.includes(reason)) })) };
  });
});
const panelPhases = computed<{ pkid: number; code: string; orderCode: string; operation: string | null; at: string | null }[]>(() => {
  if (panel.value?.what === "done") return (view.value?.finished ?? []).map((row) => ({ ...row, at: row.finishedAt }));
  return ((panel.value?.what === "running" ? view.value?.running : view.value?.pending) ?? []).map((row) => ({ ...row, at: row.start }));
});
/** Cierra el panel antes de ir a otra vista o abrir una ficha. */
function go(action: () => void) {
  panel.value = null;
  action();
}

type Tone = "none" | "bad" | "tight" | "ok";
const marginTone = (margin: number | null): Tone => (margin === null ? "none" : margin < 0 ? "bad" : margin <= 1 ? "tight" : "ok");
const MARGIN_SEVERITY: Record<Tone, string> = { none: "secondary", bad: "danger", tight: "warn", ok: "success" };
const deliveryText = (row: Delivery) => `Objetivo ${date(row.targetDate)}. ${row.finish ? `${row.deliveryCondition ? "Entrega prevista" : "Fin previsto"} ${when(row.finish)}${row.deliveryCondition ? `, condicionada a Calidad: ${row.deliveryCondition}` : ""}` : row.deliveryHold || row.issue || "Sin fin previsto"}`;
const date = (value?: string | null) => value ? `${value.slice(8, 10)}/${value.slice(5, 7)}` : "—";
const when = (value?: string | null) => value ? `${date(value)} ${value.slice(11, 16)}` : "—";
const marginLabel = (days: number | null) => days === null ? "Sin previsión" : days === 0 ? "Sin margen" : days < 0
  ? `${Math.abs(days)} d tarde` : `${days} d margen`;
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
.verdict { display: flex; align-items: center; gap: 14px; margin-bottom: 14px; padding: 12px 16px; border-radius: 10px; background: #edf5d9; color: #33480a; }
.verdict > i { font-size: 1.7rem; }
.verdict strong { font-size: 1.12rem; }
.verdict p { margin: 2px 0 0; font-size: .86rem; }
.verdict.warn { background: #fff3da; color: #6d4300; }
.verdict.bad { background: #ffe9e5; color: #8a1f2b; }

.summary-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px; }
.widget { display: flex; flex-direction: column; min-width: 0; min-height: 17rem; border: 1px solid #e1e9d8; border-radius: 10px; padding: 12px 14px; background: #fff; }
.widget > header { display: flex; justify-content: space-between; align-items: center; gap: 8px; min-height: 32px; margin-bottom: 8px; }
.widget h3 { margin: 0; font-size: .98rem; }
.widget h3::first-letter { text-transform: uppercase; }
.widget button { font: inherit; }
.date-label { font-size: .78rem; text-align: right; }
.empty { display: grid; flex: 1; place-content: center; margin: 0; color: #526179; font-size: .86rem; text-align: center; }
.empty.good { grid-auto-flow: column; align-items: center; gap: 8px; color: #41580e; font-weight: 600; }
.foot { display: flex; flex-wrap: wrap; align-items: center; gap: 2px 12px; margin: auto 0 0; padding-top: 10px; color: #566479; font-size: .77rem; }
.key span { display: inline-flex; align-items: center; gap: 5px; }
.link-button { display: inline-flex; gap: 4px; align-items: center; border: 0; border-radius: 5px; background: transparent; padding: 4px 5px; color: #496217; font-size: .78rem !important; font-weight: 650 !important; cursor: pointer; }
.link-button:hover, .widget li button:enabled:hover, .next button:hover { background: #f2f7e8; }
button:focus-visible, .devs li:focus-visible { outline: 2px solid #6c881b; outline-offset: 1px; }
.widget ul { margin: 0; padding: 0; list-style: none; }

.day { display: flex; align-items: center; gap: 16px; }
.ring { position: relative; flex: 0 0 132px; width: 132px; min-width: 0; height: 132px; }
.ring :deep(.p-chart) { height: 100%; }
.ring > span { position: absolute; inset: 0; display: grid; place-content: center; color: #566479; font-size: .74rem; text-align: center; pointer-events: none; }
.ring > span b { color: #1c3041; font-size: 1.4rem; line-height: 1.1; }
.legend { flex: 1; min-width: 0; }
.legend button { display: flex; align-items: center; gap: 8px; width: 100%; padding: 6px; border: 0; border-radius: 6px; background: none; color: inherit; font-size: .84rem; text-align: left; cursor: pointer; }
.legend button:disabled { color: #6a7587; cursor: default; }
.legend i { flex: none; width: 10px; height: 10px; border-radius: 3px; }
.legend b { min-width: 1.6rem; font-size: 1.1rem; font-variant-numeric: tabular-nums; text-align: right; }
.next { margin-top: auto; padding-top: 10px; }
.next button { display: flex; align-items: center; gap: 10px; width: 100%; padding: 8px 10px; border: 1px solid #cfdfb0; border-radius: 8px; background: #f7faf1; color: inherit; text-align: left; cursor: pointer; }
.next button > .pi:first-child { color: #147452; font-size: 1.2rem; }
.next span { flex: 1; min-width: 0; }
.next b { display: block; font-size: .86rem; }
.next small { display: block; overflow: hidden; color: #566479; font-size: .78rem; text-overflow: ellipsis; white-space: nowrap; }

.bars { display: grid; gap: 4px; }
.bars button { display: grid; grid-template-columns: 1fr auto; gap: 3px 10px; width: 100%; padding: 5px 6px; border: 0; border-radius: 6px; background: none; color: inherit; font-size: .84rem; text-align: left; cursor: pointer; }
.bars b { font-variant-numeric: tabular-nums; }
.bars .pi { margin-right: 6px; color: #b86e00; font-size: .8rem; }
.track { grid-column: 1 / -1; height: 10px; border-radius: 4px; background: #eef1eb; }
.track > i { display: block; min-width: 3px; height: 100%; border-radius: 0 4px 4px 0; background: #9aa5b1; }
.track > .action { background: #c77700; }
.track > .load { background: #7c9c12; }

.deliveries button, .d-axis { display: grid; grid-template-columns: minmax(5.6rem, 1fr) 2.2fr 5.4rem; align-items: center; gap: 10px; width: 100%; }
.deliveries button { padding: 4px 6px; border: 0; border-radius: 6px; background: none; color: inherit; text-align: left; cursor: pointer; }
.d-name { min-width: 0; }
.d-name b, .d-name small { display: block; overflow: hidden; font-size: .8rem; text-overflow: ellipsis; white-space: nowrap; }
.d-name small { color: #566479; font-size: .72rem; }
.d-line { position: relative; height: 18px; margin: 0 6px; background: linear-gradient(#dfe5da, #dfe5da) center / 100% 1px no-repeat; }
.d-line i { position: absolute; }
.span { top: 7px; height: 4px; background: #a9c063; }
.span.bad { background: #d9606c; }
.span.tight { background: #e0a030; }
.goal { top: 1px; width: 3px; height: 16px; border-radius: 1px; background: #253549; transform: translateX(-50%); }
.end { top: 3px; width: 12px; height: 12px; box-sizing: border-box; border: 2px solid #fff; border-radius: 50%; background: #5e7c00; transform: translateX(-50%); }
.end.bad { background: #bc2638; }
.end.tight { background: #c77700; }
.key .goal, .key .end { display: inline-block; transform: none; }
.d-margin { font-size: .78rem; font-weight: 700; text-align: right; white-space: nowrap; }
.d-margin.ok { color: #41580e; }
.d-margin.tight { color: #8a5200; }
.d-margin.bad { color: #a81f30; }
.d-margin.none { color: #566479; }
.d-axis { padding: 0 6px; box-sizing: border-box; color: #566479; font-size: .72rem; }
.d-axis span { display: flex; justify-content: space-between; }
.d-axis i { font-style: normal; }

.heat { display: grid; align-items: center; gap: 3px; }
.h-day { color: #566479; font-size: .74rem; text-align: center; white-space: nowrap; }
.h-day.today { color: #41580e; font-weight: 700; }
.h-name { overflow: hidden; font-size: .8rem; text-overflow: ellipsis; white-space: nowrap; }
.cell { height: 28px; padding: 0; border: 0; border-radius: 4px; color: #2c3b09; font-size: .76rem !important; font-variant-numeric: tabular-nums; cursor: pointer; }
.cell:hover { box-shadow: inset 0 0 0 2px #253549; }
.cell.off { background: repeating-linear-gradient(135deg, #f1f3f0 0 4px, #fff 4px 8px); color: #6a7587; }
.cell.l0 { background: #f4f6f1; color: #566479; }
.cell.l1 { background: #e6efcb; }
.cell.l2 { background: #cfdf9c; }
.cell.l3 { background: #a9c25a; }
.cell.l4 { background: #5e7c00; color: #fff; }
.cell.full { background: #a94f00; color: #fff; font-weight: 700; }

.big { margin: 0; color: #566479; font-size: .84rem; }
.big b { color: #1c3041; font-size: 1.7rem; line-height: 1.1; }
.pace { flex: 1; min-height: 130px; margin-top: 8px; }
.pace :deep(.p-chart) { height: 100%; }

.devs { display: grid; gap: 7px; }
.devs li { display: grid; grid-template-columns: minmax(5rem, 1.1fr) 1.6fr 3.6rem; align-items: center; gap: 10px; font-size: .82rem; }
.devs li > span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.devs b { font-variant-numeric: tabular-nums; text-align: right; white-space: nowrap; }
.axis { position: relative; height: 16px; background: linear-gradient(#9aa5b1, #9aa5b1) center / 1px 100% no-repeat; }
.axis > i { position: absolute; top: 2px; height: 12px; min-width: 2px; }
.fast { right: 50%; border-radius: 4px 0 0 4px; background: #7c9c12; }
.slow { left: 50%; border-radius: 0 4px 4px 0; background: #c77700; }
.k { width: 10px; height: 10px; border-radius: 3px; }

.detail-title { display: flex; align-items: center; gap: .75rem; min-width: 0; }
.detail-title h2 { margin: 0; color: #1c3041; font-size: 1.15rem; overflow-wrap: anywhere; }
.detail-title p { margin: .2rem 0 0; color: #526179; font-size: .88rem; }
.detail-icon { display: grid; flex: 0 0 2.5rem; height: 2.5rem; place-items: center; border-radius: .65rem; background: #eaf3d9; color: #4c660d; }
.detail-icon--warning { background: #fff0d6; color: #8a4c04; }
:global(.p-drawer-mask.workshop-drawer-mask) { background: rgb(25 37 25 / 22%); }
:global(.p-drawer-header.workshop-drawer-header) { align-items: flex-start; padding: 1rem 1.15rem; border-bottom: 1px solid #dfe7d4; }
:global(.p-drawer-content.workshop-drawer-content) { padding: 1rem 1.15rem; background: #f7f9f4; overscroll-behavior: contain; }
.blocked-orders, .widget-list, .phase-list { display: grid; align-content: start; gap: .65rem; margin: 0; padding: 0; list-style: none; }
.blocked-order, .widget-list > li { border: 1px solid #dfe7d4; border-radius: .7rem; background: #fff; }
.blocked-order-heading { display: flex; align-items: center; gap: .6rem; padding: .8rem; list-style: none; cursor: pointer; color: #344915; }
.blocked-order-heading::-webkit-details-marker { display: none; }
.blocked-order-heading .p-tag { margin-inline-start: auto; }
.order-chevron { font-size: .8rem; }
.blocked-order[open] .order-chevron { transform: rotate(90deg); }
.blocked-order[open] .blocked-order-heading { border-bottom: 1px solid #e8eee1; }
.shared-blocks { display: grid; gap: .45rem; margin: .65rem .75rem 0; padding: .7rem .8rem; border: 1px solid #dfe7d4; border-radius: .55rem; background: #f6f9ee; font-size: .9rem; }
.phase-list { gap: .45rem; padding: .65rem .75rem .75rem; }
.phase-card { border: 1px solid #e5ebdf; border-radius: .5rem; }
.phase-notes { display: grid; gap: .5rem; padding: .15rem .75rem .75rem; color: #42536a; font-size: .86rem; }
.phase-notes .link-button { justify-self: start; text-align: left; }
.wait-note { display: flex; gap: .4rem; align-items: baseline; margin: 0; }
.widget-row { display: flex; justify-content: space-between; align-items: center; gap: .65rem; width: 100%; padding: .7rem .75rem; border: 0; border-radius: .5rem; background: transparent; color: inherit; font: inherit; text-align: left; }
button.widget-row { cursor: pointer; }
button.widget-row:hover { background: #f2f7e8; }
.widget-row b { font-size: .95rem; overflow-wrap: anywhere; }
.widget-row small { display: block; margin-top: .15rem; color: #526179; font-size: .85rem; overflow-wrap: anywhere; }
.widget-row > i { flex: none; color: #526c12; }
.blocked-order-heading:focus-visible, .widget-row:focus-visible { outline: 2px solid #526c12; outline-offset: -2px; }
.parallel { display: inline-block; margin: 0 .75rem .7rem; color: #22624b; font-size: .84rem; }
@media (max-width: 1120px) { .summary-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 690px) { .summary-grid { grid-template-columns: minmax(0, 1fr); } .summary-header, .summary-body { padding-inline: 10px; } }
</style>
