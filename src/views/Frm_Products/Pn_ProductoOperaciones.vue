<template>
  <div class="pop">
    <div v-if="!productId" class="pop-note"><i class="pi pi-info-circle" /> Guarda el artículo para ver sus existencias y su fabricación.</div>
    <template v-else>
      <section v-if="storable" class="pop-block">
        <header><b><i class="pi pi-box" /> Existencias</b><Button v-if="canStock" icon="pi pi-refresh" text rounded size="small" :loading="loadingStock" title="Actualizar" @click="load()" /></header>
        <p v-if="!canStock" class="pop-none"><i class="pi pi-lock" /> Sin permiso para consultar existencias.</p>
        <div v-else-if="stockError" class="pop-error"><i class="pi pi-exclamation-triangle" /> {{ stockError }}</div>
        <p v-else-if="!loadingStock && !stockRows.length" class="pop-none">Este artículo no tiene existencias en ningún almacén.</p>
        <template v-else-if="stockRows.length">
          <div class="pop-kpis">
            <article v-for="k in stockKpis" :key="k.label" :class="k.kind">
              <small>{{ k.label }}</small><strong>{{ k.value }}</strong>
            </article>
          </div>
          <DataTable :value="stockRows" size="small" stripedRows>
            <Column header="Ubicación"><template #body="{ data }"><b>{{ data.locationCode }}</b> <span class="pop-sub">{{ data.warehouseName }}</span></template></Column>
            <Column field="lotCode" header="Lote"><template #body="{ data }">{{ data.lotCode || "—" }}</template></Column>
            <Column header="Físico"><template #body="{ data }">{{ qty(data.physical) }}</template></Column>
            <Column header="Reservado"><template #body="{ data }"><span :class="{ 'pop-warn': Number(data.reserved) > 0 }">{{ qty(data.reserved) }}</span></template></Column>
            <Column header="Disponible"><template #body="{ data }"><b :class="Number(data.available) > 0 ? 'pop-ok' : 'pop-bad'">{{ qty(data.available) }}</b></template></Column>
            <Column v-if="serialTracking" header="Con serie"><template #body="{ data }">{{ qty(data.serializedPhysical) }}</template></Column>
            <Column header=""><template #body="{ data }"><Tag v-if="data.pendingReconciliation" value="Pendiente de conciliar" severity="warn" /></template></Column>
          </DataTable>
        </template>
      </section>

      <section v-if="manufacturable && summary && summary.available" class="pop-block">
        <header><b><i class="pi pi-cog" /> Fabricación</b></header>
        <div class="pop-kpis">
          <article><small>Estrategia</small><strong>{{ strategyLabel }}</strong></article>
          <article :class="summary.bomComponents ? '' : 'is-warn'"><small>Lista de materiales</small><strong>{{ summary.bomComponents ? `${summary.bomComponents} componente(s)` : "Sin lista activa" }}</strong></article>
          <article :class="summary.routeOperations ? '' : 'is-warn'"><small>Ruta de fabricación</small><strong>{{ summary.routeOperations ? `${summary.routeOperations} operación(es)` : "Sin ruta" }}</strong></article>
          <article><small>En fabricación / abiertas</small><strong>{{ qty(summary.openQuantity) }}</strong></article>
        </div>
        <p v-if="!summary.openOrders.length" class="pop-none">No hay órdenes de fabricación abiertas de este artículo.</p>
        <DataTable v-else :value="summary.openOrders" size="small" stripedRows>
          <Column field="code" header="Orden" />
          <Column header="Estado"><template #body="{ data }"><Tag :value="data.status === 'CONFIRMED' ? 'Confirmada' : 'Borrador'" :severity="data.status === 'CONFIRMED' ? 'success' : 'secondary'" /></template></Column>
          <Column header="Cantidad"><template #body="{ data }">{{ qty(data.quantity) }}</template></Column>
          <Column header="Fecha objetivo"><template #body="{ data }">{{ date(data.targetDate) }}</template></Column>
        </DataTable>
      </section>
      <div v-if="summaryError" class="pop-error"><i class="pi pi-exclamation-triangle" /> {{ summaryError }}</div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import axios from "axios";
import Button from "primevue/button";
import Column from "primevue/column";
import DataTable from "primevue/datatable";
import Tag from "primevue/tag";
import { backendUrl } from "@/services/backendUrl";
import { PERM } from "@/services/Frm_Main/permissions";
import { useSecurityStore } from "@/stores/securityStore";

const props = defineProps<{ productId: number | null; storable: boolean; manufacturable: boolean; supplyStrategy?: string }>();

