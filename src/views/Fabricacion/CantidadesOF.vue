<template>
  <ul class="oq" aria-label="Cantidades de la orden">
    <li><b>{{ n(order.quantity) }}</b><span>{{ planned }}</span></li>
    <li class="good"><b>{{ n(order.outputQuantity) }}</b><span>{{ outputLabel }}</span></li>
    <li v-if="Number(order.scrappedQuantity)" class="bad" v-tooltip.top="order.scrappedSerials?.join(', ')"><b>{{ n(order.scrappedQuantity) }}</b><span>{{ one(order.scrappedQuantity) ? "desechada" : "desechadas" }}</span></li>
    <li v-if="Number(order.unmadeQuantity)" class="wait"><b>{{ n(order.unmadeQuantity) }}</b><span>sin fabricar</span></li>
    <li v-if="order.status === 'CONFIRMED'" class="wait"><b>{{ n(order.pendingQuantity) }}</b><span>{{ one(order.pendingQuantity) ? "pendiente" : "pendientes" }}</span></li>
  </ul>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { formatQuantity as n, type OrderQuantities } from "@/services/Fabricacion/ordersApi";

/** Lo previsto en una OF y en qué ha quedado: lo que ha entrado, lo desechado y lo que falta. */
const props = defineProps<{ order: OrderQuantities & { quantity: number | string | null; status?: string } }>();
const one = (v: unknown) => Number(v) === 1;
const planned = computed(() => (one(props.order.quantity) ? "planificada" : "planificadas"));
const outputLabel = computed(() => `en almacén${Number(props.order.concededQuantity) ? `, ${n(props.order.concededQuantity)} por concesión` : ""}`);
</script>

<style scoped>
.oq { display: flex; flex-wrap: wrap; gap: 0.4rem; margin: 0; padding: 0; list-style: none; }
.oq li { display: inline-flex; align-items: baseline; gap: 0.35rem; padding: 0.25rem 0.75rem; border-radius: 999px; background: var(--p-surface-100); color: var(--p-surface-700); font-size: 0.85rem; }
.oq b { font-size: 1rem; }
.oq .good { background: var(--p-green-50); color: var(--p-green-800); }
.oq .bad { background: var(--p-red-50); color: var(--p-red-800); }
.oq .wait { background: var(--p-orange-50); color: var(--p-orange-800); }
</style>
