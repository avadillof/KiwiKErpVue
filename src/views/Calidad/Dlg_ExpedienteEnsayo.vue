<template>
  <Dialog v-model:visible="visible" modal class="kiwik-dialog" :header="control ? control.name : 'Ensayo'" :style="{ width: 'min(880px, 96vw)' }" :draggable="false">
    <div v-if="control && row && cell" class="ex">
      <header><span class="ex-name"><b>{{ cell.test ?? (attempts.length ? "Sin número de ensayo" : "Sin ensayar") }}</b><small>{{ rowName(row) }}{{ cell.whole && row.number != null ? ", ensayo de toda la orden" : "" }}</small></span><Tag :value="CELL[cell.status].label" :severity="CELL[cell.status].severity" :icon="CELL[cell.status].icon" /></header>
      <Message v-if="cell.note" severity="warn" :closable="false">{{ cell.note }}.</Message>
      <Message v-if="incident" severity="error" :closable="false" icon="pi pi-exclamation-triangle">No conformidad {{ incident.code }}, {{ incident.status === "OPEN" ? "pendiente de decidir" : "cerrada" }}.</Message>
      <dl><div v-for="[name, value] in facts" :key="name"><dt>{{ name }}</dt><dd>{{ value }}</dd></div></dl>
      <section v-if="!attempts.length"><h4>Qué se pide</h4><ul class="ex-asks"><li v-for="p in control.points" :key="p.position"><b>{{ p.name }}</b> {{ limits(p) }}</li><li v-for="i in control.instruments" :key="`i-${i.name}`"><b>{{ i.name }}</b> {{ i.required ? "Instrumento obligatorio" : "Instrumento opcional" }}</li><li v-for="e in control.evidences" :key="`e-${e.name}`"><b>{{ e.name }}</b> {{ e.required ? "Evidencia obligatoria" : "Evidencia opcional" }}</li></ul></section>
      <section v-else><h4>{{ attempts.length === 1 ? "Resultado" : `${attempts.length} intentos, del último al primero` }}</h4><ol><li v-for="r in attempts" :key="r.id"><IntentoEnsayo :result="r" :control="control" :units="order!.units" @see="see" /></li></ol></section>
    </div>
    <template #footer><div class="dialog-footer"><div class="kiwik-separator"></div><div><Button label="Cerrar" severity="secondary" text @click="visible = false" /><Button v-if="canAct" label="Ir al control" icon="pi pi-list-check" @click="act" /></div></div></template>
  </Dialog>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import Button from "primevue/button";
import Dialog from "primevue/dialog";
import Message from "primevue/message";
import Tag from "primevue/tag";
import { useToast } from "primevue/usetoast";
import { openEvidence } from "@/services/Calidad/openEvidence";
import { CELL, limits, MODE, named, qualityMessage, rowName, type OrderControls, type TestMatrix } from "@/services/Calidad/qualityControlsApi";

import IntentoEnsayo from "./Pn_IntentoEnsayo.vue";

/** Expediente de un ensayo en una unidad, con todos sus intentos. Solo consulta: anotar, validar y decidir se hace en el control. */
const props = defineProps<{ matrix: TestMatrix | undefined; /** Puede anotar, validar o decidir. */ canAct: boolean }>();
const emit = defineEmits<{ act: [controlId: number, unitId: number | null] }>();
const toast = useToast();
const visible = ref(false);
const controlId = ref<number>();
const unitId = ref<number>();
const order = computed<OrderControls | undefined>(() => props.matrix?.order);
const control = computed(() => order.value?.controls.find((c) => c.id === controlId.value));
const row = computed(() => props.matrix?.rows.find((r) => r.id === unitId.value));
const cell = computed(() => row.value?.cells.find((c) => c.controlId === controlId.value));
const key = computed(() => (control.value?.perUnit ? unitId.value : null));
const attempts = computed(() => control.value?.results.filter((r) => r.unitId === key.value) ?? []);
const incident = computed(() => control.value?.incidents.find((i) => i.unitId === key.value));
const facts = computed(() => {
  const c = control.value!, o = order.value!;
  return ([["Orden", `${o.order}, ${c.workOrder}`], ["Fase", c.phase], ["Artículo", `${o.productCode} ${o.product ?? ""}`], ["Lo hace", c.external ? `Organismo externo${c.body ? `, ${c.body}` : ""}` : "La fábrica"], ["Mientras se espera", c.external ? named(MODE, c.mode) : null], ["Lo da por bueno", c.byQuality ? "Calidad" : null], ["Método", c.method]] as [string, string | null][]).filter(([, v]) => v);
});
function show(control: number, unit: number) { controlId.value = control; unitId.value = unit; visible.value = true; }
function act() { visible.value = false; emit("act", controlId.value!, control.value?.perUnit && unitId.value! > 0 ? unitId.value! : null); }
async function see(id: number) { try { await openEvidence(id); } catch (e) { toast.add({ severity: "error", summary: "No se ha podido abrir", detail: qualityMessage(e), life: 6000 }); } }
defineExpose({ show });
</script>

<style scoped>
.ex, .ex section { display: grid; gap: 0.9rem; }
.ex small { color: var(--p-text-muted-color); }
.ex header { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.6rem; }
.ex-name { display: grid; }
.ex header b { font-size: 1.15rem; }
.ex h4 { margin: 0; }
.ex dl { display: grid; grid-template-columns: repeat(auto-fit, minmax(13rem, 1fr)); gap: 0.6rem 1.4rem; margin: 0; }
.ex dt { color: var(--p-text-muted-color); font-size: 0.85rem; }
.ex dd { margin: 0; font-weight: 600; overflow-wrap: anywhere; }
.ex ol { margin: 0; padding: 0; border: 1px solid var(--p-content-border-color); border-radius: 10px; list-style: none; }
.ex ol li { padding: 0.8rem 1rem; }
.ex ol li + li { border-top: 1px solid var(--p-content-border-color); }
.ex-asks { display: grid; gap: 0.35rem; margin: 0; padding-left: 1.1rem; }
</style>
