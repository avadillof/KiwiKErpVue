<template>
  <main class="work-center-page">
    <Toast />
    <header class="page-toolbar">
      <div class="toolbar-title">
        <span class="toolbar-icon"><i class="pi pi-building"></i></span>
        <div>
          <span class="breadcrumb">KiwiKERP / Fabricación / Configuración</span>
          <h1>Centros de trabajo</h1>
          <p>
            Recursos internos o externos que pueden ejecutar las fases de
            fabricación.
          </p>
        </div>
      </div>
      <div class="toolbar-actions">
        <Button
          label="Fabricación"
          icon="pi pi-arrow-left"
          text
          severity="secondary"
          @click="router.push({ name: 'Fabricacion' })"
        />
      </div>
    </header>

    <section class="data-panel">
      <Toolbar class="maintenance-toolbar">
        <template #start>
          <div class="workspace-heading">
            <span>Maestro de centros</span>
            <small>
              Una fase puede admitir varios centros compatibles y señalar uno como
              preferente.
            </small>
          </div>
        </template>
        <template #end>
          <Button
            v-if="canEdit"
            class="new-document"
            label="Nuevo centro"
            icon="pi pi-plus"
            size="small"
            @click="openNew"
          />
        </template>
      </Toolbar>
      <div class="table-shell">
        <GenericDataTable
          ref="table"
          endpoint="WebGetManufacturingWorkCenters"
          dataKey="pkid"
          :requestConfig="auth.portalRequestConfig"
          :params="{ type: typeFilter || undefined }"
          :showPaginator="true"
          :filterable="true"
          :showActions="true"
          :pageSize="10"
          :pageSizeOptions="[10, 25, 50]"
          @load-error="loadError"
        >
          <template #panelOptions>
            <Select
              v-model="typeFilter"
              :options="typeFilterOptions"
              optionLabel="label"
              optionValue="value"
              class="type-filter"
              @change="refresh(false)"
            />
          </template>
          <template #headerActions>
            <Button
              icon="pi pi-refresh"
              text
              rounded
              title="Refrescar"
              @click="refresh(false)"
            />
            <Button
              icon="pi pi-ellipsis-v"
              text
              rounded
              title="Más acciones"
              @click="openTableMenu($event)"
            />
            <Menu ref="tableMenu" :model="tableMenuItems" popup />
          </template>
          <Column field="code" header="Código" sortable style="width: 140px"
            ><template #body="{ data }"
              ><span class="code-pill">{{ data.code }}</span></template
            ></Column
          >
          <Column
            field="name"
            header="Centro de trabajo"
            sortable
            style="min-width: 260px"
            ><template #body="{ data }"
              ><div class="name-cell">
                <strong>{{ data.name }}</strong
                ><small v-if="data.description">{{ data.description }}</small>
              </div></template
            ></Column
          >
          <Column field="type" header="Tipo" sortable style="width: 150px"
            ><template #body="{ data }">{{
              typeLabel(data.type)
            }}</template></Column
          >
          <Column
            field="hourlyCost"
            header="Coste/hora"
            sortable
            style="width: 125px"
            bodyClass="text-right"
            ><template #body="{ data }">{{
              money(data.hourlyCost)
            }}</template></Column
          >
          <Column
            field="activeMachines"
            header="Máquinas activas"
            sortable
            style="width: 140px"
            bodyClass="text-right"
            ><template #body="{ data }">{{
              data.external ? "—" : data.activeMachines
            }}</template></Column
          >
          <Column
            field="phaseCount"
            header="Fases"
            style="width: 85px"
            bodyClass="text-right"
          />
          <Column field="active" header="Estado" sortable style="width: 105px"
            ><template #body="{ data }"
              ><span
                :class="[
                  'status-tag',
                  data.active ? 'is-active' : 'is-inactive',
                ]"
                >{{ data.active ? "Activo" : "Inactivo" }}</span
              ></template
            ></Column
          >
          <Column header="Acciones" style="width: 85px"
            ><template #body="{ data }"
              ><div class="row-actions">
                <Button
                  v-if="canEdit"
                  icon="pi pi-ellipsis-v"
                  text
                  rounded
                  title="Acciones del centro"
                  @click="openRowMenu($event, data)"
                /></div></template
          ></Column>
        </GenericDataTable>
        <Menu ref="rowMenu" :model="rowMenuItems" popup />
      </div>
    </section>

    <DlgCentroTrabajo ref="dialog" @saved="refresh(false)" />
  </main>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import { useSecurityStore } from "@/stores/securityStore";
import { PERM } from "@/services/Frm_Main/permissions";
import { useRouter } from "vue-router";
import axios from "axios";
import Button from "primevue/button";
import Column from "primevue/column";
import Menu from "primevue/menu";
import Select from "primevue/select";
import Toast from "primevue/toast";
import { useToast } from "primevue/usetoast";
import DlgCentroTrabajo from "./Dlg_CentroTrabajo.vue";
import { WORK_CENTER_TYPES as typeOptions, type WorkCenter } from "@/services/Fabricacion/workCenters";
import GenericDataTable from "@/components/shared/GenericDataTable.vue";
import { backendUrl } from "@/services/backendUrl";
import { useAuthStore } from "@/stores/authStore";

const router = useRouter();
const toast = useToast();
const auth = useAuthStore();
const table = ref<InstanceType<typeof GenericDataTable>>();
const tableMenu = ref();
const rowMenu = ref();
const selectedCenter = ref<WorkCenter | null>(null);
const typeFilter = ref("");
const typeFilterOptions = computed(() => [
  { value: "", label: "Todos los tipos" },
  ...typeOptions,
]);
const typeLabel = (value: string) =>
  typeOptions.find((item) => item.value === value)?.label || value;
