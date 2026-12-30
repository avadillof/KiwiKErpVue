<template>
  <div class="le">
    <div v-for="(r, i) in items" :key="i" class="le-row" :class="{ timed: moments }">
      <FloatLabel variant="on"><InputText :id="`${id}-${i}`" v-model="r.name" maxlength="120" fluid :invalid="tried && !r.name.trim()" /><label :for="`${id}-${i}`">{{ label }} *</label></FloatLabel>
      <Select v-if="moments" v-model="r.moment" :options="MOMENT" optionLabel="label" optionValue="value" placeholder="Cuándo *" fluid :aria-label="`Cuándo se pide ${r.name || label.toLowerCase()}`" :invalid="tried && !r.moment" />
      <label class="le-need"><ToggleSwitch v-model="r.required" /> {{ r.required ? "Obligatorio" : "Opcional" }}</label>
      <Button type="button" icon="pi pi-trash" text rounded severity="secondary" :aria-label="`Quitar ${r.name || label.toLowerCase()}`" @click="items.splice(i, 1)" />
    </div>
    <div class="le-add"><Button type="button" :label="add" icon="pi pi-plus" size="small" text :disabled="items.length >= 10" @click="items.push({ name: '', required: true, moment: null })" /><Button v-for="s in left" :key="s" type="button" :label="s" size="small" outlined severity="secondary" @click="items.push({ name: s, required: true, moment: null })" /></div>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import Button from "primevue/button";
import FloatLabel from "primevue/floatlabel";
import InputText from "primevue/inputtext";
import Select from "primevue/select";
import ToggleSwitch from "primevue/toggleswitch";
import type { Requirement } from "@/services/Calidad/qualityControlsApi";
import { MOMENT } from "@/services/Calidad/testMoments";

/** Instrumentos o evidencias que pide un ensayo, cada uno con su nombre. */
const props = defineProps<{ id: string; label: string; add: string; suggestions?: string[]; tried: boolean; /** El ensayo va por momentos: cada cosa dice en cuál se pide. */ moments?: boolean }>();
const items = defineModel<Requirement[]>({ required: true });
const left = computed(() => (props.suggestions ?? []).filter((s) => !items.value.some((r) => r.name.trim().toLowerCase() === s.toLowerCase())));
</script>

<style scoped>
.le { display: grid; gap: 0.8rem; }
.le-row { display: grid; grid-template-columns: minmax(0, 1fr) 9rem auto; align-items: center; gap: 0.75rem; }
.le-row.timed { grid-template-columns: minmax(0, 1fr) 10rem 9rem auto; }
.le-need { display: flex; align-items: center; gap: 0.6rem; }
.le-add { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; }
@media (max-width: 640px) { .le-row, .le-row.timed { grid-template-columns: minmax(0, 1fr) auto; } .le-row > :first-child { grid-column: 1 / -1; } }
</style>
