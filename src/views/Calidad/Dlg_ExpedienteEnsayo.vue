<template>
  <Dialog v-model:visible="visible" modal class="kiwik-dialog" :header="control ? control.name : 'Ensayo'" :style="{ width: 'min(880px, 96vw)' }" :draggable="false">
    <div v-if="control && row && cell" class="ex">
      <header class="ex-hero" :class="CELL[cell.status].severity">
        <span class="ex-mark"><i :class="CELL[cell.status].icon" aria-hidden="true"></i></span>
        <span class="ex-verdict"><strong>{{ CELL[cell.status].label }}</strong><span><b>{{ rowName(row) }}</b>{{ cell.whole && row.number != null ? ", ensayo de toda la orden" : "" }}</span></span>
        <span class="ex-ids"><b>{{ cell.test ?? (attempts.length ? "Sin número de ensayo" : "Sin ensayar") }}</b><Tag :value="ORIGIN[origin].one" :icon="ORIGIN[origin].icon" severity="secondary" /></span>
      </header>
      <Message v-if="cell.note" severity="warn" :closable="false">{{ cell.note }}.</Message>
      <Message v-if="incident" severity="error" :closable="false" icon="pi pi-exclamation-triangle">No conformidad {{ incident.code }}, {{ incident.status === "OPEN" ? "pendiente de decidir" : "cerrada" }}.</Message>
      <section v-if="attempts.length"><h4>{{ attempts.length === 1 ? "Cómo ha ido" : `${attempts.length} intentos, del último al primero` }}</h4><ol><li v-for="r in attempts" :key="r.id"><IntentoEnsayo :result="r" :solo="attempts.length === 1" :control="control" :units="order!.units" @see="see" /></li></ol></section>
      <dl class="ex-facts"><div v-for="f in facts" :key="f.name"><dt><i :class="f.icon" aria-hidden="true"></i> {{ f.name }}</dt><dd>{{ f.value }}<small v-if="f.note">{{ f.note }}</small></dd></div></dl>
      <section v-if="control.method" class="ex-method"><h4><i class="pi pi-book" aria-hidden="true"></i> Cómo se hace</h4><p>{{ control.method }}</p></section>
      <section v-if="!attempts.length"><h4>Qué se pide</h4><ul class="ex-asks"><li v-for="p in control.points" :key="p.position"><b>{{ p.name }}</b> {{ limits(p) }}{{ when(p.moment) }}</li><li v-for="i in control.instruments" :key="`i-${i.name}-${i.moment}`"><b>{{ i.name }}</b> {{ i.required ? "Instrumento obligatorio" : "Instrumento opcional" }}{{ when(i.moment) }}</li><li v-for="e in control.evidences" :key="`e-${e.name}-${e.moment}`"><b>{{ e.name }}</b> {{ e.required ? "Evidencia obligatoria" : "Evidencia opcional" }}{{ when(e.moment) }}</li><li v-for="k in control.conditions ?? []" :key="`k-${k.position}`">{{ conditionText(k, control.points) }}</li></ul></section>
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
import { conditionText, momentLabel } from "@/services/Calidad/testMoments";
import { ORIGIN, type Origin } from "@/services/Calidad/origins";
import IntentoEnsayo from "./Pn_IntentoEnsayo.vue";

