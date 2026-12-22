<template>
  <Dialog v-model:visible="visible" modal :header="`Reservar recursos por fase${info ? ' · ' + info.orderCode : ''}`" :style="{ width: 'min(1480px, 98vw)' }" :draggable="false" class="kiwik-dialog" :closable="!saving" :dismissableMask="!saving">
    <div v-if="loading" class="rp-loading" aria-busy="true">
      <Skeleton height="3.4rem" borderRadius="10px" class="mb-3" />
      <Skeleton height="2.6rem" class="mb-2" /><Skeleton height="2.6rem" class="mb-2" /><Skeleton height="2.6rem" />
    </div>
    <Message v-else-if="error" severity="error" :closable="false">{{ error }}</Message>
    <template v-else-if="info">
      <section v-if="info.editable" class="rp-intro">
        <span class="rp-intro-icon"><i class="pi pi-users"></i></span>
        <p>
          <strong>Reserva previa por fase (opcional)</strong>
          Anota con antelación la máquina, los operarios y el día de cada fase. La planificación real se hace en el Tablero de taller → Planificación, fase por fase. Al confirmar la OF, cada OT queda con esta reserva;
          lo que ya no sea válido no se aplica y lo coloca el plan. <em>El Secuenciador no coloca una fase antes de su día reservado.</em>
        </p>
      </section>
      <Message v-else severity="info" :closable="false" class="mb-3">
        La OF ya está confirmada: aquí ves lo que tiene cada fase (máquina, operarios y día reservado). Para cambiar una fase, ábrela en Planificación → «Por máquina» del Tablero de taller y pulsa «Planificar».
      </Message>
      <Message v-if="info.editable && collisionList.length" severity="warn" :closable="false" class="rp-collisions">
        <strong>Ojo: puede haber choques con otras reservas.</strong> No impiden guardar: el plan las pondrá una detrás de otra y alguna acabará más tarde de lo reservado.
        <ul>
          <li v-for="n in collisionList" :key="n.key"><b>Fase {{ n.sequence }} · {{ n.phaseCode }}:</b> {{ n.text }}</li>
        </ul>
      </Message>
      <Message v-if="info.editable && impactList.length" severity="info" :closable="false" class="rp-collisions">
        <strong>Qué implica para el resto de fases</strong> (estimación con los turnos de los operarios elegidos; el plan real puede colocarlas distinto):
        <ul>
          <li v-for="(text, i) in impactList" :key="i">{{ text }}</li>
        </ul>
      </Message>
      <div v-if="!rows.length" class="rp-empty">
        <i class="pi pi-sitemap"></i>
        <strong>Este artículo no tiene fases que planificar</strong>
        <span>Revisa su ruta de fabricación preferente.</span>
      </div>
      <template v-else>
        <section v-if="info.editable" class="rp-quick" aria-label="Atajos para planificar todas las fases">
          <div class="rp-quick-main">
            <div class="rp-quick-field">
              <label for="rp-start">Día de inicio</label>
              <DatePicker v-model="startDay" inputId="rp-start" dateFormat="dd/mm/yy" showIcon :minDate="today" placeholder="Elige un día" showClear />
            </div>
            <Button label="Todas ese día" icon="pi pi-calendar" size="small" outlined severity="secondary" :disabled="!startDay || saving" v-tooltip.top="'Pone el mismo día en todas las fases'" @click="setSameDay" />
            <Button
              label="Una etapa por día"
              icon="pi pi-calendar-plus"
              size="small"
              outlined
              severity="secondary"
              :disabled="!startDay || saving"
              v-tooltip.top="'Agrupa las fases según la ruta y asigna un mismo día a las de cada etapa, saltando los días no laborables conocidos'"
              @click="setOneStagePerDay"
            />
          </div>
          <div class="rp-quick-progress" role="status">
            <ProgressBar :value="Math.round((reservedCount / rows.length) * 100)" :showValue="false" class="rp-bar" />
            <small><b>{{ reservedCount }}</b> de {{ rows.length }} {{ rows.length === 1 ? "fase" : "fases" }} con reserva<template v-if="warningCount"> · <span class="rp-error-inline">{{ warningCount }} con aviso</span></template></small>
          </div>
        </section>

        <ol class="rp-phases" :class="{ readonly: !info.editable }">
          <li v-for="(row, index) in rows" :key="row.phase.sequence" class="rp-card" :class="cardState(row)">
            <header class="rp-card-head">
              <div class="rp-phase">
                <span class="rp-seq">{{ row.phase.sequence }}</span>
                <div>
                  <strong>{{ row.phase.phaseCode }}</strong>
                  <small>{{ row.phase.phaseName }}</small>
                </div>
              </div>
              <div class="rp-card-meta">
                <span><i class="pi pi-clock"></i> ≈ {{ row.phase.workMinutes }} min</span>
                <span><i class="pi pi-users"></i> {{ row.phase.operatorsNeeded }} {{ row.phase.operatorsNeeded === 1 ? "operario" : "operarios" }}</span>
                <span v-if="row.phase.centerName"><i class="pi pi-building"></i> {{ row.phase.centerName }}</span>
                <small v-else class="rp-muted">Sin centro</small>
                <Tag v-if="row.phase.external" value="Externo" severity="secondary" rounded />
              </div>
              <div class="rp-card-state">
                <Tag :value="stateLabel(row)" :severity="stateSeverity(row)" :icon="stateIcon(row)" rounded />
                <Button v-if="info.editable && index > 0 && canEdit(row)" icon="pi pi-copy" label="Como la anterior" size="small" text severity="secondary" :disabled="saving" v-tooltip.top="'Copia máquina, operarios y día de la fase anterior (solo lo que sea válido aquí)'" @click="copyFromPrevious(row, index)" />
              </div>
            </header>

            <div class="rp-fields">
              <div class="rp-field">
                <label :for="`rp-m-${row.phase.sequence}`">Máquina</label>
                <Select v-model="row.machineId" :inputId="`rp-m-${row.phase.sequence}`" :options="row.phase.machines" optionLabel="name" optionValue="id" showClear filter placeholder="La elige el plan" class="w-full" :disabled="!canEdit(row)" @change="onMachine(row)">
                  <template #option="{ option }"><span><strong>{{ option.code }}</strong> {{ option.name }}</span></template>
                  <template #value="{ value }">
                    <span v-if="machineOf(row)"><strong>{{ machineOf(row)?.code }}</strong> {{ machineOf(row)?.name }}</span>
                    <span v-else-if="value">{{ value }}</span>
                    <span v-else class="rp-muted">La elige el plan</span>
                  </template>
                </Select>
              </div>
              <div class="rp-field">
                <label :for="`rp-o-${row.phase.sequence}`">Operarios</label>
                <MultiSelect v-model="row.employeeIds" :inputId="`rp-o-${row.phase.sequence}`" :options="operatorsFor(row)" optionLabel="name" optionValue="id" display="chip" filter :showToggleAll="false" placeholder="Los elige el plan" class="w-full" :disabled="!canEdit(row)" :invalid="!!crewWarning(row)" />
                <small v-if="crewWarning(row)" class="rp-error">{{ crewWarning(row) }}</small>
              </div>
              <div class="rp-field">
                <label :for="`rp-d-${row.phase.sequence}`">Día</label>
                <DatePicker v-model="row.day" :inputId="`rp-d-${row.phase.sequence}`" dateFormat="dd/mm/yy" showIcon :minDate="minDay(row)" :disabledDates="closedDates(row)" placeholder="Sin día" class="w-full" :disabled="!canEdit(row)" :invalid="!!dayWarning(row)" />
                <small v-if="dayWarning(row)" class="rp-error">{{ dayWarning(row) }}</small>
              </div>
            </div>

            <footer v-if="info.editable && canEdit(row)" class="rp-day">
              <template v-if="dayViews[row.phase.sequence]">
                <div v-if="dayViews[row.phase.sequence].shiftMinutes != null" class="rp-day-bar" role="img" :aria-label="dayAria(row)">
                  <span class="rp-day-reserved" :style="{ width: reservedPct(row) + '%' }"></span>
                </div>
                <small v-if="dayViews[row.phase.sequence].shiftMinutes != null">
                  Turno {{ hours(dayViews[row.phase.sequence].shiftMinutes) }} · ya reservado {{ hours(dayViews[row.phase.sequence].reservedMinutes) }} · <b>libre {{ hours(dayViews[row.phase.sequence].freeMinutes) }}</b>
                </small>
                <small v-else-if="(dayViews[row.phase.sequence].reservedMinutes ?? 0) > 0">Ya reservado {{ hours(dayViews[row.phase.sequence].reservedMinutes) }}. Elige operarios para ver el turno libre.</small>
                <small v-if="dayViews[row.phase.sequence].estimatedEnd" class="rp-day-end"><i class="pi pi-flag"></i> Fin estimado {{ endLabel(row) }} · fase ≈ {{ hours(dayViews[row.phase.sequence].phaseMinutes) }}</small>
              </template>
              <small v-else class="rp-muted"><i class="pi pi-info-circle"></i> Elige operarios y día para ver la carga de ese día.</small>
            </footer>
          </li>
        </ol>
      </template>
    </template>
    <template #footer>
      <div class="dialog-footer">
        <div class="kiwik-separator"></div>
        <div>
          <span v-if="info?.editable && rows.length" class="rp-count">{{ reservedCount }} {{ reservedCount === 1 ? "fase con reserva" : "fases con reserva" }}</span>
          <Button :label="info?.editable === false ? 'Cerrar' : 'Cancelar'" text severity="secondary" :disabled="saving" @click="visible = false" />
          <Button v-if="info?.editable && reservedCount" label="Quitar reservas" icon="pi pi-eraser" text severity="danger" :disabled="saving" @click="clearAll" />
          <Button v-if="info?.editable && rows.length" label="Guardar reservas" icon="pi pi-check" :loading="saving" :disabled="hasWarnings" @click="save" />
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
import Message from "primevue/message";
import MultiSelect from "primevue/multiselect";
import ProgressBar from "primevue/progressbar";
import Select from "primevue/select";
import Skeleton from "primevue/skeleton";
import Tag from "primevue/tag";
import { useToast } from "primevue/usetoast";
import { fromIsoDate, ordGet, ordMessage, ordPost, toIsoDate } from "@/services/Fabricacion/ordersApi";
import { impacts } from "@/services/Fabricacion/resourcePlanImpact";
import { reserveOneStagePerDay } from "@/services/Fabricacion/resourcePlanStages";

