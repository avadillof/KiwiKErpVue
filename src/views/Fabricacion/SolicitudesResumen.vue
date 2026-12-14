<template>
  <section class="req-stats" aria-label="Resumen de solicitudes">
    <div class="stats-header">
      <div>
        <h6><i class="pi pi-chart-line" aria-hidden="true"></i> Resumen de solicitudes</h6>
        <span>Lo que está abierto y cómo se tramita en el año elegido</span>
      </div>
      <div class="stats-tools">
        <Select v-model="year" :options="years" class="year-select" aria-label="Año" @change="load" />
        <Button :icon="expanded ? 'pi pi-chevron-up' : 'pi pi-chevron-down'" text rounded :aria-expanded="expanded" :title="expanded ? 'Ocultar resumen' : 'Mostrar resumen'" @click="toggle" />
      </div>
    </div>
    <div v-if="expanded" class="stats-body">
      <div v-if="loading" class="stats-loading"><i class="pi pi-spin pi-spinner" aria-hidden="true"></i> Cargando indicadores...</div>
      <p v-else-if="error" class="stats-error">{{ error }}</p>
      <template v-else-if="data">
        <div class="kpi-grid">
          <button type="button" class="kpi pending" @click="emit('filter', 'PENDING')">
            <span class="kpi-icon"><i class="pi pi-clock" aria-hidden="true"></i></span>
            <span><small>Por decidir</small><strong>{{ data.pending }}</strong><em>{{ oldest }}</em></span>
          </button>
          <button type="button" class="kpi approved" @click="emit('filter', 'APPROVED')">
            <span class="kpi-icon"><i class="pi pi-check-circle" aria-hidden="true"></i></span>
            <span><small>Aprobadas sin orden</small><strong>{{ data.approved }}</strong><em>{{ data.approved ? "Pendientes de convertir en OF" : "Nada atascado" }}</em></span>
          </button>
          <div class="kpi late" :class="{ ok: !data.overdue }">
            <span class="kpi-icon"><i class="pi pi-exclamation-triangle" aria-hidden="true"></i></span>
            <span><small>Necesidad vencida</small><strong>{{ data.overdue }}</strong><em>{{ data.overdue ? "Abiertas con fecha ya pasada" : "Ninguna vencida" }}</em></span>
          </div>
          <div class="kpi soon">
            <span class="kpi-icon"><i class="pi pi-calendar" aria-hidden="true"></i></span>
            <span><small>Se necesitan en 7 días</small><strong>{{ data.dueSoon }}</strong><em>{{ formatQuantity(data.openQuantity) }} uds abiertas en total</em></span>
          </div>
          <div class="kpi time">
            <span class="kpi-icon"><i class="pi pi-stopwatch" aria-hidden="true"></i></span>
            <span><small>Tiempo hasta crear la OF</small><strong>{{ avg }}</strong><em>{{ data.yearConverted }} de {{ data.yearTotal }} convertidas en {{ data.year }}</em></span>
          </div>
        </div>
        <div class="charts-grid">
          <div class="chart-card">
            <h6>Evolución mensual</h6>
            <div class="chart-box"><Chart type="bar" :data="monthly" :options="barOptions" /></div>
          </div>
          <div class="chart-card">
            <h6>Origen de las solicitudes</h6>
            <div v-if="!Object.keys(data.bySource).length" class="empty">Sin solicitudes en {{ data.year }}.</div>
            <div v-else class="chart-box donut"><Chart type="doughnut" :data="origin" :options="donutOptions" /></div>
          </div>
        </div>
        <div class="tops">
          <div class="top-card">
            <h6><i class="pi pi-box" aria-hidden="true"></i> Artículos más solicitados</h6>
            <p v-if="!data.topProducts.length" class="empty">Sin datos en {{ data.year }}.</p>
            <ol v-else>
              <li v-for="p in data.topProducts" :key="p.code"><span class="name"><b>{{ p.code }}</b><small>{{ p.description }}</small></span><span class="val">{{ formatQuantity(p.quantity) }} uds<small>{{ p.requests }} solicitudes</small></span></li>
            </ol>
          </div>
          <div class="top-card">
            <h6><i class="pi pi-users" aria-hidden="true"></i> Clientes que más originan fabricación</h6>
            <p v-if="!data.topCustomers.length" class="empty">Sin solicitudes vinculadas a pedidos en {{ data.year }}.</p>
            <ol v-else>
              <li v-for="c in data.topCustomers" :key="c.name"><span class="name"><b>{{ c.name }}</b></span><span class="val">{{ formatQuantity(c.quantity) }} uds<small>{{ c.requests }} solicitudes</small></span></li>
            </ol>
          </div>
        </div>
      </template>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import Button from "primevue/button";
