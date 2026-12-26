<template>
  <section class="ma">
    <header><b>{{ control.name }}</b><small>{{ required ? "Obligatorias para poder validar." : "Opcionales: déjalas en blanco si basta con el acta." }}</small></header>
    <div class="ma-scroll"><table>
      <thead><tr><th scope="col">Unidad</th><th v-for="p in points" :key="p.position" scope="col">{{ p.name }}<small>{{ limits(p) }}</small></th></tr></thead>
      <tbody><tr v-for="u in units" :key="u?.id ?? 0"><th scope="row">{{ u ? unitName(u) : "Toda la orden" }}</th><td v-for="p in points" :key="p.position"><MedidaEnsayo :id="`ma-${control.id}-${u?.id ?? 0}-${p.position}`" v-model="values[u?.id ?? 0][p.position]" :point="p" :tried="tried" compact /></td></tr></tbody>
    </table></div>
    <div v-if="control.instruments.length" class="ma-tools"><FloatLabel v-for="(i, n) in control.instruments" :key="i.name" variant="on"><InputText :id="`ma-t-${control.id}-${n}`" v-model="tools[i.name]" maxlength="145" fluid :invalid="tried && i.required && !tools[i.name]?.trim()" /><label :for="`ma-t-${control.id}-${n}`">{{ i.name }}, identificación{{ required && i.required ? " *" : "" }}</label></FloatLabel></div>
  </section>
</template>

<script setup lang="ts">
import { computed } from "vue";
import FloatLabel from "primevue/floatlabel";
import InputText from "primevue/inputtext";
import { limits, unitName, type OrderControl, type Unit } from "@/services/Calidad/qualityControlsApi";
import { measurable, type Measures } from "@/services/Calidad/inspectionReports";
import MedidaEnsayo from "./Pn_MedidaEnsayo.vue";

/** Mediciones que el inspector dejó en su acta, unidad a unidad. En blanco no significa cero ni conforme. */
const props = defineProps<{ control: OrderControl; units: (Unit | null)[]; required: boolean; tried: boolean }>();
/** Por unidad; 0 es la orden entera. */
const values = defineModel<Record<number, Measures>>("values", { required: true });
const tools = defineModel<Record<string, string>>("tools", { required: true });
const points = computed(() => measurable(props.control));
</script>

<style scoped>
.ma { display: grid; gap: 0.7rem; min-width: 0; }
.ma small { display: block; color: var(--p-text-muted-color); font-weight: 400; }
.ma-scroll { overflow-x: auto; border: 1px solid var(--p-content-border-color); border-radius: 10px; }
.ma table { width: 100%; border-collapse: collapse; }
.ma th, .ma td { padding: 0.55rem 0.75rem; text-align: left; vertical-align: top; }
.ma tbody tr { border-top: 1px solid var(--p-content-border-color); }
.ma tbody th { white-space: nowrap; }
.ma-tools { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 14rem), 1fr)); gap: 0.8rem; }
</style>
