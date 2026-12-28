<template>
  <Dialog v-model:visible="open" modal :header="form.id ? `Empleado ${form.code}` : 'Nuevo empleado'" :style="{ width: 'min(1000px, 97vw)' }" :draggable="false" class="kiwik-dialog">
    <div class="hr-note" v-if="form.id">
      <i class="pi pi-info-circle"></i>
      <span>
        Estado laboral: <Tag :value="EMPLOYMENT_STATUS[form.status]?.label" :severity="EMPLOYMENT_STATUS[form.status]?.severity" />
        <span v-if="form.archived"> · <Tag value="Ficha archivada" severity="secondary" /></span>
        · Se calcula con las fechas de alta y baja; la indisponibilidad no es una baja.
      </span>
    </div>

    <Tabs v-model:value="tab">
      <TabList>
        <Tab value="data">Datos</Tab>
        <Tab value="shift" :disabled="!form.id">Turno y calendario</Tab>
        <Tab value="unavailability" :disabled="!form.id">Indisponibilidades</Tab>
        <Tab value="preview" :disabled="!form.id">Horario efectivo</Tab>
      </TabList>
      <TabPanels>
        <TabPanel value="data">
          <div class="hr-form-grid">
            <FloatLabel variant="on"><InputText id="empCode" v-model="form.code" class="w-full" maxlength="30" :disabled="!canMaintain" /><label for="empCode">Código *</label></FloatLabel>
            <FloatLabel variant="on" class="span-2"><InputText id="empName" v-model="form.name" class="w-full" maxlength="145" :disabled="!canMaintain" /><label for="empName">Nombre completo *</label></FloatLabel>
            <FloatLabel variant="on"><DatePicker id="empHire" v-model="form.hireDate" dateFormat="dd/mm/yy" showIcon class="w-full" :disabled="!canMaintain" /><label for="empHire">Fecha de alta *</label></FloatLabel>
            <FloatLabel variant="on"><DatePicker id="empTerm" v-model="form.terminationDate" dateFormat="dd/mm/yy" showIcon showButtonBar class="w-full" :disabled="!canMaintain" /><label for="empTerm">Fecha de baja</label></FloatLabel>
            <small class="hr-muted">La baja es el primer día en que ya no consta de alta.</small>
            <FloatLabel variant="on"><InputText id="empJob" v-model="form.jobTitle" class="w-full" maxlength="120" :disabled="!canMaintain" /><label for="empJob">Puesto</label></FloatLabel>
            <FloatLabel variant="on"><InputText id="empDept" v-model="form.department" class="w-full" maxlength="120" :disabled="!canMaintain" /><label for="empDept">Departamento</label></FloatLabel>
            <div class="hr-center-field">
              <FloatLabel variant="on" class="flex-1"><Select id="empCenter" v-model="form.workCenterId" :options="centers" optionLabel="label" optionValue="id" showClear class="w-full" :disabled="!canMaintain" /><label for="empCenter">Centro de trabajo</label></FloatLabel>
              <Button v-if="canMaintain" icon="pi pi-plus" severity="secondary" outlined title="Nuevo centro de trabajo" @click="centerDialog = true" />
            </div>
            <FloatLabel variant="on"><InputText id="empMail" v-model="form.email" class="w-full" maxlength="145" :disabled="!canMaintain" /><label for="empMail">Correo corporativo</label></FloatLabel>
            <FloatLabel variant="on"><InputText id="empPhone" v-model="form.phone" class="w-full" maxlength="40" :disabled="!canMaintain" /><label for="empPhone">Teléfono corporativo</label></FloatLabel>
            <div></div>
            <FloatLabel variant="on" class="span-2">
              <Select id="empUser" v-model="form.userId" :options="userOptions" optionLabel="label" optionValue="id" showClear filter :filterPlaceholder="'Buscar usuario'" resetFilterOnHide :loading="usersLoading" class="w-full" :disabled="!canMaintain || loadingEmployee" @before-show="loadUsers('')" @change="rememberUser" @filter="onUserFilter">
                <template #empty>{{ usersEmptyText }}</template>
                <template #emptyfilter>{{ usersLoading || usersError ? usersEmptyText : "Ningún usuario disponible coincide con la búsqueda." }}</template>
              </Select>
              <label for="empUser">Usuario ERP (opcional)</label>
            </FloatLabel>
            <div v-if="usersError" role="alert">
              <small class="hr-error">No se pudo cargar la lista de usuarios. {{ usersError }}<template v-if="form.userId"> El usuario vinculado se conserva al guardar.</template></small>
              <Button label="Reintentar" icon="pi pi-refresh" text size="small" :loading="usersLoading" @click="loadUsers('')" />
            </div>
            <small v-else class="hr-muted">Vincular no crea cuentas ni cambia accesos, roles, PIN ni zonas de TPV. Solo salen usuarios activos que no son de otro empleado.</small>
            <div class="span-3">
              <label class="flex align-items-center gap-2"><Checkbox v-model="form.manufacturingEnabled" binary :disabled="!canMaintain" /> Habilitado para Fabricación</label>
              <small class="hr-muted">Por ahora sólo se guarda el dato: no concede permisos ni crea registro de operario.</small>
            </div>
          </div>
        </TabPanel>

        <TabPanel value="shift">
          <h3 class="hr-section-title">Turno asignado</h3>
          <DataTable :value="form.assignments" size="small">
            <template #empty><div class="hr-empty">Sin turno asignado.</div></template>
            <Column header="Turno"><template #body="{ data }">{{ data.templateCode }} — {{ data.templateName }}</template></Column>
            <Column header="Desde"><template #body="{ data }">{{ formatDate(data.validFrom) }}</template></Column>
            <Column header="Situación">
              <template #body="{ data }">
                <Tag v-if="data.current" value="Vigente" severity="success" />
                <Tag v-else-if="data.future" value="Programado" severity="info" />
                <Tag v-else value="Anterior" severity="secondary" />
              </template>
            </Column>
            <Column v-if="canMaintain" header="" style="width: 5%">
              <template #body="{ data }"><Button v-if="data.future" icon="pi pi-trash" text rounded severity="danger" title="Anular cambio programado" @click="removeAssignment(data.id)" /></template>
            </Column>
          </DataTable>
          <div v-if="canMaintain" class="hr-form-grid" style="margin-top: 1rem">
            <FloatLabel variant="on" class="span-2"><Select id="asgTemplate" v-model="assign.templateId" :options="templates" optionLabel="label" optionValue="id" filter class="w-full" /><label for="asgTemplate">Turno</label></FloatLabel>
            <FloatLabel variant="on"><DatePicker id="asgFrom" v-model="assign.validFrom" dateFormat="dd/mm/yy" showIcon class="w-full" /><label for="asgFrom">Rige desde</label></FloatLabel>
            <div class="span-3"><Button label="Asignar turno" icon="pi pi-check" size="small" :disabled="!assign.templateId || !assign.validFrom" @click="saveAssignment" />
              <small class="hr-muted"> Se conserva el turno anterior; cada asignación rige hasta que empieza la siguiente.</small></div>
          </div>

          <h3 class="hr-section-title" style="margin-top: 1.4rem">Calendario laboral aplicado</h3>
          <DataTable :value="form.appliedCalendars" size="small">
            <Column field="year" header="Año" style="width: 10%" />
            <Column header="Calendario"><template #body="{ data }">{{ data.name || "Calendario no configurado" }}</template></Column>
            <Column header="Origen"><template #body="{ data }">{{ sourceLabel(data.source) }}</template></Column>
          </DataTable>
          <small class="hr-muted">Se hereda del calendario por defecto del centro; la excepción individual prevalece y no altera el del centro. Los cambios se aplican al guardar la ficha.</small>
          <div v-for="(item, index) in form.calendarOverrides" :key="index" class="hr-form-grid" style="margin-top: .6rem">
            <FloatLabel variant="on"><InputNumber v-model="item.year" :useGrouping="false" :min="2000" :max="2100" class="w-full" inputClass="w-full" @update:modelValue="loadOverrideCalendars(item)" /><label>Año</label></FloatLabel>
            <FloatLabel variant="on" class="span-2"><Select v-model="item.calendarId" :options="item.options || []" optionLabel="label" optionValue="id" showClear class="w-full" /><label>Calendario individual</label></FloatLabel>
            <div class="span-3" v-if="canMaintain"><Button icon="pi pi-times" text severity="secondary" label="Quitar excepción" size="small" @click="form.calendarOverrides.splice(index, 1)" /></div>
          </div>
          <Button v-if="canMaintain" label="Añadir excepción individual" icon="pi pi-plus" text size="small" @click="addOverride" />
        </TabPanel>

        <TabPanel value="unavailability">
          <div class="hr-note"><i class="pi pi-info-circle"></i><span>Rango de fechas inclusive. Una indisponibilidad temporal no equivale a una baja y no cambia el estado laboral ni la cuenta ERP.</span></div>
          <DataTable :value="form.unavailabilities" size="small" style="margin-top: .8rem">
            <template #empty><div class="hr-empty">Sin indisponibilidades.</div></template>
            <Column header="Desde"><template #body="{ data }">{{ formatDate(data.from) }}</template></Column>
            <Column header="Hasta"><template #body="{ data }">{{ formatDate(data.to) }}</template></Column>
            <Column v-if="canMaintain" header="" style="width: 5%"><template #body="{ data }"><Button icon="pi pi-trash" text rounded severity="danger" @click="removeUnavailability(data.id)" /></template></Column>
          </DataTable>
          <div v-if="canMaintain" class="hr-form-grid" style="margin-top: 1rem">
            <FloatLabel variant="on"><DatePicker id="unFrom" v-model="unavailability.from" dateFormat="dd/mm/yy" showIcon class="w-full" /><label for="unFrom">Desde</label></FloatLabel>
            <FloatLabel variant="on"><DatePicker id="unTo" v-model="unavailability.to" dateFormat="dd/mm/yy" showIcon class="w-full" /><label for="unTo">Hasta</label></FloatLabel>
            <div><Button label="Registrar" icon="pi pi-check" size="small" :disabled="!unavailability.from || !unavailability.to" @click="saveUnavailability" /></div>
            <small v-if="unavailabilityError" class="hr-error span-3">{{ unavailabilityError }}</small>
          </div>
        </TabPanel>

        <TabPanel value="preview">
          <div class="hr-note"><i class="pi pi-eye"></i><span>Vista de consulta: no registra fichajes ni partes de trabajo y no reserva capacidad de taller.</span></div>
          <div class="hr-form-grid" style="margin-top: .8rem">
            <FloatLabel variant="on"><DatePicker id="pvFrom" v-model="preview.from" dateFormat="dd/mm/yy" showIcon class="w-full" /><label for="pvFrom">Desde</label></FloatLabel>
            <FloatLabel variant="on"><DatePicker id="pvTo" v-model="preview.to" dateFormat="dd/mm/yy" showIcon class="w-full" /><label for="pvTo">Hasta</label></FloatLabel>
            <div><Button label="Consultar" icon="pi pi-search" size="small" :loading="preview.loading" @click="loadPreview" /></div>
          </div>
          <div v-if="preview.result" style="margin-top: 1rem">
            <p class="hr-muted">
              <span v-for="c in preview.result.calendars" :key="c.year">{{ c.year }}: {{ c.name || "Calendario no configurado" }} ({{ sourceLabel(c.source) }}) · </span>
            </p>
            <DataTable :value="preview.result.days" size="small" scrollable scrollHeight="340px">
              <Column header="Fecha" style="width: 14%"><template #body="{ data }">{{ WEEKDAYS[data.weekday - 1].substring(0, 3) }} {{ formatDate(data.date) }}</template></Column>
              <Column header="Turno"><template #body="{ data }">{{ data.shiftName ? `${data.shiftName} (v${data.shiftVersion})` : "—" }}</template></Column>
              <Column header="Horas previstas" style="width: 16%">
                <template #body="{ data }">{{ formatHours(data.hours) }}<span v-if="data.provisional" class="hr-muted"> (provisional)</span></template>
              </Column>
              <Column header="Situación">
                <template #body="{ data }"><span class="hr-chip" :class="chipClass(data.reason)">{{ DAY_REASONS[data.reason] }}</span> <span v-if="data.holidayName" class="hr-muted">{{ data.holidayName }}</span></template>
              </Column>
            </DataTable>
            <p class="hr-section-title" style="margin-top: .8rem">
              Total confirmado: {{ formatHours(preview.result.confirmedHours) }}
              <span v-if="preview.result.provisionalHours > 0" class="hr-muted"> · Provisional (sin calendario confirmado): {{ formatHours(preview.result.provisionalHours) }}</span>
            </p>
          </div>
        </TabPanel>
      </TabPanels>
    </Tabs>

    <template #footer>
      <div class="hr-dialog-footer">
        <div class="hr-separator"></div>
        <div class="hr-dialog-actions">
          <Button v-if="form.id && canMaintain" :label="form.archived ? 'Reactivar ficha' : 'Archivar ficha'" icon="pi pi-inbox" severity="secondary" text class="hr-footer-left" @click="toggleArchive" />
          <Button label="Cerrar" severity="secondary" text @click="open = false" />
          <Button v-if="canMaintain" label="Guardar" icon="pi pi-check" :loading="saving" :disabled="loadingEmployee" @click="save" />
        </div>
      </div>
    </template>
  </Dialog>

  <Dialog v-model:visible="centerDialog" modal header="Nuevo centro de trabajo" :style="{ width: '28rem' }" :draggable="false" class="kiwik-dialog">
    <div class="hr-form-grid" style="grid-template-columns: 1fr">
      <FloatLabel variant="on"><InputText id="ctCode" v-model="centerForm.code" class="w-full" maxlength="30" /><label for="ctCode">Código *</label></FloatLabel>
      <FloatLabel variant="on"><InputText id="ctName" v-model="centerForm.name" class="w-full" maxlength="145" /><label for="ctName">Nombre *</label></FloatLabel>
      <small class="hr-muted">Centro de personal para turnos y calendarios; no es una máquina ni un puesto de Fabricación.</small>
    </div>
    <template #footer><div class="hr-dialog-footer"><div class="hr-separator"></div><div class="hr-dialog-actions"><Button label="Cancelar" text severity="secondary" @click="centerDialog = false" /><Button label="Crear centro" icon="pi pi-check" @click="saveCenter" /></div></div></template>
  </Dialog>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from "vue";
