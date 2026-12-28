<template>
  <Dialog v-model:visible="visible" modal header="Cerrar incidencia" :style="{ width: 'min(520px, 96vw)' }" :draggable="false" :closable="!saving" :closeOnEscape="!saving" class="kiwik-dialog">
    <div v-if="modelValue" class="flex flex-column gap-3">
      <Message severity="info" :closable="false" icon="pi pi-info-circle">
        <b>{{ modelValue.resource ?? (isMachine ? "Máquina" : "Operario") }}</b> · {{ modelValue.reason }}
      </Message>
      <FloatLabel variant="on" class="mt-2">
        <Textarea id="closeResolution" v-model="resolution" rows="3" autoResize maxlength="500" fluid :invalid="touched && tooShort" />
        <label for="closeResolution">Qué se ha hecho *</label>
      </FloatLabel>
      <small v-if="touched && tooShort" class="p-error">Indica qué se ha hecho (mínimo 5 caracteres).</small>
      <div class="flex align-items-center gap-2">
        <Checkbox v-model="recovered" inputId="closeRecovered" binary :invalid="touched && !recovered" />
        <label for="closeRecovered">{{ isMachine ? "He comprobado que la máquina puede volver a trabajar" : "El operario vuelve a estar disponible" }}</label>
      </div>
      <small v-if="touched && !recovered" class="p-error">Confírmalo para cerrar la incidencia.</small>
      <small class="text-color-secondary">El recurso vuelve al plan. Las órdenes detenidas no se reanudan solas: se reanudan desde el tablero.</small>
      <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
    </div>
    <template #footer>
      <div class="w-full">
        <div class="kiwik-separator"></div>
        <div class="flex justify-content-end gap-2">
          <Button label="Cancelar" text severity="secondary" :disabled="saving" @click="visible = false" />
          <Button label="Cerrar incidencia" icon="pi pi-check" :loading="saving" @click="save" />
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
import Message from "primevue/message";
import Textarea from "primevue/textarea";
import { useToast } from "primevue/usetoast";
import { ordMessage } from "@/services/Fabricacion/ordersApi";
import { closeIncident, type Incident } from "@/services/Fabricacion/simulatorApi";

const props = defineProps<{ modelValue: Incident | null }>();
const emit = defineEmits<{ (e: "update:modelValue", value: Incident | null): void; (e: "closed"): void }>();

const toast = useToast();
const visible = computed({ get: () => props.modelValue !== null, set: (open: boolean) => { if (!open) emit("update:modelValue", null); } });
const isMachine = computed(() => props.modelValue?.kind === "MACHINE");
const resolution = ref("");
const recovered = ref(false);
const touched = ref(false);
const saving = ref(false);
const error = ref("");
const tooShort = computed(() => resolution.value.trim().length < 5);

watch(() => props.modelValue, () => {
  resolution.value = "";
  recovered.value = false;
  touched.value = false;
  error.value = "";
});

async function save() {
  touched.value = true;
  if (!props.modelValue || tooShort.value || !recovered.value || saving.value) return;
  saving.value = true;
  error.value = "";
  try {
    await closeIncident(props.modelValue.id, resolution.value.trim());
    toast.add({ severity: "success", summary: "Incidencia cerrada", detail: "Ya se pueden reanudar las órdenes detenidas desde el tablero.", life: 5000 });
    visible.value = false;
    emit("closed");
  } catch (e) {
    error.value = `No se pudo cerrar la incidencia. ${ordMessage(e)}`;
  } finally {
    saving.value = false;
  }
}
</script>
