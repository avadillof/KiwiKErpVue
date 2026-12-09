<template>
  <main class="hr-page">
    <header class="hr-header">
      <div class="hr-title">
        <div class="hr-icon"><i class="pi pi-calendar"></i></div>
        <div>
          <span class="hr-breadcrumb">Recursos Humanos / Datos maestros</span>
          <h1>Calendarios laborales</h1>
          <p>Festivos por año y centro. Un borrador no se aplica hasta que se revisa y se activa.</p>
        </div>
      </div>
      <nav class="hr-nav" aria-label="Navegación">
        <Button label="Recursos Humanos" icon="pi pi-arrow-left" severity="secondary" text @click="router.push({ name: 'RecursosHumanos' })" />
        <Button label="Inicio" icon="pi pi-home" severity="secondary" text @click="router.push({ name: 'Dashboard' })" />
      </nav>
    </header>

    <section class="hr-workspace">
      <Toolbar class="hr-toolbar">
        <template #start><div class="hr-heading"><span>Calendarios</span><small>Sin descarga automática de festivos: alta y edición manual.</small></div></template>
        <template #end><Button v-if="canMaintain" class="hr-new" label="Nuevo calendario" icon="pi pi-plus" size="small" @click="openNew" /></template>
      </Toolbar>
      <div class="hr-table-shell">
        <GenericDataTable ref="table" endpoint="WebGetHrCalendars" :requestConfig="auth.portalRequestConfig" :params="tableParams"
          selectionMode="single" v-model:selection="selected" :showPaginator="true" :filterable="false" :showActions="true"
          :pageSize="25" :pageSizeOptions="[10, 25, 50]" @row-select="onRowSelect" @load-error="onLoadError">
          <template #panelOptions>
            <InputNumber v-model="filterYear" :useGrouping="false" placeholder="Año" :min="2000" :max="2100" inputClass="hr-filter-year" />
            <Select v-model="filterCenter" :options="centers" optionLabel="label" optionValue="id" showClear placeholder="Centro: Todos" class="hr-filter" />
            <Select v-model="filterStatus" :options="statusOptions" optionLabel="label" optionValue="value" showClear placeholder="Estado: Todos" class="hr-filter" />
          </template>
          <template #headerActions>
            <Button icon="pi pi-refresh" text rounded title="Refrescar" @click="load(false)" />
          </template>
          <Column field="year" header="Año" sortable style="width: 100px" />
          <Column field="workCenterName" header="Centro" sortable style="min-width: 170px"><template #body="{ data }">{{ data.workCenterName || "Sin centro" }}</template></Column>
          <Column field="name" header="Nombre" sortable style="min-width: 220px"><template #body="{ data }"><strong>{{ data.name }}</strong></template></Column>
          <Column field="holidayCount" header="Festivos" sortable style="width: 110px" bodyClass="text-right" />
          <Column field="status" header="Estado" sortable style="width: 260px">
            <template #body="{ data }">
              <Tag :value="data.status === 'ACTIVE' ? 'Activo' : 'Borrador'" :severity="data.status === 'ACTIVE' ? 'success' : 'warn'" />
              <Tag v-if="data.isDefault" value="Por defecto del centro" severity="info" style="margin-left: .4rem" />
            </template>
          </Column>
          <Column header="Acciones" style="width: 85px"><template #body="{ data }"><Button icon="pi pi-ellipsis-v" text rounded title="Acciones del calendario" @click.stop="openRowMenu($event, data)" /></template></Column>
        </GenericDataTable>
        <Menu ref="rowMenu" :model="rowMenuItems" popup />
      </div>
    </section>

    <Dialog v-model:visible="dialog" modal :header="form.id ? `Calendario ${form.year}` : 'Nuevo calendario'" :style="{ width: 'min(900px, 97vw)' }" :draggable="false" class="kiwik-dialog">
      <div v-if="form.status === 'DRAFT' && form.id" class="hr-note" style="margin-bottom: .8rem">
        <i class="pi pi-exclamation-triangle"></i>
        <span>Borrador: las fechas no están confirmadas y no se aplican a ningún empleado hasta que lo revises y lo actives.</span>
      </div>
      <div class="hr-form-grid">
        <FloatLabel variant="on"><InputNumber id="clYear" v-model="form.year" :useGrouping="false" :min="2000" :max="2100" class="w-full" inputClass="w-full" :disabled="!canMaintain || (form.id && form.status === 'ACTIVE')" /><label for="clYear">Año *</label></FloatLabel>
        <FloatLabel variant="on"><Select id="clCenter" v-model="form.workCenterId" :options="centers" optionLabel="label" optionValue="id" showClear class="w-full" :disabled="!canMaintain || (form.id && form.status === 'ACTIVE')" /><label for="clCenter">Centro</label></FloatLabel>
        <FloatLabel variant="on"><InputText id="clName" v-model="form.name" class="w-full" maxlength="145" :disabled="!canMaintain" /><label for="clName">Nombre *</label></FloatLabel>
      </div>
      <div v-if="canMaintain" style="margin-top: .8rem"><Button :label="form.id ? 'Guardar cabecera' : 'Crear calendario'" icon="pi pi-check" size="small" :loading="saving" @click="saveHeader" /></div>

      <template v-if="form.id">
        <h3 class="hr-section-title" style="margin-top: 1.2rem">Festivos</h3>
        <DataTable :value="form.holidays" size="small" scrollable scrollHeight="280px">
          <template #empty><div class="hr-empty">Sin festivos. Añádelos manualmente o copia el año anterior.</div></template>
          <Column header="Fecha" style="width: 16%"><template #body="{ data }">{{ formatDate(data.date) }}</template></Column>
          <Column field="name" header="Nombre" />
          <Column header="Tipo"><template #body="{ data }">{{ HOLIDAY_TYPES.find((t) => t.value === data.type)?.label }}</template></Column>
          <Column v-if="canMaintain" header="" style="width: 12%">
            <template #body="{ data }">
              <Button icon="pi pi-pencil" text rounded @click="editHoliday(data)" />
              <Button icon="pi pi-trash" text rounded severity="danger" @click="removeHoliday(data.id)" />
            </template>
          </Column>
        </DataTable>
        <div v-if="canMaintain" class="hr-form-grid" style="margin-top: 1rem">
          <FloatLabel variant="on"><DatePicker id="hdDate" v-model="holiday.date" dateFormat="dd/mm/yy" showIcon :minDate="yearStart" :maxDate="yearEnd" :defaultDate="yearStart" class="w-full" /><label for="hdDate">Fecha</label></FloatLabel>
          <FloatLabel variant="on"><InputText id="hdName" v-model="holiday.name" class="w-full" maxlength="145" /><label for="hdName">Nombre</label></FloatLabel>
          <FloatLabel variant="on"><Select id="hdType" v-model="holiday.type" :options="HOLIDAY_TYPES" optionLabel="label" optionValue="value" class="w-full" /><label for="hdType">Tipo</label></FloatLabel>
          <div class="span-3"><Button :label="holiday.id ? 'Guardar festivo' : 'Añadir festivo'" icon="pi pi-plus" size="small" :disabled="!holiday.date || !holiday.name" @click="saveHoliday" />
            <Button v-if="holiday.id" label="Cancelar edición" text size="small" severity="secondary" @click="resetHoliday" /></div>
        </div>
        <small v-if="error" class="hr-error">{{ error }}</small>
        <div v-if="copyNotice" class="hr-note" style="margin-top: .8rem"><i class="pi pi-info-circle"></i><span>{{ copyNotice }}</span></div>
      </template>

      <template #footer>
        <div class="hr-dialog-footer">
          <div class="hr-separator"></div>
          <div class="hr-dialog-actions">
            <Button label="Cerrar" severity="secondary" text class="hr-footer-left" @click="dialog = false" />
            <template v-if="form.id && canMaintain">
              <Button label="Copiar a otro año" icon="pi pi-copy" severity="secondary" outlined @click="copyDialog = true" />
              <label v-if="form.workCenterId" class="hr-muted"><Checkbox v-model="makeDefault" binary /> Por defecto del centro</label>
              <Button :label="form.status === 'ACTIVE' ? 'Actualizar estado' : 'Revisar y activar'" icon="pi pi-check-circle" @click="activate" />
            </template>
          </div>
        </div>
      </template>
    </Dialog>

    <Dialog v-model:visible="copyDialog" modal header="Copiar calendario como borrador" :style="{ width: '30rem' }" :draggable="false" class="kiwik-dialog">
      <div class="hr-form-grid" style="grid-template-columns: 1fr">
        <FloatLabel variant="on"><InputNumber id="cpYear" v-model="copyYear" :useGrouping="false" :min="2000" :max="2100" class="w-full" inputClass="w-full" /><label for="cpYear">Año de destino *</label></FloatLabel>
        <small class="hr-muted">El original no se modifica. Se copian día y mes; las fechas que no existan en el año destino (29 de febrero) se omiten, no se trasladan. El borrador no se aplica hasta activarlo.</small>
      </div>
      <template #footer><div class="hr-dialog-footer"><div class="hr-separator"></div><div class="hr-dialog-actions"><Button label="Cancelar" text severity="secondary" @click="copyDialog = false" /><Button label="Crear borrador" icon="pi pi-copy" @click="copy" /></div></div></template>
    </Dialog>
  </main>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, reactive, ref, watch } from "vue";
