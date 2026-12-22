<template>
  <Dialog
    v-model:visible="visible"
    modal
    :header="selectedCount === 1 ? 'Revisar asignación' : 'Revisar asignaciones'"
    :style="{ width: 'min(800px, 96vw)' }"
    :draggable="false"
    :closable="!saving"
    :closeOnEscape="!saving"
    class="kiwik-dialog pr-dialog"
  >
    <div v-if="loading" class="pr-state" role="status">
      <i class="pi pi-spin pi-spinner" aria-hidden="true"></i> Cargando fases…
    </div>
    <div v-else class="pr-review">
      <p v-if="editableCount" class="pr-intro">
        Ya viene elegido lo que propone el plan; cámbialo si hace falta.
        Al publicar, se fijan la máquina y los operarios sin iniciar el trabajo.
        El horario es estimado y puede cambiar.
        <span v-if="editableCount > 1">Si falla una fase del lote, no se guarda ninguna.</span>
      </p>
      <div v-if="conflictError" ref="conflictNotice" tabindex="-1">
        <Message severity="error" :closable="false">{{ conflictError }}</Message>
      </div>
      <Message v-if="failedToLoad.length" severity="warn" :closable="false">
        {{ failedToLoad.join(", ") }}.
        {{ failedToLoad.length === 1
          ? "No se pudo cargar esta fase y queda fuera del lote."
          : "No se pudieron cargar estas fases y quedan fuera del lote." }}
      </Message>
      <article
        v-for="item in items"
        :key="item.workOrderId"
        class="pr-row"
        :aria-labelledby="`pr-phase-${item.workOrderId}`"
      >
        <header class="pr-heading">
          <h3 :id="`pr-phase-${item.workOrderId}`">{{ item.operation || "Fase sin nombre" }}</h3>
          <span class="pr-orders">
            {{ orderLabel("OT", item.code) }} · {{ orderLabel("OF", item.orderCode) }}
          </span>
        </header>

        <div v-if="!item.editable" class="pr-warning">
          <i class="pi pi-lock" aria-hidden="true"></i>
          {{ item.reason || "Esta fase ya no se puede publicar." }} Queda fuera del lote.
        </div>
        <template v-else>
          <div v-if="item.plan" class="pr-plan">
            <i class="pi pi-calendar" aria-hidden="true"></i>
            <span v-if="item.plan.start">
              <strong>En la agenda · {{ plannedTime(item.plan) }}</strong>
              · {{ item.plan.resource || "Sin máquina" }} · {{ item.plan.operators.join(", ") || "Sin operarios" }}
            </span>
            <span v-else>Sin horario previsto</span>
          </div>
          <div v-if="item.plan?.materialBlock" class="pr-warning">
            <i class="pi pi-box" aria-hidden="true"></i>
            <span><strong>Provisional · pendiente de material</strong> · {{ item.plan.materialBlock }}</span>
          </div>
          <div v-if="item.plan?.issue && item.plan.issue !== item.plan.materialBlock" class="pr-warning">
            <i class="pi pi-exclamation-triangle" aria-hidden="true"></i>
            {{ item.plan.issue }}
          </div>
          <div class="pr-fields">
            <div class="pr-field">
              <label :for="`pr-machine-${item.workOrderId}`">Máquina a publicar</label>
              <Select
                :inputId="`pr-machine-${item.workOrderId}`"
                v-model="item.machineId"
                :options="item.machines"
                :optionLabel="machineLabel"
                optionValue="id"
                filter
                :filterFields="['code', 'name']"
                filterPlaceholder="Código o nombre"
                placeholder="Elige una máquina"
                emptyMessage="No hay máquinas disponibles"
                showClear
                :disabled="saving"
                @change="onMachineChange(item)"
              />
            </div>
            <div class="pr-field">
              <label :for="`pr-crew-${item.workOrderId}`">Operarios a publicar</label>
              <MultiSelect
                :inputId="`pr-crew-${item.workOrderId}`"
                v-model="item.crewIds"
                :options="operatorOptions(item)"
                optionLabel="name"
                optionValue="id"
                filter
                filterPlaceholder="Buscar por nombre"
                placeholder="Elige uno o varios"
                emptyMessage="No hay operarios autorizados"
                display="chip"
                :showToggleAll="false"
                :disabled="saving"
              />
            </div>
          </div>
        </template>
      </article>
    </div>
    <template #footer>
      <div class="dialog-footer">
        <div class="kiwik-separator"></div>
        <div class="pr-actions">
          <strong v-if="!loading" class="pr-total">
            {{ editableCount === 1 ? "1 fase" : `${editableCount} fases` }} en el lote
          </strong>
          <Button label="Cancelar" text severity="secondary" :disabled="saving" @click="visible = false" />
          <Button
            label="Publicar cambios"
            icon="pi pi-check"
            class="pr-publish"
            :loading="saving"
            :disabled="loading || saving || !editableCount"
            @click="publish"
          />
        </div>
      </div>
    </template>
  </Dialog>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import Button from "primevue/button";
