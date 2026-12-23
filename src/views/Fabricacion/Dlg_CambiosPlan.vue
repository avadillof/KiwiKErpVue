<template>
  <Dialog v-model:visible="visible" modal header="Cómo ha cambiado el plan" :style="{ width: 'min(1040px, 97vw)' }" :draggable="false" class="kiwik-dialog">
    <div class="pc">
      <Message v-if="error" severity="error" :closable="false"><div class="pc-error"><span>{{ error }}</span><Button label="Reintentar" icon="pi pi-refresh" text size="small" @click="retry" /></div></Message>
      <div v-if="loadingDays" class="pc-wait" aria-busy="true"><Skeleton height="2.4rem" /><Skeleton height="12rem" /></div>
      <div v-else-if="!snapshots.length && !error" class="pc-empty">
        <i class="pi pi-history" aria-hidden="true"></i>
        <div><strong>Todavía no hay historia del plan</strong><span>KiwiKERP guarda una foto del plan cada mañana. En cuanto exista la primera, aquí verás qué órdenes han cambiado de fecha desde entonces.</span></div>
      </div>
      <template v-else-if="snapshots.length">
        <div class="pc-bar">
          <FloatLabel variant="on">
            <Select v-model="day" inputId="pcDay" :options="options" optionLabel="label" optionValue="value" filter filterPlaceholder="Buscar fecha" class="pc-day" />
            <label for="pcDay">Comparar el plan del</label>
          </FloatLabel>
          <SelectButton v-model="show" :options="showOptions" optionLabel="label" optionValue="value" :allowEmpty="false" aria-label="Órdenes que se muestran" :disabled="!data" />
        </div>
        <div v-if="loading" class="pc-wait" aria-busy="true"><Skeleton height="1.6rem" /><Skeleton height="14rem" /></div>
        <template v-else-if="data">
          <p class="pc-text" aria-live="polite">Plan guardado el {{ when(data.takenAt) }}, frente al de ahora ({{ when(data.now) }}). <b>{{ headline }}</b></p>
          <DataTable v-model:expandedRows="expanded" :value="shown" dataKey="orderId" size="small" stripedRows :paginator="shown.length > 10" :rows="10" :rowsPerPageOptions="[10, 25, 50]" @rowExpand="openOrder($event.data)">
            <template #empty>Ninguna orden ha cambiado de día.</template>
            <Column expander style="width: 3rem" />
            <Column field="orderCode" header="Orden" sortable><template #body="{ data: row }"><b>{{ row.orderCode }}</b><small>{{ row.productCode }}</small></template></Column>
            <Column field="before" header="Terminaba" sortable><template #body="{ data: row }"><span :class="{ muted: !row.before }">{{ row.before ? when(row.before) : row.state === "NEW" ? "No estaba" : "Sin hueco" }}</span></template></Column>
            <Column field="after" header="Termina ahora" sortable><template #body="{ data: row }"><b v-if="row.after">{{ when(row.after) }}</b><span v-else class="muted">{{ row.state === "LOST" || row.state === "SAME" || row.state === "NEW" ? "Sin hueco" : "–" }}</span><small>{{ dayShift(row.before, row.after) }}</small></template></Column>
            <Column field="state" header="Cambio" sortable><template #body="{ data: row }"><Tag :value="STATE_LABEL[row.state as OrderState]" :severity="STATE_SEVERITY[row.state as OrderState]" /></template></Column>
            <Column field="targetDate" header="Objetivo" sortable><template #body="{ data: row }">{{ row.targetDate ? date(row.targetDate) : "Sin fecha" }}<small v-if="row.lateAfter" class="bad">{{ row.lateBefore || row.state === "NEW" ? (row.state === "DONE" ? "Terminó tarde" : "Llega tarde") : row.state === "DONE" ? "Terminó tarde" : "Ahora llega tarde" }}</small></template></Column>
            <template #expansion="{ data: row }">
              <div v-if="details.get(row.orderId) === 'loading'" class="pc-wait"><Skeleton height="5rem" /></div>
              <Message v-else-if="details.get(row.orderId) === 'error'" severity="warn" :closable="false">No se ha podido cargar la historia de {{ row.orderCode }}. Cierra la fila y vuelve a abrirla.</Message>
              <div v-else-if="detail(row.orderId)" class="pc-detail">
                <section><h4>Fin previsto, foto a foto</h4>
                  <p v-if="!detail(row.orderId)!.steps.length" class="pc-text">Aún no sale en ninguna foto.</p>
                  <Timeline v-else :value="detail(row.orderId)!.steps" class="pc-steps">
                    <template #marker="{ item }"><i class="pc-dot" :class="item.state" aria-hidden="true"></i></template>
                    <template #content="{ item }"><b>{{ item.finish ? `Termina el ${when(item.finish)}` : "Sin hueco en el plan" }}</b><small>{{ item.state === "FIRST" ? "Primera foto" : "Cambió en la foto" }} del {{ date(item.day) }}{{ item.state === "FIRST" ? "" : `: ${STATE_LABEL[item.state as OrderState].toLowerCase()}` }}</small></template>
                  </Timeline>
                </section>
                <section><h4>Inicio de sus fases</h4>
                  <p v-if="!detail(row.orderId)!.phases.length" class="pc-text">La orden no estaba en el plan de ese día.</p>
                  <ul v-else>
                    <li v-for="phase in detail(row.orderId)!.phases" :key="phase.pkid"><span><b>{{ phase.operation ?? phase.code }}</b><small>{{ phase.code }}</small></span>
                      <span class="pc-move"><span class="muted">{{ phase.start ? when(phase.start) : "sin hueco" }}</span><i class="pi pi-arrow-right" aria-label="pasa a"></i><b>{{ phase.state === "OUT" ? "terminada o fuera del plan" : phase.now ? when(phase.now) : "sin hueco" }}</b></span></li>
                  </ul>
                </section>
              </div>
            </template>
          </DataTable>
        </template>
      </template>
    </div>
    <template #footer>
      <div class="dialog-footer">
        <div class="kiwik-separator"></div>
        <div><Button label="Cerrar" text severity="secondary" @click="visible = false" /></div>
      </div>
    </template>
  </Dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import Button from "primevue/button";