import Chart from "primevue/chart";
import Select from "primevue/select";
import { formatQuantity, ordGet, ordMessage } from "@/services/Fabricacion/ordersApi";
import { REQUEST_SOURCE_LABELS } from "@/services/Fabricacion/requestsApi";

interface Stats {
  year: number; pending: number; approved: number; overdue: number; dueSoon: number; openQuantity: number
  oldestPendingDays: number | null; avgMinutesToConvert: number | null
  monthlyCreated: number[]; monthlyConverted: number[]; yearTotal: number; yearConverted: number
  bySource: Record<string, number>
  topProducts: { code: string; description: string; requests: number; quantity: number }[]
  topCustomers: { name: string; requests: number; quantity: number }[]
}

const emit = defineEmits<{ filter: [status: string]; }>();
const nowYear = new Date().getFullYear();
const years = [nowYear, nowYear - 1, nowYear - 2];
const year = ref(nowYear);
const expanded = ref(true);
const loading = ref(false);
const error = ref("");
const data = ref<Stats | null>(null);

async function load() {
  loading.value = true;
  error.value = "";
  try {
    data.value = await ordGet<Stats>("/WebGetManufacturingRequestStatistics", { year: year.value });
  } catch (e) {
    error.value = ordMessage(e);
  } finally {
    loading.value = false;
  }
}
const toggle = () => {
  expanded.value = !expanded.value;
  if (expanded.value && !data.value) void load();
};
defineExpose({ load });
onMounted(load);

const oldest = computed(() => {
  const d = data.value?.oldestPendingDays;
  if (!data.value?.pending) return "Nada por decidir";
  return d == null ? "" : d === 0 ? "La más antigua es de hoy" : "La más antigua lleva " + d + (d === 1 ? " día" : " días");
});
const avg = computed(() => {
  const m = data.value?.avgMinutesToConvert;
  if (m == null) return "—";
  if (m < 90) return m + " min";
  if (m < 60 * 36) return Math.round(m / 60) + " h";
  return Math.round(m / 1440) + " días";
});
const monthly = computed(() => ({
  labels: ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"],
  datasets: [
    { label: "Solicitadas", data: data.value?.monthlyCreated ?? [], backgroundColor: "#d9ef9c", borderColor: "#b1d70e", borderWidth: 1, borderRadius: 4 },
    { label: "Convertidas en OF", data: data.value?.monthlyConverted ?? [], backgroundColor: "#bbf7d0", borderColor: "#16a34a", borderWidth: 1, borderRadius: 4 },
  ],
}));
const origin = computed(() => ({
  labels: Object.keys(data.value?.bySource ?? {}).map((k) => REQUEST_SOURCE_LABELS[k] ?? k),
  datasets: [{ data: Object.values(data.value?.bySource ?? {}), backgroundColor: ["#dcebfa", "#f2e6f8", "#e4f5dd", "#fef3c7"], borderColor: ["#2875b6", "#9253b5", "#569419", "#d97706"], borderWidth: 2 }],
}));
const barOptions = {
  responsive: true, maintainAspectRatio: false,
  plugins: { legend: { position: "top" as const, labels: { boxWidth: 11, usePointStyle: true } } },
  scales: { x: { grid: { display: false } }, y: { beginAtZero: true, ticks: { precision: 0 } } },
};
const donutOptions = { responsive: true, maintainAspectRatio: false, cutout: "62%", plugins: { legend: { position: "bottom" as const, labels: { boxWidth: 11, padding: 14 } } } };
</script>