import { useRouter } from "vue-router";
import { useToast } from "primevue/usetoast";
import Button from "primevue/button";
import Toolbar from "primevue/toolbar";
import InputText from "primevue/inputtext";
import InputNumber from "primevue/inputnumber";
import DatePicker from "primevue/datepicker";
import Select from "primevue/select";
import Checkbox from "primevue/checkbox";
import FloatLabel from "primevue/floatlabel";
import Dialog from "primevue/dialog";
import GenericDataTable from "@/components/shared/GenericDataTable.vue";
import { useAuthStore } from "@/stores/authStore";
import Column from "primevue/column";
import Tag from "primevue/tag";
import Menu from "primevue/menu";
import { useCompanyStore } from "@/stores/companyStore";
import { useSecurityStore } from "@/stores/securityStore";
import { PERM } from "@/services/Frm_Main/permissions";
import { HOLIDAY_TYPES, formatDate, fromIso, hrGet, hrMessage, hrPost, toIso } from "@/services/RecursosHumanos/hrApi";
import "./rrhh.css";

const router = useRouter();
const toast = useToast();
const companyStore = useCompanyStore();
const security = useSecurityStore();
const canMaintain = computed(() => security.hasPermission(PERM.HR_MAINTAIN));
const notify = (severity: string, summary: string, detail?: string) =>
  toast.add({ severity: severity as any, summary, detail, life: companyStore.companyInfo.toastDuration ?? 3000 });

