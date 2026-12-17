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

    <Dialog v-model:visible="dialogVisible" modal :header="form.pkid ? `Máquina ${form.code}` : 'Nueva máquina'" :style="{ width: 'min(900px, 97vw)' }" :draggable="false" class="kiwik-dialog">
      <Tabs v-model:value="tab">
        <TabList>
          <Tab value="data">Datos</Tab>
          <Tab value="operators" :disabled="!form.pkid">Operarios autorizados</Tab>
        </TabList>
        <TabPanels>
          <TabPanel value="data">
            <div class="dialog-intro"><i class="pi pi-info-circle"></i><p>Activa no significa libre: una máquina activa sólo admite los trabajos que permita su disponibilidad. Inactivarla impide nuevas asignaciones sin borrar su ficha ni sus autorizaciones.</p></div>
            <div class="machine-form">
              <div>
                <FloatLabel variant="on"><InputText id="mcCode" v-model="form.code" maxlength="50" class="w-full" autofocus /><label for="mcCode">Código *</label></FloatLabel>
                <small v-if="form.pkid" class="muted">Puedes corregirlo: se actualiza en todas las pantallas y no puede coincidir con otra máquina.</small>
              </div>
              <FloatLabel variant="on"><InputText id="mcName" v-model="form.name" maxlength="145" class="w-full" /><label for="mcName">Nombre *</label></FloatLabel>
              <FloatLabel variant="on"><Select id="mcCenter" v-model="form.workCenterId" :options="centerOptions" optionLabel="label" optionValue="value" filter class="w-full" /><label for="mcCenter">Centro de trabajo *</label></FloatLabel>
              <div>
                <FloatLabel variant="on"><InputNumber id="mcMax" v-model="form.maxOperators" :min="1" :max="MAX_OPERATORS_LIMIT" :maxFractionDigits="0" showButtons class="w-full" :invalid="Boolean(maxError && touched)" /><label for="mcMax">Máx. operarios simultáneos *</label></FloatLabel><small class="muted">Personas que pueden trabajar a la vez en una orden en esta máquina. La máquina hace una orden a la vez; cada fase indica cuántos operarios necesita.</small>
                <small v-if="maxError && touched" class="field-error">{{ maxError }}</small>
                <small v-else class="muted">Cuántas personas admite a la vez; no es lo mismo que cuántas pide cada operación.</small>
              </div>
              <FloatLabel variant="on" class="description-field"><Textarea id="mcDesc" v-model="form.description" rows="4" maxlength="10000" autoResize class="w-full" /><label for="mcDesc">Descripción y observaciones</label></FloatLabel>
            </div>
          </TabPanel>
          <TabPanel value="operators">
            <div class="dialog-intro"><i class="pi pi-users"></i><p>Sólo pueden autorizarse empleados en alta y habilitados para Fabricación; no necesitan cuenta de ERP. Si un empleado causa baja o pierde la habilitación deja de ser elegible, pero su autorización se conserva.</p></div>
            <div class="operator-add">
              <FloatLabel variant="on" class="flex-1">
                <Select id="mcOperator" v-model="newOperatorId" :options="operatorOptions" optionLabel="label" optionValue="id" filter :filterPlaceholder="'Buscar empleado'" showClear class="w-full" :loading="loadingOptions" @filter="onOperatorFilter" @show="loadOperatorOptions('')" />
                <label for="mcOperator">Empleado a autorizar</label>
              </FloatLabel>
              <Button label="Autorizar" icon="pi pi-user-plus" :disabled="!newOperatorId" :loading="authorizing" @click="authorize" />
            </div>
            <DataTable :value="form.operators || []" size="small" dataKey="employeeId" class="operator-table">
              <template #empty><div class="empty-note">Esta máquina no tiene operarios autorizados: no ofrece candidatos.</div></template>
              <Column field="code" header="Código" style="width: 110px" />
              <Column field="name" header="Empleado"><template #body="{ data }"><strong>{{ data.name }}</strong><small v-if="data.jobTitle" class="muted"> · {{ data.jobTitle }}</small></template></Column>
              <Column header="Situación" style="width: 230px">
                <template #body="{ data }"><Tag :value="data.eligible ? 'Elegible' : data.reason" :severity="data.eligible ? 'success' : 'warn'" /></template>
              </Column>
              <Column header="Autorizado" style="width: 140px"><template #body="{ data }">{{ formatAuthorizedAt(data.authorizedAt) }}</template></Column>
              <Column header="Acciones" style="width: 85px"><template #body="{ data }"><Button icon="pi pi-ellipsis-v" text rounded title="Acciones del operario" @click.stop="openOperatorMenu($event, data)" /></template></Column>
            </DataTable>
            <Menu ref="operatorMenu" :model="operatorMenuItems" popup />
          </TabPanel>
        </TabPanels>
      </Tabs>
      <template #footer>
        <div class="dialog-footer">
          <div class="kiwik-separator"></div>
          <div>
            <Button label="Cerrar" text severity="secondary" @click="dialogVisible = false" />
            <Button v-if="tab === 'data'" :label="form.pkid ? 'Guardar cambios' : 'Crear máquina'" icon="pi pi-check" :loading="saving" @click="save" />
          </div>
        </div>
      </template>
    </Dialog>
  </main>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, reactive, ref, watch } from "vue";
