<template>
  <section class="msum">
    <header>
      <div>
        <b><i class="pi pi-chart-bar" /> Resumen de necesidades</b>
        <small>Carga, urgencia y cobertura del cálculo mostrado</small>
      </div>
      <Button :icon="expanded ? 'pi pi-chevron-up' : 'pi pi-chevron-down'" text rounded @click="toggle()" />
    </header>
    <div v-if="expanded" class="msum-body">
      <div v-if="!result" class="msum-empty">Sin cálculo todavía.</div>
      <template v-else>
        <div class="msum-kpis">
          <article v-for="k in kpis" :key="k.label">
            <span :class="['msum-icon', k.kind]"><i :class="k.icon" /></span>
            <div>
              <small>{{ k.label }}</small>
              <strong>{{ k.value }}</strong>
              <em>{{ k.detail }}</em>
            </div>
          </article>
        </div>
        <div class="msum-analytics">
          <div class="msum-chart">
            <h3>Cantidad a fabricar según fecha límite</h3>
            <Chart type="bar" :data="chartData" :options="chartOptions" />
          </div>
          <div class="msum-ranking">
            <h3><i class="pi pi-trophy" /> Top 5 artículos por cantidad</h3>
            <p v-if="!top.length">No hay necesidades.</p>
            <div v-for="(p, i) in top" :key="p.productId">
              <span>{{ i + 1 }}</span>
              <section>
                <b>{{ p.productCode }}</b>
                <small>{{ p.shortfalls.length }} pedido{{ p.shortfalls.length === 1 ? "" : "s" }}<template v-if="p.late"> · va tarde</template></small>
              </section>
              <strong>{{ formatQuantity(p.quantity) }}</strong>
            </div>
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
import { formatQuantity, ordGet } from "@/services/Fabricacion/ordersApi";
import { mrpBuckets, type MrpResult } from "@/services/Fabricacion/mrpApi";

const props = defineProps<{ result: MrpResult | null }>();

const KEY = "kiwik.mrp.summary.expanded";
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

// Solicitudes ya hechas: no forman parte del cálculo, pero dicen cuánto trabajo está a medias.
const counts = ref<Record<string, number> | null>(null);
async function loadCounts() {
  try {
    counts.value = await ordGet<Record<string, number>>("/WebGetManufacturingRequestCounts");
  } catch {
    counts.value = null;
  }
}
onMounted(loadCounts);
watch(() => props.result, () => void loadCounts());

const proposals = computed(() => props.result?.proposals ?? []);
const top = computed(() => [...proposals.value].sort((a, b) => b.quantity - a.quantity).slice(0, 5));

const kpis = computed(() => {
  const list = proposals.value;
  const late = list.filter((p) => p.late).length;
  const undated = list.filter((p) => !p.late && !p.releaseDate).length;
  const demand = list.reduce((s, p) => s + p.demand, 0);
  const covered = list.reduce((s, p) => s + p.covered, 0);
  const pct = demand > 0 ? Math.round((Math.min(covered, demand) / demand) * 100) : 100;
  const waiting = counts.value ? (counts.value.PENDING ?? 0) + (counts.value.APPROVED ?? 0) : null;
  return [
    { label: "Artículos con necesidad", value: String(list.length), detail: `${list.filter((p) => !p.requestable).length} de fabricación externa`, icon: "pi pi-box", kind: "items" },
    { label: "A fabricar", value: formatQuantity(list.reduce((s, p) => s + p.quantity, 0)), detail: "Unidades en total", icon: "pi pi-cog", kind: "make" },
    { label: "Van tarde", value: String(late), detail: late ? "Ya deberían haberse lanzado" : "Ninguno", icon: "pi pi-exclamation-triangle", kind: late ? "alert" : "ok" },
    { label: "Sin fecha", value: String(undated), detail: "Pedidos sin fecha de entrega", icon: "pi pi-calendar-times", kind: "undated" },
    { label: "Cobertura", value: `${pct} %`, detail: "De la demanda ya cubierta", icon: "pi pi-check-circle", kind: "cover" },
    { label: "Solicitudes en curso", value: waiting == null ? "—" : String(waiting), detail: "Pendientes o aprobadas", icon: "pi pi-inbox", kind: "requests" },
  ];
});

