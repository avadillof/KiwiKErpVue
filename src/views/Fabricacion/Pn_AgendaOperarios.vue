<template>
  <section class="agenda" aria-label="Agenda por operario" :aria-busy="loading">
    <div class="toolbar">
      <SelectButton
        v-model="rangeMode"
        :options="rangeOptions"
        optionLabel="label"
        optionValue="value"
        :allowEmpty="false"
        aria-label="Periodo de la agenda"
      />
      <div class="date-nav">
        <Button
          icon="pi pi-chevron-left" text rounded severity="secondary" size="small"
          :aria-label="week ? 'Semana anterior' : 'Día anterior'" @click="shift(-1)"
        />
        <button type="button" class="current-date" aria-haspopup="dialog" @click="calendar?.toggle($event)">
          <i class="pi pi-calendar" aria-hidden="true"></i>
          <strong aria-live="polite">{{ rangeLabel }}</strong>
        </button>
        <Popover ref="calendar" aria-label="Ir a una fecha">
          <DatePicker inline :modelValue="anchor" @date-select="chooseDate" />
        </Popover>
        <Button
          icon="pi pi-chevron-right" text rounded severity="secondary" size="small"
          :aria-label="week ? 'Semana siguiente' : 'Día siguiente'" @click="shift(1)"
        />
        <Button label="Hoy" text size="small" @click="chooseDate(new Date())" />
      </div>
      <div class="filters">
        <Select
          v-model="operator"
          :options="operatorOptions"
          optionLabel="name"
          optionValue="id"
          placeholder="Todos los operarios"
          aria-label="Filtrar por operario"
          emptyFilterMessage="No hay coincidencias"
          filter
          showClear
          class="operator-select"
        />
        <IconField class="search">
          <InputIcon class="pi pi-search" />
          <InputText v-model="query" type="search" placeholder="OT, OF, fase, máquina o pieza" aria-label="Buscar OT, OF, fase, máquina o pieza" />
        </IconField>
        <Button icon="pi pi-refresh" text rounded title="Actualizar el plan" aria-label="Actualizar el plan" :loading="loading" @click="load" />
      </div>
    </div>

    <div v-if="orderFilter || operator != null || query" class="filter-note">
      <Chip v-if="orderFilter" :label="orderCode || `OF ${orderFilter}`" removable @remove="orderFilter = null" />
      <span>{{ phaseCount(filteredRows.length) }} en todo el plan con estos filtros</span>
      <Button label="Limpiar filtros" icon="pi pi-times" size="small" text severity="secondary" @click="clearFilters" />
    </div>

    <div v-if="loading" class="skeleton" role="status" aria-label="Cargando agenda">
      <Skeleton v-for="i in 3" :key="i" height="5rem" />
    </div>
    <Message v-else-if="error" severity="error" :closable="false">{{ error }}</Message>
    <template v-else>
      <div v-if="week" class="week" role="group" aria-label="Abrir la agenda de un día">
        <button
          v-for="day in days"
          :key="day.date"
          type="button"
          :class="{ busy: schedule.dayCounts.has(day.date), today: day.date === today }"
          :aria-label="`Ver ${day.label}, ${phaseCount(schedule.dayCounts.get(day.date) || 0)}`"
          @click="goToDay(day.date)"
        >
          <time :datetime="day.date">{{ day.label }}</time>
          <b>{{ phaseCount(schedule.dayCounts.get(day.date) || 0) }}</b>
        </button>
      </div>

      <div class="summary">
        <h2><i class="pi pi-calendar-clock" aria-hidden="true"></i> {{ phaseCount(schedule.count) }} con horario</h2>
        <button v-if="schedule.count && pending.length" type="button" class="jump" @click="revealPending">
          <i class="pi pi-exclamation-triangle" aria-hidden="true"></i>
          Ver {{ phaseCount(pending.length) }} sin horario
          <i class="pi pi-arrow-down" aria-hidden="true"></i>
        </button>
      </div>

      <div v-if="!schedule.count" class="empty">
        <span>{{ emptyMessage }}</span>
        <Button v-if="nextDate" :label="`Ir al ${formatDate(nextDate)}`" icon="pi pi-arrow-right" iconPos="right" text size="small" @click="goToDay(nextDate)" />
      </div>

      <details v-for="group in schedule.buckets" :key="group.id" open class="person" :class="{ unassigned: !group.id }">
        <summary>
          <span class="avatar" aria-hidden="true">
            <template v-if="group.id">{{ initials(group.name) }}</template>
            <i v-else class="pi pi-user-minus"></i>
          </span>
          <h3>{{ group.name }}</h3>
          <span class="count">{{ phaseCount(group.entries.length) }}</span>
          <i class="pi pi-chevron-down chevron" aria-hidden="true"></i>
        </summary>
        <TablaFases
          :entries="group.entries"
          :week="week"
          :names="names"
          :machines="machines"
          :dependencies="dependencies"
          :selected="selected"
          @toggle="toggle"
          @review="review([$event])"
        />
      </details>

      <details
        v-if="pending.length"
        ref="pendingPanel"
        :open="!schedule.count"
        class="pending"
      >
        <summary>
          <i class="pi pi-exclamation-triangle" aria-hidden="true"></i>
          <div>
            <h3>{{ phaseCount(pending.length) }} sin horario</h3>
            <p>Aún no tienen fecha. Aquí se incluyen las de todo el plan, independientemente del día elegido.</p>
          </div>
          <i class="pi pi-chevron-down chevron" aria-hidden="true"></i>
        </summary>
        <TablaFases
          :entries="pending"
          unscheduled
          :names="names"
          :machines="machines"
          :dependencies="dependencies"
          :selected="selected"
          @toggle="toggle"
          @review="review([$event])"
        />
      </details>

      <div v-if="selected.size" class="selection">
        <div aria-live="polite">
          <strong>{{ phaseCount(selected.size) }} {{ selected.size === 1 ? "seleccionada" : "seleccionadas" }}</strong>
          <span v-if="outsideCount"> · {{ outsideCount }} fuera de la fecha o los filtros</span>
        </div>
        <div class="selection-actions">
          <Button label="Quitar selección" text severity="secondary" size="small" @click="selected.clear()" />
          <Button class="review" label="Revisar selección" icon="pi pi-user-edit" size="small" @click="review([...selected])" />
        </div>
      </div>
    </template>

    <DlgPublicarRecursos v-model="publishVisible" :workOrderIds="reviewIds" :plan-rows="rows" @published="onPublished" />
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import Button from "primevue/button";
import Chip from "primevue/chip";
import DatePicker from "primevue/datepicker";
import IconField from "primevue/iconfield";
import InputIcon from "primevue/inputicon";
import InputText from "primevue/inputtext";
import Message from "primevue/message";
import Popover from "primevue/popover";
import Select from "primevue/select";
import SelectButton from "primevue/selectbutton";
import Skeleton from "primevue/skeleton";
import { useQualityLive } from "@/services/Calidad/qualityLive";
import { canAssign, crewIds, loadAgendaRows, operatorSchedule, phaseCount } from "@/services/Fabricacion/operatorAgenda";
import { ordMessage, type PlanRow } from "@/services/Fabricacion/ordersApi";
import { planDependencies } from "@/services/Fabricacion/planDependencies";
import { simOptions, toIsoDate } from "@/services/Fabricacion/simulatorApi";
import DlgPublicarRecursos from "./Dlg_PublicarRecursos.vue";
import TablaFases from "./Pn_FaseAgenda.vue";