import { useToast } from "primevue/usetoast";
import Dialog from "primevue/dialog";
import Button from "primevue/button";
import Tabs from "primevue/tabs";
import TabList from "primevue/tablist";
import Tab from "primevue/tab";
import TabPanels from "primevue/tabpanels";
import TabPanel from "primevue/tabpanel";
import InputText from "primevue/inputtext";
import InputNumber from "primevue/inputnumber";
import DatePicker from "primevue/datepicker";
import Select from "primevue/select";
import Checkbox from "primevue/checkbox";
import FloatLabel from "primevue/floatlabel";
import DataTable from "primevue/datatable";
import Column from "primevue/column";
import Tag from "primevue/tag";
import { useCompanyStore } from "@/stores/companyStore";
import { DAY_REASONS, EMPLOYMENT_STATUS, WEEKDAYS, formatDate, formatHours, fromIso, hrGet, hrMessage, hrPost, toIso } from "@/services/RecursosHumanos/hrApi";
import "./rrhh.css";

const props = defineProps<{ visible: boolean; employeeId: number | null; centers: any[]; canMaintain: boolean }>();
const emit = defineEmits<{ (e: "update:visible", v: boolean): void; (e: "saved"): void; (e: "centers-changed"): void }>();

const toast = useToast();
const companyStore = useCompanyStore();
const life = () => companyStore.companyInfo.toastDuration ?? 3000;
const notify = (severity: string, summary: string, detail?: string) => toast.add({ severity: severity as any, summary, detail, life: life() });

