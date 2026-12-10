<template>
  <section class="wsum">
    <header>
      <div>
        <b><i class="pi pi-chart-bar" /> Resumen de almacén</b>
        <small>Existencias, reservas, series y actividad del año seleccionado</small>
      </div>
      <div class="wsum-tools">
        <Select v-model="year" :options="years" />
        <Button icon="pi pi-refresh" text rounded title="Actualizar" :disabled="loading" @click="load()" />
        <Button :icon="expanded ? 'pi pi-chevron-up' : 'pi pi-chevron-down'" text rounded @click="toggle()" />
      </div>
    </header>
    <div v-if="expanded" class="wsum-body">
      <div v-if="loading && !data" class="wsum-loading"><i class="pi pi-spin pi-spinner" /> Cargando indicadores...</div>
      <div v-else-if="error" class="wsum-loading wsum-error"><i class="pi pi-exclamation-triangle" /> {{ error }}</div>
      <template v-else-if="data">
        <div class="wsum-kpis">
          <article v-for="k in kpis" :key="k.label">
            <span :class="['wsum-icon', k.kind]"><i :class="k.icon" /></span>
            <div>
              <small>{{ k.label }}</small>
              <strong>{{ k.value }}</strong>
              <em>{{ k.detail }}</em>
            </div>
          </article>
        </div>
        <div class="wsum-analytics">
          <div class="wsum-chart">
            <h3>Movimientos por mes</h3>
            <Chart type="bar" :data="chartData" :options="chartOptions" />
          </div>
          <div class="wsum-ranking">
            <h3><i class="pi pi-lock" /> Reservas activas por origen</h3>
            <p v-if="!data.topReservations.length">No hay stock reservado.</p>
            <div v-for="(r, i) in data.topReservations" :key="r.name + r.sourceType">
              <span>{{ i + 1 }}</span>
              <section>
                <b>{{ r.name }}</b>
                <small>{{ r.count }} reserva{{ r.count === 1 ? "" : "s" }} · {{ sourceLabel(r.sourceType) }}</small>
              </section>
              <strong>{{ num(r.quantity) }}</strong>
            </div>
          </div>
        </div>
      </template>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import axios from "axios";
import Button from "primevue/button";
import Chart from "primevue/chart";
import Select from "primevue/select";
import { backendUrl } from "@/services/backendUrl";
import { useAuthStore } from "@/stores/authStore";

interface Summary {
  year: number; productsInStock: number; units: number; reservedUnits: number; reservations: number; fullyReservedProducts: number;
  serialsInStock: number; serialsReserved: number; monthMovements: number; entries: number[]; exits: number[]; transfers: number[];
  topReservations: { name: string; sourceType: string; count: number; quantity: number }[];
}

const auth = useAuthStore();
const KEY = "kiwik.warehouse.summary.expanded";
const years = Array.from({ length: 5 }, (_, i) => new Date().getFullYear() - i);
const year = ref(years[0]);
const data = ref<Summary | null>(null);
const loading = ref(false);
const error = ref("");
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
  if (expanded.value && !data.value) void load();
}

const num = (v: number | string) => new Intl.NumberFormat("es-ES", { maximumFractionDigits: 2 }).format(Number(v) || 0);
const SOURCES: Record<string, string> = { SALES_LINE: "pedido de cliente", MANUAL: "manual", SALES: "ventas" };
const sourceLabel = (v: string) => SOURCES[v] ?? v;

const kpis = computed(() => {
  const d = data.value;
  if (!d) return [];
  return [
    { label: "Productos en stock", value: num(d.productsInStock), detail: "Con existencia física", icon: "pi pi-box", kind: "stock" },
    { label: "Unidades físicas", value: num(d.units), detail: "En almacenaje y expedición", icon: "pi pi-database", kind: "units" },
    { label: "Reservado", value: num(d.reservedUnits), detail: `${d.reservations} reserva${d.reservations === 1 ? "" : "s"} activa${d.reservations === 1 ? "" : "s"}`, icon: "pi pi-lock", kind: "reserved" },
    { label: "Sin disponible", value: num(d.fullyReservedProducts), detail: "Todo su stock está reservado", icon: "pi pi-exclamation-triangle", kind: d.fullyReservedProducts ? "alert" : "ok" },
    { label: "Series en stock", value: num(d.serialsInStock), detail: `${num(d.serialsReserved)} reservadas`, icon: "pi pi-qrcode", kind: "serials" },
    { label: "Movimientos del mes", value: num(d.monthMovements), detail: d.year === new Date().getFullYear() ? "Entradas, salidas y traslados" : "Solo el año en curso", icon: "pi pi-arrow-right-arrow-left", kind: "moves" },
  ];
});

