<template>
  <Dialog v-model:visible="visible" modal class="kiwik-dialog" :header="`Mediciones de ${test}`" :style="{ width: 'min(860px, 96vw)' }" :draggable="false" :closable="!saving">
    <form id="md-form" class="md" novalidate @submit.prevent="save">
      <Skeleton v-if="!control && !error" height="10rem" />
      <template v-if="control"><p>Pásalas tal como están en el acta. Lo que guardes no se podrá cambiar.</p><MedicionesActa v-model:values="values" v-model:tools="tools" :control="control" :units="units" required :tried="tried" /></template>
      <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
    </form>
    <template #footer><div class="dialog-footer"><div class="kiwik-separator"></div><div><Button label="Cancelar" severity="secondary" text :disabled="saving" @click="visible = false" /><Button label="Guardar mediciones" icon="pi pi-check" type="submit" form="md-form" :disabled="!control" :loading="saving" /></div></div></template>
  </Dialog>
</template>

<script setup lang="ts">
import { ref } from "vue";
import Button from "primevue/button";
import Dialog from "primevue/dialog";
import Message from "primevue/message";
import Skeleton from "primevue/skeleton";
import { blankMeasures, listMeasures, measurable, type Measures } from "@/services/Calidad/inspectionReports";
import { judged, qualityApi, qualityMessage, type OrderControl, type OrderControls, type Unit } from "@/services/Calidad/qualityControlsApi";
import MedicionesActa from "./Pn_MedicionesActa.vue";

/** Pasa las mediciones obligatorias de un acta que se registró sin ellas. */
const emit = defineEmits<{ saved: [order: OrderControls] }>();
const visible = ref(false);
const saving = ref(false);
const tried = ref(false);
const error = ref("");
const test = ref("");
const testId = ref(0);
const control = ref<OrderControl>();
const units = ref<(Unit | null)[]>([]);
const values = ref<Record<number, Measures>>({});
const tools = ref<Record<string, string>>({});
async function open(from: { orderId: number; controlId: number; testId: number; test: string }) {
  test.value = from.test;
  testId.value = from.testId;
  control.value = undefined;
  tried.value = false;
  error.value = "";
  visible.value = true;
  try {
    const o = await qualityApi.order(from.orderId), c = o.controls.find((x) => x.id === from.controlId)!, mine = c.results.filter((r) => r.testId === from.testId && r.measuresMissing);
    units.value = mine.map((r) => o.units.find((u) => u.id === r.unitId) ?? null);
    values.value = Object.fromEntries(mine.map((r) => [r.unitId ?? 0, blankMeasures(c)]));
    tools.value = {};
    control.value = c;
  } catch (e) { error.value = qualityMessage(e); }
}
async function save() {
  tried.value = true;
  const c = control.value!;
  const lack = Object.values(values.value).some((m) => measurable(c).some((p) => { const v = m[p.position]; return p.kind === "TEXT" ? !v.text?.trim() : (p.kind === "NUMBER" && v.number == null) || ((p.kind === "CHECK" || judged(p)) && v.check == null); })) || c.instruments.some((i) => i.required && !tools.value[i.name]?.trim());
  if (lack) { error.value = "Completa los campos marcados."; return; }
  saving.value = true;
  error.value = "";
  try {
    const o = await qualityApi.measures(testId.value, { ...(c.perUnit ? { unitValues: Object.entries(values.value).map(([id, m]) => ({ unitId: Number(id), values: listMeasures(m) })) } : { values: listMeasures(values.value[0]) }), instruments: Object.entries(tools.value).filter(([, v]) => v?.trim()).map(([name, reference]) => ({ name, reference: reference.trim() })) });
    visible.value = false;
    emit("saved", o);
  } catch (e) { error.value = qualityMessage(e); } finally { saving.value = false; }
}
defineExpose({ open });
</script>

<style scoped>
.md { display: grid; gap: 1rem; }
.md p { margin: 0; color: var(--p-text-muted-color); }
</style>
