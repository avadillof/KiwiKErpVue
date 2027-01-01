<template>
  <Dialog v-model:visible="visible" modal class="kiwik-dialog" :style="{ width: 'min(1080px, 96vw)' }" :draggable="false">
    <template #header>
      <div v-if="row" class="p-dialog-title ot-title">
        <span>{{ row.code }}</span>
        <Tag :value="WORK_ORDER_STATUS_LABELS[row.status] ?? row.status" :severity="workOrderSeverity(row.status)" />
        <Tag v-if="row.atRisk" value="En riesgo" severity="danger" />
      </div>
    </template>

    <article v-if="row" class="ot-detail">
      <header>
        <span class="ot-name"><strong>{{ row.operation }}</strong><small>{{ row.orderCode }}, {{ row.productCode }}{{ row.productDescription ? `, ${row.productDescription}` : "" }}</small></span>
        <span v-if="planned" class="ot-when"><b>{{ planText }}</b></span>
      </header>

      <!-- Lo que impide o condiciona trabajar se ve siempre, en cualquier apartado. -->
      <div v-if="row.releaseBlocked" class="note warning">
        <i class="pi pi-lock" aria-hidden="true"></i>
        <div>
          <strong>Sin liberar al taller</strong>
          <MotivosBloqueo :reasons="row.releaseBlockReason ? [row.releaseBlockReason] : []" />
          <small>No se puede iniciar hasta que Planificación reserve el material y libere la OF. Una compra prevista no habilita el inicio.</small>
        </div>
      </div>
      <div v-if="others.length || row.canStartAt" class="note warning">
        <i class="pi pi-hourglass" aria-hidden="true"></i>
        <div>
          <strong v-if="others.length">{{ row.releaseBlocked ? "También espera a:" : "Bloqueada: no puede empezar todavía" }}</strong>
          <MotivosBloqueo v-if="others.length" :reasons="others" />
          <p v-if="row.canStartAt"><b>Inicio mínimo: {{ formatDateTime(row.canStartAt) }}</b>. Se cuenta desde el fin real de lo anterior, no desde la hora planificada.</p>
        </div>
      </div>
      <p v-if="row.status === 'PAUSED' && row.resumeBlockReason" class="note warning"><i class="pi pi-exclamation-triangle" aria-hidden="true"></i>{{ row.resumeBlockReason }}</p>
      <p v-if="row.actionBlockReason" class="note warning"><i class="pi pi-user" aria-hidden="true"></i>{{ row.actionBlockReason }}</p>

      <SeccionesFicha v-model="section" :sections="sections" fixedHeight>
        <template #plan>
          <dl>
            <div><dt><i class="pi pi-wrench" aria-hidden="true"></i> Centro de trabajo</dt><dd>{{ row.workCenter ?? "Sin centro" }}</dd></div>
            <div v-if="planned" class="wide"><dt><i class="pi pi-calendar-clock" aria-hidden="true"></i> Horario previsto</dt><dd>{{ planText }}</dd></div>
          </dl>
          <h4>La orden de fabricación</h4>
          <dl>
            <div><dt><i class="pi pi-bullseye" aria-hidden="true"></i> Objetivo</dt><dd>{{ formatDate(row.targetDate) }}</dd></div>
            <div><dt><i class="pi pi-sort-amount-up" aria-hidden="true"></i> Prioridad</dt><dd>{{ row.priorityLabel }}</dd></div>
            <div><dt><i class="pi pi-box" aria-hidden="true"></i> Cantidad</dt><dd>{{ formatQuantity(row.quantity) }}</dd></div>
          </dl>
          <div v-if="row.marginNotes?.length" class="ot-notes">
            <p v-for="note in row.marginNotes" :key="note" class="note"><i class="pi pi-hourglass" aria-hidden="true"></i><span>Espera no obligatoria: {{ note }}</span></p>
          </div>
        </template>
        <template #progress>
          <div v-if="advancing" class="ot-progress">
            <dl>
              <div><dt>Planificadas</dt><dd>{{ formatQuantity(row.plannedQuantity) }}</dd></div>
              <div><dt>Registradas</dt><dd>{{ formatQuantity(row.reportedQuantity) }}</dd></div>
              <div><dt>Pendientes</dt><dd>{{ formatQuantity(row.pendingQuantity) }}</dd></div>
              <div v-if="Number(row.scrappedQuantity)" class="scrap"><dt>Desechadas</dt><dd>{{ formatQuantity(row.scrappedQuantity) }}</dd></div>
            </dl>
            <ProgressBar :value="percent" :showValue="false" class="ot-bar" :aria-label="`${percent} % registrado`" />
          </div>
          <template v-if="row.reports?.length">
            <h4>Partes</h4>
            <ul class="ot-lines"><li v-for="(report, i) in row.reports" :key="i"><b>+{{ formatQuantity(report.quantity) }}</b><small>{{ formatDateTime(report.at) }}, {{ report.user }}</small><small v-if="report.serials">Series: {{ report.serials }}</small></li></ul>
          </template>
          <template v-if="row.startedAt || row.events?.length">
            <h4>Historial</h4>
            <ul class="ot-lines">
              <template v-if="row.events?.length"><li v-for="(event, i) in row.events" :key="i"><b>{{ WORK_ORDER_ACTION_LABELS[event.action] ?? event.action }}</b><small>{{ formatDateTime(event.at) }}, {{ event.user }}</small><small v-if="event.reason">{{ event.reason }}</small></li></template>
              <li v-else><b>Iniciada</b><small>{{ formatDateTime(row.startedAt) }}, {{ row.startedBy }}</small></li>
            </ul>
          </template>
          <p v-if="!advancing && !row.reports?.length && !row.startedAt && !row.events?.length" class="ot-none"><i class="pi pi-chart-bar" aria-hidden="true"></i>Todavía no se ha empezado.</p>
        </template>
        <template #quality>
          <div class="ot-quality">
            <EsperaCalidad :workOrderId="row.pkid" />
            <ControlesTaller v-if="row.qualityControls" :orderId="row.orderId" :workOrderId="row.pkid" :phase="row" @loaded="controls = $event" />
            <CalidadFase :phase="{ ...row, ...times }" :plain="!!row.qualityControls && !!controls" />
          </div>
          <p v-if="!hasQuality" class="ot-none"><i class="pi pi-verified" aria-hidden="true"></i>Esta orden no tiene controles, ensayos ni certificados que seguir.</p>
        </template>
        <template #drawings>
          <PlanosTaller :orderId="row.orderId" @loaded="drawings = $event" />
          <p v-if="drawings === 0" class="ot-none"><i class="pi pi-compass" aria-hidden="true"></i>Esta orden no tiene planos que se vean en el taller.</p>
        </template>
      </SeccionesFicha>
    </article>

    <template #footer>
      <div class="dialog-footer">
        <div class="kiwik-separator"></div>
        <div v-if="row" class="ot-actions" role="group" aria-label="Acciones de la orden de trabajo">
          <span class="ot-more">
            <Button v-if="canAssign" :label="row.workCenter ? 'Cambiar centro de trabajo' : 'Asignar centro de trabajo'" icon="pi pi-cog" text size="small" :severity="row.workCenter ? 'secondary' : 'warn'" @click="emit('assign', row.pkid)" />
            <Button label="Ver OF y trazabilidad" icon="pi pi-sitemap" text size="small" severity="secondary" @click="emit('open-order', row.orderId)" />
          </span>
          <span class="ot-main">
            <Button label="Cerrar" text severity="secondary" @click="visible = false" />
            <Button v-for="action in row.actions" :key="action" :label="WORK_ORDER_ACTIONS[action].label" :icon="WORK_ORDER_ACTIONS[action].icon"
              :severity="action === 'FINISH' ? 'success' : action === 'PAUSE' ? 'warn' : 'primary'" :loading="acting" @click="emit('act', row, action)" />
            <Button v-if="!row.actions.length" :label="idleLabel" icon="pi pi-lock" severity="secondary" disabled />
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
import ProgressBar from "primevue/progressbar";
import Tag from "primevue/tag";
import SeccionesFicha from "@/views/Frm_Products/Pn_SeccionesFicha.vue";
import ControlesTaller from "@/views/Calidad/Pn_ControlesTaller.vue";
import CalidadFase from "./Pn_CalidadFase.vue";
import EsperaCalidad from "./Pn_EsperaCalidad.vue";
import MotivosBloqueo from "./Pn_MotivosBloqueo.vue";
import PlanosTaller from "./Pn_PlanosTaller.vue";
import { progressText, type PhaseQuality } from "@/services/Fabricacion/phaseQuality";
import { milestones } from "@/services/Fabricacion/qualityMilestones";
import { otherBlockReasons } from "@/services/Fabricacion/releaseStage";
import { WORK_ORDER_ACTIONS, WORK_ORDER_ACTION_LABELS, WORK_ORDER_STATUS_LABELS, formatQuantity, workOrderSeverity, type WorkOrderAction, type WorkOrderRow } from "@/services/Fabricacion/ordersApi";
import type { FichaSection } from "@/services/Productos/fichaSections";

