<template>
    <Dialog v-model:visible="visible" modal maximizable header="Preparar albarán" :style="{ width: '92vw', maxWidth: '1240px' }" class="kiwik-dialog delivery-dialog" :closable="!busy" :dismissableMask="!busy">
        <div class="delivery-dialog-content">
        <div v-if="loading" class="delivery-loading" aria-busy="true">
            <Skeleton height="4.2rem" borderRadius="12px" class="mb-3" />
            <Skeleton height="2.4rem" class="mb-2" /><Skeleton height="2.4rem" class="mb-2" /><Skeleton height="2.4rem" />
        </div>
        <template v-else>
            <section v-if="lines.length" class="delivery-summary">
                <span class="delivery-summary-icon"><i class="pi pi-truck"></i></span>
                <div class="delivery-summary-main">
                    <strong>Pedido {{ data.orderCode }}<small v-if="selectedOrderIds.length > 1"> y {{ selectedOrderIds.length - 1 }} más</small></strong>
                    <span>{{ data.entityName }}</span>
                </div>
                <div class="delivery-summary-stat"><b>{{ selectedOrderIds.length }}</b><span>{{ selectedOrderIds.length === 1 ? 'pedido' : 'pedidos' }}</span></div>
                <div class="delivery-summary-stat"><b>{{ selectedLines.length }} / {{ lines.length }}</b><span>líneas a entregar</span></div>
                <div class="delivery-summary-stat"><b>{{ fmt(unitsToDeliver) }}</b><span>uds. a entregar</span></div>
                <Button v-if="availableCompatibleOrders.length" label="Añadir pedidos compatibles" icon="pi pi-plus" size="small" outlined @click="compatibleVisible=true" />
            </section>
            <p v-if="lines.length" class="delivery-hint"><i class="pi pi-info-circle"></i> Indica la cantidad que se entrega ahora. Lo que no entregues permanece pendiente para otro albarán.</p>
            <div v-if="!lines.length" class="delivery-empty">
                <i class="pi pi-inbox"></i>
                <strong>No hay nada pendiente de albarán</strong>
                <span>Este pedido no tiene líneas físicas pendientes de entregar.</span>
            </div>
            <Message v-else-if="invalidLines.length" severity="error" :closable="false" class="mb-3">La cantidad a entregar no puede superar la cantidad pendiente. Corrige las líneas marcadas antes de generar el albarán.</Message>
            <Message v-if="curingLines.length" severity="warn" :closable="false" icon="pi pi-hourglass" class="mb-3">
                <span class="curing-text">Parte de lo que vas a entregar sigue en su espera obligatoria: {{ curingLines.map(line => `${line.productCode} (${fmt(deliverableNow(line))} disponibles ahora)`).join(', ') }}. Puedes generar el borrador, pero no se podrá confirmar hasta que acabe. Para entregar ya, baja la cantidad.</span>
            </Message>
            <Message v-if="retainedLines.length" severity="warn" :closable="false" icon="pi pi-lock" class="mb-3">
                <span class="curing-text">Parte de lo que vas a entregar está retenida por certificados: {{ retainedLines.map(line => `${line.productCode} (${fmt(deliverableNow(line))} disponibles ahora)`).join(', ') }}. Puedes generar el borrador, pero no se podrá confirmar hasta que se validen. Para entregar ya, baja la cantidad.</span>
            </Message>
            <DataTable v-if="lines.length" :value="lines" size="small" scrollable scrollHeight="52vh" class="delivery-table" dataKey="lineId" :rowClass="rowClass">
                <Column field="orderCode" header="Pedido" style="min-width: 110px"><template #body="{ data: line }"><span class="delivery-order">{{ line.orderCode }}</span></template></Column>
                <Column header="Artículo" style="min-width: 250px"><template #body="{ data: line }"><div class="delivery-article-wrap"><span class="delivery-article-icon"><i class="pi pi-box"></i></span><div class="delivery-article"><strong>{{ line.productCode }}</strong><small>{{ line.description }}</small></div></div></template></Column>
                <Column v-if="hasFulfilment" header="Fabricación" style="min-width: 140px"><template #body="{ data: line }">
                    <template v-for="made in [deliveryFabrication(line)]" :key="line.lineId">
                        <div v-if="made" class="fulfilment-cell">
                            <Tag v-if="made.ready > 0" severity="success" rounded :value="`Listo ${fmt(made.ready)}`" />
                            <Tag v-if="made.waiting > 0" severity="warn" rounded icon="pi pi-hourglass" :value="`${made.waitingLabel} ${fmt(made.waiting)}`" />
                            <Tag v-if="made.inProduction > 0" severity="info" rounded :value="`En fabricación ${fmt(made.inProduction)}`" />
                            <small v-for="order in made.orders" :key="order" class="fulfilment-order">{{ order }}</small>
                        </div>
                    </template>
                </template></Column>
                <Column v-if="hasCoverage" header="Origen de lo que se entrega" style="min-width: 200px"><template #body="{ data: line }">
                    <div v-if="line.coverage" class="fulfilment-cell" :title="coverageTitle(line.coverage)">
                        <Tag v-if="Number(line.coverage.fromReserved) > 0" severity="success" rounded :value="`Reservado/fabricado ${fmt(line.coverage.fromReserved)}`" />
                        <Tag v-if="Number(line.coverage.fromFreeStock) > 0" severity="info" rounded :value="`Stock libre ${fmt(line.coverage.fromFreeStock)}`" />
                        <Tag v-if="Number(line.coverage.curing) > 0" severity="warn" rounded icon="pi pi-hourglass" :value="`En espera obligatoria ${fmt(line.coverage.curing)}`" />
                        <small v-if="Number(line.coverage.curing) > 0" class="curing-note">{{ curingWhen(line.coverage) }}</small>
                        <small v-if="line.coverage.curingAdvisory" class="curing-note"><i class="pi pi-hourglass" aria-hidden="true"></i> {{ line.coverage.curingAdvisory }}</small>
                        <Tag v-if="Number(line.coverage.retained) > 0" severity="warn" rounded icon="pi pi-lock" :value="`Retenido por certificados ${fmt(line.coverage.retained)}`" />
                        <small v-if="Number(line.coverage.retained) > 0" class="curing-note">{{ line.coverage.retainedReason }}</small>
                        <Tag v-if="Number(line.coverage.uncovered) > 0" severity="warn" rounded :value="`Sin cubrir ${fmt(line.coverage.uncovered)}`" />
                        <Tag v-if="Number(line.coverage.reservedByOthers) > 0" severity="secondary" rounded icon="pi pi-lock" :value="`Reservadas para otros ${fmt(line.coverage.reservedByOthers)}`" />
                    </div>
                </template></Column>
                <Column field="orderedQuantity" header="Pedida" headerClass="num-col" bodyClass="num-cell" style="width: 90px" />
                <Column field="deliveredQuantity" header="Entregada" headerClass="num-col" bodyClass="num-cell" style="width: 100px" />
                <Column field="pendingQuantity" header="Pendiente" headerClass="num-col" bodyClass="num-cell" style="width: 120px"><template #body="{ data: line }"><b>{{ line.pendingQuantity }}</b> <small>{{ line.uomDescription }}</small></template></Column>
                <Column header="A entregar" headerClass="num-col" style="min-width: 170px"><template #body="{ data: line }"><div class="deliver-cell"><InputNumber v-model="line.quantityToDeliver" :disabled="generating" :min="0" :maxFractionDigits="3" locale="de-DE" class="w-full" :class="{ 'has-quantity': Number(line.quantityToDeliver) > 0 }" :invalid="exceedsPending(line)" @input="validateDeliveryInput(line, $event.value)" /><small v-if="exceedsPending(line)" class="quantity-error">Supera el pendiente. Máximo: {{ line.pendingQuantity }} {{ line.uomDescription }}</small></div></template></Column>
            </DataTable>
            <div v-if="lines.length" class="delivery-totalbar"><i class="pi pi-truck"></i><span>Se entregarán <b>{{ fmt(unitsToDeliver) }}</b> unidades en <b>{{ selectedLines.length }}</b> {{ selectedLines.length === 1 ? 'línea' : 'líneas' }} del albarán.</span></div>
            <Dialog v-model:visible="compatibleVisible" modal maximizable header="Añadir pedidos compatibles" :style="{ width: '42rem' }" class="kiwik-dialog"><DataTable :value="availableCompatibleOrders" v-model:selection="compatibleSelection" dataKey="pkid" selectionMode="multiple" scrollable scrollHeight="260px"><Column selectionMode="multiple" style="width:3rem" /><Column field="code" header="Pedido" /><Column field="entityName" header="Cliente" /><Column field="totalTotal" header="Total" /></DataTable><template #footer><div class="dialog-footer"><div class="kiwik-separator dialog-footer-separator"></div><div class="dialog-footer-actions"><Button label="Cancelar" severity="secondary" text @click="compatibleVisible=false" /><Button label="Añadir seleccionados" icon="pi pi-plus" :disabled="!compatibleSelection.length" @click="addCompatible" /></div></div></template></Dialog>
        </template>
        </div>
        <template #footer><div class="dialog-footer"><div class="kiwik-separator dialog-footer-separator"></div><div class="dialog-footer-actions"><Button label="Cancelar" severity="secondary" text :disabled="busy" @click="visible = false" /><Button v-if="lines.length" label="Generar albarán" icon="pi pi-truck" :loading="generating" :disabled="busy || !hasQuantities" @click="generateDelivery" /></div></div></template>
    </Dialog>
