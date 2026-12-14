<template>
  <section class="trk-timeline" aria-label="Recorrido de la línea">
    <h4><i class="pi pi-history" aria-hidden="true"></i> Recorrido de la línea</h4>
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
          <div v-if="item.serials.length" class="serials">
            <span class="serials-title"
              ><i class="pi pi-tag" aria-hidden="true"></i>
              {{ item.serials.length === 1 ? "Número de serie" : "Números de serie (" + item.serials.length + ")" }}</span
            >
            <ul>
              <li v-for="s in visible(item)" :key="s.code">
                <b>{{ s.code }}</b>
                <small v-if="s.note">{{ s.note }}</small>
              </li>
            </ul>
            <Button
              v-if="item.serials.length > limit"
              size="small"
              text
              :label="open[item.key] ? 'Ver menos' : 'Ver las ' + item.serials.length + ' series'"
              :aria-expanded="!!open[item.key]"
              @click="open[item.key] = !open[item.key]"
            />
          </div>
        </div>
      </template>
    </Timeline>
  </section>
</template>

<script setup lang="ts">
import { computed, reactive } from "vue";
import Button from "primevue/button";
import Tag from "primevue/tag";
import Timeline from "primevue/timeline";
import type { TrackingLine, TrackingOrder } from "@/services/Ventas/trackingTypes";
import { buildTimeline, dateLabel, type TimelineStep } from "@/services/Ventas/trackingPresentation";

const props = defineProps<{ order: TrackingOrder; line: TrackingLine }>();
const steps = computed(() => buildTimeline(props.order, props.line));
const limit = 8;
const open = reactive<Record<string, boolean>>({});
const visible = (item: TimelineStep) => (open[item.key] ? item.serials : item.serials.slice(0, limit));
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
.serials {
  display: grid;
  gap: 0.4rem;
  margin-top: 0.3rem;
  padding: 0.6rem 0.75rem;
  border-radius: 0.6rem;
  background: #f3f8e9;
}
.serials-title {
  color: var(--trk-green);
  font-weight: 650;
  font-size: 0.93rem;
}
.serials ul {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 13rem), 1fr));
  gap: 0.4rem;
  padding: 0;
  margin: 0;
  list-style: none;
}
.serials li {
  display: grid;
  gap: 0.1rem;
  padding: 0.4rem 0.6rem;
  background: #fff;
  border: 1px solid var(--trk-line);
  border-radius: 0.5rem;
}
.serials li b {
  user-select: text;
}
.serials li small {
  color: var(--trk-muted);
}
.serials .p-button {
  justify-self: start;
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
