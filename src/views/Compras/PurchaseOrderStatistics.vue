<template>
    <section class="order-stats-card">
        <div class="stats-header"><div><h6><i class="pi pi-chart-line"></i> Resumen operativo de pedidos a proveedor</h6><span>Indicadores de ejecución del año seleccionado</span></div><div class="flex align-items-center gap-2"><Select v-model="year" :options="years" class="statistics-year" /><Button :icon="expanded ? 'pi pi-chevron-up' : 'pi pi-chevron-down'" text rounded @click="expanded = !expanded" /></div></div>
        <div v-if="expanded" class="stats-body">
            <div v-if="loading" class="stats-loading"><i class="pi pi-spin pi-spinner"></i> Cargando indicadores...</div>
            <Message v-else-if="failed" severity="error" class="m-3">No se pudieron cargar los indicadores. <Button label="Reintentar" text size="small" @click="load" /></Message>
            <template v-else>
                <div class="kpi-grid">
                    <div class="kpi-card"><span class="kpi-icon total"><i class="pi pi-shopping-cart"></i></span><div><small>Pedidos creados</small><strong>{{ stats.totalCount }}</strong><em>{{ money(stats.totalAmount) }}</em></div></div>
                    <div class="kpi-card"><span class="kpi-icon draft"><i class="pi pi-clock"></i></span><div><small>Pendientes de confirmar</small><strong>{{ stats.draftCount }}</strong><em>{{ money(stats.draftAmount) }}</em></div></div>
                    <div class="kpi-card"><span class="kpi-icon delivery"><i class="pi pi-truck"></i></span><div><small>Pendientes de recepción</small><strong>{{ stats.receiptPendingLines }} líneas</strong><em>{{ quantity(stats.receiptPendingQuantity) }} uds. pendientes</em></div></div>
                    <div class="kpi-card"><span class="kpi-icon invoice"><i class="pi pi-ban"></i></span><div><small>Pedidos anulados</small><strong>{{ stats.cancelledCount }}</strong><em>{{ money(stats.cancelledAmount) }}</em></div></div>
                    <div class="kpi-card"><span class="kpi-icon completed"><i class="pi pi-check-circle"></i></span><div><small>Pedidos completados</small><strong>{{ stats.completedOrders }}</strong><em>{{ money(stats.completedAmount) }}</em></div></div>
                </div>
                <div class="comparison-line"><i :class="stats.yearOverYearRate === null || stats.yearOverYearRate >= 0 ? 'pi pi-chart-line' : 'pi pi-arrow-down'"></i><span>Comparativa {{ year - 1 }}:</span><b>{{ money(stats.previousYearAmount) }}</b><em :class="{ negative: stats.yearOverYearRate !== null && stats.yearOverYearRate < 0 }">{{ stats.yearOverYearRate === null ? 'Sin histórico comparable' : `${stats.yearOverYearRate >= 0 ? '+' : ''}${stats.yearOverYearRate} %` }}</em></div>
                <div class="charts-grid"><div class="chart-card"><h6>Evolución mensual</h6><div class="chart-box"><Chart type="bar" :data="monthlyChartData" :options="monthlyChartOptions" /></div></div><div class="chart-card"><h6>Situación de las líneas</h6><div class="chart-box donut"><Chart type="doughnut" :data="flowChartData" :options="flowChartOptions" /></div></div></div>
                <div class="top-customers-card"><h6><i class="pi pi-trophy"></i> Top 5 proveedores por importe de pedidos</h6><div v-if="!stats.topSuppliers.length" class="empty-ranking">No hay pedidos registrados en {{ year }}.</div><div v-else v-for="(supplier, index) in stats.topSuppliers" :key="`${supplier.code}-${index}`" class="ranking-row"><span class="ranking-position">{{ index + 1 }}</span><div class="ranking-customer"><b>{{ supplier.name }}</b><small>{{ supplier.code || 'Sin código' }} · {{ supplier.count }} pedido{{ supplier.count === 1 ? '' : 's' }}</small></div><strong>{{ money(supplier.amount) }}</strong></div></div>
            </template>
        </div>
    </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import axios from 'axios';