interface PlanOperator { id: number; name: string }
interface PlanMachine { id: number; code: string; name: string; maxOperators: number | null; operators: PlanOperator[] }
interface PlanPhase {
  sequence: number; phaseCode: string; phaseName: string; centerId: number | null; centerName: string | null; external: boolean;
  operatorsNeeded: number; workMinutes: number; predecessors: number[]; machines: PlanMachine[];
  plan: { machineId: number | null; employeeIds: number[]; day: string | null } | null;
}
interface PlanInfo { orderCode: string; quantity: number | string; editable: boolean; today: string; targetDate?: string | null; phases: PlanPhase[] }
interface DayView { notes: string[]; reservedMinutes?: number; shiftMinutes?: number | null; freeMinutes?: number | null; phaseMinutes?: number; estimatedEnd?: string | null }
interface Row { phase: PlanPhase; machineId: number | null; employeeIds: number[]; day: Date | null }

const props = defineProps<{ modelValue: boolean; orderId: number | null }>();
const emit = defineEmits<{ (e: "update:modelValue", v: boolean): void; (e: "saved", orderId: number): void }>();
const toast = useToast();
const visible = computed({ get: () => props.modelValue, set: (v: boolean) => emit("update:modelValue", v) });
const info = ref<PlanInfo | null>(null);
const rows = ref<Row[]>([]);
const loading = ref(false);
const saving = ref(false);
const error = ref("");
const today = computed(() => fromIsoDate(info.value?.today) ?? new Date());