const open = computed({ get: () => props.visible, set: (v) => emit("update:visible", v) });
const tab = ref("data");
const saving = ref(false);
const templates = ref<any[]>([]);
const loadingEmployee = ref(false);
type UserOption = { id: number; label: string };
/** Usuarios que se pueden vincular, tal como los da el Back. */
const users = ref<UserOption[]>([]);
/** El usuario elegido o ya vinculado: se sigue viendo aunque no esté en la lista (búsqueda, error de carga o cuenta desactivada). */
const pickedUser = ref<UserOption | null>(null);
const usersLoading = ref(false);
const usersError = ref("");
const userOptions = computed(() => {
  const picked = pickedUser.value;
  return picked && picked.id === form.userId && !users.value.some((u) => u.id === picked.id) ? [picked, ...users.value] : users.value;
});
const usersEmptyText = computed(() => (usersLoading.value ? "Cargando usuarios…" : usersError.value ? "No se pudo cargar la lista de usuarios." : "No hay ningún usuario disponible: todos los activos están vinculados a otro empleado."));
const rememberUser = (event: { value: number | null }) => { pickedUser.value = users.value.find((u) => u.id === event.value) ?? (pickedUser.value?.id === event.value ? pickedUser.value : null); };
const centerDialog = ref(false);
const centerForm = reactive({ code: "", name: "" });

