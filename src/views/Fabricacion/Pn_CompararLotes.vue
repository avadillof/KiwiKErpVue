<template>
  <section class="cl" aria-label="Entero o por lotes">
    <div class="cl-pair">
      <article v-for="s in shown" :key="s.key" class="cl-card" :class="{ 'is-split': s.key === 'split' }">
        <header><h3>{{ s.title }}</h3><Tag v-if="s.tag" :value="s.tag" :severity="lots.status === 'BETTER' ? 'success' : 'info'" /></header>
        <div class="cl-end"><span>{{ materials === "UNKNOWN" ? "Fecha teórica de taller" : "Fin en el taller" }}</span><b>{{ s.data.finish ? promiseDate(s.data.finish, true) : "Sin fecha" }}</b></div>
        <dl>
          <template v-if="s.data.finish">
            <dt>{{ materials === "UNKNOWN" ? "Taller con margen" : "Entrega viable" }}</dt><dd><b>{{ promiseDate(s.data.recommendedDate) }}</b> <small>{{ marginText(s.data.marginDays) }}</small></dd>
          </template>
          <template v-if="targetDate && s.data.finish">
            <dt>Pedida para el {{ promiseDate(targetDate) }}</dt><dd :class="verdict(s.data).tone">{{ verdict(s.data).text }}</dd>
          </template>
          <dt>Trabajo total</dt><dd>{{ promiseMinutes(s.data.workMinutes) }} <small v-if="s.data.setupMinutes">{{ promiseMinutes(s.data.setupMinutes) }} de preparación</small></dd>
          <template v-if="s.data.waitMinutes"><dt>Esperas de proceso</dt><dd>{{ promiseMinutes(s.data.waitMinutes) }}</dd></template>
          <dt>En cola</dt><dd>{{ promiseMinutes(s.data.queueMinutes) }} <small>recursos ocupados o fuera de turno</small></dd>
          <template v-if="s.data.bottleneck"><dt>Fase que más carga</dt><dd>{{ s.data.bottleneck.operation }} <small>{{ s.data.bottleneck.machines === 1 ? "en 1 máquina" : `en ${s.data.bottleneck.machines} máquinas` }}</small></dd></template>
        </dl>
      </article>
    </div>
    <Message v-if="lots.status === 'REQUIRED'" severity="info" :closable="false">La cantidad pasa del máximo por lote de su proceso, así que hay que dividirla aunque no se acabe antes.</Message>
    <Message v-if="lots.extraSetupMinutes > 0" severity="secondary" :closable="false">Repartir añade {{ promiseMinutes(lots.extraSetupMinutes) }} de preparación, porque cada lote prepara sus fases.</Message>
    <Message v-for="n in lots.notes" :key="n" severity="secondary" :closable="false">{{ n }}</Message>

    <ol class="cl-lots">
      <li v-for="(l, i) in lots.split!.lots" :key="i">
        <div class="cl-lot"><b>Lote {{ i + 1 }}</b><span>{{ formatQuantity(l.quantity) }} u<template v-if="several"> de {{ l.productCode }}</template></span></div>
        <div class="cl-phases">
          <div v-for="(p, j) in l.phases" :key="j">
            <b>{{ p.operation }}</b>
            <span>{{ [p.resource, (p.operators ?? []).filter(Boolean).join(", ")].filter(Boolean).join(" · ") || "Sin máquina" }}</span>
            <time>{{ span(p.start, p.end) }}</time>
          </div>
        </div>
        <div class="cl-out"><span>Acaba</span><b>{{ promiseDate(l.finish, true) }}</b></div>
      </li>
    </ol>
    <details v-if="lots.tried.length > 2" class="cl-tried">
      <summary>Qué pasa con otro número de lotes</summary>
      <ul><li v-for="t in lots.tried" :key="t.lots"><b>{{ t.lots === 1 ? "1 lote" : `${t.lots} lotes` }}</b><span>{{ t.sizes }}</span><time>{{ promiseDate(t.finish, true) }}</time></li></ul>
    </details>
    <p class="cl-foot">{{ lots.exhaustive ? `Se han comparado todos los repartos posibles (${lots.trials}).` : `Es el mejor de ${lots.trials} repartos probados; con esta cantidad no se comparan todos.` }} Es una simulación: no crea órdenes, reservas ni compras. Antes de lanzar los lotes, vuelve a calcular.</p>
  </section>
</template>

<script setup lang="ts">
import { computed } from "vue";
import Message from "primevue/message";
import Tag from "primevue/tag";
import { formatQuantity } from "@/services/Fabricacion/ordersApi";
import { promiseDate, promiseMinutes, promiseVerdict, type PromiseLots, type PromiseMaterials, type PromiseScenario } from "@/services/Fabricacion/promiseApi";

