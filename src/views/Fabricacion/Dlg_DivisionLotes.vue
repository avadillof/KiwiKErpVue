<template>
  <Dialog v-model:visible="visible" modal class="kiwik-dialog" header="División en lotes" :style="{ width: 'min(560px, 96vw)' }" :draggable="false" :closable="!saving">
    <div v-if="loading" class="flex flex-column gap-3"><Skeleton height="3.5rem" /><Skeleton height="3rem" /></div>
    <form v-else-if="rule" id="splitForm" class="dl" @submit.prevent="save">
      <p class="dl-lead"><b>{{ rule.code }}</b> Dice si una cantidad de este proceso se puede repartir en varias órdenes para acabar antes. Solo lo usa «¿Cuándo puedo entregar?»; no cambia la ruta ni las órdenes que ya hay.</p>
      <div class="dl-switch">
        <ToggleSwitch v-model="rule.allowed" inputId="dlAllowed" />
        <label for="dlAllowed"><b>Admite división en lotes</b><small>Déjalo sin marcar si las piezas tienen que ir juntas: misma colada, mismo tratamiento o un solo certificado para todas.</small></label>
      </div>
      <div v-if="rule.allowed" class="dl-sizes">
        <FloatLabel variant="on"><InputNumber v-model="rule.min" inputId="dlMin" :min="1" :max="999999999" locale="es-ES" fluid :invalid="wrong" /><label for="dlMin">Mínimo por lote</label></FloatLabel>
        <FloatLabel variant="on"><InputNumber v-model="rule.max" inputId="dlMax" :min="1" :max="999999999" locale="es-ES" fluid :invalid="wrong" /><label for="dlMax">Máximo por lote</label></FloatLabel>
        <small :class="{ 'dl-wrong': wrong }">{{ wrong ? "El máximo no puede ser menor que el mínimo." : "En unidades. Vacío, sin límite." }}</small>
      </div>
      <small v-if="rule.by" class="dl-by">Último cambio: {{ rule.by }}, {{ promiseDate(rule.at, true) }}</small>
    </form>
    <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
    <template #footer>
      <div class="dialog-footer"><div class="kiwik-separator"></div><div>
        <Button label="Cancelar" severity="secondary" text :disabled="saving" @click="visible = false" />
        <Button type="submit" form="splitForm" label="Guardar" icon="pi pi-check" :loading="saving" :disabled="!rule || wrong" />
      </div></div>
    </template>
  </Dialog>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import Button from "primevue/button";
import Dialog from "primevue/dialog";
import FloatLabel from "primevue/floatlabel";
import InputNumber from "primevue/inputnumber";
import Message from "primevue/message";
import Skeleton from "primevue/skeleton";
import ToggleSwitch from "primevue/toggleswitch";
import { useToast } from "primevue/usetoast";
import { ordGet, ordMessage, ordPost } from "@/services/Fabricacion/ordersApi";
import { promiseDate, type ProcessSplit } from "@/services/Fabricacion/promiseApi";

const toast = useToast();
const visible = ref(false);
const loading = ref(false);
const saving = ref(false);
const error = ref("");
const rule = ref<ProcessSplit | null>(null);
const wrong = computed(() => !!rule.value?.allowed && !!rule.value.min && !!rule.value.max && rule.value.max < rule.value.min);

async function open(process: { pkid: number }) {
  visible.value = true;
  loading.value = true;
  error.value = "";
  rule.value = null;
  try {
    rule.value = await ordGet<ProcessSplit>(`/WebGetManufacturingProcessSplit/${process.pkid}`);
  } catch (e) {
    error.value = ordMessage(e);
  } finally {
    loading.value = false;
  }
}
async function save() {
  if (!rule.value || wrong.value) return;
  saving.value = true;
  error.value = "";
  try {
    const { processId, code, allowed, min, max } = rule.value;
    await ordPost(`/WebSaveManufacturingProcessSplit/${processId}`, { allowed, min, max });
    toast.add({ severity: "success", summary: "División en lotes guardada", detail: `${code} ${allowed ? "admite" : "no admite"} división en lotes.`, life: 3500 });
    visible.value = false;
  } catch (e) {
    error.value = ordMessage(e);
  } finally {
    saving.value = false;
  }
}
defineExpose({ open });
</script>

<style scoped>
.dl { display: flex; flex-direction: column; gap: 1.1rem; }
.dl-lead { margin: 0; line-height: 1.5; color: var(--p-text-muted-color); }
.dl-lead b { color: var(--p-text-color); }
.dl-switch { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: .8rem; align-items: start; }
.dl-switch small { display: block; margin-top: .2rem; line-height: 1.45; color: var(--p-text-muted-color); }
.dl-sizes { display: grid; grid-template-columns: 1fr 1fr; gap: .4rem .75rem; padding-left: 3.3rem; }
.dl-sizes > small { grid-column: 1 / -1; }
.dl-sizes small, .dl-by { color: var(--p-text-muted-color); }
.dl-sizes .dl-wrong { color: var(--p-red-600); }
@media (max-width: 560px) { .dl-sizes { padding-left: 0; } }
</style>
