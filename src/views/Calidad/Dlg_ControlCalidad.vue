<template>
  <Dialog v-model:visible="visible" modal class="kiwik-dialog" :header="form.external ? (control ? `Inspección ${control.code}` : 'Nueva inspección externa') : control ? `Control ${control.code}` : 'Nuevo control de calidad'" :style="{ width: 'min(860px, 96vw)' }" :draggable="false" :closable="!saving">
    <form id="qc-form" class="qc" novalidate @submit.prevent="save">
      <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
      <Fieldset legend="Qué es">
        <div class="qc-grid">
          <SelectButton v-model="form.external" :options="MAKER" optionLabel="label" optionValue="value" :allowEmpty="false" aria-label="Quién lo hace" class="wide" />
          <FloatLabel variant="on"><InputText id="qc-code" v-model="form.code" :maxlength="30" autofocus fluid :invalid="tried && !form.code.trim()" /><label for="qc-code">Código *</label></FloatLabel>
          <FloatLabel variant="on"><InputText id="qc-name" v-model="form.name" :maxlength="120" fluid :invalid="tried && !form.name.trim()" /><label for="qc-name">Nombre *</label></FloatLabel>
          <FloatLabel variant="on" class="wide"><Textarea id="qc-ins" v-model="form.instructions" :maxlength="2000" rows="2" autoResize fluid /><label for="qc-ins">{{ form.external ? "Qué hay que preparar para la inspección" : "Cómo se hace, para quien lo ejecuta" }}</label></FloatLabel>
          <FloatLabel v-if="form.external" variant="on" class="wide"><InputText id="qc-body" v-model="form.body" :maxlength="160" fluid /><label for="qc-body">Organismo o laboratorio habitual</label></FloatLabel>
        </div>
      </Fieldset>
      <template v-if="form.external">
        <Fieldset legend="Mientras se espera">
          <div class="qc-options" role="radiogroup" aria-label="Qué pasa mientras se espera"><label v-for="m in MODE" :key="m.value" :for="`qc-m-${m.value}`" :class="{ on: form.mode === m.value }"><RadioButton v-model="form.mode" :inputId="`qc-m-${m.value}`" name="qc-mode" :value="m.value" /><span><b>{{ m.label }}</b><small>{{ m.help }}</small></span></label></div>
        </Fieldset>
        <Fieldset legend="Dónde y qué se inspecciona">
          <div class="qc-options two" role="radiogroup" aria-label="Dónde se inspecciona"><label v-for="p in PLACE" :key="p.value" :for="`qc-p-${p.value}`" :class="{ on: form.place === p.value }"><RadioButton v-model="form.place" :inputId="`qc-p-${p.value}`" name="qc-place" :value="p.value" /><span><b>{{ p.label }}</b><small>{{ p.help }}</small></span></label></div>
          <div class="qc-grid qc-after">
            <FloatLabel variant="on"><Select v-model="form.scope" inputId="qc-scope" :options="SCOPE" optionLabel="label" optionValue="value" fluid /><label for="qc-scope">Se inspecciona *</label></FloatLabel>
            <FloatLabel v-if="form.scope === 'SOME'" variant="on"><InputNumber v-model="form.sampleSize" inputId="qc-sample" :min="1" :max="500" fluid :invalid="tried && !form.sampleSize" /><label for="qc-sample">Unidades de la muestra *</label></FloatLabel>
            <label class="qc-check wide"><ToggleSwitch v-model="form.needsFile" /> Exige adjuntar el acta o el certificado</label>
            <label class="qc-check wide"><ToggleSwitch v-model="form.byQuality" /> Además, Calidad tiene que validar el resultado</label>
          </div>
        </Fieldset>
      </template>
      <Fieldset v-else legend="Cómo se registra">
        <div class="qc-grid">
          <FloatLabel variant="on"><Select v-model="form.perUnit" inputId="qc-unit" :options="EACH" optionLabel="label" optionValue="value" fluid /><label for="qc-unit">Un resultado por *</label></FloatLabel>
          <FloatLabel variant="on"><Select v-model="form.byQuality" inputId="qc-by" :options="WHO" optionLabel="label" optionValue="value" fluid /><label for="qc-by">Lo da por bueno *</label></FloatLabel>
          <label class="qc-check"><ToggleSwitch v-model="form.needsInstrument" /> Exige indicar el instrumento de medida</label>
          <label class="qc-check"><ToggleSwitch v-model="form.needsFile" /> Exige adjuntar una evidencia</label>
        </div>
      </Fieldset>
      <Fieldset :legend="form.external ? 'Qué se anota del acta' : 'Qué se comprueba'">
        <p v-if="form.external" class="qc-note">Siempre se anota si es conforme. Añade más solo si quieres guardar aquí algún valor.</p>
        <ol v-if="form.points.length" class="qc-points">
          <li v-for="(p, i) in form.points" :key="i">
            <FloatLabel variant="on" class="name"><InputText :id="`qp-n${i}`" v-model="p.name" :maxlength="120" fluid :invalid="tried && !p.name.trim()" /><label :for="`qp-n${i}`">Qué *</label></FloatLabel>
            <FloatLabel variant="on"><Select v-model="p.kind" :inputId="`qp-k${i}`" :options="POINT_KINDS" optionLabel="label" optionValue="value" fluid /><label :for="`qp-k${i}`">Cómo se anota *</label></FloatLabel>
            <Button type="button" icon="pi pi-trash" text rounded severity="secondary" :aria-label="`Quitar ${p.name || 'esta comprobación'}`" :disabled="!form.external && form.points.length === 1" @click="form.points.splice(i, 1)" />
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
import RadioButton from "primevue/radiobutton";
import Select from "primevue/select";
import SelectButton from "primevue/selectbutton";
import Textarea from "primevue/textarea";
import ToggleSwitch from "primevue/toggleswitch";
import { MODE, PLACE, POINT_KINDS, qualityApi, qualityMessage, SCOPE, type InspectionMode, type InspectionPlace, type InspectionScope, type Point, type QualityControl, type QualitySetup } from "@/services/Calidad/qualityControlsApi";

