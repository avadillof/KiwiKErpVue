<template>
  <main class="hr-page">
    <header class="hr-header">
      <div class="hr-title">
        <div class="hr-icon"><i class="pi pi-id-card"></i></div>
        <div>
          <span class="hr-breadcrumb">Recursos Humanos / Datos maestros</span>
          <h1>Empleados</h1>
          <p>Fichas de personal, estado laboral, centro, usuario ERP e indisponibilidades.</p>
        </div>
      </div>
      <nav class="hr-nav" aria-label="Navegación">
        <Button label="Recursos Humanos" icon="pi pi-arrow-left" severity="secondary" text @click="router.push({ name: 'RecursosHumanos' })" />
        <Button label="Inicio" icon="pi pi-home" severity="secondary" text @click="router.push({ name: 'Dashboard' })" />
      </nav>
    </header>

    <section class="hr-workspace">
      <Toolbar class="hr-toolbar">
        <template #start>
          <div class="hr-heading">
            <span>Plantilla de empleados</span>
            <small>El estado laboral se calcula con las fechas de alta y baja.</small>
          </div>
        </template>
        <template #end>
          <Button v-if="canMaintain" class="hr-new" label="Nuevo empleado" icon="pi pi-plus" size="small" @click="openNew" />
        </template>
      </Toolbar>

      <div class="hr-filters">
        <InputText v-model="search" class="hr-search" placeholder="Buscar por código o nombre" @input="onSearch" />
        <Select v-model="centerId" :options="centers" optionLabel="label" optionValue="id" showClear placeholder="Centro: Todos" class="hr-filter" @change="reload(0)" />
        <Select v-model="status" :options="statusOptions" optionLabel="label" optionValue="value" showClear placeholder="Estado: Todos" class="hr-filter" @change="reload(0)" />
        <label class="hr-muted"><Checkbox v-model="includeArchived" binary @change="reload(0)" /> Incluir archivados</label>
        <Button icon="pi pi-refresh" text rounded title="Refrescar" @click="reload()" />
      </div>

      <DataTable :value="rows" :loading="loading" lazy paginator :rows="size" :first="page * size" :totalRecords="total"
        :rowsPerPageOptions="[10, 25, 50]" dataKey="id" @page="onPage" @row-click="(e: any) => openEdit(e.data.id)">
        <template #empty><div class="hr-empty">No hay empleados con estos criterios.</div></template>
        <Column field="code" header="Código" style="width: 11%" />
        <Column field="name" header="Nombre">
          <template #body="{ data }"><span>{{ data.name }}</span> <Tag v-if="data.archived" value="Archivado" severity="secondary" /></template>
        </Column>
        <Column field="jobTitle" header="Puesto" />
        <Column field="department" header="Departamento" />
        <Column field="workCenterName" header="Centro" />
        <Column header="Estado laboral">
          <template #body="{ data }"><Tag :value="EMPLOYMENT_STATUS[data.status]?.label" :severity="EMPLOYMENT_STATUS[data.status]?.severity" /></template>
        </Column>
        <Column header="Alta"><template #body="{ data }">{{ formatDate(data.hireDate) }}</template></Column>
        <Column header="Baja"><template #body="{ data }">{{ formatDate(data.terminationDate) }}</template></Column>
      </DataTable>
    </section>

    <Frm_Empleado v-model:visible="dialogVisible" :employeeId="editingId" :centers="centers" :canMaintain="canMaintain" @saved="reload()" @centers-changed="loadCenters" />
  </main>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useRouter } from "vue-router";
import { useToast } from "primevue/usetoast";
import Button from "primevue/button";
import Toolbar from "primevue/toolbar";
import InputText from "primevue/inputtext";
import Select from "primevue/select";
import Checkbox from "primevue/checkbox";
import DataTable from "primevue/datatable";
import Column from "primevue/column";
import Tag from "primevue/tag";
import { useCompanyStore } from "@/stores/companyStore";
import { useSecurityStore } from "@/stores/securityStore";
import { PERM } from "@/services/Frm_Main/permissions";
import { EMPLOYMENT_STATUS, formatDate, hrGet, hrMessage } from "@/services/RecursosHumanos/hrApi";
import Frm_Empleado from "./Frm_Empleado.vue";
import "./rrhh.css";

const router = useRouter();
const toast = useToast();
const companyStore = useCompanyStore();
const security = useSecurityStore();
const canMaintain = computed(() => security.hasPermission(PERM.HR_MAINTAIN));

const rows = ref<any[]>([]);
const total = ref(0);
const page = ref(0);
const size = ref(25);
const loading = ref(false);
const search = ref("");
const centerId = ref<number | null>(null);
const status = ref<string | null>(null);
const includeArchived = ref(false);
const centers = ref<any[]>([]);
const dialogVisible = ref(false);
const editingId = ref<number | null>(null);
const statusOptions = Object.entries(EMPLOYMENT_STATUS).map(([value, item]) => ({ value, label: item.label }));

let timer: number | undefined;
const onSearch = () => {
  window.clearTimeout(timer);
  timer = window.setTimeout(() => reload(0), 300);
};
const onPage = (event: any) => {
  size.value = event.rows;
  reload(event.page);
};

async function reload(targetPage = page.value) {
  loading.value = true;
  try {
    const data = await hrGet("/WebGetHrEmployees", {
      page: targetPage, size: size.value, query: search.value.trim(), workCenterId: centerId.value, status: status.value, includeArchived: includeArchived.value,
    });
    rows.value = data.content;
    total.value = data.totalElements;
    page.value = targetPage;
  } catch (error) {
    toast.add({ severity: "error", summary: "No se pudo cargar la plantilla", detail: hrMessage(error), life: companyStore.companyInfo.toastDuration ?? 3000 });
  } finally {
    loading.value = false;
  }
}

async function loadCenters() {
  try {
    centers.value = await hrGet("/WebGetHrWorkCenters");
  } catch {
    centers.value = [];
  }
}

const openNew = () => {
  editingId.value = null;
  dialogVisible.value = true;
};
const openEdit = (id: number) => {
  editingId.value = id;
  dialogVisible.value = true;
};

onMounted(() => {
  void loadCenters();
  void reload(0);
});
</script>
