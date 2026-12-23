<template>
  <Dialog v-model:visible="visible" modal :header="startMode ? `Iniciar ${info?.code ?? ''}: máquina y operarios` : 'Máquina, operarios y día'" :style="{ width: 'min(520px, 96vw)' }" :draggable="false" class="kiwik-dialog">
    <div v-if="loading" class="pin-state"><i class="pi pi-spin pi-spinner"></i> Cargando…</div>
    <div v-else-if="error" class="pin-state pin-error"><i class="pi pi-exclamation-triangle"></i> {{ error }}</div>
    <template v-else-if="info">
      <p class="pin-title"><strong>{{ info.code }}</strong> · {{ info.operation }}<br /><small class="muted">{{ info.orderCode }}</small></p>
      <div v-if="!info.editable" class="pin-locked"><i class="pi pi-lock"></i><span>{{ info.reason }}</span></div>
      <template v-else>
        <div class="dialog-intro"><i class="pi pi-info-circle"></i><p>
          La fase queda fijada a esa máquina y a esos operarios: el plan los respeta en vez de elegir. Si ya está en curso, sirve para indicar dónde y quién la hace de verdad.
          Para volver a la elección automática, quita la máquina y los operarios.
        </p></div>
        <Message v-if="conflictError" severity="error" :closable="false" class="pin-conflict">{{ conflictError }}</Message>
        <Message v-if="startMode && marginNotes?.length" severity="warn" :closable="false" icon="pi pi-hourglass" class="pin-material">
          <div class="pin-material-body">
            <strong>Aún corre una espera</strong>
            <ul><li v-for="note in marginNotes" :key="note">{{ note }}</li></ul>
            <small>Puedes iniciar porque en el proceso no está marcada como «Espera obligatoria».</small>
          </div>
        </Message>
        <Message v-if="startMode && materialWarnings.length" severity="warn" :closable="false" icon="pi pi-exclamation-triangle" class="pin-material">
          <div class="pin-material-body">
            <strong>Revisa el material antes de empezar</strong>
            <ul>
              <li v-for="w in materialWarnings" :key="w.code">
                <b>{{ w.code }}</b>:
                <template v-if="w.kind === 'MISSING'">faltan {{ formatQuantity(w.missing) }} en el almacén (necesarias {{ formatQuantity(w.needed) }}, libres {{ formatQuantity(w.free) }}).</template>
                <template v-else>hay stock, pero solo {{ formatQuantity(w.reserved) }} de {{ formatQuantity(w.needed) }} están reservadas para esta OF.</template>
              </li>
            </ul>
            <small>Es solo un aviso: puedes iniciar igualmente.</small>
          </div>
        </Message>
        <FloatLabel variant="on" class="pin-field">
          <Select id="pinMachine" v-model="machineId" :options="info.machines" optionLabel="name" optionValue="id" filter showClear class="w-full">
            <template #option="{ option }"><span><strong>{{ option.code }}</strong> {{ option.name }} <small class="muted">· {{ option.centerName }}</small></span></template>
            <template #value="{ value }">
              <span v-if="selected"><strong>{{ selected.code }}</strong> {{ selected.name }}</span>
              <span v-else-if="value">{{ value }}</span>
              <span v-else>&nbsp;</span>
            </template>
          </Select>
          <label for="pinMachine">Máquina</label>
        </FloatLabel>
        <FloatLabel variant="on" class="pin-field">
          <MultiSelect id="pinCrew" v-model="crewIds" :options="operatorOptions" optionLabel="name" optionValue="id" filter display="chip" class="w-full" :showToggleAll="false" />
          <label for="pinCrew">Operarios que la hacen (opcional)</label>
        </FloatLabel>
        <div v-if="!startMode && info.plannedDayEditable" class="pin-day">
          <FloatLabel variant="on" class="pin-field">
            <DatePicker id="pinDay" v-model="day" dateFormat="dd/mm/yy" showIcon showButtonBar :minDate="new Date()" :disabledDates="closedDates" class="w-full" />
            <label for="pinDay">Día previsto (opcional)</label>
          </FloatLabel>
          <small class="muted">Es «no antes de este día»: el plan no la coloca antes, pero puede colocarla más tarde si la máquina o los operarios están ocupados. Los festivos y ausencias salen deshabilitados.</small>
          <Message v-if="dayNotes.length" severity="warn" :closable="false" class="pin-conflict">
            <ul class="pin-notes"><li v-for="(n, i) in dayNotes" :key="i">{{ n }}</li></ul>
          </Message>
          <div v-if="dayView && day && dayView.shiftMinutes != null" class="pin-load" :aria-label="`Carga de ese día: ${loadPct}% reservado`">
            <div class="pin-load-bar"><span :style="{ width: loadPct + '%' }" :class="{ over: loadPct >= 100 }"></span></div>
            <small>Turno {{ hours(dayView.shiftMinutes) }} · ya reservado {{ hours(dayView.reservedMinutes) }} · libre {{ hours(dayView.freeMinutes) }}<template v-if="dayView.estimatedEnd"> · fin estimado {{ endLabel }}</template></small>
          </div>
        </div>
        <small v-if="suggested" class="pin-suggest"><i class="pi pi-calendar"></i> Es la máquina y los operarios que tiene previstos el Secuenciador. Cámbialos si la haces en otro sitio.</small>
        <small class="muted">Con operarios indicados, el plan los da por ocupados en esta fase y no propone otros. Vacío: los elige el plan.</small>
        <small v-if="!info.machines.length" class="pin-warn"><i class="pi pi-exclamation-circle"></i> No hay máquinas activas que se puedan fijar a esta fase.</small>
      </template>
    </template>
    <template #footer>
      <div class="dialog-footer">
        <div class="kiwik-separator"></div>
        <div>
          <Button label="Cancelar" text severity="secondary" :disabled="saving || starting" @click="visible = false" />
          <Button v-if="info?.editable" :label="startMode ? 'Iniciar' : machineId || crewIds.length || day ? 'Guardar' : 'Quitar máquina'" :icon="startMode ? 'pi pi-play' : 'pi pi-check'" :loading="saving || starting" :disabled="saving || starting || (!startMode && !changed)" @click="save" />
        </div>
      </div>
    </template>
  </Dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import Button from "primevue/button";
