<template>
  <section class="effective-route" :aria-labelledby="headingId">
    <header class="route-header">
      <div>
        <h3 :id="headingId">Vista previa de la ruta efectiva</h3>
        <small>Selecciona una fase para seguir su recorrido. Una unión espera a todas sus entradas.</small>
      </div>
      <Tag v-if="omittedCount" severity="secondary" :value="omittedLabel" />
    </header>

    <div v-if="levels.length" class="route-scroll" tabindex="0" aria-label="Diagrama de fases" @keydown.esc="selected = null">
      <div ref="canvas" class="route-canvas" :style="{ paddingTop: (16 + bypassCount * 8) + 'px' }">
        <svg class="route-links" aria-hidden="true">
          <defs>
            <marker :id="arrowId" viewBox="0 0 8 8" refX="8" refY="4" markerWidth="8" markerHeight="8" markerUnits="userSpaceOnUse" orient="auto">
              <path d="M 0 0 L 8 4 L 0 8 Z" fill="context-stroke" />
            </marker>
          </defs>
          <path
            v-for="link in visibleLinks"
            :key="link.key"
            :data-link="link.key"
            :d="link.path"
            :marker-end="`url(#${arrowId})`"
            :class="{ 'route-link--active': active.has(link.key), 'route-link--dim': selected !== null && !active.has(link.key) }"
          />
        </svg>

        <section v-for="(level, index) in levels" :key="index" class="route-stage">
          <h4>{{ index ? `Etapa ${index + 1}` : "Inicio" }}</h4>
          <button
            v-for="operation in level"
            :key="operation.operationId"
            type="button"
            class="route-node"
            :class="{ 'route-node--selected': selected === operation.sequence }"
            :data-sequence="operation.sequence"
            :aria-pressed="selected === operation.sequence"
            @click="selected = selected === operation.sequence ? null : operation.sequence"
          >
            <span class="route-node-title">
              <span class="route-number">{{ operation.sequence }}</span>
              <strong>{{ operation.phaseCode }}</strong>
            </span>
            <span class="route-description">{{ operation.description || operation.phaseDescription }}</span>
            <PruebasFase :tests="testsOf(tests ?? [], operation.phaseCode, operation.sequence)" />
            <span class="route-dependency" :class="{ 'route-dependency--join': operation.effectivePredecessorSequences.length > 1 }">
              <i :class="operation.effectivePredecessorSequences.length ? 'pi pi-link' : 'pi pi-play'" aria-hidden="true"></i>
              {{ dependencyLabel(operation.effectivePredecessorSequences) }}
            </span>
          </button>
        </section>
      </div>
    </div>
    <Message v-else severity="warn" :closable="false">La ruta no contiene operaciones aplicables.</Message>
  </section>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, useId, watch } from "vue";
import Message from "primevue/message";
import Tag from "primevue/tag";
import { testsOf, type PhaseTest } from "@/services/Calidad/phaseTests";
import PruebasFase from "../Calidad/Pn_PruebasFase.vue";

type RouteOperation = {
  operationId: number;
  sequence: number;
  phaseCode: string;
  description: string;
  phaseDescription: string;
  effectivePredecessorSequences: number[];
};

const props = defineProps<{ levels: RouteOperation[][]; omittedCount: number; tests?: PhaseTest[] }>();
const headingId = useId();
const arrowId = `${headingId}-arrow`;
const canvas = ref<HTMLElement>();
const selected = ref<number | null>(null);
const omittedLabel = computed(() => props.omittedCount === 1 ? "1 fase omitida" : `${props.omittedCount} fases omitidas`);

function dependencyLabel(predecessors: number[]) {
  if (!predecessors.length) return "Inicio libre";
  if (predecessors.length === 1) return `Tras ${predecessors[0]}`;
  return `Espera a todas · ${predecessors.join(" + ")}`;
}

const edges = computed(() => {
  const stages = new Map<number, number>();
  props.levels.forEach((level, index) => level.forEach((op) => stages.set(op.sequence, index)));
  return props.levels.flatMap((level, targetStage) =>
    level.flatMap((op) => op.effectivePredecessorSequences.flatMap((from, port, incoming) => {
      const sourceStage = stages.get(from);
      if (sourceStage === undefined || sourceStage >= targetStage) return [];
      return [{ from, to: op.sequence, key: `${from}-${op.sequence}`, sourceStage, targetStage, port, portCount: incoming.length }];
    })),
  );
});
const bypassCount = computed(() => edges.value.filter((edge) => edge.targetStage - edge.sourceStage > 1).length);
const active = computed(() => {
  const traced = new Set<string>();
  if (selected.value === null) return traced;
  for (const [source, target] of [["from", "to"], ["to", "from"]] as const) {
    const stack = [selected.value];
    const seen = new Set<number>();
    while (stack.length) {
      const node = stack.pop()!;
      if (seen.has(node)) continue;
      seen.add(node);
      for (const edge of edges.value.filter((edge) => edge[source] === node)) {
        traced.add(edge.key);
        stack.push(edge[target]);
      }
    }
  }
  return traced;
});

const links = ref<{ key: string; path: string }[]>([]);
const visibleLinks = computed(() => [
  ...links.value.filter((link) => !active.value.has(link.key)),
  ...links.value.filter((link) => active.value.has(link.key)),
]);