import { backendUrl } from '@/services/backendUrl';
import { useAuthStore } from '@/stores/authStore';
import Button from 'primevue/button';
import Chart from 'primevue/chart';
import Message from 'primevue/message';
import Select from 'primevue/select';

/** Resumen operativo de pedidos a proveedor, equivalente al de Pedidos de venta. Se recarga con refresh() al guardar, confirmar o anular. */
const auth = useAuthStore();
const currentYear = new Date().getFullYear();
const years = Array.from({ length: 6 }, (_, i) => currentYear - i);
const year = ref(currentYear);
const expanded = ref(true); const loading = ref(false); const failed = ref(false);
const emptyStats = () => ({ totalCount: 0, totalAmount: 0, draftCount: 0, draftAmount: 0, receiptPendingLines: 0, receiptPendingQuantity: 0, cancelledCount: 0, cancelledAmount: 0, completedOrders: 0, completedAmount: 0,
  previousYearAmount: 0, yearOverYearRate: null as number | null, months: ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'], monthlyTotal: [] as number[], monthlyCompleted: [] as number[],
  flowCounts: {} as Record<string, number>, topSuppliers: [] as Array<{ code: string; name: string; count: number; amount: number }> });
const stats = ref(emptyStats());
const money = (value: any) => new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' }).format(Number(value) || 0);
const quantity = (value: any) => new Intl.NumberFormat('de-DE', { maximumFractionDigits: 3 }).format(Number(value) || 0);
let version = 0;
const load = async () => {
  const mine = ++version;
  loading.value = true; failed.value = false;
  try {
    const { data } = await axios.get(backendUrl('/WebGetPurchasesOrderStatistics'), { ...auth.portalRequestConfig(), params: { year: year.value } });
    if (mine === version) stats.value = { ...emptyStats(), ...data };
  } catch { if (mine === version) { failed.value = true; stats.value = emptyStats(); } } finally { if (mine === version) loading.value = false; }
};
watch(year, load);
const monthlyChartData = computed(() => ({ labels: stats.value.months, datasets: [{ label: 'Pedidos creados', data: stats.value.monthlyTotal, backgroundColor: '#d9ef9c', borderColor: '#b1d70e', borderWidth: 1, borderRadius: 4 }, { label: 'Pedidos completados', data: stats.value.monthlyCompleted, backgroundColor: '#5aa2de', borderColor: '#2875b6', borderWidth: 1, borderRadius: 4 }] }));
const flowChartData = computed(() => ({ labels: Object.keys(stats.value.flowCounts), datasets: [{ data: Object.values(stats.value.flowCounts), backgroundColor: ['#dcebfa', '#e4f5dd'], borderColor: ['#2875b6', '#569419'], borderWidth: 2 }] }));
const monthlyChartOptions = { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'top', labels: { boxWidth: 11, usePointStyle: true } } }, scales: { x: { grid: { display: false } }, y: { beginAtZero: true, ticks: { callback: (value: number) => new Intl.NumberFormat('de-DE', { notation: 'compact', maximumFractionDigits: 1 }).format(value) } } } };
const flowChartOptions = { responsive: true, maintainAspectRatio: false, cutout: '62%', plugins: { legend: { position: 'bottom', labels: { boxWidth: 11, padding: 14 } } } };
void load();
defineExpose({ refresh: load });
</script>