const money = (value: number | null) =>
  value == null
    ? "—"
    : Number(value).toLocaleString("es-ES", {
        style: "currency",
        currency: "EUR",
        minimumFractionDigits: 2,
        maximumFractionDigits: 4,
      });
const errorMessage = (error: any, fallback: string) =>
  typeof error?.response?.data === "string" ? error.response.data : fallback;
const refresh = (silent = true) => table.value?.refresh(silent);
const loadError = (error: any) =>
  toast.add({
    severity: "error",
    summary: "No se pudieron cargar los centros",
    detail: errorMessage(error, "Revisa la conexión con el servidor."),
    life: 5000,
  });
const dialog = ref<InstanceType<typeof DlgCentroTrabajo>>();
const openNew = () => dialog.value?.openNew();
const openEdit = (center: WorkCenter) => dialog.value?.openEdit(center);
const toggle = async (center: WorkCenter) => {
  try {
    await axios.post(
      backendUrl(`/WebToggleManufacturingWorkCenter/${center.pkid}`),
      {},
      auth.portalRequestConfig(),
    );
    refresh(false);
    toast.add({
      severity: "success",
      summary: center.active ? "Centro desactivado" : "Centro activado",
      detail: center.name,
      life: 3000,
    });
  } catch (error) {
    toast.add({
      severity: "error",
      summary: "No se pudo cambiar el estado",
      detail: errorMessage(error, "Inténtalo de nuevo."),
      life: 4500,
    });
  }
};
const openTableMenu = (event: Event) => tableMenu.value?.toggle(event);
const openRowMenu = (event: Event, center: WorkCenter) => {
  selectedCenter.value = center;
  rowMenu.value?.toggle(event);
};
const tableMenuItems = computed(() => [
  {
    label: "Refrescar",
    icon: "pi pi-refresh",
    command: () => refresh(false),
  },
  {
    label: "Exportar Excel",
    icon: "pi pi-file-excel",
    command: () => table.value?.exportToExcel?.(),
  },
]);
const canEdit = computed(() => useSecurityStore().hasPermission(PERM.MANUFACTURING_WORK_CENTERS));
const rowMenuItems = computed(() => {
  const center = selectedCenter.value;
  if (!center) return [];
  const items: any[] = [
    {
      label: "Editar centro",
      icon: "pi pi-pencil",
      command: () => openEdit(center),
    },
    {
      label: center.active ? "Desactivar centro" : "Activar centro",
      icon: center.active ? "pi pi-eye-slash" : "pi pi-eye",
      command: () => toggle(center),
    },
  ];
  return items;
});
</script>

<style scoped>
.work-center-page {
  width: 100%;
  padding: 18px 16px 94px;
  color: #243044;
  background: linear-gradient(180deg, #f7faf1 0%, #fff 32%);
}
.page-toolbar {
  position: relative;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  padding: 18px 20px;
  border: 1px solid #dfe8c8;
  border-radius: 15px;
  background: #fff;
  box-shadow: 0 6px 18px rgba(31, 41, 55, 0.055);
}
.toolbar-title {
  display: flex;
  align-items: center;
  gap: 15px;
}
.toolbar-icon {
  display: grid;
  width: 50px;
  height: 50px;
  flex: 0 0 auto;
  place-items: center;
  border-radius: 13px;
  color: #fff;
  background: linear-gradient(135deg, #38a4d8, #2875b6);
  box-shadow: 0 7px 16px rgba(40, 117, 182, 0.22);
}
.breadcrumb {
  color: #7d9e0b;
  font-size: 0.76rem;
  font-weight: 750;
}
.toolbar-title h1 {
  margin: 2px 0 0;
  font-size: 1.45rem;
}
.toolbar-title p {
  margin: 3px 0 0;
  color: #778192;
  font-size: 0.84rem;
}
.toolbar-actions {
  display: flex;
  align-items: center;
  gap: 7px;
}
.data-panel {
  overflow: hidden;
  margin-top: 16px;
  border: 1px solid #dde4d1;
  border-radius: 14px;
  background: #fff;
  box-shadow: 0 5px 18px rgba(31, 41, 55, 0.055);
}
.maintenance-toolbar {
  padding: 13px 17px;
  border: 0;
  border-bottom: 1px solid #e8ecf0;
  border-radius: 0;
  background: #fff;
}
.workspace-heading {
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.workspace-heading span {
  color: #344054;
  font-size: 1rem;
  font-weight: 800;
}
.workspace-heading small {
  color: #8a93a2;
  font-size: 0.82rem;
}
.maintenance-toolbar :deep(.new-document) {
  border-color: #9cc10a;
  background: #9cc10a;
  color: #253000;
}
.table-shell {
  height: 650px;
}
.type-filter {
  width: 220px;
}
.code-pill {
  display: inline-flex;
  padding: 4px 8px;
  border-radius: 6px;
  color: #315f7d;
  background: #e8f5fb;
  font-size: 0.78rem;
  font-weight: 800;
}
.name-cell {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 2px;
}
.name-cell small {
  overflow: hidden;
  max-width: 430px;
  color: #8992a0;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.status-tag {
  display: inline-flex;
  padding: 4px 8px;
  border-radius: 999px;
  font-size: 0.72rem;
  font-weight: 750;
}
.is-active {
  color: #22774a;
  background: #dcf7e7;
}
.is-inactive {
  color: #7c6470;
  background: #f1e9ed;
}
.row-actions {
  display: flex;
  gap: 2px;
}
@media (max-width: 680px) {
  .page-toolbar {
    align-items: flex-start;
    flex-direction: column;
  }
}
</style>
