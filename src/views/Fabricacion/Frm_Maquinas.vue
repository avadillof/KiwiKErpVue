<template>
  <main class="machine-page">
    <Toast />
    <header class="page-toolbar">
      <div class="toolbar-title">
        <span class="toolbar-icon"><i class="pi pi-cog"></i></span>
        <div>
          <span class="breadcrumb">KiwiKERP / Fabricación / Configuración</span>
          <h1>Máquinas y operarios</h1>
          <p>Recursos físicos de cada centro de trabajo y empleados autorizados a manejarlos.</p>
        </div>
      </div>
      <div class="toolbar-actions">
        <Button label="Fabricación" icon="pi pi-arrow-left" text severity="secondary" @click="router.push({ name: 'Fabricacion' })" />
      </div>
    </header>

    <section class="data-panel">
      <Toolbar class="maintenance-toolbar">
        <template #start>
          <div class="workspace-heading">
            <span>Maestro de máquinas</span>
            <small>El centro agrupa (Mecanizado); la máquina es el recurso concreto (Fresa 01, Fresa 02).</small>
          </div>
        </template>
        <template #end>
          <Button class="new-document" label="Nueva máquina" icon="pi pi-plus" size="small" @click="openNew" />
        </template>
      </Toolbar>
      <div class="table-shell">
        <GenericDataTable ref="table" endpoint="WebGetManufacturingMachines" :requestConfig="auth.portalRequestConfig" :params="tableParams"
          selectionMode="single" v-model:selection="selected" :showPaginator="true" :filterable="true" :showActions="true"
          :pageSize="10" :pageSizeOptions="[10, 25, 50]" @row-select="onRowSelect" @load-error="onLoadError">
          <template #panelOptions>
            <Select v-model="centerFilter" :options="centerFilterOptions" optionLabel="label" optionValue="value" class="machine-filter" />
            <Select v-model="activeFilter" :options="activeFilterOptions" optionLabel="label" optionValue="value" class="machine-filter" />
          </template>
          <template #headerActions>
            <Button icon="pi pi-refresh" text rounded title="Refrescar" @click="refresh(false)" />
          </template>
          <Column field="code" header="Código" sortable style="width: 140px"><template #body="{ data }"><span class="code-pill">{{ data.code }}</span></template></Column>
          <Column field="name" header="Máquina" sortable style="min-width: 220px"><template #body="{ data }"><strong>{{ data.name }}</strong></template></Column>
          <Column field="workCenterName" header="Centro de trabajo" sortable style="min-width: 190px" />
          <Column field="maxOperators" header="Máx. operarios" v-tooltip.top="'Personas que pueden trabajar a la vez en una orden en esta máquina. La máquina hace una orden a la vez.'" sortable style="width: 130px" bodyClass="text-right" />
          <Column field="authorizedCount" header="Autorizados" sortable style="width: 140px" bodyClass="text-right">
            <template #body="{ data }">
              {{ data.authorizedCount }}
              <small v-if="data.authorizedCount !== data.eligibleCount" class="muted" :title="'Elegibles hoy: ' + data.eligibleCount"> ({{ data.eligibleCount }} elegibles)</small>
            </template>
          </Column>
          <Column field="active" header="Estado" sortable style="width: 110px">
            <template #body="{ data }"><span :class="['status-tag', data.active ? 'is-active' : 'is-inactive']">{{ data.active ? "Activa" : "Inactiva" }}</span></template>
          </Column>
          <Column header="Acciones" style="width: 85px">
            <template #body="{ data }"><div class="row-actions"><Button icon="pi pi-ellipsis-v" text rounded title="Acciones de la máquina" @click.stop="openRowMenu($event, data)" /></div></template>
          </Column>
        </GenericDataTable>
        <Menu ref="rowMenu" :model="rowMenuItems" popup />
      </div>
    </section>

    <PnResumenMaquinas :refreshKey="summaryKey" @open-operators="(id: number) => openEdit(id, 'operators')" />

    <DlgMaquina ref="dialog" @changed="refresh()" />
  </main>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from "vue";
import { useRouter } from "vue-router";
import { useToast } from "primevue/usetoast";
import Button from "primevue/button";
import Column from "primevue/column";
import Menu from "primevue/menu";
import Select from "primevue/select";
import Toast from "primevue/toast";
import Toolbar from "primevue/toolbar";
import GenericDataTable from "@/components/shared/GenericDataTable.vue";
import DlgMaquina from "./Dlg_Maquina.vue";
import PnResumenMaquinas from "./Pn_ResumenMaquinas.vue";
import { useAuthStore } from "@/stores/authStore";
import { useCompanyStore } from "@/stores/companyStore";
import { mfgGet, mfgMessage, mfgPost, type Machine } from "@/services/Fabricacion/machinesApi";

const router = useRouter();
const toast = useToast();
const auth = useAuthStore();
const companyStore = useCompanyStore();
const notify = (severity: string, summary: string, detail?: string) =>
  toast.add({ severity: severity as any, summary, detail, life: companyStore.companyInfo.toastDuration ?? 3000 });

const table = ref<InstanceType<typeof GenericDataTable>>();
const rowMenu = ref();
const selected = ref<any>(null);
const menuMachine = ref<any>(null);