import Dialog from "primevue/dialog";
import Message from "primevue/message";
import MultiSelect from "primevue/multiselect";
import Select from "primevue/select";
import { useToast } from "primevue/usetoast";
import {
  ordGet,
  ordMessage,
  ordPost,
  PUBLISH_WORK_ORDERS_PATH,
  type PlanRow,
  type PublishBatchItem,
} from "@/services/Fabricacion/ordersApi";
import { suggestAssignment } from "@/services/Fabricacion/assignmentSuggestion";

interface PinMachine {
  id: number;
  code: string;
  name: string;
  centerName: string;
}

interface PinOperator {
  id: number;
  name: string;
  machineIds: string;
}

interface PinInfo {
  code: string;
  orderCode: string;
  operation: string;
  editable: boolean;
  reason: string | null;
  machines: PinMachine[];
  operators: PinOperator[];
  pinnedMachineId: number | null;
  crewIds: number[];
  plannedMachineId?: number | null;
  plannedCrewIds?: number[];
}

interface Item extends Omit<PinInfo, "pinnedMachineId" | "plannedMachineId" | "plannedCrewIds"> {
  workOrderId: number;
  plan?: PlanRow;
  machineId: number | null;
  expectedMachineId: number | null;
  expectedEmployeeIds: number[];
}

const props = defineProps<{
  modelValue: boolean;
  workOrderIds: number[];
  planRows?: PlanRow[];
}>();
const emit = defineEmits<{
  (e: "update:modelValue", value: boolean): void;
  (e: "published"): void;
}>();

const toast = useToast();
const visible = computed({
  get: () => props.modelValue,
  set: (v: boolean) => emit("update:modelValue", v),
});
const loading = ref(false);
const saving = ref(false);
const conflictError = ref("");
const conflictNotice = ref<HTMLElement | null>(null);
const items = ref<Item[]>([]);
const failedToLoad = ref<string[]>([]);
const selectedCount = computed(() => new Set(props.workOrderIds).size);
const editableCount = computed(() => items.value.filter((item) => item.editable).length);

function orderLabel(type: "OT" | "OF", code: string) {
  return code?.toUpperCase().startsWith(type) ? code : `${type} ${code || "—"}`;
}

function machineLabel(machine: PinMachine) {
  return [machine.code, machine.name].filter(Boolean).join(" · ");
}

function plannedTime({ start, end }: PlanRow) {
  if (!start) return "";
  const date = (value: string) => value.slice(0, 10).split("-").reverse().join("/");
  const time = (value: string) => value.slice(11, 16);
  const from = `${date(start)} · ${time(start)}`;
  if (!end) return from;
  return date(start) === date(end)
    ? `${from}–${time(end)}`
    : `${from} – ${date(end)} · ${time(end)}`;
}

function operatorOptions(item: Item) {
  return item.operators.filter(
    (operator) => !item.machineId || operator.machineIds.split(",").includes(String(item.machineId)),
  );
}

function onMachineChange(item: Item) {
  const allowed = new Set(operatorOptions(item).map((o) => o.id));
  item.crewIds = item.crewIds.filter((c) => allowed.has(c));
}

async function load(isCurrent: () => boolean) {
  loading.value = true;
  conflictError.value = "";
  items.value = [];
  failedToLoad.value = [];
  const ids = [...new Set(props.workOrderIds)];
  // La agenda da la propuesta inicial. Los valores para validar la publicación vienen del detalle de cada OT.
  const planById = new Map((props.planRows ?? []).map((row) => [row.pkid, row]));
  const results = await Promise.allSettled(
    ids.map((id) => ordGet<PinInfo>(`/WebGetManufacturingWorkOrderMachines/${id}`)),
  );
  if (!isCurrent()) return;

  results.forEach((result, index) => {
    const id = ids[index];
    const plan = planById.get(id);
    if (result.status === "rejected") {
      failedToLoad.value.push(orderLabel("OT", plan?.code || `#${id}`));
      return;
    }
    const data = result.value;
    // Lo que no esté fijado se rellena con lo que propone el plan, que es lo mismo que se ve en «En la agenda».
    const { machineId, crewIds } = suggestAssignment({
      pinnedMachineId: data.pinnedMachineId ?? null,
      crewIds: data.crewIds ?? [],
      machines: data.machines,
      operators: data.operators,
      plannedMachineId: data.plannedMachineId ?? plan?.machineId,
      plannedCrewIds: data.plannedCrewIds?.length ? data.plannedCrewIds : plan?.operatorIds,
    });
    items.value.push({
      workOrderId: id,
      plan,
      code: data.code,
      orderCode: data.orderCode,
      operation: data.operation,
      editable: data.editable,
      reason: data.reason,
      machines: data.machines,
      operators: data.operators,
      machineId,
      crewIds,
      expectedMachineId: data.pinnedMachineId ?? null,
      expectedEmployeeIds: [...(data.crewIds ?? [])],
    });
  });
  loading.value = false;
}