const canEdit = (row: Row) => !!info.value?.editable && !row.phase.external && !!row.phase.centerId;
const machineOf = (row: Row) => row.phase.machines.find((m) => m.id === row.machineId) ?? null;

/** Con máquina elegida, solo sus operarios autorizados; sin ella, los de todas las máquinas del centro (sin repetir). */
function operatorsFor(row: Row): PlanOperator[] {
  const machine = machineOf(row);
  if (machine) return machine.operators;
  const seen = new Map<number, PlanOperator>();
  for (const m of row.phase.machines) for (const o of m.operators) if (!seen.has(o.id)) seen.set(o.id, o);
  return [...seen.values()].sort((a, b) => a.name.localeCompare(b.name, "es"));
}
function onMachine(row: Row) {
  const allowed = new Set(operatorsFor(row).map((o) => o.id));
  row.employeeIds = row.employeeIds.filter((id) => allowed.has(id));
}
function crewWarning(row: Row): string {
  const max = machineOf(row)?.maxOperators;
  return max && row.employeeIds.length > max ? `La máquina admite ${max} operario${max === 1 ? "" : "s"}.` : "";
}
/** Fases previas (según la ruta) que ya tienen día reservado. */
function previousDays(row: Row): { code: string; day: Date }[] {
  const out: { code: string; day: Date }[] = [];
  for (const sequence of row.phase.predecessors ?? []) {
    const previous = rows.value.find((r) => r.phase.sequence === sequence);
    if (previous?.day) out.push({ code: previous.phase.phaseCode, day: previous.day });
  }
  return out;
}
/** El calendario no deja elegir un día anterior al de las fases previas (el mismo día sí vale). */
function minDay(row: Row): Date {
  let min = today.value;
  for (const p of previousDays(row)) if (p.day > min) min = p.day;
  return min;
}
const dayLabel = (d: Date) => d.toLocaleDateString("es-ES");
/** Aviso si un cambio posterior en una fase previa dejó este día antes que el suyo. */
function dayWarning(row: Row): string {
  if (!row.day) return "";
  const closed = closedReason(row);
  if (closed) return `No se puede planificar ese día: ${closed}.`;
  const late = previousDays(row).find((p) => row.day! < p.day);
  return late ? `No puede ir antes que ${late.code} (${dayLabel(late.day)}).` : "";
}
const hasWarnings = computed(() => rows.value.some((r) => !!crewWarning(r) || !!dayWarning(r)));
/** Avisos informativos de choque con otras reservas (no bloquean). Se piden al Back al cambiar máquina, operarios o día de una fase. */
const dayViews = ref<Record<number, DayView>>({});
const collisionList = computed(() => rows.value.flatMap((r) => (dayViews.value[r.phase.sequence]?.notes ?? []).map((text, i) => ({ key: r.phase.sequence + "-" + i, sequence: r.phase.sequence, phaseCode: r.phase.phaseCode, text }))));
const collisionKey = (r: Row) => [r.machineId ?? "", r.employeeIds.join(","), toIsoDate(r.day) ?? ""].join("|");
const collisionSeen = new Map<number, string>();
let collisionTimer: ReturnType<typeof setTimeout> | undefined;
async function refreshCollisions(orderId: number) {
  for (const row of rows.value) {
    const key = collisionKey(row);
    if (collisionSeen.get(row.phase.sequence) === key) continue;
    collisionSeen.set(row.phase.sequence, key);
    const day = toIsoDate(row.day);
    if (!day || (row.machineId == null && !row.employeeIds.length)) {
      const rest = { ...dayViews.value };
      delete rest[row.phase.sequence];
      dayViews.value = rest;
      continue;
    }
    try {
      const q = new URLSearchParams({ day, sequence: String(row.phase.sequence), employeeIds: row.employeeIds.join(",") });
      if (row.machineId != null) q.set("machineId", String(row.machineId));
      const data = await ordGet<DayView>(`/WebGetManufacturingResourceCollisions/${orderId}?${q.toString()}`);
      if (collisionSeen.get(row.phase.sequence) === key) dayViews.value = { ...dayViews.value, [row.phase.sequence]: { ...data, notes: data.notes ?? [] } };
    } catch {
      // Es solo un aviso: si no se puede calcular, no se muestra nada y no se impide guardar.
    }
  }
}
/** Días no laborables (festivo o ausencia) según la máquina y los operarios elegidos de cada fase; el Back los vuelve a comprobar al guardar. */
interface ClosedInfo { key: string; allowed: boolean; reasons: Record<string, string>; dates: Date[] }
const closedInfo = ref<Record<number, ClosedInfo>>({});
const closedKey = (r: Row) => [r.machineId ?? "", r.employeeIds.join(",")].join("|");
async function refreshClosed() {
  for (const row of rows.value) {
    const key = closedKey(row);
    if (closedInfo.value[row.phase.sequence]?.key === key) continue;
    if (row.machineId == null && !row.employeeIds.length) {
      const rest = { ...closedInfo.value };
      delete rest[row.phase.sequence];
      closedInfo.value = rest;
      continue;
    }
    try {
      const q = new URLSearchParams({ employeeIds: row.employeeIds.join(",") });
      if (row.machineId != null) q.set("machineId", String(row.machineId));
      const data = await ordGet<{ closed: Record<string, string>; allowed: boolean }>(`/WebGetManufacturingResourceClosedDays?${q.toString()}`);
      const dates = Object.keys(data.closed ?? {}).map((d) => fromIsoDate(d)).filter((d): d is Date => !!d);
      closedInfo.value = { ...closedInfo.value, [row.phase.sequence]: { key, allowed: !!data.allowed, reasons: data.closed ?? {}, dates } };
    } catch {
      // Solo ayuda visual: si falla, no se marca nada y el Back valida igualmente al guardar.
    }
  }
}
const closedDates = (row: Row): Date[] => { const c = closedInfo.value[row.phase.sequence]; return c && !c.allowed ? c.dates : []; };
const closedReason = (row: Row): string => {
  const c = closedInfo.value[row.phase.sequence];
  const iso = toIsoDate(row.day);
  return c && !c.allowed && iso ? c.reasons[iso] ?? "" : "";
};
watch(rows, () => {
  if (!props.orderId || !info.value?.editable) return;
  const id = props.orderId;
  clearTimeout(collisionTimer);
  collisionTimer = setTimeout(() => { void refreshCollisions(id); void refreshClosed(); }, 400);
}, { deep: true });