</template>

<script setup lang="ts">
import { backendUrl } from '@/services/backendUrl';
import { deliveryFabrication } from '@/services/Ventas/deliveryFabrication';
import { computed, ref, watch } from 'vue'; import axios from 'axios';
import Button from 'primevue/button'; import Column from 'primevue/column'; import DataTable from 'primevue/datatable'; import Dialog from 'primevue/dialog'; import InputNumber from 'primevue/inputnumber'; import Message from 'primevue/message'; import Skeleton from 'primevue/skeleton'; import Tag from 'primevue/tag';
import { useToast } from 'primevue/usetoast'; import { useAuthStore } from '@/stores/authStore';
const props = defineProps<{ orderId: number | null }>(); const emit = defineEmits<{ generated: [delivery: any] }>();
const toast = useToast(); const authStore = useAuthStore();
const visible = ref(false); const loading = ref(false); const generating = ref(false); const lines = ref<any[]>([]); const data = ref<any>({}); const selectedOrderIds = ref<number[]>([]); const compatibleVisible = ref(false); const compatibleOrders = ref<any[]>([]); const compatibleSelection = ref<any[]>([]);
const busy = computed(() => loading.value || generating.value);
const hasFulfilment = computed(() => lines.value.some(line => !!line.fulfilment));
const hasCoverage = computed(() => lines.value.some(line => !!line.coverage));
const coverageTitle = (c: any) => `Reservado para este pedido o fabricado para él: ${fmt(c.fromReserved)}. Stock libre (físico menos todo lo reservado, también lo de otros pedidos): ${fmt(c.fromFreeStock)} de ${fmt(c.freeStock)} disponibles. Sin cubrir: ${fmt(c.uncovered)}.${Number(c.reservedByOthers) > 0 ? ` De ${fmt(c.physicalStock ?? 0)} en almacén, ${fmt(c.reservedByOthers)} están reservadas para otros pedidos u órdenes y no se pueden entregar con este albarán.` : ''}`;
const curingWhen = (c: any) => c.curingAvailableAt ? `Disponible desde ${c.curingAvailableAt.slice(8, 10)}/${c.curingAvailableAt.slice(5, 7)} ${c.curingAvailableAt.slice(11, 16)}` : 'La espera aún no ha empezado';
const deliverableNow = (line: any) => Number(line.coverage?.fromReserved ?? 0) + Number(line.coverage?.fromFreeStock ?? 0);
const curingLines = computed(() => lines.value.filter(line => Number(line.coverage?.curing) > 0 && Number(line.quantityToDeliver) > deliverableNow(line) + 0.0001));
const retainedLines = computed(() => lines.value.filter(line => Number(line.coverage?.retained) > 0 && Number(line.quantityToDeliver) > deliverableNow(line) + 0.0001));
const unitsToDeliver = computed(() => lines.value.reduce((total, line) => total + (Number(line.quantityToDeliver) > 0 ? Number(line.quantityToDeliver) : 0), 0));
const rowClass = (line: any) => (Number(line.quantityToDeliver) > 0 ? 'delivery-row-on' : '');
const fmt = (value: number | string) => Number(value).toLocaleString('es-ES', { maximumFractionDigits: 3 });
const availableCompatibleOrders = computed(() => compatibleOrders.value.filter(order => !selectedOrderIds.value.includes(order.pkid)));
const selectedLines = computed(() => lines.value.filter(line => Number(line.quantityToDeliver) > 0)); const hasQuantities = computed(() => selectedLines.value.length > 0);
const exceedsPending = (line: any) => Number(line.quantityToDeliver) > Number(line.pendingQuantity) + 0.0001;
const invalidLines = computed(() => lines.value.filter(exceedsPending));
const validateDeliveryInput = (line: any, value: string | number | undefined) => {
    line.quantityToDeliver = value === undefined || value === '' ? null : Number(value);
};
const addOrderLines = async (orderId: number) => { if (selectedOrderIds.value.includes(orderId)) return; const result = await axios.get(backendUrl(`/WebGetSalesOrderDeliveryLines/${orderId}`)); if (!data.value.orderCode) data.value = result.data; selectedOrderIds.value.push(orderId); lines.value.push(...(result.data.lines ?? []).map((line: any) => ({ ...line, quantityToDeliver: Number(line.quantityToDeliver ?? 0) }))); };
const open = async (orderId: number) => { visible.value = true; loading.value = true; lines.value = []; selectedOrderIds.value = []; data.value = {}; compatibleOrders.value = []; compatibleSelection.value = []; try { await addOrderLines(orderId); /* Agrupar con otros pedidos es opcional: sin acceso a Pedidos se prepara solo este. */ compatibleOrders.value = await axios.get(backendUrl(`/WebGetCompatibleSalesOrders/${orderId}`)).then((result) => result.data ?? [], () => []); } catch (e: any) { visible.value = false; toast.add({ severity: 'error', summary: 'No se pudo preparar el albarán', detail: typeof e.response?.data === 'string' && e.response.data ? e.response.data : 'Inténtalo de nuevo.', life: 5000 }); } finally { loading.value = false; } };
const addCompatible = async () => { loading.value=true; try { for (const order of compatibleSelection.value) await addOrderLines(order.pkid); compatibleVisible.value=false; } finally { loading.value=false; } };
const generateDelivery = async () => {
    if (!hasQuantities.value || generating.value) return;
    if (invalidLines.value.length) {
        const line = invalidLines.value[0];
        toast.add({ severity: 'error', summary: 'Cantidad superior a la pendiente', detail: `${line.description}: el máximo que puedes entregar es ${line.pendingQuantity} ${line.uomDescription || ''}. No se ha generado ningún albarán.`, life: 5500 });
        return;
    }
    generating.value = true;
    try {
        const result = await axios.post(backendUrl(`/WebCreateSalesDelivery`), {
            userId: authStore.user?.pkid ?? null,
            lines: selectedLines.value.map(line => ({ lineId: line.lineId, quantity: Number(line.quantityToDeliver) }))
        });
        toast.add({ severity: 'success', summary: 'Albarán generado', detail: `Se ha creado ${result.data.code} con ${result.data.lineCount} línea(s) de ${result.data.orderCount} pedido(s).`, life: 4500 });
        visible.value = false; emit('generated', result.data);
    } catch (error: any) {
        const detail = typeof error.response?.data === 'string' ? error.response.data : 'No se pudo generar el albarán. Revisa las cantidades e inténtalo de nuevo.';
        toast.add({ severity: 'error', summary: 'No se pudo generar el albarán', detail, life: 5000 });
    } finally { generating.value = false; }
};
watch(() => props.orderId, value => { if (value && visible.value) open(value); }); defineExpose({ open });
</script>

