<template>
  <div class="cm">
    <span><b>{{ n(material.consumedQuantity) }}</b> de {{ n(material.totalQuantity) }}</span>
    <small v-if="when">{{ when }}</small>
    <small v-if="Number(material.wasteQuantity)" class="bad">{{ n(material.wasteQuantity) }} de merma</small>
    <small v-if="Number(material.leftoverQuantity)">{{ n(material.leftoverQuantity) }} sin usar</small>
    <small v-if="Number(material.pendingQuantity)" class="wait">{{ n(material.pendingQuantity) }} por consumir</small>
  </div>
</template>

<script setup lang="ts">
import { formatQuantity as n, type OrderMaterial } from "@/services/Fabricacion/ordersApi";

/** Qué ha pasado con lo previsto de un material: lo consumido (y cuánto de ello fue merma), lo que sobra y lo que falta. */
defineProps<{ material: OrderMaterial; /** Cuándo se consumió, si la tabla no lo dice en otra columna. */ when?: string }>();
</script>

<style scoped>
.cm { display: grid; gap: 0.1rem; }
.cm small { color: var(--p-text-muted-color); }
.cm .bad { color: var(--p-red-700); }
.cm .wait { color: var(--p-orange-700); }
</style>