const impactList = computed(() => impacts(rows.value.map((r) => ({ sequence: r.phase.sequence, phaseCode: r.phase.phaseCode, day: toIsoDate(r.day), estimatedEnd: dayViews.value[r.phase.sequence]?.estimatedEnd ?? null, predecessors: r.phase.predecessors })), info.value?.targetDate ?? null));
const hours = (minutes: number | null | undefined) => (minutes == null ? "—" : minutes >= 60 ? `${(minutes / 60).toFixed(minutes % 60 === 0 ? 0 : 1).replace(".", ",")} h` : `${minutes} min`);
const reservedPct = (row: Row) => {
  const v = dayViews.value[row.phase.sequence];
  return v?.shiftMinutes ? Math.min(100, Math.round(((v.reservedMinutes ?? 0) / v.shiftMinutes) * 100)) : 0;
};
const endLabel = (row: Row) => { const d = fromIsoDate(dayViews.value[row.phase.sequence]?.estimatedEnd); return d ? dayLabel(d) : ""; };
const dayAria = (row: Row) => `Carga del día para la fase ${row.phase.sequence}: ${reservedPct(row)} % reservado`;
const hasContent = (row: Row) => row.machineId != null || row.employeeIds.length > 0 || row.day != null;
const reservedCount = computed(() => rows.value.filter(hasContent).length);
const warningCount = computed(() => rows.value.filter((r) => !!crewWarning(r) || !!dayWarning(r)).length);

