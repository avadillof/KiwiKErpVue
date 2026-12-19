<template>
  <Dialog v-model:visible="visible" modal :header="`Planificar recursos${info ? ' · ' + info.orderCode : ''}`" :style="{ width: 'min(1480px, 98vw)' }" :draggable="false" class="kiwik-dialog" :closable="!saving" :dismissableMask="!saving">
    <div v-if="loading" class="rp-loading" aria-busy="true">
      <Skeleton height="3.4rem" borderRadius="10px" class="mb-3" />
      <Skeleton height="2.6rem" class="mb-2" /><Skeleton height="2.6rem" class="mb-2" /><Skeleton height="2.6rem" />
    </div>
    <Message v-else-if="error" severity="error" :closable="false">{{ error }}</Message>
    <template v-else-if="info">
      <section v-if="info.editable" class="rp-intro">
        <span class="rp-intro-icon"><i class="pi pi-users"></i></span>
        <p>
          <strong>¿Quién hará cada operación y cuándo?</strong>
          Reserva con antelación la máquina, los operarios y el día de cada fase. Al confirmar la OF, cada OT queda con esa máquina y esos operarios;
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
      <DataTable v-else :value="rows" dataKey="sequence" size="small" scrollable scrollHeight="420px" class="rp-table">
        <Column header="Fase" style="min-width: 230px">
          <template #body="{ data: row }">
            <div class="rp-phase">
              <span class="rp-seq">{{ row.phase.sequence }}</span>
              <div>
                <strong>{{ row.phase.phaseCode }}</strong>
                <small>{{ row.phase.phaseName }}</small>
                <small class="rp-meta"><i class="pi pi-clock"></i> ≈ {{ row.phase.workMinutes }} min · {{ row.phase.operatorsNeeded }} {{ row.phase.operatorsNeeded === 1 ? "operario" : "operarios" }}</small>
              </div>
            </div>
          </template>
        </Column>
        <Column header="Centro" style="min-width: 170px">
          <template #body="{ data: row }">
            <span v-if="row.phase.centerName">{{ row.phase.centerName }}</span>
            <small v-else class="rp-muted">Sin centro</small>
            <Tag v-if="row.phase.external" value="Externo" severity="secondary" rounded class="ml-2" />
          </template>
        </Column>
        <Column header="Máquina" style="min-width: 260px">
          <template #body="{ data: row }">
            <Select v-model="row.machineId" :options="row.phase.machines" optionLabel="name" optionValue="id" showClear filter placeholder="La elige el plan" class="w-full" :disabled="!canEdit(row)" :aria-label="`Máquina de ${row.phase.phaseCode}`" @change="onMachine(row)">
              <template #option="{ option }"><span><strong>{{ option.code }}</strong> {{ option.name }}</span></template>
              <template #value="{ value }">
                <span v-if="machineOf(row)"><strong>{{ machineOf(row)?.code }}</strong> {{ machineOf(row)?.name }}</span>
                <span v-else-if="value">{{ value }}</span>
                <span v-else class="rp-muted">La elige el plan</span>
              </template>
            </Select>
          </template>
        </Column>
        <Column header="Operarios" style="min-width: 300px">
          <template #body="{ data: row }">
            <MultiSelect v-model="row.employeeIds" :options="operatorsFor(row)" optionLabel="name" optionValue="id" display="chip" filter :showToggleAll="false" placeholder="Los elige el plan" class="w-full" :disabled="!canEdit(row)" :invalid="!!crewWarning(row)" :aria-label="`Operarios de ${row.phase.phaseCode}`" />
            <small v-if="crewWarning(row)" class="rp-error">{{ crewWarning(row) }}</small>
          </template>
        </Column>
        <Column header="Día" style="width: 175px">
          <template #body="{ data: row }">
            <DatePicker v-model="row.day" dateFormat="dd/mm/yy" showIcon :minDate="minDay(row)" :disabledDates="closedDates(row)" placeholder="Sin día" class="w-full" :disabled="!canEdit(row)" :invalid="!!dayWarning(row)" :aria-label="`Día de ${row.phase.phaseCode}`" />
            <small v-if="dayWarning(row)" class="rp-error">{{ dayWarning(row) }}</small>
          </template>
        </Column>
        <Column v-if="info.editable" header="Ese día" style="min-width: 250px">
          <template #body="{ data: row }">
            <div v-if="dayViews[row.phase.sequence]" class="rp-day">
              <div v-if="dayViews[row.phase.sequence].shiftMinutes != null" class="rp-day-bar" role="img" :aria-label="dayAria(row)">
                <span class="rp-day-reserved" :style="{ width: reservedPct(row) + '%' }"></span>
              </div>
              <small v-if="dayViews[row.phase.sequence].shiftMinutes != null">
                Turno {{ hours(dayViews[row.phase.sequence].shiftMinutes) }} · ya reservado {{ hours(dayViews[row.phase.sequence].reservedMinutes) }} · <b>libre {{ hours(dayViews[row.phase.sequence].freeMinutes) }}</b>
              </small>
              <small v-else-if="(dayViews[row.phase.sequence].reservedMinutes ?? 0) > 0">Ya reservado {{ hours(dayViews[row.phase.sequence].reservedMinutes) }}. Elige operarios para ver el turno libre.</small>
              <small v-else class="rp-muted">Elige operarios y día para ver la carga.</small>
              <small v-if="dayViews[row.phase.sequence].estimatedEnd" class="rp-day-end"><i class="pi pi-flag"></i> Fin estimado {{ endLabel(row) }} · fase ≈ {{ hours(dayViews[row.phase.sequence].phaseMinutes) }}</small>
            </div>
            <small v-else class="rp-muted">Elige operarios y día para ver la carga.</small>
          </template>
        </Column>
      </DataTable>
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
import Column from "primevue/column";
import DataTable from "primevue/datatable";
import DatePicker from "primevue/datepicker";
import Dialog from "primevue/dialog";
import Message from "primevue/message";
import MultiSelect from "primevue/multiselect";
import Select from "primevue/select";
import Skeleton from "primevue/skeleton";
import Tag from "primevue/tag";
import { useToast } from "primevue/usetoast";
import { fromIsoDate, ordGet, ordMessage, ordPost, toIsoDate } from "@/services/Fabricacion/ordersApi";
import { impacts } from "@/services/Fabricacion/resourcePlanImpact";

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
.rp-table :deep(.p-datatable-tbody > tr > td) { vertical-align: top; padding-top: 0.65rem; padding-bottom: 0.65rem; }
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