import { useRouter } from "vue-router";
import { useToast } from "primevue/usetoast";
import Button from "primevue/button";
import Column from "primevue/column";
import DataTable from "primevue/datatable";
import Dialog from "primevue/dialog";
import FloatLabel from "primevue/floatlabel";
import InputNumber from "primevue/inputnumber";
import InputText from "primevue/inputtext";
import Menu from "primevue/menu";
import Select from "primevue/select";
import Tab from "primevue/tab";
import TabList from "primevue/tablist";
import TabPanel from "primevue/tabpanel";
import TabPanels from "primevue/tabpanels";
import Tabs from "primevue/tabs";
import Tag from "primevue/tag";
import Textarea from "primevue/textarea";
import Toast from "primevue/toast";
import Toolbar from "primevue/toolbar";
import GenericDataTable from "@/components/shared/GenericDataTable.vue";
import PnResumenMaquinas from "./Pn_ResumenMaquinas.vue";
import { useAuthStore } from "@/stores/authStore";
import { useCompanyStore } from "@/stores/companyStore";
import { MAX_OPERATORS_LIMIT, formatAuthorizedAt, maxOperatorsError, mfgGet, mfgMessage, mfgPost, type Machine, type MachineOperator } from "@/services/Fabricacion/machinesApi";

const router = useRouter();
const toast = useToast();
const auth = useAuthStore();
const companyStore = useCompanyStore();
const notify = (severity: string, summary: string, detail?: string) =>
  toast.add({ severity: severity as any, summary, detail, life: companyStore.companyInfo.toastDuration ?? 3000 });

const table = ref<InstanceType<typeof GenericDataTable>>();
const rowMenu = ref();
const operatorMenu = ref();
const selected = ref<any>(null);
const menuMachine = ref<any>(null);
const menuOperator = ref<MachineOperator | null>(null);

const centers = ref<any[]>([]);
const centerFilter = ref<number | "">("");
const activeFilter = ref<"" | "true" | "false">("");
const centerFilterOptions = computed(() => [{ value: "", label: "Todos los centros" }, ...centers.value.map((c) => ({ value: c.pkid, label: c.name }))]);
const activeFilterOptions = [
  { value: "", label: "Todas" },
  { value: "true", label: "Activas" },
  { value: "false", label: "Inactivas" },
];
// En el alta y la edición sólo se ofrecen centros activos (más el que ya tenga la máquina).
const centerOptions = computed(() =>
  centers.value.filter((c) => c.active || c.pkid === form.workCenterId).map((c) => ({ value: c.pkid, label: `${c.code} — ${c.name}${c.active ? "" : " (inactivo)"}` })),
);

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

// ------------------------------------------------------------------------------------------------ ficha
const dialogVisible = ref(false);
const tab = ref("data");
const saving = ref(false);
const touched = ref(false);
const emptyMachine = (): Machine => ({ pkid: null, code: "", name: "", description: "", workCenterId: null, maxOperators: 1, active: true, operators: [] });
const form = reactive<Machine>(emptyMachine());
const maxError = computed(() => maxOperatorsError(form.maxOperators));

function apply(data: Machine) {
  Object.assign(form, emptyMachine(), data);
}

function openNew() {
  apply(emptyMachine());
  touched.value = false;
  tab.value = "data";
  newOperatorId.value = null;
  dialogVisible.value = true;
}

async function openEdit(id: number, targetTab = "data") {
  try {
    apply(await mfgGet<Machine>(`/WebGetManufacturingMachine/${id}`));
    touched.value = false;
    tab.value = targetTab;
    newOperatorId.value = null;
    operatorOptions.value = [];
    dialogVisible.value = true;
  } catch (error) {
    notify("error", "No se pudo abrir la máquina", mfgMessage(error));
  }
}

