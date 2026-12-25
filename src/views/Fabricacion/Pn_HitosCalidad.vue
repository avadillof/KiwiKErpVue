<template>
  <Panel v-if="milestones.length" toggleable :collapsed="!stuck.length" class="hq">
    <template #header>
      <span class="hq-title"><i class="pi pi-verified" aria-hidden="true"></i><b>Inspecciones externas</b><Tag v-if="stuck.length" :value="`${stuck.length} sin previsión`" severity="warn" /><small>{{ waiting.length ? `${waiting.length} con fecha prevista` : "" }}</small></span>
    </template>
    <ul>
      <li v-for="m in sorted" :key="m.id">
        <span class="hq-what"><b>{{ m.name }}</b><small>{{ m.order }} · {{ m.productCode }} · {{ m.workOrder }} {{ m.phase }}</small></span>
        <span class="hq-state"><Tag :value="MILESTONE[m.milestone].label" :severity="MILESTONE[m.milestone].severity" :icon="MILESTONE[m.milestone].icon" /><small :class="{ none: !m.at }">{{ milestoneDate(m) }}</small></span>
        <span class="hq-effect"><small v-if="!m.at && m.why && m.milestone !== 'UNPLANNED'">{{ m.why.charAt(0).toUpperCase() + m.why.slice(1) }}.</small><small v-for="line in milestoneEffect(m)" :key="line">{{ line }}</small></span>
        <Button label="Ver inspección" size="small" text @click="open(m.orderId, m.id)" />
      </li>
    </ul>
  </Panel>
</template>

<script setup lang="ts">
import { computed, inject } from "vue";
import Button from "primevue/button";
import Panel from "primevue/panel";
import Tag from "primevue/tag";
import { MILESTONE, milestoneDate, milestoneEffect, milestones, OPEN_INSPECTION, pendingMilestone } from "@/services/Fabricacion/qualityMilestones";

/** Todas las inspecciones externas del plan: situación, fecha, qué OT esperan y cuáles pueden seguir. El mismo panel en todas las vistas del tablero. */
const open = inject(OPEN_INSPECTION, () => {});
const stuck = computed(() => milestones.value.filter((m) => pendingMilestone(m) && !m.at));
const waiting = computed(() => milestones.value.filter((m) => pendingMilestone(m) && m.at));
const sorted = computed(() => [...stuck.value, ...waiting.value.sort((a, b) => a.at!.localeCompare(b.at!)), ...milestones.value.filter((m) => !pendingMilestone(m))]);
</script>

<style scoped>
.hq { margin-top: 14px; border-radius: 14px; }
.hq-title { display: flex; flex-wrap: wrap; align-items: center; gap: .55rem; }
.hq-title > i { color: #6941b8; }
.hq small { color: var(--p-text-muted-color); line-height: 1.45; }
.hq ul { display: grid; max-height: 24rem; margin: 0; padding: 0; overflow-y: auto; list-style: none; }
.hq li { display: grid; grid-template-columns: minmax(0, 1.1fr) 13rem minmax(0, 1.6fr) auto; align-items: center; gap: .4rem 1rem; padding: .6rem .2rem; border-top: 1px solid var(--p-content-border-color); }
.hq li:first-child { border-top: 0; }
.hq li > span { display: grid; justify-items: start; gap: .15rem; min-width: 0; overflow-wrap: anywhere; }
.hq small.none { color: var(--p-orange-700); font-weight: 600; }
@media (max-width: 900px) { .hq li { grid-template-columns: minmax(0, 1fr) auto; } .hq-effect { grid-column: 1 / -1; } }
</style>
