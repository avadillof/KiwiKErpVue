<template>
  <section class="trk-timeline" aria-label="Recorrido de la línea">
    <h4><i class="pi pi-history" aria-hidden="true"></i> Recorrido de la línea</h4>
    <ol class="flow" aria-label="Etapas">
      <li v-for="(st, i) in steps" :key="st.key" :class="[st.state, { sel: selected?.key === st.key }]">
        <button type="button" :aria-pressed="selected?.key === st.key" :title="st.title" @click="pick(st.key)">
          <span class="mk" :class="st.state" aria-hidden="true"><i :class="st.icon"></i></span>
          <span class="flow-title">{{ st.title }}</span>
          <span class="flow-date" :class="{ planned: st.dateKind === 'planned' }">{{ shortDate(st) }}</span>
          <span v-if="st.serials.length" class="flow-serials"
            ><i class="pi pi-tag" aria-hidden="true"></i> {{ st.serials.length }}</span
          >
        </button>
        <span v-if="i < steps.length - 1" class="link" :class="st.state" aria-hidden="true"></span>
      </li>
    </ol>
    <div v-if="selected" class="picked" :class="selected.state">
      <div class="step-title">
        <strong>{{ selected.title }}</strong>
        <Tag v-if="selected.tag" :value="selected.tag" :severity="tagSeverity(selected)" />
        <span class="muted">{{ dateLabel(selected) }}</span>
      </div>
      <div v-for="(d, i) in selected.details.filter(Boolean)" :key="i" class="muted">{{ d }}</div>
      <div v-for="(w, i) in selected.warnings" :key="'w' + i" class="warn">
        <i class="pi pi-exclamation-circle" aria-hidden="true"></i> {{ w }}
      </div>
      <TrackingSerials :step="selected" />
    </div>
    <details class="vertical">
      <summary>Ver el recorrido paso a paso</summary>
    <Timeline :value="steps" align="left" class="trk-tl">
      <template #marker="{ item }">
        <span class="mk" :class="item.state" aria-hidden="true"><i :class="item.icon"></i></span>
      </template>
      <template #opposite="{ item }">
        <div class="when" :class="[item.state, { planned: item.dateKind === 'planned' }]">
          <b>{{ dateLabel(item) }}</b>
          <small v-if="item.dateKind === 'real' && item.date">real</small>
        </div>
      </template>
      <template #content="{ item }">
        <div class="step" :class="item.state">
          <div class="step-title">
            <strong>{{ item.title }}</strong>
            <Tag v-if="item.tag" :value="item.tag" :severity="tagSeverity(item)" />
          </div>
          <div v-for="(d, i) in item.details.filter(Boolean)" :key="i" class="muted">{{ d }}</div>
          <div v-for="(w, i) in item.warnings" :key="'w' + i" class="warn">
            <i class="pi pi-exclamation-circle" aria-hidden="true"></i> {{ w }}
          </div>
          <TrackingSerials :step="item" />
        </div>
      </template>
    </Timeline>
    </details>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import Tag from "primevue/tag";
import Timeline from "primevue/timeline";
import TrackingSerials from "./TrackingSerials.vue";
import type { TrackingLine, TrackingOrder } from "@/services/Ventas/trackingTypes";
import { buildTimeline, dateLabel, type TimelineStep } from "@/services/Ventas/trackingPresentation";

const props = defineProps<{ order: TrackingOrder; line: TrackingLine }>();
const steps = computed(() => buildTimeline(props.order, props.line));
const chosen = ref<string | null>(null);
// Por defecto se abre el paso en el que está la línea: el actual, si no el primero por hacer y, si todo terminó, el último.
const selected = computed(
  () =>
    steps.value.find((x) => x.key === chosen.value) ??
    steps.value.find((x) => x.state === "current" || x.state === "alert") ??
    steps.value.find((x) => x.state === "todo") ??
    steps.value[steps.value.length - 1],
);
const pick = (key: string) => (chosen.value = key);
const shortDate = (x: TimelineStep) => {
  const label = dateLabel(x);
  return label.replace(/, \d{2}:\d{2}$/, "").replace(/^Sin fecha (registrada|prevista)$/, "—");
};
const tagSeverity = (item: TimelineStep) =>
  item.state === "alert" ? "danger" : item.state === "current" ? "info" : item.state === "done" ? "success" : "secondary";