const auth = useAuthStore();
const table = ref<InstanceType<typeof GenericDataTable>>();
const selected = ref<any>(null);
const centers = ref<any[]>([]);
const filterYear = ref<number | null>(null);
const filterCenter = ref<number | null>(null);
const filterStatus = ref<string | null>(null);
const statusOptions = [{ value: "ACTIVE", label: "Activo" }, { value: "DRAFT", label: "Borrador" }];
const dialog = ref(false);
const saving = ref(false);
const error = ref("");
const copyNotice = ref("");
const copyDialog = ref(false);
const copyYear = ref<number>(new Date().getFullYear() + 1);
const makeDefault = ref(true);
const form = reactive<any>({ id: null, year: new Date().getFullYear(), workCenterId: null, name: "", status: "DRAFT", holidays: [] });
const holiday = reactive<any>({ id: null, date: null, name: "", type: "GENERAL" });
const yearStart = computed(() => new Date(form.year, 0, 1));
const yearEnd = computed(() => new Date(form.year, 11, 31));

// Recarga la tabla; con silent=false muestra el indicador de carga.
const load = (silent = true) => table.value?.refresh(silent);
const tableParams = computed(() => ({ year: filterYear.value ?? undefined, workCenterId: filterCenter.value ?? undefined, status: filterStatus.value ?? undefined }));
// Un cambio de filtro vuelve a la página 1 (esperamos a que el componente reciba los nuevos parámetros).
watch([filterYear, filterCenter, filterStatus], async () => {
  await nextTick();
  void table.value?.refreshFromStart(false);
});
const onLoadError = (e: unknown) => notify("error", "No se pudieron cargar los calendarios", hrMessage(e));
const rowMenu = ref();
const menuRow = ref<any>(null);
const openRowMenu = (event: Event, row: any) => {
  menuRow.value = row;
  rowMenu.value?.toggle(event);
};
const rowMenuItems = computed(() => {
  const row = menuRow.value;
  return row ? [{ label: "Editar calendario", icon: "pi pi-pencil", command: () => openEdit(row.id) }] : [];
});
const onRowSelect = (event: any) => {
  void openEdit(event.data.id);
  selected.value = null;
};

