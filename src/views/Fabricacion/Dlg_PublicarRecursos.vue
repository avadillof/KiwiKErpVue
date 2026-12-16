<template>
  <Dialog v-model:visible="visible" modal header="Publicar máquina y operarios" :style="{ width: 'min(760px, 96vw)' }" :draggable="false" class="kiwik-dialog" @show="load">
    <div class="dialog-intro"><i class="pi pi-info-circle"></i><p>
      Publicar fija la máquina y los operarios de cada fase, no la hora: el motor sigue calculando el inicio y el fin. Queda constancia de lo publicado aunque luego ejecute
      otra persona. Se publica el lote entero o no se publica nada: si una sola fase falla, no se guarda ninguna.
    </p></div>
    <div v-if="loading" class="pr-state"><i class="pi pi-spin pi-spinner"></i> Cargando las fases del lote…</div>
    <Message v-else-if="conflictError" severity="error" :closable="false" class="pr-conflict">{{ conflictError }}</Message>
    <template v-else>
      <Message v-if="failedToLoad.length" severity="warn" :closable="false" class="pr-conflict">
        No se pudo cargar {{ failedToLoad.length === 1 ? "una fase" : `${failedToLoad.length} fases` }} ({{ failedToLoad.map((i) => i.code).join(", ") }}); no entra en el lote.
      </Message>
      <div class="pr-list">
        <article v-for="item in items" :key="item.workOrderId" class="pr-row" :class="{ 'pr-locked': !item.editable }">
          <header>
            <strong>{{ item.code }}</strong><small class="muted"> · {{ item.operation }} · {{ item.orderCode }}</small>
          </header>
          <div v-if="!item.editable" class="pr-locked-note"><i class="pi pi-lock"></i> {{ item.reason || "Esta fase ya no se puede publicar." }}</div>
          <div v-else class="pr-fields">
            <FloatLabel variant="on" class="pr-field">
              <Select :id="`pr-machine-${item.workOrderId}`" v-model="item.machineId" :options="item.machines" optionLabel="name" optionValue="id" filter showClear class="w-full" @change="onMachineChange(item)">
                <template #option="{ option }"><span><strong>{{ option.code }}</strong> {{ option.name }}</span></template>
              </Select>
              <label :for="`pr-machine-${item.workOrderId}`">Máquina</label>
            </FloatLabel>
            <FloatLabel variant="on" class="pr-field">
              <MultiSelect :id="`pr-crew-${item.workOrderId}`" v-model="item.crewIds" :options="operatorOptions(item)" optionLabel="name" optionValue="id" filter display="chip" class="w-full" :showToggleAll="false" />
              <label :for="`pr-crew-${item.workOrderId}`">Operarios</label>
            </FloatLabel>
          </div>
        </article>
      </div>
    </template>
    <template #footer>
      <div class="dialog-footer">
        <div class="kiwik-separator"></div>
        <div>
          <Button label="Cancelar" text severity="secondary" :disabled="saving" @click="visible = false" />
          <Button :label="`Publicar (${editableCount})`" icon="pi pi-send" :loading="saving" :disabled="loading || saving || !editableCount" @click="publish" />
        </div>
      </div>
    </template>
  </Dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import Button from "primevue/button";
import Dialog from "primevue/dialog";
import FloatLabel from "primevue/floatlabel";
import Message from "primevue/message";
import MultiSelect from "primevue/multiselect";
import Select from "primevue/select";
import { useToast } from "primevue/usetoast";
import { ordGet, ordMessage, ordPost } from "@/services/Fabricacion/ordersApi";
import type { PublishBatchItem } from "@/services/Fabricacion/ordersApi";
import { PUBLISH_WORK_ORDERS_PATH } from "@/services/Fabricacion/ordersApi";

interface PinMachine { id: number; code: string; name: string; centerName: string }
interface PinOperator { id: number; name: string; machineIds: string }
interface PinInfo { code: string; status: string; orderCode: string; operation: string; pinnedMachineId: number | null; editable: boolean; reason: string | null; machines: PinMachine[]; operators: PinOperator[]; crewIds: number[]; plannedMachineId?: number | null; plannedCrewIds?: number[] }

interface Item {
  workOrderId: number;
  code: string;
  orderCode: string;
  operation: string;
  editable: boolean;
  reason: string | null;
  machines: PinMachine[];
  operators: PinOperator[];
  machineId: number | null;
  crewIds: number[];
  expectedMachineId: number | null;
  expectedEmployeeIds: number[];
}

const props = defineProps<{ modelValue: boolean; workOrderIds: number[] }>();
const emit = defineEmits<{ (e: "update:modelValue", value: boolean): void; (e: "published"): void }>();

