<template>
  <Dialog v-model:visible="visible" modal header="Asignar centro de trabajo" :style="{ width: 'min(560px, 96vw)' }" :draggable="false" class="kiwik-dialog">
    <div v-if="loading" class="assign-state"><i class="pi pi-spin pi-spinner"></i> Cargando…</div>
    <div v-else-if="error" class="assign-state assign-error"><i class="pi pi-exclamation-triangle"></i> {{ error }}</div>
    <template v-else-if="info">
      <p class="assign-title"><strong>{{ info.code }}</strong> · {{ info.operation }}<br /><small class="muted">{{ info.orderCode }} · {{ formatQuantity(info.quantity) }} uds</small></p>
      <div v-if="!info.editable" class="assign-locked"><i class="pi pi-lock"></i><span>{{ info.reason }}</span></div>
      <template v-else>
        <div class="dialog-intro"><i class="pi pi-info-circle"></i><p>
          El cambio afecta sólo a esta OF (la ruta del proceso no se toca). El plan elegirá la máquina que antes termine entre las activas del centro.
        </p></div>
        <FloatLabel variant="on" class="assign-field">
          <Select id="assignCenter" v-model="centerId" :options="info.centers" optionLabel="name" optionValue="id" filter class="w-full" :invalid="touched && !centerId">
            <template #option="{ option }">
              <div class="center-option">
                <span><strong>{{ option.name }}</strong> <small class="muted">{{ option.code }}</small></span>
                <Tag :value="`${option.machines} máquina${Number(option.machines) === 1 ? '' : 's'}`" :severity="Number(option.machines) > 0 ? 'success' : 'danger'" />
              </div>
            </template>
          </Select>
          <label for="assignCenter">Centro de trabajo *</label>
        </FloatLabel>
        <small v-if="selectedCenter && Number(selectedCenter.machines) === 0" class="assign-warn"><i class="pi pi-exclamation-circle"></i> Este centro no tiene máquinas activas: no se puede asignar.</small>
        <div class="assign-times">
          <div>
            <FloatLabel variant="on"><InputText id="assignSetup" v-model="setup" inputmode="decimal" autocomplete="off" class="w-full" :invalid="!!setupError" /><label for="assignSetup">Preparación (min)</label></FloatLabel>
            <small v-if="setupError" class="assign-warn">{{ setupError }}</small>
          </div>
          <div>
            <FloatLabel variant="on"><InputText id="assignUnit" v-model="unit" inputmode="decimal" autocomplete="off" class="w-full" :invalid="!!unitError" /><label for="assignUnit">Tiempo por unidad (min)</label></FloatLabel>
            <small v-if="unitError" class="assign-warn">{{ unitError }}</small>
          </div>
        </div>
        <small class="muted">Sin tiempos (0) el plan no puede calcular una fecha fiable.</small>
      </template>
    </template>
    <template #footer>
      <div class="dialog-footer">
        <div class="kiwik-separator"></div>
        <div>
          <Button label="Cancelar" text severity="secondary" :disabled="saving" @click="visible = false" />
          <Button v-if="info?.editable" label="Asignar" icon="pi pi-check" :loading="saving" :disabled="saving || !canSave" @click="save" />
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
import InputText from "primevue/inputtext";
import Select from "primevue/select";
import Tag from "primevue/tag";
import { useToast } from "primevue/usetoast";
import { formatQuantity, ordGet, ordMessage, ordPost } from "@/services/Fabricacion/ordersApi";

interface Center { id: number; code: string; name: string; machines: number | string }
interface Assignment {
  code: string; status: string; orderCode: string; operation: string; centerId: number | null; setupMinutes: number | string; unitMinutes: number | string;
  quantity: number | string; editable: boolean; reason: string | null; centers: Center[];
}

const props = defineProps<{ modelValue: boolean; workOrderId: number | null }>();
const emit = defineEmits<{ (e: "update:modelValue", value: boolean): void; (e: "assigned", workOrderId: number): void }>();

const toast = useToast();
const visible = computed({ get: () => props.modelValue, set: (v: boolean) => emit("update:modelValue", v) });
const info = ref<Assignment | null>(null);
const loading = ref(false);
const saving = ref(false);
const error = ref("");
const touched = ref(false);
const centerId = ref<number | null>(null);
const setup = ref("");
const unit = ref("");

const selectedCenter = computed(() => info.value?.centers.find((c) => c.id === centerId.value) ?? null);

/** Minutos: vacío o número no negativo con hasta 4 decimales (coma o punto); devuelve el valor normalizado con punto. */
const minutesError = (text: string) => (text.trim() === "" || /^\d{1,6}([.,]\d{1,4})?$/.test(text.trim()) ? "" : "Escribe minutos (por ejemplo 12 o 7,5).");
const setupError = computed(() => minutesError(setup.value));
const unitError = computed(() => minutesError(unit.value));
const canSave = computed(() => !!centerId.value && !setupError.value && !unitError.value && !(selectedCenter.value && Number(selectedCenter.value.machines) === 0));
const normalized = (text: string) => (text.trim() === "" ? null : text.trim().replace(",", "."));
const asText = (value: number | string | null | undefined) => (value === null || value === undefined || Number(value) === 0 ? "" : String(Number(value)));

async function load(id: number) {
  loading.value = true;
  error.value = "";
  info.value = null;
  touched.value = false;
  try {
    const data = await ordGet<Assignment>(`/WebGetManufacturingWorkOrderAssignment/${id}`);
    info.value = data;
    centerId.value = data.centerId ?? null;
    setup.value = asText(data.setupMinutes);
    unit.value = asText(data.unitMinutes);
  } catch (e) {
    error.value = ordMessage(e) || "No se pudo cargar la fase.";
  } finally {
    loading.value = false;
  }
}

async function save() {
  touched.value = true;
  if (!props.workOrderId || !canSave.value || saving.value) return;
  saving.value = true;
  try {
    await ordPost(`/WebAssignManufacturingWorkOrderCenter/${props.workOrderId}`, { centerId: centerId.value, setupMinutes: normalized(setup.value), unitMinutes: normalized(unit.value) });
    toast.add({ severity: "success", summary: "Centro asignado", detail: `${info.value?.code}: ${selectedCenter.value?.name}. El plan se ha recalculado.`, life: 4500 });
    visible.value = false;
    emit("assigned", props.workOrderId);
  } catch (e) {
    toast.add({ severity: "error", summary: "No se pudo asignar el centro; no se ha cambiado nada", detail: ordMessage(e), life: 7000 });
  } finally {
    saving.value = false;
  }
}

watch(() => [props.modelValue, props.workOrderId] as const, ([open, id]) => { if (open && id != null) void load(id); }, { immediate: true });
</script>

<style scoped>
.assign-state { padding: 1.5rem; text-align: center; color: var(--p-text-muted-color); }
.assign-error { color: var(--p-red-500); }
.assign-title { margin: 0 0 0.75rem; }
.muted { color: var(--p-text-muted-color); }
.assign-field { margin-top: 1rem; display: block; }
.assign-times { display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; margin: 1.1rem 0 0.4rem; }
.assign-warn { display: block; margin-top: 6px; color: #c0392b; font-weight: 600; }
.assign-locked { display: flex; gap: 0.6rem; align-items: center; padding: 0.8rem 1rem; border-radius: 10px; background: #fff8ec; border: 1px solid #f1d9a8; color: #8a5a14; }
.center-option { display: flex; align-items: center; justify-content: space-between; gap: 1rem; width: 100%; }
</style>
