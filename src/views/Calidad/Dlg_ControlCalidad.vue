<template>
  <Dialog v-model:visible="visible" modal class="kiwik-dialog" :header="control ? `Control ${control.code}` : 'Nuevo control de calidad'" :style="{ width: 'min(860px, 96vw)' }" :draggable="false" :closable="!saving">
    <form id="qc-form" class="qc" novalidate @submit.prevent="save">
      <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
      <Fieldset legend="Qué es">
        <div class="qc-grid">
          <FloatLabel variant="on"><InputText id="qc-code" v-model="form.code" :maxlength="30" autofocus fluid :invalid="tried && !form.code.trim()" /><label for="qc-code">Código *</label></FloatLabel>
          <FloatLabel variant="on"><InputText id="qc-name" v-model="form.name" :maxlength="120" fluid :invalid="tried && !form.name.trim()" /><label for="qc-name">Nombre *</label></FloatLabel>
          <FloatLabel variant="on" class="wide"><Textarea id="qc-ins" v-model="form.instructions" :maxlength="2000" rows="2" autoResize fluid /><label for="qc-ins">Cómo se hace, para quien lo ejecuta</label></FloatLabel>
        </div>
      </Fieldset>
      <Fieldset legend="Cómo se registra">
        <div class="qc-grid">
          <FloatLabel variant="on"><Select v-model="form.perUnit" inputId="qc-unit" :options="SCOPE" optionLabel="label" optionValue="value" fluid /><label for="qc-unit">Un resultado por *</label></FloatLabel>
          <FloatLabel variant="on"><Select v-model="form.byQuality" inputId="qc-by" :options="WHO" optionLabel="label" optionValue="value" fluid /><label for="qc-by">Lo da por bueno *</label></FloatLabel>
          <label class="qc-check"><ToggleSwitch v-model="form.needsInstrument" /> Exige indicar el instrumento de medida</label>
          <label class="qc-check"><ToggleSwitch v-model="form.needsFile" /> Exige adjuntar una evidencia</label>
        </div>
      </Fieldset>
      <Fieldset legend="Qué se comprueba">
        <ol class="qc-points">
          <li v-for="(p, i) in form.points" :key="i">
            <FloatLabel variant="on" class="name"><InputText :id="`qp-n${i}`" v-model="p.name" :maxlength="120" fluid :invalid="tried && !p.name.trim()" /><label :for="`qp-n${i}`">Qué *</label></FloatLabel>
            <FloatLabel variant="on"><Select v-model="p.kind" :inputId="`qp-k${i}`" :options="POINT_KINDS" optionLabel="label" optionValue="value" fluid /><label :for="`qp-k${i}`">Cómo se anota *</label></FloatLabel>
            <Button type="button" icon="pi pi-trash" text rounded severity="secondary" :aria-label="`Quitar ${p.name || 'esta comprobación'}`" :disabled="form.points.length === 1" @click="form.points.splice(i, 1)" />
            <div v-if="p.kind === 'NUMBER'" class="limits">
              <FloatLabel variant="on"><InputNumber v-model="p.min" :inputId="`qp-a${i}`" :maxFractionDigits="6" locale="es-ES" fluid :invalid="tried && p.min == null && p.max == null" /><label :for="`qp-a${i}`">Mínimo</label></FloatLabel>
              <FloatLabel variant="on"><InputNumber v-model="p.max" :inputId="`qp-b${i}`" :maxFractionDigits="6" locale="es-ES" fluid :invalid="tried && p.min == null && p.max == null" /><label :for="`qp-b${i}`">Máximo</label></FloatLabel>
              <FloatLabel variant="on"><InputText :id="`qp-u${i}`" v-model="p.unit" :maxlength="20" fluid /><label :for="`qp-u${i}`">Unidad (bar, mm…)</label></FloatLabel>
            </div>
          </li>
        </ol>
        <Button type="button" label="Añadir comprobación" icon="pi pi-plus" size="small" text @click="form.points.push(blank())" />
      </Fieldset>
      <small v-if="control" class="muted">Las órdenes ya confirmadas conservan el control como estaba.</small>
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
import InputNumber from "primevue/inputnumber";
import InputText from "primevue/inputtext";
import Message from "primevue/message";
import Select from "primevue/select";
import Textarea from "primevue/textarea";
import ToggleSwitch from "primevue/toggleswitch";
import { POINT_KINDS, qualityApi, qualityMessage, type Point, type QualityControl, type QualitySetup } from "@/services/Calidad/qualityControlsApi";

/** Un control o ensayo: qué se mide, con qué límites y quién lo da por bueno. */
const props = defineProps<{ control: QualityControl | null }>();
const emit = defineEmits<{ saved: [setup: QualitySetup, name: string] }>();
const visible = defineModel<boolean>("visible", { default: false });
const SCOPE = [{ value: true, label: "Cada unidad" }, { value: false, label: "Toda la orden de trabajo" }];
const WHO = [{ value: false, label: "El operario, si está dentro de los límites" }, { value: true, label: "Calidad, después del operario" }];
const blank = (): Point => ({ name: "", kind: "NUMBER", unit: null, min: null, max: null });
const start = () => ({ code: "", name: "", instructions: "" as string | null, perUnit: true, byQuality: false, needsInstrument: false, needsFile: false, active: true, points: [blank()] });
const form = ref(start());
const saving = ref(false);
const tried = ref(false);
const error = ref("");
watch(visible, (open) => {
  if (!open) return;
  const c = props.control;
  form.value = c ? { code: c.code, name: c.name, instructions: c.instructions, perUnit: c.perUnit, byQuality: c.byQuality, needsInstrument: c.needsInstrument, needsFile: c.needsFile, active: c.active, points: c.points.map((p) => ({ ...p, min: p.min == null ? null : Number(p.min), max: p.max == null ? null : Number(p.max) })) } : start();
  tried.value = false;
  error.value = "";
});
async function save() {
  tried.value = true;
  const f = form.value;
  if (!f.code.trim() || !f.name.trim() || f.points.some((p) => !p.name.trim() || (p.kind === "NUMBER" && p.min == null && p.max == null))) { error.value = "Completa los campos marcados. Una medida necesita un mínimo, un máximo o los dos."; return; }
  saving.value = true;
  error.value = "";
  try {
    const setup = await qualityApi.saveControl(props.control?.id ?? null, { ...f, version: props.control?.version });
    visible.value = false;
    emit("saved", setup, f.name);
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
.wide { grid-column: 1 / -1; }
.qc-check { display: flex; align-items: center; gap: 0.6rem; }
.qc-points { display: grid; gap: 1rem; margin: 0 0 0.5rem; padding: 0; list-style: none; }
.qc-points li { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 15rem) auto; align-items: center; gap: 0.75rem; }
.qc-points li + li { padding-top: 1rem; border-top: 1px solid var(--p-content-border-color); }
.limits { display: grid; grid-column: 1 / -1; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.75rem; }
.muted { color: var(--p-text-muted-color); }
@media (max-width: 640px) { .qc-grid { grid-template-columns: minmax(0, 1fr); } .qc-points li { grid-template-columns: minmax(0, 1fr) auto; } .qc-points .name { grid-column: 1 / -1; } }
</style>
