<template>
  <InputGroup>
    <InputText :modelValue="label" readonly :placeholder="supplierId ? 'Seleccionar producto...' : 'Selecciona primero el proveedor'" :disabled="disabled || !supplierId" class="w-full" @click="open" />
    <Button icon="pi pi-search" severity="secondary" :disabled="disabled || !supplierId" @click="open" />
    <Button icon="pi pi-times" severity="danger" text :disabled="disabled || !supplierId" @click="clear" />
  </InputGroup>
  <Dialog v-model:visible="visible" :closable="!selecting" modal header="Productos que se pueden pedir a este proveedor" :style="{ width: 'min(1100px, 96vw)', height: '66vh' }" class="kiwik-dialog product-lookup-dialog">
    <Message severity="info" variant="simple" icon="pi pi-info-circle" class="mb-2">Se muestran los productos comprables asociados a este proveedor en su ficha, y los que no tienen ningún proveedor asociado.</Message>
    <InputText v-model="search" :disabled="selecting" autofocus placeholder="Buscar por código, descripción o código de barras..." class="w-full mb-3" @update:modelValue="searchProducts" />
    <Message v-if="error" severity="error" class="mb-3">{{ error }}</Message>
    <DataTable :value="items" lazy paginator :rows="rows" :totalRecords="total" :loading="loading || selecting" selectionMode="single" dataKey="pkid" @page="load($event.page)" @row-dblclick="select($event.data)" scrollable scrollHeight="36vh" size="small">
      <template #empty>No hay productos que se puedan pedir a este proveedor con ese criterio.</template>
      <Column field="code" header="Código" style="min-width: 130px" />
      <Column field="description" header="Descripción" style="min-width: 220px" />
      <Column header="Ref. proveedor" style="min-width: 130px"><template #body="{ data }">{{ data.supplierReference || '-' }}</template></Column>
      <Column header="Precio" style="min-width: 100px;text-align:right" bodyStyle="text-align:right"><template #body="{ data }">{{ data.linked ? money(data.price) : '-' }}</template></Column>
      <Column header="Mínimo" style="min-width: 80px;text-align:right" bodyStyle="text-align:right"><template #body="{ data }">{{ data.minimumOrder ?? '-' }}</template></Column>
      <Column header="Plazo (días)" style="min-width: 90px;text-align:right" bodyStyle="text-align:right"><template #body="{ data }">{{ data.leadTimeDays ?? '-' }}</template></Column>
      <Column header="Estado" style="min-width: 130px"><template #body="{ data }"><Tag v-if="!data.linked" value="Sin proveedores en ficha" severity="secondary" rounded /><Tag v-else-if="data.status === 'APPROVED'" value="Homologado" severity="success" rounded /><Tag v-else value="Provisional" severity="warn" rounded /><i v-if="data.preferred" class="pi pi-star-fill preferred-star" title="Proveedor preferente"></i></template></Column>
    </DataTable>
  </Dialog>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import axios from 'axios';
import { backendUrl } from '@/services/backendUrl';
import { useAuthStore } from '@/stores/authStore';
import Button from 'primevue/button';
import Column from 'primevue/column';
import DataTable from 'primevue/datatable';
import Dialog from 'primevue/dialog';
import InputGroup from 'primevue/inputgroup';
import InputText from 'primevue/inputtext';
import Message from 'primevue/message';
import Tag from 'primevue/tag';
import type { SupplierInfo } from '@/services/Compras/purchaseOrders';

const props = withDefaults(defineProps<{ modelValue: number | null; label?: string; supplierId: number | null; disabled?: boolean; rows?: number }>(), { label: '', disabled: false, rows: 20 });
const emit = defineEmits<{ 'update:modelValue': [value: number | null]; selected: [payload: { product: any; info: SupplierInfo }]; cleared: [] }>();
const auth = useAuthStore();
const visible = ref(false); const loading = ref(false); const selecting = ref(false);
const items = ref<any[]>([]); const total = ref(0); const search = ref(''); const error = ref('');
let timer: ReturnType<typeof setTimeout> | undefined;
let requestVersion = 0;
const money = (value: any) => new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' }).format(Number(value) || 0);

const load = async (page = 0) => {
  if (!props.supplierId) return;
  const version = ++requestVersion;
  loading.value = true; error.value = ''; items.value = [];
  try {
    const { data } = await axios.get(backendUrl('/WebGetPurchasesOrderProducts'), { ...auth.portalRequestConfig(), params: { supplierId: props.supplierId, page, size: props.rows, query: search.value } });
    if (version !== requestVersion) return;
    items.value = data?.content ?? []; total.value = data?.totalElements ?? 0;
  } catch (requestError: any) {
    if (version !== requestVersion) return;
    total.value = 0; error.value = typeof requestError.response?.data === 'string' && requestError.response.status === 403 ? requestError.response.data : 'No se pudieron cargar los productos.';
  } finally { if (version === requestVersion) loading.value = false; }
};
const open = () => { if (props.disabled || !props.supplierId || selecting.value) return; clearTimeout(timer); visible.value = true; void load(); };
const clear = () => { if (props.disabled || selecting.value) return; emit('update:modelValue', null); emit('cleared'); };
const select = async (row: any) => {
  if (props.disabled || loading.value || selecting.value) return;
  selecting.value = true; error.value = '';
  try {
    // La línea usa la configuración actual del producto (unidad, IVA, coste); del proveedor se toman referencia, precio, mínimo y plazo.
    const { data } = await axios.get(backendUrl(`/WebGetSalesQuoteProduct/${row.pkid}`), { params: { mode: 'purchase' } });
    const info: SupplierInfo = { productId: row.pkid, linkCount: row.linked ? 1 : 0, linked: !!row.linked, supplierReference: row.supplierReference, supplierDescription: row.supplierDescription, price: row.price, minimumOrder: row.minimumOrder, leadTimeDays: row.leadTimeDays, status: row.status, preferred: !!row.preferred };
    emit('update:modelValue', data.pkid); emit('selected', { product: data, info }); visible.value = false;
  } catch (requestError: any) {
    error.value = requestError.response?.status === 404 ? 'El producto ya no está disponible.' : 'No se pudo cargar la configuración actual del producto. Vuelve a intentarlo.';
  } finally { selecting.value = false; }
};
const searchProducts = (value: string | undefined) => {
  search.value = value ?? ''; clearTimeout(timer); ++requestVersion; items.value = []; loading.value = true;
  timer = setTimeout(() => { void load(0); }, 300);
};
</script>

<style scoped>
.preferred-star { margin-left: .4rem; color: #c99a06; }
:deep(.p-datatable-mask){background:rgba(255,255,255,.92);backdrop-filter:blur(2px)}
</style>
