<template>
  <Dialog v-model:visible="visible" modal :header="`Generar albarán · ${order.code || ''}`" :style="{ width: 'min(1100px, 96vw)' }" class="kiwik-dialog" :closable="!saving" :closeOnEscape="!saving">
    <div v-if="loading" class="receipt-loading"><i class="pi pi-spin pi-spinner"></i> Cargando pedido...</div>
    <div v-else class="flex flex-column gap-3">
      <Message severity="info" :closable="false" icon="pi pi-info-circle" class="receipt-note">Se creará un albarán de compra en <b>borrador</b> con las cantidades que indiques. Lo recibido se anota en el pedido cuando confirmes el albarán en Albaranes de compra. Puedes recibir el pedido en varios albaranes.</Message>
      <Message v-if="loadError" severity="error" :closable="false">{{ loadError }}</Message>
      <div class="grid">
        <div class="col-12 md:col-3"><FloatLabel variant="on"><InputText id="rc-supplier-code" v-model="supplierCode" maxlength="100" class="w-full" :disabled="saving" :invalid="supplierMissing" /><label for="rc-supplier-code">Nº albarán proveedor *</label></FloatLabel><small v-if="supplierMissing" class="receipt-error">Escribe aquí el nº del albarán que trae el proveedor.</small></div>
        <div class="col-12 md:col-3"><FloatLabel variant="on"><DatePicker id="rc-date" v-model="date" dateFormat="dd/mm/yy" showIcon class="w-full" :disabled="saving" /><label for="rc-date">Fecha de recepción</label></FloatLabel></div>
        <div class="col-12 md:col-6"><FloatLabel variant="on"><InputText id="rc-reference" v-model="reference" maxlength="145" class="w-full" :disabled="saving" /><label for="rc-reference">Referencia</label></FloatLabel></div>
      </div>
      <div class="receipt-summary">
        <div class="receipt-summary-item"><i class="pi pi-building"></i><div><small>Proveedor</small><strong>{{ order.entityName || '-' }}</strong></div></div>
        <div class="receipt-summary-item"><i class="pi pi-list"></i><div><small>Líneas a recibir</small><strong>{{ lines.length }}</strong></div></div>
        <div class="receipt-summary-item"><i class="pi pi-box"></i><div><small>Unidades que entran</small><strong>{{ qty(totalToReceive) }}</strong></div></div>
      </div>
      <DataTable :value="lines" size="small" dataKey="pkid" scrollable scrollHeight="40vh" class="receipt-lines">
        <template #empty>Este pedido no tiene líneas pendientes de recibir.</template>
        <Column header="Producto" style="min-width: 220px"><template #body="{ data }"><b>{{ data.productCode }}</b><div class="receipt-desc">{{ data.description }}</div></template></Column>
        <Column header="Pedido" style="min-width: 90px" bodyClass="text-right" headerClass="text-right"><template #body="{ data }">{{ qty(data.quantity) }}</template></Column>
        <Column header="Recibido" style="min-width: 90px" bodyClass="text-right" headerClass="text-right"><template #body="{ data }"><span :class="{ 'receipt-zero': !Number(data.received) }">{{ qty(data.received) }}</span></template></Column>
        <Column header="En borradores" style="min-width: 110px" bodyClass="text-right" headerClass="text-right"><template #body="{ data }"><span :class="{ 'receipt-zero': !Number(data.reserved) }">{{ qty(data.reserved) }}</span></template></Column>
        <Column header="Pendiente" style="min-width: 100px" bodyClass="text-right" headerClass="text-right"><template #body="{ data }"><Tag :value="qty(data.receivable)" severity="warn" rounded /></template></Column>
        <Column header="A recibir" style="min-width: 170px" bodyClass="text-right" headerClass="text-right"><template #body="{ data }">
          <InputNumber v-model="data.receiveQuantity" :maxFractionDigits="3" locale="de-DE" :disabled="saving || !(data.receivable > 0)" :invalid="!!errorOf(data)" inputClass="text-right" fluid />
          <small v-if="errorOf(data)" class="receipt-error">{{ errorOf(data) }}</small>
        </template></Column>
      </DataTable>
      <Message v-if="attempted && formError" severity="error" :closable="false">{{ formError }}</Message>
    </div>
    <template #footer>
      <div class="dialog-footer">
        <div class="kiwik-separator dialog-footer-separator"></div>
        <div class="dialog-actions">
          <Button label="Recibir todo lo pendiente" icon="pi pi-check-square" severity="secondary" text :disabled="saving || loading" @click="fillAll" />
          <Button label="Cancelar" severity="secondary" text :disabled="saving" @click="visible = false" />
          <Button label="Generar albarán" icon="pi pi-truck" :loading="saving" :disabled="loading || !!loadError" @click="generate" />
        </div>
      </div>
    </template>
  </Dialog>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import axios from 'axios';
import { useToast } from 'primevue/usetoast';
import { backendUrl } from '@/services/backendUrl';
import { useAuthStore } from '@/stores/authStore';
import { receiptFormError, receiptPayload, receiptQuantityError } from '@/services/Compras/purchaseOrders';
import Button from 'primevue/button';
import Column from 'primevue/column';
import DataTable from 'primevue/datatable';
import DatePicker from 'primevue/datepicker';
import Dialog from 'primevue/dialog';
import FloatLabel from 'primevue/floatlabel';
import InputNumber from 'primevue/inputnumber';
import InputText from 'primevue/inputtext';
import Message from 'primevue/message';
import Tag from 'primevue/tag';

