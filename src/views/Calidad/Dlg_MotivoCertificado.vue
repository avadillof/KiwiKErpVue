<template>
  <Dialog v-model:visible="visible" modal class="kiwik-dialog" :header="ask?.title" :style="{ width: 'min(560px, 96vw)' }" :draggable="false" :closable="!saving">
    <form v-if="ask" id="mo-form" class="mo" novalidate @submit.prevent="save">
      <Message v-if="ask.warning" :severity="ask.danger ? 'warn' : 'info'" :closable="false" icon="pi pi-info-circle">{{ ask.warning }}</Message>
      <div v-if="ask.places || ask.max" class="mo-row">
        <FloatLabel v-if="ask.places" variant="on"><Select v-model="place" inputId="mo-place" :options="ask.places" optionLabel="name" optionValue="id" fluid :invalid="tried && !place" /><label for="mo-place">De qué ubicación *</label></FloatLabel>
        <FloatLabel v-if="ask.max" variant="on"><InputNumber v-model="quantity" inputId="mo-quantity" :min="0" :max="ask.max" :maxFractionDigits="6" locale="es-ES" fluid :invalid="tried && !quantity" /><label for="mo-quantity">Cantidad (hasta {{ amount(ask.max) }}) *</label></FloatLabel>
      </div>
      <fieldset v-if="ask.choices" class="mo-choices" :class="{ invalid: tried && !choice }"><legend>{{ ask.choicesLabel }} *</legend>
        <label v-for="c in ask.choices" :key="c.value" :for="`mo-${c.value}`"><RadioButton v-model="choice" :inputId="`mo-${c.value}`" name="mo-choice" :value="c.value" /><span><b>{{ c.label }}</b><small>{{ c.help }}</small></span></label>
      </fieldset>
      <MaterialGastado v-if="ask.materials && choice === 'SCRAP'" ref="gastado" :load="ask.materials" />
      <FloatLabel variant="on"><Textarea id="mo-reason" v-model="reason" rows="3" autoResize fluid :maxlength="ask.long ? 2000 : 500" :invalid="tried && !ask.optional && !reason.trim()" /><label for="mo-reason">{{ ask.label ?? "Motivo" }}{{ ask.optional ? "" : " *" }}</label></FloatLabel>
      <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
    </form>
    <template #footer><div class="dialog-footer"><div class="kiwik-separator"></div><div><Button label="Cancelar" severity="secondary" text :disabled="saving" @click="visible = false" /><Button :label="ask?.action" :severity="ask?.danger ? 'danger' : undefined" type="submit" form="mo-form" :loading="saving" /></div></div></template>
  </Dialog>
</template>

<script setup lang="ts">
import { ref } from "vue";
import Button from "primevue/button";
import Dialog from "primevue/dialog";
import FloatLabel from "primevue/floatlabel";
import InputNumber from "primevue/inputnumber";
import Message from "primevue/message";
import RadioButton from "primevue/radiobutton";
import Select from "primevue/select";
import Textarea from "primevue/textarea";
import { certificateMessage } from "@/services/Calidad/certificatesApi";
import { amount } from "@/services/Calidad/certificateRecordsApi";
import type { ScrapMaterial, ScrapUse } from "@/services/Calidad/qualityControlsApi";
import MaterialGastado from "./Pn_MaterialGastado.vue";

/** Pide el motivo (y, si hace falta, cantidad y ubicación) antes de una acción que queda en el historial. Se cierra solo si la acción sale bien. */
export type Ask = {
  title: string; action: string; danger?: boolean; warning?: string; label?: string; optional?: boolean; long?: boolean; max?: number; places?: { id: number; name: string; free: number }[];
  /** Con «Desechar»: material que la unidad podía llevar ya puesto. */ materials?: () => Promise<ScrapMaterial[]>;
  choices?: { value: string; label: string; help: string }[]; choicesLabel?: string;
  run: (input: { reason: string; quantity: number | null; locationId: number | null; choice: string | null; used?: ScrapUse[] }) => Promise<unknown>;
};
const visible = ref(false);
const ask = ref<Ask>();
const reason = ref("");
const quantity = ref<number | null>(null);
const place = ref<number | null>(null);
const choice = ref<string | null>(null);
const tried = ref(false);
const gastado = ref<InstanceType<typeof MaterialGastado>>();
const saving = ref(false);
const error = ref("");
function open(next: Ask) {
  ask.value = next;
  reason.value = "";
  quantity.value = next.max ?? null;
  place.value = next.places?.length === 1 ? next.places[0].id : null;
  choice.value = null;
  tried.value = false;
  error.value = "";
  visible.value = true;
}
async function save() {
  const a = ask.value!;
  tried.value = true;
  const used = gastado.value ? gastado.value.used() : undefined;
  if (used === null || (!a.optional && !reason.value.trim()) || (a.max && !quantity.value) || (a.places && !place.value) || (a.choices && !choice.value)) { error.value = "Completa los campos marcados."; return; }
  saving.value = true;
  error.value = "";
  try {
    await a.run({ reason: reason.value.trim(), quantity: quantity.value, locationId: place.value, choice: choice.value, used });
    visible.value = false;
  } catch (e) {
    error.value = certificateMessage(e);
  } finally {
    saving.value = false;
  }
}
defineExpose({ open });
</script>

<style scoped>
.mo { display: grid; gap: 1.1rem; }
.mo-row { display: grid; grid-template-columns: repeat(auto-fit, minmax(13rem, 1fr)); gap: 0.9rem; }
.mo-choices { display: grid; grid-template-columns: repeat(auto-fit, minmax(13rem, 1fr)); gap: 0.6rem 0.9rem; margin: 0; padding: 0; border: 0; }
.mo-choices legend { margin-bottom: 0.45rem; padding: 0; font-weight: 600; }
.mo-choices label { display: flex; gap: 0.6rem; padding: 0.7rem 0.8rem; border: 1px solid var(--p-content-border-color); border-radius: 10px; cursor: pointer; }
.mo-choices label:has(input:checked) { border-color: var(--p-primary-color); background: var(--p-primary-50); }
.mo-choices.invalid label { border-color: var(--p-red-400); }
.mo-choices span { display: grid; align-content: start; }
.mo-choices small { color: var(--p-text-muted-color); }
</style>
