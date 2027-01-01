<template>
  <div class="qc">
    <Fieldset v-if="choose" legend="Quién lo hace">
      <SelectButton v-model="form.external" :options="MAKER" optionLabel="label" optionValue="value" :allowEmpty="false" aria-label="Quién lo hace" />
    </Fieldset>
    <template v-if="form.external">
      <Fieldset legend="Mientras se espera">
        <div class="qc-options" role="radiogroup" aria-label="Qué pasa mientras se espera"><label v-for="m in MODE" :key="m.value" :for="`qc-m-${m.value}`" :class="{ on: form.mode === m.value }"><RadioButton v-model="form.mode" :inputId="`qc-m-${m.value}`" name="qc-mode" :value="m.value" /><span><b>{{ m.label }}</b><small>{{ m.help }}</small></span></label></div>
      </Fieldset>
      <Fieldset legend="Cómo se registra">
        <div class="qc-options two" role="radiogroup" aria-label="Cómo se registra el resultado"><label v-for="m in RECORD" :key="m.value" :for="`qc-r-${m.value}`" :class="{ on: form.recordMode === m.value }"><RadioButton v-model="form.recordMode" :inputId="`qc-r-${m.value}`" name="qc-record" :value="m.value" /><span><b>{{ m.label }}</b><small>{{ m.help }}</small></span></label></div>
        <label class="qc-check qc-after"><ToggleSwitch v-model="form.byQuality" /> Calidad tiene que validar el acta</label>
      </Fieldset>
      <Fieldset legend="Dónde y qué se inspecciona">
        <div class="qc-options two" role="radiogroup" aria-label="Dónde se inspecciona"><label v-for="p in PLACE" :key="p.value" :for="`qc-p-${p.value}`" :class="{ on: form.place === p.value }"><RadioButton v-model="form.place" :inputId="`qc-p-${p.value}`" name="qc-place" :value="p.value" /><span><b>{{ p.label }}</b><small>{{ p.help }}</small></span></label></div>
        <div class="qc-grid qc-after">
          <FloatLabel variant="on"><Select v-model="form.scope" inputId="qc-scope" :options="SCOPE" optionLabel="label" optionValue="value" fluid /><label for="qc-scope">Se inspecciona *</label></FloatLabel>
          <FloatLabel v-if="form.scope === 'SOME'" variant="on"><InputNumber v-model="form.sampleSize" inputId="qc-sample" :min="1" :max="500" fluid :invalid="tried && !form.sampleSize" /><label for="qc-sample">Unidades de la muestra *</label></FloatLabel>
        </div>
      </Fieldset>
    </template>
    <Fieldset v-else legend="Cómo se registra">
      <div class="qc-grid">
        <FloatLabel variant="on"><Select v-model="form.perUnit" inputId="qc-unit" :options="EACH" optionLabel="label" optionValue="value" fluid /><label for="qc-unit">Un resultado por *</label></FloatLabel>
        <FloatLabel variant="on"><Select v-model="form.byQuality" inputId="qc-by" :options="WHO" optionLabel="label" optionValue="value" fluid /><label for="qc-by">Lo da por bueno *</label></FloatLabel>
        <div class="wide qc-stage">
          <FloatLabel variant="on"><Select v-model="form.stage" :inputId="`${uid}-stage`" :options="STAGE" optionLabel="label" optionValue="value" fluid /><label :for="`${uid}-stage`">Cuándo es obligatorio *</label></FloatLabel>
          <small>{{ STAGE.find((s) => s.value === form.stage)?.help }}</small>
          <label v-if="form.stage === 'BEFORE' && form.perUnit" class="qc-check" :for="`${uid}-partial`"><ToggleSwitch v-model="form.partialStart" :inputId="`${uid}-partial`" /><span>Empezar con las unidades que ya lo hayan superado<small>Las demás esperan y se controlan después, sin parar la fase.</small></span></label>
        </div>
        <label class="qc-check wide" :for="`${uid}-moments`"><ToggleSwitch :modelValue="timed" :inputId="`${uid}-moments`" @update:modelValue="setMoments(form, $event)" /><span>Se anota en varios momentos<small>Al empezar, durante y al terminar el propio ensayo. Cada uno se guarda aparte, con su hora y quién lo anota.</small></span></label>
        <label v-if="!form.instruments.length && !timed" class="qc-check"><ToggleSwitch v-model="form.needsInstrument" /> Exige indicar el instrumento de medida</label>
        <label v-if="!form.evidences.length && !timed" class="qc-check"><ToggleSwitch v-model="form.needsFile" /> Exige adjuntar una evidencia</label>
      </div>
    </Fieldset>
    <Fieldset :legend="form.external ? 'Mediciones del acta' : 'Qué se comprueba'">
      <p v-if="form.external" class="qc-note">{{ form.recordMode === "MEASURES" ? "Las que hay que pasar del acta para poder validarla." : "Opcionales: se pueden dejar en blanco. Añádelas solo si alguna vez quieres guardar aquí algún valor." }}</p>
      <ol v-if="form.points.length" class="qc-points">
        <li v-for="(p, i) in form.points" :key="i" :class="{ timed }">
          <FloatLabel variant="on" class="name"><InputText :id="`${uid}-n${i}`" v-model="p.name" :maxlength="120" fluid :invalid="tried && !p.name.trim()" /><label :for="`${uid}-n${i}`">Qué *</label></FloatLabel>
          <FloatLabel variant="on"><Select v-model="p.kind" :inputId="`${uid}-k${i}`" :options="POINT_KINDS" optionLabel="label" optionValue="value" fluid /><label :for="`${uid}-k${i}`">Cómo se anota *</label></FloatLabel>
          <FloatLabel v-if="timed" variant="on"><Select v-model="p.moment" :inputId="`${uid}-w${i}`" :options="MOMENT" optionLabel="label" optionValue="value" fluid :invalid="tried && !p.moment" /><label :for="`${uid}-w${i}`">Cuándo *</label></FloatLabel>
          <Button type="button" icon="pi pi-trash" text rounded severity="secondary" :aria-label="`Quitar ${p.name || 'esta comprobación'}`" :disabled="!form.external && form.points.length === 1" @click="removePoint(form, i)" />
          <div v-if="p.kind === 'NUMBER'" class="limits">
            <FloatLabel variant="on"><InputNumber v-model="p.target" :inputId="`${uid}-t${i}`" :maxFractionDigits="6" locale="es-ES" fluid /><label :for="`${uid}-t${i}`">Cota prevista</label></FloatLabel>
            <FloatLabel variant="on"><InputNumber v-model="p.min" :inputId="`${uid}-a${i}`" :maxFractionDigits="6" locale="es-ES" fluid /><label :for="`${uid}-a${i}`">Mínimo</label></FloatLabel>
            <FloatLabel variant="on"><InputNumber v-model="p.max" :inputId="`${uid}-b${i}`" :maxFractionDigits="6" locale="es-ES" fluid /><label :for="`${uid}-b${i}`">Máximo</label></FloatLabel>
            <FloatLabel variant="on"><InputText :id="`${uid}-u${i}`" v-model="p.unit" :maxlength="20" fluid /><label :for="`${uid}-u${i}`">Unidad (bar, min…)</label></FloatLabel>
            <small v-if="judged(p)" class="qc-judged"><i class="pi pi-info-circle" aria-hidden="true"></i> Sin mínimo ni máximo no hay tolerancia: quien ensaya tendrá que indicar si cumple.</small>
          </div>
        </li>
      </ol>
      <Button type="button" label="Añadir comprobación" icon="pi pi-plus" size="small" text @click="form.points.push(blank())" />
    </Fieldset>
    <Fieldset legend="Instrumentos y evidencias">
      <div class="qc-needs">
        <section><h4>Instrumentos</h4><p class="qc-note">Al ensayar se anota cuál se ha usado: su número o identificación.</p><ListaExigencias :id="`${uid}-i`" v-model="form.instruments" :moments="timed" label="Instrumento" add="Añadir instrumento" :tried="tried" /></section>
        <section><h4>Evidencias</h4><p class="qc-note">Cada una necesita su propio archivo. Sin las obligatorias, el ensayo no se puede dar por bueno.{{ form.external ? " El acta ya cuenta: no hace falta pedirla aquí." : "" }}</p><ListaExigencias :id="`${uid}-e`" v-model="form.evidences" :moments="timed" label="Evidencia" add="Añadir evidencia" :suggestions="form.external ? ['Foto de la inspección', 'Hoja de asistencia'] : ['Foto de inicio', 'Foto de fin']" :tried="tried" /></section>
      </div>
    </Fieldset>
    <Fieldset v-if="timed" legend="Condiciones entre lecturas">
      <p class="qc-note">Se comprueban solas al terminar. Si la caída pasa del máximo, el ensayo no es conforme. Antes del tiempo mínimo no se puede anotar el final.</p>
      <div v-for="(k, i) in form.conditions" :key="i" class="qc-condition">
        <template v-if="k.kind === 'DROP'">
          <FloatLabel variant="on"><Select v-model="k.from" :inputId="`${uid}-cf${i}`" :options="measures" optionLabel="name" optionValue="position" fluid :invalid="tried && !k.from" /><label :for="`${uid}-cf${i}`">Caída desde *</label></FloatLabel>
          <FloatLabel variant="on"><Select v-model="k.to" :inputId="`${uid}-ct${i}`" :options="measures" optionLabel="name" optionValue="position" fluid :invalid="tried && !k.to" /><label :for="`${uid}-ct${i}`">Hasta *</label></FloatLabel>
          <FloatLabel variant="on"><InputNumber v-model="k.limit" :inputId="`${uid}-cl${i}`" :min="0" :maxFractionDigits="6" :suffix="unitOf(k.from)" locale="es-ES" fluid :invalid="tried && k.limit == null" /><label :for="`${uid}-cl${i}`">Caída máxima *</label></FloatLabel>
        </template>
        <FloatLabel v-else variant="on" class="alone"><InputNumber v-model="k.limit" :inputId="`${uid}-cw${i}`" :min="0" :max="10080" :maxFractionDigits="2" suffix=" min" locale="es-ES" fluid :invalid="tried && !k.limit" /><label :for="`${uid}-cw${i}`">Tiempo mínimo entre el inicio y el final *</label></FloatLabel>
        <Button type="button" icon="pi pi-trash" text rounded severity="secondary" aria-label="Quitar esta condición" @click="form.conditions.splice(i, 1)" />
      </div>
      <Button type="button" label="Añadir caída máxima" icon="pi pi-plus" size="small" text :disabled="measures.length < 2" @click="form.conditions.push({ kind: 'DROP', from: null, to: null, limit: null })" />
      <Button v-if="!form.conditions.some((k) => k.kind === 'WAIT')" type="button" label="Añadir tiempo mínimo" icon="pi pi-clock" size="small" text @click="form.conditions.push({ kind: 'WAIT', from: null, to: null, limit: null })" />
    </Fieldset>
    <Fieldset legend="Método">
      <div class="qc-grid">
        <FloatLabel variant="on" class="wide"><InputText :id="`${uid}-method`" v-model="form.method" :maxlength="255" fluid /><label :for="`${uid}-method`">Método, norma o procedimiento</label></FloatLabel>
        <FloatLabel variant="on" class="wide"><Textarea :id="`${uid}-ins`" v-model="form.instructions" :maxlength="2000" rows="2" autoResize fluid /><label :for="`${uid}-ins`">{{ form.external ? "Qué hay que preparar para la inspección" : "Cómo se hace, para quien lo ejecuta" }}</label></FloatLabel>
        <FloatLabel v-if="form.external" variant="on" class="wide"><InputText :id="`${uid}-body`" v-model="form.body" :maxlength="160" fluid /><label :for="`${uid}-body`">Organismo o laboratorio habitual</label></FloatLabel>
      </div>
    </Fieldset>
  </div>