type CardState = "empty" | "set" | "warn" | "locked";
const cardState = (row: Row): CardState => (!canEdit(row) ? "locked" : crewWarning(row) || dayWarning(row) ? "warn" : hasContent(row) ? "set" : "empty");
const stateLabel = (row: Row) => ({ locked: row.phase.external ? "Externa" : !row.phase.centerId ? "Sin centro" : "Solo lectura", warn: "Revisar", set: "Con reserva", empty: "La coloca el plan" })[cardState(row)];
const stateSeverity = (row: Row): "secondary" | "success" | "danger" => ({ locked: "secondary", warn: "danger", set: "success", empty: "secondary" } as const)[cardState(row)];
const stateIcon = (row: Row) => ({ locked: "pi pi-lock", warn: "pi pi-exclamation-triangle", set: "pi pi-check", empty: "pi pi-clock" })[cardState(row)];

/** Atajos de día: solo rellenan los días de las fases editables; las validaciones (días previos, no laborables) son las de siempre. */
const startDay = ref<Date | null>(null);
const editableRows = () => rows.value.filter(canEdit);
function setSameDay() {
  if (!startDay.value) return;
  for (const row of editableRows()) row.day = new Date(startDay.value);
}
const sameIso = (a: Date, b: Date) => toIsoDate(a) === toIsoDate(b);
function setOneStagePerDay() {
  if (!startDay.value) return;
  const phases = rows.value.map((row) => ({
    sequence: row.phase.sequence,
    predecessors: row.phase.predecessors,
    row,
  }));
  const result = reserveOneStagePerDay(
    phases,
    startDay.value,
    ({ row }) => canEdit(row),
    ({ row }, day) => closedDates(row).some((closed) => sameIso(closed, day)),
  );
  if (result.issue) {
    toast.add({
      severity: "warn",
      summary: "No se pudieron repartir las etapas",
      detail: result.issue === "route"
        ? "Revisa las dependencias de la ruta."
        : "No se encontró un día común para una de las etapas. Revisa los recursos o la fecha de inicio.",
      life: 6000,
    });
    return;
  }
  for (const { row, sequence } of phases) {
    const day = result.days.get(sequence);
    if (day) row.day = day;
  }
}
/** «Como la anterior»: copia máquina (si esta fase la tiene), operarios (los autorizados aquí) y día de la fase anterior. */
function copyFromPrevious(row: Row, index: number) {
  const previous = rows.value[index - 1];
  if (!previous) return;
  row.machineId = previous.machineId != null && row.phase.machines.some((m) => m.id === previous.machineId) ? previous.machineId : row.machineId;
  const allowed = new Set(operatorsFor(row).map((o) => o.id));
  row.employeeIds = previous.employeeIds.filter((id) => allowed.has(id));
  if (previous.day) row.day = new Date(previous.day);
}

