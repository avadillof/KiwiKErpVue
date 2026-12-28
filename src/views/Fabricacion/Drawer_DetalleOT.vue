<template>
  <Drawer
    :visible="!!job"
    position="right"
    :aria-label="job ? 'Orden de trabajo ' + job.code : 'Orden de trabajo'"
    :style="{ width: 'min(32rem, 100vw)' }"
    :pt="{ mask: { style: { '--p-mask-background': 'rgba(24, 36, 44, .12)' } }, root: { style: { boxShadow: '-12px 0 32px rgba(24, 36, 44, .22)' } } }"
    :closeButtonProps="{ 'aria-label': 'Cerrar detalle', text: true, rounded: true, severity: 'secondary' }"
    @update:visible="emit('close')"
    @after-hide="restoreFocus"
  >
    <template #header>
      <div v-if="job" class="ot-title">
        <h2>{{ job.code }}</h2>
        <Tag :severity="readOnly ? 'warn' : statusSeverity(status)" :value="readOnly ? 'Escenario simulado' : (WORK_ORDER_STATUS_LABELS[status] ?? status)" />
      </div>
    </template>

    <article v-if="job" class="ot-detail">
      <header>
        <strong>{{ job.operation ?? "Fase sin nombre" }}</strong>
        <p>{{ job.orderCode }} · {{ job.productCode }}</p>
      </header>

      <dl>
        <div class="full"><dt>Máquina</dt><dd>{{ job.resource ?? "Sin máquina" }}</dd></div>
        <div class="full">
          <dt>Operarios · necesarios {{ job.operatorsNeeded ?? 1 }}</dt>
          <dd>{{ job.operators?.length ? job.operators.join(", ") : "Sin asignar" }}</dd>
        </div>
        <div>
          <dt>{{ (job.status === "IN_PROGRESS" || job.status === "DONE") && job.startedAt ? "Inicio real" : "Inicio previsto" }}</dt>
          <dd>{{ fmt(barStart(job)) }}</dd>
        </div>
        <div><dt>{{ job.status === "DONE" ? "Fin real" : "Fin previsto" }}</dt><dd>{{ fmt(job.end) }}</dd></div>
        <div v-if="job.reservedDay">
          <dt>Desde el día reservado</dt><dd>{{ job.reservedDay.split("-").reverse().join("/") }}</dd>
        </div>
        <div class="full"><dt>Duración entre inicio y fin</dt><dd>{{ duration }}</dd></div>
        <div v-if="job.status !== 'DONE'"><dt>Fin de la OF</dt><dd v-if="job.certificateHold">Sin previsión</dd><dd v-else :class="{ late }">{{ fmt(job.orderFinish) }}</dd></div>
        <div v-if="!job.certificateHold && (job.deliveryHold || job.deliveryCondition)" class="full"><dt>Entrega</dt><dd>{{ job.deliveryHold ?? `${fmt(job.deliveryFinish)}, condicionada a Calidad: ${job.deliveryCondition}.` }}</dd></div>
        <div v-if="job.certificateHold" class="full"><dt>Por qué no hay fecha</dt><dd>{{ job.certificateHold }}</dd></div>
        <div><dt>Objetivo</dt><dd>{{ job.targetDate?.split("-").reverse().join("/") ?? "—" }}</dd></div>
        <div v-if="(job.finalWaitMinutes ?? 0) > 0" class="full">
          <dt>Espera final de la OF</dt>
          <dd>{{ Math.round(job.finalWaitMinutes ?? 0) }} min · última fase hasta {{ fmt(job.lastPhaseEnd) }}</dd>
        </div>
      </dl>
      <CalidadFase :phase="job" />
      <EsperaCalidad v-if="!readOnly" :workOrderId="job.pkid" />

      <p v-if="before" class="note">
        <i class="pi pi-history" aria-hidden="true"></i>
        <span>Plan actual · {{ before.resource ?? "Sin máquina" }} · {{ fmt(before.start) }} → {{ fmt(before.end) }}
          <template v-if="before.operators?.length"> · {{ before.operators.join(", ") }}</template>
        </span>
      </p>
      <div v-if="blocked" class="note warning">
        <i class="pi pi-lock" aria-hidden="true"></i>
        <div>
          <strong>Bloqueada · no puede empezar todavía</strong>
          <ul v-if="blocked.reasons.length">
            <li v-for="(reason, index) in blocked.reasons" :key="index">{{ reason }}</li>
          </ul>
          <p v-if="blocked.canStartAt"><b>Inicio mínimo: {{ fmt(blocked.canStartAt) }}</b>. Se cuenta desde el fin real de lo anterior, no desde la hora planificada.</p>
          <Button v-if="needsRelease && canRelease && !readOnly" label="Revisar material y liberar" icon="pi pi-send" size="small" class="release-btn" @click="emit('release', job!.orderId)" />
        </div>
      </div>
      <p v-if="canAdvance" class="note">
        <i class="pi pi-hourglass" aria-hidden="true"></i>
        <span>Espera no obligatoria tras «{{ canAdvance.operation ?? canAdvance.code }}»<template v-if="canAdvance.childOrderCode"> de la OF hija {{ canAdvance.childOrderCode }}</template> hasta el {{ fmt(canAdvance.readyAt) }}. El plan la respeta, pero el taller puede adelantarse.</span>
      </p>
      <p v-if="job.issue" class="note warning"><i class="pi pi-exclamation-triangle" aria-hidden="true"></i>{{ job.issue }}</p>
      <p v-if="job.status === 'PAUSED' && resumeBlockReason" class="note warning">
        <i class="pi pi-exclamation-triangle" aria-hidden="true"></i>No se puede reanudar todavía: {{ resumeBlockReason }}
      </p>
      <p v-if="actionBlockReason && !readOnly" class="note warning"><i class="pi pi-user" aria-hidden="true"></i>{{ actionBlockReason }}</p>
      <p v-if="late" class="note late">
        <i class="pi pi-flag-fill" aria-hidden="true"></i>
        La OF acabaría {{ job.lateDays }} {{ job.lateDays === 1 ? "día" : "días" }} después del objetivo.
      </p>
      <p v-if="share" class="note share"><i class="pi pi-link" aria-hidden="true"></i>{{ share }}</p>

      <div v-if="!readOnly" class="actions" role="group" aria-label="Acciones de la orden de trabajo">
        <div v-if="actions.length" class="actions-main">
          <Button
            v-for="action in actions" :key="action" class="action-main"
            :label="WORK_ORDER_ACTIONS[action].label" :icon="WORK_ORDER_ACTIONS[action].icon"
            :severity="action === 'FINISH' ? 'success' : action === 'PAUSE' ? 'warn' : 'primary'"
            @click="emit('act', job.pkid, action)"
          />
        </div>
        <Button v-if="canPin" class="action-link" icon="pi pi-wrench" text size="small"
          :label="job.pinnedMachineId || job.crewFixed ? 'Cambiar máquina y operarios' : 'Fijar máquina y operarios'"
          :severity="job.machineId ? 'secondary' : 'warn'" @click="emit('pin', job)" />
        <Button v-if="canAssign" class="action-link" icon="pi pi-cog" text size="small"
          :label="job.machineId ? 'Cambiar centro de trabajo' : 'Asignar centro de trabajo'"
          :severity="job.machineId ? 'secondary' : 'warn'" @click="emit('assign', job)" />
        <Button class="action-link" label="Ver OF y trazabilidad" icon="pi pi-sitemap" text size="small"
          @click="emit('open-order', job.orderId)" />
      </div>

      <ControlesTaller v-if="!readOnly" :orderId="job.orderId" :workOrderId="job.pkid" />
      <PlanosTaller :orderId="job.orderId" />

      <DependenciasFase
        :key="job.pkid"
        :dependencies="dependencies"
        :format-date="fmt"
        collapsible
      />
    </article>
  </Drawer>
