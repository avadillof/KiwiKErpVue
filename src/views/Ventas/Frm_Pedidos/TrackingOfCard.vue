<template>
  <section class="el-of" :class="{ blocked: summary.notReleased }">
    <header class="el-of-head">
      <div class="el-of-title">
        <strong>{{ of.code }}</strong>
        <Tag :value="ORDER_STATUS_LABELS[of.status] ?? of.status" :severity="of.status === 'CONFIRMED' ? 'info' : 'secondary'" />
        <Tag v-if="of.forecast === 'LATE'" severity="danger" icon="pi pi-clock" value="Terminará tarde" />
        <Button v-if="canOpen" size="small" severity="secondary" outlined label="Abrir OF" icon="pi pi-external-link" :aria-label="'Abrir orden de fabricación ' + of.code" @click="emit('open', of.orderId)" />
      </div>
      <dl class="el-of-stats">
        <div><dt>Asignadas a esta línea</dt><dd>{{ qty(of.assignedQuantity) }}</dd></div>
        <div><dt>Fabricadas</dt><dd>{{ qty(of.producedForLine) }} de {{ qty(of.assignedQuantity) }}<small v-if="of.finishedQuantity != null && of.orderQuantity !== of.assignedQuantity"> (en toda la OF, {{ qty(of.finishedQuantity) }} de {{ qty(of.orderQuantity) }})</small></dd></div>
        <div v-if="finished"><dt>Fin real</dt><dd>{{ of.finishedAt ? stamp(of.finishedAt) : "Sin fecha registrada" }}</dd></div>
        <div v-else><dt>Fin previsto</dt><dd>{{ of.plannedFinish ? stamp(of.plannedFinish) : "Sin previsión" }}</dd></div>
      </dl>
    </header>

    <!-- Qué impide avanzar, dicho una sola vez -->
    <div v-if="hasBlockers" class="el-blockers" role="note">
      <div v-if="summary.notReleased" class="el-blockers-title">
        <i class="pi pi-lock" aria-hidden="true"></i>
        <strong>No está liberada al taller</strong><span>Falta material reservado para esta OF.</span>
      </div>
      <div v-if="summary.missing.length" class="el-missing">
        <small>Material que falta</small>
        <ul>
          <li v-for="m in summary.missing" :key="m.code"><b>{{ m.code }}</b><span>faltan {{ qty(m.missing) }}</span></li>
        </ul>
      </div>
      <p v-if="summary.waitsFor.length" class="el-waits"><i class="pi pi-hourglass" aria-hidden="true"></i> Espera a que termine {{ summary.waitsFor.join(", ") }}.</p>
      <p v-for="o in summary.other" :key="o" class="el-other"><i class="pi pi-exclamation-circle" aria-hidden="true"></i> {{ o }}</p>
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
</template>

<script setup lang="ts">
import { computed } from "vue";
import Button from "primevue/button";
import Tag from "primevue/tag";
import { phaseMeta, type TrackingOf, type TrackingPhase } from "@/services/Ventas/trackingTypes";
import { qty, stamp } from "@/services/Ventas/trackingPresentation";
import { summarizeBlockers } from "@/services/Ventas/trackingBlockers";
import { ORDER_STATUS_LABELS } from "@/services/Fabricacion/ordersApi";

const props = defineProps<{ of: TrackingOf; canOpen?: boolean }>();
const emit = defineEmits<{ open: [orderId: number] }>();

const finished = computed(() => props.of.status === "FINISHED");
// Los motivos de bloqueo se muestran una sola vez por OF (el Back los repite en cada fase).
const summary = computed(() => summarizeBlockers(props.of.phases.map((p) => p.reasons ?? [])));
const hasBlockers = computed(() => summary.value.notReleased || summary.value.missing.length > 0 || summary.value.waitsFor.length > 0 || summary.value.other.length > 0);
function phaseDate(p: TrackingPhase) {
  if (p.state === "DONE") return "Terminada " + stamp(p.finishedAt);
  if (p.state === "IN_PROGRESS" || p.state === "PAUSED") return "Desde " + stamp(p.startedAt);
  return p.plannedStart ? "Prevista " + stamp(p.plannedStart) : "Sin fecha prevista";
}
</script>

<style scoped>
.el-of { padding: .9rem 1rem; border: 1px solid #e3e8d0; border-left: 4px solid #3b82f6; border-radius: 12px; background: #fcfdfb; display: flex; flex-direction: column; gap: .8rem; }
.el-of.blocked { border-left-color: #dc2626; }
.el-of-head { display: flex; align-items: center; justify-content: space-between; gap: .8rem; flex-wrap: wrap; }
.el-of-title { display: flex; align-items: center; gap: .5rem; flex-wrap: wrap; }
.el-of-title strong { font-size: 1rem; }
.el-of-stats { display: flex; gap: 1.4rem; margin: 0; flex-wrap: wrap; }
.el-of-stats dt { font-size: .7rem; color: #7a8594; }
.el-of-stats dd { margin: .1rem 0 0; font-weight: 700; color: #1f2937; font-size: .9rem; }
.el-of-stats small { font-weight: 400; color: #5b6677; }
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