import DatePicker from "primevue/datepicker";
import Dialog from "primevue/dialog";
import FloatLabel from "primevue/floatlabel";
import Message from "primevue/message";
import MultiSelect from "primevue/multiselect";
import Select from "primevue/select";
import { useToast } from "primevue/usetoast";
import { formatQuantity, fromIsoDate, ordGet, ordMessage, ordPost, toIsoDate } from "@/services/Fabricacion/ordersApi";

interface PinMachine { id: number; code: string; name: string; centerName: string }
interface PinOperator { id: number; name: string; machineIds: string }
interface DayView { notes: string[]; reservedMinutes?: number; shiftMinutes?: number | null; freeMinutes?: number | null; estimatedEnd?: string | null }
interface PinInfo { orderId?: number; sequence?: number; plannedDay?: string | null; plannedDayEditable?: boolean; code: string; status: string; orderCode: string; operation: string; pinnedMachineId: number | null; editable: boolean; reason: string | null; machines: PinMachine[]; operators: PinOperator[]; crewIds: number[]; plannedMachineId?: number | null; plannedCrewIds?: number[] }

const props = defineProps<{ modelValue: boolean; workOrderId: number | null; startMode?: boolean; marginNotes?: string[]; conflictError?: string | null; starting?: boolean }>();
const emit = defineEmits<{
  (e: "update:modelValue", value: boolean): void;
  (e: "pinned", workOrderId: number): void;
  // Modo inicio: la máquina y los operarios elegidos no se guardan aquí, viajan en la propia petición de arrancar.
  (e: "confirmed", workOrderId: number, machineId: number | null, employeeIds: number[]): void;
}>();

const toast = useToast();
const visible = computed({ get: () => props.modelValue, set: (v: boolean) => emit("update:modelValue", v) });
const info = ref<PinInfo | null>(null);
const loading = ref(false);
interface MaterialWarning { code: string; kind: "MISSING" | "UNRESERVED"; needed: number | string; reserved: number | string; free: number | string; missing: number | string }
const materialWarnings = ref<MaterialWarning[]>([]);
// Aviso no bloqueante: si no se puede consultar, simplemente no se muestra (iniciar no depende de él).
async function loadMaterialWarnings(id: number) {
  materialWarnings.value = [];
  if (!props.startMode) return;
  try {
    const data = await ordGet<{ warnings: MaterialWarning[] }>(`/WebGetManufacturingWorkOrderMaterialCheck/${id}`);
    if (props.workOrderId === id) materialWarnings.value = data.warnings ?? [];
  } catch {
    materialWarnings.value = [];
  }
}
const saving = ref(false);
const error = ref("");
const suggested = ref(false);
const machineId = ref<number | null>(null);
const crewIds = ref<number[]>([]);
const initialCrew = ref<number[]>([]);
// Con máquina elegida, sólo los operarios autorizados en ella; si no, todos los autorizados en alguna máquina de la fase.
const operatorOptions = computed(() => (info.value?.operators ?? []).filter((o) => !machineId.value || o.machineIds.split(",").includes(String(machineId.value))));

