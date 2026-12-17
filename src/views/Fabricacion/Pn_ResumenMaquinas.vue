<template>
  <section class="mqsum">
    <header>
      <div>
        <b><i class="pi pi-chart-bar" /> Resumen de la planta</b>
        <small>Máquinas, centros y operarios autorizados</small>
      </div>
      <Button :icon="expanded ? 'pi pi-chevron-up' : 'pi pi-chevron-down'" text rounded :title="expanded ? 'Ocultar resumen' : 'Mostrar resumen'" @click="toggle()" />
    </header>
    <div v-if="expanded" class="mqsum-body">
      <div v-if="loading && !summary" class="mqsum-skeleton">
        <Skeleton v-for="n in 6" :key="n" height="68px" />
      </div>
      <Message v-else-if="failed" severity="warn" :closable="false">No se pudo cargar el resumen de la planta.</Message>
      <div v-else-if="summary && !summary.total" class="mqsum-empty"><i class="pi pi-cog" /> Aún no hay máquinas. Crea la primera con «Nueva máquina».</div>
      <template v-else-if="summary">
        <div class="mqsum-kpis">
          <article v-for="k in kpis" :key="k.label">
            <span :class="['mqsum-icon', k.kind]"><i :class="k.icon" /></span>
            <div>
              <small>{{ k.label }}</small>
              <strong>{{ k.value }}</strong>
              <em>{{ k.detail }}</em>
            </div>
          </article>
        </div>
        <div class="mqsum-analytics">
          <div class="mqsum-chart">
            <h3>Máquinas por centro de trabajo</h3>
            <Chart type="bar" :data="chartData" :options="chartOptions" />
          </div>
          <div class="mqsum-list">
            <h3><i class="pi pi-user-minus" /> Activas sin operarios elegibles</h3>
            <p v-if="!summary.uncovered.length" class="mqsum-ok"><i class="pi pi-check-circle" /> Todas las máquinas activas tienen quien las maneje.</p>
            <button v-for="m in summary.uncovered" :key="m.pkid" type="button" @click="emit('open-operators', m.pkid)">
              <section>
                <b>{{ m.code }}</b>
                <small>{{ m.name }}</small>
              </section>
              <Tag :value="m.authorized ? `${m.authorized} sin elegibilidad` : 'Sin autorizados'" severity="warn" />
            </button>
            <small v-if="summary.withoutOperators > summary.uncovered.length" class="mqsum-more">y {{ summary.withoutOperators - summary.uncovered.length }} más</small>
          </div>
        </div>
      </template>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import Button from "primevue/button";
import Chart from "primevue/chart";
import Message from "primevue/message";
import Skeleton from "primevue/skeleton";
import Tag from "primevue/tag";
import { mfgGet, type MachineSummary } from "@/services/Fabricacion/machinesApi";

const props = defineProps<{ refreshKey: number }>();
const emit = defineEmits<{ (e: "open-operators", id: number): void }>();

const KEY = "kiwik.machines.summary.expanded";
function readExpanded(): boolean {
  try {
    return localStorage.getItem(KEY) !== "0";
  } catch {
    return true;
  }
}
const expanded = ref(readExpanded());
function toggle() {
  expanded.value = !expanded.value;
  try {
    localStorage.setItem(KEY, expanded.value ? "1" : "0");
  } catch {
    /* sin almacenamiento: no se recuerda */
  }
}

const summary = ref<MachineSummary | null>(null);
const loading = ref(false);
const failed = ref(false);
async function load() {
  loading.value = true;
  try {
    summary.value = await mfgGet<MachineSummary>("/WebGetManufacturingMachineSummary");
    failed.value = false;
  } catch {
    failed.value = true;
  } finally {
    loading.value = false;
  }
}
onMounted(load);
watch(() => props.refreshKey, () => void load());

const kpis = computed(() => {
  const s = summary.value;
  if (!s) return [];
  return [
    { label: "Máquinas", value: String(s.total), detail: "En todos los centros", icon: "pi pi-cog", kind: "items" },
    { label: "Activas", value: String(s.active), detail: "Admiten asignaciones", icon: "pi pi-check-circle", kind: "ok" },
    { label: "Inactivas", value: String(s.inactive), detail: s.inactive ? "No admiten asignaciones" : "Ninguna", icon: "pi pi-eye-slash", kind: "off" },
    { label: "Sin operarios", value: String(s.withoutOperators), detail: s.withoutOperators ? "Activas sin nadie elegible" : "Todas cubiertas", icon: "pi pi-user-minus", kind: s.withoutOperators ? "alert" : "ok" },
    { label: "Operarios", value: String(s.operators), detail: "Autorizados y elegibles", icon: "pi pi-users", kind: "people" },
    { label: "Trabajando", value: String(s.working), detail: "Con una OT en curso", icon: "pi pi-play-circle", kind: "work" },
  ];
});

