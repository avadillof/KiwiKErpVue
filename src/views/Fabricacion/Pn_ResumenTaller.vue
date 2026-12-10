<template>
  <section class="tsum">
    <header>
      <div>
        <b><i class="pi pi-chart-pie" /> Resumen del taller</b>
        <small>Estado de la cola, ocupación prevista de las máquinas y órdenes con retraso</small>
      </div>
      <div class="tsum-tools">
        <Button icon="pi pi-refresh" text rounded title="Recalcular" :loading="loading" @click="load()" />
        <Button :icon="expanded ? 'pi pi-chevron-up' : 'pi pi-chevron-down'" text rounded @click="toggle()" />
      </div>
    </header>
    <div v-if="expanded" class="tsum-body">
      <div class="tsum-kpis">
        <article v-for="k in kpis" :key="k.label">
          <span :class="['tsum-icon', k.kind]"><i :class="k.icon" /></span>
          <div><small>{{ k.label }}</small><strong>{{ k.value }}</strong><em>{{ k.detail }}</em></div>
        </article>
      </div>
      <div v-if="error" class="tsum-error"><i class="pi pi-exclamation-triangle" /> {{ error }}</div>
      <div class="tsum-grid">
        <div class="tsum-card">
          <h3>Estado de la cola</h3>
          <p v-if="!queueTotal" class="tsum-none">No hay órdenes de trabajo abiertas.</p>
          <Chart v-else type="doughnut" :data="queueData" :options="queueOptions" />
        </div>
        <div class="tsum-card">
          <h3>Ocupación prevista por máquina</h3>
          <p v-if="!stats || !stats.loads.length" class="tsum-none">{{ loading ? "Calculando…" : "No hay máquinas activas." }}</p>
          <Chart v-else type="bar" :data="loadData" :options="loadOptions" />
        </div>
        <div class="tsum-card tsum-ranking">
          <h3><i class="pi pi-flag-fill" /> OF más retrasadas</h3>
          <p v-if="!stats || !stats.lateOrders.length" class="tsum-none">{{ loading ? "Calculando…" : "Ninguna OF acabaría después de su objetivo." }}</p>
          <div v-for="(o, i) in lateTop" :key="o.orderCode">
            <span>{{ i + 1 }}</span>
            <section><b>{{ o.orderCode }}</b><small>{{ o.productCode }}<template v-if="o.targetDate"> · objetivo {{ date(o.targetDate) }}</template></small></section>
            <strong>{{ o.lateDays }} d</strong>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import Button from "primevue/button";
import Chart from "primevue/chart";
import { ordGet, ordMessage } from "@/services/Fabricacion/ordersApi";
import type { WorkOrderSummary } from "@/services/Fabricacion/ordersApi";
import { sequencerSummary } from "@/services/Fabricacion/sequencerSummary";
import type { SeqData } from "@/services/Fabricacion/sequencerSummary";

const props = defineProps<{ summary: WorkOrderSummary }>();

const KEY = "kiwik.board.summary.expanded";
const readExpanded = (): boolean => {
  try {
    return localStorage.getItem(KEY) !== "0";
  } catch {
    return true;
  }
};
const expanded = ref(readExpanded());
function toggle() {
  expanded.value = !expanded.value;
  try {
    localStorage.setItem(KEY, expanded.value ? "1" : "0");
  } catch {
    /* sin almacenamiento: no se recuerda */
  }
}

const data = ref<SeqData | null>(null);
const loading = ref(false);
const error = ref("");
async function load() {
  loading.value = true;
  error.value = "";
  try {
    data.value = await ordGet<SeqData>("/WebGetManufacturingMonitor", { days: 7 });
  } catch (e) {
    error.value = ordMessage(e);
  } finally {
    loading.value = false;
  }
}
onMounted(() => void load());
// La cola se recarga con cada búsqueda o filtro; el plan sólo cambia cuando cambian los totales de la cola.
let timer: ReturnType<typeof setTimeout> | undefined;
watch(() => [props.summary.total, props.summary.ready, props.summary.inProgress, props.summary.blocked, props.summary.atRisk], () => {
  clearTimeout(timer);
  timer = setTimeout(() => void load(), 800);
});

const stats = computed(() => (data.value ? sequencerSummary(data.value) : null));
const lateTop = computed(() => (stats.value ? stats.value.lateOrders.slice(0, 5) : []));
const date = (iso: string) => iso.substring(0, 10).split("-").reverse().join("/");
const dateTime = (iso: string) => `${iso.substring(8, 10)}/${iso.substring(5, 7)} ${iso.substring(11, 16)}`;

