<template>
  <section class="mw" aria-label="Agenda por máquina" :aria-busy="loading">
    <div class="mw-toolbar">
      <div class="mw-nav">
        <Button icon="pi pi-chevron-left" text rounded severity="secondary" size="small" aria-label="Semana anterior" @click="move(-1)" />
        <button type="button" class="mw-range" aria-haspopup="dialog" @click="calendar?.toggle($event)">
          <i class="pi pi-calendar" aria-hidden="true"></i><strong aria-live="polite">{{ rangeLabel }}</strong>
        </button>
        <Popover ref="calendar" aria-label="Ir a una fecha"><DatePicker inline :modelValue="anchor" @date-select="choose" /></Popover>
        <Button icon="pi pi-chevron-right" text rounded severity="secondary" size="small" aria-label="Semana siguiente" @click="move(1)" />
        <Button label="Hoy" text size="small" @click="choose(new Date())" />
      </div>
      <IconField class="mw-search">
        <InputIcon class="pi pi-search" />
        <InputText v-model="query" type="search" placeholder="OT, OF, fase o máquina" aria-label="Buscar OT, OF, fase o máquina" />
      </IconField>
      <Button icon="pi pi-refresh" text rounded title="Actualizar el plan" aria-label="Actualizar el plan" :loading="loading" @click="load(true)" />
    </div>

    <div class="mw-legend" aria-hidden="true">
      <span><i class="dot ready"></i>Lista</span><span><i class="dot pending"></i>Espera a otras fases</span><span><i class="dot run"></i>En curso</span>
      <span><i class="dot pause"></i>Pausada</span><span><i class="pi pi-calendar-clock late"></i>Colocada después de su día previsto</span>
    </div>

    <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
    <div v-else-if="loading && !machines.length" class="mw-skeleton" role="status" aria-label="Cargando agenda"><Skeleton v-for="i in 4" :key="i" height="4.5rem" /></div>
    <Message v-else-if="!rows.length" severity="info" :closable="false">No hay máquinas activas con plan en este periodo.</Message>
    <div v-else class="mw-scroll" role="region" aria-label="Parrilla de máquinas y días" tabindex="0">
      <div class="mw-grid" :style="{ gridTemplateColumns: `11rem repeat(${dates.length}, minmax(9rem, 1fr))` }">
        <div class="mw-corner">Máquina</div>
        <div v-for="d in dates" :key="d" class="mw-dayhead" :class="{ today: d === today }">
          <strong>{{ dayName(d) }}</strong><span>{{ dayNum(d) }}</span>
        </div>
        <template v-for="row in rows" :key="row.id">
          <div class="mw-machine">
            <strong>{{ row.label }}</strong>
            <small v-if="row.operators.length">{{ row.operators.slice(0, 3).join(", ") }}<template v-if="row.operators.length > 3"> y {{ row.operators.length - 3 }} más</template></small>
          </div>
          <div v-for="cell in row.cells" :key="cell.date" class="mw-cell" :class="['st-' + cell.state, { today: cell.date === today }]">
            <div class="mw-load">
              <template v-if="cell.state === 'closed'"><i class="pi pi-ban" aria-hidden="true"></i> Sin turno</template>
              <template v-else>{{ hours(cell.plannedMinutes) }} <span>de {{ hours(cell.shiftMinutes) }}</span></template>
            </div>
            <div v-if="cell.state !== 'closed'" class="mw-bar" role="img" :aria-label="`${pct(cell)} % del turno ocupado`"><span :style="{ width: Math.min(100, pct(cell)) + '%' }"></span></div>
            <ul v-if="cell.items.length" class="mw-items">
              <li v-for="item in shown(row.id, cell)" :key="item.pkid">
                <button type="button" class="chip" :class="[item.status.toLowerCase(), { editable: item.editable }]" :disabled="!item.editable"
                  :title="chipTitle(item)" @click="plan(item.pkid)">
                  <i v-if="item.delayDays > 0" class="pi pi-calendar-clock late" aria-hidden="true"></i>
                  <b>{{ item.code }}</b><span>{{ item.operation || item.orderCode }}</span><small>{{ item.time }}</small>
                </button>
              </li>
              <li v-if="cell.items.length > LIMIT"><button type="button" class="more" @click="toggleMore(row.id, cell.date)">{{ expanded.has(row.id + '|' + cell.date) ? 'Ver menos' : `+${cell.items.length - LIMIT} más` }}</button></li>
            </ul>
          </div>
        </template>
      </div>
    </div>

    <div class="mw-pending">
      <h3><i class="pi pi-calendar-plus" aria-hidden="true"></i> {{ pendingRows.length }} {{ pendingRows.length === 1 ? 'fase' : 'fases' }} sin día previsto</h3>
      <p>Elige una para fijar máquina, operarios y el día. El plan no la colocará antes de ese día.</p>
      <GenericDataTable v-if="pendingRows.length" class="mw-table" :localRows="pendingRows" :showPaginator="true" :pageSize="5" :pageSizeOptions="[5, 10, 25]">
        <Column field="code" header="OT / OF" sortable style="min-width: 11rem">
          <template #body="{ data }"><strong>{{ data.code }}</strong><br /><small class="muted">{{ data.orderCode }} · {{ data.productCode }}</small></template>
        </Column>
        <Column field="operation" header="Fase" sortable style="min-width: 10rem"><template #body="{ data }">{{ data.operation || '—' }} <DistintivosFase :phase="data" /></template></Column>
        <Column field="resource" header="Máquina" sortable style="min-width: 9rem"><template #body="{ data }">{{ data.resource || 'Sin máquina' }}</template></Column>
        <Column field="start" header="Previsto por el plan" sortable style="min-width: 10rem"><template #body="{ data }">{{ data.startLabel }}</template></Column>
        <Column columnKey="actions" header="" style="width: 9rem">
          <template #body="{ data }"><Button v-if="ownCenter(data.centerId)" label="Planificar" icon="pi pi-calendar-plus" size="small" severity="secondary" outlined :aria-label="`Planificar ${data.code}`" @click.stop="plan(data.pkid)" /></template>
        </Column>
      </GenericDataTable>
    </div>

    <FijarMaquina v-model="dialog" :workOrderId="dialogId" @pinned="onPinned" />
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import Button from "primevue/button";
import Column from "primevue/column";
import DatePicker from "primevue/datepicker";
import IconField from "primevue/iconfield";
import InputIcon from "primevue/inputicon";
import InputText from "primevue/inputtext";
import Message from "primevue/message";
import Popover from "primevue/popover";
import Skeleton from "primevue/skeleton";
import GenericDataTable from "@/components/shared/GenericDataTable.vue";
import DistintivosFase from "./Pn_DistintivosFase.vue";
import { useQualityLive } from "@/services/Calidad/qualityLive";
import { ordGet, ordMessage } from "@/services/Fabricacion/ordersApi";
import { setMilestones, type Milestone } from "@/services/Fabricacion/qualityMilestones";
import { machineWeek, toPlan, type CellItem, type DayCell, type WeekJob, type WeekMachine } from "@/services/Fabricacion/machineWeek";
import { ownCenter } from "@/services/Fabricacion/workshopRole";
import FijarMaquina from "./Dlg_FijarMaquina.vue";

