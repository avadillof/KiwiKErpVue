<template>
  <Dialog v-model:visible="visible" modal header="Simulador de escenarios" :style="{ width: 'min(1120px, 96vw)' }"
    :draggable="false" class="kiwik-dialog sim-dialog" @show="loadOptions">
  <section class="sim">
    <header class="sim-head">
      <i class="pi pi-compass"></i>
      <div><strong>Prueba cambios de recursos o prioridades</strong><small>Revisa el resultado y abre la comparación cuando lo necesites. La simulación es de solo lectura.</small></div>
    </header>

    <div v-if="loadError" class="sim-error"><i class="pi pi-exclamation-triangle"></i><span>{{ loadError }}</span></div>
    <template v-else-if="options">
      <div class="sim-form">
        <FloatLabel variant="on" class="f-type">
          <Select id="simType" v-model="type" :options="SIM_TYPES" optionLabel="label" optionValue="value" class="w-full">
            <template #option="{ option }"><i :class="option.icon" class="opt-icon"></i>{{ option.label }}</template>
          </Select>
          <label for="simType">Tipo de cambio</label>
        </FloatLabel>

        <template v-if="type === 'MACHINE_DOWN'">
          <FloatLabel variant="on" class="f-main"><Select id="simMachine" v-model="machineId" :options="options.machines" optionLabel="label" optionValue="id" filter class="w-full" /><label for="simMachine">Máquina</label></FloatLabel>
          <FloatLabel variant="on" class="f-range"><DatePicker id="simRange" v-model="range" selectionMode="range" dateFormat="dd/mm/yy" :minDate="minDate" showIcon class="w-full" /><label for="simRange">Periodo</label></FloatLabel>
        </template>
        <template v-else-if="type === 'OPERATOR_ABSENT'">
          <FloatLabel variant="on" class="f-main"><Select id="simOperator" v-model="employeeId" :options="options.operators" optionLabel="name" optionValue="id" filter class="w-full" /><label for="simOperator">Operario</label></FloatLabel>
          <FloatLabel variant="on" class="f-range"><DatePicker id="simRange" v-model="range" selectionMode="range" dateFormat="dd/mm/yy" :minDate="minDate" showIcon class="w-full" /><label for="simRange">Periodo</label></FloatLabel>
        </template>
        <template v-else-if="type === 'EXTRA_OPERATORS'">
          <FloatLabel variant="on" class="f-main"><Select id="simCenter" v-model="centerId" :options="options.centers" optionLabel="name" optionValue="id" filter class="w-full" /><label for="simCenter">Centro de trabajo</label></FloatLabel>
          <FloatLabel variant="on" class="f-num"><InputNumber id="simCount" v-model="count" :min="1" :max="5" showButtons class="w-full" /><label for="simCount">Operarios extra</label></FloatLabel>
        </template>
        <template v-else-if="type === 'PRIORITY'">
          <FloatLabel variant="on" class="f-main">
            <Select id="simOrder" v-model="orderId" :options="orderOptions" optionLabel="label" optionValue="orderId" filter class="w-full" /><label for="simOrder">OF</label>
          </FloatLabel>
          <SelectButton v-model="priority" :options="SIM_PRIORITIES" optionLabel="label" optionValue="value" :allowEmpty="false" class="f-range" />
        </template>
        <template v-else-if="type === 'DUE_DATE'">
          <FloatLabel variant="on" class="f-main"><Select id="simOrder" v-model="orderId" :options="orderOptions" optionLabel="label" optionValue="orderId" filter class="w-full" /><label for="simOrder">OF</label></FloatLabel>
          <FloatLabel variant="on" class="f-range"><DatePicker id="simDate" v-model="singleDate" dateFormat="dd/mm/yy" showIcon class="w-full" /><label for="simDate">Nueva fecha objetivo</label></FloatLabel>
        </template>
        <template v-else-if="type === 'SPEEDUP'">
          <FloatLabel variant="on" class="f-main"><Select id="simCenter" v-model="centerId" :options="options.centers" optionLabel="name" optionValue="id" filter class="w-full" /><label for="simCenter">Centro de trabajo</label></FloatLabel>
          <FloatLabel variant="on" class="f-num"><InputNumber id="simPercent" v-model="percent" :min="1" :max="50" suffix=" %" showButtons class="w-full" /><label for="simPercent">Reducción de tiempos</label></FloatLabel>
        </template>
        <Button label="Añadir" icon="pi pi-plus" outlined :disabled="!draft || changes.length >= MAX_SIM_CHANGES" @click="add" />
      </div>
      <small class="hint">{{ SIM_TYPES.find((t) => t.value === type)?.hint }}</small>

      <div class="chips">
        <Chip v-for="(c, i) in changes" :key="i" :label="describeChange(c, options)" :icon="SIM_TYPES.find((t) => t.value === c.type)?.icon" removable class="chip-change" @remove="remove(i)" />
        <span v-if="!changes.length" class="muted">Añade uno o varios cambios y pulsa «Simular».</span>
      </div>

      <div class="sim-actions">
        <Button label="Simular" icon="pi pi-play" :loading="running" :disabled="!changes.length || running" @click="run" />
        <Button label="Quitar todo" icon="pi pi-trash" text severity="secondary" :disabled="!changes.length && !result" @click="reset" />
      </div>
      <small v-if="runError" class="run-error"><i class="pi pi-exclamation-circle"></i> {{ runError }}</small>

      <div v-if="result" class="sim-result">
        <p class="sim-headline"><i class="pi pi-lightbulb"></i>{{ headline(result.summary, result.orders) }}</p>
        <div class="kpis">
          <div class="kpi"><small>OFs con retraso</small><b>{{ result.summary.base.late }} → {{ result.summary.scenario.late }}</b></div>
          <div class="kpi"><small>Días de retraso</small><b>{{ result.summary.base.lateDays }} → {{ result.summary.scenario.lateDays }}</b></div>
          <div class="kpi"><small>Sin fecha calculada</small><b>{{ result.summary.base.unplanned }} → {{ result.summary.scenario.unplanned }}</b></div>
          <div class="kpi"><small>Cuello de botella</small><b class="small">{{ short(result.summary.baseBottleneck) }} → {{ short(result.summary.scenarioBottleneck) }}</b></div>
        </div>
        <div v-if="loadRows.length" class="loads">
          <div v-for="m in loadRows" :key="m.id" class="load-row">
            <span class="load-name" :title="m.label">{{ short(m.label) }}</span>
            <div class="load-bars">
              <div class="load-bar base" :style="{ width: Math.min(100, m.baseLoad) + '%' }"><span>{{ m.baseLoad }} %</span></div>
              <div class="load-bar scen" :class="{ over: m.scenarioLoad > 100 }" :style="{ width: Math.min(100, m.scenarioLoad) + '%' }"><span>{{ m.scenarioLoad }} %</span></div>
            </div>
          </div>
          <small class="muted">Carga de los próximos 14 días: minutos de trabajo frente a los minutos con operarios presentes. Gris: actual · color: escenario.</small>
        </div>
        <DataTable v-if="changedOrders.length" :value="changedOrders" size="small" stripedRows :paginator="changedOrders.length > 8" :rows="8" class="sim-table">
          <Column field="orderCode" header="OF" style="min-width: 150px"><template #body="{ data }"><strong>{{ data.orderCode }}</strong><br /><small class="muted">{{ data.productCode }}</small></template></Column>
          <Column header="Fin actual" style="width: 140px"><template #body="{ data }">{{ fmt(data.baseFinish) }}</template></Column>
          <Column header="Fin escenario" style="width: 140px"><template #body="{ data }">{{ fmt(data.scenarioFinish) }}</template></Column>
          <Column header="Retraso" style="width: 140px"><template #body="{ data }">{{ late(data.baseLateDays) }} → {{ late(data.scenarioLateDays) }}</template></Column>
          <Column header="Efecto" style="width: 120px">
            <template #body="{ data }"><Tag :severity="data.effect === 'IMPROVED' ? 'success' : 'danger'" :value="data.effect === 'IMPROVED' ? 'Mejora' : 'Empeora'" /></template>
          </Column>
        </DataTable>
      </div>
    </template>
    <div v-else class="sim-state"><i class="pi pi-spin pi-spinner"></i> Cargando recursos…</div>
  </section>
  <template #footer>
    <div class="dialog-footer">
      <div class="kiwik-separator"></div>
      <div>
        <Button label="Cerrar" severity="secondary" text @click="visible = false" />
        <Button label="Ver comparación en el Secuenciador" icon="pi pi-chart-bar" :disabled="!result || running" @click="showComparison" />
      </div>
    </div>
  </template>
  </Dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import Button from "primevue/button";
