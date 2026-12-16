<template>
  <div class="table-container">

    <div class="datatable-wrapper">

      <div v-if="filterable || showActions" class="search-bar flex align-items-center justify-content-between gap-2">

        <IconField v-if="filterable" class="flex-1">
          <InputIcon class="pi pi-search" />
          <InputText v-model="searchQuery" placeholder="Buscar registros..." @input="onSearch" class="w-full" />
        </IconField>


        <div class="flex align-items-center gap-2">
          <slot name="panelOptions"></slot>
        </div>
        <div v-if="showActions" class="flex align-items-center">
          <slot name="headerActions"></slot>
        </div>

      </div>

      <DataTable stripedRows v-model:selection="selection" :selectionMode="props.selectionMode" :value="tableData"
        :loading="loading" lazy scrollable scrollHeight="flex" @row-select="onRowSelect" @sort="onSort"
        class="compact-table custom-header-table">
        <slot />
        <template #loading>
          <CorporateLoader />
        </template>
        <template #empty>
          <div class="p-4 text-center text-gray-500">No se encontraron registros</div>
        </template>
      </DataTable>
    </div>

    <div class="footer-container">
      <div class="info-bar">
        <Message variant="simple" icon="pi pi-database" severity="info" size="small">
          Total: {{ HelperString.formatThousands(totalRecords) }}
        </Message>

        <div v-if="booleanHashFiltros == true" class="info-right-group">
          <span class="separator"></span>
          <Message variant="simple" icon="pi pi-check-circle" severity="error" size="small">
            Filtro Activo
          </Message>
        </div>

        <div v-if="selectionCount > 0" class="info-right-group">
          <span class="separator"></span>
          <Message variant="simple" icon="pi pi-check-circle" severity="success" size="small">
            {{ selectionCount }} seleccionado{{ selectionCount > 1 ? 's' : '' }}
          </Message>
        </div>
      </div>

      <Paginator v-if="showPaginator !== false" class="p-paginator-sm" :first="first" :rows="rows"
        :rowsPerPageOptions="rowsPerPageOptions" :totalRecords="totalRecords" :pageLinkSize="0" @page="onPage">
        <template #start>
          <div class="flex align-items-center gap-2">
            <label class="text-xs font-semibold text-gray-500">Ir a:</label>
            <Select :modelValue="currentPage" :options="pageOptions" @change="onPageChange"
              class="p-inputtext-sm custom-select-sm" />
            <span class="text-xs text-gray-400">de {{ totalPages }}</span>
          </div>
        </template>
      </Paginator>
    </div>
  </div>
</template>



<style scoped></style>

<script setup lang="ts">
import { backendUrl } from '@/services/backendUrl';
import { ref, computed, onMounted, watch } from 'vue';
import axios, { type AxiosRequestConfig } from 'axios';
import DataTable from 'primevue/datatable';
import CorporateLoader from './CorporateLoader.vue';
import Paginator from 'primevue/paginator';
import Select from 'primevue/select'; // Importación correcta v4
import Message from 'primevue/message';
import { HelperString } from '@/libs/HelperString';
import { useCompanyStore } from '../../stores/companyStore';
import { useSlots } from 'vue';


const companyStore = useCompanyStore();
const sortFieldsMap = ref<Record<string, string>>({});

// El modo local pagina una lista ya filtrada por la vista, sin peticiones por cada grupo.
type TableSource =
  | { endpoint: string; localRows?: never; filterable?: boolean }
  | { endpoint?: never; localRows: readonly Record<string, unknown>[]; filterable?: false };

const props = defineProps<
  TableSource & {
    selection?: any;
    showPaginator?: boolean;
    selectionMode?: 'single' | 'multiple';
    showActions?: boolean;
    params?: Record<string, any>;
    requestConfig?: () => AxiosRequestConfig;
    pageSize?: number;
    pageSizeOptions?: number[];
  }>();





const searchQuery = ref('');
const fechaFiltros = ref<[Date | null, Date | null] | null>(null);
const booleanHashFiltros = ref<boolean | null>(null);
const booleanHashFiltrosFields = ref<boolean | null>(false);

const emit = defineEmits(['update:selection', 'row-select', 'row-unselect', 'data-loaded', 'load-error', 'sort', 'search', 'filterdate']);


const onRowSelect = (event: any) => emit('row-select', event);
const onRowUnselect = (event: any) => emit('row-unselect', event);


const tableData = ref<any[]>([]);
const totalRecords = ref(0);
const loading = ref(false);
const first = ref(0);

