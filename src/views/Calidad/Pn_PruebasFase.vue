<template>
  <span v-if="tests.length" class="pf">
    <span v-for="g in groups" :key="g.key" class="pf-group" :class="{ external: g.external }">
      <button v-if="compact && g.tests.length > 1" type="button" class="pf-head" :aria-expanded="open[g.key]" @click="open[g.key] = !open[g.key]"><i :class="g.icon" aria-hidden="true"></i>{{ g.label }}<i class="pi pi-chevron-down pf-arrow" aria-hidden="true"></i></button>
      <span v-else class="pf-head"><i :class="g.icon" aria-hidden="true"></i>{{ g.label }}</span>
      <span v-if="!compact || g.tests.length === 1 || open[g.key]" class="pf-table" :class="{ card: !compact, single: g.tests.length === 1 }" role="table" :aria-label="g.label" :style="{ gridTemplateColumns: !compact ? undefined : `minmax(0, 1fr)${' auto'.repeat(Number(g.values) + Number(g.bodies))}` }">
        <span v-if="g.titled" class="pf-row pf-titles" role="row"><span role="columnheader">{{ g.external ? "Inspección" : "Prueba" }}</span><span v-if="g.values" class="pf-value" role="columnheader">Valor</span><span v-if="g.bodies" role="columnheader">La hace</span></span>
        <span v-for="t in g.tests" :key="`${t.code}-${t.phaseId}`" v-tooltip.top="testHelp(t)" class="pf-row" role="row"><span role="cell">{{ whole(t.title) }}</span><span v-if="compact ? g.values : t.value" class="pf-value" role="cell">{{ t.value ? whole(t.value) : "—" }}</span><span v-if="g.bodies" role="cell">{{ t.body ?? "—" }}</span></span>
      </span>
    </span>
  </span>
</template>

<script setup lang="ts">
import { computed, reactive } from "vue";
import { testHelp, whole, type PhaseTest } from "@/services/Calidad/phaseTests";

/** Pruebas de una fase, agrupadas: las que hace la fábrica y las que vienen a hacer de fuera. Sin compact va dentro de botones, por eso solo lleva texto. */
const props = defineProps<{ tests: PhaseTest[]; /** Solo cuántas son; se despliegan al pulsar, en una tabla con más detalle. */ compact?: boolean }>();
const open = reactive({ inside: false, outside: false });
/** «Prueba interna · 17,6 bar»: el valor, si el nombre acaba en uno, va en su columna. */
const split = (t: PhaseTest) => {
  const m = /^(.+?) · (\d\S*(?: \S+){0,2})$/.exec(t.name);
  return { ...t, title: m ? m[1] : t.name, value: m ? m[2] : null };
};
const groups = computed(() => [false, true].map((external) => {
  const tests = props.tests.filter((t) => t.external === external).map(split), n = tests.length;
  const values = tests.some((t) => t.value), bodies = !!props.compact && external && tests.some((t) => t.body);
  return { external, key: external ? ("outside" as const) : ("inside" as const), icon: external ? "pi pi-id-card" : "pi pi-list-check", tests, values, bodies, titled: !!props.compact && n > 1 && (values || bodies), label: external ? (n === 1 ? "Inspección externa" : `${n} inspecciones externas`) : n === 1 ? "Prueba en fábrica" : `${n} pruebas en fábrica` };
}).filter((g) => g.tests.length));
</script>

<style scoped>
.pf { display: grid; gap: 0.5rem; padding-block: 0.15rem; }
.pf-group { --pf: var(--p-sky-700); --pf-line: var(--p-sky-300); display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.35rem; padding-left: 0.55rem; border-left: 3px solid var(--pf-line); }
.pf-group.external { --pf: var(--p-orange-700); --pf-line: var(--p-orange-300); }
.pf-head { display: flex; align-items: center; gap: 0.4rem; color: var(--pf); font-size: 0.8rem; font-weight: 700; }
button.pf-head { width: fit-content; padding: 0; border: 0; background: none; font-family: inherit; cursor: pointer; }
button.pf-head:hover { text-decoration: underline; }
.pf-arrow { font-size: 0.65rem; transition: transform 0.15s; }
[aria-expanded="true"] > .pf-arrow { transform: rotate(180deg); }
.pf-table { display: grid; overflow: hidden; border: 1px solid var(--p-content-border-color); border-radius: 6px; background: var(--p-content-background); color: var(--p-text-color); font-size: 0.8rem; line-height: 1.35; }
.pf-row { display: grid; grid-column: 1 / -1; grid-template-columns: subgrid; align-items: center; }
.pf-row > span { padding: 0.3rem 0.6rem; }
.pf-row:nth-child(even of .pf-row:not(.pf-titles)) { background: color-mix(in srgb, var(--pf-line) 16%, transparent); }
.pf-titles { border-bottom: 1px solid var(--pf-line); background: color-mix(in srgb, var(--pf-line) 30%, transparent); color: var(--pf); font-weight: 700; }
.pf-table.card .pf-row { display: flex; justify-content: space-between; }
.pf-table.card .pf-row > span { padding: 0.25rem 0.45rem; }
.pf-table.card .pf-row > .pf-value { flex: none; padding-left: 0; font-weight: 600; }
.pf-table.single { border: 0; background: none; }
.pf-table.single .pf-row > span { padding: 0; }
.pf-value { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
</style>
