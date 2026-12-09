<template>
  <main class="hr-page">
    <header class="hr-header">
      <div class="hr-title">
        <div class="hr-icon"><i class="pi pi-clock"></i></div>
        <div>
          <span class="hr-breadcrumb">Recursos Humanos / Datos maestros</span>
          <h1>Turnos de trabajo</h1>
          <p>Plantillas semanales reutilizables con tramos, pausas y turnos que cruzan la medianoche.</p>
        </div>
      </div>
      <nav class="hr-nav" aria-label="Navegación">
        <Button label="Recursos Humanos" icon="pi pi-arrow-left" severity="secondary" text @click="router.push({ name: 'RecursosHumanos' })" />
        <Button label="Inicio" icon="pi pi-home" severity="secondary" text @click="router.push({ name: 'Dashboard' })" />
      </nav>
    </header>

    <section class="hr-workspace">
      <Toolbar class="hr-toolbar">
        <template #start><div class="hr-heading"><span>Plantillas de turno</span><small>Los huecos entre tramos son pausas y no computan.</small></div></template>
        <template #end><Button v-if="canMaintain" class="hr-new" label="Nuevo turno" icon="pi pi-plus" size="small" @click="openNew" /></template>
      </Toolbar>
      <div class="hr-table-shell">
        <GenericDataTable ref="table" endpoint="WebGetHrShiftTemplates" :requestConfig="auth.portalRequestConfig"
          selectionMode="single" v-model:selection="selected" :showPaginator="true" :filterable="true" :showActions="true"
          :pageSize="25" :pageSizeOptions="[10, 25, 50]" @row-select="onRowSelect" @load-error="onLoadError">
          <template #headerActions>
            <Button icon="pi pi-refresh" text rounded title="Refrescar" @click="load(false)" />
          </template>
          <Column field="code" header="Código" sortable style="width: 130px" />
          <Column field="name" header="Nombre" sortable style="min-width: 220px"><template #body="{ data }"><strong>{{ data.name }}</strong></template></Column>
          <Column field="weeklyHours" header="Horas semanales" sortable style="width: 150px" bodyClass="text-right"><template #body="{ data }">{{ formatHours(data.weeklyHours) }}</template></Column>
          <Column field="versionCount" header="Versiones" sortable style="width: 110px" bodyClass="text-right" />
          <Column field="employees" header="Empleados" sortable style="width: 110px" bodyClass="text-right" />
          <Column field="active" header="Estado" sortable style="width: 120px"><template #body="{ data }"><Tag :value="data.active ? 'ACTIVO' : 'INACTIVO'" :severity="data.active ? 'success' : 'danger'" /></template></Column>
          <Column header="Acciones" style="width: 85px"><template #body="{ data }"><Button icon="pi pi-ellipsis-v" text rounded title="Acciones del turno" @click.stop="openRowMenu($event, data)" /></template></Column>
        </GenericDataTable>
        <Menu ref="rowMenu" :model="rowMenuItems" popup />
      </div>
    </section>

    <Dialog v-model:visible="dialog" modal :header="form.id ? `Turno ${form.code}` : 'Nuevo turno'" :style="{ width: 'min(980px, 97vw)' }" :draggable="false" class="kiwik-dialog">
      <div class="hr-form-grid">
        <FloatLabel variant="on"><InputText id="shCode" v-model="form.code" class="w-full" maxlength="30" :disabled="!canMaintain" /><label for="shCode">Código *</label></FloatLabel>
        <FloatLabel variant="on" class="span-2"><InputText id="shName" v-model="form.name" class="w-full" maxlength="145" :disabled="!canMaintain" /><label for="shName">Nombre *</label></FloatLabel>
        <label class="flex align-items-center gap-2"><Checkbox v-model="form.active" binary :disabled="!canMaintain" /> Activo</label>
        <div v-if="form.used && scheduleChanged" class="span-2">
          <FloatLabel variant="on"><DatePicker id="shFrom" v-model="form.validFrom" dateFormat="dd/mm/yy" showIcon :minDate="new Date()" class="w-full" /><label for="shFrom">El nuevo horario rige desde *</label></FloatLabel>
        </div>
      </div>
      <div v-if="form.used" class="hr-note" style="margin: .8rem 0">
        <i class="pi pi-lock"></i>
        <span>Este turno ya está asignado. Si cambias el horario se crea una versión nueva con fecha de efecto: las fechas anteriores conservan el horario que tenían.</span>
      </div>

      <h3 class="hr-section-title">Semana tipo</h3>
      <div class="hr-week">
        <div v-for="day in form.days" :key="day.weekday" class="hr-week-row" :class="{ 'is-off': !day.slots.length }">
          <div>
            <strong>{{ WEEKDAYS[day.weekday - 1] }}</strong><br />
            <small v-if="!day.slots.length">No laborable</small>
          </div>
          <div>
            <div v-for="(slot, index) in day.slots" :key="index" class="hr-slot">
              <InputText v-model="slot.start" type="time" :disabled="!canMaintain" />
              <span>a</span>
              <InputText v-model="slot.end" type="time" :disabled="!canMaintain" />
              <label class="hr-muted"><Checkbox v-model="slot.nextDay" binary :disabled="!canMaintain" /> Termina al día siguiente</label>
              <Button v-if="canMaintain" icon="pi pi-times" text rounded severity="secondary" title="Quitar tramo" @click="day.slots.splice(index, 1)" />
            </div>
            <Button v-if="canMaintain" label="Añadir tramo" icon="pi pi-plus" text size="small" @click="addSlot(day)" />
          </div>
          <div class="hr-total">{{ formatHours(dayHours(day)) }}</div>
        </div>
      </div>
      <p class="hr-section-title" style="margin-top: .8rem">Total semanal: {{ formatHours(weekHours) }}</p>
      <small v-if="error" class="hr-error">{{ error }}</small>

      <div v-if="form.versions.length > 1" style="margin-top: 1rem">
        <h3 class="hr-section-title">Versiones</h3>
        <DataTable :value="[...form.versions].reverse()" size="small">
          <Column field="number" header="Versión" style="width: 12%" />
          <Column header="Rige desde"><template #body="{ data }">{{ data.validFrom ? formatDate(data.validFrom) : "Origen" }}</template></Column>
          <Column header="Horas semanales"><template #body="{ data }">{{ formatHours(data.weeklyHours) }}</template></Column>
        </DataTable>
      </div>

      <template #footer>
        <div class="hr-dialog-footer"><div class="hr-separator"></div><div class="hr-dialog-actions"><Button label="Cerrar" severity="secondary" text @click="dialog = false" /><Button v-if="canMaintain" label="Guardar" icon="pi pi-check" :loading="saving" @click="save" /></div></div>
      </template>
    </Dialog>
  </main>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from "vue";