const emptyForm = () => ({
  id: null as number | null, code: "", name: "", hireDate: null as Date | null, terminationDate: null as Date | null, jobTitle: "", department: "",
  workCenterId: null as number | null, email: "", phone: "", userId: null as number | null, manufacturingEnabled: false, archived: false,
  status: "PENDING", assignments: [] as any[], unavailabilities: [] as any[], appliedCalendars: [] as any[], calendarOverrides: [] as any[],
});
const form = reactive<any>(emptyForm());
const assign = reactive({ templateId: null as number | null, validFrom: null as Date | null });
const unavailability = reactive({ from: null as Date | null, to: null as Date | null });
const unavailabilityError = ref("");
const preview = reactive<any>({ from: new Date(), to: new Date(Date.now() + 13 * 86400000), loading: false, result: null });

const sourceLabel = (source: string) => (source === "OVERRIDE" ? "Excepción individual" : source === "CENTER" ? "Calendario del centro" : "No configurado");
const chipClass = (reason: string) =>
  ({ WORKING: "working", HOLIDAY: "holiday", OFF_SHIFT: "off", UNAVAILABLE: "unavailable", OUTSIDE_EMPLOYMENT: "outside", NO_SHIFT: "warn", CALENDAR_MISSING: "warn" })[reason] || "off";