</template>

<script setup lang="ts">
import { computed, watch } from "vue";
import Button from "primevue/button";
import Drawer from "primevue/drawer";
import Tag from "primevue/tag";
import DependenciasFase from "./Pn_DependenciasFase.vue";
import PlanosTaller from "./Pn_PlanosTaller.vue";
import ControlesTaller from "@/views/Calidad/Pn_ControlesTaller.vue";
import EsperaCalidad from "./Pn_EsperaCalidad.vue";
import CalidadFase from "./Pn_CalidadFase.vue";
import type { MonitorJob } from "@/services/Fabricacion/monitorTypes";
import type { PhaseDependencies } from "@/services/Fabricacion/planDependencies";
import { WORK_ORDER_ACTIONS, WORK_ORDER_STATUS_LABELS, type WorkOrderAction } from "@/services/Fabricacion/ordersApi";

const props = defineProps<{
  readOnly?: boolean;
  job: MonitorJob | null;
  before: MonitorJob | null;
  actions: WorkOrderAction[];
  /** Si «Reanudar» no está en actions por falta de recursos vigentes (máquina/operarios), el motivo concreto. */
  resumeBlockReason?: string | null;
  blocked: { reasons: string[]; canStartAt: string | null } | null;
  share: string | null;
  duration: string;
  dependencies?: PhaseDependencies<MonitorJob>;
  canAssign: boolean;
  canPin: boolean;
  canRelease: boolean;
  /** Por qué esta persona no puede actuar en la OT. */
  actionBlockReason?: string | null;
  fmt: (value?: string | null) => string;
  barStart: (job: MonitorJob) => string | null;
  statusSeverity: (status: string) => string;
}>();
const emit = defineEmits<{
  close: [];
  act: [id: number, action: WorkOrderAction];
  pin: [job: MonitorJob];
  assign: [job: MonitorJob];
  "open-order": [id: number];
  release: [orderId: number];
}>();