type StockRow = {
  locationCode: string; warehouseName: string; lotCode: string | null; physical: number; reserved: number; available: number;
  serialTracking: boolean; serializedPhysical: number; pendingReconciliation: boolean;
  totalPhysical: number; totalReserved: number; totalAvailable: number; totalSerializedPhysical: number;
};
type OpenOrder = { id: number; code: string; status: string; quantity: number; targetDate: string | null };
type Summary = { available: boolean; supplyStrategy?: string; bomComponents: number; routeOperations: number; openQuantity: number; openOrders: OpenOrder[] };

const security = useSecurityStore();
const canStock = computed(() => security.hasPermission(PERM.WAREHOUSE_VIEW));
const stockRows = ref<StockRow[]>([]);
const summary = ref<Summary | null>(null);
const loadingStock = ref(false);
const stockError = ref("");
const summaryError = ref("");

const qty = (v: unknown) => Number(v || 0).toLocaleString("es-ES", { minimumFractionDigits: 0, maximumFractionDigits: 6 });
const date = (iso: string | null) => (iso ? iso.substring(0, 10).split("-").reverse().join("/") : "—");
const serialTracking = computed(() => stockRows.value.some((r) => r.serialTracking));
const stockKpis = computed(() => {
  const first = stockRows.value[0];
  if (!first) return [];
  const list = [
    { label: "Físico", value: qty(first.totalPhysical), kind: "" },
    { label: "Reservado", value: qty(first.totalReserved), kind: Number(first.totalReserved) > 0 ? "is-warn" : "" },
    { label: "Disponible", value: qty(first.totalAvailable), kind: Number(first.totalAvailable) > 0 ? "is-ok" : "is-bad" },
  ];
  if (serialTracking.value) list.push({ label: "Con número de serie", value: qty(first.totalSerializedPhysical), kind: "" });
  if (stockRows.value.some((r) => r.pendingReconciliation)) list.push({ label: "Pendiente de conciliar", value: "Sí", kind: "is-warn" });
  return list;
});
const STRATEGIES: Record<string, string> = { STANDARD: "Producto estándar", BUY: "Compra directa", MAKE: "Fabricar", SUBCONTRACT: "Fabricación externa", MAKE_OR_BUY: "Fabricar o comprar" };
const strategyLabel = computed(() => STRATEGIES[summary.value?.supplyStrategy ?? props.supplyStrategy ?? ""] ?? (summary.value?.supplyStrategy ?? "—"));

async function load() {
  stockRows.value = [];
  summary.value = null;
  stockError.value = "";
  summaryError.value = "";
  if (!props.productId) return;
  const jobs: Promise<void>[] = [];
  if (props.storable && canStock.value) {
    loadingStock.value = true;
    jobs.push(
      axios
        .get(backendUrl("/WebGetWarehouseStock"), { params: { productId: props.productId, page: 0, size: 100 } })
        .then(({ data }) => { stockRows.value = data?.content ?? []; })
        .catch((e) => { stockError.value = (typeof e?.response?.data === "string" && e.response.data) || "No se pudieron cargar las existencias."; })
        .finally(() => { loadingStock.value = false; }),
    );
  }
  if (props.manufacturable) {
    jobs.push(
      axios
        .get(backendUrl(`/WebGetProductManufacturingSummary/${props.productId}`))
        .then(({ data }) => { summary.value = data; })
        .catch((e) => { summaryError.value = (typeof e?.response?.data === "string" && e.response.data) || "No se pudo cargar el resumen de fabricación."; }),
    );
  }
  await Promise.all(jobs);
}
watch(() => [props.productId, props.storable, props.manufacturable, security.loaded], () => void load(), { immediate: true });
</script>

<style scoped>
.pop { display: flex; flex-direction: column; gap: 1rem; padding: 0.25rem 0; }
.pop-block { border: 1px solid #e5ecd0; border-radius: 10px; padding: 0.9rem 1rem; background: #fff; }
.pop-block > header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 0.6rem; }
.pop-block > header i { color: var(--p-primary-color); margin-right: 0.35rem; }
.pop-kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 0.6rem; margin-bottom: 0.8rem; }
.pop-kpis article { display: flex; flex-direction: column; gap: 0.15rem; padding: 0.6rem 0.8rem; border: 1px solid #e5ecd0; border-radius: 8px; background: #fafcf5; }
.pop-kpis small { color: #7d8797; font-size: 0.75rem; }
.pop-kpis strong { font-size: 1.1rem; }
.pop-kpis .is-ok strong, .pop-ok { color: #16846e; }
.pop-kpis .is-warn strong, .pop-warn { color: #b7791f; }
.pop-kpis .is-bad strong, .pop-bad { color: #c33f3f; }
.pop-sub { color: #7d8797; }
.pop-none, .pop-note { color: #8a93a2; font-size: 0.85rem; }
.pop-error { padding: 0.5rem 0.7rem; border-radius: 6px; background: #fdeaea; color: #b03030; font-size: 0.85rem; }
</style>