function apply(data: any) {
  Object.assign(form, data);
  makeDefault.value = data.isDefault || !!data.workCenterId;
}

function resetHoliday() {
  Object.assign(holiday, { id: null, date: null, name: "", type: "GENERAL" });
}

function openNew() {
  Object.assign(form, { id: null, year: new Date().getFullYear(), workCenterId: null, name: "", status: "DRAFT", holidays: [] });
  resetHoliday();
  error.value = "";
  copyNotice.value = "";
  dialog.value = true;
}

async function openEdit(id: number) {
  try {
    apply(await hrGet(`/WebGetHrCalendar/${id}`));
    resetHoliday();
    error.value = "";
    copyNotice.value = "";
    dialog.value = true;
  } catch (e) {
    notify("error", "No se pudo abrir el calendario", hrMessage(e));
  }
}

async function saveHeader() {
  const wasNew = !form.id;
  saving.value = true;
  error.value = "";
  try {
    apply(await hrPost("/WebSaveHrCalendar", { id: form.id, year: form.year, workCenterId: form.workCenterId, name: form.name }));
    notify("success", "Calendario guardado");
    await load();
    // Un calendario nuevo sigue abierto para dar de alta sus festivos; al editar uno existente se cierra.
    if (!wasNew) dialog.value = false;
  } catch (e) {
    error.value = hrMessage(e);
    notify("error", "No se pudo guardar el calendario", error.value);
  } finally {
    saving.value = false;
  }
}

function editHoliday(item: any) {
  Object.assign(holiday, { id: item.id, date: fromIso(item.date), name: item.name, type: item.type });
}

async function saveHoliday() {
  error.value = "";
  try {
    apply(await hrPost("/WebSaveHrHoliday", { calendarId: form.id, id: holiday.id, date: toIso(holiday.date), name: holiday.name, type: holiday.type }));
    resetHoliday();
    await load();
  } catch (e) {
    error.value = hrMessage(e);
  }
}

async function removeHoliday(id: number) {
  try {
    await hrPost(`/WebDeleteHrHoliday/${id}`);
    apply(await hrGet(`/WebGetHrCalendar/${form.id}`));
    await load();
  } catch (e) {
    notify("error", "No se pudo eliminar el festivo", hrMessage(e));
  }
}

async function activate() {
  try {
    apply(await hrPost(`/WebActivateHrCalendar/${form.id}`, { makeDefault: !!form.workCenterId && makeDefault.value }));
    notify("success", "Calendario activo", "Ya se aplica a los empleados del centro.");
    await load();
    dialog.value = false;
  } catch (e) {
    notify("error", "No se pudo activar el calendario", hrMessage(e));
  }
}

async function copy() {
  try {
    const result = await hrPost("/WebCopyHrCalendar", { sourceId: form.id, targetYear: copyYear.value });
    copyDialog.value = false;
    apply(result);
    copyNotice.value = `Borrador creado con ${result.copied} festivo(s)${result.skipped?.length ? `; omitidos por no existir en ${result.year}: ${result.skipped.join(", ")}` : ""}. Revísalo y actívalo para aplicarlo.`;
    await load();
  } catch (e) {
    notify("error", "No se pudo copiar el calendario", hrMessage(e));
  }
}

onMounted(async () => {
  try {
    centers.value = await hrGet("/WebGetHrWorkCenters");
  } catch {
    centers.value = [];
  }
});
</script>
