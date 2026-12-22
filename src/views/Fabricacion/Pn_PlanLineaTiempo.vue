<template>
  <section class="timeline" aria-label="Plan en línea de tiempo">
    <div class="bar-top">
      <div class="nav">
        <Button icon="pi pi-chevron-left" text rounded severity="secondary" aria-label="Semana anterior" @click="shift(-7)" />
        <Button icon="pi pi-chevron-right" text rounded severity="secondary" aria-label="Semana siguiente" @click="shift(7)" />
        <DatePicker v-model="picked" dateFormat="dd/mm/yy" showIcon iconDisplay="input" class="picker" aria-label="Elegir día" @update:modelValue="onPick" />
        <Button label="Hoy" text severity="secondary" size="small" @click="goTo(today)" />
      </div>
      <Button icon="pi pi-refresh" text rounded severity="secondary" aria-label="Recargar el plan" :loading="loading" @click="load" />
    </div>

    <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
    <div v-else-if="loading && !rows.length" class="loading"><Skeleton height="9rem" /><Skeleton height="12rem" /></div>
    <template v-else>
      <div class="block">
        <h3 class="title"><i class="pi pi-calendar" aria-hidden="true"></i> Semana del {{ weekLabel }} <small>trabajo previsto de cada operario</small></h3>
        <div v-if="!people.length" class="empty">No hay trabajo previsto esta semana.</div>
        <div v-else class="matrix" :style="{ gridTemplateColumns: `minmax(9rem, 12rem) repeat(${week.length}, minmax(0, 1fr))` }">
          <span></span>
          <span v-for="day in week" :key="day.date" class="head" :class="{ today: day.date === today }">{{ day.label }}</span>
          <template v-for="person in people" :key="person.id">
            <span class="person">{{ person.name }}</span>
            <button
              v-for="day in week"
              :key="day.date"
              type="button"
              class="cell"
              :class="[cellClass(person.id, day.date), { selected: day.date === date }]"
              :title="cellTitle(person.id, day.date)"
              @click="goTo(day.date)"
            >{{ cellText(person.id, day.date) }}</button>
          </template>
        </div>
      </div>

      <div class="block">
        <h3 class="title">
          <i class="pi pi-clock" aria-hidden="true"></i> {{ dayLabel }}
          <small>pulsa una fase para asignarla</small>
        </h3>
        <div v-if="!lanes.length" class="empty">No hay trabajo previsto este día.</div>
        <div v-else class="board">
          <div class="hours" :style="{ gridTemplateColumns: `${LABEL_W}px 1fr` }">
            <span></span>
            <div class="scale"><span v-for="h in hourMarks" :key="h" :style="{ left: pct(h * 60) + '%' }">{{ pad(h) }}:00</span></div>
          </div>
          <div v-for="lane in lanes" :key="lane.id" class="lane-row" :style="{ gridTemplateColumns: `${LABEL_W}px 1fr` }">
            <div class="who"><b>{{ names.get(lane.id) ?? "Sin operario asignado" }}</b><small>{{ phaseCount(laneCount(lane)) }} · {{ hours(lane.minutes) }}</small></div>
            <div class="lane">
              <i v-for="h in hourMarks" :key="h" class="grid" :style="{ left: pct(h * 60) + '%' }"></i>
              <i v-if="nowPct !== null" class="now" :style="{ left: nowPct + '%' }" title="Ahora"></i>
              <button
                v-for="(bar, i) in lane.bars"
                :key="bar.row.pkid + '-' + i"
                type="button"
                class="bar"
                :class="[bar.kind, { conflict: bar.conflict, locked: !canOpen(bar) }]"
                :style="{ left: pct(bar.from) + '%', width: Math.max(pctWidth(bar.from, bar.to), 1.2) + '%' }"
                :title="barTitle(bar)"
                :aria-label="barTitle(bar)"
                @click="open(bar)"
              ><span>{{ bar.row.code.replace(/^OT-0*/, "") }}</span></button>
            </div>
          </div>
        </div>

        <div class="legend">
          <span><i class="sw running"></i>En curso</span>
          <span><i class="sw assigned"></i>Asignada</span>
          <span><i class="sw proposal"></i>Propuesta</span>
          <span><i class="sw conflict"></i>Se solapa</span>
          <span><i class="sw now"></i>Ahora</span>
        </div>

        <div v-if="lanes.length" class="action-bar">
          <span>
            <Tag :value="`${proposalIds.length} ${proposalIds.length === 1 ? 'propuesta' : 'propuestas'}`" :severity="proposalIds.length ? 'info' : 'secondary'" />
            <Tag v-if="conflictCount" :value="`${conflictCount} ${conflictCount === 1 ? 'solape' : 'solapes'}`" severity="danger" />
            <small>sin asignar este día</small>
          </span>
          <Button label="Asignar las propuestas del día" icon="pi pi-user-edit" size="small" :disabled="!proposalIds.length" @click="review(proposalIds)" />
        </div>
      </div>

      <div v-if="unscheduled.length" class="block">
        <h3 class="title"><i class="pi pi-exclamation-triangle" aria-hidden="true"></i> {{ phaseCount(unscheduled.length) }} sin horario <small>esperan material u otras fases</small></h3>
        <div class="chips">
          <Tag v-for="row in unscheduled" :key="row.pkid" severity="secondary" :title="row.issue || row.materialBlock || ''">
            <b>{{ row.code }}</b>&nbsp;{{ row.operation }}
          </Tag>
        </div>
      </div>
    </template>

    <DlgPublicarRecursos v-model="publishVisible" :workOrderIds="reviewIds" :plan-rows="rows" @published="onPublished" />
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import Button from "primevue/button";
import DatePicker from "primevue/datepicker";
import Message from "primevue/message";
import Skeleton from "primevue/skeleton";
import Tag from "primevue/tag";
import { canAssign, hasSchedule, loadAgendaRows, phaseCount } from "@/services/Fabricacion/operatorAgenda";
import { ordMessage, type PlanRow } from "@/services/Fabricacion/ordersApi";
import { axisOf, dayLanes, hours, weekLoad, type Bar, type Lane } from "@/services/Fabricacion/planTimeline";
import { simOptions, toIsoDate } from "@/services/Fabricacion/simulatorApi";
import DlgPublicarRecursos from "./Dlg_PublicarRecursos.vue";