</template>

<script setup lang="ts">
import { computed, useId, watch } from "vue";
import Button from "primevue/button";
import Fieldset from "primevue/fieldset";
import FloatLabel from "primevue/floatlabel";
import InputNumber from "primevue/inputnumber";
import InputText from "primevue/inputtext";
import RadioButton from "primevue/radiobutton";
import Select from "primevue/select";
import SelectButton from "primevue/selectbutton";
import Textarea from "primevue/textarea";
import ToggleSwitch from "primevue/toggleswitch";
import { judged, MODE, PLACE, POINT_KINDS, RECORD, SCOPE, STAGE, type Point, type TestConfig } from "@/services/Calidad/qualityControlsApi";
import { byMoments, MOMENT, removePoint, setMoments } from "@/services/Calidad/testMoments";
import ListaExigencias from "./Pn_ListaExigencias.vue";

/** Configuración de un ensayo: qué se mide, con qué límites, con qué instrumentos y evidencias, y quién lo da por bueno. La usan el catálogo y cada fase con configuración propia. */
defineProps<{ tried: boolean; /** Dejar elegir si lo hace la fábrica o un organismo externo. */ choose?: boolean }>();
const form = defineModel<TestConfig>({ required: true });
const uid = `qc${useId()}`;
const MAKER = [{ value: false, label: "La fábrica" }, { value: true, label: "Un organismo externo" }];
const EACH = [{ value: true, label: "Cada unidad" }, { value: false, label: "Toda la orden de trabajo" }];
const WHO = [{ value: false, label: "El operario, si cumple" }, { value: true, label: "Calidad, después del operario" }];
const blank = (): Point => ({ name: "", kind: "NUMBER", unit: null, min: null, max: null, target: null, moment: null });
const timed = computed(() => !form.value.external && byMoments(form.value));
const measures = computed(() => form.value.points.map((p, i) => ({ position: i + 1, name: p.name.trim() || `Medida ${i + 1}`, kind: p.kind })).filter((p) => p.kind === "NUMBER"));
const unitOf = (position: number | null) => { const unit = position ? form.value.points[position - 1]?.unit?.trim() : ""; return unit ? ` ${unit}` : undefined; };
// El de un organismo externo se registra con su acta: no tiene momentos.
watch(() => form.value.external, (external) => { if (external && byMoments(form.value)) setMoments(form.value, false); });
</script>