const chartData = computed(() => {
  const centers = summary.value?.centers ?? [];
  return {
    labels: centers.map((c) => c.center),
    datasets: [
      { label: "Activas", data: centers.map((c) => c.active), backgroundColor: "#a8c93a", borderColor: "#648506", borderWidth: 1, borderRadius: 4 },
      { label: "Inactivas", data: centers.map((c) => c.inactive), backgroundColor: "#c4cad3", borderColor: "#8a93a2", borderWidth: 1, borderRadius: 4 },
    ],
  };
});
const chartOptions = {
  indexAxis: "y" as const,
  responsive: true,
  maintainAspectRatio: false,
  plugins: { legend: { position: "bottom" as const } },
  scales: { x: { stacked: true, beginAtZero: true, ticks: { precision: 0 } }, y: { stacked: true, grid: { display: false } } },
};
</script>

<style scoped>
.mqsum { margin-top: 16px; overflow: hidden; border: 1px solid #dde4d1; border-radius: 14px; background: #fff; box-shadow: 0 5px 18px rgba(31, 41, 55, 0.055); }
.mqsum > header { display: flex; align-items: center; justify-content: space-between; padding: 13px 16px; border-bottom: 1px solid #e8ecf0; }
.mqsum > header small { display: block; color: #7d8797; }
.mqsum > header i { color: #7d9e0b; }
.mqsum-body { padding: 14px 16px 18px; }
.mqsum-skeleton, .mqsum-kpis { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 0.7rem; }
.mqsum-empty { padding: 1.2rem; color: #8a93a2; text-align: center; }
.mqsum-kpis article { display: flex; align-items: center; gap: 0.7rem; min-width: 0; padding: 0.8rem; border: 1px solid #e5ecd0; border-radius: 9px; background: #fafcf5; }
.mqsum-icon { display: grid; width: 35px; height: 35px; flex: 0 0 35px; place-items: center; border-radius: 9px; }
.mqsum-icon.items { background: #e8f3ff; color: #2875b6; }
.mqsum-icon.ok { background: #e7f5f1; color: #16846e; }
.mqsum-icon.off { background: #eef0f3; color: #6b7686; }
.mqsum-icon.alert { background: #fdeaea; color: #c33f3f; }
.mqsum-icon.people { background: #eaf2d2; color: #648506; }
.mqsum-icon.work { background: #fff3d6; color: #a66c00; }
.mqsum-kpis small, .mqsum-kpis strong, .mqsum-kpis em { display: block; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.mqsum-kpis strong { margin: 0.12rem 0; font-size: 1.1rem; }
.mqsum-kpis em { color: #899184; font-size: 0.68rem; font-style: normal; }
.mqsum-analytics { display: grid; grid-template-columns: 1.7fr 1fr; gap: 0.8rem; margin-top: 0.8rem; }
.mqsum-chart, .mqsum-list { height: 285px; padding: 0.9rem; border: 1px solid #e5ecd0; border-radius: 9px; overflow: auto; }
.mqsum-chart h3, .mqsum-list h3 { margin: 0 0 0.6rem; font-size: 0.88rem; }
.mqsum-list h3 i { color: #c33f3f; }
.mqsum-chart > .p-chart { height: 225px; }
.mqsum-list button { display: flex; align-items: center; justify-content: space-between; gap: 0.6rem; width: 100%; padding: 0.55rem 0.3rem; border: 0; border-bottom: 1px solid #edf2df; background: transparent; color: inherit; text-align: left; cursor: pointer; }
.mqsum-list button:hover { background: #f7faf1; }
.mqsum-list section { min-width: 0; }
.mqsum-list section b, .mqsum-list section small { display: block; }
.mqsum-list section small, .mqsum-more { color: #7d8797; font-size: 0.73rem; }
.mqsum-ok { display: flex; align-items: center; gap: 0.5rem; color: #16846e; font-size: 0.85rem; }
@media (max-width: 1100px) {
  .mqsum-skeleton, .mqsum-kpis { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .mqsum-analytics { grid-template-columns: 1fr; }
}
@media (max-width: 640px) {
  .mqsum-skeleton, .mqsum-kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
</style>