<style scoped>
.order-stats-card { margin:1.25rem 0 100px; background:#fff; border:1px solid #e5e7eb; border-radius:12px; overflow:hidden; box-shadow:0 1px 3px rgba(0,0,0,.04); }.stats-header { min-height:66px; display:flex; justify-content:space-between; align-items:center; padding:.85rem 1.1rem; border-bottom:1px solid #edf0e7; }.stats-header h6 { margin:0; font-size:1rem; color:#354000; }.stats-header h6 i { color:#84a800; margin-right:.45rem; }.stats-header span { display:block; margin-top:.25rem; font-size:.78rem; color:var(--text-color-secondary); }.statistics-year { width:105px; }.stats-body { padding:1rem 1.1rem 1.2rem; }.stats-loading { height:260px; display:flex; align-items:center; justify-content:center; color:var(--text-color-secondary); gap:.6rem; }.kpi-grid { display:grid; grid-template-columns:repeat(5,minmax(0,1fr)); gap:.85rem; }.kpi-card { min-width:0; display:flex; gap:.75rem; align-items:center; padding:.9rem; border:1px solid #edf0e7; border-radius:10px; background:linear-gradient(135deg,#fff,#fbfdf5); }.kpi-icon { width:38px; height:38px; flex:0 0 38px; display:grid; place-items:center; border-radius:10px; }.kpi-icon.total { background:#eef6d5; color:#6f9410; }.kpi-icon.draft { background:#fff5d8; color:#d19315; }.kpi-icon.delivery { background:#e8f3ff; color:#2875b6; }.kpi-icon.invoice { background:#f5ebfb; color:#9253b5; }.kpi-icon.completed { background:#e4f5dd; color:#569419; }.kpi-card small,.kpi-card em { display:block; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }.kpi-card small { color:var(--text-color-secondary); font-size:.75rem; }.kpi-card strong { display:block; color:#30352b; font-size:1.04rem; margin:.1rem 0; }.kpi-card em { color:#74806a; font-size:.72rem; font-style:normal; }.comparison-line { display:flex; align-items:center; gap:.45rem; padding:.85rem 0 .1rem; color:#617052; font-size:.82rem; }.comparison-line i { color:#6f9410; }.comparison-line b { color:#354000; }.comparison-line em { color:#579419; font-style:normal; font-weight:700; }.comparison-line em.negative { color:#d13d3d; }.charts-grid { display:grid; grid-template-columns:minmax(0,2fr) minmax(280px,1fr); gap:1rem; margin-top:.85rem; }.chart-card,.top-customers-card { border:1px solid #edf0e7; border-radius:10px; padding:.85rem 1rem; }.chart-card h6,.top-customers-card h6 { margin:0 0 .65rem; color:#455238; font-size:.88rem; }.chart-box { height:250px; }.chart-box.donut { max-width:350px; margin:auto; }.top-customers-card { margin-top:1rem; border-color:#dceab9; border-top:3px solid #84cc16; }.top-customers-card h6 i { color:#76ad16; margin-right:.4rem; }.ranking-row { display:flex; align-items:center; gap:.65rem; padding:.55rem 0; border-top:1px solid #eff2e8; }.ranking-position { width:22px; height:22px; flex:0 0 22px; display:grid; place-items:center; background:#eef6d5; border-radius:50%; color:#63880d; font-size:.72rem; font-weight:bold; }.ranking-customer { min-width:0; flex:1; }.ranking-customer b,.ranking-customer small { display:block; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }.ranking-customer b { color:#3e4638; font-size:.8rem; }.ranking-customer small,.empty-ranking { color:var(--text-color-secondary); font-size:.71rem; margin-top:.12rem; }.ranking-row strong { color:#354000; font-size:.82rem; white-space:nowrap; }.empty-ranking { padding:.7rem 0; }
@media (max-width:1100px) { .kpi-grid { grid-template-columns:repeat(3,minmax(0,1fr)); } }
@media (max-width:900px) { .kpi-grid { grid-template-columns:repeat(2,minmax(0,1fr)); }.charts-grid { grid-template-columns:1fr; } }
.stats-header span { font-size:.88rem; }.kpi-card small { font-size:.84rem; }.kpi-card em { font-size:.8rem; }.comparison-line { font-size:.92rem; }.chart-card h6,.top-customers-card h6 { font-size:.96rem; }.ranking-customer b { font-size:.9rem; }.ranking-customer small,.empty-ranking { font-size:.82rem; }.ranking-row strong { font-size:.9rem; }
</style>
