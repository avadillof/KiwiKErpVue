<template>
  <Dialog
    :visible="!!job" modal class="kiwik-dialog" :style="{ width: 'min(1080px, 96vw)' }" :draggable="false"
    :closeButtonProps="{ 'aria-label': 'Cerrar detalle', text: true, rounded: true, severity: 'secondary' }"
    @update:visible="emit('close')" @after-hide="restoreFocus"
  >
    <template #header>
      <div v-if="job" class="p-dialog-title ot-title">
        <span>{{ job.code }}</span>
        <Tag :severity="readOnly ? 'warn' : statusSeverity(status)" :value="readOnly ? 'Escenario simulado' : (WORK_ORDER_STATUS_LABELS[status] ?? status)" />
      </div>
    </template>

    <article v-if="job" class="ot-detail">
      <header>
        <span class="ot-name"><strong>{{ job.operation ?? "Fase sin nombre" }}</strong><small>{{ job.orderCode }}, {{ job.productCode }}</small></span>
        <span class="ot-when"><b>{{ fmt(barStart(job)) }}</b><i class="pi pi-arrow-right" aria-label="hasta"></i><b>{{ fmt(job.end) }}</b><small>{{ duration }}</small></span>
      </header>

      <!-- Lo que impide o condiciona trabajar se ve siempre, en cualquier apartado. -->
      <div v-if="blocked" class="note warning">
        <i class="pi pi-lock" aria-hidden="true"></i>
        <div>
          <strong>Bloqueada: no puede empezar todavía</strong>
          <ul v-if="blocked.reasons.length">
            <li v-for="(reason, index) in blocked.reasons" :key="index">{{ reason }}</li>
          </ul>
          <p v-if="blocked.canStartAt"><b>Inicio mínimo: {{ fmt(blocked.canStartAt) }}</b>. Se cuenta desde el fin real de lo anterior, no desde la hora planificada.</p>
          <Button v-if="needsRelease && canRelease && !readOnly" label="Revisar material y liberar" icon="pi pi-send" size="small" class="release-btn" @click="emit('release', job!.orderId)" />
        </div>
      </div>
      <p v-if="job.issue" class="note warning"><i class="pi pi-exclamation-triangle" aria-hidden="true"></i>{{ job.issue }}</p>
      <p v-if="job.status === 'PAUSED' && resumeBlockReason" class="note warning">
        <i class="pi pi-exclamation-triangle" aria-hidden="true"></i>No se puede reanudar todavía: {{ resumeBlockReason }}
      </p>
      <p v-if="actionBlockReason && !readOnly" class="note warning"><i class="pi pi-user" aria-hidden="true"></i>{{ actionBlockReason }}</p>
      <p v-if="late" class="note late">
        <i class="pi pi-flag-fill" aria-hidden="true"></i>
        La OF acabaría {{ job.lateDays }} {{ job.lateDays === 1 ? "día" : "días" }} después del objetivo.
      </p>

      <SeccionesFicha v-model="section" :sections="sections" fixedHeight>
        <template #plan>
          <dl>
            <div><dt><i class="pi pi-wrench" aria-hidden="true"></i> Máquina</dt><dd>{{ job.resource ?? "Sin máquina" }}</dd></div>
            <div><dt><i class="pi pi-users" aria-hidden="true"></i> Operarios, {{ (job.operatorsNeeded ?? 1) === 1 ? "hace falta 1" : `hacen falta ${job.operatorsNeeded}` }}</dt><dd>{{ job.operators?.length ? job.operators.join(", ") : "Sin asignar" }}</dd></div>
            <div><dt><i class="pi pi-play" aria-hidden="true"></i> {{ (job.status === "IN_PROGRESS" || job.status === "DONE") && job.startedAt ? "Inicio real" : "Inicio previsto" }}</dt><dd>{{ fmt(barStart(job)) }}</dd></div>
            <div><dt><i class="pi pi-stop" aria-hidden="true"></i> {{ job.status === "DONE" ? "Fin real" : "Fin previsto" }}</dt><dd>{{ fmt(job.end) }}</dd></div>
            <div><dt><i class="pi pi-clock" aria-hidden="true"></i> Duración entre inicio y fin</dt><dd>{{ duration }}</dd></div>
            <div v-if="job.reservedDay"><dt><i class="pi pi-calendar" aria-hidden="true"></i> Desde el día reservado</dt><dd>{{ job.reservedDay.split("-").reverse().join("/") }}</dd></div>
          </dl>
          <h4>La orden de fabricación</h4>
          <dl>
            <div><dt><i class="pi pi-bullseye" aria-hidden="true"></i> Objetivo</dt><dd>{{ job.targetDate?.split("-").reverse().join("/") ?? "—" }}</dd></div>
            <div v-if="job.status !== 'DONE'"><dt><i class="pi pi-flag" aria-hidden="true"></i> Fin de la OF</dt><dd v-if="job.certificateHold">Sin previsión</dd><dd v-else :class="{ late }">{{ fmt(job.orderFinish) }}</dd></div>
            <div v-if="(job.finalWaitMinutes ?? 0) > 0"><dt><i class="pi pi-hourglass" aria-hidden="true"></i> Espera final de la OF</dt><dd>{{ Math.round(job.finalWaitMinutes ?? 0) }} min, última fase hasta {{ fmt(job.lastPhaseEnd) }}</dd></div>
            <div v-if="job.certificateHold" class="full"><dt><i class="pi pi-question-circle" aria-hidden="true"></i> Por qué no hay fecha</dt><dd>{{ job.certificateHold }}</dd></div>
            <div v-else-if="job.deliveryHold || job.deliveryCondition" class="full"><dt><i class="pi pi-truck" aria-hidden="true"></i> Entrega</dt><dd>{{ job.deliveryHold ?? `${fmt(job.deliveryFinish)}, condicionada a Calidad: ${job.deliveryCondition}.` }}</dd></div>
          </dl>
          <div v-if="before || canAdvance || share" class="ot-notes">
            <p v-if="before" class="note">
              <i class="pi pi-history" aria-hidden="true"></i>
              <span>Plan actual: {{ before.resource ?? "Sin máquina" }}, {{ fmt(before.start) }} → {{ fmt(before.end) }}<template v-if="before.operators?.length">, {{ before.operators.join(", ") }}</template></span>
            </p>
            <p v-if="canAdvance" class="note">
              <i class="pi pi-hourglass" aria-hidden="true"></i>
              <span>Espera no obligatoria tras «{{ canAdvance.operation ?? canAdvance.code }}»<template v-if="canAdvance.childOrderCode"> de la OF hija {{ canAdvance.childOrderCode }}</template> hasta el {{ fmt(canAdvance.readyAt) }}. El plan la respeta, pero el taller puede adelantarse.</span>
            </p>
            <p v-if="share" class="note share"><i class="pi pi-link" aria-hidden="true"></i>{{ share }}</p>
          </div>
        </template>
        <template #quality>
          <div class="ot-quality">
            <EsperaCalidad v-if="!readOnly" :workOrderId="job.pkid" />
            <ControlesTaller v-if="!readOnly" :orderId="job.orderId" :workOrderId="job.pkid" :phase="job" @loaded="controls = $event" />
            <CalidadFase :phase="job" :plain="!readOnly && !!controls" />
          </div>
          <p v-if="(readOnly || controls === 0) && !job.tests && !job.documents?.length && !inspected" class="ot-none"><i class="pi pi-verified" aria-hidden="true"></i>Esta orden no tiene controles, ensayos ni certificados que seguir.</p>
        </template>
        <template #drawings>
          <PlanosTaller :orderId="job.orderId" @loaded="drawings = $event" />
          <p v-if="drawings === 0" class="ot-none"><i class="pi pi-compass" aria-hidden="true"></i>Esta orden no tiene planos que se vean en el taller.</p>
        </template>
        <template #phases>
          <DependenciasFase v-if="linked" :key="job.pkid" :dependencies="dependencies" :format-date="fmt" class="ot-phases" />
          <p v-else class="ot-none"><i class="pi pi-sitemap" aria-hidden="true"></i>No espera a ninguna fase y ninguna depende de ella.</p>
        </template>
      </SeccionesFicha>
    </article>

    <template #footer>
      <div class="dialog-footer">
        <div class="kiwik-separator"></div>
        <div v-if="job" class="ot-actions" role="group" aria-label="Acciones de la orden de trabajo">
          <span class="ot-more">
            <template v-if="!readOnly">
              <Button v-if="canPin" icon="pi pi-wrench" text size="small"
                :label="job.pinnedMachineId || job.crewFixed ? 'Cambiar máquina y operarios' : 'Fijar máquina y operarios'"
                :severity="job.machineId ? 'secondary' : 'warn'" @click="emit('pin', job)" />
              <Button v-if="canAssign" icon="pi pi-cog" text size="small"
                :label="job.machineId ? 'Cambiar centro de trabajo' : 'Asignar centro de trabajo'"
                :severity="job.machineId ? 'secondary' : 'warn'" @click="emit('assign', job)" />
              <Button label="Ver OF y trazabilidad" icon="pi pi-sitemap" text size="small" severity="secondary" @click="emit('open-order', job.orderId)" />
            </template>
          </span>
          <span class="ot-main">
            <Button label="Cerrar" text severity="secondary" @click="emit('close')" />
            <template v-if="!readOnly">
              <Button
                v-for="action in actions" :key="action"
                :label="WORK_ORDER_ACTIONS[action].label" :icon="WORK_ORDER_ACTIONS[action].icon"
                :severity="action === 'FINISH' ? 'success' : action === 'PAUSE' ? 'warn' : 'primary'"
                @click="emit('act', job.pkid, action)"
              />
            </template>
          </span>
        </div>
      </div>
    </template>
  </Dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import Button from "primevue/button";