<style scoped>
.qc { display: grid; gap: 1rem; }
.qc-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1rem; }
.wide { grid-column: 1 / -1; }
.qc-check { display: flex; align-items: center; gap: 0.6rem; }
.qc-points { display: grid; gap: 1rem; margin: 0 0 0.5rem; padding: 0; list-style: none; }
.qc-points li { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 15rem) auto; align-items: center; gap: 0.75rem; }
.qc-points li.timed { grid-template-columns: minmax(0, 1fr) minmax(0, 11rem) minmax(0, 10rem) auto; }
.qc-check span { display: grid; }
.qc-stage { display: grid; gap: 0.45rem; }
.qc-stage > small { color: var(--p-text-muted-color); }
.qc-stage .qc-check { margin-top: 0.4rem; }
.qc-check small { color: var(--p-text-muted-color); }
.qc-condition { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)) auto; align-items: center; gap: 0.75rem; margin-bottom: 0.9rem; }
.qc-condition .alone { grid-column: span 3; }
.qc-points li + li { padding-top: 1rem; border-top: 1px solid var(--p-content-border-color); }
.limits { display: grid; grid-column: 1 / -1; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 0.75rem; }
.qc-judged { grid-column: 1 / -1; color: var(--p-text-muted-color); }
.qc-options { display: grid; gap: 0.6rem; }
.qc-options.two { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.qc-options label { display: flex; align-items: flex-start; gap: 0.7rem; padding: 0.7rem 0.85rem; border: 1px solid var(--p-content-border-color); border-radius: 10px; cursor: pointer; }
.qc-options label.on { border-color: var(--p-primary-color); background: var(--p-primary-50); }
.qc-options span { display: grid; gap: 0.15rem; }
.qc-options small, .qc-note { color: var(--p-text-muted-color); line-height: 1.4; }
.qc-after { margin-top: 1.1rem; }
.qc-note { margin: 0 0 0.9rem; }
.qc-needs { display: grid; gap: 1.4rem; }
.qc-needs h4 { margin: 0 0 0.2rem; font-size: 0.98rem; }
.muted { color: var(--p-text-muted-color); }
@media (max-width: 640px) { .limits { grid-template-columns: repeat(2, minmax(0, 1fr)); } .qc-grid, .qc-options.two { grid-template-columns: minmax(0, 1fr); } .qc-points li, .qc-points li.timed { grid-template-columns: minmax(0, 1fr) auto; } .qc-condition { grid-template-columns: minmax(0, 1fr) auto; } .qc-condition .p-floatlabel { grid-column: 1; } .qc-condition .alone { grid-column: 1; } .qc-points .name { grid-column: 1 / -1; } }
</style>