/** Expediente de un ensayo en una unidad, con todos sus intentos. Solo consulta: anotar, validar y decidir se hace en el control. */
const props = defineProps<{ matrix: TestMatrix | undefined; /** Puede anotar, validar o decidir. */ canAct: boolean }>();
const emit = defineEmits<{ act: [controlId: number, unitId: number | null] }>();
const when = (m?: string | null) => (m ? `. ${momentLabel(m)}` : "");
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
const origin = computed<Origin>(() => (control.value?.external ? "inspector" : "internal"));
type Fact = { name: string; value: string | null; note?: string | null; icon: string };
const facts = computed(() => {
  const c = control.value!, o = order.value!;
  return ([
    { name: "Artículo", value: o.productCode, note: o.product, icon: "pi pi-box" },
    { name: "Orden", value: o.order, note: c.workOrder, icon: "pi pi-file" },
    { name: "Fase", value: c.phase, icon: "pi pi-directions" },
    { name: "Lo hace", value: c.external ? c.body || "Organismo sin elegir" : "La fábrica", icon: ORIGIN[origin.value].icon },
    { name: "Mientras se espera", value: c.external ? named(MODE, c.mode) : null, icon: "pi pi-pause-circle" },
    { name: "Lo da por bueno", value: c.byQuality ? "Calidad" : null, icon: "pi pi-verified" },
  ] as Fact[]).filter((f) => f.value);
});
function show(control: number, unit: number) { controlId.value = control; unitId.value = unit; visible.value = true; }
function act() { visible.value = false; emit("act", controlId.value!, control.value?.perUnit && unitId.value! > 0 ? unitId.value! : null); }
async function see(id: number) { try { await openEvidence(id); } catch (e) { toast.add({ severity: "error", summary: "No se ha podido abrir", detail: qualityMessage(e), life: 6000 }); } }
defineExpose({ show });
</script>

<style scoped>
.ex { display: grid; gap: 1.1rem; }
.ex section { display: grid; gap: 0.7rem; min-width: 0; }
.ex small { color: var(--p-text-muted-color); }
.ex h4 { margin: 0; font-size: 1rem; }
.ex-hero { --tone: var(--p-surface-700); --wash: var(--p-surface-100); display: flex; flex-wrap: wrap; align-items: center; gap: 0.75rem 1rem; padding: 1rem 1.15rem; border-radius: 12px; background: var(--wash); }
.ex-hero.success { --tone: var(--p-green-700); --wash: var(--p-green-50); }
.ex-hero.danger { --tone: var(--p-red-700); --wash: var(--p-red-50); }
.ex-hero.warn { --tone: var(--p-orange-700); --wash: var(--p-orange-50); }
.ex-hero.info { --tone: var(--p-blue-700); --wash: var(--p-blue-50); }
.ex-mark { display: grid; place-items: center; width: 52px; height: 52px; flex: 0 0 52px; border-radius: 50%; color: #fff; background: var(--tone); }
.ex-mark i { font-size: 1.4rem; }
.ex-verdict { display: grid; flex: 1 1 14rem; min-width: 0; overflow-wrap: anywhere; }
.ex-verdict strong { color: var(--tone); font-size: 1.4rem; line-height: 1.25; }
.ex-ids { display: grid; justify-items: end; gap: 0.35rem; }
.ex-facts { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.6rem; margin: 0; }
.ex-facts > div { min-width: 0; padding: 0.65rem 0.85rem; border: 1px solid var(--p-content-border-color); border-radius: 10px; }
.ex-facts i { margin-right: 0.2rem; color: var(--p-primary-700); }
.ex-facts dt { color: var(--p-text-muted-color); font-size: 0.85rem; }
.ex-facts dd { margin: 0.2rem 0 0; font-weight: 600; overflow-wrap: anywhere; }
.ex-facts dd small { display: block; font-weight: 400; }
.ex section.ex-method { gap: 0.3rem; padding: 0.8rem 1rem; border-left: 3px solid var(--p-primary-color); border-radius: 0 10px 10px 0; background: var(--p-primary-50); }
.ex-method h4 i { color: var(--p-primary-700); }
.ex-method p { max-width: 80ch; margin: 0; line-height: 1.5; }
.ex ol { margin: 0; padding: 0; border: 1px solid var(--p-content-border-color); border-radius: 12px; list-style: none; }
.ex ol li { padding: 1rem 1.1rem; }
.ex ol li + li { border-top: 1px solid var(--p-content-border-color); }
.ex-asks { display: grid; gap: 0.35rem; margin: 0; padding-left: 1.1rem; }
@media (max-width: 560px) { .ex-ids { justify-items: start; } .ex-facts { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
</style>