const centers = ref<any[]>([]);
const centerFilter = ref<number | "">("");
const activeFilter = ref<"" | "true" | "false">("");
const centerFilterOptions = computed(() => [{ value: "", label: "Todos los centros" }, ...centers.value.map((c) => ({ value: c.pkid, label: c.name }))]);
const activeFilterOptions = [
  { value: "", label: "Todas" },
  { value: "true", label: "Activas" },
  { value: "false", label: "Inactivas" },
];

const tableParams = computed(() => ({ centerId: centerFilter.value || undefined, active: activeFilter.value || undefined }));
const summaryKey = ref(0);
const refresh = (silent = true) => {
  summaryKey.value++;
  return table.value?.refresh(silent);
};
// Un cambio de filtro vuelve a la página 1 (esperamos a que el componente reciba los nuevos parámetros).
watch([centerFilter, activeFilter], async () => {
  await nextTick();
  void table.value?.refreshFromStart(false);
});
const onLoadError = (error: unknown) => notify("error", "No se pudieron cargar las máquinas", mfgMessage(error));

const dialog = ref<InstanceType<typeof DlgMaquina>>();
const openNew = () => dialog.value?.openNew();
const openEdit = (id: number, targetTab = "data") => dialog.value?.openEdit(id, targetTab);

// ------------------------------------------------------------------------------------- menú de la tabla
const openRowMenu = (event: Event, machine: any) => {
  menuMachine.value = machine;
  rowMenu.value?.toggle(event);
};
const onRowSelect = (event: any) => {
  void openEdit(event.data.pkid);
  selected.value = null;
};
async function toggleActive(machine: any) {
  try {
    const result = await mfgPost<Machine>(`/WebToggleManufacturingMachine/${machine.pkid}`);
    notify("success", result.active ? "Máquina reactivada" : "Máquina inactivada", result.active ? undefined : "No admite nuevas asignaciones; la ficha y sus autorizaciones se conservan.");
    void refresh();
  } catch (error) {
    notify("error", "No se pudo cambiar el estado", mfgMessage(error));
  }
}
const rowMenuItems = computed(() => {
  const machine = menuMachine.value;
  if (!machine) return [];
  return [
    { label: "Editar máquina", icon: "pi pi-pencil", command: () => openEdit(machine.pkid) },
    { label: "Operarios autorizados", icon: "pi pi-users", command: () => openEdit(machine.pkid, "operators") },
    { label: machine.active ? "Inactivar máquina" : "Reactivar máquina", icon: machine.active ? "pi pi-eye-slash" : "pi pi-eye", command: () => toggleActive(machine) },
  ];
});

onMounted(async () => {
  try {
    const data = await mfgGet<any>("/WebGetManufacturingWorkCenters", { page: 0, size: 200 });
    centers.value = data.content ?? [];
  } catch (error) {
    notify("error", "No se pudieron cargar los centros de trabajo", mfgMessage(error));
  }
});
</script>

<style scoped>
.machine-page { width: 100%; padding: 18px 16px 94px; color: #243044; background: linear-gradient(180deg, #f7faf1 0%, #fff 32%); }
.page-toolbar { position: relative; overflow: hidden; display: flex; align-items: center; justify-content: space-between; gap: 24px; padding: 18px 20px; border: 1px solid #dfe8c8; border-radius: 15px; background: #fff; box-shadow: 0 6px 18px rgba(31, 41, 55, 0.055); }
.toolbar-title { display: flex; align-items: center; gap: 15px; }
.toolbar-icon { display: grid; width: 50px; height: 50px; flex: 0 0 auto; place-items: center; border-radius: 13px; color: #fff; background: linear-gradient(135deg, #38a4d8, #2875b6); box-shadow: 0 7px 16px rgba(40, 117, 182, 0.22); }
.breadcrumb { color: #7d9e0b; font-size: 0.76rem; font-weight: 750; }
.toolbar-title h1 { margin: 2px 0 0; font-size: 1.45rem; }
.toolbar-title p { margin: 3px 0 0; color: #778192; font-size: 0.84rem; }
.toolbar-actions { display: flex; align-items: center; gap: 7px; }
.data-panel { overflow: hidden; margin-top: 16px; border: 1px solid #dde4d1; border-radius: 14px; background: #fff; box-shadow: 0 5px 18px rgba(31, 41, 55, 0.055); }
.maintenance-toolbar { padding: 13px 17px; border: 0; border-bottom: 1px solid #e8ecf0; border-radius: 0; background: #fff; }
.workspace-heading { display: flex; flex-direction: column; gap: 3px; }
.workspace-heading span { color: #344054; font-size: 1rem; font-weight: 800; }
.workspace-heading small { color: #8a93a2; font-size: 0.82rem; }
.maintenance-toolbar :deep(.new-document) { border-color: #9cc10a; background: #9cc10a; color: #253000; }
.table-shell { height: 650px; }
.machine-filter { width: 200px; }
.code-pill { display: inline-flex; padding: 4px 8px; border-radius: 6px; color: #315f7d; background: #e8f5fb; font-size: 0.78rem; font-weight: 800; }
.status-tag { display: inline-flex; padding: 4px 8px; border-radius: 999px; font-size: 0.72rem; font-weight: 750; }
.is-active { color: #22774a; background: #dcf7e7; }
.is-inactive { color: #7c6470; background: #f1e9ed; }
.row-actions { display: flex; gap: 2px; }
.muted { color: #8a93a2; }
@media (max-width: 680px) { .page-toolbar { align-items: flex-start; flex-direction: column; } .machine-filter { width: 100%; } }
</style>
