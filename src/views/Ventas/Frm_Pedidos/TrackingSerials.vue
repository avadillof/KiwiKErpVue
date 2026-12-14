<template>
  <div v-if="step.serials.length" class="serials">
    <span class="serials-title"
      ><i class="pi pi-tag" aria-hidden="true"></i>
      {{ step.serials.length === 1 ? "Número de serie" : "Números de serie (" + step.serials.length + ")" }}</span
    >
    <ul>
      <li v-for="s in visible" :key="s.code">
        <b>{{ s.code }}</b>
        <small v-if="s.note">{{ s.note }}</small>
      </li>
    </ul>
    <Button
      v-if="step.serials.length > limit"
      size="small"
      text
      :label="all ? 'Ver menos' : 'Ver las ' + step.serials.length + ' series'"
      :aria-expanded="all"
      @click="all = !all"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import Button from "primevue/button";
import type { TimelineStep } from "@/services/Ventas/trackingPresentation";

const props = defineProps<{ step: TimelineStep }>();
const limit = 8;
const all = ref(false);
const visible = computed(() => (all.value ? props.step.serials : props.step.serials.slice(0, limit)));
</script>

<style scoped>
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
</style>
