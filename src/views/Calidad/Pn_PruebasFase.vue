<template>
  <span v-if="tests.length" class="pf">
    <span v-for="g in groups" :key="g.key" class="pf-group" :class="{ external: g.external }">
      <button v-if="compact && g.tests.length > 1" type="button" class="pf-head" :aria-expanded="open[g.key]" @click="open[g.key] = !open[g.key]"><i :class="g.icon" aria-hidden="true"></i>{{ g.label }}<i class="pi pi-chevron-down pf-arrow" aria-hidden="true"></i></button>
      <span v-else class="pf-head"><i :class="g.icon" aria-hidden="true"></i>{{ g.label }}</span>
      <span v-if="!compact || g.tests.length === 1 || open[g.key]" class="pf-list" role="list"><span v-for="t in g.tests" :key="`${t.code}-${t.phaseId}`" v-tooltip.top="testHelp(t)" role="listitem">{{ whole(t.name) }}</span></span>
    </span>
  </span>
</template>

<script setup lang="ts">
import { computed, reactive } from "vue";
import { testHelp, whole, type PhaseTest } from "@/services/Calidad/phaseTests";

/** Pruebas de una fase, agrupadas: las que hace la fábrica y las que vienen a hacer de fuera. Sin compact va dentro de botones, por eso solo lleva texto. */
const props = defineProps<{ tests: PhaseTest[]; /** Solo cuántas son; se despliegan al pulsar. */ compact?: boolean }>();
const open = reactive({ inside: false, outside: false });
const groups = computed(() => [false, true].map((external) => {
  const tests = props.tests.filter((t) => t.external === external), n = tests.length;
  return { external, key: external ? ("outside" as const) : ("inside" as const), icon: external ? "pi pi-id-card" : "pi pi-list-check", tests, label: external ? (n === 1 ? "Inspección externa" : `${n} inspecciones externas`) : n === 1 ? "Prueba en fábrica" : `${n} pruebas en fábrica` };
}).filter((g) => g.tests.length));
</script>

<style scoped>
.pf { display: grid; gap: 0.5rem; padding-block: 0.15rem; }
.pf-group { --pf: var(--p-sky-700); --pf-line: var(--p-sky-300); display: grid; gap: 0.2rem; padding-left: 0.55rem; border-left: 3px solid var(--pf-line); }
.pf-group.external { --pf: var(--p-orange-700); --pf-line: var(--p-orange-300); }
.pf-head { display: flex; align-items: center; gap: 0.4rem; color: var(--pf); font-size: 0.8rem; font-weight: 700; }
button.pf-head { width: fit-content; padding: 0; border: 0; background: none; font-family: inherit; cursor: pointer; }
button.pf-head:hover { text-decoration: underline; }
.pf-arrow { font-size: 0.65rem; transition: transform 0.15s; }
[aria-expanded="true"] > .pf-arrow { transform: rotate(180deg); }
.pf-list { display: grid; gap: 0.15rem; color: var(--p-text-color); font-size: 0.8rem; line-height: 1.35; }
</style>