<style scoped>
.delivery-dialog-content { min-height: min(62vh, 580px); display: flex; flex-direction: column; gap: .15rem; }
.delivery-loading { padding: .25rem 0; }
.delivery-summary { display: flex; align-items: center; gap: 1.25rem; padding: .85rem 1.1rem; margin-bottom: .6rem; border: 1px solid #dfe9bd; border-left: 4px solid #9cc10a; border-radius: 12px; background: linear-gradient(90deg, #f6faea, var(--p-surface-0, #fff)); }
.delivery-summary-icon { display: inline-flex; align-items: center; justify-content: center; width: 2.6rem; height: 2.6rem; border-radius: 50%; background: #9cc10a; color: #fff; font-size: 1.15rem; flex: none; }
.delivery-summary-main { display: flex; flex-direction: column; min-width: 0; margin-right: auto; }
.delivery-summary-main strong { font-size: 1.05rem; color: var(--p-text-color, #1f2937); }
.delivery-summary-main strong small { font-weight: 500; color: var(--p-text-muted-color, #6b7280); }
.delivery-summary-main span { color: var(--p-text-muted-color, #6b7280); font-size: .88rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.delivery-summary-stat { display: flex; flex-direction: column; align-items: center; line-height: 1.15; padding: 0 .5rem; }
.delivery-summary-stat b { font-size: 1.2rem; color: #5f7d06; }
.delivery-summary-stat span { font-size: .72rem; color: var(--p-text-muted-color, #6b7280); }
.delivery-hint { display: flex; align-items: center; gap: .4rem; margin: 0 0 .75rem; color: var(--p-text-muted-color, #6b7280); font-size: .82rem; }
.delivery-hint i { color: #7d9e0b; }
.delivery-empty { display: flex; flex-direction: column; align-items: center; gap: .3rem; padding: 2.5rem 1rem; text-align: center; color: var(--p-text-muted-color, #6b7280); }
.delivery-empty i { font-size: 2.2rem; color: #b8c97a; margin-bottom: .3rem; }
.delivery-empty strong { color: var(--p-text-color, #1f2937); }
.delivery-order { font-weight: 600; white-space: nowrap; }
.delivery-article { display: flex; flex-direction: column; }
.delivery-article strong { white-space: nowrap; }
.delivery-article small { color: var(--p-text-muted-color, #6b7280); }
.delivery-table :deep(.p-datatable-column-header-content) { white-space: nowrap; }
.delivery-table :deep(.num-col .p-datatable-column-header-content) { justify-content: flex-end; }
.delivery-table :deep(.num-cell) { text-align: right; font-variant-numeric: tabular-nums; }
.delivery-table :deep(.p-datatable-tbody > tr > td) { vertical-align: middle; padding-top: .65rem; padding-bottom: .65rem; }
.deliver-cell { display: flex; flex-direction: column; align-items: flex-end; }
.deliver-cell :deep(.p-inputnumber-input) { text-align: right; font-weight: 600; }
.deliver-cell :deep(.has-quantity .p-inputnumber-input) { border-color: #9cc10a; background: #f6faea; }
.quantity-error { display:block; margin-top:.25rem; color:var(--p-red-600,#dc2626); font-size:.72rem; font-weight:600; text-align: right; }
.dialog-footer { width: 100%; }.dialog-footer-separator { width: 100%; min-height: 1px; margin: 0 0 .75rem; }.dialog-footer-actions { display: flex; justify-content: flex-end; gap: .5rem; }
.fulfilment-cell { display:flex; flex-wrap:wrap; gap:.25rem; }
.fulfilment-order { flex-basis: 100%; color: var(--p-text-muted-color); }
.curing-note { flex-basis: 100%; color: #764300; }
.curing-text { color: #764300; }
@media (max-width: 760px) { .delivery-summary { flex-wrap: wrap; gap: .75rem; } .delivery-summary-main { flex-basis: 60%; } }
.delivery-summary { padding: 1rem 1.2rem; box-shadow: 0 4px 14px rgba(120, 150, 10, .08); }
.delivery-summary-icon { width: 3rem; height: 3rem; font-size: 1.3rem; box-shadow: 0 3px 8px rgba(120, 150, 10, .35); }
.delivery-summary-stat { min-width: 5.4rem; padding: .5rem .9rem; border: 1px solid #e3ecc4; border-radius: 10px; background: #fff; }
.delivery-order { display: inline-block; padding: .2rem .65rem; border-radius: 999px; background: #eef5d3; color: #4a6405; font-size: .82rem; }
.delivery-article-wrap { display: flex; align-items: center; gap: .65rem; }
.delivery-article-icon { display: inline-flex; align-items: center; justify-content: center; flex: none; width: 2.1rem; height: 2.1rem; border-radius: 9px; background: #f1f6df; color: #7d9e0b; }
.delivery-table :deep(.p-datatable-thead > tr > th) { background: #f4f7e8; color: #4a5a1a; font-weight: 700; font-size: .8rem; }
.delivery-table :deep(tr.delivery-row-on > td) { background: #f8fbee; }
.delivery-totalbar { display: flex; align-items: center; gap: .6rem; margin-top: auto; padding: .75rem 1rem; border: 1px dashed #cfe08a; border-radius: 10px; background: #f6faea; color: #4a5a1a; font-size: .9rem; }
.delivery-totalbar i { color: #7d9e0b; font-size: 1.1rem; }
.delivery-totalbar b { color: #3f5208; }
</style>
<style>
.delivery-dialog.kiwik-dialog { height: min(88vh, 860px); }
.delivery-dialog.kiwik-dialog.p-dialog-maximized { height: 100vh; }
.delivery-dialog.kiwik-dialog .p-dialog-content { display: block !important; height: auto !important; min-height: 0 !important; overflow-y: auto !important; flex: 1 1 auto !important; }
</style>
