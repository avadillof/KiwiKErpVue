<template>
  <Popover ref="pop" class="origin-pop" @hide="loadedFor = null">
    <div class="origin-card">
      <div class="origin-head">
        <div>
          <strong>{{ title }}</strong>
          <small v-if="orderCode">Orden {{ orderCode }}</small>
        </div>
      </div>
      <div v-if="loading" class="origin-state"><i class="pi pi-spin pi-spinner"></i> Cargando…</div>
      <div v-else-if="error" class="origin-state origin-error"><i class="pi pi-exclamation-triangle"></i> {{ error }}</div>
      <template v-else-if="data">
        <section v-if="data.request" class="origin-block">
          <h4><i class="pi pi-inbox"></i> Solicitud de fabricación</h4>
          <div class="origin-line"><b>{{ data.request.code }}</b><Tag :value="REQUEST_LABELS[data.request.status] ?? data.request.status" severity="secondary" rounded /><span class="muted">{{ PRIORITY_LABELS[data.request.priority] ?? "" }}</span></div>
          <div v-if="data.request.reason" class="origin-note">{{ data.request.reason }}</div>
          <small class="muted">Solicitó {{ data.request.createdBy || "—" }} · {{ date(data.request.createdAt) }}<template v-if="data.request.neededDate"> · para el {{ date(data.request.neededDate) }}</template></small>
        </section>

        <section v-if="data.salesLines.length" class="origin-block">
          <h4><i class="pi pi-shopping-cart"></i> Pedidos de cliente</h4>
          <table class="origin-table">
            <thead><tr><th>Pedido</th><th>Cliente</th><th class="num">Cantidad</th><th>Entrega</th></tr></thead>
            <tbody><tr v-for="l in data.salesLines" :key="l.orderCode + l.productCode"><td><b>{{ l.orderCode }}</b></td><td>{{ l.customer || "—" }}</td><td class="num">{{ formatQuantity(l.quantity) }}</td><td>{{ l.deliveryDate ? date(l.deliveryDate) : "Sin fecha" }}</td></tr></tbody>
          </table>
        </section>

        <section v-if="data.parent" class="origin-block">
          <h4><i class="pi pi-sitemap"></i> Componente de otra orden</h4>
          <div class="origin-line"><b>{{ data.parent.code }}</b><Tag :value="ORDER_STATUS_LABELS[data.parent.status] ?? data.parent.status" severity="secondary" rounded /></div>
          <small class="muted">La orden madre fabrica {{ data.parent.productCode }}<template v-if="data.parent.quantity"> y necesita {{ formatQuantity(data.parent.quantity) }} uds. de esta</template>.</small>
        </section>

        <section v-if="data.children.length" class="origin-block">
          <h4><i class="pi pi-share-alt"></i> Órdenes hijas</h4>
          <div class="origin-chips"><Tag v-for="c in data.children" :key="c.code" :value="`${c.code} · ${ORDER_STATUS_LABELS[c.status] ?? c.status}`" severity="secondary" /></div>
        </section>

        <div v-if="!data.request && !data.salesLines.length && !data.parent" class="origin-empty">
          <i class="pi pi-warehouse"></i> Orden creada para stock, sin pedido ni solicitud asociados.
        </div>
        <footer class="origin-foot"><span>Creada por <b>{{ data.createdBy || "—" }}</b></span><span>{{ date(data.createdAt) }}</span></footer>
      </template>
    </div>
  </Popover>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import Popover from "primevue/popover";
import Tag from "primevue/tag";
import { REQUEST_STATUS_LABELS } from "@/services/Fabricacion/requestsApi";
import { formatQuantity, ordGet, ordMessage, ORDER_ORIGIN_LABELS, ORDER_STATUS_LABELS } from "@/services/Fabricacion/ordersApi";

interface OriginData {
  origin: string; createdBy: string | null; createdAt: string | null; targetDate: string | null;
  request: { code: string; status: string; priority: number; reason: string | null; createdBy: string | null; createdAt: string | null; neededDate: string | null } | null;
  salesLines: { orderCode: string; customer: string; productCode: string; quantity: number; deliveryDate: string | null }[];
  parent: { code: string; status: string; productCode: string; quantity: number | null } | null;
  children: { code: string; status: string }[];
}

const REQUEST_LABELS: Record<string, string> = REQUEST_STATUS_LABELS;
const PRIORITY_LABELS: Record<number, string> = { 1: "Urgente", 2: "Alta", 3: "Normal", 4: "Baja", 5: "Muy baja" };

const pop = ref<any>(null);
const loading = ref(false);
const error = ref("");
const data = ref<OriginData | null>(null);
const orderCode = ref("");
const loadedFor = ref<number | null>(null);
const title = computed(() => ORDER_ORIGIN_LABELS[data.value?.origin ?? ""] ?? "Origen de la orden");
const date = (value?: string | null) => (value ? value.substring(0, 10).split("-").reverse().join("/") : "—");

/** Abre el detalle junto al botón y lo pide al servidor (solo lectura); al volver a abrir la misma orden se pide de nuevo para que esté al día. */
async function toggle(event: Event, order: { pkid: number; code: string }) {
  pop.value?.toggle(event);
  if (loadedFor.value === order.pkid && data.value) return;
  orderCode.value = order.code;
  loading.value = true; error.value = ""; data.value = null;
  try {
    data.value = await ordGet<OriginData>(`/WebGetManufacturingOrderOrigin/${order.pkid}`);
    loadedFor.value = order.pkid;
  } catch (e) {
    error.value = ordMessage(e);
  } finally {
    loading.value = false;
  }
}
defineExpose({ toggle });
</script>

<style scoped>
.origin-card { width: min(440px, 88vw); display: grid; gap: 10px; }
.origin-head { display: flex; justify-content: space-between; align-items: baseline; border-bottom: 1px solid #dfe8c8; padding-bottom: 6px; }
.origin-head strong { font-size: 1.02rem; color: #243044; }
.origin-head small { display: block; color: #6a7a1a; font-weight: 700; }
.origin-state { display: flex; gap: 8px; align-items: center; padding: 10px 0; color: #8a93a2; }
.origin-error { color: #c0392b; }
.origin-block { display: grid; gap: 4px; padding-bottom: 8px; border-bottom: 1px dashed #e6ebd8; }
.origin-block h4 { margin: 0; font-size: 0.82rem; color: #4a566b; display: flex; gap: 6px; align-items: center; }
.origin-block h4 i { color: #7d9c08; }
.origin-line { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
.origin-note { font-size: 0.85rem; color: #3b475c; background: #f6f9ef; border-left: 3px solid #9cc10a; padding: 4px 8px; border-radius: 4px; }
.origin-table { width: 100%; border-collapse: collapse; font-size: 0.84rem; }
.origin-table th { text-align: left; color: #8a93a2; font-weight: 600; padding: 2px 6px; border-bottom: 1px solid #e6ebd8; }
.origin-table td { padding: 3px 6px; }
.origin-table .num { text-align: right; }
.origin-chips { display: flex; gap: 6px; flex-wrap: wrap; }
.origin-empty { display: flex; gap: 8px; align-items: center; color: #4a566b; padding: 4px 0; }
.origin-empty i { color: #7d9c08; }
.origin-foot { display: flex; justify-content: space-between; font-size: 0.8rem; color: #8a93a2; }
.muted { color: #8a93a2; }
</style>
