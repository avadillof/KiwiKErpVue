<template>
  <section v-if="phase.tests || documents.length" class="cf" aria-label="Ensayos y documentos de esta fase">
    <template v-if="phase.tests">
      <header><strong><i class="pi pi-list-check" aria-hidden="true"></i> Ensayos</strong><span>{{ progressText(phase.tests) }}</span></header>
      <div v-if="split" class="cf-time">
        <div class="cf-bar" aria-hidden="true"><i class="make" :style="{ flexGrow: split.make }"></i><i class="test" :style="{ flexGrow: split.test }"></i></div>
        <p><span class="key make"></span>Fabricación <b>{{ split.make }} min</b><span class="key test"></span>Ensayo <b>{{ split.test }} min</b><span class="cf-total">Total <b>{{ split.work }} min</b></span></p>
      </div>
      <p v-else-if="phase.workMinutes" class="cf-total">Duración total <b>{{ phase.workMinutes }} min</b><small>No se ha indicado qué parte es ensayo.</small></p>
      <ul>
        <li v-for="g in groups" :key="g.label"><b>{{ g.label }} {{ g.group.OK }}/{{ g.group.total }}</b><span>{{ groupText(g.group) }}</span></li>
      </ul>
      <small v-if="phase.tests.external.total">La espera del inspector, del laboratorio o del acta va aparte: no ocupa máquina ni operario.</small>
      <div v-if="canTests && !plain" class="cf-actions">
        <Button label="Registrar controles" icon="pi pi-list-check" size="small" outlined @click="actions!.tests(phase)" />
        <Button label="Matriz por serie" icon="pi pi-table" size="small" text @click="actions!.matrix(phase)" />
      </div>
    </template>
    <template v-if="documents.length">
      <header :class="{ next: phase.tests }"><strong><i class="pi pi-file" aria-hidden="true"></i> Documentos</strong></header>
      <div v-for="(d, i) in documents" :key="i" class="cf-doc">
        <i :class="[DOCUMENT_STATUS[d.status].icon, DOCUMENT_STATUS[d.status].tone]" aria-hidden="true"></i>
        <div>
          <b>{{ d.name }}</b>
          <small>{{ DOCUMENT_KIND[d.kind] }}{{ d.subject ? `, ${d.subject}` : "" }}{{ d.reference ? `, n.º ${d.reference}` : "" }}</small>
          <small v-if="d.reason" class="bad">Motivo: {{ d.reason }}</small>
          <small v-if="d.unordered">El material todavía no se ha pedido o no hay certificado previsto.</small>
          <small v-if="documentEffect(d)">{{ documentEffect(d) }}</small>
          <small v-if="d.detail">{{ d.detail }}.</small>
        </div>
        <Tag :value="documentLabel(d)" :severity="DOCUMENT_STATUS[d.status].severity" />
        <Button v-if="actions?.canOpen(d)" icon="pi pi-arrow-right" text rounded size="small" :aria-label="`Abrir ${d.name}`" @click="actions.document(phase, d)" />
      </div>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, inject } from "vue";
import Button from "primevue/button";
import Tag from "primevue/tag";
import { breakdown, DOCUMENT_KIND, DOCUMENT_STATUS, documentEffect, documentLabel, groupText, PHASE_QUALITY, progressText, type QualityPhase } from "@/services/Fabricacion/phaseQuality";

/** En la ficha de una OT: cuánto dura el ensayo, cómo van sus ensayos y qué documentos se le exigen. Igual en el Planificador, el Secuenciador y la lista. */
const props = defineProps<{ phase: QualityPhase; /** Al lado de los controles de la orden, que ya llevan las mismas acciones. */ plain?: boolean }>();
const actions = inject(PHASE_QUALITY, undefined);
const canTests = computed(() => !!actions?.canTests());
const documents = computed(() => props.phase.documents ?? []);
const split = computed(() => breakdown(props.phase));
const groups = computed(() => [{ label: "Internos", group: props.phase.tests!.internal }, { label: "TPI", group: props.phase.tests!.external }].filter((g) => g.group.total));
</script>

<style scoped>
.cf { display: grid; gap: .6rem; padding: .85rem .9rem; border: 1px solid var(--p-content-border-color); border-radius: .75rem; overflow-wrap: anywhere; }
.cf header { display: flex; flex-wrap: wrap; justify-content: space-between; gap: .25rem .75rem; font-variant-numeric: tabular-nums; }
.cf header.next { padding-top: .7rem; border-top: 1px solid var(--p-content-border-color); }
.cf p, .cf ul { margin: 0; padding: 0; list-style: none; }
.cf small { display: block; color: var(--p-text-muted-color); line-height: 1.45; }
.cf-time { display: grid; gap: .4rem; }
.cf-time p { display: flex; flex-wrap: wrap; align-items: center; gap: .35rem; font-variant-numeric: tabular-nums; }
.cf-bar { display: flex; gap: 2px; height: 12px; }
.cf-bar i { flex-basis: 3px; border-radius: 3px; }
.make { background: #2863ab; }
.test { background: #6941b8; }
.key { width: 10px; height: 10px; border-radius: 3px; }
.key.test { margin-left: .6rem; }
.cf-time .cf-total { margin-left: auto; }
.cf li { display: flex; gap: .6rem; }
.cf li b { min-width: 6.5rem; font-variant-numeric: tabular-nums; }
.cf-actions { display: flex; flex-wrap: wrap; gap: .4rem; }
.cf-doc { display: grid; grid-template-columns: auto minmax(0, 1fr) auto auto; align-items: start; gap: .2rem .6rem; }
.cf-doc > i { margin-top: .15rem; font-size: 1.05rem; }
.cf-doc i.ok { color: #1b6539; }
.cf-doc i.bad, .cf small.bad { color: #9c2130; }
.cf-doc i.info { color: #1f5a94; }
.cf-doc i.todo { color: #7a4a00; }
</style>