import Chip from "primevue/chip";
import Column from "primevue/column";
import DataTable from "primevue/datatable";
import DatePicker from "primevue/datepicker";
import Dialog from "primevue/dialog";
import FloatLabel from "primevue/floatlabel";
import InputNumber from "primevue/inputnumber";
import Select from "primevue/select";
import SelectButton from "primevue/selectbutton";
import Tag from "primevue/tag";
import { ordMessage } from "@/services/Fabricacion/ordersApi";
import {
  MAX_SIM_CHANGES, SIM_PRIORITIES, SIM_TYPES, describeChange, headline, simOptions, simulate, toIsoDate,
  type SimChange, type SimChangeType, type SimOptions, type SimResult,
} from "@/services/Fabricacion/simulatorApi";

const props = defineProps<{ days: number }>();
const visible = defineModel<boolean>({ default: false });
const emit = defineEmits<{ (e: "result", value: SimResult): void }>();

const options = ref<SimOptions | null>(null);
const loadError = ref("");
const type = ref<SimChangeType>("MACHINE_DOWN");
const machineId = ref<number | null>(null);
const employeeId = ref<number | null>(null);
const centerId = ref<number | null>(null);
const orderId = ref<number | null>(null);
const count = ref(1);
const percent = ref(10);
const priority = ref(0);
const range = ref<Date[] | null>(null);
const singleDate = ref<Date | null>(null);
const changes = ref<SimChange[]>([]);
const result = ref<SimResult | null>(null);
const running = ref(false);
const runError = ref("");

