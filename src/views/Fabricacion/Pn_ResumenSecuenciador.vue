<template>
  <section class="ssum">
    <header>
      <div>
        <b><i class="pi pi-chart-bar" /> Resumen del secuenciador</b>
        <small>Ocupación, retrasos y fin previsto del periodo mostrado</small>
      </div>
      <Button :icon="expanded ? 'pi pi-chevron-up' : 'pi pi-chevron-down'" text rounded @click="toggle()" />
    </header>
    <div v-if="expanded" class="ssum-body">
      <div v-if="!summary" class="ssum-empty">Sin plan todavía.</div>
      <template v-else>
        <div class="ssum-kpis">
          <article v-for="k in kpis" :key="k.label">
            <span :class="['ssum-icon', k.kind]"><i :class="k.icon" /></span>
            <div>
              <small>{{ k.label }}</small>
              <strong>{{ k.value }}</strong>
              <em>{{ k.detail }}</em>
            </div>
          </article>
        </div>
        <div class="ssum-analytics">
          <div class="ssum-chart">
            <h3>Ocupación prevista por máquina</h3>
            <p v-if="!summary.loads.length" class="ssum-none">No hay máquinas activas.</p>
            <Chart v-else type="bar" :data="chartData" :options="chartOptions" />
          </div>
          <div class="ssum-ranking">
            <h3><i class="pi pi-flag-fill" /> OF más retrasadas</h3>
            <p v-if="!summary.lateOrders.length" class="ssum-none">Ninguna OF acabaría después de su objetivo.</p>
            <div v-for="(o, i) in summary.lateOrders.slice(0, 5)" :key="o.orderCode">
              <span>{{ i + 1 }}</span>
              <section>
                <b>{{ o.orderCode }}</b>
                <small>{{ o.productCode }}<template v-if="o.targetDate"> · objetivo {{ date(o.targetDate) }}</template></small>
              </section>
              <strong>{{ o.lateDays }} d</strong>
            </div>
          </div>
        </div>
      </template>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import Button from "primevue/button";
import Chart from "primevue/chart";
import { sequencerSummary, type SeqData } from "@/services/Fabricacion/sequencerSummary";

const props = defineProps<{ data: SeqData | null }>();

const KEY = "kiwik.sequencer.summary.expanded";
const expanded = ref(readExpanded());
function readExpanded(): boolean {
  try {
    return localStorage.getItem(KEY) !== "0";
  } catch {
    return true;
  }
}
function toggle() {
  expanded.value = !expanded.value;
  try {
    localStorage.setItem(KEY, expanded.value ? "1" : "0");
  } catch {
    /* sin almacenamiento: no se recuerda */
  }
}

const summary = computed(() => (props.data ? sequencerSummary(props.data) : null));
const date = (iso: string) => iso.substring(0, 10).split("-").reverse().join("/");
const dateTime = (iso: string) => `${iso.substring(8, 10)}/${iso.substring(5, 7)} ${iso.substring(11, 16)}`;

const kpis = computed(() => {
  const s = summary.value;
  if (!s) return [];
  const late = s.lateOrders.length;
  return [
    { label: "Ocupación media", value: s.averagePercent == null ? "—" : `${s.averagePercent} %`, detail: "De las horas con operarios", icon: "pi pi-gauge", kind: "load" },
    { label: "Más cargada", value: s.busiest ? `${s.busiest.percent} %` : "—", detail: s.busiest ? s.busiest.label : "Sin máquinas con turno", icon: "pi pi-cog", kind: (s.busiest?.percent ?? 0) >= 90 ? "alert" : "busy" },
    { label: "Máquinas sin trabajo", value: String(s.idleMachines), detail: "Sin fases en el periodo", icon: "pi pi-pause-circle", kind: "idle" },
    { label: "OF con retraso", value: String(late), detail: late ? `Hasta ${s.lateOrders[0].lateDays} d tarde` : "Todas a tiempo", icon: "pi pi-flag", kind: late ? "alert" : "ok" },
    { label: "Sin máquina", value: String(s.unassigned), detail: s.withoutTimes ? `${s.withoutTimes} sin tiempos` : "Todas colocadas", icon: "pi pi-exclamation-circle", kind: s.unassigned ? "alert" : "ok" },
    { label: "Fin previsto del plan", value: s.planEnd ? dateTime(s.planEnd) : "—", detail: "Última fase planificada", icon: "pi pi-calendar", kind: "end" },
  ];
});