const props = defineProps<{ orderId?: number | null }>();
const loading = ref(false);
const error = ref("");
const rows = ref<PlanRow[]>([]);
const dependencies = computed(() => planDependencies(rows.value));
const names = ref(new Map<number, string>());
const machines = ref(new Map<number, string>());
const selected = ref(new Set<number>());
const reviewIds = ref<number[]>([]);
const publishVisible = ref(false);
const pendingPanel = ref<HTMLDetailsElement>();

const rangeOptions = [{ label: "Día", value: "day" }, { label: "Semana", value: "week" }];
const rangeMode = ref<"day" | "week">("day");
const week = computed(() => rangeMode.value === "week");
const calendar = ref<InstanceType<typeof Popover>>();
/** Día elegido (AAAA-MM-DD): lo comparten las vistas de Planificación y el informe «Plan del día». */
const day = defineModel<string>("day", { required: true });
const anchor = computed({ get: () => new Date(`${day.value}T12:00:00`), set: (value: Date) => { day.value = toIsoDate(value); } });
const today = ref(toIsoDate(new Date()));
const localDate = (date: string) => new Date(`${date}T12:00:00`);
const formatDate = (date: string) => localDate(date).toLocaleDateString("es-ES", {
  weekday: "long", day: "numeric", month: "long", year: "numeric",
});
const days = computed(() => {
  const d = new Date(anchor.value);
  if (week.value) d.setDate(d.getDate() - (d.getDay() + 6) % 7);
  return Array.from({ length: week.value ? 7 : 1 }, () => {
    const date = toIsoDate(d);
    const label = d.toLocaleDateString("es-ES", { weekday: "short", day: "numeric" });
    d.setDate(d.getDate() + 1);
    return { date, label };
  });
});
const rangeLabel = computed(() => {
  if (!week.value) return formatDate(days.value[0].date);
  const from = localDate(days.value[0].date);
  const to = localDate(days.value[6].date);
  return new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short", year: "numeric" }).formatRange(from, to);
});

