<template>
  <article class="el-card">
    <header class="el-head">
      <div class="el-product">
        <small>{{ line.productCode }}</small>
        <h3>{{ line.productName || "Artículo sin descripción" }}</h3>
      </div>
      <dl class="el-figures">
        <div><dt>Pedidas</dt><dd>{{ qty(figures.ordered) }}</dd></div>
        <div><dt>Entregadas</dt><dd>{{ qty(figures.delivered) }}</dd></div>
        <div class="ready"><dt>Entregables ya</dt><dd>{{ qty(figures.ready) }}</dd></div>
        <div class="prod"><dt>En fabricación</dt><dd>{{ qty(figures.production) }}</dd></div>
        <div v-if="figures.waiting > 0" class="wait"><dt>Pendientes</dt><dd>{{ qty(figures.waiting) }}</dd></div>
      </dl>
    </header>

    <p v-if="line.service" class="el-service"><i class="pi pi-wrench" aria-hidden="true"></i> {{ lineStatus(line) }}</p>

    <ul v-if="line.deliveries?.length" class="el-deliveries" aria-label="Albaranes de la línea">
      <li v-for="d in line.deliveries" :key="d.code"><i class="pi pi-truck" aria-hidden="true"></i><b>{{ d.code }}</b> · {{ qty(d.quantity) }} uds. · {{ d.date ? day(d.date) : "sin fecha" }}</li>
    </ul>

    <p v-if="requestedNotLaunched > 0" class="el-hint"><i class="pi pi-send" aria-hidden="true"></i> {{ qty(requestedNotLaunched) }} unidades todavía sin lanzar a fabricación.</p>

    <section v-for="of in orders" :key="of.orderId" class="el-of" :class="{ blocked: blockers(of).notReleased }">
      <header class="el-of-head">
        <div class="el-of-title">
          <strong>{{ of.code }}</strong>
          <Tag :value="ORDER_STATUS_LABELS[of.status] ?? of.status" :severity="of.status === 'CONFIRMED' ? 'info' : 'secondary'" />
          <Tag v-if="of.forecast === 'LATE'" severity="danger" icon="pi pi-clock" value="Terminará tarde" />
        </div>
        <dl class="el-of-stats">
          <div><dt>Asignadas a esta línea</dt><dd>{{ qty(of.assignedQuantity) }}</dd></div>
          <div><dt>Terminadas</dt><dd>{{ qty(of.finishedQuantity ?? of.producedForLine) }} de {{ qty(of.assignedQuantity) }}</dd></div>
          <div><dt>Fin previsto</dt><dd>{{ of.plannedFinish ? stamp(of.plannedFinish) : "Sin previsión" }}</dd></div>
        </dl>
      </header>

      <!-- Qué impide avanzar, dicho una sola vez -->
      <div v-if="hasBlockers(of)" class="el-blockers" role="note">
        <div v-if="blockers(of).notReleased" class="el-blockers-title">
          <i class="pi pi-lock" aria-hidden="true"></i>
          <strong>No está liberada al taller</strong><span>Falta material reservado para esta OF.</span>
        </div>
        <div v-if="blockers(of).missing.length" class="el-missing">
          <small>Material que falta</small>
          <ul>
            <li v-for="m in blockers(of).missing" :key="m.code"><b>{{ m.code }}</b><span>faltan {{ qty(m.missing) }}</span></li>
          </ul>
        </div>
        <p v-if="blockers(of).waitsFor.length" class="el-waits"><i class="pi pi-hourglass" aria-hidden="true"></i> Espera a que termine {{ blockers(of).waitsFor.join(" y ") }}.</p>
        <p v-for="o in blockers(of).other" :key="o" class="el-other"><i class="pi pi-exclamation-circle" aria-hidden="true"></i> {{ o }}</p>
      </div>

      <ol class="el-phases" aria-label="Fases de la orden de fabricación">
        <li v-for="p in of.phases" :key="p.pkid" :class="p.state.toLowerCase()">
          <span class="el-phase-icon" :style="{ background: phaseMeta[p.state].color }"><i :class="phaseMeta[p.state].icon" aria-hidden="true"></i></span>
          <div class="el-phase-body">
            <strong>{{ p.sequence }} · {{ p.operation }}</strong>
            <span class="el-phase-state" :style="{ color: phaseMeta[p.state].color }">{{ phaseMeta[p.state].label }}</span>
            <small>{{ phaseDate(p) }}</small>
            <small v-if="p.machine || p.workCenter" class="muted">{{ [p.workCenter, p.machine].filter(Boolean).join(" · ") }}</small>
            <small v-if="p.state !== 'DONE' && p.plannedQuantity" class="muted">{{ qty(p.reportedQuantity ?? 0) }} de {{ qty(p.plannedQuantity) }} registradas</small>
          </div>
        </li>
      </ol>
    </section>
  </article>
</template>

<script setup lang="ts">
import { computed } from "vue";
import Tag from "primevue/tag";
import { phaseMeta, type TrackingLine, type TrackingOf, type TrackingPhase } from "@/services/Ventas/trackingTypes";
import { day, lineStatus, qty, stamp } from "@/services/Ventas/trackingPresentation";
import { summarizeBlockers } from "@/services/Ventas/trackingBlockers";
import { ORDER_STATUS_LABELS } from "@/services/Fabricacion/ordersApi";

const props = defineProps<{ line: TrackingLine; figures: { ordered: number; delivered: number; ready: number; production: number; waiting: number } }>();

