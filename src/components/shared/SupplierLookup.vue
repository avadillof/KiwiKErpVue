<template>
  <InputGroup><InputText :id="props.id" :modelValue="label" readonly :disabled="props.disabled" class="w-full" @click="open" /><Button icon="pi pi-search" severity="secondary" :disabled="props.disabled" aria-label="Buscar proveedor" @click="open" /><Button icon="pi pi-times" severity="danger" text :disabled="props.disabled" aria-label="Quitar proveedor" @click="clear" /></InputGroup>
  <Dialog v-model:visible="visible" modal header="Seleccionar proveedor" :style="{ width: '52vw', height: '58vh' }" class="kiwik-dialog">
    <InputText v-model="search" autofocus placeholder="Buscar por código, nombre o NIF..." class="w-full mb-3" @update:modelValue="searchSuppliers" />
    <Message v-if="error" severity="error" class="mb-3">{{ error }}</Message>
    <DataTable :value="items" lazy paginator :rows="20" :totalRecords="total" :loading="loading" selectionMode="single" dataKey="pkid" @page="load($event.page)" @row-dblclick="select($event.data)" scrollable scrollHeight="34vh">
      <template #loading><CorporateLoader label="Cargando proveedores…" /></template>
      <Column field="code" header="Código" style="min-width: 160px" /><Column field="name" header="Descripción" />
    </DataTable>
  </Dialog>
</template>
<script setup lang="ts">
import { backendUrl } from '@/services/backendUrl';
import CorporateLoader from './CorporateLoader.vue';
import { computed, ref } from 'vue'; import axios from 'axios'; import Button from 'primevue/button'; import Column from 'primevue/column'; import DataTable from 'primevue/datatable'; import Dialog from 'primevue/dialog'; import InputGroup from 'primevue/inputgroup'; import InputText from 'primevue/inputtext'; import Message from 'primevue/message';
const props = withDefaults(defineProps<{ id?: string; modelValue: number | null; label?: string; disabled?: boolean }>(), { disabled: false }); const emit = defineEmits<{ 'update:modelValue': [value: number | null]; selected: [supplier: any]; cleared: [] }>();
const visible = ref(false), loading = ref(false), items = ref<any[]>([]), total = ref(0), search = ref(''), error = ref(''); let timer: ReturnType<typeof setTimeout> | undefined;
const label = computed(() => props.label ?? '');
const load = async (page = 0) => { loading.value = true; error.value = ''; try { const { data } = await axios.get(backendUrl(`/WebGetPurchasesSuppliers`), { params: { page, size: 20, query: search.value } }); items.value = data?.content ?? []; total.value = data?.totalElements ?? 0; } catch (e: any) { items.value = []; total.value = 0; error.value = e.response?.status === 403 ? 'No tienes permiso para consultar los proveedores.' : 'No se pudieron cargar los proveedores.'; } finally { loading.value = false; } };
const open = () => { if (props.disabled) return; visible.value = true; load(); }; const clear = () => { if (!props.disabled) { emit('update:modelValue', null); emit('cleared'); } }; const select = (supplier: any) => { emit('update:modelValue', supplier.pkid); emit('selected', supplier); visible.value = false; }; const searchSuppliers = (value: string | undefined) => { search.value = value ?? ''; clearTimeout(timer); timer = setTimeout(() => load(0), 300); };
</script>

<style scoped>
:deep(.p-datatable-mask){background:rgba(255,255,255,.92);backdrop-filter:blur(2px)}
</style>