</script>

<style scoped>
.trk-timeline {
  margin-top: 1rem;
  display: grid;
  gap: 0.5rem;
}
h4 {
  margin: 0;
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 1rem;
  color: var(--trk-ink);
}
h4 i {
  color: var(--trk-green);
}
.trk-tl :deep(.p-timeline-event-opposite) {
  flex: 0 0 9.5rem;
  text-align: right;
  padding-top: 0.1rem;
}
.trk-tl :deep(.p-timeline-event-content) {
  padding-bottom: 1.1rem;
}
.trk-tl :deep(.p-timeline-event-connector) {
  background: var(--trk-line);
  min-height: 1.4rem;
}
.mk {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 2rem;
  height: 2rem;
  border-radius: 50%;
  font-size: 0.9rem;
  color: #fff;
  background: #94a3b8;
}
.mk.done {
  background: #16a34a;
}
.mk.current {
  background: #2563eb;
  box-shadow: 0 0 0 4px #dbeafe;
}
.mk.alert {
  background: #dc2626;
}
.mk.todo {
  background: #fff;
  color: #64748b;
  border: 2px dashed #94a3b8;
}
.when {
  display: grid;
  gap: 0.1rem;
  font-size: 0.92rem;
  color: var(--trk-ink);
}
.when.planned b {
  font-weight: 500;
  color: var(--trk-muted);
  font-style: italic;
}
.when small,
.muted {
  color: var(--trk-muted);
  font-size: 0.93rem;
  line-height: 1.4;
}
.step {
  display: grid;
  gap: 0.25rem;
  min-width: 0;
  overflow-wrap: anywhere;
}
.step.todo .step-title strong {
  color: var(--trk-muted);
  font-weight: 600;
}
.step-title {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.5rem;
}
.warn {
  color: #b42318;
  font-size: 0.93rem;
}
.flow {
  display: flex;
  align-items: flex-start;
  gap: 0;
  margin: 0;
  padding: 0.4rem 0 0.6rem;
  list-style: none;
  overflow-x: auto;
}
.flow li {
  display: flex;
  align-items: flex-start;
  flex: 0 0 auto;
}
.flow button {
  display: grid;
  justify-items: center;
  gap: 0.25rem;
  width: 7.5rem;
  padding: 0.35rem 0.25rem;
  border: 1px solid transparent;
  border-radius: 0.6rem;
  background: none;
  color: var(--trk-ink);
  font: inherit;
  cursor: pointer;
}
.flow li.sel button,
.flow button:hover {
  background: #f3f8e9;
  border-color: var(--trk-line);
}
.flow button:focus-visible {
  outline: 2px solid var(--trk-green);
  outline-offset: 2px;
}
.flow-title {
  font-size: 0.88rem;
  font-weight: 600;
  line-height: 1.25;
  text-align: center;
  overflow-wrap: anywhere;
}
.flow li.todo .flow-title {
  color: var(--trk-muted);
  font-weight: 500;
}
.flow-date {
  font-size: 0.82rem;
  color: var(--trk-ink);
}
.flow-date.planned {
  color: var(--trk-muted);
  font-style: italic;
}
.flow-serials {
  font-size: 0.82rem;
  color: var(--trk-green);
  font-weight: 650;
}
.link {
  flex: 0 0 1.4rem;
  height: 3px;
  margin-top: 1.5rem;
  background: var(--trk-line);
}
.link.done {
  background: #16a34a;
}
.picked {
  display: grid;
  gap: 0.3rem;
  padding: 0.75rem 1rem;
  border: 1px solid var(--trk-line);
  border-left: 4px solid #94a3b8;
  border-radius: 0.6rem;
}
.picked.done {
  border-left-color: #16a34a;
}
.picked.current {
  border-left-color: #2563eb;
}
.picked.alert {
  border-left-color: #dc2626;
}
.vertical summary {
  cursor: pointer;
  color: var(--trk-green);
  font-weight: 650;
  margin: 0.4rem 0 0.8rem;
}
@media (max-width: 700px) {
  .trk-tl :deep(.p-timeline-event) {
    flex-direction: column;
  }
  .trk-tl :deep(.p-timeline-event-opposite) {
    flex: none;
    text-align: left;
    padding-left: 3rem;
    order: 2;
  }
}
</style>
