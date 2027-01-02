<!-- Alta y edición de una máquina, con sus operarios autorizados. La comparten el maestro de máquinas y el asistente CAD. -->
<template>
  <Dialog v-model:visible="dialogVisible" modal :header="form.pkid ? `Máquina ${form.code}` : 'Nueva máquina'" :style="{ width: 'min(900px, 97vw)' }" :draggable="false" class="kiwik-dialog machine-dialog">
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
            <FloatLabel variant="on"><Select labelId="mcCenter" v-model="form.workCenterId" :options="centerOptions" optionLabel="label" optionValue="value" filter class="w-full" /><label for="mcCenter">Centro de trabajo *</label></FloatLabel>
            <div>
              <FloatLabel variant="on"><InputNumber inputId="mcMax" v-model="form.maxOperators" :min="1" :max="MAX_OPERATORS_LIMIT" :maxFractionDigits="0" showButtons class="w-full" :invalid="Boolean(maxError && touched)" /><label for="mcMax">Máx. operarios simultáneos *</label></FloatLabel>
              <small v-if="maxError && touched" class="field-error">{{ maxError }}</small>
              <small v-else class="muted">Personas que pueden trabajar a la vez en una orden en esta máquina. La máquina hace una orden a la vez; cada fase indica cuántos operarios necesita.</small>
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
</template>

<script setup lang="ts">
import { computed, reactive, ref } from "vue";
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
import { useCompanyStore } from "@/stores/companyStore";
import { MAX_OPERATORS_LIMIT, formatAuthorizedAt, maxOperatorsError, mfgGet, mfgMessage, mfgPost, type Machine, type MachineOperator } from "@/services/Fabricacion/machinesApi";

/** `changed`: se ha guardado (con la máquina y si es nueva) o han cambiado sus operarios (sin nada). */
const emit = defineEmits<{ changed: [machine?: Machine, isNew?: boolean] }>();
const toast = useToast();
const companyStore = useCompanyStore();
const notify = (severity: string, summary: string, detail?: string) =>
  toast.add({ severity: severity as any, summary, detail, life: companyStore.companyInfo.toastDuration ?? 3000 });

const operatorMenu = ref();
const menuOperator = ref<MachineOperator | null>(null);
const centers = ref<any[]>([]);
/** Se leen al abrir: puede haberse creado un centro hace un momento. */
async function loadCenters() {
  try {
    const data = await mfgGet<any>("/WebGetManufacturingWorkCenters", { page: 0, size: 200 });
    centers.value = data.content ?? [];
  } catch (error) {
    notify("error", "No se pudieron cargar los centros de trabajo", mfgMessage(error));
  }
}
// En el alta y la edición sólo se ofrecen centros activos (más el que ya tenga la máquina).
const centerOptions = computed(() =>
  centers.value.filter((c) => c.active || c.pkid === form.workCenterId).map((c) => ({ value: c.pkid, label: `${c.code} — ${c.name}${c.active ? "" : " (inactivo)"}` })),
);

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

/** `workCenterId`: el centro ya elegido, si se viene de uno. */
function openNew(workCenterId: number | null = null) {
  void loadCenters();
  apply({ ...emptyMachine(), workCenterId });
  touched.value = false;
  tab.value = "data";
  newOperatorId.value = null;
  dialogVisible.value = true;
}

async function openEdit(id: number, targetTab = "data") {
  void loadCenters();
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
    emit("changed", saved, wasNew);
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
    emit("changed");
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
    emit("changed");
  } catch (error) {
    notify("error", "No se pudo retirar la autorización", mfgMessage(error));
  }
}
const operatorMenuItems = computed(() => {
  const operator = menuOperator.value;
  return operator ? [{ label: "Quitar autorización", icon: "pi pi-user-minus", command: () => removeOperator(operator) }] : [];
});

defineExpose({ openNew, openEdit });
</script>

<!-- El diálogo se pinta fuera del componente (teleport), así que no puede ser "scoped". -->
<style>
.machine-dialog .dialog-intro { display: flex; align-items: flex-start; gap: 10px; margin: 6px 0 18px; padding: 11px 13px; border: 1px solid #cbdafd; border-radius: 9px; color: #2758a5; background: #f0f6ff; }
.machine-dialog .dialog-intro p { margin: 0; font-size: 0.82rem; }
.machine-dialog .machine-form { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1.2rem 1rem; align-items: start; padding-top: 0.4rem; }
.machine-dialog .machine-form .description-field { grid-column: 1 / -1; }
.machine-dialog .field-error { display: block; margin-top: 4px; color: #b3342f; font-size: 0.8rem; }
.machine-dialog .muted { color: #8a93a2; font-size: 0.8rem; }
.machine-dialog .operator-add { display: flex; align-items: center; gap: 0.7rem; margin-bottom: 1rem; }
.machine-dialog .empty-note { padding: 1rem; color: #8a93a2; text-align: center; }
.machine-dialog .dialog-footer { width: 100%; }
.machine-dialog .dialog-footer > div:last-child { display: flex; justify-content: flex-end; gap: 8px; }
.machine-dialog .kiwik-separator { height: 1.5px; margin: 4px 0 12px; background: #9cc10a; }
@media (max-width: 700px) { .machine-dialog .machine-form { grid-template-columns: 1fr; } }
</style>