function apply(data: any) {
  Object.assign(form, emptyForm(), data, {
    hireDate: fromIso(data.hireDate), terminationDate: fromIso(data.terminationDate),
    calendarOverrides: (data.calendarOverrides || []).map((o: any) => ({ year: o.year, calendarId: o.calendarId, options: [] })),
  });
  // La lista de usuarios se carga aparte: aquí no se toca, o llegaría a quedarse vacía según cuál de las dos respuestas acabe antes.
  pickedUser.value = data.userId ? { id: data.userId, label: data.userLabel } : null;
  form.calendarOverrides.forEach((o: any) => loadOverrideCalendars(o));
}

async function loadEmployee(id: number) {
  try {
    const data = await hrGet(`/WebGetHrEmployee/${id}`);
    if (!props.visible || props.employeeId !== id) return; // ya se ha abierto otra ficha
    apply(data);
    loadingEmployee.value = false;
  } catch (error) {
    if (!props.visible || props.employeeId !== id) return;
    notify("error", "No se pudo cargar el empleado", hrMessage(error));
    open.value = false;
  }
}

async function loadTemplates() {
  try {
    templates.value = await hrGet("/WebGetHrShiftTemplates", { onlyActive: true });
  } catch {
    templates.value = [];
  }
}

let userTimer: number | undefined;
function onUserFilter(event: any) {
  window.clearTimeout(userTimer);
  userTimer = window.setTimeout(() => void loadUsers(event.value || ""), 250);
}
let usersTurn = 0;
async function loadUsers(query: string) {
  window.clearTimeout(userTimer);
  const turn = ++usersTurn;
  usersLoading.value = true;
  try {
    // La ficha abierta, no lo que haya en el formulario: mientras carga puede ser todavía la anterior.
    const found = await hrGet("/WebGetHrUserOptions", { query, employeeId: props.employeeId });
    if (turn !== usersTurn) return;
    users.value = found;
    usersError.value = "";
  } catch (error) {
    if (turn === usersTurn) usersError.value = hrMessage(error);
  } finally {
    if (turn === usersTurn) usersLoading.value = false;
  }
}

watch(
  () => props.visible,
  (visible) => {
    if (!visible) return;
    tab.value = "data";
    preview.result = null;
    assign.templateId = null;
    assign.validFrom = new Date();
    unavailability.from = null;
    unavailability.to = null;
    unavailabilityError.value = "";
    void loadTemplates();
    // Se empieza en blanco: ni el formulario ni la lista enseñan lo de la ficha anterior.
    Object.assign(form, emptyForm(), { hireDate: props.employeeId ? null : new Date() });
    pickedUser.value = null;
    users.value = [];
    usersError.value = "";
    loadingEmployee.value = !!props.employeeId;
    if (props.employeeId) void loadEmployee(props.employeeId);
    void loadUsers("");
  },
);