import Column from "primevue/column";
import DataTable from "primevue/datatable";
import Dialog from "primevue/dialog";
import FloatLabel from "primevue/floatlabel";
import Message from "primevue/message";
import Select from "primevue/select";
import SelectButton from "primevue/selectbutton";
import Skeleton from "primevue/skeleton";
import Tag from "primevue/tag";
import Timeline from "primevue/timeline";
import { ordMessage, type PlanRow } from "@/services/Fabricacion/ordersApi";
import { dayShift, listSnapshots, orderHistory, phaseChanges, planChanges, sortChanges, STATE_LABEL, STATE_SEVERITY, type HistoryStep, type OrderChange, type OrderState, type PhaseChange, type PlanChanges, type PlanSnapshot } from "@/services/Fabricacion/planHistory";

/** `day`: día con el que se abre; si no tiene foto, la anterior más cercana. */
const props = defineProps<{ rows: PlanRow[]; initialDay: string }>();
const visible = defineModel<boolean>({ default: false });

const snapshots = ref<PlanSnapshot[]>([]);
const day = ref<string | null>(null);
const data = ref<PlanChanges | null>(null);
const loadingDays = ref(false);
const loading = ref(false);
const error = ref("");
const show = ref<"moved" | "all">("moved");
const expanded = ref<Record<number, boolean>>({});
type Detail = { steps: HistoryStep[]; phases: PhaseChange[] };
const details = ref(new Map<number, Detail | "loading" | "error">());
const detail = (id: number) => { const value = details.value.get(id); return typeof value === "object" ? value : null; };