const buckets = computed(() => mrpBuckets(proposals.value, props.result?.today ?? new Date().toISOString().slice(0, 10), props.result?.days ?? 30));
const chartData = computed(() => ({
  labels: buckets.value.map((b) => b.label),
  datasets: [{
    label: "A fabricar",
    data: buckets.value.map((b) => b.quantity),
    backgroundColor: buckets.value.map((b) => (b.kind === "late" ? "#e58b8b" : b.kind === "undated" ? "#c4cad3" : "#a8c93a")),
    borderColor: buckets.value.map((b) => (b.kind === "late" ? "#b23131" : b.kind === "undated" ? "#8a93a2" : "#648506")),
    borderWidth: 1,
    borderRadius: 4,
  }],
}));
const chartOptions = {
  responsive: true,
  maintainAspectRatio: false,
  plugins: { legend: { display: false } },
  scales: { x: { grid: { display: false } }, y: { beginAtZero: true } },
};
</script>

<style scoped>
.msum { margin-top: 14px; overflow: hidden; border: 1px solid #dfe4ea; border-radius: 14px; background: #fff; }
.msum > header { display: flex; align-items: center; justify-content: space-between; padding: 13px 16px; border-bottom: 1px solid #e8ecf0; }
.msum > header small { display: block; color: #7d8797; }
.msum > header i { color: var(--pink, #c0507a); }
.msum-body { padding: 14px 16px 18px; }
.msum-empty { padding: 1.2rem; color: #8a93a2; }
.msum-kpis { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 0.7rem; }
.msum-kpis article { display: flex; align-items: center; gap: 0.7rem; min-width: 0; padding: 0.8rem; border: 1px solid #e5ecd0; border-radius: 9px; background: #fafcf5; }
.msum-icon { display: grid; width: 35px; height: 35px; flex: 0 0 35px; place-items: center; border-radius: 9px; }
.msum-icon.items { background: #e8f3ff; color: #2875b6; }
.msum-icon.make { background: #eaf2d2; color: #648506; }
.msum-icon.alert { background: #fdeaea; color: #c33f3f; }
.msum-icon.ok, .msum-icon.cover { background: #e7f5f1; color: #16846e; }
.msum-icon.undated { background: #eef0f3; color: #6b7686; }
.msum-icon.requests { background: #fff3d6; color: #a66c00; }
.msum-kpis small, .msum-kpis strong, .msum-kpis em { display: block; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.msum-kpis strong { margin: 0.12rem 0; font-size: 1.1rem; }
.msum-kpis em { color: #899184; font-size: 0.68rem; font-style: normal; }
.msum-analytics { display: grid; grid-template-columns: 1.7fr 1fr; gap: 0.8rem; margin-top: 0.8rem; }
.msum-chart, .msum-ranking { height: 285px; padding: 0.9rem; border: 1px solid #e5ecd0; border-radius: 9px; overflow: auto; }
.msum-chart h3, .msum-ranking h3 { margin: 0 0 0.6rem; font-size: 0.88rem; }
.msum-chart > .p-chart { height: 235px; }
.msum-ranking > div { display: flex; align-items: center; gap: 0.6rem; padding: 0.55rem 0; border-bottom: 1px solid #edf2df; }
.msum-ranking > div > span { display: grid; width: 24px; height: 24px; place-items: center; border-radius: 50%; background: #eaf2d2; color: var(--pink, #c0507a); }
.msum-ranking section { min-width: 0; flex: 1; }
.msum-ranking section b, .msum-ranking section small { display: block; }
.msum-ranking section small, .msum-ranking > p { color: #7d8797; font-size: 0.73rem; }
@media (max-width: 1100px) {
  .msum-kpis { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .msum-analytics { grid-template-columns: 1fr; }
}
@media (max-width: 640px) {
  .msum-kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
</style>