async function save() {
  // Avisos previos; el servidor repite las mismas reglas y manda siempre.
  if (!form.code?.trim() || !form.name?.trim()) return notify("warn", "Faltan datos", "Indica el código y el nombre del empleado.");
  if (!form.hireDate) return notify("warn", "Falta la fecha de alta", "Indica la fecha de alta.");
  if (form.terminationDate && form.terminationDate < form.hireDate) {
    return notify("warn", "Fecha de baja no válida", "La fecha de baja no puede ser anterior a la fecha de alta.");
  }
  saving.value = true;
  try {
    const saved = await hrPost("/WebSaveHrEmployee", {
      id: form.id, code: form.code, name: form.name, hireDate: toIso(form.hireDate), terminationDate: toIso(form.terminationDate),
      jobTitle: form.jobTitle, department: form.department, workCenterId: form.workCenterId, email: form.email, phone: form.phone,
      userId: form.userId, manufacturingEnabled: form.manufacturingEnabled,
      calendarOverrides: form.calendarOverrides.filter((o: any) => o.calendarId).map((o: any) => ({ year: o.year, calendarId: o.calendarId })),
    });
    apply(saved);
    notify("success", "Empleado guardado");
    emit("saved");
    open.value = false;
  } catch (error) {
    notify("error", "No se pudo guardar el empleado", hrMessage(error));
  } finally {
    saving.value = false;
  }
}

async function toggleArchive() {
  try {
    const archiving = !form.archived;
    await hrPost(`/WebToggleHrEmployeeArchive/${form.id}`);
    notify("success", archiving ? "Ficha archivada" : "Ficha reactivada");
    emit("saved");
    open.value = false;
  } catch (error) {
    notify("error", "No se pudo cambiar el archivado", hrMessage(error));
  }
}

async function saveAssignment() {
  try {
    await hrPost("/WebSaveHrShiftAssignment", { employeeId: form.id, templateId: assign.templateId, validFrom: toIso(assign.validFrom) });
    notify("success", "Turno asignado");
    await loadEmployee(form.id);
  } catch (error) {
    notify("error", "No se pudo asignar el turno", hrMessage(error));
  }
}
async function removeAssignment(id: number) {
  try {
    await hrPost(`/WebDeleteHrShiftAssignment/${id}`);
    await loadEmployee(form.id);
  } catch (error) {
    notify("error", "No se pudo anular el cambio", hrMessage(error));
  }
}

async function saveUnavailability() {
  unavailabilityError.value = "";
  if (unavailability.to && unavailability.from && unavailability.to < unavailability.from) {
    unavailabilityError.value = "La fecha de fin no puede ser anterior a la de inicio.";
    return;
  }
  try {
    await hrPost("/WebSaveHrUnavailability", { employeeId: form.id, from: toIso(unavailability.from), to: toIso(unavailability.to) });
    unavailability.from = null;
    unavailability.to = null;
    await loadEmployee(form.id);
  } catch (error) {
    unavailabilityError.value = hrMessage(error);
  }
}
async function removeUnavailability(id: number) {
  try {
    await hrPost(`/WebDeleteHrUnavailability/${id}`);
    await loadEmployee(form.id);
  } catch (error) {
    notify("error", "No se pudo eliminar", hrMessage(error));
  }
}

function addOverride() {
  const item = { year: new Date().getFullYear(), calendarId: null as number | null, options: [] as any[] };
  form.calendarOverrides.push(item);
  void loadOverrideCalendars(item);
}
async function loadOverrideCalendars(item: any) {
  if (!item.year) return;
  try {
    item.options = await hrGet("/WebGetHrCalendars", { year: item.year, status: "ACTIVE" });
  } catch {
    item.options = [];
  }
}

async function loadPreview() {
  preview.loading = true;
  try {
    preview.result = await hrGet("/WebGetHrEmployeeSchedule", { employeeId: form.id, from: toIso(preview.from), to: toIso(preview.to) });
  } catch (error) {
    notify("error", "No se pudo calcular el horario", hrMessage(error));
  } finally {
    preview.loading = false;
  }
}

async function saveCenter() {
  try {
    const created = await hrPost("/WebSaveHrWorkCenter", { code: centerForm.code, name: centerForm.name, active: true });
    centerDialog.value = false;
    centerForm.code = "";
    centerForm.name = "";
    emit("centers-changed");
    form.workCenterId = created.id;
  } catch (error) {
    notify("error", "No se pudo crear el centro", hrMessage(error));
  }
}
</script>