const queueTotal = computed(() => props.summary.ready + props.summary.inProgress + props.summary.blocked);
const kpis = computed(() => {
  const s = stats.value;
  const late = s ? s.lateOrders.length : 0;
  return [
    { label: "En riesgo", value: String(props.summary.atRisk), detail: "Pueden llegar tarde", icon: "pi pi-exclamation-triangle", kind: props.summary.atRisk ? "alert" : "ok" },
    { label: "Ocupación media", value: s?.averagePercent == null ? "—" : `${s.averagePercent} %`, detail: "De las horas con operarios", icon: "pi pi-gauge", kind: "load" },
    { label: "OF con retraso", value: s ? String(late) : "—", detail: late && s ? `Hasta ${s.lateOrders[0].lateDays} d tarde` : "Todas a tiempo", icon: "pi pi-flag", kind: late ? "alert" : "ok" },
    { label: "Sin máquina", value: s ? String(s.unassigned) : "—", detail: s && s.withoutTimes ? `${s.withoutTimes} sin tiempos` : "Todas colocadas", icon: "pi pi-exclamation-circle", kind: s && s.unassigned ? "alert" : "ok" },
    { label: "Fin previsto del plan", value: s?.planEnd ? dateTime(s.planEnd) : "—", detail: "Última fase planificada", icon: "pi pi-calendar", kind: "end" },
  ];
});

const queueData = computed(() => ({
  labels: ["Listas", "En curso", "Bloqueadas"],
  datasets: [{ data: [props.summary.ready, props.summary.inProgress, props.summary.blocked], backgroundColor: ["#a8c93a", "#6aa6d8", "#f0c36d"], borderWidth: 0 }],
}));
const queueOptions = { responsive: true, maintainAspectRatio: false, cutout: "62%", plugins: { legend: { position: "bottom" as const } } };

const colorOf = (percent: number | null) => (percent == null ? "#c4cad3" : percent >= 90 ? "#e58b8b" : percent >= 70 ? "#f0c36d" : "#a8c93a");
const loadData = computed(() => {
  const loads = stats.value?.loads ?? [];
  return {
    labels: loads.map((l) => l.label),
    datasets: [{ label: "Ocupación %", data: loads.map((l) => l.percent ?? 0), backgroundColor: loads.map((l) => colorOf(l.percent)), borderRadius: 4 }],
  };
});
const loadOptions = {
  responsive: true,
  maintainAspectRatio: false,
  plugins: { legend: { display: false } },
  scales: { x: { grid: { display: false } }, y: { beginAtZero: true, max: 100, ticks: { callback: (v: number | string) => `${v} %` } } },
};
</script>

<style scoped>
.tsum { margin: 14px 0 0; overflow: hidden; border: 1px solid #dfe4ea; border-radius: 14px; background: #fff; }
.tsum > header { display: flex; align-items: center; justify-content: space-between; padding: 12px 16px; border-bottom: 1px solid #e8ecf0; }
.tsum > header small { display: block; color: #7d8797; }
.tsum > header i.pi-chart-pie { color: var(--pink, #c0507a); }
.tsum-tools { display: flex; gap: 0.1rem; }
.tsum-body { padding: 14px 16px 16px; }
.tsum-error { margin: 0.6rem 0; padding: 0.5rem 0.7rem; border-radius: 6px; background: #fdeaea; color: #b03030; font-size: 0.82rem; }
.tsum-none { padding: 0.4rem 0; color: #8a93a2; font-size: 0.82rem; }
.tsum-kpis { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 0.7rem; }
.tsum-kpis article { display: flex; align-items: center; gap: 0.7rem; min-width: 0; padding: 0.75rem; border: 1px solid #e5ecd0; border-radius: 9px; background: #fafcf5; }
.tsum-icon { display: grid; width: 35px; height: 35px; flex: 0 0 35px; place-items: center; border-radius: 9px; }
.tsum-icon.load { background: #e8f3ff; color: #2875b6; }
.tsum-icon.alert { background: #fdeaea; color: #c33f3f; }
.tsum-icon.ok { background: #e7f5f1; color: #16846e; }
.tsum-icon.end { background: #eaf2d2; color: #648506; }
.tsum-kpis small, .tsum-kpis strong, .tsum-kpis em { display: block; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.tsum-kpis strong { margin: 0.12rem 0; font-size: 1.1rem; }
.tsum-kpis em { color: #899184; font-size: 0.68rem; font-style: normal; }
.tsum-grid { display: grid; grid-template-columns: 1fr 1.6fr 1fr; gap: 0.8rem; margin-top: 0.8rem; }
.tsum-card { height: 270px; padding: 0.9rem; border: 1px solid #e5ecd0; border-radius: 9px; overflow: auto; }
.tsum-card h3 { margin: 0 0 0.6rem; font-size: 0.88rem; }
.tsum-card > .p-chart { height: 215px; }
.tsum-ranking > div { display: flex; align-items: center; gap: 0.6rem; padding: 0.5rem 0; border-bottom: 1px solid #edf2df; }
.tsum-ranking > div > span { display: grid; width: 24px; height: 24px; place-items: center; border-radius: 50%; background: #fdeaea; color: #c33f3f; }
.tsum-ranking section { min-width: 0; flex: 1; }
.tsum-ranking section b, .tsum-ranking section small { display: block; }
.tsum-ranking section small { color: #7d8797; font-size: 0.73rem; }
@media (max-width: 1100px) {
  .tsum-kpis { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .tsum-grid { grid-template-columns: 1fr; }
}
@media (max-width: 640px) { .tsum-kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
</style>