const minDate = computed(() => (options.value ? new Date(`${options.value.today}T00:00:00`) : new Date()));
const orderOptions = computed(() => (options.value?.orders ?? []).map((o) => ({ orderId: o.orderId, label: `${o.orderCode} · ${o.productCode} (${o.priorityLabel})` })));

/** El cambio que saldría de lo escrito en el formulario, o {@code null} si falta algo. */
const draft = computed<SimChange | null>(() => {
  const from = range.value?.[0];
  const to = range.value?.[1] ?? range.value?.[0];
  switch (type.value) {
    case "MACHINE_DOWN": return machineId.value && from && to ? { type: "MACHINE_DOWN", machineId: machineId.value, from: toIsoDate(from), to: toIsoDate(to) } : null;
    case "OPERATOR_ABSENT": return employeeId.value && from && to ? { type: "OPERATOR_ABSENT", employeeId: employeeId.value, from: toIsoDate(from), to: toIsoDate(to) } : null;
    case "EXTRA_OPERATORS": return centerId.value && count.value >= 1 ? { type: "EXTRA_OPERATORS", centerId: centerId.value, count: count.value } : null;
    case "PRIORITY": return orderId.value ? { type: "PRIORITY", orderId: orderId.value, priority: priority.value } : null;
    case "DUE_DATE": return orderId.value && singleDate.value ? { type: "DUE_DATE", orderId: orderId.value, date: toIsoDate(singleDate.value) } : null;
    case "SPEEDUP": return centerId.value && percent.value >= 1 ? { type: "SPEEDUP", centerId: centerId.value, percent: percent.value } : null;
  }
  return null;
});

const add = () => { if (draft.value) { changes.value.push(draft.value); runError.value = ""; } };
const remove = (i: number) => { changes.value.splice(i, 1); };
const reset = () => { changes.value = []; result.value = null; runError.value = ""; };
let generation = 0;
watch(changes, () => { generation++; result.value = null; }, { deep: true, flush: "sync" });