function chooseDate(date: Date) {
  anchor.value = date;
  calendar.value?.hide();
}
function goToDay(date: string) {
  rangeMode.value = "day";
  chooseDate(localDate(date));
}
function shift(direction: number) {
  const date = new Date(anchor.value);
  date.setDate(date.getDate() + direction * days.value.length);
  anchor.value = date;
}

const orderFilter = ref<number | null>(props.orderId ?? null);
const operator = ref<number | null>(null);
const query = ref("");
watch(() => props.orderId, (value) => { orderFilter.value = value ?? null; });
const orderCode = computed(() => rows.value.find((row) => row.orderId === orderFilter.value)?.orderCode);
const operatorOptions = computed(() => {
  return [...names.value].map(([id, name]) => ({ id, name }))
    .sort((a, b) => Number(!a.id) - Number(!b.id) || a.name.localeCompare(b.name, "es"));
});
const normalize = (s: string) => s.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
const filteredRows = computed(() => {
  const terms = normalize(query.value).split(/\s+/).filter(Boolean);
  return rows.value.filter((row) => {
    if (orderFilter.value && row.orderId !== orderFilter.value) return false;
    if (operator.value != null && !crewIds(row).includes(operator.value)) return false;
    if (!terms.length) return true;
    const text = normalize([row.code, row.orderCode, row.operation, row.resource, row.productCode, ...row.operators].join(" "));
    return terms.every((term) => text.includes(term));
  });
});
function clearFilters() {
  orderFilter.value = null;
  operator.value = null;
  query.value = "";
}

const schedule = computed(() => operatorSchedule(filteredRows.value, days.value, names.value, operator.value));
const pending = computed(() => schedule.value.unscheduled.map((row) => ({ row, slots: [] })));
const emptyMessage = computed(() => {
  if (!rows.value.length) return "No hay fases abiertas en el plan.";
  if (!filteredRows.value.length) return "No hay fases que coincidan con los filtros.";
  return week.value ? "No hay trabajo previsto para esta semana." : "No hay trabajo previsto para este día.";
});
const nextDate = computed(() => {
  const last = days.value[days.value.length - 1].date;
  let next = "";
  for (const row of filteredRows.value) {
    const starts = row.segments?.length ? row.segments.map(([start]) => start) : [row.start];
    for (const start of starts) {
      const date = start?.slice(0, 10);
      if (date && date > last && (!next || date < next)) next = date;
    }
  }
  return next;
});
function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part.charAt(0)).join("").toUpperCase();
}
function revealPending() {
  const panel = pendingPanel.value;
  if (!panel) return;
  panel.open = true;
  panel.querySelector("summary")?.focus({ preventScroll: true });
  panel.scrollIntoView({ block: "start" });
}

const outsideCount = computed(() => {
  const visible = new Set(pending.value.map(({ row }) => row.pkid));
  for (const group of schedule.value.buckets) {
    for (const { row } of group.entries) visible.add(row.pkid);
  }
  return [...selected.value].filter((id) => !visible.has(id)).length;
});
function toggle(id: number) {
  if (selected.value.has(id)) selected.value.delete(id);
  else selected.value.add(id);
}
function review(ids: number[]) {
  reviewIds.value = ids;
  publishVisible.value = true;
}
function onPublished() {
  for (const id of reviewIds.value) selected.value.delete(id);
  void load();
}

async function load() {
  if (loading.value) return;
  loading.value = true;
  error.value = "";
  try {
    const [plan, options] = await Promise.all([loadAgendaRows(), simOptions()]);
    const people = new Map(options.operators.map((person) => [person.id, person.name]));
    if (plan.some((row) => !row.operatorIds.length)) people.set(0, "Sin operario asignado");
    for (const row of plan) {
      row.operatorIds.forEach((id, i) => {
        if (!people.has(id)) people.set(id, row.operators[i] || `Operario ${id}`);
      });
    }
    names.value = people;
    machines.value = new Map(options.machines.map((machine) => [machine.id, machine.label]));
    rows.value = plan;
    today.value = toIsoDate(new Date());
    const editable = new Set(plan.filter(canAssign).map((row) => row.pkid));
    selected.value = new Set([...selected.value].filter((id) => editable.has(id)));
    if (operator.value != null && !operatorOptions.value.some((item) => item.id === operator.value)) operator.value = null;
  } catch (e) {
    error.value = ordMessage(e) || "No se pudo cargar el plan.";
  } finally {
    loading.value = false;
  }
}
onMounted(load);
useQualityLive(() => void load(), { busy: () => loading.value });
</script>

