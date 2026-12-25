<template>
  <Dialog v-model:visible="visible" modal class="kiwik-dialog" :header="external ? (control ? `Inspección ${control.code}` : 'Nueva inspección externa') : control ? `Control ${control.code}` : 'Nuevo control de calidad'" :style="{ width: 'min(860px, 96vw)' }" :draggable="false" :closable="!saving">
    <form id="qc-form" class="qc" novalidate @submit.prevent="save">
      <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
      <Fieldset legend="Qué es">
        <div class="qc-grid">
          <FloatLabel variant="on"><InputText id="qc-code" v-model="form.code" :maxlength="30" autofocus fluid :invalid="tried && !form.code.trim()" /><label for="qc-code">Código *</label></FloatLabel>
          <FloatLabel variant="on"><InputText id="qc-name" v-model="form.name" :maxlength="120" fluid :invalid="tried && !form.name.trim()" /><label for="qc-name">Nombre *</label></FloatLabel>
        </div>
      </Fieldset>
      <ConfiguracionEnsayo v-model="config" :tried="tried" />
      <small v-if="control" class="muted">Vale para donde se use la configuración del catálogo. Las órdenes ya confirmadas y las fases con configuración propia se quedan como están.</small>
    </form>
    <template #footer><div class="dialog-footer"><div class="kiwik-separator"></div><div><Button label="Cancelar" severity="secondary" text :disabled="saving" @click="visible = false" /><Button label="Guardar" icon="pi pi-check" type="submit" form="qc-form" :loading="saving" /></div></div></template>
  </Dialog>
</template>

<script setup lang="ts">
import { ref, watch } from "vue";
import Button from "primevue/button";
import Dialog from "primevue/dialog";
import Fieldset from "primevue/fieldset";
import FloatLabel from "primevue/floatlabel";
import InputText from "primevue/inputtext";
import Message from "primevue/message";
import { configProblem, editable, emptyConfig, qualityApi, qualityMessage, type QualityControl, type QualitySetup } from "@/services/Calidad/qualityControlsApi";
import ConfiguracionEnsayo from "./Pn_ConfiguracionEnsayo.vue";

/** Un tipo de ensayo del catálogo, con su configuración de partida. */
const props = defineProps<{ control: QualityControl | null; /** Si es una inspección externa. */ external: boolean }>();
const emit = defineEmits<{ saved: [setup: QualitySetup, name: string] }>();
const visible = defineModel<boolean>("visible", { default: false });
const form = ref({ code: "", name: "", active: true });
const config = ref(emptyConfig(props.external));
const saving = ref(false);
const tried = ref(false);
const error = ref("");
watch(visible, (open) => {
  if (!open) return;
  const c = props.control;
  form.value = { code: c?.code ?? "", name: c?.name ?? "", active: c?.active ?? true };
  config.value = c ? editable(c) : emptyConfig(props.external);
  tried.value = false;
  error.value = "";
});
async function save() {
  tried.value = true;
  error.value = !form.value.code.trim() || !form.value.name.trim() ? "Completa los campos marcados." : configProblem(config.value);
  if (error.value) return;
  saving.value = true;
  try {
    const setup = await qualityApi.saveControl(props.control?.id ?? null, { ...form.value, ...config.value, version: props.control?.version });
    visible.value = false;
    emit("saved", setup, form.value.name);
  } catch (e) {
    error.value = qualityMessage(e);
  } finally {
    saving.value = false;
  }
}
</script>

<style scoped>
.qc { display: grid; gap: 1rem; }
.qc-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1rem; }
.muted { color: var(--p-text-muted-color); }
@media (max-width: 640px) { .qc-grid { grid-template-columns: minmax(0, 1fr); } }
</style>
