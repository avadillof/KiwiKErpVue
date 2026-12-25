<template>
  <div class="me" :class="{ compact }">
    <InputGroup v-if="point.kind === 'NUMBER'"><InputNumber v-model="value.number" :inputId="id" :maxFractionDigits="6" locale="es-ES" :aria-label="compact ? point.name : undefined" :invalid="tried && value.number == null" /><InputGroupAddon v-if="point.unit">{{ point.unit }}</InputGroupAddon></InputGroup>
    <SelectButton v-if="point.kind === 'CHECK' || judged(point)" v-model="value.check" :options="verdict ? VERDICT : YESNO" optionLabel="label" optionValue="value" :aria-label="`${point.name}: si cumple`" :invalid="tried && value.check == null" />
    <InputText v-if="point.kind === 'TEXT'" :id="id" v-model="value.text" maxlength="500" fluid :aria-label="compact ? point.name : undefined" :invalid="tried && !value.text?.trim()" />
  </div>
</template>

<script setup lang="ts">
import InputGroup from "primevue/inputgroup";
import InputGroupAddon from "primevue/inputgroupaddon";
import InputNumber from "primevue/inputnumber";
import InputText from "primevue/inputtext";
import SelectButton from "primevue/selectbutton";
import { judged, type Measure, type Point } from "@/services/Calidad/qualityControlsApi";

/** Lo que se anota de una comprobación. Una medida sin tolerancia pide además si cumple. */
defineProps<{ id: string; point: Point; tried: boolean; /** Dentro de una tabla. */ compact?: boolean; /** Resultado de un acta: conforme o no. */ verdict?: boolean }>();
const value = defineModel<Measure>({ required: true });
const VERDICT = [{ value: true, label: "Conforme" }, { value: false, label: "No conforme" }];
const YESNO = [{ value: true, label: "Cumple" }, { value: false, label: "No cumple" }];
</script>

<style scoped>
.me { display: grid; gap: 0.5rem; min-width: 0; }
.me :deep(.p-selectbutton) { justify-self: start; white-space: nowrap; }
.me :deep(.p-inputnumber), .me :deep(.p-inputnumber-input) { width: 100%; min-width: 0; }
.me :deep(.p-inputgroupaddon) { white-space: nowrap; }
.me.compact { min-width: 10rem; }
</style>