import Dialog from "primevue/dialog";
import Tag from "primevue/tag";
import SeccionesFicha from "@/views/Frm_Products/Pn_SeccionesFicha.vue";
import DependenciasFase from "./Pn_DependenciasFase.vue";
import PlanosTaller from "./Pn_PlanosTaller.vue";
import ControlesTaller from "@/views/Calidad/Pn_ControlesTaller.vue";
import EsperaCalidad from "./Pn_EsperaCalidad.vue";
import CalidadFase from "./Pn_CalidadFase.vue";
import { milestones } from "@/services/Fabricacion/qualityMilestones";
import { progressText } from "@/services/Fabricacion/phaseQuality";
import type { FichaSection } from "@/services/Productos/fichaSections";
import type { MonitorJob } from "@/services/Fabricacion/monitorTypes";
import type { PhaseDependencies } from "@/services/Fabricacion/planDependencies";
import { WORK_ORDER_ACTIONS, WORK_ORDER_STATUS_LABELS, type WorkOrderAction } from "@/services/Fabricacion/ordersApi";

/** Ficha de una OT desde el Secuenciador. Arriba lo que impide trabajar, a un lado los apartados y abajo lo que se puede hacer. */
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

const section = ref("plan");
/** Los dan sus paneles al cargar. Nulo: todavía no se sabe. */
const controls = ref<number | null>(null);
const drawings = ref<number | null>(null);
watch(() => props.job?.pkid, () => { section.value = "plan"; });
watch(() => props.job?.orderId, () => { controls.value = drawings.value = null; });
/** Espera a una inspección externa o tiene la suya. */
const inspected = computed(() => !props.readOnly && milestones.value.some((m) => m.workOrderId === props.job?.pkid || m.waiting.some((p) => p.id === props.job?.pkid)));
const linked = computed(() => (props.dependencies?.previous.length ?? 0) + (props.dependencies?.next.length ?? 0) > 0);
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const sections = computed<FichaSection[]>(() => {
  const j = props.job, before = props.dependencies?.previous.length ?? 0, after = props.dependencies?.next.length ?? 0;
  const documents = j?.documents?.length ?? 0;
  const quality = j?.tests ? progressText(j.tests) : documents ? plural(documents, "documento", "documentos") : controls.value ? plural(controls.value, "control", "controles") : controls.value === 0 || props.readOnly ? "Nada que seguir" : undefined;
  return [
    { key: "plan", group: "Esta fase", label: "Plan y tiempos", icon: "pi pi-calendar-clock", description: "Quién la hace, dónde y cuándo, y cómo va su orden.", status: WORK_ORDER_STATUS_LABELS[status.value] ?? status.value, warn: !!props.blocked || late.value },
    { key: "quality", group: "Esta fase", label: "Calidad", icon: "pi pi-verified", description: "Controles, ensayos, inspecciones y certificados.", status: j?.certificateHold ? "Impide dar fecha" : quality, warn: !!j?.certificateHold },
    { key: "drawings", group: "Su orden", label: "Planos", icon: "pi pi-compass", description: "Los planos con los que se fabrica esta orden.", status: drawings.value == null ? undefined : drawings.value ? plural(drawings.value, "plano", "planos") : "Ninguno" },
    { key: "phases", group: "Su orden", label: "Fases relacionadas", icon: "pi pi-sitemap", description: "Las que tienen que terminar antes y las que esperan a esta.", status: linked.value ? [before ? `${before} antes` : "", after ? `${after} después` : ""].filter(Boolean).join(", ") : "Ninguna" },
  ];
});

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

<style scoped src="./fichaOT.css"></style>