/** Ficha de una OT desde la Lista y la Planificación. Misma disposición que la del Cronograma. */
const props = defineProps<{
  row: WorkOrderRow | null;
  /** Hora y máquina que le da el plan. */
  planText: string;
  times: PhaseQuality;
  canAssign: boolean;
  acting: boolean;
  /** Por qué no se puede hacer nada con ella ahora. */
  idleLabel: string;
  percent: number;
  formatDate: (value: string | null) => string;
  formatDateTime: (value: string | null) => string;
}>();
const visible = defineModel<boolean>("visible", { required: true });
const emit = defineEmits<{ act: [row: WorkOrderRow, action: WorkOrderAction]; assign: [id: number]; "open-order": [orderId: number] }>();

const section = ref("plan");
/** Lo da su panel al cargar. Nulo: todavía no se sabe. */
const drawings = ref<number | null>(null);
watch(visible, (open) => { if (open) section.value = "plan"; else drawings.value = null; });
watch(() => props.row?.pkid, () => { section.value = "plan"; });
watch(() => props.row?.orderId, () => { drawings.value = null; });

const planned = computed(() => !!props.row && props.row.status !== "DONE" && props.row.status !== "CANCELLED");
const advancing = computed(() => !!props.row && (props.row.status === "IN_PROGRESS" || props.row.status === "PAUSED" || Number(props.row.reportedQuantity) > 0));
const others = computed(() => (props.row ? otherBlockReasons(props.row.blockReasons, props.row.releaseBlockReason).map((t) => t.charAt(0).toUpperCase() + t.slice(1)) : []));
const inspections = computed(() => milestones.value.filter((m) => m.workOrderId === props.row?.pkid || m.waiting.some((p) => p.id === props.row?.pkid)).length);
const controls = ref(0);
const hasQuality = computed(() => !!(props.row?.qualityControls || props.row?.tests || props.row?.documents?.length || inspections.value));
const sections = computed<FichaSection[]>(() => {
  const r = props.row, documents = r?.documents?.length ?? 0;
  return [
    { key: "plan", group: "Esta fase", label: "Plan y tiempos", icon: "pi pi-calendar-clock", description: "Dónde y cuándo se hace, y cómo va su orden.", status: r ? WORK_ORDER_STATUS_LABELS[r.status] ?? r.status : undefined, warn: !!r?.releaseBlocked || others.value.length > 0 },
    { key: "progress", group: "Esta fase", label: "Avance e historial", icon: "pi pi-chart-bar", description: "Lo que se ha registrado, cuándo y quién.", status: advancing.value ? `${formatQuantity(r!.reportedQuantity)} de ${formatQuantity(r!.plannedQuantity)}` : r?.startedAt ? "Con historial" : "Sin empezar" },
    { key: "quality", group: "Esta fase", label: "Calidad", icon: "pi pi-verified", description: "Controles, ensayos, inspecciones y certificados.", status: r?.tests ? progressText(r.tests) : documents ? `${documents} ${documents === 1 ? "documento" : "documentos"}` : hasQuality.value ? "Con controles" : "Nada que seguir" },
    { key: "drawings", group: "Su orden", label: "Planos", icon: "pi pi-compass", description: "Los planos con los que se fabrica esta orden.", status: drawings.value == null ? undefined : drawings.value ? `${drawings.value} ${drawings.value === 1 ? "plano" : "planos"}` : "Ninguno" },
  ];
});
</script>

<style scoped src="./fichaOT.css"></style>