const orders = computed<TrackingOf[]>(() => props.line.manufacturing?.orders ?? []);
const requestedNotLaunched = computed(() => Number(props.line.manufacturing?.requestedNotLaunched ?? 0));
const blockers = (of: TrackingOf) => summarizeBlockers(of.phases.map((p) => p.reasons ?? []));
const hasBlockers = (of: TrackingOf) => {
  const b = blockers(of);
  return b.notReleased || b.missing.length > 0 || b.waitsFor.length > 0 || b.other.length > 0;
};
function phaseDate(p: TrackingPhase) {
  if (p.state === "DONE") return "Terminada " + stamp(p.finishedAt);
  if (p.state === "IN_PROGRESS" || p.state === "PAUSED") return "Desde " + stamp(p.startedAt);
  return p.plannedStart ? "Prevista " + stamp(p.plannedStart) : "Sin fecha prevista";
}
</script>

<style scoped>
.el-card { padding: 1.1rem 1.2rem; border: 1px solid #e3e8d0; border-radius: 14px; background: #fff; box-shadow: 0 3px 12px rgba(60, 80, 10, .05); display: flex; flex-direction: column; gap: .9rem; }
.el-head { display: flex; align-items: center; justify-content: space-between; gap: 1rem; flex-wrap: wrap; }
.el-product small { color: #7a8594; font-size: .78rem; }
.el-product h3 { margin: .1rem 0 0; font-size: 1.05rem; color: #1f2937; }
.el-figures { display: flex; gap: .5rem; margin: 0; flex-wrap: wrap; }
.el-figures > div { min-width: 5.2rem; padding: .4rem .7rem; border: 1px solid #e5e9ef; border-radius: 10px; background: #fafbfc; text-align: center; }
.el-figures dt { font-size: .68rem; color: #7a8594; }
.el-figures dd { margin: .1rem 0 0; font-size: 1.1rem; font-weight: 800; color: #1f2937; font-variant-numeric: tabular-nums; }
.el-figures .ready { border-color: #bfe3c9; background: #f4fbf6; } .el-figures .ready dd { color: #15803d; }
.el-figures .prod { border-color: #cfe0fa; background: #f3f8fe; } .el-figures .prod dd { color: #2563eb; }
.el-figures .wait { border-color: #f4dfb8; background: #fffaf0; } .el-figures .wait dd { color: #b45309; }
.el-service, .el-hint { margin: 0; display: flex; align-items: center; gap: .5rem; color: #5b6677; font-size: .88rem; }
.el-hint i { color: #d97706; }
.el-deliveries { margin: 0; padding: 0; list-style: none; display: flex; flex-wrap: wrap; gap: .4rem; }
.el-deliveries li { display: inline-flex; align-items: center; gap: .4rem; padding: .3rem .7rem; border-radius: 999px; background: #eef7ee; color: #2f5f33; font-size: .82rem; }
.el-of { padding: .9rem 1rem; border: 1px solid #e3e8d0; border-left: 4px solid #3b82f6; border-radius: 12px; background: #fcfdfb; display: flex; flex-direction: column; gap: .8rem; }
.el-of.blocked { border-left-color: #dc2626; }
.el-of-head { display: flex; align-items: center; justify-content: space-between; gap: .8rem; flex-wrap: wrap; }
.el-of-title { display: flex; align-items: center; gap: .5rem; flex-wrap: wrap; }
.el-of-title strong { font-size: 1rem; }
.el-of-stats { display: flex; gap: 1.4rem; margin: 0; flex-wrap: wrap; }
.el-of-stats dt { font-size: .7rem; color: #7a8594; }
.el-of-stats dd { margin: .1rem 0 0; font-weight: 700; color: #1f2937; font-size: .9rem; }
.el-blockers { padding: .8rem .95rem; border: 1px solid #f6d3d3; border-radius: 10px; background: #fef5f5; display: flex; flex-direction: column; gap: .6rem; }
.el-blockers-title { display: flex; align-items: center; gap: .55rem; flex-wrap: wrap; color: #991b1b; }
.el-blockers-title span { color: #7f3b3b; font-size: .86rem; }
.el-missing small { color: #7f3b3b; font-size: .74rem; font-weight: 700; }
.el-missing ul { margin: .3rem 0 0; padding: 0; list-style: none; display: flex; flex-wrap: wrap; gap: .35rem; }
.el-missing li { display: inline-flex; align-items: center; gap: .4rem; padding: .22rem .6rem; border: 1px solid #f0c9c9; border-radius: 999px; background: #fff; font-size: .78rem; }
.el-missing li b { color: #7f1d1d; }
.el-missing li span { color: #9a5a5a; }
.el-waits, .el-other { margin: 0; display: flex; align-items: center; gap: .5rem; font-size: .84rem; color: #7f3b3b; }
.el-phases { margin: 0; padding: 0; list-style: none; display: grid; grid-template-columns: repeat(auto-fill, minmax(215px, 1fr)); gap: .6rem; }
.el-phases li { display: flex; gap: .65rem; padding: .65rem .75rem; border: 1px solid #e5e9ef; border-radius: 11px; background: #fff; }
.el-phases li.blocked { border-color: #f1c4c4; background: #fffafa; }
.el-phases li.in_progress { border-color: #bcd3f7; background: #f6faff; }
.el-phases li.done { border-color: #bfe3c9; background: #f6fbf7; }
.el-phase-icon { display: inline-flex; align-items: center; justify-content: center; flex: none; width: 1.9rem; height: 1.9rem; border-radius: 50%; color: #fff; font-size: .8rem; }
.el-phase-body { display: flex; flex-direction: column; gap: .1rem; min-width: 0; }
.el-phase-body strong { font-size: .84rem; line-height: 1.25; color: #1f2937; }
.el-phase-state { font-size: .74rem; font-weight: 700; }
.el-phase-body small { color: #5b6677; font-size: .74rem; }
.el-phase-body .muted { color: #8a93a2; }
</style>
