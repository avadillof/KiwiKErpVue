<template>
  <section class="mfg-order" :aria-label="'Orden de fabricación ' + of.code">
    <header class="mfg-head">
      <div class="mfg-title">
        <strong>{{ of.code }}</strong>
        <Tag :value="statusLabel" :severity="cancelled ? 'secondary' : route.finished ? 'success' : 'info'" />
      </div>
      <div class="metric">
        <span>Asignadas a esta línea</span>
        <b>{{ qty(of.assignedQuantity) }}</b>
      </div>
      <div class="metric">
        <span>Terminadas en la OF</span>
        <b>
          {{ qty(of.finishedQuantity) }}
          <template v-if="of.finishedQuantity != null && of.orderQuantity > 0">
            de {{ qty(of.orderQuantity) }}</template
          >
          <small v-if="Number(of.scrappedQuantity)">, {{ qty(of.scrappedQuantity) }} {{ Number(of.scrappedQuantity) === 1 ? "desechada" : "desechadas" }}</small>
        </b>
      </div>
      <div v-if="!closed" class="metric">
        <span>Fin previsto según el plan</span>
        <b :class="{ late: of.forecast === 'LATE', muted: !of.plannedFinish }">
          {{ of.plannedFinish ? stamp(of.plannedFinish) : "Sin previsión" }}
        </b>
      </div>
      <Button
        v-if="canOpen"
        size="small"
        severity="secondary"
        outlined
        label="Abrir OF"
        icon="pi pi-external-link"
        :aria-label="'Abrir orden de fabricación ' + of.code"
        @click="emit('open', of.orderId)"
      />
    </header>

    <div v-if="of.sharedWithLines > 0" class="mfg-note">
      <i class="pi pi-share-alt" aria-hidden="true"></i>
      <span>
        <b>OF compartida</b> con
        {{ of.sharedWithLines === 1 ? "otra línea" : qty(of.sharedWithLines) + " líneas más" }}. Las
        cantidades terminadas y los partes de fase corresponden a toda la OF.
      </span>
    </div>
    <div v-if="!closed && of.forecastNote" class="mfg-note warning">
      <i class="pi pi-calendar-times" aria-hidden="true"></i>
      {{ of.forecastNote }}
    </div>

    <div v-if="!history.length" class="mfg-note">Sin fases registradas en esta OF.</div>
    <template v-else-if="!closed">
      <div v-if="route.current.length || route.waiting.length" class="mfg-overview">
        <section v-for="group in groups" :key="group.title" class="mfg-group">
          <div class="group-title">{{ group.title }}</div>
          <span v-if="!group.items.length" class="muted">{{ group.empty }}</span>
          <div v-for="phase in group.items" :key="phase.pkid" class="phase">
            <div class="phase-title">
              <strong>{{ phase.sequence }} · {{ phase.operation }}</strong>
              <Tag
                v-if="phase.state !== 'PENDING'"
                :value="phaseMeta[phase.state].label"
                :icon="phaseMeta[phase.state].icon"
                :severity="phaseMeta[phase.state].severity"
              />
              <span v-if="phase.machine || phase.workCenter" class="muted">
                {{ phase.machine || phase.workCenter }}
              </span>
            </div>
            <div v-if="phase.reportedQuantity != null" class="phase-parts">
              <span>{{ partsText(phase) }}</span>
              <b v-if="balanceText(phase)">{{ balanceText(phase) }}</b>
            </div>
            <div
              v-for="(reason, index) in phase.reasons"
              :key="index"
              class="reason"
              :class="phase.state === 'BLOCKED' ? 'late' : 'warning'"
            >
              <i class="pi pi-exclamation-circle" aria-hidden="true"></i>
              {{ reason }}
            </div>
            <div v-if="phase.waitsForPreviousPhase && !phase.reasons.length" class="muted">
              Espera a que termine la fase anterior.
            </div>
          </div>
        </section>
      </div>
      <div v-else class="mfg-note">
        {{
          route.done.length
            ? "Sin fases pendientes. La OF sigue abierta."
            : "No hay fases activas en esta OF."
        }}
      </div>
    </template>

    <details v-if="history.length" class="mfg-route">
      <summary>
        Ruta completa
        <span class="muted"
          >· {{ route.done.length }}
          {{ route.done.length === 1 ? "fase terminada" : "fases terminadas" }}</span
        >
      </summary>
      <ol>
        <li v-for="phase in history" :key="phase.pkid" class="phase">
          <div class="phase-title">
            <strong>{{ phase.sequence }} · {{ phase.operation }}</strong>
            <Tag
              :value="phaseMeta[phase.state].label"
              :icon="phaseMeta[phase.state].icon"
              :severity="phaseMeta[phase.state].severity"
            />
            <span v-if="phase.code" title="Orden de trabajo">{{ phase.code }}</span>
            <span v-if="phase.workCenter">{{ phase.workCenter }}</span>
            <span v-if="phase.machine">Máquina {{ phase.machine }}</span>
          </div>
          <div class="phase-dates muted">
            <span v-if="phase.plannedStart">Inicio previsto {{ stamp(phase.plannedStart) }}</span>
            <span v-if="phase.plannedEnd">Fin previsto {{ stamp(phase.plannedEnd) }}</span>
            <span v-if="phase.startedAt">Inicio real {{ stamp(phase.startedAt) }}</span>
            <span v-if="phase.finishedAt">Fin real {{ stamp(phase.finishedAt) }}</span>
            <span v-if="phase.reportedQuantity != null">{{ partsText(phase) }}</span>
            <span v-else-if="phase.plannedQuantity != null"
              >Cantidad prevista {{ qty(phase.plannedQuantity) }}</span
            >
          </div>
          <div v-for="(reason, index) in phase.reasons" :key="index" class="warning">{{ reason }}</div>
          <div v-if="phase.waitsForPreviousPhase && !phase.reasons.length" class="muted">
            Espera a que termine la fase anterior.
          </div>
        </li>
      </ol>
    </details>
  </section>