/** Genera un albarán de compra en borrador desde un pedido confirmado, con recepción total o parcial. Se cierra al generar. */
const emit = defineEmits<{ generated: [payload: { pkid: number; code: string; orderId: number }] }>();
const toast = useToast();
const auth = useAuthStore();
const visible = ref(false); const loading = ref(false); const saving = ref(false); const attempted = ref(false);
const loadError = ref('');
const order = ref<any>({});
const lines = ref<any[]>([]);
const supplierCode = ref(''); const reference = ref(''); const date = ref<Date | null>(new Date());
const qty = (value: any) => new Intl.NumberFormat('de-DE', { maximumFractionDigits: 3 }).format(Number(value) || 0);
const errorOf = (line: any) => (attempted.value || line.receiveQuantity !== line.initialQuantity) ? receiptQuantityError(line.receiveQuantity, line.receivable) : '';
const totalToReceive = computed(() => lines.value.reduce((sum, line) => sum + (Number(line.receiveQuantity) || 0), 0));
const supplierMissing = computed(() => attempted.value && !supplierCode.value.trim());
const formError = computed(() => receiptFormError(supplierCode.value, lines.value));
let version = 0;

const open = async (orderId: number) => {
  const mine = ++version;
  visible.value = true; loading.value = true; saving.value = false; attempted.value = false; loadError.value = '';
  order.value = { pkid: orderId }; lines.value = []; supplierCode.value = ''; reference.value = ''; date.value = new Date();
  try {
    const { data } = await axios.get(backendUrl(`/WebGetPurchasesOrder/${orderId}`), auth.portalRequestConfig());
    if (mine !== version) return;
    order.value = data;
    // Se propone recibir todo lo pendiente; el usuario ajusta las cantidades (nunca se corrigen solas).
    lines.value = (data.lines || []).filter((l: any) => Number(l.receivable) > 0).map((l: any) => ({ ...l, receiveQuantity: Number(l.receivable), initialQuantity: Number(l.receivable) }));
    if (!lines.value.length) loadError.value = 'Este pedido no tiene cantidades pendientes de recibir.';
  } catch (e: any) {
    if (mine === version) loadError.value = typeof e.response?.data === 'string' && e.response.data ? e.response.data : 'No se pudo cargar el pedido.';
  } finally { if (mine === version) loading.value = false; }
};

const fillAll = () => { for (const line of lines.value) line.receiveQuantity = Number(line.receivable); };

const generate = async () => {
  if (saving.value) return;
  attempted.value = true;
  if (formError.value) {
    // El primer problema suele ser el nº de albarán: se lleva el cursor allí para que se vea qué falta.
    if (supplierMissing.value) document.getElementById('rc-supplier-code')?.focus();
    return;
  }
  saving.value = true;
  try {
    const { data } = await axios.post(backendUrl(`/WebGeneratePurchasesDeliveryFromOrder/${order.value.pkid}`), {
      userId: auth.user?.pkid ?? null, supplierCode: supplierCode.value.trim(), reference: reference.value || null,
      dateCreate: (date.value || new Date()).toISOString(), lines: receiptPayload(lines.value),
    }, auth.portalRequestConfig());
    visible.value = false;
    toast.add({ severity: 'success', summary: 'Albarán generado', detail: `${data.code}: queda en borrador. Confírmalo en Albaranes de compra cuando llegue la mercancía.`, life: 6000 });
    emit('generated', { pkid: data.pkid, code: data.code, orderId: order.value.pkid });
  } catch (e: any) {
    toast.add({ severity: 'error', summary: 'No se pudo generar el albarán', detail: typeof e.response?.data === 'string' && e.response.data ? e.response.data : 'Inténtalo de nuevo.', life: 7000 });
  } finally { saving.value = false; }
};

defineExpose({ open });
</script>

<style scoped>
.receipt-loading { height: 200px; display: flex; align-items: center; justify-content: center; gap: .6rem; color: var(--text-color-secondary); }
.receipt-summary { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: .75rem; padding: .75rem 1rem; border: 1px solid var(--p-content-border-color, var(--surface-200)); border-left: 4px solid #9cc10a; border-radius: 8px; background: var(--p-surface-50, var(--surface-50)); }
.receipt-summary-item { display: flex; align-items: center; gap: .75rem; }
.receipt-summary-item > i { font-size: 1.25rem; color: #7d9c08; }
.receipt-summary-item small { display: block; color: var(--text-color-secondary); }
.receipt-zero { color: var(--text-color-secondary); opacity: .6; }
.receipt-lines :deep(th.text-right .p-datatable-column-header-content) { justify-content: flex-end; }
.receipt-lines :deep(.p-datatable-column-title) { font-weight: 600; }
.receipt-desc { color: var(--text-color-secondary); font-size: .85rem; }
.receipt-error { display: block; color: #c0392b; margin-top: .2rem; }
.dialog-footer { width: 100%; }
.dialog-footer-separator { width: 100%; min-height: 1px; margin: 0 0 0.75rem; border-top: 1px solid var(--surface-300); }
.dialog-actions { display: flex; justify-content: flex-end; gap: 0.5rem; width: 100%; }
</style>
