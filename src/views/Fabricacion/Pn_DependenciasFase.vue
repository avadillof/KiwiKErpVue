<template>
  <section v-if="dependencies" class="phase-dependencies" aria-label="Dependencias de planificación">
    <div v-if="dependencies.previous.length">
      <h3><i class="pi pi-sitemap" aria-hidden="true"></i> Deben terminar antes</h3>
      <ul>
        <li v-for="phase in dependencies.previous" :key="phase.pkid">
          <strong>{{ phase.operation ?? phase.code }}</strong>
          <small>{{ phase.orderCode }} · {{ phase.code }}</small>
          <small v-if="phase.readyAt && phase.readyAt !== phase.end">
            Fin con espera prevista · {{ formatDate(phase.readyAt) }}
          </small>
          <small v-else-if="phase.end">Fin previsto · {{ formatDate(phase.end) }}</small>
          <small v-else>Sin fin previsto</small>
        </li>
      </ul>
    </div>
    <div v-if="dependencies.next.length">
      <h3><i class="pi pi-arrow-right" aria-hidden="true"></i> Dependen de esta fase</h3>
      <ul>
        <li v-for="phase in dependencies.next" :key="phase.pkid">
          <strong>{{ phase.operation ?? phase.code }}</strong>
          <small>{{ phase.orderCode }} · {{ phase.code }}</small>
          <small v-if="phase.start">Inicio previsto · {{ formatDate(phase.start) }}</small>
          <small v-else>Sin inicio previsto</small>
        </li>
      </ul>
    </div>
  </section>
</template>

<script setup lang="ts">
import type { MonitorJob } from "@/services/Fabricacion/monitorTypes";
import type { PhaseDependencies } from "@/services/Fabricacion/planDependencies";

defineProps<{
  dependencies?: PhaseDependencies<MonitorJob>;
  formatDate: (value?: string | null) => string;
}>();
</script>

<style scoped>
.phase-dependencies {
  display: grid;
  gap: .55rem;
  margin-top: .6rem;
  padding-top: .65rem;
  border-top: 1px solid #dfe5dc;
  font-size: .82rem;
}
.phase-dependencies h3 {
  margin: 0 0 .36rem;
  color: #41571a;
  font-size: .85rem;
}
.phase-dependencies h3 i { margin-right: .25rem; }
.phase-dependencies ul {
  display: grid;
  gap: .32rem;
  margin: 0;
  padding: 0;
  list-style: none;
}
.phase-dependencies li {
  display: grid;
  gap: .12rem;
  padding: .38rem .55rem;
  border-left: 3px solid #9cc10a;
  border-radius: .2rem;
  background: #f5f8ee;
}
.phase-dependencies small { color: #526174; }
</style>