const toast = useToast();
const visible = computed({ get: () => props.modelValue, set: (v: boolean) => emit("update:modelValue", v) });
const loading = ref(false);
const saving = ref(false);
const conflictError = ref("");
const items = ref<Item[]>([]);
const failedToLoad = ref<{ workOrderId: number; code: string }[]>([]);

const editableCount = computed(() => items.value.filter((i) => i.editable).length);
function operatorOptions(item: Item) {
  return item.operators.filter((o) => !item.machineId || o.machineIds.split(",").includes(String(item.machineId)));
}
// Al cambiar de máquina, los operarios que dejan de estar autorizados quedan fuera de la selección, no solo ocultos.
function onMachineChange(item: Item) {
  const allowed = new Set(operatorOptions(item).map((o) => o.id));
  item.crewIds = item.crewIds.filter((c) => allowed.has(c));
}

async function load() {
  loading.value = true;
  conflictError.value = "";
  items.value = [];
  failedToLoad.value = [];
  const ids = [...new Set(props.workOrderIds)];
  const results = await Promise.allSettled(ids.map((id) => ordGet<PinInfo>(`/WebGetManufacturingWorkOrderMachines/${id}`)));
  results.forEach((result, index) => {
    const id = ids[index];
    if (result.status === "rejected") {
      failedToLoad.value.push({ workOrderId: id, code: String(id) });
      return;
    }
    const data = result.value;
    let machineId = data.pinnedMachineId ?? null;
    let crewIds = [...(data.crewIds ?? [])];
    // Igual que al iniciar desde el Secuenciador: si no hay nada fijado todavía, se parte de lo que propone el plan.
    if (machineId == null && data.plannedMachineId != null && data.machines.some((m) => m.id === data.plannedMachineId)) {
      machineId = data.plannedMachineId;
      if (!crewIds.length) {
        const allowed = new Set(data.operators.filter((o) => o.machineIds.split(",").includes(String(data.plannedMachineId))).map((o) => o.id));
        crewIds = (data.plannedCrewIds ?? []).filter((c) => allowed.has(c));
      }
    }
    items.value.push({
      workOrderId: id, code: data.code, orderCode: data.orderCode, operation: data.operation,
      editable: data.editable, reason: data.reason, machines: data.machines, operators: data.operators,
      machineId, crewIds, expectedMachineId: data.pinnedMachineId ?? null, expectedEmployeeIds: [...(data.crewIds ?? [])],
    });
  });
  loading.value = false;
}

async function publish() {
  if (saving.value || !editableCount.value) return;
  saving.value = true;
  conflictError.value = "";
  const batch: PublishBatchItem[] = items.value.filter((i) => i.editable).map((i) => ({
    workOrderId: i.workOrderId, machineId: i.machineId, employeeIds: [...i.crewIds],
    expectedMachineId: i.expectedMachineId, expectedEmployeeIds: [...i.expectedEmployeeIds],
  }));
  try {
    const result = await ordPost<{ batch: string; published: number }>(PUBLISH_WORK_ORDERS_PATH, { items: batch });
    toast.add({ severity: "success", summary: "Recursos publicados", detail: `${result.published} fase(s) publicada(s) en el lote ${result.batch}.`, life: 4500 });
    visible.value = false;
    emit("published");
  } catch (e) {
    conflictError.value = ordMessage(e) || "No se ha podido publicar el lote; no se ha guardado nada.";
  } finally {
    saving.value = false;
  }
}

watch(() => props.modelValue, (open) => { if (open) void load(); });
</script>

<style scoped>
.pr-state { padding: 1.5rem; text-align: center; color: var(--p-text-muted-color); }
.pr-conflict { margin-bottom: 0.9rem; }
.pr-list { display: flex; flex-direction: column; gap: 0.9rem; max-height: 50vh; overflow-y: auto; }
.pr-row { padding: 0.8rem 1rem; border: 1px solid var(--p-surface-200); border-radius: 10px; }
.pr-row header strong { font-size: 0.98rem; }
.muted { color: var(--p-text-muted-color); }
.pr-locked { background: #fff8ec; border-color: #f1d9a8; }
.pr-locked-note { display: flex; gap: 0.5rem; align-items: center; margin-top: 0.4rem; color: #8a5a14; }
.pr-fields { display: grid; grid-template-columns: 1fr 1fr; gap: 0.8rem; margin-top: 0.7rem; }
.pr-field { display: block; }
@media (max-width: 620px) { .pr-fields { grid-template-columns: 1fr; } }
</style>
