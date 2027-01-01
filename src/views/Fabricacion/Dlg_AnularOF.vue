<template>
  <Dialog v-model:visible="visible" modal :header="order ? `Anular OF · ${order.code}` : 'Anular OF'" :style="{ width: 'min(760px, 97vw)' }" :draggable="false" class="kiwik-dialog">
    <div class="dlg-scroll">
      <Message severity="warn" :closable="false" icon="pi pi-exclamation-triangle">
        Solo se anulan OF confirmadas sin ejecución: ninguna OT iniciada, pausada tras arrancar o terminada, y sin partes,
        consumos ni entradas. No se revierte nada automáticamente; no cambia el pedido de venta ni la solicitud de origen.
      </Message>
      <div v-if="loading" class="anul-state"><i class="pi pi-spin pi-spinner"></i> Calculando impacto…</div>
      <div v-else-if="error" class="anul-state anul-error"><i class="pi pi-exclamation-triangle"></i> {{ error }}</div>
      <template v-else-if="impact">
        <Message v-if="impact.blockReason" severity="error" :closable="false" icon="pi pi-ban">{{ impact.blockReason }}</Message>

        <Fieldset legend="Órdenes de trabajo afectadas" class="anul-fieldset">
          <div v-if="!impact.workOrders.length" class="muted">Esta OF no tiene órdenes de trabajo.</div>
          <div v-else class="anul-chips">
            <Tag v-for="wo in impact.workOrders" :key="wo.code" :value="`${wo.code} · ${woStatusLabel(wo.status)}`" :severity="woSeverity(wo.status)" />
          </div>
        </Fieldset>

        <Fieldset legend="Reservas que se liberarían" class="anul-fieldset">
          <div v-if="!impact.reservations.length" class="muted">No hay reservas activas de componente para esta OF.</div>
          <ul v-else class="anul-list">
            <li v-for="line in impact.reservations" :key="line.productCode"><strong>{{ line.productCode }}</strong> · {{ qty(line.quantity) }}</li>
          </ul>
        </Fieldset>

        <Message v-if="impact.serials" severity="info" :closable="false" icon="pi pi-barcode">{{ impact.serials === 1 ? "La serie ya asignada" : `Las ${impact.serials} series ya asignadas` }} para sus controles previos {{ impact.serials === 1 ? "quedará bloqueada" : "quedarán bloqueadas" }} y no se reutilizará{{ impact.serials === 1 ? "" : "n" }}. Lo ensayado se conserva.</Message>

        <Fieldset legend="Vínculos" class="anul-fieldset" v-if="hasLinks">
          <ul class="anul-list">
            <li v-if="impact.requestCode">Solicitud de fabricación <strong>{{ impact.requestCode }}</strong></li>
            <li v-for="line in impact.salesOrders" :key="line.orderCode">Pedido de venta <strong>{{ line.orderCode }}</strong> ({{ line.productCode }})</li>
            <li v-if="impact.parent">OF madre <strong>{{ impact.parent.code }}</strong> · {{ ORDER_STATUS_LABELS[impact.parent.status] ?? impact.parent.status }}</li>
            <li v-for="child in impact.children" :key="child.code">OF hija <strong>{{ child.code }}</strong> · {{ ORDER_STATUS_LABELS[child.status] ?? child.status }} (no se anula ni se le liberan reservas)</li>
          </ul>
        </Fieldset>
        <div v-else class="muted anul-no-links">Sin vínculos con solicitud, pedido de venta ni otras OF.</div>

        <div class="anul-reason">
          <label for="anul-reason-field">Motivo de la anulación<span class="required">*</span></label>
          <Textarea id="anul-reason-field" v-model="reason" rows="3" maxlength="300" :disabled="!impact.eligible" placeholder="Explica por qué se anula esta OF (mínimo 5 caracteres)" />
          <small class="muted">{{ reason.length }}/300</small>
        </div>
      </template>
    </div>
    <template #footer>
      <div class="dialog-footer">
        <div class="kiwik-separator"></div>
        <div>
          <Button label="Cerrar" text severity="secondary" @click="visible = false" />
          <Button label="Anular OF" icon="pi pi-ban" severity="danger" :disabled="!canConfirm" @click="confirmVisible = true" />
        </div>
      </div>
    </template>
  </Dialog>

  <!-- Segundo paso propio de este flujo (no usa el ConfirmDialog global): una sola ventana, un solo botón de confirmar. -->
  <Dialog v-model:visible="confirmVisible" modal header="Confirmar anulación" :style="{ width: 'min(480px, 95vw)' }" :draggable="false" :closable="!cancelling" :closeOnEscape="!cancelling" class="kiwik-dialog">
    <p class="anul-confirm-text">
      ¿Anular definitivamente la OF <strong>{{ order?.code }}</strong>? Sus OT pendientes pasarán a Anuladas y se liberarán las reservas de esta OF. No se puede deshacer.
    </p>
    <template #footer>
      <div class="dialog-footer">
        <div class="kiwik-separator"></div>
        <div>
          <Button label="Volver" text severity="secondary" :disabled="cancelling" @click="confirmVisible = false" />
          <Button label="Anular OF" icon="pi pi-ban" severity="danger" :loading="cancelling" :disabled="cancelling" @click="runCancel" />
        </div>
      </div>
    </template>
  </Dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import Button from "primevue/button";