function toRows(data: PlanInfo): Row[] {
  return data.phases.map((phase) => ({
    phase,
    machineId: phase.plan?.machineId ?? null,
    employeeIds: [...(phase.plan?.employeeIds ?? [])],
    day: fromIsoDate(phase.plan?.day),
  }));
}

async function load(orderId: number) {
  loading.value = true;
  error.value = "";
  info.value = null;
  rows.value = [];
  dayViews.value = {};
  collisionSeen.clear();
  try {
    const data = await ordGet<PlanInfo>(`/WebGetManufacturingOrderResourcePlan/${orderId}`);
    info.value = data;
    rows.value = toRows(data);
  } catch (e) {
    error.value = ordMessage(e, "No se pudo cargar la planificación de recursos.");
  } finally {
    loading.value = false;
  }
}

function clearAll() {
  for (const row of rows.value) {
    row.machineId = null;
    row.employeeIds = [];
    row.day = null;
  }
}

async function save() {
  if (!props.orderId || saving.value || hasWarnings.value) return;
  saving.value = true;
  try {
    await ordPost(`/WebSaveManufacturingOrderResourcePlan/${props.orderId}`, {
      items: rows.value.filter(hasContent).map((r) => ({ sequence: r.phase.sequence, machineId: r.machineId, employeeIds: r.employeeIds, day: toIsoDate(r.day) })),
    });
    toast.add({ severity: "success", summary: "Reservas guardadas", detail: reservedCount.value ? `${reservedCount.value} fase(s) con recursos reservados.` : "La OF queda sin reservas.", life: 3500 });
    emit("saved", props.orderId);
    visible.value = false;
  } catch (e) {
    toast.add({ severity: "error", summary: "No se pudieron guardar las reservas", detail: ordMessage(e), life: 6000 });
  } finally {
    saving.value = false;
  }
}

