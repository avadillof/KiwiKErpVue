<template>
  <p v-if="!steps.length" class="rc-empty">Todavía no hay ningún paso registrado.</p>
  <Timeline v-else :value="steps" align="left" class="rc" :pt="{ root: { role: 'list' } }">
    <template #opposite="{ item }"><time class="rc-when" :datetime="item.at"><b>{{ date(item.at) }}</b><span>{{ hour(item.at) }}</span></time></template>
    <template #marker="{ item, index }"><span class="rc-mark" :class="[item.tone, { last: index === steps.length - 1 }]"><i :class="item.icon" aria-hidden="true"></i></span></template>
    <template #content="{ item, index }">
      <div class="rc-step">
        <span class="rc-title"><b>{{ item.label }}</b><Tag v-if="index === steps.length - 1" value="Último paso" severity="secondary" /><small v-if="item.gap">{{ item.gap }}</small></span>
        <span v-if="item.detail" class="rc-detail">{{ item.detail }}</span>
        <small><i class="pi pi-user" aria-hidden="true"></i> {{ item.user }}</small>
      </div>
    </template>
  </Timeline>
</template>

<script setup lang="ts">
import { computed } from "vue";
import Tag from "primevue/tag";
import Timeline from "primevue/timeline";
import { certificatePath, type PathLog } from "@/services/Calidad/certificatePath";

/** Por dónde ha pasado un certificado o un acta: qué, cuándo y quién, del primer paso al último. */
const props = defineProps<{ log: PathLog[] }>();
const steps = computed(() => certificatePath(props.log));
const date = (iso: string) => new Date(iso).toLocaleDateString("es-ES", { day: "2-digit", month: "2-digit", year: "numeric" });
const hour = (iso: string) => new Date(iso).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });
</script>

<style scoped>
.rc { padding-top: 0.3rem; }
.rc :deep(.p-timeline-event-opposite) { flex: 0 0 7rem; padding: 0.15rem 0.9rem 0 0; }
.rc :deep(.p-timeline-event-content) { padding: 0.15rem 0 1.3rem 0.9rem; min-width: 0; }
.rc :deep(.p-timeline-event) { min-height: 0; }
.rc-when { display: grid; font-variant-numeric: tabular-nums; }
.rc-when span, .rc-step small, .rc-empty { color: var(--p-text-muted-color); }
.rc-mark { --tone: var(--p-surface-400); display: grid; width: 2rem; height: 2rem; flex: none; place-items: center; border: 2px solid var(--tone); border-radius: 50%; background: var(--p-content-background); color: var(--p-text-color); }
.rc-mark i { font-size: 0.85rem; }
.rc-mark.good { --tone: var(--p-primary-color); }
.rc-mark.warn { --tone: var(--p-orange-400); }
.rc-mark.bad { --tone: var(--p-red-500); color: var(--p-red-700); }
.rc-mark.good.last { background: var(--p-primary-color); color: var(--p-primary-contrast-color); }
.rc-mark.bad.last { background: var(--p-red-600); color: #fff; }
.rc-step { display: grid; gap: 0.15rem; min-width: 0; overflow-wrap: anywhere; }
.rc-title { display: flex; flex-wrap: wrap; align-items: center; gap: 0.3rem 0.7rem; }
.rc-step small i { font-size: 0.75rem; }
.rc-empty { margin: 0; }
@media (max-width: 640px) { .rc :deep(.p-timeline-event-opposite) { flex-basis: 5.6rem; padding-right: 0.5rem; font-size: 0.85rem; } }
</style>
