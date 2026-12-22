<template>
  <section v-if="dependencies" class="phase-dependencies" aria-label="Dependencias de planificación">
    <component :is="collapsible ? 'details' : 'div'" v-if="dependencies.previous.length">
      <component :is="collapsible ? 'summary' : 'h3'" class="phase-group-title">
        <i class="pi pi-sitemap" aria-hidden="true"></i>
        Deben terminar antes
        <span v-if="collapsible" class="phase-count">{{ dependencies.previous.length }}</span>
      </component>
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
    </component>
    <component :is="collapsible ? 'details' : 'div'" v-if="dependencies.next.length">
      <component :is="collapsible ? 'summary' : 'h3'" class="phase-group-title">
        <i class="pi pi-arrow-right" aria-hidden="true"></i>
        Dependen de esta fase
        <span v-if="collapsible" class="phase-count">{{ dependencies.next.length }}</span>
      </component>
      <ul>
        <li v-for="phase in dependencies.next" :key="phase.pkid">
          <strong>{{ phase.operation ?? phase.code }}</strong>
          <small>{{ phase.orderCode }} · {{ phase.code }}</small>
          <small v-if="phase.start">Inicio previsto · {{ formatDate(phase.start) }}</small>
          <small v-else>Sin inicio previsto</small>
        </li>
      </ul>
    </component>
  </section>
</template>

<script setup lang="ts">
import type { MonitorJob } from "@/services/Fabricacion/monitorTypes";
import type { PhaseDependencies } from "@/services/Fabricacion/planDependencies";

defineProps<{
  collapsible?: boolean;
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
.phase-group-title {
  margin: 0 0 .36rem;
  color: #41571a;
  font-size: .85rem;
  font-weight: 700;
}
.phase-group-title i { margin-right: .25rem; }
summary.phase-group-title {
  margin: 0;
  padding: .55rem .65rem;
  border: 1px solid #dfe5dc;
  border-radius: .4rem;
  background: #f5f8ee;
  cursor: pointer;
}
summary.phase-group-title:hover { background: #eef4df; }
summary.phase-group-title:focus-visible {
  outline: 2px solid #526c10;
  outline-offset: 2px;
}
details[open] > summary.phase-group-title { margin-bottom: .36rem; }
.phase-count {
  margin-left: .35rem;
  padding: .12rem .45rem;
  border-radius: 1rem;
  background: #e6edda;
}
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