const selected = computed(() => info.value?.machines.find((m) => m.id === machineId.value) ?? null);
const sameCrew = computed(() => [...crewIds.value].sort().join(",") === [...initialCrew.value].sort().join(","));
const day = ref<Date | null>(null);
const closedDates = ref<Date[]>([]);
const dayView = ref<DayView | null>(null);
const dayNotes = computed(() => dayView.value?.notes ?? []);
const hours = (m: number | null | undefined) => (m == null ? "—" : m >= 60 ? `${(m / 60).toFixed(m % 60 === 0 ? 0 : 1).replace(".", ",")} h` : `${m} min`);
const loadPct = computed(() => (dayView.value?.shiftMinutes ? Math.min(100, Math.round(((dayView.value.reservedMinutes ?? 0) / dayView.value.shiftMinutes) * 100)) : 0));
const endLabel = computed(() => fromIsoDate(dayView.value?.estimatedEnd)?.toLocaleDateString("es-ES") ?? "");
const dayChanged = computed(() => !!info.value?.plannedDayEditable && (toIsoDate(day.value) ?? "") !== (info.value?.plannedDay ?? ""));
const changed = computed(() => (machineId.value ?? null) !== (info.value?.pinnedMachineId ?? null) || !sameCrew.value || dayChanged.value);

// Ayudas del día: festivos y ausencias de la máquina o los operarios elegidos, y qué hay ese día. Son avisos; el Back valida al guardar.
let helpTimer: ReturnType<typeof setTimeout> | undefined;
async function refreshDayHelp() {
  const id = props.workOrderId;
  if (!id || !info.value?.plannedDayEditable || props.startMode) return;
  try {
    const q = new URLSearchParams({ employeeIds: crewIds.value.join(",") });
    if (machineId.value != null) q.set("machineId", String(machineId.value));
    const closed = await ordGet<{ closed: Record<string, string>; allowed: boolean }>(`/WebGetManufacturingResourceClosedDays?${q.toString()}`);
    closedDates.value = closed.allowed ? [] : Object.keys(closed.closed ?? {}).map((d) => fromIsoDate(d)).filter((d): d is Date => !!d);
  } catch { closedDates.value = []; }
  const iso = toIsoDate(day.value);
  if (!iso || info.value?.orderId == null || info.value?.sequence == null || (machineId.value == null && !crewIds.value.length)) { dayView.value = null; return; }
  try {
    const q = new URLSearchParams({ day: iso, sequence: String(info.value.sequence), employeeIds: crewIds.value.join(",") });
    if (machineId.value != null) q.set("machineId", String(machineId.value));
    dayView.value = await ordGet<DayView>(`/WebGetManufacturingResourceCollisions/${info.value.orderId}?${q.toString()}`);
  } catch { dayView.value = null; }
}
watch([machineId, crewIds, day], () => { clearTimeout(helpTimer); helpTimer = setTimeout(() => void refreshDayHelp(), 350); }, { deep: true });

async function load(id: number) {
  loading.value = true;
  error.value = "";
  info.value = null;
  try {
    const data = await ordGet<PinInfo>(`/WebGetManufacturingWorkOrderMachines/${id}${props.startMode ? "?suggest=true" : ""}`);
    info.value = data;
    machineId.value = data.pinnedMachineId ?? null;
    crewIds.value = [...(data.crewIds ?? [])];
    initialCrew.value = [...(data.crewIds ?? [])];
    suggested.value = false;
    day.value = fromIsoDate(data.plannedDay ?? null);
    dayView.value = null;
    closedDates.value = [];
    void refreshDayHelp();
    // Al iniciar, se propone lo que tiene el plan del Secuenciador (sólo si la fase no estaba ya fijada a mano).
    if (props.startMode && data.editable && data.pinnedMachineId == null && data.plannedMachineId != null && data.machines.some((m) => m.id === data.plannedMachineId)) {
      machineId.value = data.plannedMachineId;
      if (!crewIds.value.length) {
        const allowed = new Set(data.operators.filter((o) => o.machineIds.split(",").includes(String(data.plannedMachineId))).map((o) => o.id));
        crewIds.value = (data.plannedCrewIds ?? []).filter((c) => allowed.has(c));
      }
      suggested.value = true;
    }
  } catch (e) {
    error.value = ordMessage(e) || "No se pudo cargar la fase.";
  } finally {
    loading.value = false;
  }
}

