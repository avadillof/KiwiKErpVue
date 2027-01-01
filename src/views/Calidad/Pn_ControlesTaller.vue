<template>
  <section v-if="data?.controls.length" class="ct">
    <header><strong><i class="pi pi-list-check" aria-hidden="true"></i> Controles de calidad</strong></header>
    <ul><li v-for="c in data.controls" :key="c.id" :class="{ now: c.workOrderId === workOrderId }"><button type="button" :aria-label="`${c.name}, ${say(c).label}. Abrir`" @click="dialog?.show(orderId, { controlId: c.id })"><span>{{ c.name }}<small>{{ c.external ? `${c.phase}, inspección externa` : c.phase }}{{ c.stage === "BEFORE" ? ", antes de iniciar" : c.stage === "END" ? ", al finalizar" : "" }}</small></span><Tag :value="say(c).label" :severity="say(c).severity" /><i class="pi pi-angle-right" aria-hidden="true"></i></button></li></ul>
    <div class="ct-actions">
      <Button :label="mine.length && canRecord ? 'Registrar controles' : 'Ver controles'" icon="pi pi-list-check" size="small" outlined @click="dialog?.show(orderId, { workOrderId })" />
      <Button v-if="phase && quality?.canTests()" label="Matriz por serie" icon="pi pi-table" size="small" text @click="quality.matrix(phase)" />
    </div>
    <DlgControles ref="dialog" @changed="changed" />
  </section>
</template>

<script setup lang="ts">
import { computed, inject, ref, watch } from "vue";
import Button from "primevue/button";
import Tag from "primevue/tag";
import { latest, outside, passes, pending, qualityApi, type OrderControl, type OrderControls } from "@/services/Calidad/qualityControlsApi";
import { useQualityLive } from "@/services/Calidad/qualityLive";
import { PHASE_QUALITY, type QualityPhase } from "@/services/Fabricacion/phaseQuality";
import { PERM } from "@/services/Frm_Main/permissions";
import { useSecurityStore } from "@/stores/securityStore";
import DlgControles from "./Dlg_ControlesOF.vue";

/** Los controles de la orden en la ficha de una OT. Si no tiene, no se ve nada. */
const props = defineProps<{ orderId: number; workOrderId?: number; /** Para abrir la matriz de todos los ensayos. */ phase?: QualityPhase }>();
const quality = inject(PHASE_QUALITY, undefined);
const emit = defineEmits<{ changed: []; /** Cuántos controles tiene la orden. */ loaded: [count: number] }>();
const security = useSecurityStore();
const canRecord = computed(() => security.hasPermission(PERM.MANUFACTURING_EXECUTION) || security.hasPermission(PERM.QUALITY_RESOLVE));
const data = ref<OrderControls>();
const dialog = ref<InstanceType<typeof DlgControles>>();
const mine = computed(() => data.value?.controls.filter((c) => c.workOrderId === props.workOrderId && !c.external) ?? []);
let turn = 0;
async function load() {
  const now = ++turn;
  try { const d = await qualityApi.order(props.orderId); if (now === turn) data.value = d; } catch { if (now === turn) data.value = undefined; /* la ficha sigue sirviendo sin este apartado */ }
  if (now === turn) emit("loaded", data.value?.controls.length ?? 0);
}
const changed = () => emit("changed");
useQualityLive(() => void load());
function say(c: OrderControl) {
  const all = c.perUnit ? data.value!.units.filter((u) => !u.scrapped).map((u) => u.id) : [null];
  const count = (test: (id: number | null) => boolean) => all.filter(test).length;
  const failed = count((id) => latest(c, id)?.state === "NOK"), waiting = count((id) => latest(c, id)?.state === "WAITING"), todo = count((id) => pending(c, id)), good = count((id) => passes(latest(c, id)));
  if (failed) return { label: c.perUnit ? `${failed} no conforme${failed === 1 ? "" : "s"}` : "No conforme", severity: "danger" };
  if (waiting) return { label: c.perUnit ? `${waiting} por validar` : "Por validar", severity: "info" };
  const away = outside(c).length;
  if (away) return { label: c.perUnit ? `${away} en el laboratorio` : "En el laboratorio", severity: "info" };
  if (c.external) return todo || !all.length ? { label: c.perUnit && all.length ? `${good} de ${all.length} resueltas` : "Se espera", severity: "warn" } : { label: "Resuelta", severity: "success" };
  return todo || !all.length ? { label: c.perUnit && all.length ? `${good} de ${all.length}` : "Por hacer", severity: "secondary" } : { label: "Conforme", severity: "success" };
}
watch(() => [props.orderId, props.workOrderId], () => { data.value = undefined; void load(); }, { immediate: true });
</script>

<style scoped>
.ct { display: grid; gap: 0.5rem; padding: 0.8rem 0.9rem; border: 1px solid var(--p-content-border-color); border-radius: 0.75rem; }
.ct li button { display: flex; align-items: center; gap: 0.75rem; width: 100%; padding: 0.4rem 0.5rem; border: 0; border-radius: 8px; background: transparent; color: inherit; font: inherit; text-align: left; cursor: pointer; }
.ct li button:hover { background: var(--p-content-hover-background); }
.ct li button:focus-visible { outline: 2px solid var(--p-primary-color); }
.ct li button > span:first-child { flex: 1; }
.ct li button > i { color: var(--p-text-muted-color); }
.ct-actions { display: flex; flex-wrap: wrap; gap: 0.4rem; }
.ct header i { margin-right: 0.35rem; color: var(--p-primary-700); }
.ct ul { display: grid; gap: 0.1rem; margin: 0 -0.5rem; padding: 0; list-style: none; }
.ct li span { min-width: 0; overflow-wrap: anywhere; }
.ct li.now button > span:first-child { font-weight: 600; }
.ct small { display: block; color: var(--p-text-muted-color); font-weight: 400; }
</style>