</template>

<script setup lang="ts">
import { computed } from "vue";
import Button from "primevue/button";
import Tag from "primevue/tag";
import { phaseMeta, type TrackingOf, type TrackingPhase } from "@/services/Ventas/trackingTypes";
import { phaseBalance, qty, routeOf, stamp } from "@/services/Ventas/trackingPresentation";

const props = defineProps<{ of: TrackingOf; canOpen: boolean }>();
const emit = defineEmits<{ open: [orderId: number] }>();
const route = computed(() => routeOf(props.of));
const cancelled = computed(() => ["CANCELLED", "CANCELED"].includes(props.of.status));
const closed = computed(() => route.value.finished || cancelled.value);
const statusNames: Record<string, string> = {
  DRAFT: "Borrador",
  CONFIRMED: "Confirmada",
  IN_PROGRESS: "En curso",
};
const statusLabel = computed(() => {
  if (cancelled.value) return "Cancelada";
  if (route.value.finished) return "Terminada";
  return statusNames[props.of.status] ?? props.of.status;
});

// Las fases canceladas se conservan en el historial, fuera del trabajo pendiente.
const history = computed(() => [...props.of.phases].sort((a, b) => a.sequence - b.sequence));
const groups = computed(() => [
  { title: "Ahora", items: route.value.current, empty: "Ninguna fase en curso." },
  { title: "Qué falta", items: route.value.waiting, empty: "Solo queda completar las fases actuales." },
]);

function partsText(phase: TrackingPhase) {
  const planned = phase.plannedQuantity == null ? "" : " de " + qty(phase.plannedQuantity);
  return qty(phase.reportedQuantity) + planned + " registradas";
}

function balanceText(phase: TrackingPhase) {
  const balance = phaseBalance(phase);
  if (balance == null) return "";
  if (balance === 0) return "Cantidad registrada completa";
  return balance === 1 ? "Queda 1" : "Quedan " + qty(balance);
}
</script>

<style scoped>
.mfg-order {
  min-width: 0;
  border: 1px solid var(--trk-line);
  border-radius: 0.65rem;
  background: var(--p-content-background);
  color: var(--trk-ink);
  font-size: 0.98rem;
  font-variant-numeric: tabular-nums;
  line-height: 1.45;
  overflow-wrap: anywhere;
}
.mfg-head,
.mfg-title,
.phase-title,
.phase-parts,
.phase-dates {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.25rem 0.75rem;
}
.mfg-head {
  gap: 0.65rem 1.5rem;
  padding: 0.7rem 0.9rem;
  background: var(--p-surface-50);
  border-radius: inherit;
}
.mfg-title {
  flex: 1 1 12rem;
  font-size: 1rem;
}
.metric {
  display: grid;
}
.metric span,
.muted,
.mfg-note {
  color: var(--trk-muted);
}
.metric span,
.phase-dates,
.phase-parts {
  font-size: 0.92rem;
}
.mfg-note,
.reason {
  display: flex;
  align-items: baseline;
  gap: 0.5rem;
}
.mfg-note {
  padding: 0.5rem 0.9rem;
}
.mfg-overview {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 22rem), 1fr));
  gap: 0.6rem 1.5rem;
  padding: 0.7rem 0.9rem;
}
.group-title {
  color: var(--trk-green);
  font-weight: 700;
  margin-bottom: 0.3rem;
}
.phase + .phase {
  border-top: 1px solid var(--trk-line);
  margin-top: 0.45rem;
  padding-top: 0.45rem;
}
.warning {
  color: #854509;
}
.late {
  color: #af2424;
}
.mfg-route {
  border-top: 1px solid var(--trk-line);
}
.mfg-route summary {
  padding: 0.55rem 0.9rem;
  color: var(--trk-green);
  font-weight: 600;
  cursor: pointer;
}
.mfg-route summary span {
  font-weight: 400;
}
.mfg-route summary:focus-visible {
  outline: 2px solid var(--trk-green);
  outline-offset: -2px;
}
.mfg-route ol {
  list-style: none;
  margin: 0;
  padding: 0 0.9rem 0.75rem;
}
</style>