const date = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
const when = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)} ${iso.slice(11, 16)}`;
const options = computed(() => snapshots.value.map((item) => ({ value: item.day, label: `${new Date(`${item.day}T12:00:00`).toLocaleDateString("es-ES", { weekday: "short", day: "2-digit", month: "2-digit", year: "numeric" })}` })));
const all = computed(() => sortChanges(data.value?.orders ?? []));
const moved = computed(() => all.value.filter((row) => row.state !== "SAME"));
const shown = computed(() => (show.value === "all" ? all.value : moved.value));
const showOptions = computed(() => [{ value: "moved", label: `Con cambios (${moved.value.length})` }, { value: "all", label: `Todas (${all.value.length})` }]);
const headline = computed(() => {
  const count = (state: OrderState) => all.value.filter((row) => row.state === state).length;
  const parts = [[count("LATER"), "se retrasa", "se retrasan"], [count("EARLIER"), "se adelanta", "se adelantan"], [count("LOST"), "se queda sin hueco", "se quedan sin hueco"],
    [count("DONE"), "se ha terminado", "se han terminado"], [count("NEW"), "es nueva", "son nuevas"]] as [number, string, string][];
  const text = parts.filter(([n]) => n).map(([n, one, many]) => `${n} ${n === 1 ? one : many}`).join(", ");
  return text ? `${text}.` : "Ninguna orden ha cambiado de día.";
});

let turn = 0;
async function load() {
  const mine = ++turn;
  data.value = null;
  expanded.value = {};
  details.value = new Map();
  error.value = "";
  if (!day.value) return;
  loading.value = true;
  try {
    const result = await planChanges(day.value);
    if (mine === turn) data.value = result;
  } catch (e) {
    if (mine === turn) error.value = ordMessage(e) || "No se ha podido comparar el plan.";
  } finally {
    if (mine === turn) loading.value = false;
  }
}
watch(day, load);

async function loadDays() {
  loadingDays.value = true;
  error.value = "";
  try {
    snapshots.value = await listSnapshots();
    day.value = (snapshots.value.find((item) => item.day <= props.initialDay) ?? snapshots.value[snapshots.value.length - 1])?.day ?? null;
  } catch (e) {
    error.value = ordMessage(e) || "No se ha podido cargar la historia del plan.";
  } finally {
    loadingDays.value = false;
  }
}
const retry = () => (snapshots.value.length ? load() : loadDays());
watch(visible, (open) => {
  if (!open) return;
  turn++;
  snapshots.value = [];
  day.value = null;
  data.value = null;
  loading.value = false;
  show.value = "moved";
  void loadDays();
});

async function openOrder(row: OrderChange) {
  if (detail(row.orderId) || !day.value) return;
  const mine = turn;
  details.value.set(row.orderId, "loading");
  try {
    const result = await orderHistory(row.orderId, day.value);
    if (mine === turn) details.value.set(row.orderId, { steps: result.steps, phases: phaseChanges(result.phases, props.rows) });
  } catch {
    if (mine === turn) details.value.set(row.orderId, "error");
  }
}
</script>

<style scoped>
.pc { display: grid; gap: 14px; }
.pc-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; padding-top: 6px; }
.pc-day { min-width: 15rem; }
.pc-text { margin: 0; color: #48566a; line-height: 1.5; }
.pc-text b { color: #1c3041; }
.pc-wait { display: grid; gap: 10px; }
.pc-error { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 12px; }
.pc-empty { display: flex; align-items: center; gap: 14px; padding: 22px; border: 1px dashed #cfd8c6; border-radius: 10px; color: #48566a; }
.pc-empty > i { color: #41571a; font-size: 1.5rem; }
.pc-empty div { display: grid; gap: 4px; }
.pc-empty strong { color: #1c3041; }
.pc :deep(td small) { display: block; color: #56637a; }
.pc :deep(td small.bad) { color: #a12d2d; font-weight: 600; }
.muted { color: #56637a; }
.pc-detail { display: grid; grid-template-columns: minmax(220px, 1fr) 2fr; gap: 20px; padding: 6px 10px; }
.pc-detail h4 { margin: 0 0 8px; font-size: .88rem; }
.pc-detail ul { display: grid; gap: 6px; margin: 0; padding: 0; list-style: none; }
.pc-detail li { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 2px 14px; padding-bottom: 6px; border-bottom: 1px solid #e5e9e3; }
.pc-move { white-space: nowrap; font-variant-numeric: tabular-nums; }
.pc-move i { margin: 0 6px; color: #7f8ea3; font-size: .72rem; }
.pc-steps :deep(.p-timeline-event-opposite) { display: none; }
.pc-steps :deep(.p-timeline-event) { min-height: 52px; }
.pc-dot { width: 12px; height: 12px; border-radius: 50%; background: #7f8b99; }
.pc-dot.LATER { background: #c77700; }
.pc-dot.EARLIER, .pc-dot.FOUND { background: #7c9c12; }
.pc-dot.LOST { background: #bc2638; }
@media (max-width: 720px) { .pc-detail { grid-template-columns: 1fr; } }
</style>