function drawLinks() {
  const plot = canvas.value;
  if (!plot?.clientWidth) {
    links.value = [];
    return;
  }
  const origin = plot.getBoundingClientRect();
  const rect = (element: Element) => {
    const bounds = element.getBoundingClientRect();
    return { left: bounds.left - origin.left, right: bounds.right - origin.left, top: bounds.top - origin.top, height: bounds.height };
  };
  const cards = new Map([...plot.querySelectorAll<HTMLElement>("[data-sequence]")].map((node) => [Number(node.dataset.sequence), rect(node)]));
  const stages = [...plot.querySelectorAll(".route-stage")].map(rect);
  const exits = new Map<number, string[]>();
  const entries = new Map<number, string[]>();
  for (const edge of edges.value) {
    const sources = exits.get(edge.sourceStage) ?? [];
    sources.push(edge.key);
    exits.set(edge.sourceStage, sources);
    if (edge.targetStage - edge.sourceStage > 1) {
      const targets = entries.get(edge.targetStage - 1) ?? [];
      targets.push(edge.key);
      entries.set(edge.targetStage - 1, targets);
    }
  }
  function channel(gap: number, key: string, entering = false) {
    const outgoing = exits.get(gap) ?? [];
    const incoming = entries.get(gap) ?? [];
    const lane = entering ? outgoing.length + incoming.indexOf(key) : outgoing.indexOf(key);
    const left = stages[gap]!.right;
    const available = stages[gap + 1]!.left - left;
    return left + 6 + (available - 12) * (lane + 1) / (outgoing.length + incoming.length + 1);
  }
  let bypass = 0;
  links.value = edges.value.flatMap((edge) => {
    const from = cards.get(edge.from);
    const to = cards.get(edge.to);
    if (!from || !to) return [];
    const y1 = from.top + from.height / 2;
    const y2 = to.top + to.height * (0.25 + 0.5 * (edge.port + 1) / (edge.portCount + 1));
    const exit = channel(edge.sourceStage, edge.key);
    let path = `M ${from.right} ${y1} H ${exit} V ${y2} H ${to.left}`;
    if (edge.targetStage - edge.sourceStage > 1) {
      // Los saltos de etapa pasan por encima de las tarjetas intermedias.
      const laneY = 10 + 8 * bypass++;
      const entry = channel(edge.targetStage - 1, edge.key, true);
      path = `M ${from.right} ${y1} H ${exit} V ${laneY} H ${entry} V ${y2} H ${to.left}`;
    }
    return [{ key: edge.key, path }];
  });
}

let observer: ResizeObserver | undefined;
watch([canvas, () => props.levels], ([plot]) => {
  observer?.disconnect();
  if (!props.levels.some((level) => level.some((op) => op.sequence === selected.value))) selected.value = null;
  drawLinks();
  if (plot) {
    observer ??= new ResizeObserver(drawLinks);
    observer.observe(plot);
    plot.querySelectorAll(".route-stage, [data-sequence]").forEach((element) => observer!.observe(element));
  }
}, { flush: "post" });
onBeforeUnmount(() => observer?.disconnect());
</script>

<style scoped>
.effective-route { display: grid; min-width: 0; gap: .75rem; margin-top: 1rem; padding: .85rem; border: 1px solid #dfe8ce; border-radius: .75rem; background: #fbfcf8; }
.route-header { display: flex; align-items: flex-start; justify-content: space-between; flex-wrap: wrap; gap: .5rem 1rem; }
.route-header h3 { margin: 0 0 .2rem; font-size: 1rem; }
.route-header small { color: #475569; }
.route-scroll { min-width: 0; overflow: auto; max-height: min(60vh, 36rem); border: 1px solid #e1e9d4; border-radius: .6rem; background: #f5f8ee; }
.route-canvas { position: relative; display: flex; align-items: flex-start; gap: 3.25rem; width: max-content; min-width: 100%; padding-inline: 1rem; padding-bottom: 1rem; box-sizing: border-box; }
.route-links { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
.route-links > path { fill: none; stroke: #718930; stroke-width: 1.65; stroke-linejoin: round; }
.route-links > .route-link--active { stroke: #496400; stroke-width: 2.8; }
.route-links > .route-link--dim { opacity: .24; }
.route-stage { position: relative; display: grid; gap: .75rem; width: 17rem; }
.route-stage h4 { margin: 0; color: #4a6124; font-size: .82rem; }
.route-node { display: grid; gap: .35rem; padding: .65rem .75rem; text-align: left; font: inherit; color: #203047; background: #fff; border: 1px solid #c8d8a6; border-radius: .6rem; box-shadow: 0 1px 3px #26330e12; cursor: pointer; overflow-wrap: anywhere; }
.route-node:hover, .route-node--selected { border-color: #708b20; background: #f4f9e5; }
.route-node:focus-visible, .route-scroll:focus-visible { outline: 2px solid #526c12; outline-offset: -2px; }
.route-node-title { display: flex; align-items: center; gap: .55rem; }
.route-number { padding: .16rem .45rem; border-radius: .4rem; background: #eaf3ce; color: #3c5312; font-weight: 700; }
.route-description { font-size: .85rem; }
.route-dependency { display: flex; align-items: baseline; gap: .35rem; color: #45556b; font-size: .8rem; }
.route-dependency--join { color: #395610; font-weight: 700; }
</style>
