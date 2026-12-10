<template>
  <Dialog v-model:visible="visible" modal header="Prioridad manual de planificación" :style="{ width: 'min(560px, 96vw)' }" :draggable="false" class="kiwik-dialog">
    <template v-if="row">
      <p class="prio-title"><strong>{{ row.code }}</strong> · {{ row.operation }}<br /><small class="muted">{{ row.orderCode }} · {{ row.productCode }}</small></p>
      <div v-if="!row.canPrioritize" class="prio-locked"><i class="pi pi-lock"></i><span>Esta fase ya ha empezado o terminado: no se puede cambiar su prioridad.</span></div>
      <template v-else>
        <div class="dialog-intro"><i class="pi pi-info-circle"></i><p>
          La prioridad automática de esta OF es <strong>{{ row.priorityAutoLabel }}</strong>. Si la cambias, el plan colocará esta fase antes (o después) que las demás, pero nunca antes de que terminen sus fases predecesoras. No afecta a fases en curso.
        </p></div>
        <div class="prio-options">
          <label class="muted">Prioridad</label>
          <SelectButton v-model="priority" :options="options" optionLabel="label" optionValue="value" :allowEmpty="false" />
        </div>
        <FloatLabel variant="on" class="prio-field">
          <Textarea id="prioReason" v-model="reason" rows="2" autoResize maxlength="160" class="w-full" :invalid="touched && !!reasonError" />
          <label for="prioReason">Motivo del cambio *</label>
        </FloatLabel>
        <small v-if="touched && reasonError" class="prio-warn">{{ reasonError }}</small>
        <div class="prio-check"><Checkbox v-model="whole" inputId="prioWhole" binary /><label for="prioWhole">Aplicar a todas las fases sin empezar de la OF {{ row.orderCode }}</label></div>
        <small v-if="row.manualPriority !== null && row.manualPriority !== undefined" class="muted">
          Ahora: prioridad manual <strong>{{ row.priorityLabel }}</strong> fijada por {{ row.manualBy }}. Motivo: {{ row.manualReason }}
        </small>
      </template>
    </template>
    <template #footer>
      <div class="dialog-footer">
        <div class="kiwik-separator"></div>
        <div>
          <Button v-if="row?.canPrioritize && row.manualPriority !== null && row.manualPriority !== undefined" label="Volver a automática" icon="pi pi-undo" text severity="secondary" :disabled="saving" @click="clearManual" />
          <Button label="Cancelar" text severity="secondary" :disabled="saving" @click="visible = false" />
          <Button v-if="row?.canPrioritize" label="Aplicar" icon="pi pi-check" :loading="saving" :disabled="saving" @click="save" />
        </div>
      </div>
    </template>
  </Dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import Button from "primevue/button";
import Checkbox from "primevue/checkbox";
import Dialog from "primevue/dialog";
import FloatLabel from "primevue/floatlabel";
import SelectButton from "primevue/selectbutton";
import Textarea from "primevue/textarea";
import { useToast } from "primevue/usetoast";
import { ordMessage, ordPost } from "@/services/Fabricacion/ordersApi";

interface PlanRow {
  pkid: number; code: string; operation: string; orderCode: string; productCode: string; canPrioritize: boolean;
  priority: number; priorityLabel: string; priorityAutoLabel: string; priorityAuto: number;
  manualPriority?: number | null; manualReason?: string | null; manualBy?: string | null;
}

const props = defineProps<{ modelValue: boolean; row: PlanRow | null }>();
const emit = defineEmits<{ (e: "update:modelValue", value: boolean): void; (e: "changed"): void }>();

const toast = useToast();
const visible = computed({ get: () => props.modelValue, set: (v: boolean) => emit("update:modelValue", v) });
const options = [
  { label: "Máxima", value: 0 }, { label: "Urgente", value: 1 }, { label: "Alta", value: 2 },
  { label: "Normal", value: 3 }, { label: "Baja", value: 4 }, { label: "Muy baja", value: 5 },
];
const priority = ref(1);
const reason = ref("");
const whole = ref(true);
const touched = ref(false);
const saving = ref(false);

const reasonError = computed(() => {
  const len = reason.value.trim().length;
  return len < 5 ? "Indica el motivo (mínimo 5 caracteres): quedará en el historial." : "";
});

async function send(body: Record<string, unknown>, okTitle: string) {
  if (!props.row || saving.value) return;
  saving.value = true;
  try {
    const res = await ordPost<{ updated: number; skipped: number }>(`/WebSetManufacturingWorkOrderPriority/${props.row.pkid}`, body);
    const extra = res.skipped ? ` ${res.skipped} fase(s) ya iniciadas no se han tocado.` : "";
    toast.add({ severity: "success", summary: okTitle, detail: `${res.updated} fase(s) actualizadas. El plan se ha recalculado.${extra}`, life: 5000 });
    visible.value = false;
    emit("changed");
  } catch (e) {
    toast.add({ severity: "error", summary: "No se pudo cambiar la prioridad; no se ha modificado nada", detail: ordMessage(e), life: 7000 });
  } finally {
    saving.value = false;
  }
}

const save = () => {
  touched.value = true;
  if (reasonError.value) return;
  void send({ priority: priority.value, reason: reason.value.trim(), wholeOrder: whole.value }, "Prioridad cambiada");
};
const clearManual = () => void send({ priority: null, wholeOrder: whole.value }, "Prioridad automática restaurada");

watch(() => [props.modelValue, props.row] as const, ([open, row]) => {
  if (!open || !row) return;
  touched.value = false;
  reason.value = "";
  whole.value = true;
  priority.value = row.manualPriority ?? Math.max(0, row.priorityAuto - 1);
}, { immediate: true });
</script>

<style scoped>
.prio-title { margin: 0 0 0.75rem; }
.muted { color: var(--p-text-muted-color); }
.prio-options { display: grid; gap: 0.4rem; margin: 1rem 0; }
.prio-field { display: block; margin-top: 0.6rem; }
.prio-warn { display: block; margin-top: 6px; color: #c0392b; font-weight: 600; }
.prio-check { display: flex; gap: 0.5rem; align-items: center; margin: 1rem 0 0.6rem; }
.prio-locked { display: flex; gap: 0.6rem; align-items: center; padding: 0.8rem 1rem; border-radius: 10px; background: #fff8ec; border: 1px solid #f1d9a8; color: #8a5a14; }
</style>