const colorOf = (percent: number | null) => (percent == null ? "#c4cad3" : percent >= 90 ? "#e58b8b" : percent >= 70 ? "#f0c36d" : "#a8c93a");
const chartData = computed(() => {
  const loads = summary.value?.loads ?? [];
  return {
    labels: loads.map((l) => l.label),
    datasets: [{
      label: "Ocupación %",
      data: loads.map((l) => l.percent ?? 0),
      backgroundColor: loads.map((l) => colorOf(l.percent)),
      borderColor: loads.map((l) => (l.percent == null ? "#8a93a2" : "#648506")),
      borderWidth: 1,
      borderRadius: 4,
    }],
  };
});
const chartOptions = {
  responsive: true,
  maintainAspectRatio: false,
  plugins: { legend: { display: false } },
  scales: { x: { grid: { display: false } }, y: { beginAtZero: true, max: 100, ticks: { callback: (v: number | string) => `${v} %` } } },
};
</script>

<style scoped>
.ssum { margin-top: 14px; overflow: hidden; border: 1px solid #dfe4ea; border-radius: 14px; background: #fff; }
.ssum > header { display: flex; align-items: center; justify-content: space-between; padding: 13px 16px; border-bottom: 1px solid #e8ecf0; }
.ssum > header small { display: block; color: #7d8797; }
.ssum > header i { color: var(--pink, #c0507a); }
.ssum-body { padding: 14px 16px 18px; }
.ssum-empty, .ssum-none { padding: 0.4rem 0; color: #8a93a2; font-size: 0.82rem; }
.ssum-kpis { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 0.7rem; }
.ssum-kpis article { display: flex; align-items: center; gap: 0.7rem; min-width: 0; padding: 0.8rem; border: 1px solid #e5ecd0; border-radius: 9px; background: #fafcf5; }
.ssum-icon { display: grid; width: 35px; height: 35px; flex: 0 0 35px; place-items: center; border-radius: 9px; }
.ssum-icon.load { background: #e8f3ff; color: #2875b6; }
.ssum-icon.busy { background: #fff3d6; color: #a66c00; }
.ssum-icon.idle { background: #eef0f3; color: #6b7686; }
.ssum-icon.alert { background: #fdeaea; color: #c33f3f; }
.ssum-icon.ok { background: #e7f5f1; color: #16846e; }
.ssum-icon.end { background: #eaf2d2; color: #648506; }
.ssum-kpis small, .ssum-kpis strong, .ssum-kpis em { display: block; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ssum-kpis strong { margin: 0.12rem 0; font-size: 1.1rem; }
.ssum-kpis em { color: #899184; font-size: 0.68rem; font-style: normal; }
.ssum-analytics { display: grid; grid-template-columns: 1.7fr 1fr; gap: 0.8rem; margin-top: 0.8rem; }
.ssum-chart, .ssum-ranking { height: 285px; padding: 0.9rem; border: 1px solid #e5ecd0; border-radius: 9px; overflow: auto; }
.ssum-chart h3, .ssum-ranking h3 { margin: 0 0 0.6rem; font-size: 0.88rem; }
.ssum-chart > .p-chart { height: 235px; }
.ssum-ranking > div { display: flex; align-items: center; gap: 0.6rem; padding: 0.55rem 0; border-bottom: 1px solid #edf2df; }
.ssum-ranking > div > span { display: grid; width: 24px; height: 24px; place-items: center; border-radius: 50%; background: #fdeaea; color: #c33f3f; }
.ssum-ranking section { min-width: 0; flex: 1; }
.ssum-ranking section b, .ssum-ranking section small { display: block; }
.ssum-ranking section small { color: #7d8797; font-size: 0.73rem; }
@media (max-width: 1100px) {
  .ssum-kpis { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .ssum-analytics { grid-template-columns: 1fr; }
}
@media (max-width: 640px) {
  .ssum-kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
</style>
