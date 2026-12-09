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

      <div class="hr-table-shell">
        <GenericDataTable ref="table" endpoint="WebGetHrEmployees" :requestConfig="auth.portalRequestConfig" :params="tableParams"
          selectionMode="single" v-model:selection="selected" :showPaginator="true" :filterable="true" :showActions="true"
          :pageSize="25" :pageSizeOptions="[10, 25, 50]" @row-select="onRowSelect" @load-error="onLoadError">
          <template #panelOptions>
            <Select v-model="centerId" :options="centers" optionLabel="label" optionValue="id" showClear placeholder="Centro: Todos" class="hr-filter" />
            <Select v-model="status" :options="statusOptions" optionLabel="label" optionValue="value" showClear placeholder="Estado: Todos" class="hr-filter" />
            <label class="hr-muted hr-check"><Checkbox v-model="includeArchived" binary /> Incluir archivados</label>
          </template>
          <template #headerActions>
            <Button icon="pi pi-refresh" text rounded title="Refrescar" @click="reload(false)" />
          </template>
          <Column field="code" header="Código" sortable style="width: 120px" />
          <Column field="name" header="Nombre" sortable style="min-width: 220px">
            <template #body="{ data }"><strong>{{ data.name }}</strong> <Tag v-if="data.archived" value="Archivado" severity="secondary" /></template>
          </Column>
          <Column field="jobTitle" header="Puesto" sortable style="min-width: 150px" />
          <Column field="department" header="Departamento" sortable style="min-width: 150px" />
          <Column field="workCenterName" header="Centro" sortable style="min-width: 150px" />
          <Column header="Estado laboral" style="width: 150px">
            <template #body="{ data }"><Tag :value="EMPLOYMENT_STATUS[data.status]?.label" :severity="EMPLOYMENT_STATUS[data.status]?.severity" /></template>
          </Column>
          <Column field="hireDate" header="Alta" sortable style="width: 120px"><template #body="{ data }">{{ formatDate(data.hireDate) }}</template></Column>
          <Column field="terminationDate" header="Baja" sortable style="width: 120px"><template #body="{ data }">{{ formatDate(data.terminationDate) }}</template></Column>
          <Column header="Acciones" style="width: 85px"><template #body="{ data }"><Button icon="pi pi-ellipsis-v" text rounded title="Acciones del empleado" @click.stop="openRowMenu($event, data)" /></template></Column>
        </GenericDataTable>
        <Menu ref="rowMenu" :model="rowMenuItems" popup />
      </div>
    </section>

    <Frm_Empleado v-model:visible="dialogVisible" :employeeId="editingId" :centers="centers" :canMaintain="canMaintain" @saved="reload()" @centers-changed="loadCenters" />
  </main>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from "vue";
import { useRouter } from "vue-router";
import { useToast } from "primevue/usetoast";
import Button from "primevue/button";
import Toolbar from "primevue/toolbar";
import Select from "primevue/select";
import Checkbox from "primevue/checkbox";
import Column from "primevue/column";
import Tag from "primevue/tag";
import Menu from "primevue/menu";
import GenericDataTable from "@/components/shared/GenericDataTable.vue";
import { useAuthStore } from "@/stores/authStore";
import { useCompanyStore } from "@/stores/companyStore";
import { useSecurityStore } from "@/stores/securityStore";
import { PERM } from "@/services/Frm_Main/permissions";
import { EMPLOYMENT_STATUS, formatDate, hrGet, hrMessage, hrPost } from "@/services/RecursosHumanos/hrApi";
import Frm_Empleado from "./Frm_Empleado.vue";
import "./rrhh.css";

const router = useRouter();
const toast = useToast();
const companyStore = useCompanyStore();
const security = useSecurityStore();
const canMaintain = computed(() => security.hasPermission(PERM.HR_MAINTAIN));

const auth = useAuthStore();
const table = ref<InstanceType<typeof GenericDataTable>>();
const selected = ref<any>(null);
const centerId = ref<number | null>(null);
const status = ref<string | null>(null);
const includeArchived = ref(false);
const centers = ref<any[]>([]);
const dialogVisible = ref(false);
const editingId = ref<number | null>(null);
const statusOptions = Object.entries(EMPLOYMENT_STATUS).map(([value, item]) => ({ value, label: item.label }));

// Parámetros que GenericDataTable añade a la paginación, la búsqueda y el orden.
const tableParams = computed(() => ({ workCenterId: centerId.value ?? undefined, status: status.value ?? undefined, includeArchived: includeArchived.value }));
// Recarga desde la primera página y sin parpadeo; "false" muestra el indicador de carga.
const reload = (silent = true) => table.value?.refresh(silent);
// Un cambio de filtro vuelve a la página 1 (esperamos a que el componente reciba los nuevos parámetros).
watch([centerId, status, includeArchived], async () => {
  await nextTick();
  void table.value?.refreshFromStart(false);
});
const onLoadError = (error: unknown) =>
  toast.add({ severity: "error", summary: "No se pudo cargar la plantilla", detail: hrMessage(error), life: companyStore.companyInfo.toastDuration ?? 3000 });
const rowMenu = ref();
const menuEmployee = ref<any>(null);
const openRowMenu = (event: Event, employee: any) => {
  menuEmployee.value = employee;
  rowMenu.value?.toggle(event);
};
async function toggleArchive(employee: any) {
  try {
    await hrPost(`/WebToggleHrEmployeeArchive/${employee.id}`);
    toast.add({ severity: "success", summary: employee.archived ? "Ficha reactivada" : "Ficha archivada", life: companyStore.companyInfo.toastDuration ?? 3000 });
    void reload();
  } catch (error) {
    toast.add({ severity: "error", summary: "No se pudo cambiar el archivado", detail: hrMessage(error), life: companyStore.companyInfo.toastDuration ?? 3000 });
  }
}
const rowMenuItems = computed(() => {
  const employee = menuEmployee.value;
  if (!employee) return [];
  const items: any[] = [{ label: "Editar empleado", icon: "pi pi-pencil", command: () => openEdit(employee.id) }];
  if (canMaintain.value) {
    items.push({
      label: employee.archived ? "Reactivar ficha" : "Archivar ficha",
      icon: employee.archived ? "pi pi-eye" : "pi pi-inbox",
      command: () => toggleArchive(employee),
    });
  }
  return items;
});
const onRowSelect = (event: any) => {
  openEdit(event.data.id);
  selected.value = null;
};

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

onMounted(() => void loadCenters());
</script>