import { useRouter } from "vue-router";
import { useToast } from "primevue/usetoast";
import Button from "primevue/button";
import Toolbar from "primevue/toolbar";
import DatePicker from "primevue/datepicker";
import Checkbox from "primevue/checkbox";
import FloatLabel from "primevue/floatlabel";
import Dialog from "primevue/dialog";
import Column from "primevue/column";
import Tag from "primevue/tag";
import Menu from "primevue/menu";
import GenericDataTable from "@/components/shared/GenericDataTable.vue";
import { useAuthStore } from "@/stores/authStore";
import { useCompanyStore } from "@/stores/companyStore";
import { useSecurityStore } from "@/stores/securityStore";
import { PERM } from "@/services/Frm_Main/permissions";
import { WEEKDAYS, formatDate, formatHours, hrGet, hrMessage, hrPost, toIso } from "@/services/RecursosHumanos/hrApi";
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
const dialog = ref(false);
const saving = ref(false);
const error = ref("");

const emptyDays = () => Array.from({ length: 7 }, (_, i) => ({ weekday: i + 1, slots: [] as any[] }));
const form = reactive<any>({ id: null, code: "", name: "", active: true, used: false, validFrom: null, versions: [], days: emptyDays() });
let original = "";
const serialize = () => JSON.stringify(form.days.map((d: any) => d.slots.map((s: any) => [s.start, s.end, !!s.nextDay])));
const scheduleChanged = computed(() => serialize() !== original);

const minutes = (value: string) => {
  const [h, m] = String(value || "0:0").split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
};
// Sólo para mostrar el total mientras se edita; la validación y las horas oficiales las calcula el servidor.
const slotMinutes = (slot: any) => {
  const start = minutes(slot.start);
  const end = slot.end === "24:00" ? 1440 : minutes(slot.end);
  return slot.nextDay ? 1440 - start + end : end - start;
};
const dayHours = (day: any) => day.slots.reduce((sum: number, slot: any) => sum + Math.max(0, slotMinutes(slot)), 0) / 60;
const weekHours = computed(() => form.days.reduce((sum: number, day: any) => sum + dayHours(day), 0));

const addSlot = (day: any) => day.slots.push({ start: "08:00", end: "16:00", nextDay: false });

// Recarga la tabla; con silent=false muestra el indicador de carga.
const load = (silent = true) => table.value?.refresh(silent);
const onLoadError = (error: unknown) => notify("error", "No se pudieron cargar los turnos", hrMessage(error));
const rowMenu = ref();
const menuRow = ref<any>(null);
const openRowMenu = (event: Event, row: any) => {
  menuRow.value = row;
  rowMenu.value?.toggle(event);
};
const rowMenuItems = computed(() => {
  const row = menuRow.value;
  return row ? [{ label: "Editar turno", icon: "pi pi-pencil", command: () => openEdit(row.id) }] : [];
});
const onRowSelect = (event: any) => {
  void openEdit(event.data.id);
  selected.value = null;
};

function applyTemplate(data: any) {
  const latest = data.versions[data.versions.length - 1];
  Object.assign(form, { id: data.id, code: data.code, name: data.name, active: data.active, used: data.used, validFrom: null, versions: data.versions });
  form.days = latest.days.map((d: any) => ({
    weekday: d.weekday,
    slots: d.slots.map((s: any) => ({ start: s.start, end: s.end, nextDay: s.nextDay })),
  }));
  original = serialize();
}

function openNew() {
  Object.assign(form, { id: null, code: "", name: "", active: true, used: false, validFrom: null, versions: [], days: emptyDays() });
  original = serialize();
  error.value = "";
  dialog.value = true;
}

async function openEdit(id: number) {
  try {
    applyTemplate(await hrGet(`/WebGetHrShiftTemplate/${id}`));
    error.value = "";
    dialog.value = true;
  } catch (e) {
    notify("error", "No se pudo abrir el turno", hrMessage(e));
  }
}

async function save() {
  saving.value = true;
  error.value = "";
  try {
    const saved = await hrPost("/WebSaveHrShiftTemplate", {
      id: form.id, code: form.code, name: form.name, active: form.active, validFrom: toIso(form.validFrom),
      days: form.days.map((d: any) => ({ weekday: d.weekday, slots: d.slots.map((s: any) => ({ start: s.start, end: s.end, nextDay: !!s.nextDay })) })),
    });
    applyTemplate(saved);
    notify("success", "Turno guardado");
    await load();
    dialog.value = false;
  } catch (e) {
    error.value = hrMessage(e);
    notify("error", "No se pudo guardar el turno", error.value);
  } finally {
    saving.value = false;
  }
}

</script>