const LABEL_W = 170;
const OVERLOAD_MIN = 8 * 60;
const BUSY_MIN = 6 * 60;

const loading = ref(false);
const error = ref("");
const rows = ref<PlanRow[]>([]);
const names = ref(new Map<number, string>());
const today = ref(toIsoDate(new Date()));
const date = ref(today.value);
const picked = ref<Date | null>(new Date());
const reviewIds = ref<number[]>([]);
const publishVisible = ref(false);

const pad = (n: number) => String(n).padStart(2, "0");
const local = (iso: string) => new Date(`${iso}T12:00:00`);
const dayLabel = computed(() => local(date.value).toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).replace(/^./, (c) => c.toUpperCase()));

const week = computed(() => {
  const d = local(date.value);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return Array.from({ length: 7 }, () => {
    const iso = toIsoDate(d);
    const label = d.toLocaleDateString("es-ES", { weekday: "short", day: "numeric" });
    d.setDate(d.getDate() + 1);
    return { date: iso, label };
  });
});
const weekLabel = computed(() => new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short" }).formatRange(local(week.value[0].date), local(week.value[6].date)));

const scheduled = computed(() => rows.value.filter(hasSchedule));
const unscheduled = computed(() => rows.value.filter((row) => !hasSchedule(row)));

const loadByPerson = computed(() => weekLoad(scheduled.value, week.value.map((d) => d.date)));
const people = computed(() => [...loadByPerson.value.keys()]
  .map((id) => ({ id, name: names.value.get(id) ?? "Sin operario asignado" }))
  .sort((a, b) => Number(!a.id) - Number(!b.id) || a.name.localeCompare(b.name, "es")));
const minutesOf = (id: number, day: string) => loadByPerson.value.get(id)?.get(day) ?? 0;
const cellText = (id: number, day: string) => (minutesOf(id, day) ? hours(minutesOf(id, day)) : "–");
const cellTitle = (id: number, day: string) => (minutesOf(id, day) > OVERLOAD_MIN ? "Más de 8 h de trabajo previsto" : minutesOf(id, day) ? "Trabajo previsto" : "Sin trabajo previsto");
function cellClass(id: number, day: string) {
  const m = minutesOf(id, day);
  return m > OVERLOAD_MIN ? "high" : m >= BUSY_MIN ? "mid" : m ? "ok" : "none";
}

const lanes = computed<Lane[]>(() => dayLanes(scheduled.value, date.value, names.value));
const axis = computed(() => axisOf(lanes.value));
const hourMarks = computed(() => {
  const marks: number[] = [];
  for (let h = axis.value.from / 60; h < axis.value.to / 60; h++) marks.push(h);
  return marks;
});
const span = computed(() => axis.value.to - axis.value.from);
const pct = (minute: number) => ((minute - axis.value.from) / span.value) * 100;
const pctWidth = (from: number, to: number) => ((to - from) / span.value) * 100;
const nowPct = computed(() => {
  if (date.value !== today.value) return null;
  const n = new Date();
  const minute = n.getHours() * 60 + n.getMinutes();
  return minute >= axis.value.from && minute <= axis.value.to ? pct(minute) : null;
});
const laneCount = (lane: Lane) => new Set(lane.bars.map((b) => b.row.pkid)).size;
const conflictCount = computed(() => new Set(lanes.value.flatMap((l) => l.bars.filter((b) => b.conflict).map((b) => b.row.pkid))).size);
const proposalIds = computed(() => [...new Set(lanes.value.flatMap((l) => l.bars.filter((b) => b.kind === "proposal" && canAssign(b.row as PlanRow)).map((b) => b.row.pkid)))]);

const canOpen = (bar: Bar) => canAssign(bar.row as PlanRow);
const hh = (minute: number) => `${pad(Math.floor(minute / 60) % 24)}:${pad(minute % 60)}`;
const KIND_LABEL = { running: "En curso", assigned: "Asignada", proposal: "Propuesta" } as const;
const barTitle = (bar: Bar) => `${bar.row.code} · ${bar.row.operation ?? "Fase"} · ${bar.row.orderCode} · ${hh(bar.from)}–${hh(bar.to)} · ${KIND_LABEL[bar.kind]}${bar.conflict ? " · se solapa con otra fase del mismo operario" : ""}${canOpen(bar) ? "" : " · ya no admite cambios"}`;

function open(bar: Bar) {
  if (canOpen(bar)) review([bar.row.pkid]);
}
function review(ids: number[]) {
  reviewIds.value = ids;
  publishVisible.value = true;
}
function onPublished() {
  void load();
}
function goTo(day: string) {
  date.value = day;
  picked.value = local(day);
}
function shift(days: number) {
  const d = local(date.value);
  d.setDate(d.getDate() + days);
  goTo(toIsoDate(d));
}
function onPick(value: Date | Date[] | (Date | null)[] | null | undefined) {
  const d = Array.isArray(value) ? value[0] : value;
  if (d) date.value = toIsoDate(d);
}

async function load() {
  if (loading.value) return;
  loading.value = true;
  error.value = "";
  try {
    const [plan, options] = await Promise.all([loadAgendaRows(), simOptions()]);
    const people = new Map(options.operators.map((person) => [person.id, person.name]));
    for (const row of plan) {
      row.operatorIds.forEach((id, i) => {
        if (!people.has(id)) people.set(id, row.operators[i] || `Operario ${id}`);
      });
    }
    people.set(0, "Sin operario asignado");
    names.value = people;
    rows.value = plan;
    today.value = toIsoDate(new Date());
  } catch (e) {
    error.value = ordMessage(e) || "No se pudo cargar el plan.";
  } finally {
    loading.value = false;
  }
}
onMounted(load);
</script>

<style scoped>
.timeline { display: flex; flex-direction: column; gap: 1rem; }
.bar-top { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; }
.nav { display: flex; align-items: center; gap: 0.25rem; }
.picker { width: 10.5rem; }
.block { background: var(--p-content-background); border: 1px solid var(--p-content-border-color); border-radius: 12px; padding: 0.9rem 1rem; }
.title { display: flex; align-items: baseline; gap: 0.5rem; margin: 0 0 0.75rem; font-size: 1rem; font-weight: 600; color: var(--p-text-color); }
.title small { font-weight: 400; color: var(--p-text-muted-color); font-size: 0.8rem; }
.title i { color: var(--p-primary-color); align-self: center; }
.empty { color: var(--p-text-muted-color); padding: 0.75rem 0; }
.loading { display: flex; flex-direction: column; gap: 1rem; }

.matrix { display: grid; gap: 4px; font-size: 0.85rem; }
.head { text-align: center; color: var(--p-text-muted-color); padding: 0.25rem 0; text-transform: capitalize; }
.head.today { color: var(--p-primary-color); font-weight: 600; }
.person { display: flex; align-items: center; font-weight: 500; color: var(--p-text-color); padding: 0 0.25rem; }
.cell { border: 1px solid var(--p-content-border-color); border-radius: 6px; padding: 0.45rem 0.4rem; text-align: center; cursor: pointer; background: var(--p-surface-50); color: var(--p-text-muted-color); font: inherit; }
.cell.ok { background: var(--p-green-50); color: var(--p-green-800); border-color: var(--p-green-200); }
.cell.mid { background: var(--p-yellow-50); color: var(--p-yellow-800); border-color: var(--p-yellow-200); }
.cell.high { background: var(--p-red-50); color: var(--p-red-800); border-color: var(--p-red-200); font-weight: 600; }
.cell.selected { outline: 2px solid var(--p-primary-color); outline-offset: 1px; }
.cell:focus-visible { outline: 2px solid var(--p-primary-color); outline-offset: 1px; }

.board { border: 1px solid var(--p-content-border-color); border-radius: 8px; overflow: hidden; }
.hours, .lane-row { display: grid; }
.hours { border-bottom: 1px solid var(--p-content-border-color); background: var(--p-surface-50); font-size: 0.72rem; color: var(--p-text-muted-color); }
.scale { position: relative; height: 1.6rem; }
.scale span { position: absolute; top: 0.3rem; padding-left: 4px; border-left: 1px solid var(--p-content-border-color); height: 1.3rem; }
.lane-row { border-bottom: 1px solid var(--p-content-border-color); min-height: 3rem; }
.lane-row:last-child { border-bottom: 0; }
.who { padding: 0.5rem 0.6rem; display: flex; flex-direction: column; justify-content: center; gap: 2px; min-width: 0; }
.who b { font-weight: 600; font-size: 0.85rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.who small { color: var(--p-text-muted-color); font-size: 0.72rem; }
.lane { position: relative; min-height: 3rem; }
.grid { position: absolute; top: 0; bottom: 0; width: 1px; background: var(--p-content-border-color); opacity: 0.6; }
.now { position: absolute; top: 0; bottom: 0; width: 2px; background: var(--p-red-500); z-index: 3; }
.bar { position: absolute; top: 0.5rem; height: 2rem; border-radius: 4px; border: 1px solid transparent; padding: 0 0.35rem; font: inherit; font-size: 0.72rem; font-weight: 600; cursor: pointer; overflow: hidden; white-space: nowrap; z-index: 2; box-sizing: border-box; text-align: left; }
.bar.locked { cursor: default; }
.bar.running { background: var(--p-green-600); color: #fff; }
.bar.assigned { background: var(--p-blue-50); border-color: var(--p-blue-500); color: var(--p-blue-800); }
.bar.proposal { background: var(--p-content-background); border: 1.5px dashed var(--p-blue-500); color: var(--p-blue-700); }
.bar.conflict { background: var(--p-red-50); border: 1.5px solid var(--p-red-500); color: var(--p-red-700); }
.bar:not(.locked):hover { filter: brightness(0.96); }
.bar:focus-visible { outline: 2px solid var(--p-primary-color); outline-offset: 1px; }

.legend { display: flex; gap: 1rem; flex-wrap: wrap; margin-top: 0.75rem; font-size: 0.78rem; color: var(--p-text-muted-color); }
.sw { display: inline-block; width: 14px; height: 10px; border-radius: 2px; margin-right: 5px; box-sizing: border-box; }
.sw.running { background: var(--p-green-600); }
.sw.assigned { background: var(--p-blue-50); border: 1px solid var(--p-blue-500); }
.sw.proposal { border: 1.5px dashed var(--p-blue-500); }
.sw.conflict { background: var(--p-red-50); border: 1px solid var(--p-red-500); }
.sw.now { background: var(--p-red-500); width: 3px; }
.action-bar { display: flex; align-items: center; justify-content: space-between; gap: 0.75rem; flex-wrap: wrap; margin-top: 0.75rem; padding: 0.6rem 0.8rem; background: var(--p-surface-50); border: 1px solid var(--p-content-border-color); border-radius: 8px; }
.action-bar > span { display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap; }
.action-bar small { color: var(--p-text-muted-color); }
.chips { display: flex; flex-wrap: wrap; gap: 0.4rem; }
</style>