/** El bloqueo es el de «no liberada al taller»: se puede resolver desde aquí con el diálogo de liberar. */
const needsRelease = computed(() => !!props.job && (props.blocked?.reasons ?? []).some((reason) => reason.includes("no está liberada al taller")));

/** La espera de la fase anterior sigue corriendo, pero el proceso no la marca como obligatoria. */
const canAdvance = computed(() => {
  const wait = props.job?.finishedWait;
  return !props.blocked && wait && !wait.waitMandatory && ["PENDING", "READY"].includes(props.job!.status) ? wait : null;
});
const status = computed(() => props.blocked ? "PENDING" : props.job?.status ?? "");
const late = computed(() => (props.job?.lateDays ?? 0) > 0);

// Al abrir otro diálogo desde una acción se respeta el foco de ese diálogo.
let trigger: HTMLElement | null = null;
watch(() => !!props.job, (visible) => {
  if (visible && document.activeElement instanceof HTMLElement) trigger = document.activeElement;
});
function restoreFocus() {
  if (document.activeElement === document.body && trigger?.isConnected) trigger.focus({ preventScroll: true });
  trigger = null;
}
</script>

<style scoped>
.release-btn { margin-top: 0.5rem; }
.ot-title, .actions { display: flex; flex-wrap: wrap; align-items: center; gap: .55rem; }
.ot-title, .ot-detail { min-width: 0; color: #233346; overflow-wrap: anywhere; }
.ot-title h2, .ot-detail :is(h3, p, dl, dd, ol) { margin: 0; }
.ot-title h2 { font-size: 1.25rem; }
.ot-detail { display: grid; grid-template-columns: minmax(0, 1fr); gap: .85rem; line-height: 1.4; }
.ot-detail header { padding-left: .85rem; border-left: 4px solid #9cc10a; }
.ot-detail header strong { font-size: 1.08rem; }
.ot-detail header p, dt { color: #526174; font-size: .92rem; }
dl { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 10rem), 1fr)); gap: .75rem; background: #f6f8f2; border-radius: .75rem; padding: 1rem; }
.full { grid-column: 1 / -1; }
dd { font-weight: 650; font-variant-numeric: tabular-nums; }
.note { display: flex; align-items: baseline; gap: .65rem; padding: .8rem; border-radius: .65rem; color: #244b74; background: #eef5fc; }
.warning { color: #764300; background: #fff3da; }
.warning ul { margin: .25rem 0 0; padding-left: 1.2rem; }
.share { color: #41571a; background: #eff6df; }
.late { color: #9c2c2c; }
.note.late { background: #fff0ef; }
.actions-main { display: flex; flex-basis: 100%; flex-wrap: wrap; gap: .45rem; padding: .5rem; border-radius: .7rem; background: #f3f8e4; border: 1px solid #d5e4a4; }
.action-main { flex: 1 1 6rem; min-height: 2.2rem; padding: .35rem .7rem; font-size: .88rem; font-weight: 700; justify-content: center; box-shadow: 0 2px 7px rgba(24, 36, 44, .2); }
.action-main:hover { box-shadow: 0 3px 10px rgba(24, 36, 44, .26); }
.action-link { justify-content: flex-start; flex-basis: 100%; text-align: left; white-space: normal; }
</style>