function showComparison() {
  if (!result.value || running.value) return;
  emit("result", result.value);
  visible.value = false;
}

async function run() {
  if (!changes.value.length || running.value) return;
  running.value = true;
  runError.value = "";
  result.value = null;
  const current = generation;
  try {
    const simulated = await simulate([...changes.value], props.days);
    if (current === generation) result.value = simulated;
  } catch (e) {
    runError.value = `No se pudo simular; no se ha cambiado nada. ${ordMessage(e)}`;
  } finally {
    running.value = false;
  }
}

const changedOrders = computed(() => (result.value?.orders ?? []).filter((o) => o.effect !== "SAME"));
const loadRows = computed(() => (result.value?.summary.machines ?? []).filter((m) => m.baseLoad > 0 || m.scenarioLoad > 0));
const short = (label: string | null) => (label ? label.split(" · ")[0] : "—");
const fmt = (value: string | null) => (value ? `${value.substring(8, 10)}/${value.substring(5, 7)} ${value.substring(11, 16)}` : "Sin fecha");
const late = (days: number | null) => (days === null || days === undefined ? "—" : days > 0 ? `${days} d` : "A tiempo");

async function loadOptions() {
  loadError.value = "";
  try {
    options.value = await simOptions();
  } catch (e) {
    loadError.value = `No se pudieron cargar los recursos del simulador. ${ordMessage(e)}`;
  }
}
</script>

<style scoped>
:global(.kiwik-dialog.sim-dialog.p-dialog) { max-height: 94dvh; }
:global(.kiwik-dialog.sim-dialog > .p-dialog-content) { display: block !important; height: auto !important; min-height: 0; overflow: auto !important; }
:global(.kiwik-dialog.sim-dialog > .p-dialog-header),
:global(.kiwik-dialog.sim-dialog > .p-dialog-footer) { flex-shrink: 0; }
.sim { border: 1px solid #f1d9a8; border-radius: 14px; background: #fffdf7; padding: 14px 16px; display: grid; gap: 12px; }
.sim-head { display: flex; align-items: center; gap: 12px; }
.sim-head > i { font-size: 1.4rem; color: #b45309; }
.sim-head div { flex: 1; display: grid; }
.sim-head small, .muted, .hint { color: var(--p-text-muted-color); }
.sim-form { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; }
.f-type { width: 230px; } .f-main { width: 280px; } .f-range { min-width: 250px; } .f-num { width: 170px; }
.opt-icon { margin-right: 8px; }
.chips { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; min-height: 34px; }
.chip-change { background: #fff3dc; color: #b45309; box-shadow: inset 0 0 0 1px #f1c27a; font-weight: 600; }
.sim-actions { display: flex; gap: 8px; }
.run-error { color: #c0392b; font-weight: 600; }
.sim-error { display: flex; gap: 8px; align-items: center; color: #c0392b; }
.sim-state { padding: 1rem; text-align: center; color: var(--p-text-muted-color); }
.sim-result { display: grid; gap: 12px; border-top: 1px dashed #f1d9a8; padding-top: 12px; }
.sim-headline { margin: 0; display: flex; gap: 8px; align-items: center; font-weight: 700; color: #7c4a03; }
.kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 10px; }
.kpi { border: 1px solid #ecd9b0; border-radius: 12px; background: #fff; padding: 10px 14px; display: grid; }
.kpi small { color: var(--p-text-muted-color); }
.kpi b { font-size: 1.25rem; } .kpi b.small { font-size: 0.95rem; }
.loads { display: grid; gap: 6px; }
.load-row { display: grid; grid-template-columns: 140px 1fr; gap: 10px; align-items: center; }
.load-name { font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.load-bars { display: grid; gap: 3px; }
.load-bar { min-width: 34px; height: 14px; border-radius: 7px; font-size: 0.68rem; font-weight: 700; color: #fff; display: flex; align-items: center; padding: 0 6px; }
.load-bar.base { background: #94a3b8; } .load-bar.scen { background: #16846e; } .load-bar.scen.over { background: #c0392b; }
.sim-table :deep(td), .sim-table :deep(th) { white-space: nowrap; }
</style>