const chartData = computed(() => ({
  labels: ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"],
  datasets: [
    { label: "Entradas", data: data.value?.entries ?? [], backgroundColor: "#a8c93a", borderColor: "#648506", borderWidth: 1, borderRadius: 4 },
    { label: "Salidas", data: data.value?.exits ?? [], backgroundColor: "#e9a0b5", borderColor: "#b84a6a", borderWidth: 1, borderRadius: 4 },
    { label: "Traslados", data: data.value?.transfers ?? [], backgroundColor: "#8fbce6", borderColor: "#2875b6", borderWidth: 1, borderRadius: 4 },
  ],
}));
const chartOptions = {
  responsive: true,
  maintainAspectRatio: false,
  plugins: { legend: { display: true, position: "bottom" as const } },
  scales: { x: { grid: { display: false } }, y: { beginAtZero: true, ticks: { precision: 0 } } },
};

async function load() {
  loading.value = true;
  error.value = "";
  try {
    const response = await axios.get(backendUrl("/WebGetWarehouseSummary"), { ...auth.portalRequestConfig(), params: { year: year.value } });
    data.value = response.data as Summary;
  } catch (e: any) {
    data.value = null;
    error.value = typeof e?.response?.data === "string" ? e.response.data : "No se pudo cargar el resumen de almacén.";
  } finally {
    loading.value = false;
  }
}

watch(year, () => void load());
onMounted(() => {
  if (expanded.value) void load();
});
defineExpose({ reload: load });
</script>

<style scoped>
.wsum { margin-top: 14px; overflow: hidden; border: 1px solid #dfe4ea; border-radius: 14px; background: #fff; }
.wsum > header { display: flex; align-items: center; justify-content: space-between; padding: 13px 16px; border-bottom: 1px solid #e8ecf0; }
.wsum > header small { display: block; color: #7d8797; }
.wsum > header i { color: var(--pink, #c0507a); }
.wsum-tools { display: flex; align-items: center; gap: 0.4rem; }
.wsum-tools .p-select { width: 105px; }
.wsum-body { padding: 14px 16px 18px; }
.wsum-loading { min-height: 220px; display: flex; align-items: center; justify-content: center; gap: 0.5rem; }
.wsum-error { color: #b23131; }
.wsum-kpis { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 0.7rem; }
.wsum-kpis article { display: flex; align-items: center; gap: 0.7rem; min-width: 0; padding: 0.8rem; border: 1px solid #e5ecd0; border-radius: 9px; background: #fafcf5; }
.wsum-icon { display: grid; width: 35px; height: 35px; flex: 0 0 35px; place-items: center; border-radius: 9px; }
.wsum-icon.stock { background: #e7f5f1; color: #16846e; }
.wsum-icon.units { background: #e8f3ff; color: #2875b6; }
.wsum-icon.reserved { background: #fff3d6; color: #a66c00; }
.wsum-icon.alert { background: #fdeaea; color: #c33f3f; }
.wsum-icon.ok { background: #e7f5f1; color: #16846e; }
.wsum-icon.serials { background: #f5ebfb; color: #9253b5; }
.wsum-icon.moves { background: #eaf2d2; color: #648506; }
.wsum-kpis small, .wsum-kpis strong, .wsum-kpis em { display: block; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.wsum-kpis strong { margin: 0.12rem 0; font-size: 1.1rem; }
.wsum-kpis em { color: #899184; font-size: 0.68rem; font-style: normal; }
.wsum-analytics { display: grid; grid-template-columns: 1.7fr 1fr; gap: 0.8rem; margin-top: 0.8rem; }
.wsum-chart, .wsum-ranking { height: 285px; padding: 0.9rem; border: 1px solid #e5ecd0; border-radius: 9px; overflow: auto; }
.wsum-chart h3, .wsum-ranking h3 { margin: 0 0 0.6rem; font-size: 0.88rem; }
.wsum-chart > .p-chart { height: 235px; }
.wsum-ranking > div { display: flex; align-items: center; gap: 0.6rem; padding: 0.55rem 0; border-bottom: 1px solid #edf2df; }
.wsum-ranking > div > span { display: grid; width: 24px; height: 24px; place-items: center; border-radius: 50%; background: #eaf2d2; color: var(--pink, #c0507a); }
.wsum-ranking section { min-width: 0; flex: 1; }
.wsum-ranking section b, .wsum-ranking section small { display: block; }
.wsum-ranking section small, .wsum-ranking > p { color: #7d8797; font-size: 0.73rem; }
@media (max-width: 1100px) {
  .wsum-kpis { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .wsum-analytics { grid-template-columns: 1fr; }
}
@media (max-width: 640px) {
  .wsum-kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
</style>