watch(() => [props.modelValue, props.orderId] as const, ([open, id]) => { if (open && id) void load(id); }, { immediate: true });
</script>

<style scoped>
.rp-loading { padding: 0.25rem 0; }
.rp-intro { display: flex; gap: 0.9rem; align-items: flex-start; margin-bottom: 0.9rem; padding: 0.8rem 1rem; border: 1px solid #dfe9bd; border-left: 4px solid #9cc10a; border-radius: 12px; background: linear-gradient(90deg, #f6faea, var(--p-surface-0, #fff)); }
.rp-intro-icon { display: inline-flex; flex: none; align-items: center; justify-content: center; width: 2.3rem; height: 2.3rem; border-radius: 50%; color: #fff; background: #9cc10a; }
.rp-intro p { margin: 0; color: var(--p-text-muted-color, #4a5565); font-size: 0.86rem; line-height: 1.45; }
.rp-intro p strong { display: block; color: var(--p-text-color, #1f2937); font-size: 0.95rem; }
.rp-empty { display: flex; flex-direction: column; align-items: center; gap: 0.3rem; padding: 2.2rem 1rem; text-align: center; color: var(--p-text-muted-color, #6b7280); }
.rp-empty i { margin-bottom: 0.3rem; color: #b8c97a; font-size: 2rem; }
.rp-empty strong { color: var(--p-text-color, #1f2937); }
.rp-quick { display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: 0.8rem 1.5rem; margin-bottom: 0.8rem; padding: 0.7rem 0.9rem; border: 1px solid var(--p-surface-200, #e5e7eb); border-radius: 12px; background: var(--p-surface-50, #f8fafc); }
.rp-quick-main { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 0.6rem; }
.rp-quick-field { display: flex; flex-direction: column; gap: 0.25rem; }
.rp-quick-field label, .rp-field label { color: var(--p-text-muted-color, #5b6677); font-size: 0.74rem; font-weight: 650; }
.rp-quick-progress { display: flex; flex-direction: column; gap: 0.3rem; min-width: 220px; }
.rp-quick-progress small { color: var(--p-text-muted-color, #5b6677); }
.rp-bar { height: 8px; }
.rp-bar :deep(.p-progressbar-value) { background: #9cc10a; }
.rp-error-inline { color: var(--p-red-600, #dc2626); font-weight: 650; }
.rp-phases { position: relative; display: flex; flex-direction: column; gap: 0.65rem; max-height: min(560px, calc(100vh - 21rem)); margin: 0; padding: 0 0.4rem 0 0; overflow-y: auto; list-style: none; }
.rp-card { padding: 0.75rem 0.95rem 0.8rem; border: 1px solid var(--p-surface-200, #e5e7eb); border-left: 5px solid #cbd3dc; border-radius: 12px; background: #fff; }
.rp-card.set { border-left-color: #9cc10a; }
.rp-card.warn { border-left-color: #d9534f; background: color-mix(in srgb, #d9534f 4%, #fff); }
.rp-card.locked { border-left-style: dashed; background: var(--p-surface-50, #f8fafc); }
.rp-card-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.5rem 1.2rem; margin-bottom: 0.6rem; }
.rp-card-meta { display: flex; flex-wrap: wrap; align-items: center; gap: 0.35rem 1rem; color: var(--p-text-muted-color, #5b6677); font-size: 0.8rem; }
.rp-card-meta i { margin-right: 0.25rem; font-size: 0.75rem; }
.rp-card-state { display: flex; align-items: center; gap: 0.4rem; margin-left: auto; }
.rp-fields { display: grid; grid-template-columns: minmax(200px, 1fr) minmax(240px, 1.3fr) minmax(170px, 0.7fr); gap: 0.7rem 0.9rem; }
.rp-field { display: flex; flex-direction: column; gap: 0.25rem; min-width: 0; }
.rp-card .rp-day { margin-top: 0.6rem; padding-top: 0.5rem; border-top: 1px dashed var(--p-surface-200, #e5e7eb); }
@media (max-width: 900px) { .rp-fields { grid-template-columns: 1fr; } }
.rp-phase { display: flex; gap: 0.6rem; align-items: flex-start; }
.rp-phase > div { display: flex; flex-direction: column; min-width: 0; }
.rp-phase small { color: var(--p-text-muted-color, #6b7280); }
.rp-meta { margin-top: 0.15rem; font-size: 0.74rem; }
.rp-meta i { margin-right: 0.2rem; font-size: 0.7rem; }
.rp-seq { display: inline-grid; flex: none; min-width: 28px; height: 22px; margin-top: 0.1rem; padding: 0 6px; place-items: center; border-radius: 11px; color: #fff; background: #648506; font-size: 0.74rem; font-weight: 800; }
.rp-muted { color: var(--p-text-muted-color, #8a93a2); }
.rp-error { display: block; margin-top: 0.25rem; color: var(--p-red-600, #dc2626); font-size: 0.72rem; font-weight: 600; }
.rp-day { display: flex; flex-direction: column; gap: 0.25rem; }
.rp-day small { color: var(--p-text-muted-color, #5b6677); font-size: 0.76rem; }
.rp-day-bar { height: 6px; border-radius: 3px; background: #d9efc1; overflow: hidden; }
.rp-day-reserved { display: block; height: 100%; background: #e0a100; }
.rp-day-end { color: var(--p-text-color, #1f2937) !important; font-weight: 600; }
.rp-day-end i { margin-right: 0.25rem; font-size: 0.7rem; color: #648506; }
.rp-collisions { margin-bottom: 0.8rem; }
.rp-collisions ul { margin: 0.4rem 0 0; padding-left: 1.1rem; font-size: 0.84rem; }
.rp-count { margin-right: auto; align-self: center; color: var(--p-text-muted-color, #6b7280); font-size: 0.82rem; }
</style>
<style>
.kiwik-dialog .dialog-footer { width: 100%; }
.kiwik-dialog .dialog-footer > div:last-child { display: flex; justify-content: flex-end; gap: 8px; }
.kiwik-dialog .kiwik-separator { height: 1.5px; margin: 4px 0 12px; background: #9cc10a; }
</style>