interface MonitorSource { now: string; machines: WeekMachine[]; unassigned: WeekJob[] }
const LIMIT = 3;
const pad = (n: number) => String(n).padStart(2, "0");
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const local = (date: string) => new Date(`${date}T12:00:00`);

const loading = ref(false);
const error = ref("");
const machines = ref<WeekMachine[]>([]);
const unassigned = ref<WeekJob[]>([]);
const loadedDays = ref(0);
const query = ref("");
/** Día elegido (AAAA-MM-DD): lo comparten las vistas de Planificación y el informe «Plan del día». */
const day = defineModel<string>("day", { required: true });
const anchor = computed({ get: () => new Date(`${day.value}T12:00:00`), set: (value: Date) => { day.value = iso(value); } });
const today = ref(iso(new Date()));
const calendar = ref<InstanceType<typeof Popover>>();
const expanded = ref(new Set<string>());
const dialog = ref(false);
const dialogId = ref<number | null>(null);

const dates = computed(() => {
  const d = new Date(anchor.value);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return Array.from({ length: 7 }, () => { const v = iso(d); d.setDate(d.getDate() + 1); return v; });
});
const rangeLabel = computed(() => new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short", year: "numeric" }).formatRange(local(dates.value[0]), local(dates.value[6])));
const dayName = (d: string) => local(d).toLocaleDateString("es-ES", { weekday: "short" });
const dayNum = (d: string) => local(d).toLocaleDateString("es-ES", { day: "numeric", month: "short" });
const hours = (m: number) => (m >= 60 ? `${(m / 60).toFixed(m % 60 === 0 ? 0 : 1).replace(".", ",")} h` : `${Math.round(m)} min`);
const pct = (c: DayCell) => (c.shiftMinutes ? Math.round((c.plannedMinutes / c.shiftMinutes) * 100) : 0);
const normalize = (s: string) => s.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");

const filteredMachines = computed(() => {
  const terms = normalize(query.value).split(/\s+/).filter(Boolean);
  if (!terms.length) return machines.value;
  return machines.value
    .map((m) => ({ ...m, jobs: m.jobs.filter((j) => terms.every((t) => normalize([j.code, j.orderCode, j.operation ?? "", j.productCode, m.label].join(" ")).includes(t))) }))
    .filter((m) => m.jobs.length || terms.every((t) => normalize(m.label).includes(t)));
});
const rows = computed(() => machineWeek(filteredMachines.value, dates.value));
const allJobs = computed(() => [...machines.value.flatMap((m) => m.jobs), ...unassigned.value]);
const pendingRows = computed(() => {
  const terms = normalize(query.value).split(/\s+/).filter(Boolean);
  return toPlan(allJobs.value)
    .filter((j) => !terms.length || terms.every((t) => normalize([j.code, j.orderCode, j.operation ?? "", j.productCode, j.resource ?? ""].join(" ")).includes(t)))
    .map((j) => ({ ...j, startLabel: j.start ? new Date(j.start).toLocaleString("es-ES", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "Sin horario" }));
});

const shown = (machineId: number, cell: DayCell) => (expanded.value.has(machineId + "|" + cell.date) ? cell.items : cell.items.slice(0, LIMIT));
function toggleMore(machineId: number, date: string) {
  const key = machineId + "|" + date;
  const next = new Set(expanded.value);
  if (next.has(key)) next.delete(key); else next.add(key);
  expanded.value = next;
}
const chipTitle = (i: CellItem) => [`${i.code} · ${i.orderCode}`, i.operation, i.time, i.reservedDay ? `Día previsto ${local(i.reservedDay).toLocaleDateString("es-ES")}` : "", i.delayDays > 0 ? `Colocada ${i.delayDays} ${i.delayDays === 1 ? "día" : "días"} después de su día previsto` : "", i.editable ? "Pulsa para planificar" : "Ya empezada: no se cambia"].filter(Boolean).join(" · ");

function choose(d: Date) { anchor.value = d; calendar.value?.hide(); }
function move(dir: number) { const d = new Date(anchor.value); d.setDate(d.getDate() + dir * 7); anchor.value = d; }
function plan(id: number) { dialogId.value = id; dialog.value = true; }
function onPinned() { void load(true); }

/** El monitor trabaja en días desde hoy: se pide lo necesario para cubrir hasta el final de la semana mostrada (máximo 60). */
const needDays = () => Math.min(60, Math.max(14, Math.ceil((local(dates.value[6]).getTime() - local(today.value).getTime()) / 86400000) + 1));
async function load(force = false) {
  if (loading.value) return;
  const days = needDays();
  if (!force && days <= loadedDays.value) return;
  loading.value = true;
  error.value = "";
  try {
    const data = await ordGet<MonitorSource & { milestones?: Milestone[] }>("/WebGetManufacturingMonitor", { days });
    setMilestones(data.milestones);
    machines.value = data.machines ?? [];
    unassigned.value = data.unassigned ?? [];
    loadedDays.value = days;
    today.value = iso(new Date());
  } catch (e) {
    error.value = ordMessage(e) || "No se pudo cargar el plan.";
  } finally {
    loading.value = false;
  }
}
watch(dates, () => void load());
onMounted(() => void load(true));
useQualityLive(() => void load(true), { busy: () => loading.value });
</script>

<style scoped>
.mw { color: #273244; display: flex; flex-direction: column; gap: 0.9rem; }
.mw-toolbar { display: flex; flex-wrap: wrap; align-items: center; gap: 0.6rem 1rem; }
.mw-nav { display: flex; align-items: center; gap: 0.2rem; }
.mw-range { display: inline-flex; align-items: center; gap: 0.5rem; background: transparent; border: 0; padding: 0.3rem 0.6rem; border-radius: 8px; cursor: pointer; color: inherit; font: inherit; }
.mw-range:hover, .mw-range:focus-visible { background: var(--p-surface-100, #f1f4f8); }
.mw-search { margin-left: auto; min-width: 16rem; }
.mw-search :deep(input) { width: 100%; }
.mw-legend { display: flex; flex-wrap: wrap; gap: 0.4rem 1.1rem; font-size: 0.8rem; color: #5a6a7e; }
.mw-legend span { display: inline-flex; align-items: center; gap: 0.35rem; }
.dot { width: 0.7rem; height: 0.7rem; border-radius: 50%; display: inline-block; background: #9aa6b5; }
.dot.ready { background: #9cc10a; } .dot.run { background: #3f6bb0; } .dot.pause { background: #d98a1f; }
.late { color: #c0741b; }
.mw-skeleton { display: grid; gap: 0.6rem; }
.mw-scroll { overflow-x: auto; border: 1px solid var(--p-surface-200, #dfe5ec); border-radius: 12px; background: #fff; }
.mw-scroll:focus-visible { outline: 2px solid #9cc10a; outline-offset: 2px; }
.mw-grid { display: grid; min-width: 62rem; }
.mw-corner, .mw-dayhead { position: sticky; top: 0; background: #f6f8fb; border-bottom: 1px solid var(--p-surface-200, #dfe5ec); padding: 0.6rem 0.7rem; font-size: 0.82rem; color: #5a6a7e; }
.mw-dayhead { display: flex; flex-direction: column; text-transform: capitalize; border-left: 1px solid var(--p-surface-200, #dfe5ec); }
.mw-dayhead strong { color: #273244; font-size: 0.9rem; }
.mw-dayhead.today { background: #eef5d6; box-shadow: inset 0 -3px 0 #9cc10a; }
.mw-machine { padding: 0.7rem; border-bottom: 1px solid var(--p-surface-100, #edf1f5); display: flex; flex-direction: column; gap: 0.15rem; position: sticky; left: 0; background: #fff; z-index: 1; }
.mw-machine small { color: #6b7a8d; font-size: 0.76rem; }
.mw-cell { border-left: 1px solid var(--p-surface-100, #edf1f5); border-bottom: 1px solid var(--p-surface-100, #edf1f5); padding: 0.5rem; min-height: 5.2rem; display: flex; flex-direction: column; gap: 0.35rem; }
.mw-cell.today { background: #fbfdf3; }
.mw-load { font-size: 0.8rem; font-weight: 600; } .mw-load span { color: #7a889a; font-weight: 400; }
.mw-bar { height: 6px; border-radius: 6px; background: var(--p-surface-200, #e5e9ef); overflow: hidden; }
.mw-bar span { display: block; height: 100%; background: #9cc10a; }
.st-full .mw-bar span { background: #c9a90a; } .st-over .mw-bar span { background: #d98a1f; } .st-over .mw-load { color: #a65f10; }
.st-closed { background: repeating-linear-gradient(135deg, #f4f6f9, #f4f6f9 8px, #eef1f5 8px, #eef1f5 16px); }
.st-closed .mw-load { color: #8896a8; font-weight: 500; }
.mw-items { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 0.25rem; }
.chip { width: 100%; text-align: left; display: grid; grid-template-columns: auto 1fr; column-gap: 0.4rem; align-items: baseline; padding: 0.3rem 0.45rem; border: 1px solid var(--p-surface-200, #dfe5ec); border-left: 4px solid #9aa6b5; border-radius: 8px; background: #fff; font: inherit; font-size: 0.78rem; color: inherit; cursor: default; }
.chip.editable { cursor: pointer; } .chip.editable:hover, .chip.editable:focus-visible { border-color: #9cc10a; background: #f8fbe9; outline: none; }
.chip:disabled { opacity: 1; }
.chip.ready { border-left-color: #9cc10a; } .chip.in_progress { border-left-color: #3f6bb0; } .chip.paused { border-left-color: #d98a1f; }
.chip small { grid-column: 1 / -1; color: #6b7a8d; }
.chip span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.more { background: transparent; border: 0; color: #527211; font-size: 0.76rem; cursor: pointer; padding: 0.1rem 0.2rem; }
.mw-pending h3 { margin: 0 0 0.2rem; font-size: 1rem; display: flex; align-items: center; gap: 0.5rem; }
.mw-pending h3 i { color: #527211; }
.mw-pending p { margin: 0 0 0.6rem; color: #5a6a7e; font-size: 0.86rem; }
.muted { color: var(--p-text-muted-color); }
@media (prefers-reduced-motion: no-preference) { .chip { transition: border-color 0.12s, background 0.12s; } }
</style>
