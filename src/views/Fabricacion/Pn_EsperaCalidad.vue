<template>
  <section v-if="found.length" class="ec" aria-label="Inspecciones externas de esta fase">
    <div v-for="m in found" :key="m.id" class="ec-row">
      <i class="pi pi-verified" aria-hidden="true"></i>
      <span class="ec-text"><b>{{ waits(m) ? `Espera a «${m.name}»` : `Tiene «${m.name}»` }}</b><small>{{ milestoneDate(m) }}{{ m.at || !m.why ? "" : `: ${m.why}` }}.</small><small v-for="line in waits(m) ? [] : milestoneEffect(m)" :key="line">{{ line }}</small></span>
      <Tag :value="MILESTONE[m.milestone].label" :severity="MILESTONE[m.milestone].severity" />
      <Button icon="pi pi-arrow-right" text rounded size="small" :aria-label="`Ver la inspección ${m.name}`" @click="open(m.orderId, m.id)" />
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, inject } from "vue";
import Button from "primevue/button";
import Tag from "primevue/tag";
import { MILESTONE, milestoneDate, milestoneEffect, milestones, OPEN_INSPECTION, pendingMilestone, type Milestone } from "@/services/Fabricacion/qualityMilestones";

/** En la ficha de una OT: la inspección externa que espera, o la que se le hace a ella. */
const props = defineProps<{ workOrderId: number }>();
const open = inject(OPEN_INSPECTION, () => {});
const waits = (m: Milestone) => m.waiting.some((p) => p.id === props.workOrderId);
const found = computed(() => milestones.value.filter((m) => m.workOrderId === props.workOrderId || (pendingMilestone(m) && waits(m))));
</script>

<style scoped>
.ec { display: grid; border: 1px solid #ddd3f5; border-radius: 10px; background: #faf8ff; }
.ec-row { display: flex; align-items: center; gap: .6rem; padding: .6rem .75rem; }
.ec-row + .ec-row { border-top: 1px solid #ddd3f5; }
.ec-row > i { color: #6941b8; }
.ec-text { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.ec small { display: block; color: var(--p-text-muted-color); line-height: 1.45; }
</style>
