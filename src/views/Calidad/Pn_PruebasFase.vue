<template>
  <span v-if="tests.length" class="pf"><Tag v-for="t in tests" :key="`${t.code}-${t.phaseId}`" v-tooltip.top="testHelp(t)" :severity="t.external ? 'warn' : 'info'" :icon="t.external ? 'pi pi-id-card' : 'pi pi-list-check'" :value="`${t.external ? 'Inspección externa' : 'Prueba'}: ${t.name}`" /></span>
</template>

<script setup lang="ts">
import Tag from "primevue/tag";
import { testHelp, type PhaseTest } from "@/services/Calidad/phaseTests";

/** Señala en una fase las pruebas que lleva: las de la fábrica y las de un organismo externo. */
defineProps<{ tests: PhaseTest[] }>();
</script>

<style scoped>
.pf { display: flex; flex-wrap: wrap; gap: 0.3rem; }
.pf :deep(.p-tag) { justify-content: flex-start; padding: 0.15rem 0.45rem; font-size: 0.75rem; text-align: left; white-space: normal; }
</style>