/** Un control o ensayo: qué se mide, con qué límites y quién lo da por bueno. */
const props = defineProps<{ control: QualityControl | null }>();
const emit = defineEmits<{ saved: [setup: QualitySetup, name: string] }>();
const visible = defineModel<boolean>("visible", { default: false });
const MAKER = [{ value: false, label: "Lo hace la fábrica" }, { value: true, label: "Lo hace un organismo externo" }];
const EACH = [{ value: true, label: "Cada unidad" }, { value: false, label: "Toda la orden de trabajo" }];
const WHO = [{ value: false, label: "El operario, si está dentro de los límites" }, { value: true, label: "Calidad, después del operario" }];
const blank = (): Point => ({ name: "", kind: "NUMBER", unit: null, min: null, max: null });
const start = () => ({ code: "", name: "", instructions: "" as string | null, perUnit: true, byQuality: false, needsInstrument: false, needsFile: false, active: true, points: [blank()], external: false, mode: "HOLD" as InspectionMode | null, place: "FACTORY" as InspectionPlace | null, scope: "UNIT" as InspectionScope | null, sampleSize: null as number | null, body: "" as string | null });
/** Lo que se añade solo al guardar una inspección sin comprobaciones propias. */
const AUTO = "Resultado de la inspección";
const form = ref(start());
const saving = ref(false);
const tried = ref(false);
const error = ref("");
watch(visible, (open) => {
  if (!open) return;
  const c = props.control;
  form.value = c ? { code: c.code, name: c.name, instructions: c.instructions, perUnit: c.perUnit, byQuality: c.byQuality, needsInstrument: c.needsInstrument, needsFile: c.needsFile, active: c.active, external: c.external, mode: c.mode ?? "HOLD", place: c.place ?? "FACTORY", scope: c.scope ?? "UNIT", sampleSize: c.sampleSize, body: c.body, points: c.points.filter((p) => !(c.external && p.kind === "CHECK" && p.name === AUTO)).map((p) => ({ ...p, min: p.min == null ? null : Number(p.min), max: p.max == null ? null : Number(p.max) })) } : start();
  tried.value = false;
  error.value = "";
});
// Una inspección puede no tener comprobaciones; un control propio necesita al menos una.
watch(() => form.value.external, (external) => {
  if (external) form.value.points = form.value.points.filter((p) => p.name.trim());
  else if (!form.value.points.length) form.value.points = [blank()];
});
async function save() {
  tried.value = true;
  const f = form.value;
  if (!f.code.trim() || !f.name.trim() || f.points.some((p) => !p.name.trim() || (p.kind === "NUMBER" && p.min == null && p.max == null))) { error.value = "Completa los campos marcados. Una medida necesita un mínimo, un máximo o los dos."; return; }
  if (f.external && f.scope === "SOME" && !f.sampleSize) { error.value = "Indica cuántas unidades tiene la muestra."; return; }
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
.qc-options { display: grid; gap: 0.6rem; }
.qc-options.two { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.qc-options label { display: flex; align-items: flex-start; gap: 0.7rem; padding: 0.7rem 0.85rem; border: 1px solid var(--p-content-border-color); border-radius: 10px; cursor: pointer; }
.qc-options label.on { border-color: var(--p-primary-color); background: var(--p-primary-50); }
.qc-options span { display: grid; gap: 0.15rem; }
.qc-options small, .qc-note { color: var(--p-text-muted-color); line-height: 1.4; }
.qc-after { margin-top: 1.1rem; }
.qc-note { margin: 0 0 0.9rem; }
.muted { color: var(--p-text-muted-color); }
@media (max-width: 640px) { .qc-grid, .qc-options.two { grid-template-columns: minmax(0, 1fr); } .qc-points li { grid-template-columns: minmax(0, 1fr) auto; } .qc-points .name { grid-column: 1 / -1; } }
</style>