async function publish() {
  if (saving.value || !editableCount.value) return;
  saving.value = true;
  conflictError.value = "";
  const batch: PublishBatchItem[] = items.value
    .filter((item) => item.editable)
    .map((item) => ({
      workOrderId: item.workOrderId,
      machineId: item.machineId,
      employeeIds: [...item.crewIds],
      expectedMachineId: item.expectedMachineId,
      expectedEmployeeIds: [...item.expectedEmployeeIds],
    }));
  try {
    const result = await ordPost<{ batch: string; published: number }>(PUBLISH_WORK_ORDERS_PATH, {
      items: batch,
    });
    toast.add({
      severity: "success",
      summary: result.published === 1 ? "Asignación publicada" : "Asignaciones publicadas",
      detail: `${result.published === 1 ? "1 fase" : `${result.published} fases`} · Lote ${result.batch}`,
      life: 4500,
    });
    visible.value = false;
    emit("published");
  } catch (e) {
    conflictError.value = ordMessage(e) || "No se ha podido publicar el lote. Revisa las asignaciones.";
    await nextTick();
    conflictNotice.value?.focus();
  } finally {
    saving.value = false;
  }
}

watch(
  () => props.modelValue,
  (open, _, onCleanup) => {
    if (!open) return;
    // Ignora respuestas de una apertura anterior si se cerró y volvió a abrir el diálogo.
    let active = true;
    onCleanup(() => {
      active = false;
    });
    void load(() => active);
  },
  { immediate: true },
);
</script>

<style scoped>
:global(.kiwik-dialog.pr-dialog .p-dialog-content) {
  min-height: 0;
  overflow-y: auto !important;
}

.pr-state {
  padding: 1.5rem;
  text-align: center;
  color: #475569;
}

.pr-review,
.pr-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 1rem;
  color: #1e293b;
  overflow-wrap: anywhere;
}

.pr-intro {
  margin: 0;
  color: #39485c;
  line-height: 1.5;
}

.pr-row {
  gap: 0.65rem;
  padding: 1rem;
  border: 1px solid #cbd5e1;
  border-radius: 12px;
}

.pr-heading {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 0.3rem 1rem;
}

.pr-heading h3 {
  margin: 0;
  font-size: 1.1rem;
  line-height: 1.35;
}

.pr-orders {
  font-size: 0.9rem;
  font-weight: 600;
  color: #475569;
}

.pr-plan,
.pr-warning {
  display: flex;
  gap: 0.55rem;
  align-items: baseline;
  padding: 0.6rem 0.75rem;
  line-height: 1.45;
  border-radius: 7px;
  background: #f1f5f9;
  color: #334155;
  font-size: 0.92rem;
}

.pr-warning {
  background: #fff7e6;
  color: #804608;
}

.pr-fields {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  align-items: start;
  gap: 1rem;
}

.pr-field {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 0.4rem;
}

.pr-field label {
  font-weight: 600;
}

.pr-field :deep(.p-multiselect-label),
.pr-field :deep(.p-select-label),
.pr-field :deep(.p-chip) {
  flex-wrap: wrap;
  white-space: normal;
  max-width: 100%;
}

.pr-actions {
  align-items: center;
}

.pr-total {
  margin-right: auto;
  color: #334155;
}

.pr-publish.p-button:enabled {
  background: #9cc10a;
  border-color: #9cc10a;
  color: #253000 !important;
}

.pr-publish.p-button:enabled:hover {
  background: #8bad09;
  border-color: #8bad09;
}

@media (max-width: 640px) {
  :global(.kiwik-dialog.pr-dialog .p-dialog-content) {
    padding: 1rem !important;
  }

  .pr-row {
    padding: 0.8rem;
  }

  .pr-fields {
    grid-template-columns: minmax(0, 1fr);
    gap: 0.75rem;
  }

  .pr-total {
    flex-basis: 100%;
  }
}
</style>