<style scoped>
.req-stats { margin-top: 14px; border: 1px solid #dde4d1; border-radius: 14px; background: #fff; box-shadow: 0 5px 18px rgba(31, 41, 55, 0.055); }
.stats-header { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 12px 17px; }
.stats-header h6 { margin: 0; display: flex; align-items: center; gap: 8px; font-size: 1rem; color: #344054; }
.stats-header h6 i { color: #7a9a1a; }
.stats-header span { color: #8a93a2; font-size: 0.82rem; }
.stats-tools { display: flex; align-items: center; gap: 6px; }
.year-select { width: 100px; }
.stats-body { display: grid; gap: 14px; padding: 4px 17px 17px; border-top: 1px solid #eef1e6; }
.stats-loading, .stats-error, .empty { color: #8a93a2; padding: 10px 0; margin: 0; }
.stats-error { color: #b42318; }
.kpi-grid { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 10px; margin-top: 12px; }
.kpi { --tone: #94a3b8; --tint: #f1f5f9; display: flex; align-items: center; gap: 12px; padding: 11px 13px; border: 1px solid #e3e8d2; border-left: 4px solid var(--tone); border-radius: 11px; background: #fff; color: inherit; font: inherit; text-align: left; }
button.kpi { cursor: pointer; }
button.kpi:hover { box-shadow: 0 4px 12px rgba(31, 41, 55, 0.09); }
button.kpi:focus-visible { outline: 2px solid var(--tone); outline-offset: 2px; }
.kpi.pending { --tone: #f59e0b; --tint: #fef3c7; }
.kpi.approved { --tone: #2563eb; --tint: #dbeafe; }
.kpi.late { --tone: #dc2626; --tint: #fee2e2; }
.kpi.late.ok { --tone: #16a34a; --tint: #dcfce7; }
.kpi.soon { --tone: #d97706; --tint: #ffedd5; }
.kpi.time { --tone: #7c3aed; --tint: #ede9fe; }
.kpi-icon { display: grid; width: 36px; height: 36px; flex: 0 0 auto; place-items: center; border-radius: 10px; color: var(--tone); background: var(--tint); }
.kpi small { display: block; color: #596475; font-size: 0.8rem; }
.kpi strong { display: block; font-size: 1.4rem; line-height: 1.15; }
.kpi em { display: block; color: #8a93a2; font-size: 0.78rem; font-style: normal; }
.charts-grid { display: grid; grid-template-columns: 2fr 1fr; gap: 12px; }
.chart-card, .top-card { padding: 12px 14px; border: 1px solid #e8ecf0; border-radius: 11px; }
.chart-card h6, .top-card h6 { margin: 0 0 8px; font-size: 0.92rem; color: #344054; display: flex; align-items: center; gap: 7px; }
.top-card h6 i { color: #7a9a1a; }
.chart-box { height: 220px; }
.tops { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.top-card ol { margin: 0; padding: 0; list-style: none; display: grid; gap: 6px; }
.top-card li { display: flex; justify-content: space-between; gap: 12px; padding: 6px 0; border-bottom: 1px dashed #e8ecf0; }
.top-card li:last-child { border-bottom: 0; }
.name { display: flex; flex-direction: column; min-width: 0; overflow-wrap: anywhere; }
.name small, .val small { color: #8a93a2; font-size: 0.78rem; }
.val { display: flex; flex-direction: column; align-items: flex-end; flex: 0 0 auto; font-weight: 650; }
@media (max-width: 1100px) { .kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } .charts-grid, .tops { grid-template-columns: 1fr; } }
</style>