const sortField = ref<string | null>(null);
const sortOrder = ref<number | null>(null);

const rowsPerPageOptions = computed(() => props.pageSizeOptions ?? [10, 25, 50, 100]);
const rows = ref(props.showPaginator === false ? 999999999 : (props.pageSize || companyStore.companyInfo.paginationTable || 50));

const currentPage = computed(() => Math.floor(first.value / rows.value) + 1);
const totalPages = computed(() => Math.ceil(totalRecords.value / rows.value) || 1);
const pageOptions = computed(() => Array.from({ length: totalPages.value }, (_, i) => i + 1));

const onPageChange = (event: any) => {
  const selectedPage = event.value;
  onPage({ page: selectedPage - 1, first: (selectedPage - 1) * rows.value, rows: rows.value });
};



const selection = computed({
  get: () => props.selection,
  set: (value) => {
    emit('update:selection', value);
  }
});


const localData = computed(() => {
  const data = props.localRows;
  const field = sortField.value;
  const direction = sortOrder.value;
  if (!data || !field || !direction) return data;

  const collator = new Intl.Collator('es', { numeric: true, sensitivity: 'base' });
  return [...data].sort((a, b) => direction * collator.compare(String(a[field] ?? ''), String(b[field] ?? '')));
});

watch(() => props.localRows, (data) => {
  if (!data) return;
  first.value = 0;
  void fetchData(0, rows.value);
}, { deep: 1 });

async function fetchData(page: number, size: number, opts: { keepData?: boolean; showLoader?: boolean } = {}) {
  if (localData.value) {
    const start = page * size;
    tableData.value = localData.value.slice(start, start + size);
    totalRecords.value = localData.value.length;
    emit('data-loaded', tableData.value, totalRecords.value);
    return;
  }

  const { keepData = false, showLoader = true } = opts;


  

loading.value = showLoader;
  if (!keepData) tableData.value = [];
  try {
    // 1. Crear params base
    const params: any = { page, size,...props.params };

  

    // 2. Si hay filtro, lo añadimos codificado directamente
    if (props.filterable && searchQuery.value) {
      params.query = encodeURIComponent(searchQuery.value);
    }

    if (searchQuery.value == null || searchQuery.value.length == 0) {
      booleanHashFiltros.value = false;
    } else {
      booleanHashFiltros.value = true;
    }



    // 3. Sorting
    if (sortField.value && sortOrder.value !== null) {
      const direction = sortOrder.value === 1 ? 'asc' : 'desc';
      params.sort = `${sortField.value},${direction}`;
    }


    const response = await axios.get(backendUrl('/' + props.endpoint), { ...props.requestConfig?.(), params, timeout: 15000 });

    tableData.value = response.data.content;
    totalRecords.value = response.data.totalElements;
    emit('data-loaded', tableData.value, totalRecords.value);
} catch (error) {
    console.error('Error cargando datos:', error);
    if (!keepData) { tableData.value = []; totalRecords.value = 0; }
    emit('load-error', error);
  } finally {
    loading.value = false;
  }


}










// Nueva función interna en GenericDataTable
async function fetchDataWithQuery(
    page: number,
    size: number,
    query: string,
    extraParams: any = {}
) {

    if (props.localRows) return fetchData(page, size);

    loading.value = true;

    try {

        const params: any = { 
            page,
            size,
            query,
            ...props.params,
            ...extraParams
        };

        if (sortField.value && sortOrder.value !== null) {
            params.sort = `${sortField.value},${sortOrder.value === 1 ? 'asc' : 'desc'}`;
        }



        const response = await axios.get(
            backendUrl(`/${props.endpoint}`),
            { ...props.requestConfig?.(), params, timeout: 15000 }
        );


        tableData.value = response.data.content;
        totalRecords.value = response.data.totalElements;

        emit('data-loaded', tableData.value, totalRecords.value);


    } catch(error){

        console.error('Error:',error);

    } finally {

        loading.value=false;

    }

}



const selectionCount = computed(() => {
  if (!selection.value) return 0; // Usamos el computed 'selection' de arriba
  return Array.isArray(selection.value) ? selection.value.length : 1;
});

const onPage = (event: any) => {
  first.value = event.first;
  rows.value = event.rows;
  // Al cambiar de página, volvemos a llamar a fetchData
  // fetchData ya lee los valores actuales de sortField y sortOrder
  fetchData(event.page, event.rows);
};