async function save() {
  touched.value = true;
  if (!form.name.trim()) return notify("warn", "Falta el nombre", "Indica el nombre de la máquina.");
  if (!form.workCenterId) return notify("warn", "Falta el centro", "Selecciona el centro de trabajo.");
  if (!form.code.trim()) return notify("warn", "Falta el código", "Indica el código de la máquina.");
  if (maxError.value) return notify("warn", "Máximo de operarios no válido", maxError.value);
  saving.value = true;
  try {
    const wasNew = !form.pkid;
    const saved = await mfgPost<Machine>("/WebSaveManufacturingMachine", {
      pkid: form.pkid, code: form.code, name: form.name, description: form.description, workCenterId: form.workCenterId, maxOperators: form.maxOperators,
    });
    notify("success", wasNew ? "Máquina creada" : "Máquina guardada");
    void refresh();
    if (wasNew) {
      // Una máquina nueva sigue abierta en la pestaña de operarios para autorizarlos; al editar una existente se cierra.
      apply(saved);
      tab.value = "operators";
    } else {
      dialogVisible.value = false;
    }
  } catch (error) {
    notify("error", "No se pudo guardar la máquina", mfgMessage(error));
  } finally {
    saving.value = false;
  }
}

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

// --------------------------------------------------------------------------------------------- operarios
const operatorOptions = ref<any[]>([]);
const newOperatorId = ref<number | null>(null);
const loadingOptions = ref(false);
const authorizing = ref(false);
let filterTimer: number | undefined;

async function loadOperatorOptions(query: string) {
  if (!form.pkid) return;
  loadingOptions.value = true;
  try {
    operatorOptions.value = await mfgGet<any[]>("/WebGetManufacturingMachineOperatorOptions", { machineId: form.pkid, query: encodeURIComponent(query.trim()) });
  } catch (error) {
    operatorOptions.value = [];
    notify("error", "No se pudo cargar la lista de empleados", mfgMessage(error));
  } finally {
    loadingOptions.value = false;
  }
}
const onOperatorFilter = (event: { value: string }) => {
  window.clearTimeout(filterTimer);
  filterTimer = window.setTimeout(() => void loadOperatorOptions(event.value ?? ""), 300);
};

async function authorize() {
  if (!form.pkid || !newOperatorId.value || authorizing.value) return;
  authorizing.value = true;
  try {
    apply(await mfgPost<Machine>("/WebAddManufacturingMachineOperator", { machineId: form.pkid, employeeId: newOperatorId.value }));
    notify("success", "Operario autorizado");
    newOperatorId.value = null;
    await loadOperatorOptions("");
    void refresh();
  } catch (error) {
    notify("error", "No se pudo autorizar", mfgMessage(error));
  } finally {
    authorizing.value = false;
  }
}

const openOperatorMenu = (event: Event, operator: MachineOperator) => {
  menuOperator.value = operator;
  operatorMenu.value?.toggle(event);
};
async function removeOperator(operator: MachineOperator) {
  if (!form.pkid) return;
  try {
    apply(await mfgPost<Machine>(`/WebRemoveManufacturingMachineOperator/${form.pkid}/${operator.employeeId}`));
    notify("success", "Autorización retirada", `${operator.name} ya no está autorizado en esta máquina.`);
    operatorOptions.value = [];
    void refresh();
  } catch (error) {
    notify("error", "No se pudo retirar la autorización", mfgMessage(error));
  }
}
const operatorMenuItems = computed(() => {
  const operator = menuOperator.value;
  return operator ? [{ label: "Quitar autorización", icon: "pi pi-user-minus", command: () => removeOperator(operator) }] : [];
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

<!-- Estilos del diálogo: va fuera de la tabla (teleport), así que no puede ser "scoped". -->
<style>
.kiwik-dialog .dialog-intro { display: flex; align-items: flex-start; gap: 10px; margin: 6px 0 18px; padding: 11px 13px; border: 1px solid #cbdafd; border-radius: 9px; color: #2758a5; background: #f0f6ff; }
.kiwik-dialog .dialog-intro p { margin: 0; font-size: 0.82rem; }
.kiwik-dialog .machine-form { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1.2rem 1rem; padding-top: 0.4rem; }
.kiwik-dialog .machine-form .description-field { grid-column: 1 / -1; }
.kiwik-dialog .field-error { display: block; margin-top: 4px; color: #b3342f; font-size: 0.8rem; }
.kiwik-dialog .muted { color: #8a93a2; font-size: 0.8rem; }
.kiwik-dialog .operator-add { display: flex; align-items: center; gap: 0.7rem; margin-bottom: 1rem; }
.kiwik-dialog .empty-note { padding: 1rem; color: #8a93a2; text-align: center; }
.kiwik-dialog .dialog-footer { width: 100%; }
.kiwik-dialog .dialog-footer > div:last-child { display: flex; justify-content: flex-end; gap: 8px; }
.kiwik-dialog .kiwik-separator { height: 1.5px; margin: 4px 0 12px; background: #9cc10a; }
@media (max-width: 700px) { .kiwik-dialog .machine-form { grid-template-columns: 1fr; } }
</style>