<style scoped>
.agenda {
  container: agenda / inline-size;
  display: flex;
  flex-direction: column;
  gap: .85rem;
  padding: 1rem;
  color: #23354a;
}
.toolbar, .date-nav, .current-date, .filters, .filter-note, .summary, .empty, .jump,
summary, .selection, .selection-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: .65rem;
}
.toolbar { gap: .75rem 1rem; }
.date-nav { gap: .12rem; }
.current-date, .jump, .week button {
  font: inherit;
  color: inherit;
  background: transparent;
  cursor: pointer;
  border: 1px solid transparent;
  border-radius: .55rem;
}
.current-date { padding: .5rem; flex-wrap: nowrap; text-align: left; }
.current-date i, .summary h2 i { color: #53720d; }
.current-date strong::first-letter, .week time::first-letter { text-transform: uppercase; }
.current-date:hover, .week button:hover { background: #f3f8e6; border-color: #b4c680; }
.filters { margin-left: auto; }
.operator-select { width: 16rem; }
.search { width: 19rem; }
.search :deep(input) { width: 100%; }
.filter-note { font-size: .94rem; color: #536378; }
.skeleton { display: grid; gap: .75rem; }
.week { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: .45rem; }
.week button {
  padding: .55rem .25rem;
  display: grid;
  gap: .25rem;
  border-color: #e3e8ec;
  color: #59697a;
}
.week .busy { color: #234465; background: #f3f7fc; border-color: #d6e3f3; }
.week .today { border-color: #78990a; box-shadow: inset 0 -3px #98b916; }
.week b { font-size: .94rem; }
.week button:hover { color: #33470b; }
.summary, .selection { justify-content: space-between; }
.summary h2, h3 { margin: 0; color: inherit; line-height: 1.4; font-size: 1.08rem; }
.summary h2 { display: flex; gap: .6rem; align-items: center; }
.jump { gap: .5rem; color: #824916; background: #fff7ea; border-color: #f3d9af; padding: .48rem .7rem; font-weight: 600; }
.jump:hover { background: #ffefd7; }
.empty { padding: .7rem 1rem; color: #46576c; background: #f5f8fb; border-radius: .6rem; }
details { border: 1px solid #dce5d2; border-radius: .85rem; scroll-margin-top: 5rem; }
summary {
  list-style: none;
  cursor: pointer;
  padding: .65rem 1rem;
  color: #284723;
  background: #f3f8ed;
  border-radius: .8rem;
  overflow-wrap: anywhere;
}
summary::-webkit-details-marker { display: none; }
details[open] summary { border-bottom-left-radius: 0; border-bottom-right-radius: 0; }
summary:hover { background: #edf5e2; }
summary:focus-visible, .current-date:focus-visible, .jump:focus-visible, .week button:focus-visible {
  outline: 2px solid #47640c;
  outline-offset: 2px;
}
summary .chevron { margin-left: auto; font-size: .9rem; }
details[open] .chevron { transform: rotate(180deg); }
.avatar {
  display: grid;
  place-items: center;
  width: 2.2rem;
  height: 2.2rem;
  border-radius: 50%;
  color: #fff;
  background: #246451;
  font-weight: 700;
  font-size: .88rem;
}
.count { color: #536550; font-size: .94rem; }
.unassigned, .pending { border-color: #efdab7; }
.unassigned summary, .pending summary { color: #73450d; background: #fff7e9; }
.unassigned summary:hover, .pending summary:hover { background: #fff0d6; }
.unassigned .avatar { background: #835112; }
.pending summary > div { flex: 1; }
.pending p { color: #755423; margin: .15rem 0 0; font-size: .95rem; line-height: 1.45; }
.selection {
  position: sticky;
  bottom: .7rem;
  z-index: 3;
  padding: .8rem 1rem;
  border: 1px solid #afc47c;
  border-radius: .8rem;
  background: #f5fae7;
  box-shadow: 0 4px 20px #243a191f;
}
.selection .review { background: #9cc10a; border-color: #9cc10a; color: #253000 !important; }
.selection .review:hover { background: #8bad09; border-color: #8bad09; }
@container agenda (max-width: 76rem) {
  .filters { flex: 1 1 100%; margin: 0; }
  .operator-select, .search { flex: 1 1 13rem; min-width: 0; max-width: 100%; }
}
@container agenda (max-width: 40rem) {
  .week { gap: .25rem; }
  .week button { padding: .45rem .12rem; font-size: .9rem; }
  .week b { font-size: .84rem; }
  .current-date { flex: 1; padding-inline: .12rem; text-align: center; justify-content: center; }
  .date-nav { width: 100%; flex-wrap: nowrap; }
  .current-date i { display: none; }
  .selection { padding: .6rem; gap: .3rem; }
  .selection-actions { gap: .25rem; }
  .person summary h3 { flex: 1; }
}
@container agenda (max-width: 30rem) {
  .week { grid-template-columns: repeat(4, minmax(0, 1fr)); }
  .operator-select { flex-basis: 100%; }
  .search { flex-basis: 8rem; }
  .current-date { font-size: .94rem; }
  .person summary { padding-inline: .65rem; }
}
</style>