const onSort = (event: any) => {
  // Guardamos los valores en los refs
  sortField.value =
    sortFieldsMap.value[event.sortField] ??
    event.sortField;
    
  sortOrder.value = event.sortOrder;

  first.value = 0;

  // Llamamos a fetchData, que ahora sí leerá los .value correctos
  fetchData(0, rows.value);

  emit('sort', event);
};

let debounceTimer: any;

const onSearch = () => {
  clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    first.value = 0;
    fetchData(0, rows.value);
    emit('search');


  }, 500); // Espera 500ms después de que el usuario deje de escribir
};



defineExpose({

  searchQuery,

  refresh: (silent = true) => {
    booleanHashFiltros.value = false;
    fechaFiltros.value = null;
    const currentPageIndex = Math.floor(first.value / rows.value);
    return  fetchData(currentPageIndex, rows.value, { keepData: true, showLoader: !silent });
  },

  // Recarga desde la primera página. Se usa al cambiar filtros para no quedar
  // en una página que ya no existe en el resultado filtrado.
  refreshFromStart: (silent = true) => {
    first.value = 0;
    return fetchData(0, rows.value, { keepData: true, showLoader: !silent });
  },



  refreshWithQuery: (
    query: string,
    extraParams: any = {},
    resetPage = false
  ) => {

    if (resetPage) first.value = 0;

    const currentPageIndex =
      Math.floor(first.value / rows.value);

    return fetchDataWithQuery(
      currentPageIndex,
      rows.value,
      query,
      extraParams
    );

  },





  exportToExcel: async () => {
    // Carga diferida: xlsx es pesado y solo se necesita al exportar.
    const XLSX = await import('xlsx');

    // 1. Preparamos los datos (si necesitas formatearlos)
    const worksheet = XLSX.utils.json_to_sheet(tableData.value);

    // 2. Creamos un nuevo libro de trabajo
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Datos");


    const now = new Date();
    const timestamp = now.getFullYear().toString() +
      (now.getMonth() + 1).toString().padStart(2, '0') +
      now.getDate().toString().padStart(2, '0') + '_' +
      now.getHours().toString().padStart(2, '0') +
      now.getMinutes().toString().padStart(2, '0');

    const fileName = `export_${timestamp}.xlsx`;

    // 3. Exportamos el archivo
    XLSX.writeFile(workbook, fileName);
  }
});

onMounted(() => {
    if (props.localRows) {
        void fetchData(0, rows.value);
        return;
    }

    const slots = useSlots();

    const defaultSlot = slots.default?.() || [];

    defaultSlot.forEach((vnode: any) => {

        const props = vnode.props;

        if (props?.field) {

            sortFieldsMap.value[props.field] =
                props.sortField || props.field;

        }

    });

    fetchData(0, rows.value);

});

</script>




<style scoped>
.table-container {
  position: relative;
  isolation: isolate;
  display: flex;
  flex-direction: column;
  height: 100%;
  background: #ffffff;
  border-radius: 8px;
  overflow: hidden;
  border: 1px solid #e5e7eb;
}

.datatable-wrapper {
  position: relative;
  min-height: 0;
  overflow: hidden;
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

.datatable-wrapper :deep(.p-datatable-mask),
.datatable-wrapper :deep(.p-datatable-loading-overlay) {
  position: absolute !important;
  inset: 0 !important;
  z-index: 5 !important;
  background: rgba(255, 255, 255, .92);
  backdrop-filter: blur(2px);
}

:deep(.p-datatable) {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

.footer-container {
  flex-shrink: 0;
  border-top: 1px solid #e5e7eb;
  background: #f9fafb;
}

.info-bar {
  display: flex;
  align-items: center;
  /* Centra verticalmente los elementos */
  justify-content: space-between;
  /* Empuja el primer mensaje a la izq y el segundo a la der */
  padding: 0.25rem 1rem;
  font-size: 0.75rem;
  background: #ffffff;
  min-height: 2rem;
  /* Asegura altura suficiente */
}

.p-paginator-sm {
  padding: 0.5rem 1rem !important;
  background: #f9fafb !important;
}

.custom-select-sm {
  height: 1.5rem !important;
  min-width: 4rem !important;
  display: flex;
  align-items: center;
  border-radius: 4px !important;
}


.info-right-group {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.separator {
  width: 1px;
  height: 1rem;
  background-color: #d1d5db;
  margin: 0 0.5rem;
  /* Margen horizontal para despegar la barrita */
}


.search-bar {
  padding: 0.75rem 1rem;
  background: #ffffff;
  border-bottom: 1px solid #e5e7eb;
}
</style>