const props = defineProps<{ lots: PromiseLots; targetDate: string | null; materials: PromiseMaterials["status"]; conditions?: string[] }>();
const several = computed(() => new Set(props.lots.split!.lots.map((l) => l.line)).size > 1);
const shown = computed(() => {
  const split = props.lots.split!;
  const tag = props.lots.status !== "BETTER" ? "Obligado por el máximo" : props.lots.savedMinutes > 0 ? `${promiseMinutes(props.lots.savedMinutes)} antes` : "Con fecha";
  return [
    { key: "whole", title: "Sin dividir", tag: "", data: props.lots.whole },
    { key: "split", title: several.value ? `En ${split.lots.length} lotes` : `En ${split.lots.length} lotes: ${split.lots.map((l) => formatQuantity(l.quantity)).join(" + ")}`, tag, data: split },
  ];
});
const verdict = (s: PromiseScenario) => promiseVerdict({ meetsTarget: s.meetsTarget, meetsMargin: s.meetsMargin, conditions: props.conditions }, props.materials);
const marginText = (days: number | null) => (!days ? "sin margen" : days === 1 ? "con 1 día de margen" : `con ${days} días de margen`);
/** Mismo día: solo se repite la hora. */
function span(start: string | null, end: string | null) {
  if (!start || !end) return "Sin fecha";
  const to = promiseDate(end, true);
  return `${promiseDate(start, true)} a ${start.slice(0, 10) === end.slice(0, 10) ? to.slice(-5) : to}`;
}
</script>

<style scoped>
.cl { display: flex; flex-direction: column; gap: .7rem; margin: .5rem 0 1rem; }
.cl-pair { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .75rem; }
.cl-card { border: 1px solid var(--p-content-border-color); border-radius: 8px; padding: .8rem 1rem; }
.cl-card.is-split { border-color: var(--p-primary-color); box-shadow: inset 0 3px 0 var(--p-primary-color); }
.cl-card header { display: flex; align-items: center; justify-content: space-between; gap: .5rem; min-height: 1.8rem; }
.cl-card h3 { margin: 0; font-size: 1rem; font-weight: 650; }
.cl-end { margin: .5rem 0 .7rem; }
.cl-end span { display: block; font-size: .8rem; color: var(--p-text-muted-color); }
.cl-end b { font-size: 1.35rem; font-variant-numeric: tabular-nums; }
.cl-card dl { display: grid; grid-template-columns: minmax(8.5rem, auto) minmax(0, 1fr); gap: .3rem .8rem; margin: 0; font-size: .88rem; }
.cl-card dt { color: var(--p-text-muted-color); }
.cl-card dd { margin: 0; }
.cl small { color: var(--p-text-muted-color); }
.cl .is-ok { color: var(--p-green-700); font-weight: 650; }
.cl .is-bad { color: var(--p-red-600); font-weight: 650; }
.cl .is-conditional { color: #825308; font-weight: 650; }
.cl-lots { list-style: none; margin: 0; padding: 0; border-top: 1px solid var(--p-content-border-color); }
.cl-lots > li { display: grid; grid-template-columns: 8rem minmax(0, 1fr) 10rem; gap: .9rem; padding: .7rem .2rem; border-bottom: 1px solid var(--p-content-border-color); }
.cl-lot b, .cl-lot span, .cl-out b, .cl-out span { display: block; }
.cl-lot span, .cl-out span { color: var(--p-text-muted-color); font-size: .85rem; }
.cl-out { text-align: right; font-variant-numeric: tabular-nums; }
.cl-phases { display: grid; gap: .35rem; font-size: .88rem; }
.cl-phases > div { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.4fr) 11.5rem; gap: .7rem; }
.cl-phases b { font-weight: 550; }
.cl-phases span { color: var(--p-text-muted-color); }
.cl time { font-variant-numeric: tabular-nums; }
.cl-tried summary { cursor: pointer; font-weight: 600; font-size: .9rem; }
.cl-tried ul { list-style: none; margin: .4rem 0 0; padding: 0; font-size: .88rem; }
.cl-tried li { display: grid; grid-template-columns: 6rem minmax(0, 1fr) auto; gap: .8rem; padding: .25rem 0; }
.cl-foot { margin: 0; font-size: .83rem; line-height: 1.45; color: var(--p-text-muted-color); }
@media (max-width: 760px) {
  .cl-pair { grid-template-columns: 1fr; }
  .cl-lots > li { grid-template-columns: 1fr auto; }
  .cl-phases { grid-column: 1 / -1; grid-row: 2; }
  .cl-phases > div { grid-template-columns: 1fr; gap: 0; }
}
</style>