import Dialog from "primevue/dialog";
import Fieldset from "primevue/fieldset";
import Message from "primevue/message";
import Tag from "primevue/tag";
import Textarea from "primevue/textarea";
import { useToast } from "primevue/usetoast";
import { ordGet, ordMessage, ordPost, ORDER_STATUS_LABELS, WORK_ORDER_STATUS_LABELS, type ManufacturingOrder, type OrderCancelImpact } from "@/services/Fabricacion/ordersApi";

const visible = defineModel<boolean>("visible", { default: false });
const props = defineProps<{ order: { pkid: number; code: string } | null }>();
const emit = defineEmits<{ cancelled: [order: ManufacturingOrder] }>();

const toast = useToast();
const notify = (severity: "success" | "error", summary: string, detail?: string) => toast.add({ severity, summary, detail, life: severity === "error" ? 6000 : 3500 });

const loading = ref(false);
const error = ref("");
const impact = ref<OrderCancelImpact | null>(null);
const reason = ref("");
const cancelling = ref(false);
const confirmVisible = ref(false);

const hasLinks = computed(() => !!impact.value && (!!impact.value.requestCode || impact.value.salesOrders.length > 0 || !!impact.value.parent || impact.value.children.length > 0));
const canConfirm = computed(() => !!impact.value?.eligible && reason.value.trim().length >= 5 && !cancelling.value);

const woStatusLabel = (status: string) => WORK_ORDER_STATUS_LABELS[status] ?? status;
const woSeverity = (status: string) => (status === "PENDING" || status === "READY" ? "secondary" : status === "DONE" ? "success" : status === "CANCELLED" ? "secondary" : "danger");
const qty = (value: number | string) => new Intl.NumberFormat("es-ES", { maximumFractionDigits: 6 }).format(Number(value) || 0);

async function load(keepReason = false) {
  if (!props.order) return;
  loading.value = true;
  error.value = "";
  if (!keepReason) reason.value = "";
  try {
    impact.value = await ordGet<OrderCancelImpact>(`WebGetManufacturingOrderCancelImpact/${props.order.pkid}`);
  } catch (e) {
    impact.value = null;
    error.value = ordMessage(e, "No se pudo consultar el impacto de la anulación.");
  } finally {
    loading.value = false;
  }
}

async function runCancel() {
  if (!props.order || !impact.value?.eligible || reason.value.trim().length < 5) return;
  if (cancelling.value) return; // doble clic: una sola petición
  const order = props.order;
  cancelling.value = true;
  try {
    const cancelled = await ordPost<ManufacturingOrder>(`/WebCancelManufacturingOrder/${order.pkid}`, { reason: reason.value.trim() });
    notify("success", `Orden ${cancelled.code} anulada`);
    confirmVisible.value = false;
    visible.value = false;
    emit("cancelled", cancelled);
  } catch (e) {
    confirmVisible.value = false; // se vuelve al formulario con el motivo intacto
    notify("error", "No se pudo anular la OF", ordMessage(e));
    void load(true); // el bloqueo puede haber cambiado (inicio/parte simultáneo): se refresca el impacto
  } finally {
    cancelling.value = false;
  }
}

watch(visible, (open) => { if (open) { confirmVisible.value = false; void load(); } });
</script>

<style scoped>
.anul-confirm-text { margin: 0; line-height: 1.5; }
.anul-state { padding: 1.5rem; text-align: center; color: var(--p-text-muted-color, #64748b); }
.anul-error { color: var(--p-red-600, #dc2626); }
.anul-fieldset { margin-top: 1rem; }
.anul-fieldset :deep(.p-fieldset-legend) { font-size: 0.82rem; }
.anul-chips { display: flex; flex-wrap: wrap; gap: 0.4rem; }
.anul-list { margin: 0; padding-left: 1.1rem; }
.anul-list li + li { margin-top: 0.25rem; }
.anul-no-links { margin-top: 1rem; }
.anul-reason { margin-top: 1.1rem; display: flex; flex-direction: column; gap: 0.35rem; }
.anul-reason label { font-size: 0.85rem; font-weight: 600; }
.anul-reason .required { color: var(--p-red-600, #dc2626); margin-left: 0.2rem; }
.muted { color: var(--p-text-muted-color, #64748b); }
</style>