async function save() {
  const id = props.workOrderId;
  if (!id || saving.value || props.starting) return;
  if (props.startMode) {
    // No se guarda nada aquí: la máquina y los operarios elegidos viajan como propuesta en la propia acción de inicio y solo
    // quedan guardados si el Back confirma el arranque. El diálogo lo cierra el padre cuando eso ocurra.
    emit("confirmed", id, machineId.value, [...crewIds.value]);
    return;
  }
  if (!changed.value) return;
  saving.value = true;
  try {
    const body: Record<string, unknown> = { machineId: machineId.value, employeeIds: crewIds.value };
    if (dayChanged.value) body.plannedDay = toIsoDate(day.value) ?? "";
    await ordPost(`/WebPinManufacturingWorkOrderMachine/${id}`, body);
    toast.add({
      severity: "success",
      summary: machineId.value || crewIds.value.length ? (dayChanged.value ? "Máquina, operarios y día guardados" : "Máquina y operarios guardados") : day.value ? "Día previsto guardado" : "Máquina quitada",
      detail: machineId.value || crewIds.value.length ? `${info.value?.code}: ${selected.value?.code ?? "máquina elegida por el plan"}${crewIds.value.length ? `, ${crewIds.value.length} operario(s)` : ""}. El plan se ha recalculado.` : `${info.value?.code}: vuelve a elegirla el plan.`,
      life: 4500,
    });
    visible.value = false;
    emit("pinned", id);
  } catch (e) {
    toast.add({ severity: "error", summary: "No se pudo fijar la máquina; no se ha cambiado nada", detail: ordMessage(e), life: 7000 });
  } finally {
    saving.value = false;
  }
}

watch(() => [props.modelValue, props.workOrderId] as const, ([open, id]) => { if (open && id != null) { void load(id); void loadMaterialWarnings(id); } }, { immediate: true });
// Al cambiar de máquina, los operarios ya elegidos que no estén autorizados en la nueva quedan fuera de la lista (ya no
// aparecerían como opción): hay que quitarlos también del valor seleccionado, o quedarían ocultos pero seguirían viajando
// en el guardado.
watch(machineId, () => {
  const allowed = new Set(operatorOptions.value.map((o) => o.id));
  crewIds.value = crewIds.value.filter((c) => allowed.has(c));
});
</script>

<style scoped>
.pin-material { margin-bottom: 0.9rem; }
.pin-conflict + .pin-material { margin-top: 0.6rem; }
.pin-material-body { color: #764300; }
.pin-material-body ul { margin: 0.35rem 0; padding-left: 1.1rem; font-size: 0.88rem; }
.pin-material-body small { color: var(--p-text-muted-color); }
.pin-state { padding: 1.5rem; text-align: center; color: var(--p-text-muted-color); }
.pin-error { color: var(--p-red-500); }
.pin-title { margin: 0 0 0.75rem; }
.muted { color: var(--p-text-muted-color); }
.pin-field { margin-top: 1rem; display: block; }
.pin-suggest { display: block; margin-top: 6px; color: #5b7a00; font-weight: 600; }
.pin-warn { display: block; margin-top: 6px; color: #c0392b; font-weight: 600; }
.pin-conflict { margin-top: 0.6rem; }
.pin-day { margin-top: 0.3rem; }
.pin-notes { margin: 0; padding-left: 1.1rem; font-size: 0.86rem; }
.pin-load { margin-top: 0.5rem; }
.pin-load-bar { height: 8px; border-radius: 6px; background: var(--p-surface-200, #e5e9ef); overflow: hidden; }
.pin-load-bar span { display: block; height: 100%; background: #9cc10a; border-radius: 6px; }
.pin-load-bar span.over { background: #d98a1f; }
.pin-locked { display: flex; gap: 0.6rem; align-items: center; padding: 0.8rem 1rem; border-radius: 10px; background: #fff8ec; border: 1px solid #f1d9a8; color: #8a5a14; }
</style>
