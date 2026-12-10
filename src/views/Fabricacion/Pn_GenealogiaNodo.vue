<template>
  <li class="gn-node">
    <div class="gn-row">
      <i class="pi pi-arrow-down-right"></i>
      <a href="#" @click.prevent="emit('open', node.code)">{{ node.code }}</a>
      <span class="gn-sub">{{ node.productCode }} · {{ node.productName }}</span>
      <span class="gn-sub">OF {{ node.order }}</span>
    </div>
    <ul v-if="node.components.length" class="gn-children">
      <Pn_GenealogiaNodo v-for="c in node.components" :key="c.id" :node="c" @open="(s: string) => emit('open', s)" />
    </ul>
  </li>
</template>

<script setup lang="ts">
import type { SerialNode } from "@/services/Fabricacion/genealogyApi";

defineProps<{ node: SerialNode }>();
const emit = defineEmits<{ (e: "open", serial: string): void }>();
</script>

<style scoped>
.gn-row { display: flex; gap: 0.4rem; align-items: baseline; padding: 0.2rem 0; flex-wrap: wrap; }
.gn-sub { color: var(--p-text-muted-color); font-size: 0.85rem; }
.gn-children { list-style: none; margin: 0 0 0 1.1rem; padding: 0 0 0 0.6rem; border-left: 2px solid var(--p-primary-color); }
</style>
